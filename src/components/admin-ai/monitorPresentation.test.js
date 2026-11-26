import test from "node:test";
import assert from "node:assert/strict";
import { collectionView, detailSummary, formatDuration, formatRate, providerGroups, queryString } from "./monitorPresentation.js";

test("empty and stale collection snapshots never imply healthy application or completed business", () => {
  assert.equal(collectionView(null).stale, true);
  assert.equal(collectionView({ state: "stale", fresh: false }).stale, true);
  assert.equal(collectionView({ state: "catching_up", backlog: true }).stale, true);
  assert.match(collectionView({ state: "catching_up", backlog: true }).title, /积压/);
  assert.match(collectionView({ state: "stale", backlog: true }).title, /过期/);
  assert.match(collectionView({ state: "error", backlog: true }).title, /异常/);
  assert.equal(collectionView({ state: "idle", fresh: true }).stale, false);
  assert.equal(detailSummary({ complete: false, attempts: [] }).business, "未知");
  assert.equal(formatRate({ numerator: 0, denominator: 0, rate: null }), "未知");
  assert.equal(formatDuration(null), "未知");
});
test("successful heart-sign analysis and template reply are presented independently", () => {
  const summary = detailSummary({ complete: true, final: { businessSuccess: true, source: "fallback", elapsedMs: 2400 } });
  assert.equal(summary.business, "已完成");
  assert.equal(summary.source, "本地模板");
  assert.equal(summary.elapsed, "2.4 秒");
});
test("incomplete requests show observation duration without inventing completion", () => {
  const summary = detailSummary({ startedAt: "2026-11-25T01:00:00Z", complete: false }, "2026-11-25T01:00:45Z");
  assert.equal(summary.observation, "45.0 秒");
  assert.equal(summary.elapsed, "尚未结束");
  assert.equal(summary.source, "尚未确认");
  assert.equal(summary.business, "未知");
  assert.equal(detailSummary({ complete: false }, "2026-11-25T01:00:45Z").observation, "未知");
});
test("provider rates count model attempts and exclude pending from the denominator", () => {
  const [kimi] = providerGroups([
    { provider: "kimi", model: "first", total: 3, success: 1, error: 1, pending: 1 },
    { provider: "kimi", model: "second", total: 1, success: 1, error: 0, pending: 0 },
  ]);
  assert.equal(kimi.total, 4);
  assert.equal(kimi.pending, 1);
  assert.equal(kimi.successRate.denominator, 3);
  assert.equal(formatRate(kimi.successRate), "66.7%");
});
test("query serializes exact IDs and omits empty filters without changing page bounds", () => {
  const query = new URLSearchParams(queryString({ window: "1h", requestId: "id/with?separator", route: "all", result: "", page: 2, pageSize: 20 }));
  assert.equal(query.get("requestId"), "id/with?separator");
  assert.equal(query.has("route"), false);
  assert.equal(query.get("page"), "2");
});
