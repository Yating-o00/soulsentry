import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { parseMonitorQuery, validMonitorId } from "../lib/aiMonitorQuery.js";
import { getReleaseIdentity, readReleaseIdentity } from "../lib/releaseIdentity.js";
import { createMonitorGateway } from "../lib/aiMonitorGateway.js";
import { readMonitorView } from "../lib/aiMonitorReadView.js";
import { sanitizeGap } from "../lib/aiMonitor/metadata.js";
import { RULE_KEYS } from "../lib/aiAlerts/rules.js";

function unavailableCollection(configured) {
  return { state: configured ? "unknown" : "disabled", lastHeartbeatAt: null, lastEventAt: null, gaps: [],
    available: false, note: configured ? "采集索引当前不可读取，状态未知" : "尚未配置监控采集索引" };
}
let gateway, gatewayFile, gatewayAlertFile;
function openReader() {
  const file = process.env.AI_MONITOR_DB_PATH;
  if (!file) return null;
  const alertFile = process.env.AI_ALERTS_STATE_PATH || null;
  if (!gateway || gatewayFile !== file || gatewayAlertFile !== alertFile) {
    gateway?.dispose(); gateway = createMonitorGateway(file, { alertFile }); gatewayFile = file; gatewayAlertFile = alertFile;
  }
  return gateway;
}
function publicAlerts(value) {
  const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
  return {
    state: ['healthy', 'stale', 'unknown', 'disabled', 'error'].includes(value?.state) ? value.state : process.env.AI_ALERTS_STATE_PATH ? 'unknown' : 'disabled',
    channel: 'in_app', heartbeatAt: date(value?.heartbeatAt), lastEvalAt: date(value?.lastEvalAt), lastDeliveryAt: date(value?.lastDeliveryAt),
    issue: ['capacity', 'delivery_failed', 'delivery_retrying', 'state_unavailable', 'error'].includes(value?.issue) ? value.issue : null,
    counts: { pending: count(value?.counts?.pending), failed: count(value?.counts?.failed), delivered: count(value?.counts?.delivered) },
    rules: Array.isArray(value?.rules) ? value.rules.filter(r => RULE_KEYS.includes(r.key)).slice(0, 5).map(r => ({
      key: r.key, signal: ['firing', 'clear', 'unknown'].includes(r.signal) ? r.signal : 'unknown',
      active: Boolean(r.incidentId), openedAt: date(r.openedAt), lastObservedAt: date(r.lastObservedAt),
    })) : [],
  };
}
function publicCollection(value) {
  const date = input => typeof input === "string" && Number.isFinite(Date.parse(input)) ? new Date(input).toISOString() : null;
  const number = input => Number.isFinite(input) && input >= 0 ? input : null;
  return {
    state: ["healthy", "catching_up", "stale", "unknown", "disabled", "error"].includes(value?.state) ? value.state : "unknown",
    backlog: typeof value?.backlog === 'boolean' ? value.backlog : null,
    issue: ["capacity", "error"].includes(value?.issue) ? value.issue : null,
    lastHeartbeatAt: date(value?.lastHeartbeatAt), lastEventAt: date(value?.lastEventAt), updatedAt: date(value?.updatedAt),
    createdAt: date(value?.createdAt), retainedSince: date(value?.retainedSince), heartbeatAgeMs: number(value?.heartbeatAgeMs),
    retentionDays: number(value?.retentionDays), maxBytes: number(value?.maxBytes), journalCompleteness: "unknown",
    gaps: Array.isArray(value?.gaps) ? value.gaps.slice(-100).map(sanitizeGap) : [],
  };
}
async function probeApplication() {
  try {
    const port = Number(process.env.PORT || 3001);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid port");
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1000), redirect: "error" });
    const result = await response.json();
    return { health: response.ok && result.ok === true ? "ok" : "unavailable", checkedAt: new Date().toISOString(), release: getReleaseIdentity() };
  } catch {
    return { health: "unknown", checkedAt: new Date().toISOString(), release: getReleaseIdentity() };
  }
}

// Auth middleware is injected only by local integration tests. The exported
// product router always verifies the current application role from the DB.
export function createAdminAiMonitorRouter({ auth = requireAuth, readerFactory = openReader, applicationHealth = probeApplication,
  frontendIdentity = () => readReleaseIdentity(process.env.AI_MONITOR_FRONTEND_IDENTITY_PATH || "/var/www/soulsentry/release-identity.json"), now = () => Date.now() } = {}) {
  const router = Router();
  let active = 0, healthCache = null, healthAt = 0, healthPromise = null;
  const requestsByAdmin = new Map();
  router.use(auth, (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.user?.role !== "ADMIN") return res.status(403).json({ error: "FORBIDDEN", message: "需要管理员权限" });
    const time = now();
    for (const [id, bucket] of requestsByAdmin) if (time - bucket.at > 10_000) requestsByAdmin.delete(id);
    const id = req.user.id;
    const bucket = requestsByAdmin.get(id) || { at: time, count: 0 };
    if (bucket.count >= 40 || requestsByAdmin.size > 1000) {
      res.setHeader("Retry-After", "10");
      return res.status(429).json({ error: "MONITOR_RATE_LIMIT", message: "查询过于频繁，请稍后重试" });
    }
    bucket.count++; requestsByAdmin.set(id, bucket);
    if (active >= 4) return res.status(503).json({ error: "MONITOR_BUSY", message: "监控查询繁忙，请稍后重试" });
    next();
  });
  async function application() {
    if (healthCache && now() - healthAt < 10_000) return healthCache;
    if (!healthPromise) healthPromise = Promise.resolve().then(applicationHealth).then(value => {
      healthAt = now(); healthCache = value; return value;
    }).finally(() => { healthPromise = null; });
    return healthPromise;
  }
  function endpoint(handler) {
    return async (req, res) => {
      active++;
      let reader;
      try {
        try { reader = readerFactory(); } catch { /* A missing index is unknown, never healthy. */ }
        const result = await handler(req, reader);
        return res.json({ ...result, generatedAt: new Date(now()).toISOString() });
      } catch (error) {
        if (error.status === 400) return res.status(400).json({ error: error.code, message: "监控查询参数不合法" });
        if (error.status === 404) return res.status(404).json({ error: "MONITOR_REQUEST_NOT_FOUND", message: "未找到该请求，可能未采集或已超出留存范围" });
        return res.status(503).json({ error: "MONITOR_UNAVAILABLE", message: "监控索引当前不可读取，请稍后重试" });
      } finally {
        try { reader?.close(); } catch { /* A close failure never reveals storage paths. */ }
        active--;
      }
    };
  }
  async function view(reader, operation, options = {}) {
    if (!reader) {
      const empty = { status: () => unavailableCollection(Boolean(process.env.AI_MONITOR_DB_PATH)),
        queryWindow: () => ({ records: [], collection: unavailableCollection(Boolean(process.env.AI_MONITOR_DB_PATH)), truncated: false }),
        queryRequestId: () => ({ records: [], collection: unavailableCollection(Boolean(process.env.AI_MONITOR_DB_PATH)), truncated: false }), getChain: () => null };
      if (operation === "detail") throw Object.assign(new Error("index unavailable"), { status: 503 });
      return readMonitorView(empty, operation, options, now());
    }
    const value = reader.view ? await reader.view(operation, options, now()) : readMonitorView(reader, operation, options, now());
    if (value.notFound) throw Object.assign(new Error("not found"), { status: 404 });
    return value;
  }
  router.get("/overview", endpoint(async (req, reader) => {
    const options = parseMonitorQuery(req.query, now());
    const value = await view(reader, "overview", options);
    return { ...value, collection: publicCollection(value.collection), application: await application() };
  }));
  router.get("/requests", endpoint(async (req, reader) => {
    const options = parseMonitorQuery(req.query, now());
    const value = await view(reader, "requests", options);
    return { ...value, collection: publicCollection(value.collection) };
  }));
  router.get("/requests/:deploymentId/:requestId", endpoint(async (req, reader) => {
    // '~' is outside the valid deployment-ID alphabet and represents missing
    // legacy identity without colliding with a real deployment name.
    if ((req.params.deploymentId !== "~" && !validMonitorId(req.params.deploymentId)) || !validMonitorId(req.params.requestId) || Object.keys(req.query).length) {
      throw Object.assign(new Error("invalid id"), { status: 400, code: "INVALID_MONITOR_QUERY" });
    }
    const value = await view(reader, "detail", { ...req.params, deploymentId: req.params.deploymentId === "~" ? null : req.params.deploymentId });
    return { ...value, collection: publicCollection(value.collection) };
  }));
  router.get("/status", endpoint(async (req, reader) => {
    if (Object.keys(req.query).length) throw Object.assign(new Error("invalid query"), { status: 400, code: "INVALID_MONITOR_QUERY" });
    let value;
    try { value = await view(reader, "status"); }
    catch { value = { collection: { state: "error", issue: "error" } }; }
    return { collection: publicCollection(value.collection), alerts: publicAlerts(value.alerts),
      application: await application(), frontend: frontendIdentity() };
  }));
  return router;
}

export const adminAiMonitorRouter = createAdminAiMonitorRouter();
