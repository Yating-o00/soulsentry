import test from "node:test";
import assert from "node:assert/strict";
import {
  getOfficialPsychologyTest,
  listOfficialPsychologyTests,
  scoreOfficialPsychologyTest,
} from "./psychologyOfficialTests.js";

test("权威题库覆盖心理健康、人格、认知与职业四大类", () => {
  const groups = listOfficialPsychologyTests();
  assert.deepEqual(groups.map((item) => item.category), ["心理健康与情绪量表", "人格测试", "智力与认知测验", "职业与状态评估", "趣味测试"]);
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

test("扩展题库包含指定量表与五套趣味测试", () => {
  const ids = listOfficialPsychologyTests().flatMap((group) => group.tests.map((test) => test.id));
  for (const id of ["official_sds", "official_sas", "official_phq2", "official_scl90", "official_mmpi", "official_epq", "official_mbti", "official_enneagram", "official_wechsler", "official_raven", "fun_social_battery", "fun_joy_source", "fun_decision_style", "fun_emotion_weather", "fun_study_style"]) {
    assert.equal(ids.includes(id), true, `${id} 应出现在题库`);
  }
  const fun = getOfficialPsychologyTest("fun_social_battery");
  assert.equal(fun.kind, "scenario");
  assert.ok(fun.questions[0].options.length >= 3);
});

test("趣味测试按选项偏好计分，MBTI 风格测试会给出类型代码", () => {
  const fun = getOfficialPsychologyTest("fun_decision_style");
  const funAnswers = Object.fromEntries(fun.questions.map((question) => [question.id, "A"]));
  const funResult = scoreOfficialPsychologyTest("fun_decision_style", funAnswers);
  assert.equal(funResult.band.key, "fun");
  assert.ok(funResult.dimensions.length >= 4);
  const mbti = getOfficialPsychologyTest("official_mbti");
  const mbtiAnswers = Object.fromEntries(mbti.questions.map((question) => [question.id, 4]));
  const mbtiResult = scoreOfficialPsychologyTest("official_mbti", mbtiAnswers);
  assert.match(mbtiResult.type_code, /^[EI][SN][TF][JP]$/);
});

test("SDS 反向题与安全项按自评阈值处理", () => {
  const sds = getOfficialPsychologyTest("official_sds");
  const answers = Object.fromEntries(sds.questions.map((question) => [question.id, 1]));
  const result = scoreOfficialPsychologyTest("official_sds", answers);
  assert.ok(result.total >= 20 && result.total <= 100);
  assert.equal(result.safety, null);
  assert.ok(result.band.label);
});
