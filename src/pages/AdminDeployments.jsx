import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  GitCommitHorizontal,
  History,
  RefreshCw,
  Rocket,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { httpRequest } from "@/api/httpClient";
import { createPageUrl } from "@/utils";
import { useAuth } from "@/lib/AuthContext";
import DeploymentLogMembersCard from "@/components/admin/DeploymentLogMembersCard";

const BRAND = "#384877";
const QUERY_OPTIONS = { refetchInterval: 30000, retry: 1 };

const STATUS_META = {
  success: {
    label: "成功",
    icon: CheckCircle2,
    text: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    bar: "#059669",
  },
  failed: {
    label: "失败",
    icon: XCircle,
    text: "text-rose-700",
    bg: "bg-rose-50",
    border: "border-rose-200",
    bar: "#e11d48",
  },
  interrupted: {
    label: "中断",
    icon: AlertTriangle,
    text: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-200",
    bar: "#d97706",
  },
  running: {
    label: "部署中",
    icon: RefreshCw,
    text: "text-[#384877]",
    bg: "bg-[#EEF2FF]",
    border: "border-[#c9d5ef]",
    bar: "#3b5aa2",
  },
  unknown: {
    label: "未知",
    icon: Activity,
    text: "text-[#384877]/70",
    bg: "bg-stone-50",
    border: "border-stone-200",
    bar: "#a8a29e",
  },
  legacy: {
    label: "历史版本",
    icon: History,
    text: "text-[#6b5c45]",
    bg: "bg-[#F3F0E8]",
    border: "border-[#e7dfd0]",
    bar: "#a8a29e",
  },
};

const PHASE_LABELS = {
  validate_artifact: "产物校验",
  prepare_release: "准备 Release",
  switch_release: "切换版本",
  restart_backend: "重启后端",
  verify: "健康校验",
  rollback: "回滚",
  start: "启动",
  complete: "完成",
};

const ROLLBACK_LABELS = {
  not_required: "无需回滚",
  running: "回滚中",
  success: "已回滚",
  failed: "回滚失败",
  unverified: "回滚待核实",
  manually_verified: "人工确认已回滚",
};

const HEALTH_ITEMS = [
  ["local", "本地"],
  ["public", "公网"],
  ["version", "版本"],
  ["frontend", "前端"],
];

function fmtDuration(sec) {
  if (sec == null || !Number.isFinite(Number(sec))) return "—";
  const value = Number(sec);
  if (value < 60) return `${value.toFixed(1)} 秒`;
  const minutes = Math.floor(value / 60);
  const seconds = Math.round(value % 60);
  return `${minutes} 分 ${seconds} 秒`;
}

function fmtTime(value, { withYear = false } = {}) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", {
    ...(withYear ? { year: "numeric" } : {}),
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtShortTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function KpiCard({ icon: Icon, label, value, sub, accent = BRAND }) {
  return (
    <Card className="border-[#c9d5ef] bg-white">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-center gap-2 text-xs text-[#384877]/70">
          <Icon className="h-3.5 w-3.5" style={{ color: accent }} />
          <span>{label}</span>
        </div>
        <div className="mt-2 text-2xl font-bold text-[#384877] sm:text-3xl">{value}</div>
        {sub && <div className="mt-1 text-xs text-[#384877]/50">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.unknown;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium ${meta.bg} ${meta.text}`}>
      <Icon className={`h-3.5 w-3.5 ${status === "running" ? "animate-spin" : ""}`} />
      {meta.label}
    </span>
  );
}

function CommitList({ item }) {
  if (item.redeploy) {
    return <p className="text-[12px] text-[#384877]/55">重新部署了同一版本，没有代码变更。</p>;
  }
  if (!item.commits || item.commits.length === 0) {
    return <p className="text-[12px] text-[#384877]/55">提交信息不可用（旧版本或仓库不可达）。</p>;
  }
  // 新编排按部署顺序展示前 5 个提交；旧记录由后端返回范围内最新的提交，按最近发布优先展示。
  const visible = item.commits.slice(0, 5);
  const hidden = Math.max(0, (item.commit_count || visible.length) - visible.length);
  return (
    <div className="space-y-1.5">
      {visible.map((commit) => (
        <div key={commit.sha || commit.short_sha}>
          <div className="flex items-start gap-2">
            <code className="mt-0.5 shrink-0 rounded bg-[#F4F6FB] px-1.5 py-0.5 text-[10px] text-[#384877]">
              {commit.short_sha}
            </code>
            <span className="min-w-0 text-[12.5px] leading-5 text-[#384877]/85">
              {commit.subject || "（无提交说明）"}
            </span>
          </div>
          {commit.body && (
            <details className="ml-12 mt-0.5 text-[11px] text-[#384877]/50">
              <summary className="cursor-pointer select-none">查看提交说明</summary>
              <pre className="mt-1 whitespace-pre-wrap break-words rounded-lg bg-[#F7F8FC] p-2 font-sans leading-5">
                {commit.body}
              </pre>
            </details>
          )}
        </div>
      ))}
      {hidden > 0 && (
        <p className="ml-0 text-[11px] text-[#384877]/45">
          还有 {hidden} 个提交未展开{item.legacy ? "（旧记录按相邻保留版本估算）" : ""}
        </p>
      )}
    </div>
  );
}

function HealthDots({ health, failed }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {HEALTH_ITEMS.map(([key, label]) => {
        const ok = health?.[key] === true;
        return (
          <span key={key} className="inline-flex items-center gap-1" title={`${label}：${ok ? "正常" : "未通过"}`}>
            <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : failed ? "bg-rose-300" : "bg-stone-300"}`} />
            {label}
          </span>
        );
      })}
    </span>
  );
}

function DeploymentCard({ item }) {
  const meta = STATUS_META[item.status] || STATUS_META.unknown;
  const failed = item.status === "failed";
  const legacy = item.legacy === true || item.status === "legacy";
  return (
    <div
      className={`rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(36,36,36,0.03)] sm:p-5 ${
        failed ? "border-rose-200" : "border-[#c9d5ef]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={item.status} />
          {item.is_current && (
            <span className="rounded-full bg-[#384877] px-2 py-1 text-[10px] font-medium text-white">当前版本</span>
          )}
          <code className="rounded bg-[#F4F6FB] px-1.5 py-0.5 text-[11px] text-[#384877]">
            {item.short_sha || "unknown"}
          </code>
          {item.needs_verification && (
            <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] text-amber-700">待人工核实</span>
          )}
        </div>
        <span className="text-[11px] text-[#384877]/45">{fmtTime(item.started_at, { withYear: true })}</span>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-[#384877]/55">
          <GitCommitHorizontal className="h-3.5 w-3.5" />
          更新内容
          {item.commit_count > 0 && <span>· {item.commit_count} 个提交</span>}
        </div>
        <CommitList item={item} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#384877]/55">
        <span className="inline-flex items-center gap-1">
          <Clock3 className="h-3.5 w-3.5" /> {legacy ? "耗时 —（旧脚本未记录）" : `耗时 ${fmtDuration(item.duration_sec)}`}
        </span>
        <span>操作者 {legacy ? "旧部署脚本" : item.actor || "—"}</span>
        {legacy ? (
          <span>健康 —（旧脚本未记录）</span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            健康 <HealthDots health={item.health} failed={failed} />
          </span>
        )}
      </div>

      {failed && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-[12px] text-rose-700">
          <div className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5" />
            失败于 {PHASE_LABELS[item.failure_phase] || item.failure_phase || "未知阶段"}
          </div>
          {item.failure_reason && <p className="mt-1 leading-5">{item.failure_reason}</p>}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-rose-600/80">
            {item.rollback_status && <span>{ROLLBACK_LABELS[item.rollback_status] || item.rollback_status}</span>}
            {item.resolution && <span>处理：{item.resolution}</span>}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#c9d5ef]/50 pt-2 text-[10px] text-[#384877]/35">
        {legacy ? <span>旧部署脚本</span> : <span className="truncate">部署 ID {item.id}</span>}
        {item.release && <span className="truncate">版本 {item.release}</span>}
      </div>
    </div>
  );
}

export default function AdminDeployments() {
  const { user, isLoadingAuth } = useAuth();
  const isAdmin = user?.role === "admin";
  const canView = isAdmin || user?.deployment_log_access === true;

  const query = useQuery({
    queryKey: ["admin-deployments"],
    queryFn: () => httpRequest("/api/admin/deployments?limit=50"),
    ...QUERY_OPTIONS,
    enabled: canView,
  });

  const data = query.data;
  const stats = data?.stats;
  const deployments = data?.deployments || [];

  const durationData = useMemo(
    () =>
      deployments
        .filter((item) => item.duration_sec != null)
        .slice(0, 12)
        .reverse()
        .map((item) => ({
          label: item.short_sha || item.id?.slice(-6) || "—",
          duration: item.duration_sec,
          status: item.status,
        })),
    [deployments]
  );

  if (isLoadingAuth) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-[#384877]" />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <ShieldAlert className="h-10 w-10 text-[#384877]/40" />
        <div className="text-lg font-semibold text-[#384877]">需要上线日志权限</div>
        <div className="text-sm text-[#384877]/60">
          请联系管理员把你加入上线日志协作成员；数据看板仍然仅管理员可见。
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EEF2FF]/40 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#384877] text-white">
                <Rocket className="h-5 w-5" />
              </span>
              <h1 className="text-xl font-bold text-[#384877] sm:text-2xl">上线日志</h1>
              {!isAdmin && (
                <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] text-[#384877]">协作成员</span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#384877]/60">每次代码发布的版本、更新内容、耗时与健康状态 · 30 秒自动刷新</p>
            <p className="mt-1 text-[11px] text-[#384877]/45">
              最近成功 {fmtShortTime(stats?.last_success_at)} · 最近故障 {fmtShortTime(stats?.last_failure_at)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
              <RefreshCw className={`mr-1 h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} />
              刷新
            </Button>
            {isAdmin && (
              <Link
                to={createPageUrl("AdminStats")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#c9d5ef] bg-white px-3 py-2 text-xs font-medium text-[#384877] transition-colors hover:bg-[#F4F6FB]"
              >
                数据看板 <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {query.isError && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span className="truncate">{query.error?.data?.message || query.error?.message || "上线日志加载失败"}</span>
            <Button variant="outline" size="sm" onClick={() => query.refetch()} className="shrink-0">
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> 重试
            </Button>
          </div>
        )}

        {data && data.repo_available === false && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            服务器源码仓库不可达，提交内容暂不可用；部署耗时、健康与故障记录不受影响。
          </div>
        )}

        {stats?.legacy_total > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-[#e7dfd0] bg-[#F7F4EC] px-4 py-3 text-sm text-[#6b5c45]">
            <History className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">已合并 {stats.legacy_total} 个旧部署脚本留下的历史版本</p>
              <p className="mt-0.5 text-[12px] leading-5 text-[#6b5c45]/80">
                发布总数包含这些版本；成功率、平均耗时和故障只统计新编排有 manifest 的记录。
                更早的版本可能已被旧脚本的保留策略清理，无法恢复。
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            icon={Rocket}
            label="发布总数"
            value={stats?.total ?? "—"}
            sub={`新编排 ${stats?.tracked_total ?? 0} · 历史 ${stats?.legacy_total ?? 0}`}
          />
          <KpiCard
            icon={CheckCircle2}
            label="成功率"
            value={stats?.success_rate != null ? `${stats.success_rate}%` : "—"}
            sub={`仅新编排 · 成功 ${stats?.success ?? 0} · 失败 ${stats?.failed ?? 0}`}
            accent="#059669"
          />
          <KpiCard
            icon={Clock3}
            label="平均成功耗时"
            value={fmtDuration(stats?.avg_duration_sec)}
            sub={`仅新编排 · 中位数 ${fmtDuration(stats?.median_duration_sec)}`}
            accent="#3b5aa2"
          />
          <KpiCard
            icon={AlertTriangle}
            label="故障"
            value={stats?.problems ?? "—"}
            sub={`仅新编排 · 失败 ${stats?.failed ?? 0} · 中断 ${stats?.interrupted ?? 0}`}
            accent="#e11d48"
          />
          <KpiCard
            icon={Activity}
            label="近 7 天发布"
            value={stats?.recent_7d ?? "—"}
            sub={`近 30 天 ${stats?.recent_30d ?? 0} 次 · 运行中 ${stats?.running ?? 0}`}
            accent="#d97706"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base font-semibold text-[#384877]">发布记录</h2>
              <span className="text-xs text-[#384877]/45">共 {deployments.length} 条</span>
            </div>
            {query.isLoading ? (
              <div className="flex h-40 items-center justify-center rounded-2xl border border-[#c9d5ef] bg-white">
                <RefreshCw className="h-5 w-5 animate-spin text-[#384877]/50" />
              </div>
            ) : deployments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#c9d5ef] bg-white px-6 py-10 text-center text-sm text-[#384877]/50">
                还没有部署记录。下一次运行 deploy.sh 后会自动出现在这里。
              </div>
            ) : (
              deployments.map((item) => <DeploymentCard key={item.id} item={item} />)
            )}
          </div>

          <div className="space-y-6">
            <Card className="border-[#c9d5ef] bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base text-[#384877]">
                  <Activity className="h-4 w-4" />
                  发布耗时趋势
                </CardTitle>
                <CardDescription className="text-xs text-[#384877]/60">最近 12 次有耗时的发布</CardDescription>
              </CardHeader>
              <CardContent>
                {durationData.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#384877]/50">暂无耗时数据</div>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={durationData} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#c9d5ef" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#384877" }} stroke="#c9d5ef" />
                      <YAxis tick={{ fontSize: 10, fill: "#384877" }} stroke="#c9d5ef" unit="s" />
                      <Tooltip
                        formatter={(value) => [fmtDuration(value), "耗时"]}
                        contentStyle={{ borderRadius: 10, border: "1px solid #c9d5ef", fontSize: 12 }}
                      />
                      <Bar dataKey="duration" name="耗时" radius={[5, 5, 0, 0]} maxBarSize={28}>
                        {durationData.map((item, index) => (
                          <Cell
                            key={`${item.label}-${index}`}
                            fill={(STATUS_META[item.status] || STATUS_META.unknown).bar}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="border-[#c9d5ef] bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base text-[#384877]">
                  <AlertTriangle className="h-4 w-4" />
                  故障阶段
                </CardTitle>
                <CardDescription className="text-xs text-[#384877]/60">失败发布卡在哪个部署阶段</CardDescription>
              </CardHeader>
              <CardContent>
                {!stats?.failure_phases?.length ? (
                  <div className="py-8 text-center text-sm text-[#384877]/50">暂无失败记录</div>
                ) : (
                  <div className="space-y-3">
                    {stats.failure_phases.map((item) => {
                      const max = Math.max(...stats.failure_phases.map((entry) => entry.count), 1);
                      return (
                        <div key={item.phase}>
                          <div className="mb-1 flex items-center justify-between text-xs text-[#384877]/70">
                            <span>{PHASE_LABELS[item.phase] || item.phase}</span>
                            <span>{item.count} 次</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#EEF2FF]">
                            <div
                              className="h-2.5 rounded-full bg-rose-500"
                              style={{ width: `${Math.max(6, (item.count / max) * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

          </div>
        </div>

        {!isAdmin && (
          <div className="rounded-2xl border border-[#c9d5ef] bg-white px-4 py-3 text-[12px] leading-5 text-[#384877]/60">
            你以协作成员身份查看上线日志，可以查看发布记录、更新内容、耗时和故障，但不能访问数据看板。
            如需调整成员权限，请联系管理员。
          </div>
        )}
        {isAdmin && <DeploymentLogMembersCard />}
      </div>
    </div>
  );
}
