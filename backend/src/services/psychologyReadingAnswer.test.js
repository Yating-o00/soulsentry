import test from "node:test";
import assert from "node:assert/strict";
import { buildReadingAnswerFallback } from "./psychologyReadingAnswer.js";

test("个性化阅读问答的降级回答仍然围绕具体问题并附带书、案例和文案", () => {
  const answer = buildReadingAnswerFallback("我总是因为小事和伴侣冷战，不知道该怎么开口");
  assert.equal(answer.risk, "none");
  assert.ok(answer.answer.includes("伴侣") || answer.answer.includes("关系"));
  assert.ok(answer.steps.length >= 3);
  assert.ok(answer.entries.length >= 3);
  const types = new Set(answer.entries.map((entry) => entry.type));
  assert.equal(types.has("book"), true);
  assert.equal(types.has("case"), true);
  assert.equal(types.has("comfort"), true);
  assert.ok(answer.entries.every((entry) => entry.type_label));
  assert.ok(answer.affirmation.length > 0);
  assert.match(answer.disclaimer, /不是心理诊断/);
});
