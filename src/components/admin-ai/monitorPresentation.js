export const WINDOWS = [{ value: "15m", label: "近 15 分钟" }, { value: "1h", label: "近 1 小时" }, { value: "24h", label: "近 24 小时" }];
export const RESULTS = {
  completed: "业务完成", recovered: "回退后完成", failed: "业务失败", template: "模板回复",
  pending: "处理中", unknown: "待核实", cached: "缓存", system: "系统回执",
};
export const ROUTES = { companion: "今日小助手", buddy: "搭子文本聊天", heartsign: "心签分析" };
export const SOURCES = { ai: "模型", fallback: "本地模板", cached: "缓存", cache: "缓存", system: "系统回执", local: "本地处理", error: "错误", unknown: "尚未确认" };
export const REASONS = { insufficient_balance: "上游余额不足", rate_limited: "上游限流", authentication_error: "上游鉴权失败", upstream_error: "上游服务错误", timeout: "超时", empty_response: "空响应", invalid_json: "JSON 解析失败", network_error: "网络错误", unknown: "未知错误" };
export const GAP_LABELS = { initial_history_unknown: "采集前历史覆盖未知", cursor_expired: "journal 游标已失效", collector_restart: "采集器重启", source_error: "日志来源读取失败", malformed_event: "事件格式无法解析", oversize_event: "事件超过采集大小上限", capacity: "索引达到容量上限", retention: "历史已按留存策略清理", request_event_limit: "单请求事件超过上限", boot_changed: "观察到系统重启", missing_identity: "缺少发布或请求身份", missing_request_start: "缺少请求开始事件", missing_request_completion: "缺少最终业务结果", legacy_records: "旧版追踪记录", missing_timestamp: "缺少事件时间", duplicate_request_completion: "重复的业务结束事件", missing_attempt_start: "缺少模型尝试开始事件", pending_attempt: "模型尝试未结束", attempt_call_mismatch: "逻辑调用关联不一致", missing_attempt_records: "缺少模型尝试记录", index_truncated: "索引事件被截断", query_limit: "查询事件被截断" };
export function gapLabel(gap) {
  return typeof gap === "string" ? GAP_LABELS[gap] || gap : GAP_LABELS[gap?.code] || "采集缺口";
}

export function routeLabel(route) {
  if (ROUTES[route]) return ROUTES[route];
  if (route?.startsWith("/api/companion") || route === "/api/chat/") return ROUTES.companion;
  if (route?.startsWith("/api/buddies")) return ROUTES.buddy;
  if (route?.includes("analyzeHeartSign")) return ROUTES.heartsign;
  return route || "未知入口";
}
export const formatCount = value => Number.isFinite(value) ? new Intl.NumberFormat("zh-CN").format(value) : "—";
export const formatRate = metric => metric?.denominator > 0 && Number.isFinite(metric.rate) ? `${(metric.rate * 100).toFixed(1)}%` : "未知";
export const formatDuration = value => Number.isFinite(value) && value >= 0 ? value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(1)} 秒` : "未知";
export function formatTime(value) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("zh-CN", { hour12: false }) : "未知";
}
export const sourceLabel = source => SOURCES[source] || "尚未确认";

export function queryString(values) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== "" && value !== undefined && value !== null && value !== "all") query.set(key, String(value));
  return query.toString();
}

export function collectionView(collection) {
  if (collection?.state === "stale") return { title: "采集快照已过期 · 当前未知", stale: true, tone: "unknown" };
  if (collection?.state === "unknown") return { title: "采集状态未知 · 覆盖待核实", stale: true, tone: "unknown" };
  if (collection?.state === "error") return { title: "采集异常 · 覆盖待核实", stale: true, tone: "unknown" };
  if (collection?.state === "catching_up" || collection?.backlog === true) return { title: "采集正在追赶积压 · 当前覆盖待核实", stale: true, tone: "unknown" };
  if (!collection || ["unavailable", "disabled"].includes(collection.state) || collection.enabled === false) return { title: collection?.state === "disabled" ? "采集尚未启用" : "采集状态未知", stale: true, tone: "unknown" };
  const state = collection.state || collection.health;
  const stale = collection.stale === true || collection.fresh === false || ["stale", "stopped", "error", "unavailable", "unknown"].includes(state);
  if (stale) return { title: "采集快照已过期 · 当前未知", stale: true, tone: "unknown" };
  if (collection.fresh === true || ["fresh", "healthy", "idle", "running", "ok"].includes(state)) return { title: state === "idle" ? "采集器运行中 · 近期无新事件" : "采集器运行中", stale: false, tone: "normal" };
  return { title: "采集状态待核实", stale: true, tone: "unknown" };
}

export function providerGroups(attempts = []) {
  const groups = new Map();
  for (const row of attempts) {
    if (!["kimi", "deepseek"].includes(row.provider)) continue;
    if (!groups.has(row.provider)) groups.set(row.provider, { provider: row.provider, total: 0, success: 0, error: 0, pending: 0, late: 0, models: [] });
    const group = groups.get(row.provider);
    for (const field of ["total", "success", "error", "pending", "late"]) group[field] += Number.isFinite(row[field]) ? row[field] : 0;
    if (row.model && !group.models.includes(row.model)) group.models.push(row.model);
  }
  return [...groups.values()].map(group => ({ ...group, completed: group.success + group.error, successRate: { numerator: group.success, denominator: group.success + group.error, rate: group.success + group.error > 0 ? group.success / (group.success + group.error) : null } }));
}

export function detailSummary(chain, observedAt) {
  const final = chain?.final;
  const observationStart = chain?.startedAt || chain?.events?.find(event => event.timestamp)?.timestamp;
  const observedMs = Date.parse(observedAt) - Date.parse(observationStart);
  return {
    business: final?.businessSuccess === true ? "已完成" : final?.businessSuccess === false ? "未完成" : "未知",
    source: final ? sourceLabel(final.source) : "尚未确认",
    elapsed: final ? formatDuration(final.elapsedMs) : "尚未结束",
    observation: !final ? formatDuration(observedMs) : null,
    completeness: chain?.complete ? "已观察到完整追踪链路" : "记录不完整，需核实",
  };
}
