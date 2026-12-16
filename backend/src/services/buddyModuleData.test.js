import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBuddyActionSpec,
  canWriteBuddyData,
  mergeCapture,
  mergeReadingBooks,
  mergeReadingProgress,
  mergeRunningLog,
  mergeTravelChecklist,
  parseReadingProgressRequest,
  readingPageNoteAction,
  sanitizeBuddyActions,
  summarizeDestinyState,
} from "./buddyModuleData.js";

test("读书书单会去掉书名号、去重并排进想读队列", () => {
  const result = mergeReadingBooks(
    {
      current_book: "人类简史",
      shelf_want: ["置身事内"],
      shelf_done: [{ title: "活着" }],
    },
    ["《人类简史》", "置身事内", "活着", "纳瓦尔宝典", "《纳瓦尔宝典》", "原则"]
  );
  assert.deepEqual(result.added, ["纳瓦尔宝典", "原则"]);
  assert.deepEqual(result.patch, { shelf_want: ["置身事内", "纳瓦尔宝典", "原则"] });
});

test("书单全部已存在时不重复写入", () => {
  const result = mergeReadingBooks({ current_book: "人类简史", shelf_want: ["活着"] }, ["人类简史", "活着"]);
  assert.deepEqual(result.added, []);
  assert.equal(result.patch, null);
  // 认领档案里的书也算在读，不重复排进想读
  const withAnswerBook = mergeReadingBooks({ shelf_want: [] }, ["人类简史"], "人类简史");
  assert.deepEqual(withAnswerBook.added, []);
});

test("行前清单追加项去重", () => {
  const result = mergeTravelChecklist({ checklist_extra: ["身份证"] }, ["身份证", "充电宝", " 充电宝 "]);
  assert.deepEqual(result.added, ["充电宝"]);
  assert.deepEqual(result.patch.checklist_extra, ["身份证", "充电宝"]);
});

test("跑步记录写回使用结构化字段并置顶", () => {
  const state = { logs: [{ id: "old", date: "2026-11-30" }] };
  const result = mergeRunningLog(state, {
    distance_km: 5.2,
    duration_min: 32,
    date: "2026-12-03",
    note: "公园夜跑",
  });
  assert.equal(result.log.distance_km, 5.2);
  assert.equal(result.log.duration_min, 32);
  assert.equal(result.log.source, "collab_agent");
  assert.equal(result.patch.logs[0].id, result.log.id);
  assert.equal(result.patch.logs[1].id, "old");
});

test("日常记录会追加到 captures 并保留搭子类型", () => {
  const result = mergeCapture({ captures: [{ id: "old" }] }, "study", { topic: "高数", note: "复习了极限" });
  assert.equal(result.record.kind, "study_log");
  assert.equal(result.record.topic, "高数");
  assert.equal(result.patch.captures.length, 2);
  assert.equal(result.patch.captures[1].text, "复习了极限");
});

test("动作白名单按搭子收口，非法动作被丢弃", () => {
  assert.deepEqual(
    sanitizeBuddyActions(
      [
        { type: "reading_add_books", books: ["人类简史"] },
        { type: "travel_add_checklist_items", items: ["护照"] },
        { type: "running_log_run", distance_km: 5 },
      ],
      "reading"
    ),
    [{ type: "reading_add_books", books: ["人类简史"] }]
  );
  assert.deepEqual(sanitizeBuddyActions([{ type: "unknown", books: ["x"] }], "reading"), []);
  assert.deepEqual(
    sanitizeBuddyActions([{ type: "buddy_add_capture", topic: "讨论", note: "记下结论" }], "study"),
    [{ type: "buddy_add_capture", topic: "讨论", note: "记下结论" }]
  );
  // 模型偶尔把数组写成 JSON 字符串，也要能解析
  assert.deepEqual(
    sanitizeBuddyActions('[{"type":"reading_add_books","books":["人类简史"]}]', "reading"),
    [{ type: "reading_add_books", books: ["人类简史"] }]
  );
});

test("只有搭子主人发起时才开放写回动作", () => {
  assert.equal(canWriteBuddyData("owner", "owner"), true);
  assert.equal(canWriteBuddyData("owner", "member"), false);
  assert.match(buildBuddyActionSpec("reading", { canWrite: false }), /不能修改搭子数据/);
  assert.match(buildBuddyActionSpec("reading", { canWrite: true }), /reading_add_books/);
  assert.match(buildBuddyActionSpec("travel", { canWrite: true }), /travel_add_checklist_items/);
});

test("育儿搭子可以记生长曲线和成长档案，普通搭子不允许", () => {
  const actions = [
    { type: "parenting_add_growth_record", date: "2026-12-03", height_cm: 101.2, weight_kg: 16.1 },
    { type: "parenting_add_archive_entry", date: "2026-12-03", title: "第一次走路", text: "自己走了三步" },
  ];
  assert.deepEqual(sanitizeBuddyActions(actions, "custom_baby", false), []);
  const cleaned = sanitizeBuddyActions(actions, "custom_baby", true);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].height_cm, 101.2);
  assert.equal(cleaned[1].title, "第一次走路");
  assert.match(buildBuddyActionSpec("custom_baby", { canWrite: true, parenting: true }), /parenting_add_growth_record/);
});

test("协同聊天可以把正在读的书和页码写回在读", () => {
  const result = mergeReadingProgress(
    { current_book: "人类简史", shelf_want: ["纳瓦尔宝典", "原则"], reading_progress: { 人类简史: 40 } },
    { book: "《纳瓦尔宝典》", page: 178 },
    ""
  );
  assert.equal(result.patch.current_book, "纳瓦尔宝典");
  assert.deepEqual(result.patch.shelf_want, ["原则"]);
  assert.equal(result.patch.reading_progress["纳瓦尔宝典"], 178);
  assert.equal(result.patch.reading_progress["人类简史"], 40);
  assert.match(result.detail, /读到第 178 页/);
});

test("阅读进度动作被白名单接受，缺少页码时丢弃", () => {
  assert.deepEqual(
    sanitizeBuddyActions([{ type: "reading_update_progress", book: "《纳瓦尔宝典》", page: "178" }], "reading"),
    [{ type: "reading_update_progress", book: "纳瓦尔宝典", page: 178, note: "" }]
  );
  assert.deepEqual(sanitizeBuddyActions([{ type: "reading_update_progress", book: "纳瓦尔宝典" }], "reading"), []);
  assert.match(buildBuddyActionSpec("reading", { canWrite: true }), /reading_update_progress/);
});

test("命理问事记录摘要包含最近一次问题、结论和要点", () => {
  const summary = summarizeDestinyState({
    destiny: {
      history: [
        {
          target_date: "2026-12-12",
          method_label: "梅花易数",
          question: "这份工作要不要换",
          title: "先稳住再动",
          summary: "当前阻力来自信息不足，先补齐新机会的真实情况，再做决定。",
          dimensions: ["事业", "时机"],
        },
        { target_date: "2026-12-01", method_label: "六爻", question: "旧问题", title: "旧结论" },
      ],
    },
  });
  assert.match(summary, /共 2 条/);
  assert.match(summary, /最近一次问事详情/);
  assert.match(summary, /这份工作要不要换/);
  assert.match(summary, /先稳住再动/);
  assert.match(summary, /事业、时机/);
});

test("模型漏提取时，规则兜底识别正在读的书和页码", () => {
  assert.deepEqual(
    parseReadingProgressRequest("我最近在看《纳瓦尔宝典》，看到178页，帮我记录到书架"),
    { type: "reading_update_progress", book: "纳瓦尔宝典", page: 178, note: "" }
  );
  assert.deepEqual(
    parseReadingProgressRequest("我在看纳瓦尔宝典，读到第 42 页，记到书架"),
    { type: "reading_update_progress", book: "纳瓦尔宝典", page: 42, note: "" }
  );
  assert.equal(parseReadingProgressRequest("我想看《纳瓦尔宝典》"), null);
});

test("「《空间的诗学》305/546放入书架」能解析当前页和总页数", () => {
  assert.deepEqual(
    parseReadingProgressRequest("将《空间的诗学》305/546放入书架"),
    { type: "reading_update_progress", book: "空间的诗学", page: 305, total_pages: 546, note: "" }
  );
  assert.deepEqual(
    parseReadingProgressRequest("《空间的诗学》305/546 放入书架"),
    { type: "reading_update_progress", book: "空间的诗学", page: 305, total_pages: 546, note: "" }
  );
  assert.deepEqual(
    parseReadingProgressRequest("把《空间的诗学》看到第 305 页，共 546 页，记到书架"),
    { type: "reading_update_progress", book: "空间的诗学", page: 305, total_pages: 546, note: "" }
  );
  // 日期不能被误识别成当前页/总页数
  assert.equal(parseReadingProgressRequest("2026/12/15 把《空间的诗学》放入书架"), null);
});

test("阅读进度写回会同时保存总页数，并支持 305/546 书架展示", () => {
  const result = mergeReadingProgress(
    { current_book: "人类简史", shelf_want: ["空间的诗学"], reading_progress: { 人类简史: 40 }, reading_totals: {} },
    { book: "空间的诗学", page: 305, total_pages: 546 },
    ""
  );
  assert.equal(result.patch.current_book, "空间的诗学");
  assert.deepEqual(result.patch.shelf_want, []);
  assert.equal(result.patch.reading_progress["空间的诗学"], 305);
  assert.equal(result.patch.reading_totals["空间的诗学"], 546);
  assert.match(result.detail, /305 \/ 546 页/);
});

test("同时读多本书：新增《资本论》不会把《纳瓦尔宝典》下架", () => {
  const before = {
    current_book: "纳瓦尔宝典",
    shelf_want: ["资本论", "原则"],
    shelf_done: [{ title: "活着", notes: 2 }],
    reading_progress: { 纳瓦尔宝典: 102 },
    reading_totals: { 纳瓦尔宝典: 400 },
  };
  const first = mergeReadingProgress(before, { book: "资本论", page: 16, total_pages: 900 }, "");
  assert.equal(first.patch.current_book, "资本论");
  assert.deepEqual(first.patch.shelf_reading, ["纳瓦尔宝典", "资本论"]);
  assert.deepEqual(first.patch.shelf_want, ["原则"]);
  assert.deepEqual(first.patch.reading_progress, { 纳瓦尔宝典: 102, 资本论: 16 });
  assert.deepEqual(first.patch.reading_totals, { 纳瓦尔宝典: 400, 资本论: 900 });
  assert.equal(first.patch.shelf_done, undefined);

  const after = {
    ...before,
    ...first.patch,
  };
  const second = mergeReadingProgress(after, { book: "空间的诗学", page: 305, total_pages: 546 }, "");
  assert.deepEqual(second.patch.shelf_reading, ["纳瓦尔宝典", "资本论", "空间的诗学"]);
  assert.equal(second.patch.reading_progress["纳瓦尔宝典"], 102);
  assert.equal(second.patch.reading_progress["资本论"], 16);
  assert.equal(second.patch.reading_progress["空间的诗学"], 305);
  assert.deepEqual(second.patch.shelf_want, ["原则"]);
  assert.equal(second.patch.shelf_done, undefined);
});

test("想读可以同时排多本，新增书单不覆盖已有队列", () => {
  const state = {
    shelf_reading: ["纳瓦尔宝典"],
    shelf_want: ["资本论", "原则"],
    shelf_done: [{ title: "活着" }, { title: "百年孤独" }],
  };
  const result = mergeReadingBooks(state, ["置身事内", "纳瓦尔宝典", "资本论", "刻意练习"]);
  assert.deepEqual(result.added, ["置身事内", "刻意练习"]);
  assert.deepEqual(result.patch.shelf_want, ["资本论", "原则", "置身事内", "刻意练习"]);
  assert.equal(result.patch.shelf_done, undefined);
  assert.equal(result.patch.shelf_reading, undefined);
});

test("书页图片识别文字会转成读书笔记动作，并过滤无效图片地址", () => {
  const action = readingPageNoteAction({
    extractedText: "【page.png】\n空间的诗学\n家宅是我们在世界中的一角。",
    book: "空间的诗学",
    imageUrl: "/uploads/page.png",
    attachmentName: "page.png",
  });
  assert.equal(action.type, "reading_add_note");
  assert.match(action.text, /家宅是我们在世界中的一角/);
  assert.equal(action.image_url, "/uploads/page.png");
  assert.equal(action.source, "page_image");
  const cleaned = sanitizeBuddyActions([{ ...action, image_url: "javascript:alert(1)" }], "reading");
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].image_url, undefined);
  assert.deepEqual(sanitizeBuddyActions([{ type: "reading_add_note", text: "" }], "reading"), []);
  assert.match(buildBuddyActionSpec("reading", { canWrite: true }), /reading_add_note/);
});
