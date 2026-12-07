import test from "node:test";
import assert from "node:assert/strict";
import { isPsychologyBuddy } from "./psychologyBuddy.js";

test("识别心理/情绪搭子，不误判家庭医生或命理搭子", () => {
  assert.equal(isPsychologyBuddy({ name: "心理搭子", abilities: ["心理测试"] }), true);
  assert.equal(isPsychologyBuddy({ name: "情绪陪伴搭子", abilities: ["倾诉与回应"] }), true);
  assert.equal(isPsychologyBuddy({ name: "家庭医生", slogan: "心理护理" }), false);
  assert.equal(isPsychologyBuddy({ name: "命理搭子", abilities: ["紫微斗数"] }), false);
});
