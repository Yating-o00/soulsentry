import test from "node:test";
import assert from "node:assert/strict";
import { crisisResponse, detectPsychologyRisk, detectPsychologyStage, professionalFields } from "./psychologyListening.js";
import { anonymousAlias } from "./psychologyWall.js";

test("危机表达会优先进入安全支持，而不是普通解读", () => {
  assert.equal(detectPsychologyRisk("我不想活了，想结束生命"), "high");
  assert.equal(detectPsychologyRisk("最近撑不住，很绝望"), "watch");
  assert.equal(detectPsychologyRisk("今天工作有点累，但还好"), "none");
  const response = crisisResponse();
  assert.equal(response.risk, "high");
  assert.ok(response.actions.join(" ").includes("12356"));
  assert.ok(response.actions.join(" ").includes("120"));
});

test("匿名别名稳定且不包含用户标识", () => {
  const alias = anonymousAlias("user-123");
  assert.equal(alias, anonymousAlias("user-123"));
  assert.ok(alias.length >= 2);
  assert.ok(!alias.includes("user-123"));
});

test("倾诉会按照见、理解、接纳、提升分级，危机优先安全", () => {
  assert.equal(detectPsychologyStage("刚刚被领导当众骂了，我现在特别难受"), "see");
  assert.equal(detectPsychologyStage("我不知道这段关系到底怎么了，总是反复想"), "understand");
  assert.equal(detectPsychologyStage("都是我的错，我真没用，讨厌这样的自己"), "accept");
  assert.equal(detectPsychologyStage("我想改变，但不知道怎么拒绝别人"), "grow");
  const crisis = crisisResponse();
  assert.equal(crisis.stage, "safety");
  assert.equal(crisis.stage_label, "安全优先");
  assert.ok(crisis.stage_guidance.join(" ").includes("12356"));
});


test("每个陪伴阶段都有专业视角、具体建议和可练习技术", () => {
  for (const stage of ["see", "understand", "accept", "grow"]) {
    const fields = professionalFields(stage);
    assert.ok(fields.professional_view.length > 40, stage);
    assert.ok(fields.guidance.length >= 3, stage);
    assert.ok(fields.guidance.every((item) => item.title && item.detail), stage);
    assert.ok(fields.technique?.name, stage);
    assert.ok(fields.technique.steps.length >= 3, stage);
  }
});
