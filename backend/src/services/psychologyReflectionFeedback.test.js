import test from "node:test";
import assert from "node:assert/strict";
import { buildReflectionFallback } from "./psychologyReflectionFeedback.js";

test("照见反馈的降级内容包含多视角、两面、真善美与现实责任", () => {
  const feedback = buildReflectionFallback({
    event: { fact: "会议上提出想法后没人回应", interpretation: "大家觉得我很差", emotion: "委屈", intensity: 7 },
    review: { newBelief: "我需要先确认事实，而不是替别人下结论", responsibility: "我可以主动问一句是否理解" },
    experiment: { action: "会后问一位同事是否听清" },
  });
  assert.ok(feedback.affirmation.includes("你愿意"));
  assert.equal(feedback.reframes.length, 3);
  assert.ok(feedback.reframes.some((item) => item.lens.includes("对方")));
  assert.ok(feedback.reframes.some((item) => item.lens.includes("更大")));
  assert.ok(feedback.both_sides.length >= 2);
  assert.ok(feedback.goodness.length >= 2);
  assert.ok(feedback.responsibility.mine.includes("主动问"));
  assert.ok(feedback.responsibility.not_mine.includes("不属于") || feedback.responsibility.not_mine.includes("边界"));
  assert.ok(feedback.responsibility.next);
  assert.match(feedback.caveat, /不是心理诊断/);
});
