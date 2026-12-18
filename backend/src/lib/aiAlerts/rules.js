export const RULE_KEYS = Object.freeze([
  "model_kimi", "model_deepseek", "business_failure", "collection_unavailable", "application_unavailable",
]);
export const REASONS = Object.freeze([
  "model_error_rate", "model_recovered", "business_failure_rate", "business_recovered",
  "insufficient_samples", "hysteresis", "invalid_sample", "invalid_policy", "invalid_time",
  "invalid_window", "stale_window", "query_truncated", "coverage_unknown", "coverage_gap",
  "collection_disabled", "collection_stale", "collection_error", "collection_unknown",
  "collection_capacity", "collection_backlog", "collection_healthy", "application_unavailable", "application_healthy", "application_unknown",
]);
export const RECOMMENDED_POLICY = Object.freeze({
  windowMs: 300_000, modelMinSamples: 10, modelErrorRate: 0.5,
  businessMinSamples: 10, businessFailureRate: 0.2, collectionStaleMs: 60_000,
  consecutiveFailures: 2, consecutiveRecoveries: 2, cooldownMs: 1_800_000, pollMs: 30_000,
});

const count = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => count(value) && value > 0;
const timestamp = value => typeof value === "string" && Number.isFinite(Date.parse(value)) ? Date.parse(value) : NaN;
const observation = (key, signal, reason, sample = null) => ({ key, signal, sample, reason });
const sample = (numerator, denominator) => ({ numerator, denominator, rate: denominator ? numerator / denominator : null });

function validPolicy(policy) {
  return policy && ["windowMs", "modelMinSamples", "businessMinSamples", "collectionStaleMs"].every(key => positive(policy[key]))
    && ["modelErrorRate", "businessFailureRate"].every(key => Number.isFinite(policy[key]) && policy[key] > 0 && policy[key] <= 1);
}

function collectionObservation(collection, policy, now) {
  const key = "collection_unavailable";
  if (collection?.state === "disabled") return observation(key, "unknown", "collection_disabled");
  if (!Number.isFinite(now)) return observation(key, "unknown", "invalid_time");
  if (!validPolicy(policy)) return observation(key, "unknown", "invalid_policy");
  if (collection?.issue === "capacity" || collection?.state === "capacity") return observation(key, "firing", "collection_capacity");
  if (collection?.issue === "error" || collection?.state === "error") return observation(key, "firing", "collection_error");
  if (!["healthy", "stale", "catching_up"].includes(collection?.state)) return observation(key, "firing", "collection_unknown");
  const heartbeat = timestamp(collection.lastHeartbeatAt);
  if (!Number.isFinite(heartbeat) || heartbeat > now) return observation(key, "firing", "collection_unknown");
  // The page's reader may mark stale before this independently configured alarm
  // threshold. Derive age from the heartbeat, never from its cached age field.
  if (now - heartbeat > policy.collectionStaleMs) return observation(key, "firing", "collection_stale");
  if (collection?.backlog === true || collection?.state === "catching_up") return observation(key, "firing", "collection_backlog");
  if (collection?.backlog !== false) return observation(key, "firing", "collection_unknown");
  return observation(key, "clear", "collection_healthy");
}

function metricBlock(snapshot, policy, now, collection) {
  if (!validPolicy(policy)) return "invalid_policy";
  if (!Number.isFinite(now)) return "invalid_time";
  const since = timestamp(snapshot?.window?.since), until = timestamp(snapshot?.window?.until);
  if (!Number.isFinite(since) || !Number.isFinite(until) || until - since !== policy.windowMs || until > now) return "invalid_window";
  if (now - until > policy.collectionStaleMs) return "stale_window";
  if (collection.signal !== "clear") return collection.reason;
  if (snapshot?.truncated === true) return "query_truncated";
  const coverage = snapshot?.coverage;
  if (snapshot?.truncated !== false || !coverage || typeof coverage !== "object" || Array.isArray(coverage)) return "coverage_unknown";
  for (const key of ["malformed", "rejected"]) {
    if (coverage[key] !== undefined && !count(coverage[key])) return "coverage_unknown";
    if (coverage[key] > 0) return "coverage_gap";
  }
  const collectionInfo = snapshot.collection;
  for (const key of ["createdAt", "retainedSince"]) {
    if (collectionInfo[key] == null) continue;
    const at = timestamp(collectionInfo[key]);
    if (!Number.isFinite(at)) return "coverage_unknown";
    if (at > since) return "coverage_gap";
  }
  if (!Array.isArray(collectionInfo.gaps)) return "coverage_unknown";
  for (const gap of collectionInfo.gaps) {
    if (!gap || typeof gap !== "object" || Array.isArray(gap)) return "coverage_unknown";
    // Retention removes history before its cutoff; a point gap affects only the
    // window containing it. Historic gaps must not suppress alerts forever.
    if (gap.code === "retention") {
      const cutoff = timestamp(gap.until);
      if (!Number.isFinite(cutoff)) return "coverage_unknown";
      if (cutoff > since) return "coverage_gap";
      continue;
    }
    const start = timestamp(gap.since ?? gap.detectedAt), end = timestamp(gap.until ?? gap.detectedAt);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return "coverage_unknown";
    if (start < until && end >= since) return "coverage_gap";
  }
  // Incomplete/undated requests are already excluded from the business metric;
  // journalCompleteness=unknown is expected and is not proof of an active gap.
  return null;
}

function rateObservation(key, value, minimum, threshold, firing, clear) {
  if (!value) return observation(key, "unknown", "invalid_sample");
  if (value.denominator < minimum) return observation(key, "unknown", "insufficient_samples", value);
  if (value.rate >= threshold) return observation(key, "firing", firing, value);
  if (value.rate <= threshold / 2) return observation(key, "clear", clear, value);
  return observation(key, "unknown", "hysteresis", value);
}

function providerSample(rows, provider) {
  if (!Array.isArray(rows)) return null;
  let success = 0, error = 0;
  for (const row of rows) {
    if (row?.provider !== provider) continue;
    if (!count(row.success) || !count(row.error)) return null;
    success += row.success; error += row.error;
    if (!count(success + error)) return null;
  }
  return sample(error, success + error);
}

function businessSample(metric) {
  if (!metric || !count(metric.numerator) || !count(metric.denominator) || metric.numerator > metric.denominator) return null;
  return sample(metric.denominator - metric.numerator, metric.denominator);
}

export function evaluateAlertRules(snapshot, policy = RECOMMENDED_POLICY, now = Date.now()) {
  const collection = collectionObservation(snapshot?.collection, policy, now);
  const blocked = metricBlock(snapshot, policy, now, collection);
  const models = ["kimi", "deepseek"].map(provider => blocked
    ? observation(`model_${provider}`, "unknown", blocked)
    : rateObservation(`model_${provider}`, providerSample(snapshot?.totals?.providerAttempts, provider),
      policy.modelMinSamples, policy.modelErrorRate, "model_error_rate", "model_recovered"));
  const business = blocked ? observation("business_failure", "unknown", blocked)
    : rateObservation("business_failure", businessSample(snapshot?.totals?.businessSuccess),
      policy.businessMinSamples, policy.businessFailureRate, "business_failure_rate", "business_recovered");
  const health = snapshot?.application?.health;
  const application = health === "ok" ? observation("application_unavailable", "clear", "application_healthy")
    : health === "unavailable" ? observation("application_unavailable", "firing", "application_unavailable")
      : observation("application_unavailable", "unknown", "application_unknown");
  return [...models, business, collection, application];
}
