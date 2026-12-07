import test from "node:test";
import assert from "node:assert/strict";
import {
  detectPsychologyTopicCategory,
  fallbackGeneratedPsychologyTest,
  normalizeGeneratedPsychologyTest,
  scoreGeneratedPsychologyTest,
} from "./psychologyTestGenerator.js";

const rawTest = {
  title: "工作电量小测试",
  tagline: "你的能量花在哪",
  minutes: 3,
  description: "看看工作里的能量分布",
  dimensions: [
    { key: "energy", label: "能量", description: "能量来源", high: "你很容易被目标点亮。", low: "你更需要稳定节奏。", suggestions: ["今天留十分钟休息"] },
    { key: "boundary", label: "边界", description: "边界感", high: "你比较能守住时间。", low: "你可能很难说不。", suggestions: ["答应前停三秒"] },
  ],
  questions: [
    { id: "q1", text: "周一早上想到工作，我通常", dimension: "energy" },
    { id: "q2", text: "任务很多时，我还能留出喘息", dimension: "energy" },
    { id: "q3", text: "下班后我还能拒绝临时安排", dimension: "boundary" },
    { id: "q4", text: "我能把工作和休息分开", dimension: "boundary" },
  ],
};

test("AI 生成的测试会被限制为安全、可计分的原创自评", () => {
  const test = normalizeGeneratedPsychologyTest(rawTest, "工作很内耗");
  assert.equal(test.generated, true);
  assert.equal(test.category, "工作");
  assert.equal(test.dimensions.length, 2);
  assert.equal(test.questions.length, 4);
  assert.equal(test.scale.length, 5);
  assert.match(test.disclaimer, /不是临床诊断/);
  const result = scoreGeneratedPsychologyTest(test, { q1: 4, q2: 4, q3: 2, q4: 2 });
  assert.equal(result.dimensions.length, 2);
  assert.equal(result.dimensions.find((item) => item.key === "energy").score, 75);
  assert.equal(result.dimensions.find((item) => item.key === "boundary").score, 25);
});

test("无效维度或题目不足时拒绝生成", () => {
  assert.throws(() => normalizeGeneratedPsychologyTest({ ...rawTest, dimensions: rawTest.dimensions.slice(0, 1) }, "工作"), /维度不足/);
  assert.throws(() => normalizeGeneratedPsychologyTest({ ...rawTest, questions: rawTest.questions.slice(0, 2) }, "工作"), /题目不足/);
  const filtered = normalizeGeneratedPsychologyTest({
    ...rawTest,
    questions: [...rawTest.questions, { id: "q5", text: "不存在的维度", dimension: "unknown" }],
  }, "工作");
  assert.equal(filtered.questions.length, 4);
});

test("联网出题失败时回退到相近的原创测试", () => {
  const fallback = fallbackGeneratedPsychologyTest("最近工作很内耗");
  assert.equal(fallback.test.id, "work");
  assert.equal(fallback.test.fallback, true);
  assert.ok(fallback.notice.includes("联网出题"));
  assert.ok(fallback.test.questions.length > 0);
});

test("按主题识别测试分类", () => {
  assert.equal(detectPsychologyTopicCategory("最近和伴侣总冷战"), "情感");
  assert.equal(detectPsychologyTopicCategory("不敢拒绝朋友"), "社交");
  assert.equal(detectPsychologyTopicCategory("总是焦虑睡不着"), "自我觉察");
  assert.equal(detectPsychologyTopicCategory("随便看看"), "生活");
});

test("模型返回中文维度键时也能正确映射题目", () => {
  const test = normalizeGeneratedPsychologyTest({
    title: "精力分配测试",
    dimensions: [
      { key: "精力", label: "精力", high: "你容易被目标点亮。", low: "你更需要稳定节奏。" },
      { key: "边界", label: "边界", high: "你能守住时间。", low: "你容易先答应别人。" },
    ],
    questions: [
      { id: "1", text: "想到工作，我通常", dimension: "精力" },
      { id: "2", text: "任务多时我还能喘息", dimension: "精力" },
      { id: "3", text: "我能拒绝临时安排", dimension: "边界" },
      { id: "4", text: "我能把工作和休息分开", dimension: "边界" },
    ],
  }, "工作");
  assert.deepEqual(test.dimensions.map((item) => item.label), ["精力", "边界"]);
  assert.equal(test.questions.filter((item) => item.dimension === test.dimensions[0].key).length, 2);
});
