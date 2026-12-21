import test from "node:test";
import assert from "node:assert/strict";
import { buildFamilyHealthMedicationPatch, buildFamilyHealthPatch, buildModuleEntryPatch, buildNoteRemovePatch, buildParentingGrowthPatch, buildReadingNoteAddPatch, buildReadingPatch, buildShelfRemovePatch, cleanReadingThoughtText, shouldCaptureReadingThought } from "./buddyCapturePatch.js";

test("读书书单会去重后排进书架想读", () => {
  const result = buildReadingPatch(
    {
      current_book: "人类简史",
      shelf_want: ["活着"],
      shelf_done: [{ title: "百年孤独" }],
    },
    { want_books: ["《置身事内》", "原则", "置身事内"] },
    "2026-12-03"
  );
  assert.deepEqual(result.patch.shelf_want, ["活着", "置身事内", "原则"]);
  assert.match(result.details.join(" "), /已加入想读/);
});

test("模型把书单写成字符串时也能拆分入架", () => {
  const result = buildReadingPatch(
    { shelf_want: [] },
    { want_books: "《置身事内》《原则》" },
    "2026-12-03"
  );
  assert.deepEqual(result.patch.shelf_want, ["置身事内", "原则"]);
});

test("书单里的书都已在书架时不改动画架", () => {
  const result = buildReadingPatch(
    { current_book: "人类简史", shelf_want: ["活着"] },
    { want_books: ["人类简史", "活着"] },
    "2026-12-03"
  );
  assert.equal(result.patch.shelf_want, undefined);
});

test("读书进度支持当前页/总页数并移到在读", () => {
  const result = buildReadingPatch(
    { current_book: "人类简史", shelf_want: ["空间的诗学", "活着"], reading_progress: { 人类简史: 40 }, reading_totals: {} },
    { book: "空间的诗学", current_page: 305, total_pages: 546 },
    "2026-12-03"
  );
  assert.equal(result.patch.current_book, "空间的诗学");
  assert.deepEqual(result.patch.shelf_want, ["活着"]);
  assert.deepEqual(result.patch.shelf_reading, ["人类简史", "空间的诗学"]);
  assert.equal(result.patch.reading_progress["空间的诗学"], 305);
  assert.equal(result.patch.reading_totals["空间的诗学"], 546);
  assert.match(result.details.join(" "), /305 \/ 546 页/);
});

test("同时读多本书：新增《资本论》不改变《纳瓦尔宝典》的在读和页数", () => {
  const state = {
    current_book: "纳瓦尔宝典",
    shelf_want: ["资本论", "原则"],
    shelf_done: [{ title: "活着", notes: 1 }],
    reading_progress: { 纳瓦尔宝典: 102 },
    reading_totals: { 纳瓦尔宝典: 400 },
  };
  const first = buildReadingPatch(state, { book: "资本论", current_page: 16, total_pages: 900 }, "2026-12-03");
  assert.equal(first.patch.current_book, "资本论");
  assert.deepEqual(first.patch.shelf_reading, ["纳瓦尔宝典", "资本论"]);
  assert.deepEqual(first.patch.shelf_want, ["原则"]);
  assert.deepEqual(first.patch.reading_progress, { 纳瓦尔宝典: 102, 资本论: 16 });
  assert.deepEqual(first.patch.reading_totals, { 纳瓦尔宝典: 400, 资本论: 900 });
  assert.equal(first.patch.shelf_done, undefined);

  const nextState = { ...state, ...first.patch };
  const second = buildReadingPatch(nextState, { book: "空间的诗学", current_page: 305, total_pages: 546 }, "2026-12-03");
  assert.deepEqual(second.patch.shelf_reading, ["纳瓦尔宝典", "资本论", "空间的诗学"]);
  assert.equal(second.patch.reading_progress["纳瓦尔宝典"], 102);
  assert.equal(second.patch.reading_progress["资本论"], 16);
  assert.equal(second.patch.reading_progress["空间的诗学"], 305);
  assert.equal(second.patch.shelf_want, undefined);
  assert.deepEqual(nextState.shelf_want, ["原则"]);
  assert.equal(second.patch.shelf_done, undefined);
});

test("读完之后只下架读完的那本，其他在读书保持不变", () => {
  const state = {
    current_book: "资本论",
    shelf_reading: ["纳瓦尔宝典", "资本论"],
    reading_progress: { 纳瓦尔宝典: 102, 资本论: 700 },
    reading_totals: { 纳瓦尔宝典: 400, 资本论: 900 },
    shelf_done: [{ title: "活着", notes: 1 }],
    shelf_want: ["原则"],
  };
  const result = buildReadingPatch(state, { book: "资本论", finished: true }, "2026-12-03");
  assert.deepEqual(result.patch.shelf_reading, ["纳瓦尔宝典"]);
  assert.equal(result.patch.current_book, "纳瓦尔宝典");
  assert.equal(result.patch.shelf_done.length, 2);
  assert.deepEqual(result.patch.shelf_done.map((item) => item.title), ["活着", "资本论"]);
  assert.equal(result.patch.shelf_want, undefined);
});

test("想读可以同时排多本，新增书单不覆盖已有队列", () => {
  const result = buildReadingPatch(
    {
      shelf_reading: ["纳瓦尔宝典"],
      shelf_want: ["资本论", "原则"],
      shelf_done: [{ title: "活着" }, { title: "百年孤独" }],
    },
    { want_books: ["置身事内", "纳瓦尔宝典", "资本论", "刻意练习"] },
    "2026-12-03"
  );
  assert.deepEqual(result.patch.shelf_want, ["资本论", "原则", "置身事内", "刻意练习"]);
  assert.equal(result.patch.shelf_reading, undefined);
  assert.equal(result.patch.shelf_done, undefined);
});

test("删除在读图书：保留其他在读，清理页码并切换当前书", () => {
  const state = {
    current_book: "资本论",
    shelf_reading: ["纳瓦尔宝典", "资本论"],
    shelf_want: ["原则"],
    shelf_done: [{ title: "活着", notes: 1 }],
    reading_progress: { 纳瓦尔宝典: 102, 资本论: 16 },
    reading_totals: { 纳瓦尔宝典: 400, 资本论: 900 },
    daily_question: "今天读到哪了？",
  };
  const patch = buildShelfRemovePatch(state, "《资本论》", "reading");
  assert.deepEqual(patch.shelf_reading, ["纳瓦尔宝典"]);
  assert.equal(patch.current_book, "纳瓦尔宝典");
  assert.equal(patch.daily_question, null);
  assert.deepEqual(patch.reading_progress, { 纳瓦尔宝典: 102, 资本论: null });
  assert.deepEqual(patch.reading_totals, { 纳瓦尔宝典: 400, 资本论: null });
  assert.equal(patch.shelf_want, undefined);
  assert.equal(patch.shelf_done, undefined);

  const last = buildShelfRemovePatch(
    { current_book: "纳瓦尔宝典", shelf_reading: ["纳瓦尔宝典"], reading_progress: { 纳瓦尔宝典: 102 } },
    "纳瓦尔宝典",
    "reading"
  );
  assert.deepEqual(last.shelf_reading, []);
  assert.equal(last.current_book, null);
  assert.deepEqual(last.reading_progress, { 纳瓦尔宝典: null });
});

test("删除在读图书不会改动当前正在读的另一本", () => {
  const patch = buildShelfRemovePatch(
    { current_book: "纳瓦尔宝典", shelf_reading: ["纳瓦尔宝典", "资本论"], reading_progress: { 纳瓦尔宝典: 102, 资本论: 16 } },
    "资本论",
    "reading"
  );
  assert.deepEqual(patch.shelf_reading, ["纳瓦尔宝典"]);
  assert.equal(patch.current_book, undefined);
  assert.equal(patch.daily_question, undefined);
});

test("删除想读/读完图书只移除目标，不动其他分区", () => {
  const wantPatch = buildShelfRemovePatch(
    { shelf_reading: ["纳瓦尔宝典"], shelf_want: ["资本论", "原则"], shelf_done: [{ title: "活着" }] },
    "资本论",
    "want"
  );
  assert.deepEqual(wantPatch, { shelf_want: ["原则"] });

  const donePatch = buildShelfRemovePatch(
    {
      current_book: "纳瓦尔宝典",
      shelf_reading: ["纳瓦尔宝典"],
      shelf_want: ["原则"],
      shelf_done: [{ title: "活着", notes: 2 }, { title: "百年孤独", notes: 1 }],
      reading_progress: { 纳瓦尔宝典: 102 },
    },
    "活着",
    "done"
  );
  assert.deepEqual(donePatch.shelf_done, [{ title: "百年孤独", notes: 1 }]);
  assert.deepEqual(donePatch.shelf_reading, ["纳瓦尔宝典"]);
  assert.equal(donePatch.shelf_want, undefined);

  // 旧数据删除读完记录后不会从 reading_progress 复活到在读
  const legacy = buildShelfRemovePatch(
    { current_book: null, shelf_done: [{ title: "活着", notes: 1 }], reading_progress: { 活着: 120 } },
    "活着",
    "done"
  );
  assert.deepEqual(legacy.shelf_done, []);
  assert.deepEqual(legacy.shelf_reading, []);
  assert.equal(buildShelfRemovePatch({ shelf_want: ["原则"] }, "资本论", "want"), null);
});

test("书页图片文字与图片地址会沉淀为读书笔记并去重", () => {
  const state = { current_book: "空间的诗学", notes: [] };
  const first = buildReadingPatch(
    state,
    {
      book: "空间的诗学",
      note_text: "家宅是我们在世界中的一角。",
      image_url: "/uploads/page.png",
      attachment_name: "page.png",
      source: "page_image",
    },
    "2026-12-03"
  );
  assert.equal(first.patch.notes.length, 1);
  assert.equal(first.patch.notes[0].image_url, "/uploads/page.png");
  assert.equal(first.patch.notes[0].source, "page_image");
  assert.match(first.details.join(" "), /已存入读书笔记/);

  const again = buildReadingPatch(
    { ...state, notes: first.patch.notes },
    { book: "空间的诗学", note_text: "另一段", image_url: "/uploads/page.png" },
    "2026-12-03"
  );
  assert.equal(again.patch.notes, undefined);
});

test("育儿身高体重写进成长曲线，同一天覆盖而不是重复", () => {
  const result = buildParentingGrowthPatch(
    {
      parenting: {
        child: { name: "小满", birth_date: "2023-12-12" },
        growth: [{ id: "old", date: "2026-12-01", height_cm: 100, weight_kg: 16 }],
      },
    },
    { date: "2026-12-12", height_cm: 105.26, weight_kg: 17.54, note: "今天量的" },
    "2026-12-12"
  );
  assert.equal(result.record.height_cm, 105.3);
  assert.equal(result.record.weight_kg, 17.5);
  assert.deepEqual(result.patch.parenting.growth.map((item) => item.date), ["2026-12-01", "2026-12-12"]);
  assert.match(result.detail, /身高 105.3 cm/);
  assert.equal(result.patch.parenting.child, undefined);

  const again = buildParentingGrowthPatch(
    { parenting: { growth: result.patch.parenting.growth } },
    { date: "2026-12-12", height_cm: 106, weight_kg: null },
    "2026-12-12"
  );
  assert.equal(again.patch.parenting.growth.filter((item) => item.date === "2026-12-12").length, 1);
  assert.equal(again.patch.parenting.growth.at(-1).height_cm, 106);
});

test("育儿没有有效测量值时不写成长曲线", () => {
  assert.equal(buildParentingGrowthPatch({}, { height_cm: null, weight_kg: "" }, "2026-12-12"), null);
});

test("自定义搭子数值追踪模块只追加到指定模块", () => {
  const result = buildModuleEntryPatch(
    { module_data: { weight: { title: "体重", entries: [{ id: "old", value: 70 }] } } },
    { id: "weight", type: "tracker", label: "体重记录", unit: "kg" },
    { value: "69.45", note: "早上空腹" }
  );
  assert.equal(result.entry.value, 69.45);
  assert.match(result.detail, /体重记录 69.45 kg/);
  assert.equal(result.patch.module_data.weight.entries.length, 2);
  assert.equal(result.patch.module_data.weight.title, "体重");
  assert.equal(buildModuleEntryPatch({}, { id: "weight", type: "notes" }, { value: 1 }), null);
  assert.equal(buildModuleEntryPatch({}, { id: "weight", type: "tracker" }, { value: "" }), null);
});

test("区分读书随想与进度、提问和普通闲聊", () => {
  assert.equal(shouldCaptureReadingThought("我觉得家宅其实是记忆的容器"), true);
  assert.equal(shouldCaptureReadingThought("记一下：空间不是背景，而是人存在的起点"), true);
  assert.equal(shouldCaptureReadingThought("家宅让我想到小时候外婆家的院子"), true);
  assert.equal(shouldCaptureReadingThought("读到关于记忆那段，想到我妈"), true);
  assert.equal(shouldCaptureReadingThought("嗯，家宅像记忆容器"), true);
  assert.equal(shouldCaptureReadingThought("家宅不是物理空间，它是人把过去安放进去的地方，所以离开家才会有被连根拔起的感觉"), true);
  assert.equal(shouldCaptureReadingThought("今天读了30分钟"), false);
  assert.equal(shouldCaptureReadingThought("《资本论》16页"), false);
  assert.equal(shouldCaptureReadingThought("《空间的诗学》305/546放入书架"), false);
  assert.equal(shouldCaptureReadingThought("这本《空间的诗学》的作者是谁？"), false);
  assert.equal(shouldCaptureReadingThought("为什么家宅会让人感到安心？"), false);
  assert.equal(shouldCaptureReadingThought("你觉得这本书怎么样？"), false);
  assert.equal(shouldCaptureReadingThought("推荐一本类似的书"), false);
  assert.equal(shouldCaptureReadingThought("你好"), false);
  assert.equal(cleanReadingThoughtText("记一下：空间不是背景，而是人存在的起点"), "空间不是背景，而是人存在的起点");
});

test("对话随想会带搭子回应写入笔记并自动去重", () => {
  const state = { current_book: "空间的诗学", notes: [] };
  const first = buildReadingNoteAddPatch(
    state,
    { text: "我觉得家宅其实是记忆的容器", book: "空间的诗学", reply: "这个角度很妙，巴什拉确实把空间写成记忆的居所。", kind: "thought", source: "chat_thought", day: "2026-12-16" },
    "2026-12-16"
  );
  assert.equal(first.record.text, "我觉得家宅其实是记忆的容器");
  assert.equal(first.record.reply, "这个角度很妙，巴什拉确实把空间写成记忆的居所。");
  assert.equal(first.record.source, "chat_thought");
  assert.equal(first.patch.notes.length, 1);

  const duplicate = buildReadingNoteAddPatch(
    { ...state, notes: first.patch.notes },
    { text: "我觉得家宅其实是记忆的容器", book: "空间的诗学", day: "2026-12-16" },
    "2026-12-16"
  );
  assert.equal(duplicate, null);
});

test("删除笔记只移除目标条目并保留其他内容", () => {
  const notes = [
    { text: "第一条", book: "空间的诗学", day: "2026-12-15" },
    { text: "第二条", book: "空间的诗学", day: "2026-12-16", image_url: "/uploads/page.png" },
    { text: "第三条", book: "纳瓦尔宝典", day: "2026-12-16" },
  ];
  const patch = buildNoteRemovePatch({ notes }, 1);
  assert.deepEqual(patch.notes.map((note) => note.text), ["第一条", "第三条"]);
  assert.equal(buildNoteRemovePatch({ notes }, 5), null);
  assert.equal(buildNoteRemovePatch({}, 0), null);
});

test("家庭健康指标会记入对应成员的健康档案", () => {
  const result = buildFamilyHealthPatch(
    {
      family_doctor: {
        members: [{ id: "dad", name: "爸爸", relation: "父亲" }],
        records: [],
      },
    },
    {
      member_name: "爸爸",
      date: "2026-12-15",
      metrics: [{ type: "blood_pressure", label: "血压", value: "135/85", unit: "mmHg" }],
    },
    "2026-12-15"
  );
  assert.equal(result.patch.family_doctor.records.length, 1);
  assert.equal(result.patch.family_doctor.records[0].member_id, "dad");
  assert.equal(result.patch.family_doctor.members, undefined);
  assert.match(result.detail, /血压 135\/85 mmHg/);

  const fresh = buildFamilyHealthPatch({}, {
    member_name: "妈妈",
    metrics: [{ type: "temperature", label: "体温", value: "37.2", unit: "℃" }],
  }, "2026-12-15");
  assert.equal(fresh.patch.family_doctor.members[0].name, "妈妈");
  assert.equal(buildFamilyHealthPatch({}, { metrics: [] }, "2026-12-15"), null);
});

test("家庭健康对话可以直接把口述药物记入用药管理", () => {
  const state = {
    family_doctor: {
      members: [{ id: "m1", name: "爸爸", relation: "父亲" }],
      medications: [{ id: "med0", member_id: "m1", name: "氨氯地平", status: "active" }],
    },
  };
  const result = buildFamilyHealthMedicationPatch(state, {
    member_name: "爸爸",
    name: "阿托伐他汀",
    dose: "20mg",
    frequency: "每晚一次",
    times: ["21:00"],
    purpose: "降血脂",
    status: "active",
  }, "2026-12-21");
  assert.ok(result);
  assert.equal(result.patch.family_doctor.medications.length, 2);
  assert.equal(result.patch.family_doctor.medications[1].name, "阿托伐他汀");
  assert.equal(result.patch.family_doctor.medications[1].member_id, "m1");
  assert.equal(result.patch.family_doctor.medications[1].start_date, "2026-12-21");
  assert.match(result.detail, /阿托伐他汀/);
  assert.equal(buildFamilyHealthMedicationPatch(state, { name: "" }, "2026-12-21"), null);

  const fresh = buildFamilyHealthMedicationPatch({}, { member_name: "妈妈", name: "钙片" }, "2026-12-21");
  assert.equal(fresh.patch.family_doctor.members[0].name, "妈妈");
  assert.equal(fresh.patch.family_doctor.medications[0].member_id, fresh.patch.family_doctor.members[0].id);
});
