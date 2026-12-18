const windows = { "15m": 15 * 60_000, "1h": 60 * 60_000, "24h": 24 * 60 * 60_000 };
export const monitorResults = new Set(["all", "completed", "recovered", "failed", "template", "pending", "unknown", "cached", "system"]);
const token = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value);
export const validMonitorId = token;
function invalid() { throw Object.assign(new Error("监控查询参数不合法"), { status: 400, code: "INVALID_MONITOR_QUERY" }); }
function integer(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^[1-9]\d{0,5}$/.test(value) || Number(value) > max) invalid();
  return Number(value);
}
function timestamp(value) {
  if (typeof value !== "string" || value.length > 40 || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) invalid();
  return new Date(value).toISOString();
}
export function parseMonitorQuery(query, now = Date.now()) {
  if (Object.keys(query).some(k => !["window", "since", "until", "route", "result", "provider", "deploymentId", "requestId", "page", "pageSize"].includes(k))) invalid();
  const window = query.window ?? "1h";
  if (!Object.hasOwn(windows, window) || typeof window !== "string") invalid();
  if ((query.since === undefined) !== (query.until === undefined)) invalid();
  const until = query.until !== undefined ? timestamp(query.until) : new Date(now).toISOString();
  const since = query.since !== undefined ? timestamp(query.since) : new Date(Date.parse(until) - windows[window]).toISOString();
  if (Date.parse(since) >= Date.parse(until) || Date.parse(until) - Date.parse(since) > windows["24h"] || Date.parse(until) > now + 60_000) invalid();
  const route = query.route ?? "all", result = query.result ?? "all", provider = query.provider ?? "all";
  if (!["all", "companion", "buddy", "heartsign", "background"].includes(route) || !monitorResults.has(result) || !["all", "kimi", "deepseek"].includes(provider)) invalid();
  for (const field of ["deploymentId", "requestId"]) if (query[field] !== undefined && !token(query[field])) invalid();
  return { window, since, until, route, result, provider, deploymentId: query.deploymentId || null, requestId: query.requestId || null,
    page: integer(query.page, 1, 10_000), pageSize: integer(query.pageSize, 20, 50) };
}

export function matchesMonitorRoute(chain, route) {
  if (route === "all") return true;
  if (route === "background") return chain.kind === "background";
  if (chain.kind !== "http") return false;
  if (route === "companion") return ["/api/companion/messages", "/api/chat", "/api/chat/"].includes(chain.route);
  if (route === "heartsign") return chain.route === "/api/functions/analyzeHeartSign";
  return /^\/api\/buddies\/:\w+\/agent$/.test(chain.route);
}
