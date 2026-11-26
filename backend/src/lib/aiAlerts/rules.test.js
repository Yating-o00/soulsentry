import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAlertRules, RECOMMENDED_POLICY, REASONS, RULE_KEYS } from "./rules.js";

const now = Date.parse("2026-11-26T12:00:00Z");
const iso = value => new Date(value).toISOString();
function fixture() {
  return {
    window: { since: iso(now - 300_000), until: iso(now) }, truncated: false,
    collection: { state: "healthy", backlog: false, lastHeartbeatAt: iso(now), createdAt: iso(now - 86_400_000), gaps: [] },
    coverage: { journalCompleteness: "unknown", incomplete: [], unplacedRequestCount: 0 },
    application: { health: "ok" },
    totals: { providerAttempts: [], businessSuccess: { numerator: 0, denominator: 0, rate: null } },
  };
}
const byKey = value => Object.fromEntries(evaluateAlertRules(value, RECOMMENDED_POLICY, now).map(item => [item.key, item]));
const provider = (name, success, error, extra = {}) => ({ provider: name, success, error, ...extra });

test("idle collection clears its own alarm while zero samples cannot recover model or business alarms", () => {
  const observations = evaluateAlertRules(fixture(), RECOMMENDED_POLICY, now);
  assert.deepEqual(observations.map(item => item.key), RULE_KEYS);
  for (const item of observations.slice(0, 3)) {
    assert.equal(item.signal, "unknown");
    assert.equal(item.reason, "insufficient_samples");
    assert.deepEqual(item.sample, { numerator: 0, denominator: 0, rate: null });
  }
  assert.equal(observations[3].signal, "clear");
  assert.equal(observations[4].signal, "clear");
  assert.ok(observations.every(item => REASONS.includes(item.reason)));
});

test("provider aggregation isolates suppliers and excludes pending and unknown attempts from error rates", () => {
  const snapshot = fixture();
  snapshot.totals.providerAttempts = [provider("kimi", 2, 3, { pending: 100 }), provider("kimi", 3, 2), provider("deepseek", 10, 0)];
  const result = byKey(snapshot);
  assert.deepEqual(result.model_kimi.sample, { numerator: 5, denominator: 10, rate: 0.5 });
  assert.equal(result.model_kimi.signal, "firing");
  assert.equal(result.model_deepseek.signal, "clear");
  assert.equal(result.model_deepseek.sample.denominator, 10);
});

test("model recovery needs the lower hysteresis threshold and enough fresh observations", () => {
  for (const [success, error, signal, reason] of [[5, 5, "firing", "model_error_rate"], [6, 4, "unknown", "hysteresis"],
    [15, 5, "clear", "model_recovered"], [1, 0, "unknown", "insufficient_samples"]]) {
    const snapshot = fixture();
    snapshot.totals.providerAttempts = [provider("kimi", success, error)];
    assert.equal(byKey(snapshot).model_kimi.signal, signal);
    assert.equal(byKey(snapshot).model_kimi.reason, reason);
  }
});

test("business failures use confirmed business counts independently from model errors and template replies", () => {
  const snapshot = fixture();
  snapshot.totals.providerAttempts = [provider("kimi", 0, 10)];
  snapshot.totals.templateFallback = { numerator: 10, denominator: 10, rate: 1 };
  snapshot.totals.incompleteUserRequests = 100;
  snapshot.totals.businessOutcomeUnknown = 100;
  snapshot.coverage.incomplete = [{ requestId: "pending", gaps: ["pending_attempt"] }];
  snapshot.coverage.unplacedRequestCount = 20;
  for (const [success, signal] of [[8, "firing"], [9, "clear"], [10, "clear"]]) {
    snapshot.totals.businessSuccess = { numerator: success, denominator: 10, rate: -1 };
    const result = byKey(snapshot);
    assert.equal(result.business_failure.signal, signal);
    assert.equal(result.business_failure.sample.numerator, 10 - success);
    assert.equal(result.business_failure.sample.denominator, 10);
    assert.equal(result.model_kimi.signal, "firing");
  }
  snapshot.totals.businessSuccess = { numerator: 17, denominator: 20 };
  assert.equal(byKey(snapshot).business_failure.reason, "hysteresis");
});

test("missing, impossible and nonfinite counts stay unknown without poisoning another provider", () => {
  for (const row of [{ provider: "kimi", success: NaN, error: 10 }, { provider: "kimi", success: 0 }, provider("kimi", -1, 10), provider("kimi", 0.5, 10)]) {
    const snapshot = fixture();
    snapshot.totals.providerAttempts = [row, provider("deepseek", 10, 0)];
    snapshot.totals.businessSuccess = { numerator: 11, denominator: 10 };
    const result = byKey(snapshot);
    assert.equal(result.model_kimi.reason, "invalid_sample");
    assert.equal(result.model_kimi.sample, null);
    assert.equal(result.model_deepseek.signal, "clear");
    assert.equal(result.business_failure.reason, "invalid_sample");
  }
  const snapshot = fixture();
  delete snapshot.totals.providerAttempts;
  delete snapshot.totals.businessSuccess;
  assert.equal(byKey(snapshot).model_kimi.reason, "invalid_sample");
  assert.equal(byKey(snapshot).business_failure.reason, "invalid_sample");
});

test("stale or malformed windows and truncated queries cannot fire or recover metric alarms", () => {
  for (const [change, reason] of [
    [s => { s.window = { since: iso(now - 600_000), until: iso(now - 300_000) }; }, "stale_window"],
    [s => { s.window.until = iso(now + 1); }, "invalid_window"],
    [s => { s.window.since = "missing"; }, "invalid_window"],
    [s => { s.truncated = true; }, "query_truncated"],
    [s => { delete s.coverage; }, "coverage_unknown"],
    [s => { s.coverage.malformed = 1; }, "coverage_gap"],
  ]) {
    const snapshot = fixture(); snapshot.totals.providerAttempts = [provider("kimi", 0, 10)];
    snapshot.totals.businessSuccess = { numerator: 10, denominator: 10 }; change(snapshot);
    const result = byKey(snapshot);
    for (const key of ["model_kimi", "model_deepseek", "business_failure"]) {
      assert.equal(result[key].signal, "unknown"); assert.equal(result[key].reason, reason); assert.equal(result[key].sample, null);
    }
    assert.equal(result.collection_unavailable.signal, "clear");
    assert.equal(result.application_unavailable.signal, "clear");
  }
});

test("collection freshness follows its policy threshold and remains independent of application availability", () => {
  for (const [state, age, signal, reason] of [["stale", 45_000, "clear", "collection_healthy"], ["healthy", 60_001, "firing", "collection_stale"],
    ["error", 0, "firing", "collection_error"], ["unknown", 0, "firing", "collection_unknown"], ["capacity", 0, "firing", "collection_capacity"],
    ["disabled", 0, "unknown", "collection_disabled"]]) {
    const snapshot = fixture(); snapshot.collection.state = state; snapshot.collection.lastHeartbeatAt = iso(now - age);
    snapshot.collection.heartbeatAgeMs = 0;
    const result = byKey(snapshot);
    assert.equal(result.collection_unavailable.signal, signal);
    assert.equal(result.collection_unavailable.reason, reason);
    assert.equal(result.application_unavailable.signal, "clear");
    if (signal !== "clear") assert.equal(result.model_kimi.signal, "unknown");
  }
  const snapshot = fixture(); snapshot.application.health = "unavailable";
  assert.equal(byKey(snapshot).application_unavailable.signal, "firing");
  assert.equal(byKey(snapshot).collection_unavailable.signal, "clear");
  snapshot.application.health = "unknown";
  assert.equal(byKey(snapshot).application_unavailable.signal, "unknown");
  delete snapshot.collection.lastHeartbeatAt;
  assert.equal(byKey(snapshot).collection_unavailable.reason, "collection_unknown");
});

test("journal backlog and unknown legacy backlog prevent both firing and resolving metric alarms", () => {
  for (const [backlog, state, reason] of [[true, "catching_up", "collection_backlog"], [true, "healthy", "collection_backlog"],
    [null, "healthy", "collection_unknown"], [undefined, "healthy", "collection_unknown"]]) {
    const snapshot = fixture(); snapshot.collection.backlog = backlog; snapshot.collection.state = state;
    snapshot.totals.providerAttempts = [provider("kimi", 0, 10), provider("deepseek", 10, 0)];
    snapshot.totals.businessSuccess = { numerator: 10, denominator: 10 };
    const result = byKey(snapshot);
    assert.equal(result.collection_unavailable.signal, "firing");
    assert.equal(result.collection_unavailable.reason, reason);
    for (const key of ["model_kimi", "model_deepseek", "business_failure"]) {
      assert.equal(result[key].signal, "unknown"); assert.equal(result[key].reason, reason);
    }
    assert.equal(result.application_unavailable.signal, "clear");
  }
});

test("failed or dead collectors retain their fault reason even when an old backlog marker remains", () => {
  for (const [state, issue, age, reason] of [["error", "error", 0, "collection_error"],
    ["catching_up", "error", 90_000, "collection_error"], ["catching_up", "capacity", 90_000, "collection_capacity"],
    ["catching_up", null, 60_001, "collection_stale"], ["stale", null, 90_000, "collection_stale"],
    ["catching_up", null, 0, "collection_backlog"]]) {
    const snapshot = fixture();
    Object.assign(snapshot.collection, { state, issue, backlog: true, lastHeartbeatAt: iso(now - age) });
    const result = byKey(snapshot);
    assert.equal(result.collection_unavailable.signal, "firing");
    assert.equal(result.collection_unavailable.reason, reason);
    assert.equal(result.business_failure.signal, "unknown");
    assert.equal(result.application_unavailable.signal, "clear");
  }
});

test("only gaps overlapping this window block evaluation; startup and retention do not suppress alarms forever", () => {
  const snapshot = fixture(); snapshot.totals.providerAttempts = [provider("kimi", 0, 10)];
  snapshot.collection.gaps = [{ code: "initial_history_unknown", detectedAt: iso(now - 86_400_000) },
    { code: "retention", until: iso(now - 86_400_000), detectedAt: iso(now) }];
  assert.equal(byKey(snapshot).model_kimi.signal, "firing");
  snapshot.collection.gaps.push({ code: "cursor_expired", since: iso(now - 400_000), until: iso(now - 200_000), detectedAt: iso(now - 100_000) });
  assert.equal(byKey(snapshot).model_kimi.reason, "coverage_gap");
  snapshot.collection.gaps = [];
  snapshot.collection.createdAt = iso(now - 200_000);
  assert.equal(byKey(snapshot).model_kimi.reason, "coverage_gap");
  snapshot.collection.createdAt = iso(now - 86_400_000);
  snapshot.collection.retainedSince = iso(now - 100_000);
  assert.equal(byKey(snapshot).model_kimi.reason, "coverage_gap");
});

test("invalid policy or clock never produces a metric health claim or echoes untrusted data", () => {
  for (const policy of [null, { ...RECOMMENDED_POLICY, modelMinSamples: NaN }, { ...RECOMMENDED_POLICY, modelErrorRate: -1 }]) {
    const result = evaluateAlertRules(fixture(), policy, now);
    assert.equal(result[0].signal, "unknown"); assert.equal(result[0].reason, "invalid_policy");
  }
  const result = evaluateAlertRules({ ...fixture(), application: { health: "private-secret" } }, RECOMMENDED_POLICY, NaN);
  assert.equal(result[0].reason, "invalid_time");
  assert.equal(result[4].reason, "application_unknown");
  assert.doesNotMatch(JSON.stringify(result), /private-secret/);
  assert.ok(result.every(item => REASONS.includes(item.reason)));
});
