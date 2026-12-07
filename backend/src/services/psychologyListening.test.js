import test from "node:test";
import assert from "node:assert/strict";
import { crisisResponse, detectPsychologyRisk } from "./psychologyListening.js";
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
