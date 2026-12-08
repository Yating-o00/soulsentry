import test from "node:test";
import assert from "node:assert/strict";
import {
  getOfficialPsychologyTest,
  listOfficialPsychologyTests,
  scoreOfficialPsychologyTest,
} from "./psychologyOfficialTests.js";

test("权威题库覆盖心理健康、人格、认知与职业四大类", () => {
  const groups = listOfficialPsychologyTests();
  assert.deepEqual(groups.map((item) => item.category), ["心理健康与情绪量表", "人格测试", "智力与认知测验", "职业与状态评估"]);
  for (const group of groups) assert.ok(group.tests.length > 0, `${group.category} 至少有一套测试`);
  const detail = getOfficialPsychologyTest("official_cognitive");
  assert.ok(detail.questions.length > 0);
  assert.equal(detail.questions[0].answer, undefined);
});

test("PHQ-9 按公开总分区间计分，安全项会触发支持提示", () => {
  const answers = { phq1: 1, phq2: 2, phq3: 2, phq4: 2, phq5: 1, phq6: 2, phq7: 2, phq8: 1, phq9: 0 };
  const result = scoreOfficialPsychologyTest("official_phq9", answers);
  assert.equal(result.total, 13);
  assert.equal(result.band.key, "moderate");
  assert.equal(result.safety, null);
  const safety = scoreOfficialPsychologyTest("official_phq9", { ...answers, phq9: 1 });
  assert.equal(safety.safety.level, "watch");
  assert.ok(safety.safety.message.includes("12356"));
});

test("WHO-5 使用 0-100 换算分数，分数越高越好", () => {
  const result = scoreOfficialPsychologyTest("official_who5", { who1: 4, who2: 4, who3: 4, who4: 4, who5: 4 });
  assert.equal(result.total, 80);
  assert.equal(result.band.key, "good");
});

test("大五人格与职业兴趣按维度解释，不给出人格判决", () => {
  const bigFive = getOfficialPsychologyTest("official_bigfive");
  const answers = Object.fromEntries(bigFive.questions.map((question) => [question.id, 4]));
  const result = scoreOfficialPsychologyTest("official_bigfive", answers);
  assert.equal(result.dimensions.length, 5);
  assert.ok(result.summary.includes("相对突出"));
  assert.ok(result.disclaimer.includes("不是临床诊断"));
  const riasec = getOfficialPsychologyTest("official_riasec");
  const riasecAnswers = Object.fromEntries(riasec.questions.map((question) => [question.id, 3]));
  assert.equal(scoreOfficialPsychologyTest("official_riasec", riasecAnswers).dimensions.length, 6);
});

test("认知小测按答对数量计分", () => {
  const result = scoreOfficialPsychologyTest("official_cognitive", {
    cog1: "C", cog2: "D", cog3: "C", cog4: "B", cog5: "A", cog6: "B",
  });
  assert.equal(result.total, 6);
  assert.equal(result.overall, 100);
  assert.equal(result.band.key, "sharp");
});
