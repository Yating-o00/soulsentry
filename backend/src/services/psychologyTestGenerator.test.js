import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGeneratedTestPrompt,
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

test("联网出题失败时回退到趣味组合题", () => {
  const fallback = fallbackGeneratedPsychologyTest("最近工作很内耗");
  assert.equal(fallback.test.type, "combo");
  assert.equal(fallback.test.fallback, true);
  assert.ok(fallback.notice.includes("联网出题"));
  assert.ok(fallback.test.questions.length > 0);
  assert.ok(fallback.test.questions[0].options.length >= 4);
  assert.ok(fallback.test.questions[0].options.every((item) => item.daily_life && item.daily_work && item.suggestion));
  assert.ok(fallback.test.combos.length > 0);
});

test("原创趣味测试出题提示强调日常场景与生活/工作解析", () => {
  const prompt = buildGeneratedTestPrompt("最近一想到上班就耗竭", "心理学视角材料");
  assert.match(prompt, /反复发生的具体时刻/);
  assert.match(prompt, /微信工作群/);
  assert.match(prompt, /daily_life/);
  assert.match(prompt, /daily_work/);
  assert.match(prompt, /suggestion/);
  assert.match(prompt, /生活里/);
  assert.match(prompt, /工作里/);
  assert.match(prompt, /不做诊断/);
});

const rawComboTest = {
  title: "周末避难所",
  category: "生活",
  tagline: "你会带哪三样东西躲进周末",
  minutes: 2,
  description: "看看你的恢复方式暴露了什么隐藏偏好。",
  question: {
    text: "如果周末只能带三样东西躲进一间小屋，你会选？",
    pick: 3,
    options: [
      {
        id: "a",
        label: "一本没看完的小说",
        interpretation: "你需要故事和情绪出口，独处时靠叙事恢复，也容易把别人的经历拿来对照自己。",
        daily_life: "周末不出门时，你可能会一口气看几章，把工作里没消化完的情绪借故事慢慢放下。",
        daily_work: "午休或通勤路上，你会靠几页书切换状态；忙到没时间读时，反而更容易觉得心里堵。",
        suggestion: "这周留一个不安排社交的晚上，读二十页书，不要求自己总结出什么道理。",
        emoji: "📖",
      },
      {
        id: "b",
        label: "一副降噪耳机",
        interpretation: "你对噪音敏感，需要主动控制输入来找回自己。",
        daily_life: "通勤或做家务时戴上耳机，你就能迅速隔绝外界，但也可能错过别人想靠近的信号。",
        daily_work: "工位嘈杂或会议太多时，你会戴上耳机进入专注；记得偶尔摘下，确认同事是否在等你回应。",
        suggestion: "每天给自己安排一段二十分钟的降噪专注时间，结束后主动和一个人说句话。",
        emoji: "🎧",
      },
      { id: "c", label: "一大包零食", interpretation: "你诚实面对即时满足，口腹之欲是你最低成本的安慰。", emoji: "🍿" },
      { id: "d", label: "一张瑜伽垫", interpretation: "你靠身体动起来的方式清理脑子里的杂音。", emoji: "🧘" },
      { id: "e", label: "一个电话", interpretation: "再独处的周末也需要一条和外界连接的线。", emoji: "📞" },
      { id: "f", label: "一盏香薰蜡烛", interpretation: "你重视氛围和仪式感，环境对了，人才能松下来。", emoji: "🕯️" },
    ],
  },
  combos: [
    {
      ids: ["a", "b", "f"],
      title: "沉浸式独處组",
      note: "你选的都是“把外界关掉”的配置，周末对你来说是重建内在秩序的空间。",
      daily_life: "你会用一整块独处时间把状态慢慢收回来，不太喜欢临时被拉出门。",
      daily_work: "工作需要连续专注时你表现很好，但连续被打断后需要更久恢复。",
      suggestion: "周末提前和身边的人约定一个「不打扰时段」，也给自己留一次轻量的线上联系。",
    },
  ],
};

test("AI 生成的组合题会被规范化并正确计分", () => {
  const test = normalizeGeneratedPsychologyTest(rawComboTest, "周末怎么恢复");
  assert.equal(test.type, "combo");
  assert.equal(test.generated, true);
  assert.equal(test.questions.length, 1);
  assert.equal(test.questions[0].pick, 3);
  assert.equal(test.questions[0].options.length, 6);
  assert.equal(test.questions[0].options[0].daily_life.includes("周末"), true);
  assert.equal(test.questions[0].options[0].daily_work.includes("通勤"), true);
  assert.equal(test.questions[0].options[0].suggestion.includes("晚上"), true);
  assert.equal(test.combos.length, 1);
  assert.equal(test.combos[0].daily_life.includes("独处"), true);
  assert.equal(test.combos[0].daily_work.includes("专注"), true);
  const result = scoreGeneratedPsychologyTest(test, { q1: ["a", "b", "f"] });
  assert.equal(result.type, "combo");
  assert.equal(result.dimensions.length, 3);
  assert.ok(result.summary.includes("沉浸式独處组"));
  assert.equal(result.dimensions[0].daily_life.includes("周末"), true);
  assert.equal(result.dimensions[0].daily_work.includes("通勤"), true);
  assert.equal(result.dimensions[0].suggestion.includes("晚上"), true);
  assert.ok(result.combo.daily_life);
  assert.ok(result.combo.daily_work);
  assert.ok(result.suggestions.length >= 1);
});

test("AI 生成的情境单选题会被规范化并正确计分", () => {
  const test = normalizeGeneratedPsychologyTest({
    title: "好友爽约你会怎么做",
    category: "社交",
    tagline: "一个情境看清你的关系模式",
    minutes: 1,
    description: "看看关系里的小意外怎么暴露你的默认反应。",
    type: "choice",
    question: {
      text: "约好见面的朋友临时爽约，而且解释得很潦草。你最可能怎么做？",
      pick: 1,
      options: [
        { id: "a", label: "自己吃顿好的", interpretation: "你不太把别人的临时变化当成对自己的否定，能独自把日子过好。", emoji: "🍜" },
        { id: "b", label: "马上约别人", interpretation: "你需要关系填补空缺，独处会让你更放大被爽约的感觉。", emoji: "📱" },
        { id: "c", label: "直接回家躺着", interpretation: "你倾向于退回自己的空间，用休息消化失望，而不是立刻找人倾诉。", emoji: "🛋️" },
      ],
    },
    combos: [],
  }, "朋友爽约");
  assert.equal(test.type, "choice");
  assert.equal(test.questions[0].pick, 1);
  assert.equal(test.questions[0].options.length, 3);
  const result = scoreGeneratedPsychologyTest(test, { q1: ["b"] });
  assert.equal(result.type, "choice");
  assert.equal(result.dimensions.length, 1);
  assert.ok(result.summary.includes("马上约别人"));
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
