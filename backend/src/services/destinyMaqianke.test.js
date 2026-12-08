import test from "node:test";
import assert from "node:assert/strict";
import { castMaqianke, MAQIANKE_PALACES } from "./destinyMaqianke.js";

test("马前课按农历月日时落六宫，并给出轻量提示", () => {
  const result = castMaqianke({ date: "2026-12-08", time: "10:30" });
  assert.ok(MAQIANKE_PALACES.some((item) => item.name === result.name));
  assert.ok(result.element);
  assert.ok(result.modern.length > 20);
  assert.ok(result.traditional.length > 10);
  assert.ok(result.yi.length >= 2);
  assert.ok(result.ji.length >= 2);
  assert.ok(result.lunar_date.includes("农历"));
  assert.ok(result.day_gan_zhi);
  assert.match(result.disclaimer, /传统/);
});

test("同一时刻落宫稳定，换时辰会得到有效落宫", () => {
  const a = castMaqianke({ date: "2026-12-08", time: "10:30" });
  const b = castMaqianke({ date: "2026-12-08", time: "10:30" });
  const c = castMaqianke({ date: "2026-12-08", time: "15:30" });
  assert.equal(a.name, b.name);
  assert.ok(MAQIANKE_PALACES.some((item) => item.name === c.name));
  assert.notEqual(a.numbers.hour, c.numbers.hour);
});
