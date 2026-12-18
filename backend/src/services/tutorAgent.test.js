import test from "node:test";
import assert from "node:assert/strict";
import { dailyExploreFallback, estimateTutorHomework, runTutorHeart, sanitizeCheck, sanitizeExplore, tutorHeartFallback, tutorHeartSafety } from "./tutorAgent.js";

test("教陪作业估时会按年级、科目、数量与难度给出时间", () => {
  const plan = estimateTutorHomework({
    grade: "三年级",
    assignments: [
      { id: "a", subject: "数学", title: "练习册", type: "课后作业", quantity: 2, difficulty: 2 },
      { id: "b", subject: "语文", title: "生字", type: "抄写", quantity: 1, difficulty: 1 },
    ],
  });
  assert.equal(plan.items.length, 2);
  assert.ok(plan.items.every((item) => item.estimated_minutes >= 8 && item.estimated_minutes <= 70));
  assert.ok(plan.total_minutes >= 16);
  assert.ok(plan.focus_block_minutes > 0);
  assert.ok(plan.segments >= 1);
  assert.match(plan.suggestion, /分钟/);
});

test("心灵树洞识别自伤风险并直接给出安全支持，不调用 AI", async () => {
  assert.equal(tutorHeartSafety("今天很开心").level, "normal");
  assert.equal(tutorHeartSafety("我不想活了").level, "crisis");
  const response = await runTutorHeart({ grade: "三年级", message: "我不想活了" });
  assert.equal(response.source, "safety");
  assert.equal(response.safety.level, "crisis");
  assert.match(response.reply, /12356/);
  assert.match(response.follow_up, /信任的大人/);
});

test("作业检查会整理逐题坐标、题数与正确率", () => {
  const report = sanitizeCheck({
    summary: "30 题全对，计算很稳。",
    score: 100,
    total_count: 30,
    correct_count: 30,
    wrong_count: 0,
    marks: [
      { index: "1", status: "correct", x: 0.05, y: 0.2, w: 0.2, h: 0.04 },
      { index: "2", status: "correct", x: 0.4, y: 0.2, width: 0.2, height: 0.04 },
      { index: "3", status: "wrong", x: 1.2, y: 2, w: 0.3, h: 0.1 },
    ],
  }, {});
  assert.equal(report.total_count, 30);
  assert.equal(report.correct_count, 30);
  assert.equal(report.wrong_count, 0);
  assert.equal(report.accuracy, 100);
  assert.equal(report.score, 100);
  assert.equal(report.marks.length, 2);
  assert.equal(report.marks[1].w, 0.2);
});

test("作业坐标兼容百分比和中文判定", () => {
  const report = sanitizeCheck({
    marks: [
      { index: "1", status: "正确", x: 5, y: 10, w: 20, h: 5 },
      { index: "2", status: "错误", x: 40, y: 10, w: 20, h: 5 },
    ],
  }, {});
  assert.equal(report.total_count, 2);
  assert.equal(report.correct_count, 1);
  assert.equal(report.wrong_count, 1);
  assert.equal(report.accuracy, 50);
  assert.equal(report.marks[0].status, "correct");
  assert.equal(report.marks[1].status, "wrong");
  assert.equal(report.marks[0].x, 0.05);
  assert.equal(report.marks[0].y, 0.1);
});

test("缺少汇总字段时，作业检查会用坐标推断题数", () => {
  const report = sanitizeCheck({
    marks: [
      { index: "1", status: "correct", x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
      { index: "2", status: "wrong", x: 0.4, y: 0.1, w: 0.2, h: 0.05 },
      { index: "3", status: "unclear", x: 0.7, y: 0.1, w: 0.2, h: 0.05 },
    ],
  }, {});
  assert.equal(report.total_count, 3);
  assert.equal(report.correct_count, 1);
  assert.equal(report.wrong_count, 1);
  assert.equal(report.accuracy, 33);
});

test("互动兜底每天包含双语对话和编程案例", () => {
  const explore = dailyExploreFallback("2026-12-10");
  assert.equal(explore.cards.length, 6);
  const bilingual = explore.cards.find((card) => card.category === "双语练习");
  const coding = explore.cards.find((card) => card.category === "编程辅导");
  const codingThinking = explore.cards.find((card) => card.category === "编程思维");
  assert.match(bilingual.example, /Good morning/);
  assert.match(bilingual.example, /中文对照/);
  assert.match(coding.example, /伪代码|重复执行/);
  assert.ok(codingThinking === undefined || codingThinking.example.length > 0);
});

test("互动内容保留模型案例，缺失时按类别补上具体示例", () => {
  const explore = sanitizeExplore({
    theme: "测试主题",
    cards: [
      { category: "双语练习", title: "测试双语", why: "w", activity: "演一遍" },
      { category: "编程辅导", title: "测试编程", why: "w", activity: "写程序", example: "repeat 3 times: print('hi')" },
      { category: "阅读拓展", title: "测试阅读", why: "w", activity: "读故事", example: "自定义阅读示例" },
    ],
    deep_questions: [{ subject: "数学", question: "1+1 为什么等于 2？", hint: "" }],
  }, dailyExploreFallback("2026-12-10"));
  assert.equal(explore.cards.length, 3);
  assert.match(explore.cards[0].example, /Good morning/);
  assert.equal(explore.cards[1].example, "repeat 3 times: print('hi')");
  assert.equal(explore.cards[2].example, "自定义阅读示例");
  assert.match(explore.deep_questions[0].question, /1\+1/);
});

test("心灵树洞兜底回应对家人、朋友和低落情绪给出具体回应", () => {
  const family = tutorHeartFallback("今天妈妈把苹果削好了皮给我", { level: "normal" });
  assert.equal(family.source, "fallback");
  assert.match(family.reply, /妈妈/);
  assert.ok(family.follow_up);

  const lonely = tutorHeartFallback("今天有点难过，没人陪我", { level: "normal" });
  assert.match(lonely.reply, /情绪/);
  assert.equal(lonely.safety.level, "normal");

  const empty = tutorHeartFallback("", { level: "normal" });
  assert.ok(empty.reply.length > 0);
  assert.ok(empty.disclaimer);
});
