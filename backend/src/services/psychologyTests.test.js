import test from "node:test";
import assert from "node:assert/strict";
import { PSYCHOLOGY_TESTS, getPsychologyTest, listPsychologyTests, scorePsychologyTest } from "./psychologyTests.js";

test("心理测试覆盖性格、情感、工作、关系与自我觉察", () => {
  const categories = new Set(listPsychologyTests().map((item) => item.category));
  for (const category of ["性格", "情感", "工作", "自我觉察"]) assert.equal(categories.has(category), true);
  assert.ok(PSYCHOLOGY_TESTS.length >= 12);
  for (const category of ["性格", "情感", "工作", "自我觉察"]) {
    assert.ok(PSYCHOLOGY_TESTS.filter((item) => item.category === category).length >= 2, `${category} 至少有两套题库`);
  }
});

test("完整作答会按维度计分，反向题会反向计分", () => {
  const test = getPsychologyTest("emotion");
  const answers = Object.fromEntries(test.questions.map((question) => [question.id, 5]));
  const result = scorePsychologyTest("emotion", answers);
  assert.equal(result.dimensions.length, test.dimensions.length);
  assert.ok(result.dimensions.every((dimension) => dimension.score >= 0 && dimension.score <= 100));
  // e3、e7 是反向题，全部选 5 时这两个维度不应是满分
  assert.ok(result.dimensions.find((item) => item.key === "acceptance").score < 100);
  assert.ok(result.dimensions.find((item) => item.key === "recovery").score < 100);
});

test("未答完的测试会被拒绝，结果带非诊断声明", () => {
  assert.throws(() => scorePsychologyTest("personality", { p1: 3 }), /还有题目/);
  const test = getPsychologyTest("personality");
  const answers = Object.fromEntries(test.questions.map((question) => [question.id, 3]));
  const result = scorePsychologyTest("personality", answers);
  assert.match(result.disclaimer, /不是临床诊断/);
  assert.ok(result.summary.length > 20);
});
