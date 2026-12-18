import test from "node:test";
import assert from "node:assert/strict";
import { parseMonitorQuery, matchesMonitorRoute } from "./aiMonitorQuery.js";

test("admin monitor queries use explicit bounded windows and page sizes", () => {
  const now = Date.parse("2026-11-25T12:00:00Z");
  const query = parseMonitorQuery({ window: "15m", page: "2", pageSize: "50", route: "buddy" }, now);
  assert.equal(query.since, "2026-11-25T11:45:00.000Z");
  assert.equal(query.until, "2026-11-25T12:00:00.000Z");
  assert.equal(query.page, 2);
  for (const bad of [{ window: "7d" }, { since: "2026-11-25T00:00:00Z" }, { since: "2026-11-25T00:00:00", until: "2026-11-25T12:00:00Z" },
    { since: "2026-11-23T00:00:00Z", until: "2026-11-25T12:00:00Z" }, { pageSize: "100000" }, { page: "-1" }, { page: "1.5" },
    { provider: ["kimi", "deepseek"] }, { requestId: "../../private" }, { raw: "true" }, { route: "/private" }]) {
    assert.throws(() => parseMonitorQuery(bad, now), e => e.code === "INVALID_MONITOR_QUERY");
  }
});

test("entry filtering uses route templates without mixing background jobs with HTTP requests", () => {
  assert.equal(matchesMonitorRoute({ kind: "http", route: "/api/companion/messages" }, "companion"), true);
  assert.equal(matchesMonitorRoute({ kind: "http", route: "/api/buddies/:id/agent" }, "buddy"), true);
  assert.equal(matchesMonitorRoute({ kind: "http", route: "/api/functions/analyzeHeartSign" }, "heartsign"), true);
  assert.equal(matchesMonitorRoute({ kind: "background", route: "/api/chat" }, "companion"), false);
  assert.equal(matchesMonitorRoute({ kind: "background", route: "memory.job" }, "background"), true);
});
