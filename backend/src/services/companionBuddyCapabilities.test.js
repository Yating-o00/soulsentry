import test from "node:test";
import assert from "node:assert/strict";
import {
  PSYCHOLOGY_TEST_SESSION_KIND,
  applyCustomModuleCommand,
  buildCompanionCapabilitiesForBuddy,
  buildCompanionCapabilityCatalogFromExtra,
  detectCompanionBuddyKind,
  extractListItemsForModule,
  parsePsychologyComboSelection,
  parsePsychologyScaleAnswer,
  parseTarotCapabilityRequest,
  parseTravelItineraryRequest,
  resolveTarotSpreadFromText,
  runCompanionCapabilitySkill,
} from "./companionBuddyCapabilities.js";

test("能力目录只列出进行中的搭子，并按搭子类型给出真实可调用能力", () => {
  const catalog = buildCompanionCapabilityCatalogFromExtra({
    buddy_profiles: {
      reading: { status: "active", state: { shelf_reading: ["纳瓦尔宝典"] } },
      custom_tarot: { status: "active", state: {} },
      custom_closed: { status: "archived", state: {} },
    },
    custom_buddies: {
      custom_tarot: { name: "塔罗搭子", abilities: ["塔罗占卜", "牌阵解读"] },
      custom_closed: { name: "旧搭子" },
    },
  });
  assert.equal(catalog.length, 2);
  assert.equal(catalog.some((buddy) => buddy.id === "custom_closed"), false);
  const reading = catalog.find((buddy) => buddy.id === "reading");
  assert.equal(reading.kind, "reading");
  assert.ok(reading.capabilities.some((cap) => cap.key === "reading_shelf" && cap.mode === "send"));
  const tarot = catalog.find((buddy) => buddy.id === "custom_tarot");
  assert.equal(tarot.kind, "tarot");
  assert.ok(tarot.capabilities.some((cap) => cap.key === "tarot_draw"));
  assert.ok(tarot.capabilities.some((cap) => cap.key === "tarot_qa"));
});

test("学习搭子的主对话能力保留番茄钟与进度，不展示今日任务与学习计划入口", () => {
  const meta = buildCompanionCapabilitiesForBuddy({
    id: "study",
    custom: null,
    profile: { status: "active", state: {} },
    name: "学习搭子",
  });
  assert.equal(meta.kind, "study");
  const keys = meta.capabilities.map((item) => item.key);
  assert.ok(keys.includes("study_timer"));
  assert.ok(keys.includes("study_progress"));
  assert.ok(keys.includes("study_solve"));
  assert.ok(keys.includes("study_log"));
  assert.equal(keys.includes("study_today"), false);
  assert.equal(keys.includes("study_plan"), false);
});

test("自定义搭子的清单/笔记/追踪模块会成为主对话能力", () => {
  const meta = buildCompanionCapabilitiesForBuddy({
    id: "custom_kitchen",
    name: "厨房搭子",
    custom: {
      name: "厨房搭子",
      capabilities: [{ key: "checklist" }, { key: "tracker", config: { metric: "花费", unit: "元" } }, { key: "notes" }],
      modules: [
        { id: "cap_checklist", label: "采购清单", type: "checklist", items: ["鸡蛋"] },
        { id: "cap_tracker", label: "花费", type: "tracker", metric: "花费", unit: "元" },
        { id: "cap_notes", label: "备菜笔记", type: "notes" },
      ],
    },
    profile: { status: "active", state: {} },
  });
  assert.equal(meta.kind, "custom");
  const keys = meta.capabilities.map((item) => item.key);
  assert.ok(keys.includes("custom_checklist_cap_checklist"));
  assert.ok(keys.includes("custom_tracker_cap_tracker"));
  assert.ok(keys.includes("custom_notes_cap_notes"));
  assert.equal(meta.capabilities.find((item) => item.key === "custom_checklist_cap_checklist").mode, "insert");
});

test("塔罗请求能区分抽牌与问答，并解析牌阵、问题和主题", () => {
  const draw = parseTarotCapabilityRequest("帮我用塔罗看看最近的工作");
  assert.equal(draw.mode, "draw");
  assert.equal(draw.spread, "single");
  assert.equal(draw.question, "最近的工作");
  assert.equal(draw.theme, "工作事业");

  const choice = parseTarotCapabilityRequest("用二选一牌阵帮我看看要不要换工作");
  assert.equal(choice.spread, "choice");
  assert.equal(choice.question, "要不要换工作");

  const triple = parseTarotCapabilityRequest("用时间三张牌阵帮我看看最近的节奏");
  assert.equal(triple.spread, "triple");
  assert.equal(triple.question, "最近的节奏");

  const qa = parseTarotCapabilityRequest("塔罗里逆位到底怎么理解？");
  assert.equal(qa.mode, "answer");
  assert.equal(parseTarotCapabilityRequest("今天天气怎么样"), null);

  assert.equal(resolveTarotSpreadFromText("来一局七日指引"), "week");
  assert.equal(resolveTarotSpreadFromText("帮我抽三张牌"), "triple");
  assert.equal(resolveTarotSpreadFromText("不要逆位，只抽单张"), "single");
});

test("心理测试支持评分选项解析和趣味组合题多选", () => {
  assert.equal(parsePsychologyScaleAnswer("4 比较符合"), 4);
  assert.equal(parsePsychologyScaleAnswer("很不符合"), 1);
  assert.equal(parsePsychologyScaleAnswer("不确定"), 3);
  assert.equal(parsePsychologyScaleAnswer("哈哈"), null);

  const options = [
    { id: "knife", label: "一把瑞士军刀", emoji: "🔪" },
    { id: "notebook", label: "一本空白笔记本和笔", emoji: "📓" },
    { id: "lighter", label: "一个打火机", emoji: "🔥" },
    { id: "mirror", label: "一面镜子", emoji: "🪞" },
    { id: "noodles", label: "一箱泡面", emoji: "🍜" },
    { id: "parrot", label: "一只会说话的鹦鹉", emoji: "🦜" },
  ];
  const full = parsePsychologyComboSelection("🔪 一把瑞士军刀、🍜 一箱泡面、🦜 一只会说话的鹦鹉", options, 3);
  assert.deepEqual(full.picked, ["knife", "noodles", "parrot"]);
  const short = parsePsychologyComboSelection("军刀、泡面、鹦鹉", options, 3);
  assert.deepEqual(short.picked, ["knife", "noodles", "parrot"]);
  const partial = parsePsychologyComboSelection("军刀、泡面", options, 3);
  assert.equal(partial.rawPicked.length, 2);
});

test("主对话里可以做趣味心理测试并得到结果，测试过程保存在会话中", async () => {
  const buddyInfo = { id: "custom_psy", name: "心理搭子", custom: true };
  const customBuddy = { name: "心理搭子", abilities: ["心理测试"] };
  const profile = { status: "active", state: { psychology: {} } };
  const start = await runCompanionCapabilitySkill({
    buddyId: "custom_psy",
    customBuddy,
    profile,
    text: "帮我做个心理测试",
    buddyInfo,
  });
  assert.equal(start.buddy_session.kind, PSYCHOLOGY_TEST_SESSION_KIND);
  assert.equal(start.buddy_session.test_id, "island_survival");
  assert.equal(start.buddy_capability.blocks[0].type, "multi_choice");
  assert.equal(start.buddy_capability.blocks[0].pick, 3);

  const result = await runCompanionCapabilitySkill({
    buddyId: "custom_psy",
    customBuddy,
    profile,
    text: "军刀、泡面、鹦鹉",
    buddySession: start.buddy_session,
    buddyInfo,
  });
  assert.equal(result.buddy_session, null);
  assert.match(result.reply, /荒岛求生/);
  assert.equal(result.buddy_capability.key, "psychology_test_result");
  assert.ok(result.buddy_capability.blocks.some((block) => block.type === "cards"));
});

test("心理测试可按主题选择量表题并在最后一题给出结果", async () => {
  const buddyInfo = { id: "custom_psy", name: "心理搭子", custom: true };
  const customBuddy = { name: "心理搭子", abilities: ["心理测试"] };
  const profile = { status: "active", state: { psychology: {} } };
  let turn = await runCompanionCapabilitySkill({
    buddyId: "custom_psy", customBuddy, profile, text: "帮我做一个关于社交的心理测试", buddyInfo,
  });
  assert.equal(turn.buddy_session.test_id, "social_battery");
  assert.ok(turn.buddy_capability.choices.length === 5);
  const total = 6;
  for (let i = 0; i < total; i += 1) {
    turn = await runCompanionCapabilitySkill({
      buddyId: "custom_psy",
      customBuddy,
      profile,
      text: "4 比较符合",
      buddySession: turn.buddy_session,
      buddyInfo,
    });
    if (i < total - 1) assert.equal(turn.buddy_session.step, i + 1);
  }
  assert.equal(turn.buddy_session, null);
  assert.equal(turn.buddy_capability.key, "psychology_test_result");
  assert.match(turn.reply, /社交电量/);
});

test("主对话框的学习搭子可以设定番茄钟并查看今日学习任务", async () => {
  const { studyPlanDateKey } = await import("../../../shared/studyPlan.js");
  const today = studyPlanDateKey();
  const buddyInfo = { id: "study", name: "学习搭子", custom: false };
  const profile = {
    status: "active",
    state: {
      study_plan: {
        tasks: [
          { id: "t1", title: "数学复习", date: today, time: "19:00", duration: 30, status: "pending" },
        ],
      },
    },
  };
  const timer = await runCompanionCapabilitySkill({
    buddyId: "study",
    profile,
    text: "帮我设定一个30分钟的番茄钟",
    buddyInfo,
  });
  assert.equal(timer.buddy_capability.key, "study_timer");
  assert.match(timer.reply, /30 分钟/);
  assert.match(timer.reply, /到时间会提醒/);
  const list = await runCompanionCapabilitySkill({
    buddyId: "study",
    profile,
    text: "今天有哪些学习任务？",
    buddyInfo,
  });
  assert.equal(list.buddy_capability.key, "study_plan");
  assert.match(list.reply, /数学复习/);
});

test("主对话的今日通胜直接调用黄历与二十八宿数据", async () => {
  const result = await runCompanionCapabilitySkill({
    buddyId: "custom_destiny",
    customBuddy: { name: "命理搭子", abilities: ["黄历", "今日运势"] },
    profile: { status: "active", state: { destiny: {} } },
    text: "看看今天的通胜、运势和值日星宿",
    buddyInfo: { id: "custom_destiny", name: "命理搭子", custom: true },
  });
  assert.ok(result);
  assert.equal(result.buddy_capability.key, "destiny_today");
  assert.match(result.reply, /值日星宿/);
  assert.ok(result.buddy_capability.blocks.some((block) => block.type === "cards"));
});

test("读书搭子可从主对话查看书架、记下读书随想", async () => {
  const profile = {
    status: "active",
    state: {
      shelf_reading: ["纳瓦尔宝典", "资本论"],
      reading_progress: { 纳瓦尔宝典: 102, 资本论: 16 },
      reading_totals: { 纳瓦尔宝典: 300 },
      shelf_want: ["原则"],
      notes: [{ book: "纳瓦尔宝典", text: "幸福是一种可以练习的技能", day: "2026-12-16" }],
    },
  };
  const shelf = await runCompanionCapabilitySkill({
    buddyId: "reading",
    profile,
    text: "看看我的书架和阅读进度",
    buddyInfo: { id: "reading", name: "读书搭子" },
  });
  assert.match(shelf.reply, /纳瓦尔宝典.*第 102 \/ 300 页/);
  assert.match(shelf.reply, /资本论.*第 16 页/);
  assert.equal(shelf.buddy_capability.key, "reading_shelf");

  const thought = await runCompanionCapabilitySkill({
    buddyId: "reading",
    profile,
    text: "记一下读书随想：真正的自由是能选择自己的注意力",
    buddyInfo: { id: "reading", name: "读书搭子" },
  });
  assert.equal(thought.buddy_capability.key, "reading_thought_add");
  assert.match(thought.reply, /读书笔记/);
  assert.match(thought.reply, /真正的自由/);
});

test("旅行行程请求能解析目的地、天数和风格", () => {
  assert.deepEqual(parseTravelItineraryRequest("帮我规划一次去杭州的 3 天旅行，轻松一点", {}), {
    dest: "杭州",
    days: 3,
    style: "躺平度假",
  });
  assert.deepEqual(parseTravelItineraryRequest("规划一下去成都的四天旅游，深度人文", {}), {
    dest: "成都",
    days: 4,
    style: "深度人文",
  });
  const fromProfile = parseTravelItineraryRequest("帮我重新安排一下行程，想轻松一点", { answers: { dest: "云南 5 日", style: "暴走打卡" } });
  assert.equal(fromProfile.dest, "云南");
  assert.equal(fromProfile.style, "躺平度假");
  assert.equal(parseTravelItineraryRequest("把充电宝加入行前清单", {}), null);
});

test("自定义搭子的清单、追踪、笔记对话指令能生成真实状态写回", () => {
  const customBuddy = {
    name: "厨房搭子",
    modules: [
      { id: "cap_checklist", label: "采购清单", type: "checklist", items: ["鸡蛋"] },
      { id: "cap_tracker", label: "花费", type: "tracker", metric: "花费", unit: "元" },
      { id: "cap_notes", label: "备菜笔记", type: "notes" },
    ],
  };
  const profile = { status: "active", state: { module_data: { cap_checklist: { items: [{ id: "seed_0", text: "鸡蛋", done: false }] } } } };

  const checklist = applyCustomModuleCommand({ customBuddy, profile, text: "把牛奶、西红柿加入采购清单" });
  assert.deepEqual(checklist.patch.module_data.cap_checklist.items.map((item) => item.text), ["鸡蛋", "牛奶", "西红柿"]);

  const tracker = applyCustomModuleCommand({ customBuddy, profile, text: "记录花费 35.5 元，买了牛奶" });
  assert.equal(tracker.patch.module_data.cap_tracker.entries[0].value, 35.5);
  assert.match(tracker.reply, /花费/);

  const note = applyCustomModuleCommand({ customBuddy, profile, text: "记一条备菜笔记：西红柿先焯水再去皮" });
  assert.equal(note.patch.module_data.cap_notes.entries[0].text, "西红柿先焯水再去皮");

  assert.deepEqual(extractListItemsForModule("把充电宝、护照加入清单"), ["充电宝", "护照"]);
  assert.equal(applyCustomModuleCommand({ customBuddy, profile, text: "今天天气不错" }), null);
});

test("运行中的搭子类型识别覆盖心理、命理、家庭健康与育儿", () => {
  assert.equal(detectCompanionBuddyKind({ id: "custom_a", custom: { name: "塔罗搭子", abilities: ["塔罗占卜"] } }), "tarot");
  assert.equal(detectCompanionBuddyKind({ id: "custom_b", custom: { name: "心理搭子", abilities: ["倾诉"] } }), "psychology");
  assert.equal(detectCompanionBuddyKind({ id: "custom_c", custom: { name: "命理搭子", abilities: ["八字排盘"] } }), "destiny");
  assert.equal(detectCompanionBuddyKind({ id: "custom_d", custom: { name: "家庭健康搭子", abilities: ["健康档案"] } }), "family_doctor");
  assert.equal(detectCompanionBuddyKind({ id: "custom_e", custom: { name: "育儿搭子", abilities: ["成长曲线"] } }), "parenting");
  assert.equal(detectCompanionBuddyKind({ id: "study", custom: null, profile: {} }), "study");
});
