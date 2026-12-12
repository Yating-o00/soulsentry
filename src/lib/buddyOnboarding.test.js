import test from "node:test";
import assert from "node:assert/strict";
import {
  buddyDesignFocus,
  buildOnboardingPlan,
  onboardingQuestions,
} from "./buddyOnboarding.js";

test("没有领域问题的自定义搭子按真实能力生成首聊问题", () => {
  const buddy = {
    id: "custom_fat",
    name: "减脂搭子",
    custom: true,
    abilities: ["记录体重与围度", "安排一周训练与饮食"],
    actions: ["每周陪你复盘一次"],
    questions: [
      { key: "focus_1", ask: "你最想先解决什么？", chips: ["先试试", "慢慢来", "认真推进"] },
      { key: "focus_2", ask: "你希望它怎么陪你？", chips: ["先试试", "慢慢来", "认真推进"] },
      { key: "focus_3", ask: "一周大概能投入多少时间？", chips: ["先试试", "慢慢来", "认真推进"] },
    ],
  };
  const questions = onboardingQuestions(buddy);
  assert.equal(questions[0].ask, "这段时间最想让它帮你做到什么？");
  assert.match(questions[0].chips.join(" "), /记录体重与围度|安排一周训练/);
});

test("有领域问题的自定义搭子保留自己的问法", () => {
  const questions = onboardingQuestions({
    name: "心理搭子",
    custom: true,
    questions: [
      { key: "focus", ask: "最近最想先照顾的是什么？", chips: ["情绪记录", "睡眠与压力"] },
      { key: "style", ask: "你希望它用什么方式陪你？", chips: ["先接住情绪", "温和但直接"] },
    ],
  });
  assert.deepEqual(questions.map((item) => item.ask), ["最近最想先照顾的是什么？", "你希望它用什么方式陪你？"]);
});

test("没有计划模板的自定义搭子用用户回答生成专属方案", () => {
  const plan = buildOnboardingPlan(
    {
      name: "减脂搭子",
      custom: true,
      abilities: ["记录体重与围度"],
      actions: ["每周复盘"],
      plan: {},
    },
    { goal: "减脂 5 斤", focus: "控制晚餐", style: "先轻一点" }
  );
  assert.match(plan.title, /减脂 5 斤/);
  assert.match(plan.lines.join(" "), /减脂 5 斤/);
  assert.match(plan.lines.join(" "), /控制晚餐/);
  assert.match(plan.lines.join(" "), /先轻一点/);
});

test("后端补的默认计划不会被当成个性化方案", () => {
  const plan = buildOnboardingPlan(
    {
      name: "减脂搭子",
      custom: true,
      abilities: ["记录体重与围度", "安排一周训练"],
      plan: {
        title: "「{goal}」陪伴计划",
        lines: [
          "先按「{time}」的节奏来，不把计划排满",
          "每次只推进一个最小动作，做完就算数",
          "状态不好就降级，不催你",
        ],
      },
    },
    { goal: "减脂 5 斤", style: "先轻一点" }
  );
  assert.equal(plan.title, "「减脂 5 斤」 · 专属陪伴计划");
  assert.match(plan.lines.join(" "), /减脂 5 斤/);
  assert.doesNotMatch(plan.lines.join(" "), /不把计划排满/);
  assert.match(plan.lines.join(" "), /记录体重与围度|安排一周训练/);
});

test("首聊卡展示搭子真正会用来设计的能力", () => {
  assert.match(
    buddyDesignFocus({ abilities: ["记录体重与围度", "安排训练"], actions: ["每周复盘"] }),
    /记录体重与围度/
  );
});
