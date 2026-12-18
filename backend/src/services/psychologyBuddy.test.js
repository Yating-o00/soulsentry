import test from "node:test";
import assert from "node:assert/strict";
import { looksLikePsychologyBuddy } from "./psychologyBuddy.js";

test("识别心理搭子，不把普通健康或摄影搭子误判", () => {
  assert.equal(looksLikePsychologyBuddy({ name: "心理搭子", abilities: ["心理测试", "倾诉与回应"] }), true);
  assert.equal(looksLikePsychologyBuddy({ name: "危机干预搭子", abilities: ["危机对话", "情绪急救"] }), true);
  assert.equal(looksLikePsychologyBuddy({ name: "摄影搭子", abilities: ["构图"] }), false);
  assert.equal(looksLikePsychologyBuddy({ name: "家庭医生", abilities: ["健康档案"] }), false);
});
