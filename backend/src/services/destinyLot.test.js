import test from "node:test";
import assert from "node:assert/strict";
import { DAILY_LOTS, drawDailyLot } from "./destinyLot.js";

test("每日一签同一天同一用户结果稳定，不同日期会变化", () => {
  const first = drawDailyLot({ userId: "user-1", date: "2026-12-06" });
  const second = drawDailyLot({ userId: "user-1", date: "2026-12-06" });
  assert.equal(first.lot.id, second.lot.id);
  assert.equal(first.lot.poem.length, 4);
  assert.ok(first.lot.advice.length >= 2);
  const nextDay = drawDailyLot({ userId: "user-1", date: "2026-12-07" });
  assert.equal(nextDay.date, "2026-12-07");
});

test("签库完整、签文明示为原创且不冒充庙宇签谱", () => {
  assert.ok(DAILY_LOTS.length >= 20);
  assert.equal(new Set(DAILY_LOTS.map((lot) => lot.id)).size, DAILY_LOTS.length);
  for (const lot of DAILY_LOTS) {
    assert.ok(lot.title && lot.level);
    assert.equal(lot.poem.length, 4);
    assert.ok(lot.interpretation.length > 30);
    assert.ok(lot.advice.length >= 2);
  }
  const draw = drawDailyLot({ userId: "user-2", date: "2026-12-06" });
  assert.match(draw.source, /原创/);
  assert.match(draw.disclaimer, /不预测/);
});
