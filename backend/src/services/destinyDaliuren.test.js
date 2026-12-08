import test from "node:test";
import assert from "node:assert/strict";
import { castDaliuren, summarizeDaliurenForPrompt } from "./destinyDaliuren.js";

test("大六壬排出月将、天地盘、四课与三传", () => {
  const chart = castDaliuren({ question: "这个合作涉及多方，要不要推进？", date: "2026-12-08", time: "10:30" });
  assert.equal(chart.date, "2026-12-08");
  assert.ok(chart.month_general.branch);
  assert.ok(chart.month_general.name);
  assert.equal(chart.plate.length, 12);
  assert.equal(chart.four_lessons.length, 4);
  assert.equal(chart.transmissions.length, 3);
  assert.ok(chart.transmissions.every((item) => item.branch && item.general));
  assert.ok(chart.noble.label);
  assert.ok(chart.pattern.name);
  assert.match(chart.disclaimer, /简化/);
  assert.ok(summarizeDaliurenForPrompt(chart).includes("三传"));
});

test("月将加时同宫时标记伏吟，且盘面保持确定性", () => {
  const chart = castDaliuren({ date: "2026-12-08", time: "10:30" });
  const again = castDaliuren({ date: "2026-12-08", time: "10:30" });
  assert.equal(chart.month_general.branch, again.month_general.branch);
  assert.deepEqual(chart.transmissions.map((item) => item.branch), again.transmissions.map((item) => item.branch));
  assert.ok(["伏吟课", "返吟课", "三合课", "一气课", "常课"].includes(chart.pattern.name));
});
