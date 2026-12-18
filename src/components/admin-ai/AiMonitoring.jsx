import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowRight, CheckCircle2, Copy, Database, LockKeyhole, RefreshCw, Search, ShieldAlert, Timer, TriangleAlert } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { httpRequest } from "@/api/httpClient";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RESULTS, ROUTES, REASONS, WINDOWS, collectionView, detailSummary, formatCount, formatDuration, formatRate, formatTime, gapLabel, providerGroups, queryString, routeLabel, sourceLabel } from "./monitorPresentation";

const PREFIX = "/api/admin/ai-monitor";
const panelClass = "border-[#dce3f0] bg-white text-[#384877]";
const selectClass = "h-9 min-w-0 rounded-md border border-[#dce3f0] bg-white px-2 text-xs text-[#384877] focus:outline-none focus:ring-2 focus:ring-[#384877]/40";
const inputClass = "h-9 min-w-0 rounded-md border border-[#dce3f0] bg-white px-3 text-xs text-[#384877] placeholder:text-[#384877]/50 focus:outline-none focus:ring-2 focus:ring-[#384877]/40";

function Badge({ result, children }) {
  const tone = ["completed", "cached"].includes(result) ? "bg-emerald-50 text-emerald-800"
    : ["failed", "template", "recovered"].includes(result) ? "bg-amber-50 text-amber-900" : "bg-[#EEF2FF] text-[#384877]";
  return <span className={`inline-flex rounded-md px-2 py-1 text-xs ${tone}`}>{children || RESULTS[result] || "待核实"}</span>;
}

function Empty({ children = "此时间窗没有可查询的请求。无数据不能证明调用正常。" }) {
  return <div className="px-5 py-12 text-center text-sm leading-7 text-[#384877]/65">{children}</div>;
}
function QueryError({ query, onRetry }) {
  if (!query.isError) return null;
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
    <span>{query.data ? "更新失败，保留上次快照。当前状态待核实。" : "运行记录暂时无法读取，请重试。"}</span>
    <Button size="sm" variant="outline" onClick={onRetry}>重试</Button>
  </div>;
}
function CoverageNotice({ data }) {
  const unplaced = data?.coverage?.unplacedRequestCount;
  if (!data?.truncated && !(unplaced > 0)) return null;
  return <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
    {data.truncated && <p>本次查询样本已截断，以上数量和比率仅代表已读取样本，请缩小时间范围继续核实。</p>}
    {unplaced > 0 && <p>索引中另有 {formatCount(unplaced)} 个请求缺少可用时间，未计入时间窗口统计；可使用完整请求 ID 查找。</p>}
  </div>;
}
function Stat({ icon: Icon, label, value, note }) {
  return <Card className={panelClass}><CardContent className="p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2 text-xs text-[#384877]/70"><span>{label}</span><Icon className="h-4 w-4" /></div>
    <div className="my-3 text-2xl font-semibold tabular-nums">{value}</div>
    <div className="text-xs leading-5 text-[#384877]/65">{note}</div>
  </CardContent></Card>;
}
function Field({ label, children }) {
  return <><dt className="text-xs text-[#384877]/60">{label}</dt><dd className="min-w-0 break-words text-xs leading-5 [overflow-wrap:anywhere]">{children ?? "未知"}</dd></>;
}

function RequestsTable({ items = [], onSelect }) {
  return <div className="w-full overflow-x-auto"><table className="w-full text-left text-xs">
    <thead className="border-y border-[#e5eaf3] bg-[#f7f9fe] text-[#384877]/60"><tr>
      {["请求 / 时间", "入口", "模型路径", "最终结果", "响应耗时", ""].map((label, index) => <th key={index} className="whitespace-nowrap px-4 py-3 font-normal">{label}</th>)}
    </tr></thead><tbody>{items.map(item => <tr key={`${item.deploymentId}/${item.requestId}`} className="border-b border-[#edf0f7] last:border-0 hover:bg-[#f8faff]">
      <td className="max-w-64 px-4 py-4"><button type="button" onClick={() => onSelect(item)} className="block max-w-56 truncate text-left font-mono text-xs text-[#384877] underline-offset-4 hover:underline" title={item.requestId}>{item.requestId}</button><div className="mt-1 whitespace-nowrap text-[#384877]/55">{formatTime(item.startedAt || item.finishedAt)}</div></td>
      <td className="whitespace-nowrap px-4 py-4">{routeLabel(item.route)}{item.kind === "background" && <div className="mt-1 text-[#384877]/55">后台任务</div>}{item.oldFrontend && <div className="mt-1 text-amber-800">来自旧前端</div>}</td>
      <td className="px-4 py-4"><div className="flex min-w-24 flex-wrap items-center gap-1">{item.providers?.length ? item.providers.map((provider, index) => <React.Fragment key={`${provider}-${index}`}>{index > 0 && <ArrowRight className="h-3 w-3 text-[#384877]/40" />}<span>{provider === "deepseek" ? "DeepSeek" : provider === "kimi" ? "Kimi" : provider}</span></React.Fragment>) : <span className="text-[#384877]/55">未观察到模型尝试</span>}</div><div className="mt-1 text-[#384877]/55">{formatCount(item.attemptCount)} 次尝试{item.pendingAttempts > 0 ? ` · ${item.pendingAttempts} 未结束` : ""}</div></td>
      <td className="whitespace-nowrap px-4 py-4"><Badge result={item.result} /></td>
      <td className="whitespace-nowrap px-4 py-4 tabular-nums">{formatDuration(item.elapsedMs)}</td>
      <td className="px-4 py-4"><Button size="sm" variant="ghost" onClick={() => onSelect(item)} aria-label={`查看请求 ${item.requestId} 详情`}>详情<ArrowRight className="ml-1 h-3 w-3" /></Button></td>
    </tr>)}</tbody>
  </table></div>;
}

function Overview({ query, onRetry, onSelect, onShowRequests }) {
  const data = query.data;
  const totals = data?.totals;
  const providers = useMemo(() => providerGroups(totals?.providerAttempts), [totals?.providerAttempts]);
  return <div className="space-y-5">
    <QueryError query={query} onRetry={onRetry} />
    <CoverageNotice data={data} />
    {query.isLoading ? <Empty>正在读取运行概览…</Empty> : <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Activity} label="业务请求数" value={formatCount(totals?.userRequests)} note={`完整 ${formatCount(totals?.completeUserRequests)} · 不完整 ${formatCount(totals?.incompleteUserRequests)}`} />
        <Stat icon={CheckCircle2} label="业务完成率" value={formatRate(totals?.businessSuccess)} note={`${formatCount(totals?.businessSuccess?.numerator)} / ${formatCount(totals?.businessSuccess?.denominator)} 个已确认完整请求 · 结果未知 ${formatCount(totals?.businessOutcomeUnknown)}`} />
        <Stat icon={TriangleAlert} label="模板回复次数" value={formatCount(totals?.templateFallback?.numerator)} note="分析完成与最终回复来源分别判断" />
        <Stat icon={Timer} label="P95 响应耗时" value={formatDuration(totals?.latencyMs?.p95)} note={`${formatCount(totals?.latencyMs?.samples)} 个有效耗时样本`} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]">
        <Card className={panelClass}><CardHeader className="pb-2"><CardTitle className="text-sm">请求趋势</CardTitle></CardHeader><CardContent>
          {data?.trend?.some(row => row.total > 0) ? <div className="h-52 w-full" aria-label="请求数及需要关注的请求趋势">
            <ResponsiveContainer width="100%" height="100%"><AreaChart data={data.trend} margin={{ top: 12, right: 8, bottom: 0, left: -22 }}>
              <CartesianGrid stroke="#e7ecf5" vertical={false} /><XAxis dataKey="at" tickFormatter={value => new Date(value).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })} tick={{ fontSize: 11 }} minTickGap={35} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} /><Tooltip labelFormatter={formatTime} /><Area type="monotone" dataKey="total" name="业务请求" stroke="#384877" fill="#eef2ff" strokeWidth={2} /><Area type="monotone" dataKey="attention" name="需要关注" stroke="#b77925" fill="#fff5e4" strokeWidth={1.5} />
            </AreaChart></ResponsiveContainer>
          </div> : <Empty>此时间窗尚无请求趋势样本。</Empty>}
          <p className="mt-2 text-xs leading-5 text-[#384877]/60">按请求计数；模型重试不增加业务请求数。采集缺口单独保留。</p>
        </CardContent></Card>
        <Card className={panelClass}><CardHeader className="pb-2"><CardTitle className="text-sm">模型尝试表现</CardTitle></CardHeader><CardContent>
          {!providers.length ? <Empty>尚无模型尝试样本。</Empty> : providers.map(group => <div key={group.provider} className="border-b border-[#e5eaf3] py-4 first:pt-1 last:border-0 last:pb-0">
            <div className="flex items-center justify-between gap-2"><span className="font-medium">{group.provider === "kimi" ? "Kimi" : "DeepSeek"}</span><span className="text-sm tabular-nums">{formatRate(group.successRate)}</span></div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded bg-[#eef2ff]" aria-hidden="true"><div className="bg-[#788db6]" style={{ width: `${group.completed ? group.success / group.completed * 100 : 0}%` }} /><div className="bg-amber-400/60" style={{ width: `${group.completed ? group.error / group.completed * 100 : 0}%` }} /></div>
            <div className="mt-2 text-xs leading-5 text-[#384877]/65">成功 {group.success} / 已结束 {group.completed} · 未结束 {group.pending} · 晚到 {group.late}</div><div className="mt-1 break-words text-xs text-[#384877]/55">{group.models.join(" · ")}</div>
          </div>)}
          <p className="mt-4 text-xs leading-5 text-[#384877]/60">每次模型尝试单独计数，未结束尝试不进入成功率分母。</p>
        </CardContent></Card>
      </div>
      {totals?.deepseekTakeover && <Card className={panelClass}><CardContent className="p-4 text-xs leading-6">
        <span className="font-medium">Kimi → DeepSeek 恢复</span><span className="ml-3">模型接管 {formatCount(totals.modelRecovery?.numerator)} 次 · 最终业务恢复 {formatCount(totals.deepseekTakeover.numerator)} / {formatCount(totals.deepseekTakeover.denominator)}</span>
        <div className="text-[#384877]/65">{["exact", "call_id"].includes(totals.deepseekTakeover.precision) ? "按同一逻辑模型调用关联；缺少关联的旧记录单列未知。" : "部分记录缺少逻辑调用关联，接管精度待核实。"} 未知请求 {formatCount(totals.deepseekTakeover.unknownRequests)}</div>
      </CardContent></Card>}
      <Card className={panelClass}><CardHeader className="flex flex-row items-center justify-between gap-3 pb-4"><CardTitle className="text-sm">近期请求</CardTitle><Button variant="ghost" size="sm" onClick={onShowRequests}>全部请求<ArrowRight className="ml-1 h-3 w-3" /></Button></CardHeader>
        {data?.recent?.length ? <RequestsTable items={data.recent} onSelect={onSelect} /> : <Empty />}
      </Card>
    </>}
  </div>;
}

function StatusPanel({ query, onRetry }) {
  const data = query.data;
  const collection = data?.collection;
  const view = collectionView(collection);
  const release = data?.application?.release;
  const frontend = data?.frontend;
  const alerts = data?.alerts;
  return <div className="space-y-5"><QueryError query={query} onRetry={onRetry} />
    {query.isLoading ? <Empty>正在核对采集与应用状态…</Empty> : <div className="grid gap-5 lg:grid-cols-2">
      <Card className={panelClass}><CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Database className="h-4 w-4" />采集状态</CardTitle></CardHeader><CardContent>
        <Badge>{view.title}</Badge><dl className="mt-5 grid grid-cols-[100px_minmax(0,1fr)] gap-x-4 gap-y-4">
          <Field label="最近心跳">{formatTime(collection?.lastHeartbeatAt)}</Field><Field label="最近事件">{formatTime(collection?.lastEventAt)}</Field><Field label="快照更新">{formatTime(collection?.updatedAt)}</Field>
          <Field label="留存目标">{Number.isFinite(collection?.retentionDays) ? `最长 ${collection.retentionDays} 天` : "尚未配置"}</Field>
          <Field label="容量上限">{Number.isFinite(collection?.maxBytes) ? `${Math.round(collection.maxBytes / 1024 / 1024)} MiB` : "尚未配置"}</Field>
          <Field label="覆盖缺口">{Array.isArray(collection?.gaps) ? collection.gaps.length ? `${collection.gaps.length} 处已知缺口，历史完整性待核实` : "未记录已知缺口；不保证日志完整" : "未知"}</Field>
        </dl>
        {collection?.gaps?.length > 0 && <ul className="mt-4 space-y-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">{collection.gaps.slice(-5).map((gap, index) => <li key={index}>{gapLabel(gap)}{typeof gap === "object" ? ` · ${formatTime(gap.detectedAt || gap.since)}` : ""}</li>)}</ul>}
      </CardContent></Card>
      <Card className={panelClass}><CardHeader><CardTitle className="text-sm">应用可用性与发布身份</CardTitle></CardHeader><CardContent>
        <Badge result={data?.application?.health === "ok" ? "completed" : "unknown"}>{data?.application?.health === "ok" ? "独立健康检查通过" : data?.application?.health === "unavailable" ? "独立健康检查未通过" : "应用健康待核实"}</Badge>
        <dl className="mt-5 grid grid-cols-[100px_minmax(0,1fr)] gap-x-4 gap-y-4"><Field label="健康检查时间">{formatTime(data?.application?.checkedAt)}</Field><Field label="后端部署">{release?.deploymentId || "未知"}</Field><Field label="后端 commit">{release?.commitSha || "未知"}</Field><Field label="构建时间">{formatTime(release?.builtAt)}</Field><Field label="当前前端部署">{frontend?.deploymentId || "未知"}</Field><Field label="前端 commit">{frontend?.commitSha || "未知"}</Field></dl>
        <p className="mt-5 text-xs leading-6 text-[#384877]/65">业务无流量、采集器中断与应用不可用分别判断。采集过期不等于应用宕机；当前发布身份不代表所有用户已更新页面，请在请求详情核对实际前端版本。</p>
      </CardContent></Card>
    </div>}
    {!query.isLoading && <Card className={panelClass}><CardHeader><CardTitle className="text-sm">管理员站内告警</CardTitle></CardHeader><CardContent>
      <Badge result={alerts?.state === "healthy" ? "completed" : "unknown"}>{alerts?.state === "healthy" ? "检测器运行中" : alerts?.state === "disabled" ? "告警尚未启用" : alerts?.state === "stale" ? "告警检测器心跳已过期" : "告警状态待核实"}</Badge>
      <dl className="mt-5 grid grid-cols-[100px_minmax(0,1fr)] gap-x-4 gap-y-4"><Field label="最近检测">{formatTime(alerts?.lastEvalAt)}</Field><Field label="最近送达">{formatTime(alerts?.lastDeliveryAt)}</Field><Field label="等待发送">{formatCount(alerts?.counts?.pending)}</Field><Field label="发送失败">{formatCount(alerts?.counts?.failed)}</Field></dl>
      {alerts?.rules?.length > 0 && <ul className="mt-4 space-y-2 text-xs leading-6">{alerts.rules.map(rule => <li key={rule.key} className="flex flex-wrap justify-between gap-2"><span>{{ model_kimi: "Kimi 模型失败", model_deepseek: "DeepSeek 模型失败", business_failure: "业务失败", collection_unavailable: "采集可用性", application_unavailable: "应用可用性" }[rule.key] || "运行规则"}</span><span>{rule.active ? rule.signal === "unknown" ? "事件未恢复 · 当前证据不足" : "存在未恢复事件" : rule.signal === "clear" ? "当前证据未触发" : rule.signal === "firing" ? "等待连续触发确认" : "证据不足"}</span></li>)}</ul>}
      <p className="mt-4 text-xs leading-6 text-[#384877]/65">检测独立于此页面运行，仅向当前产品管理员发送站内通知。样本不足、采集不完整不会被当成恢复。等待或失败不等于已送达；应用不可用时站内通知也可能暂时无法查看。</p>
    </CardContent></Card>}
  </div>;
}

function RequestDetail({ selection, query, onClose, onRetry }) {
  const [copyMessage, setCopyMessage] = useState("");
  useEffect(() => { setCopyMessage(""); }, [selection?.requestId]);
  const chain = query.data?.chain;
  const summary = detailSummary(chain, query.data?.generatedAt);
  const copy = async () => {
    try { await navigator.clipboard.writeText(selection.requestId); setCopyMessage("请求 ID 已复制"); }
    catch { setCopyMessage("无法自动复制，请选中上方请求 ID 手动复制。"); }
  };
  return <Dialog open={!!selection} onOpenChange={open => !open && onClose()}><DialogContent className="max-h-[90dvh] w-[calc(100%_-_24px)] max-w-2xl overflow-y-auto rounded-xl p-5 text-[#384877] sm:p-7">
    <DialogHeader className="text-left"><DialogTitle>请求详情</DialogTitle><DialogDescription>仅展示运行元数据，业务结果与模型尝试分别核对。</DialogDescription></DialogHeader>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><code className="min-w-0 break-all text-xs">{selection?.requestId}</code><Button variant="ghost" size="sm" onClick={copy}><Copy className="mr-1 h-3 w-3" />复制 ID</Button></div><p role="status" className="text-xs">{copyMessage}</p>
    <QueryError query={query} onRetry={onRetry} />
    {query.isLoading ? <Empty>正在读取请求链路…</Empty> : !chain ? <Empty>未找到该部署下的请求记录，可能尚未采集或已超出索引留存范围。</Empty> : <>
      <div className="grid grid-cols-2 gap-4 rounded-lg bg-[#f4f6fc] p-4 text-sm"><div><p className="mb-1 text-xs text-[#384877]/60">业务结果</p>{summary.business}</div><div><p className="mb-1 text-xs text-[#384877]/60">最终回复来源</p>{summary.source}</div><div><p className="mb-1 text-xs text-[#384877]/60">响应耗时</p>{summary.elapsed}</div><div><p className="mb-1 text-xs text-[#384877]/60">分析来源</p>{sourceLabel(chain.final?.analysisSource)}</div></div>
      {!chain.final && <p className="rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900">观察时长：{summary.observation}。从已知首个事件到此快照，仅表示观察范围；最终业务结果尚未确认。</p>}
      <section><h3 className="mb-4 text-sm font-medium">调用时间线</h3><ol className="ml-1 space-y-5 border-l border-[#dce3f0] pl-5 text-xs">
        <li><strong className="font-medium">收到业务请求</strong><p className="mt-1 text-[#384877]/65">{formatTime(chain.startedAt)}</p></li>
        {chain.attempts?.map(attempt => { const event = attempt.completion || attempt.start; return <li key={attempt.attemptId}><div className="flex flex-wrap items-center justify-between gap-2"><strong className="font-medium">{event?.provider === "deepseek" ? "DeepSeek" : event?.provider === "kimi" ? "Kimi" : "未知供应商"} · {event?.model || "未知模型"}</strong><Badge result={!event ? "unknown" : !attempt.completion ? "pending" : event?.outcome === "success" ? "completed" : "failed"}>{!event ? "事件类型待核实" : !attempt.completion ? "未结束" : event?.outcome === "success" ? "模型尝试成功" : "模型尝试失败"}</Badge></div>
          <p className="mt-2 leading-6 text-[#384877]/65">{formatTime(attempt.start?.timestamp)} · {attempt.completion ? formatDuration(event?.elapsedMs) : "等待结束事件"}{event?.late ? " · 晚到结果，不改写用户已收到的结果" : ""}</p>
          {event?.reason && <p className="leading-6 text-amber-900">{REASONS[event.reason] || "未知错误分类"}{event.status ? ` · HTTP ${event.status}` : ""}</p>}
          <dl className="mt-1 grid grid-cols-[88px_minmax(0,1fr)] gap-x-2 gap-y-1"><Field label="尝试 ID">{attempt.attemptId}</Field>{event?.callId && <Field label="逻辑调用 ID">{event.callId}</Field>}{event?.errorCode && <Field label="安全错误码">{event.errorCode}</Field>}{event?.upstreamRequestId && <Field label="上游请求 ID">{event.upstreamRequestId}</Field>}</dl>
        </li>; })}
        {!chain.attempts?.length && <li className="leading-6 text-[#384877]/65">未观察到模型尝试。缓存、本地处理及系统回执不增加模型成功次数。</li>}
        <li><strong className="font-medium">{chain.final ? "业务响应已结束" : "缺少最终业务结果"}</strong><p className="mt-1 leading-6 text-[#384877]/65">{chain.final ? formatTime(chain.finishedAt) : "只显示已知事件，不推断最终回复来源或完成结果。"}</p></li>
      </ol></section>
      <section><h3 className="mb-3 text-sm font-medium">关联版本与完整性</h3><dl className="grid grid-cols-[100px_minmax(0,1fr)] gap-x-3 gap-y-3"><Field label="后端部署">{chain.deploymentId}</Field><Field label="后端 commit">{chain.commitSha}</Field><Field label="前端部署">{chain.frontendVersion?.deploymentId || "未知"}</Field><Field label="前端 commit">{chain.frontendVersion?.commitSha || "未知"}</Field><Field label="入口">{routeLabel(chain.route)}</Field><Field label="请求类型">{chain.kind === "background" ? "后台任务" : "用户交互"}</Field><Field label="完整性">{summary.completeness}</Field>{!!chain.gaps?.length && <Field label="缺失标记">{chain.gaps.map(gapLabel).join(" · ")}</Field>}</dl></section>
      {query.data.truncated && <div role="status" className="rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900">该请求事件数超出查询上限，当前链路被截断，不能视为完整记录。</div>}
    </>}
  </DialogContent></Dialog>;
}

export default function AiMonitoring({ refreshIntervalMs = 10000 }) {
  const { user, isLoadingAuth } = useAuth();
  const client = useQueryClient();
  const [view, setView] = useState("overview");
  const [windowValue, setWindowValue] = useState("1h");
  const [visible, setVisible] = useState(() => typeof document === "undefined" || !document.hidden);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [filters, setFilters] = useState({ requestId: "", route: "all", result: "all", provider: "all", deploymentId: "" });
  const [draft, setDraft] = useState("");
  const [deploymentDraft, setDeploymentDraft] = useState("");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(null);
  const isAdmin = user?.role === "admin";
  const scope = useMemo(() => ["admin-ai-monitor", user?.id || "anonymous"], [user?.id]);
  const enabled = isAdmin && !forbidden;
  const interval = autoRefresh && visible && refreshIntervalMs > 0 ? refreshIntervalMs : false;
  const common = { enabled, retry: (count, error) => ![401, 403].includes(error?.status) && count < 1, refetchInterval: interval, refetchIntervalInBackground: false, refetchOnWindowFocus: true, staleTime: 3000, gcTime: 0 };
  const overview = useQuery({ queryKey: [...scope, "overview", windowValue], queryFn: () => httpRequest(`${PREFIX}/overview?${queryString({ window: windowValue })}`), ...common, enabled: enabled && view === "overview" });
  const requests = useQuery({ queryKey: [...scope, "requests", windowValue, filters, page], queryFn: () => httpRequest(`${PREFIX}/requests?${queryString({ window: windowValue, ...filters, page, pageSize: 20 })}`), ...common, enabled: enabled && view === "requests" });
  const status = useQuery({ queryKey: [...scope, "status"], queryFn: () => httpRequest(`${PREFIX}/status`), ...common });
  const detail = useQuery({ queryKey: [...scope, "detail", selection?.deploymentId, selection?.requestId], queryFn: () => httpRequest(`${PREFIX}/requests/${encodeURIComponent(selection.deploymentId || "~")}/${encodeURIComponent(selection.requestId)}`), ...common, enabled: enabled && !!selection });
  const denied = [overview.error, requests.error, status.error, detail.error].some(error => [401, 403].includes(error?.status));
  useEffect(() => {
    const changed = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  useEffect(() => {
    if (!isAdmin || denied) {
      if (denied) setForbidden(true);
      setSelection(null);
      client.cancelQueries({ queryKey: scope });
      client.removeQueries({ queryKey: scope });
    }
    return () => { client.cancelQueries({ queryKey: scope }); client.removeQueries({ queryKey: scope }); };
  }, [isAdmin, denied, scope, client]);
  useEffect(() => { setForbidden(false); setSelection(null); }, [user?.id]);

  const updateFilter = (key, value) => { setFilters(current => ({ ...current, [key]: value })); setPage(1); };
  const refresh = () => {
    status.refetch({ cancelRefetch: false });
    if (view !== "status") (view === "overview" ? overview : requests).refetch({ cancelRefetch: false });
    if (selection) detail.refetch({ cancelRefetch: false });
  };
  const activeQuery = view === "overview" ? overview : view === "requests" ? requests : status;
  const collection = status.data?.collection || activeQuery.data?.collection;
  const collectionState = collectionView(collection);
  const fetching = [overview, requests, status, detail].some(query => query.isFetching);
  const updatedAt = activeQuery.data?.generatedAt;
  const hasProblems = Object.values(overview.data?.totals?.errorCounts || {}).some(value => value > 0);
  if (isLoadingAuth) return <Empty>正在验证管理员身份…</Empty>;
  if (!isAdmin || forbidden || denied) return <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-center text-[#384877]"><ShieldAlert className="h-9 w-9 opacity-50" /><h2 className="font-medium">需要管理员权限</h2><p className="max-w-md text-sm leading-6 opacity-70">当前账号无权读取 AI 运行元数据。已停止查询，请使用产品管理员账号登录。</p></div>;

  return <div className="space-y-5 text-[#384877]">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">AI 运行监控</h2><p className="mt-2 text-xs leading-5 text-[#384877]/65">发现近期异常，按请求追查实际模型、兜底与运行版本。</p></div><div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg border border-[#dce3f0] bg-white p-1" role="group" aria-label="统计时间窗口">{WINDOWS.map(option => <Button key={option.value} variant={windowValue === option.value ? "secondary" : "ghost"} size="sm" aria-pressed={windowValue === option.value} onClick={() => { setWindowValue(option.value); setPage(1); }}>{option.label}</Button>)}</div>
      <Button variant="outline" size="sm" onClick={refresh} disabled={fetching}><RefreshCw className={`mr-1 h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} />刷新</Button>
    </div></div>
    <div role="status" aria-live="polite" className={`flex items-start gap-3 rounded-lg border p-4 ${collectionState.stale || activeQuery.isError || status.isError ? "border-[#ddd6eb] bg-[#f6f3fa]" : hasProblems ? "border-amber-200 bg-amber-50" : "border-[#dce3f0] bg-[#f4f7fe]"}`}>
      {collectionState.stale || activeQuery.isError || status.isError ? <Database className="mt-0.5 h-4 w-4 shrink-0" /> : hasProblems ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <Activity className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="min-w-0"><p className="text-sm font-medium">{activeQuery.isError || status.isError ? "更新失败 · 当前状态待核实" : collectionState.stale ? collectionState.title : hasProblems ? "存在调用错误或模型回退" : "采集器运行中，按已知样本排查"}</p><p className="mt-1 text-xs leading-6 opacity-75">快照：{formatTime(updatedAt)} · 最近采集心跳：{formatTime(collection?.lastHeartbeatAt)}。日志完整性需独立核实。</p></div>
    </div>
    <div className="flex gap-5 overflow-x-auto border-b border-[#dce3f0]" role="tablist" aria-label="AI 运行监控视图">{[["overview", "运行概览"], ["requests", "请求记录"], ["status", "版本与采集"]].map(([key, label]) => <button key={key} id={`ai-monitor-tab-${key}`} role="tab" type="button" aria-selected={view === key} aria-controls="ai-monitor-panel" onClick={() => setView(key)} className={`whitespace-nowrap border-b-2 px-1 pb-3 text-sm ${view === key ? "border-[#384877] font-medium" : "border-transparent text-[#384877]/60"}`}>{label}</button>)}</div>
    <div id="ai-monitor-panel" role="tabpanel" aria-labelledby={`ai-monitor-tab-${view}`}>
      {view === "overview" && <Overview query={overview} onRetry={() => overview.refetch()} onSelect={setSelection} onShowRequests={() => setView("requests")} />}
      {view === "requests" && <Card className={panelClass}><CardHeader><CardTitle className="text-sm">请求记录</CardTitle></CardHeader><CardContent className="space-y-4 pb-4">
        <form onSubmit={event => { event.preventDefault(); setFilters(current => ({ ...current, requestId: draft.trim(), deploymentId: deploymentDraft.trim() })); setPage(1); }} className="flex flex-wrap gap-2"><label className="flex min-w-48 flex-1 items-center gap-2"><span className="sr-only">搜索请求 ID</span><input className={`${inputClass} w-full`} type="search" value={draft} onChange={event => setDraft(event.target.value)} placeholder="输入完整请求 ID" maxLength={128} /><Button type="submit" variant="outline" size="sm"><Search className="mr-1 h-3.5 w-3.5" />查找</Button></label>
          <label className="min-w-0"><span className="sr-only">筛选入口</span><select className={selectClass} value={filters.route} onChange={event => updateFilter("route", event.target.value)}><option value="all">全部入口</option>{Object.entries(ROUTES).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
          <label className="min-w-0"><span className="sr-only">筛选结果</span><select className={selectClass} value={filters.result} onChange={event => updateFilter("result", event.target.value)}><option value="all">全部结果</option>{Object.entries(RESULTS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
          <label><span className="sr-only">筛选供应商</span><select className={selectClass} value={filters.provider} onChange={event => updateFilter("provider", event.target.value)}><option value="all">全部模型供应商</option><option value="kimi">Kimi</option><option value="deepseek">DeepSeek</option></select></label>
          <label className="min-w-0"><span className="sr-only">筛选部署 ID</span><input className={`${inputClass} w-full sm:w-52`} value={deploymentDraft} onChange={event => setDeploymentDraft(event.target.value)} maxLength={128} placeholder="部署 ID（输入后查找）" /></label>
        </form>
        <QueryError query={requests} onRetry={() => requests.refetch()} />
        <CoverageNotice data={requests.data} />
      </CardContent>{requests.isLoading ? <Empty>正在读取请求记录…</Empty> : requests.data?.items?.length ? <RequestsTable items={requests.data.items} onSelect={setSelection} /> : <Empty />}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5eaf3] px-5 py-3 text-xs"><span>共 {formatCount(requests.data?.total)} 条{requests.data?.truncated ? " · 查询样本已截断，请缩小范围" : ""}</span><div className="flex items-center gap-3"><Button variant="outline" size="sm" disabled={page <= 1 || requests.isFetching} onClick={() => setPage(value => value - 1)}>上一页</Button><span className="tabular-nums">第 {page} 页</span><Button variant="outline" size="sm" disabled={!requests.data?.hasNext || requests.isFetching} onClick={() => setPage(value => value + 1)}>下一页</Button></div></div>
      </Card>}
      {view === "status" && <StatusPanel query={status} onRetry={() => status.refetch()} />}
    </div>
    <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#384877]/60"><span className="flex items-center gap-2"><LockKeyhole className="h-3.5 w-3.5" />产品 ADMIN 只读 · 不记录提示词、回复正文或 Key</span>{refreshIntervalMs > 0 ? <Button size="sm" variant="ghost" aria-pressed={autoRefresh} onClick={() => setAutoRefresh(value => !value)}>{autoRefresh ? visible ? `${refreshIntervalMs / 1000} 秒自动刷新` : "后台标签页已暂停刷新" : "自动刷新已暂停"}</Button> : <span>手动刷新</span>}</footer>
    <RequestDetail selection={selection} query={detail} onClose={() => setSelection(null)} onRetry={() => detail.refetch()} />
  </div>;
}
