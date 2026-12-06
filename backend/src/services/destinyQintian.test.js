import test from "node:test";
import assert from "node:assert/strict";
import { normalizeQintianIntent, runQintian } from "./destinyQintian.js";

test("钦天对话识别四种意图", () => {
  assert.equal(normalizeQintianIntent("问事"), "ask");
  assert.equal(normalizeQintianIntent("流年"), "annual");
  assert.equal(normalizeQintianIntent("合盘"), "compat");
  assert.equal(normalizeQintianIntent("择吉日"), "auspicious");
  assert.equal(normalizeQintianIntent("unknown"), "ask");
});

test("流年与合盘缺少出生信息时给出可执行的补全提示", async () => {
  const annual = await runQintian({ intent: "annual" });
  assert.equal(annual.intent, "annual");
  assert.equal(annual.missing, "birth");
  assert.ok(annual.suggestions.length > 0);
  assert.match(annual.answer, /出生/);

  const compat = await runQintian({ intent: "compat", birth: { gender: "female", date: "1990-05-17", time: "08:30", calendar: "solar" } });
  assert.equal(compat.missing, "both_birth");
  assert.match(compat.answer, /两个人/);
});
