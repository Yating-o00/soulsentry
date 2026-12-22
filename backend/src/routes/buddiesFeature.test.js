import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAgentPrompt,
  buildFeatureDegradedPayload,
  buildProjectTaskData,
  ensureTraceableFeatureSources,
  inferFeatureMode,
  isReusableBuddyCollabTask,
  isTraceableReferenceUrl,
  layoutModuleSchema,
  looksLikePaperBuddy,
  parseFamilyHealthMeasurement,
  parseParentingMeasurement,
  parseRunningMeasurement,
  sanitizeFeatureArtifact,
  sanitizeFeatureUpdate,
  sanitizeVoiceCalibration,
  wantsFullText,
} from "./buddies.js";

test("智能功能结果保留案例详情、来源、可点击按钮和步骤完成状态", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "劳动合同违法解除案例",
    layout: "list",
    cards: [
      {
        title: "张某诉某公司案",
        kind: "案例",
        status: "现行有效",
        body: "公司违法解除，被判支付赔偿金。",
        detail: "案号：（2025）京01民终123号；法院：北京市第一中级人民法院；裁判要旨：……",
        source: "中国裁判文书网",
        source_url: "https://wenshu.court.gov.cn/example",
      },
    ],
    steps: [
      {
        title: "核对案号",
        detail: "确认案号与法院",
        done: true,
        action: { label: "核验来源", type: "verify", prompt: "核验这两个案例的来源链接是否可打开" },
      },
      {
        title: "整理事实",
        detail: "按时间线整理",
        action: { label: "查看原文", type: "open_source", url: "https://wenshu.court.gov.cn/example" },
      },
    ],
    actions: [
      { label: "展开案例", prompt: "展开第一个案例的裁判要旨和事实" },
    ],
    tips: ["仅做资料整理，不替代律师意见"],
  });
  assert.equal(artifact.layout, "list");
  assert.equal(artifact.cards[0].kind, "案例");
  assert.equal(artifact.cards[0].status, "现行有效");
  assert.equal(artifact.cards[0].detail.includes("裁判要旨"), true);
  assert.equal(artifact.cards[0].source, "中国裁判文书网");
  assert.equal(artifact.cards[0].source_url, "https://wenshu.court.gov.cn/example");
  assert.equal(artifact.steps[0].done, true);
  assert.equal(artifact.steps[1].done, false);
  assert.equal(artifact.steps[0].action.type, "verify");
  assert.equal(artifact.steps[0].action.label, "核验来源");
  assert.equal(artifact.steps[1].action.type, "open_source");
  assert.equal(artifact.steps[1].action.url, "https://wenshu.court.gov.cn/example");
  assert.equal(artifact.actions[0].label, "展开案例");
});

test("功能生成超时时保留用户的具体问题，不再回「你先告诉我最想解决哪一步」", () => {
  const payload = buildFeatureDegradedPayload({
    feature: { label: "案例检索", instructions: "检索案例、对接法条和同类案例" },
    lastUserText: "请展开指导案例105号的案号、法院、裁判要旨与关联法条",
    webReferences: [
      { title: "中国裁判文书网", url: "https://wenshu.court.gov.cn/example" },
    ],
  });
  assert.ok(!payload.reply.includes("你先告诉我最想先解决哪一步"));
  assert.equal(payload.degraded, true);
  assert.equal(payload.artifact.layout, "list");
  assert.equal(payload.artifact.cards[0].source_url, "https://wenshu.court.gov.cn/example");
  assert.ok(payload.artifact.actions.some((action) => action.label === "继续展开"));
  assert.ok(payload.artifact.actions.some((action) => action.label === "查同类案例"));
  assert.ok(payload.artifact.followups.includes("核对法条是否失效"));
});

test("功能生成超时且没有来源时，也给出可继续操作的重试结果", () => {
  const payload = buildFeatureDegradedPayload({
    feature: { label: "案例检索" },
    lastUserText: "帮我查指导案例105号",
  });
  assert.equal(payload.artifact.cards.length, 1);
  assert.match(payload.artifact.cards[0].detail, /案号|法条/);
  assert.ok(payload.artifact.actions.some((action) => action.label === "继续展开"));
  assert.ok(!payload.reply.includes("完整展开——你先告诉我"));
});

test("旧版论文修改功能会自动识别为论文模式，文献检索保持普通模式", () => {
  assert.equal(inferFeatureMode({ label: "论文修改", hint: "按领域生成方案", instructions: "根据用户已上传的论文段落，分析论证进度。" }), "paper");
  assert.equal(inferFeatureMode({ label: "文献检索", instructions: "根据用户在左侧选中的论文句子或段落论点，检索相关学术文献。" }), "guide");
  assert.equal(inferFeatureMode({ label: "英语口语陪练", instructions: "围绕日常场景用英语对话。" }), "language");
  assert.equal(inferFeatureMode({ label: "菜单", instructions: "根据冰箱食材推荐菜。" }), "guide");
});

test("AI 调整功能时保留没被要求改的字段", () => {
  const current = {
    label: "训练计划",
    hint: "按身体状态排训练",
    instructions: "先问目标和器械，再给一周训练。",
    placeholder: "说说目标",
    examples: ["排一周训练"],
    icon: "dumbbell",
    mode: "guide",
    web_research: true,
  };
  const updated = sanitizeFeatureUpdate(
    { instructions: "先问膝盖是否有伤，再按伤势调整训练量。", summary: "增加膝盖伤询问" },
    current,
    { text: "先问我膝盖有没有伤" }
  );
  assert.equal(updated.label, "训练计划");
  assert.equal(updated.hint, "按身体状态排训练");
  assert.equal(updated.icon, "dumbbell");
  assert.equal(updated.mode, "guide");
  assert.match(updated.instructions, /膝盖/);
  assert.equal(updated.summary, "增加膝盖伤询问");
});

test("AI 调整功能可以切换口语模式", () => {
  const updated = sanitizeFeatureUpdate(
    { label: "英语陪练", mode: "language", web_research: false },
    { label: "练习", instructions: "练英语。", mode: "guide" },
    { text: "改成英语口语陪练" }
  );
  assert.equal(updated.mode, "language");
  assert.equal(updated.web_research, false);
  assert.equal(updated.label, "英语陪练");
});

test("语音校准只接受接近原句的识别修正", () => {
  const accepted = sanitizeVoiceCalibration(
    {
      text: "I went to the park yesterday.",
      changes: [{ from: "go", to: "went", reason: "时态识别" }],
      confidence: 0.9,
    },
    "I go to the park yesterday",
    "en-US"
  );
  assert.equal(accepted.changed, true);
  assert.equal(accepted.text, "I went to the park yesterday.");
  assert.equal(accepted.changes.length, 1);

  const translated = sanitizeVoiceCalibration(
    { text: "我昨天去了公园。" },
    "I went to the park yesterday",
    "en-US"
  );
  assert.equal(translated.degraded, true);
  assert.equal(translated.text, "I went to the park yesterday");

  const expanded = sanitizeVoiceCalibration(
    { text: "好的，我来帮你完整规划一份详细的训练方案，包括动作、组数、次数和休息时间。" },
    "帮我排训练",
    "zh-CN"
  );
  assert.equal(expanded.degraded, true);
  assert.equal(expanded.text, "帮我排训练");
});

test("法条没有明确效力状态时默认标记为待核实", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "法条",
    cards: [{ title: "劳动合同法第四十七条", kind: "法条", detail: "经济补偿按工作年限计算。" }],
  });
  assert.equal(artifact.cards[0].status, "待核实");
});

test("不安全的来源链接会被丢弃", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "案例",
    cards: [{ title: "案例一", detail: "详情", source_url: "javascript:alert(1)" }],
  });
  assert.equal(artifact.cards[0].source_url, null);
});

test("只允许能直达具体内容的来源链接，首页和搜索结果页不算", () => {
  assert.equal(isTraceableReferenceUrl("https://wenshu.court.gov.cn/"), false);
  assert.equal(isTraceableReferenceUrl("https://www.baidu.com/s?wd=指导案例105号"), false);
  assert.equal(isTraceableReferenceUrl("https://www.court.gov.cn/"), false);
  assert.equal(
    isTraceableReferenceUrl("https://wenshu.court.gov.cn/website/wenshu/181107ANFZ0BXSK4/index.html?docId=abc123"),
    true
  );
  assert.equal(isTraceableReferenceUrl("https://flk.npc.gov.cn/detail2.html?ZmY4MDgxODE3YzExZmY="), true);
  assert.equal(isTraceableReferenceUrl("https://www.chinacourt.org/article/detail/2023/01/id/1234567.shtml"), true);
  assert.equal(isTraceableReferenceUrl("https://www.itslaw.com/detail?judgementId=abc123"), true);
  assert.equal(isTraceableReferenceUrl("https://example.com/detail"), false);
});

test("降级结果不会把泛来源链接当成案例原文", () => {
  const payload = buildFeatureDegradedPayload({
    feature: { label: "案例检索" },
    lastUserText: "查指导案例105号",
    webReferences: [
      { title: "中国裁判文书网首页", url: "https://wenshu.court.gov.cn/" },
      { title: "百度搜索结果", url: "https://www.baidu.com/s?wd=指导案例105号" },
      {
        title: "指导案例105号原文",
        url: "https://wenshu.court.gov.cn/website/wenshu/181107ANFZ0BXSK4/index.html?docId=abc123",
      },
    ],
  });
  assert.equal(payload.references.length, 1);
  assert.ok(payload.references[0].url.includes("docId=abc123"));
  assert.equal(payload.artifact.cards.length, 1);
  assert.ok(payload.artifact.cards[0].source_url.includes("docId=abc123"));
});

test("只有泛来源链接时降级结果不展示不可追溯的来源卡", () => {
  const payload = buildFeatureDegradedPayload({
    feature: { label: "案例检索" },
    lastUserText: "查指导案例105号",
    webReferences: [
      { title: "中国裁判文书网首页", url: "https://wenshu.court.gov.cn/" },
    ],
  });
  assert.deepEqual(payload.references, []);
  assert.equal(payload.artifact.cards[0].title, "继续展开这个主题");
});

test("模型写出首页或搜索页链接时会被清掉，并提示按案号核对", () => {
  const artifact = ensureTraceableFeatureSources(sanitizeFeatureArtifact({
    title: "指导案例105号",
    cards: [{
      title: "指导案例105号",
      kind: "案例",
      detail: "裁判要旨……",
      source: "中国裁判文书网",
      source_url: "https://wenshu.court.gov.cn/",
    }],
    steps: [{
      title: "核对原文",
      action: { label: "查看原文", type: "open_source", url: "https://www.baidu.com/s?wd=指导案例105号" },
    }],
  }));
  assert.equal(artifact.cards[0].source_url, null);
  assert.equal(artifact.steps[0].action.url, null);
  assert.equal(artifact.steps[0].action.label, "核验原文");
  assert.ok(artifact.tips.some((tip) => tip.includes("原文详情页")));
});

test("本次检索来源里的具体案例详情页链接会保留", () => {
  const url = "https://wenshu.court.gov.cn/website/wenshu/181107ANFZ0BXSK4/index.html?docId=abc123";
  const artifact = ensureTraceableFeatureSources(
    sanitizeFeatureArtifact({
      title: "指导案例105号",
      cards: [{ title: "指导案例105号", kind: "案例", source_url: url }],
    }),
    [{ url }]
  );
  assert.equal(artifact.cards[0].source_url, url);
  assert.equal(artifact.tips.some((tip) => tip.includes("原文详情页")), false);
});

test("模型自造的、不在本次检索来源里的具体链接也会被清掉", () => {
  const artifact = ensureTraceableFeatureSources(
    sanitizeFeatureArtifact({
      title: "指导案例105号",
      cards: [{
        title: "指导案例105号",
        kind: "案例",
        source_url: "https://wenshu.court.gov.cn/website/wenshu/181107ANFZ0BXSK4/index.html?docId=not-in-search",
      }],
    }),
    [{ url: "https://wenshu.court.gov.cn/website/wenshu/181107ANFZ0BXSK4/index.html?docId=abc123" }]
  );
  assert.equal(artifact.cards[0].source_url, null);
});

test("学习搭子认领会按考试或生活目标创建每日共同学习约定", () => {
  const task = buildProjectTaskData("study", {
    goal: "减脂",
    why: "想更健康",
    task: "练 1 组动作",
    mins: "30 分钟",
  });
  assert.equal(task.category, "checkin");
  assert.match(task.title, /每日学习 · 减脂/);
  assert.match(task.description, /练 1 组动作/);
  assert.match(task.description, /想更健康/);
  assert.equal(task.extra.buddy_id, "study");
  assert.equal(task.extra.repeat_rule, "daily");
});

test("论文搭子即使没显式声明打卡，也会创建每日学习打卡约定", () => {
  const paper = {
    name: "论文搭子",
    slogan: "每天写一点，月底不熬夜",
    abilities: ["逐句对照文献", "给下一节框架"],
    capabilities: [{ key: "chat" }],
  };
  assert.equal(looksLikePaperBuddy(paper), true);
  const task = buildProjectTaskData("custom_paper", { topic: "第三章" }, paper);
  assert.equal(task.category, "checkin");
  assert.equal(task.extra.repeat_rule, "daily");
  assert.equal(task.extra.checkin_kind, "paper");

  const normal = buildProjectTaskData("custom_photo", {}, {
    name: "摄影搭子",
    slogan: "每周拍一个主题",
    capabilities: [{ key: "chat" }],
  });
  assert.equal(looksLikePaperBuddy(normal), false);
  assert.equal(normal.category, "personal");
  assert.equal(normal.extra.repeat_rule, undefined);
});

test("家庭医生的录入、护理、问诊、用药与报告都生成安全的结构化提示词", () => {
  const member = {
    name: "爸爸",
    relation: "父亲",
    birth_date: "1965-01-01",
    allergies: "青霉素",
    conditions: "高血压",
  };
  const base = {
    member,
    records: [{ date: "2026-12-04", metrics: [{ type: "blood_pressure", label: "血压", value: "135/85", unit: "mmHg" }] }],
    medications: [{ name: "氨氯地平", dose: "5mg", frequency: "每日一次" }],
    request: "最近血压有点高",
  };
  const buddyMeta = { name: "家庭医生搭子", custom: true, expertise: "家庭健康管理" };

  const extract = buildAgentPrompt("custom_family", "family_health", { ...base, action: "extract" }, "gentle", {}, buddyMeta);
  assert.match(extract.prompt, /"records"/);
  assert.match(extract.prompt, /"metrics"/);
  assert.match(extract.prompt, /不要臆造数值/);

  const care = buildAgentPrompt("custom_family", "family_health", { ...base, action: "care" }, "gentle", {}, buddyMeta);
  assert.match(care.prompt, /运动护理/);
  assert.match(care.prompt, /饮食护理/);
  assert.match(care.prompt, /"red_flags"/);

  const consult = buildAgentPrompt("custom_family", "family_health", { ...base, action: "consult" }, "gentle", {}, buddyMeta);
  assert.match(consult.systemPrompt, /不做诊断/);
  assert.match(consult.systemPrompt, /120/);
  assert.match(consult.systemPrompt, /用药必须安全/);
  assert.match(consult.prompt, /"urgency"/);
  assert.match(consult.prompt, /"care_pathway"/);
  assert.match(consult.prompt, /"history_considerations"/);
  assert.match(consult.prompt, /"medication_plan"/);
  assert.match(consult.prompt, /过敏史/);
  assert.match(consult.prompt, /在服药物/);
  assert.match(consult.prompt, /处方药/);
  assert.match(consult.prompt, /red 时不要给家庭自行用药方案/);
  assert.match(consult.prompt, /过敏史：青霉素/);
  assert.match(consult.prompt, /氨氯地平/);

  const medication = buildAgentPrompt("custom_family", "family_health", { ...base, action: "medication" }, "gentle", {}, buddyMeta);
  assert.match(medication.prompt, /"contraindications"/);
  assert.match(medication.prompt, /"interactions"/);
  assert.match(medication.systemPrompt, /处方药/);

  const report = buildAgentPrompt("custom_family", "family_health", { ...base, action: "report" }, "gentle", {}, buddyMeta);
  assert.match(report.prompt, /"risk_level"/);
  assert.match(report.prompt, /"abnormal_findings"/);
  assert.match(report.prompt, /"reference_range"/);
  assert.match(report.prompt, /"action_plan"/);
  assert.match(report.prompt, /"lifestyle_advice"/);
  assert.match(report.systemPrompt, /不诊断/);
  assert.match(report.prompt, /不能编造任何数值/);

  const tcm = buildAgentPrompt("custom_family", "family_health", { ...base, action: "tcm" }, "gentle", {}, buddyMeta);
  assert.match(tcm.prompt, /"constitution"/);
  assert.match(tcm.prompt, /"acupoints"/);
  assert.match(tcm.prompt, /"seasonal_wellness"/);
  assert.match(tcm.prompt, /"wellness_tips"/);
  assert.match(tcm.systemPrompt, /治未病/);
  assert.match(tcm.systemPrompt, /不开具中药处方/);

  const chat = buildAgentPrompt("custom_family", "chat", { messages: [{ role: "user", content: "帮我看看爸爸的报告" }] }, "gentle", {}, { ...buddyMeta, family_doctor: true });
  assert.match(chat.prompt, /family_health_medication/);
  assert.match(chat.systemPrompt, /中医问诊/);
});

test("厨房搭子接住家庭医生的菜单后，提示词要求产出七天可执行饮食规划", () => {
  const prompt = buildAgentPrompt(
    "custom_kitchen",
    "handoff",
    {
      handoff: {
        from_buddy_name: "家庭医生搭子",
        title: "爸爸的一周饮食菜单",
        summary: "高血压，少盐，青霉素过敏",
        items: [{ title: "周一早餐" }, { title: "采购清单" }],
        source_text: "周一：早餐燕麦粥、午餐番茄牛肉面、晚餐清蒸鱼。\n周二：早餐鸡蛋羹……",
      },
    },
    "gentle",
    {},
    { name: "厨房搭子", abilities: ["一周菜谱", "按现有食材做饭"] }
  );
  assert.match(prompt.systemPrompt, /厨房/);
  assert.match(prompt.systemPrompt, /一周饮食规划/);
  assert.match(prompt.systemPrompt, /周一至周日/);
  assert.match(prompt.systemPrompt, /早餐、午餐、晚餐和加餐/);
  assert.match(prompt.systemPrompt, /采购清单/);
  assert.match(prompt.systemPrompt, /确认收到/);
  assert.match(prompt.prompt, /"plan_type"/);
});

test("用户明确要全文时才放宽详情长度，平时仍保持紧凑", () => {
  assert.equal(wantsFullText("请给我这个案例的全文信息"), true);
  assert.equal(wantsFullText("查看案例原文"), true);
  assert.equal(wantsFullText("我要全部内容，不要摘要"), true);
  assert.equal(wantsFullText("帮我查一下劳动合同的案例"), false);

  const detail = "裁".repeat(2200);
  const value = "法".repeat(1000);
  const raw = {
    title: "全文",
    cards: [{ title: "案例", detail, sections: [{ label: "裁判理由", value }] }],
  };
  const compact = sanitizeFeatureArtifact(raw);
  assert.equal(compact.cards[0].detail.length, 900);
  assert.equal(compact.cards[0].sections[0].value.length, 500);
  const full = sanitizeFeatureArtifact(raw, { fullText: true });
  assert.ok(full.cards[0].detail.length >= 2000);
  assert.ok(full.cards[0].sections[0].value.length >= 900);
});

test("分享搭子只复用真正的协同约定，不复用认领时的项目约定", () => {
  const projectTask = { metadata: { _extraFields: { buddy_id: "custom_x" } } };
  const collabTask = { metadata: { collab: { scenario: "friends" }, _extraFields: { buddy_id: "custom_x" } } };
  const otherBuddyCollab = { metadata: { collab: {}, _extraFields: { buddy_id: "custom_y" } } };
  assert.equal(isReusableBuddyCollabTask(projectTask, "custom_x"), false);
  assert.equal(isReusableBuddyCollabTask(collabTask, "custom_x"), true);
  assert.equal(isReusableBuddyCollabTask(otherBuddyCollab, "custom_x"), false);
});

test("心理搭子删除默认模块后保存自定义布局，不会因为专业模块类型被拒", () => {
  const parsed = layoutModuleSchema.safeParse({
    modules: [
      { id: "today", label: "今天", type: "notes" },
      { id: "collab", label: "协同", type: "checklist" },
      { id: "psych-test", label: "心理测试", type: "psych_test" },
      { id: "psych-reading", label: "心理阅读", type: "psych_reading" },
      { id: "psych-listen", label: "倾诉与回应", type: "psych_listen" },
    ],
    archived: [
      { id: "emotion-review", label: "情绪复盘清单", type: "checklist" },
      { id: "emotion-tracker", label: "情绪数值追踪", type: "tracker" },
    ],
  });
  assert.equal(parsed.success, true);
  assert.deepEqual(parsed.data.modules.map((item) => item.type), ["notes", "checklist", "psych_test", "psych_reading", "psych_listen"]);
});

test("育儿身高体重可以从主对话原文兜底提取", () => {
  assert.deepEqual(parseParentingMeasurement("孩子今天身高 105.5cm，体重 17.5kg，记到成长曲线"), {
    date: null,
    height_cm: 105.5,
    weight_kg: 17.5,
    note: "",
  });
  const half = parseParentingMeasurement("宝宝身高1米05，体重35斤");
  assert.equal(half.height_cm, 105);
  assert.equal(half.weight_kg, 17.5);
  assert.equal(parseParentingMeasurement("孩子身高多少算正常？"), null);
  assert.equal(parseParentingMeasurement("今天学了30分钟"), null);
  const barePair = parseParentingMeasurement("今天小孩的身高体重是1.2和45，帮我自动录入");
  assert.equal(barePair.height_cm, 120);
  assert.equal(barePair.weight_kg, 22.5);
});

test("家庭健康指标可以从主对话原文兜底提取", () => {
  const parsed = parseFamilyHealthMeasurement("爸爸血压135/85，心率72，帮我记到家庭医生");
  assert.equal(parsed.member_name, "爸爸");
  assert.deepEqual(parsed.metrics.map((item) => item.type), ["blood_pressure", "heart_rate"]);
  assert.equal(parsed.metrics[0].value, "135/85");
  assert.equal(parseFamilyHealthMeasurement("今天天气怎么样"), null);
});

test("跑步距离和用时可以从主对话原文兜底提取", () => {
  assert.deepEqual(parseRunningMeasurement("今天跑步5.2公里，用时32分钟，心率148"), {
    distance_km: 5.2,
    duration_min: 32,
    avg_hr: 148,
    date: null,
    note: "",
  });
  assert.equal(parseRunningMeasurement("跑了1小时5分钟").duration_min, 65);
  assert.equal(parseRunningMeasurement("今天配速5分30，状态不错"), null);
});

test("跑步问题不会被当成已完成数据", () => {
  assert.equal(parseRunningMeasurement("跑5公里要多久"), null);
  assert.equal(parseRunningMeasurement("我今天跑了5公里，记一下").distance_km, 5);
});

test("所有搭子对话都注入领域专业知识和说人话的沟通要求", () => {
  const psych = buildAgentPrompt("custom_psych", "chat", { messages: [], context: "" }, "gentle", {}, {
    name: "心理搭子",
    custom: true,
    expertise: "情绪陪伴与自我觉察",
    abilities: ["倾诉", "认知行为练习"],
  });
  assert.match(psych.systemPrompt, /CBT/);
  assert.match(psych.systemPrompt, /依恋/);
  assert.match(psych.systemPrompt, /像朋友一样自然聊天/);
  assert.match(psych.systemPrompt, /不写成分析报告/);
  assert.match(psych.systemPrompt, /温柔型/);
  assert.match(psych.systemPrompt, /严格型/);
  assert.match(psych.systemPrompt, /战友型/);
  assert.match(psych.systemPrompt, /接住感受/);
  assert.match(psych.systemPrompt, /不评判/);
  assert.match(psych.systemPrompt, /情绪与诉求/);
  assert.match(psych.systemPrompt, /不要每轮都进入辅导结构/);
  assert.doesNotMatch(psych.systemPrompt, /run_parse/);
  assert.match(psych.prompt, /像真实聊天一样/);

  const study = buildAgentPrompt("study", "chat", { messages: [], context: "" }, "strict", {}, {});
  assert.match(study.systemPrompt, /检索练习/);
  assert.match(study.systemPrompt, /费曼/);
  assert.match(study.systemPrompt, /先判断用户此刻的情绪/);
  assert.match(study.systemPrompt, /今天的最小动作/);
  assert.match(study.systemPrompt, /不用每轮刻意鼓励/);
  assert.match(study.prompt, /普通闲聊 80-150 字/);
  assert.match(study.prompt, /180-320 字/);
  assert.match(study.prompt, /先回应情绪和真实诉求/);
  assert.match(study.prompt, /不要套模板/);

  const reading = buildAgentPrompt("reading", "chat", { messages: [{ role: "user", content: "我觉得家宅其实是记忆的容器" }], context: "书架在读（1 本）：《空间的诗学》第 120 / 300 页" }, "gentle", {}, {});
  assert.match(reading.systemPrompt, /共读场景/);
  assert.match(reading.systemPrompt, /独立判断或延伸/);
  assert.match(reading.systemPrompt, /不要套「先肯定再提问」的讲书模板/);
  assert.match(reading.systemPrompt, /不要编造原文、页码或作者原话/);
  assert.match(reading.prompt, /真正的对话/);
  assert.match(reading.prompt, /160-400 字/);
  assert.match(reading.prompt, /不要套讲书模板/);
  assert.doesNotMatch(reading.systemPrompt, /先判断用户此刻的情绪/);
});

test("口语剧场与实时翻译模块类型可以通过布局校验并随布局保存", () => {
  const parsed = layoutModuleSchema.safeParse({
    modules: [
      { id: "今天" },
      { id: "协同" },
      { id: "language_theater" },
      { id: "language_translate" },
    ],
    archived: [
      { id: "language_theater", label: "口语剧场", type: "language_theater", icon: "clapperboard" },
      { id: "language_translate", label: "实时翻译", type: "language_translate", icon: "languages" },
    ],
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.archived[0].type, "language_theater");
  assert.equal(parsed.data.archived[1].type, "language_translate");
});
