import React, { useMemo } from "react";
import {
  Activity, BarChart3, BrainCircuit, Compass, MessageSquareText,
  Radar, RefreshCw, ShieldCheck, Sparkles, TrendingUp, PenLine, Inbox,
  Play, Pause, Bot, Clock3,
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { OpsCard, Pill, BusyButton, EmptyState, fmtNumber, fmtRate, fmtDateTime, OPS_BLUE } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

const AGENT_ICONS = {
  strategist: BrainCircuit,
  copywriter: PenLine,
  planner: Compass,
  intel: Radar,
  outreach: MessageSquareText,
  feedback: Inbox,
};

const AGENT_ACTIONS = {
  strategist: { label: "分析搭子", tab: null },
  copywriter: { label: "去写文案", tab: "copy" },
  planner: { label: "去定投放", tab: "plan" },
  intel: { label: "去采情报", tab: "intel" },
  outreach: { label: "去触达", tab: "leads" },
  feedback: { label: "看反馈", tab: "feedback" },
};

function Kpi({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-[#c9d5ef] bg-white px-4 py-3.5">
      <div className="text-[11px] text-[#384877]/55">{label}</div>
      <div className="mt-1 text-2xl font-bold text-[#384877]">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-[#384877]/45">{sub}</div>}
    </div>
  );
}

export default function OpsOverview({ snapshot, busy, runAction, onTab, onSelectBuddy, refresh }) {
  const analytics = snapshot?.analytics;
  const totals = analytics?.totals || {};
  const feedbackSummary = snapshot?.feedback_summary || {};
  const workspace = snapshot?.workspace || {};
  const autopilot = snapshot?.autopilot || {};
  const runs = workspace.agentRuns || [];
  const insights = snapshot?.insights || [];
  const trend = useMemo(() => analyticTrend(analytics?.trend || []), [analytics]);
  const autopilotEnabled = autopilot.enabled !== false;
  const autopilotRunning = autopilot.status === "running";
  const intervalMinutes = autopilot.intervalMinutes || 30;
  const agentStates = autopilot.agentStates || {};
  const cycles = autopilot.cycles || [];

  const funnel = useMemo(() => {
    const f = analytics?.funnel || {};
    const stages = [
      { label: "曝光", value: f.impressions || 0 },
      { label: "点击", value: f.clicks || 0 },
      { label: "落地访问", value: f.visits || 0 },
      { label: "认领转化", value: f.claims || 0 },
      { label: "沟通线索", value: f.leads || 0 },
      { label: "人工转化", value: f.conversions || 0 },
    ];
    const max = Math.max(1, ...stages.map((item) => item.value));
    return stages.map((stage, index) => {
      const prev = index > 0 ? stages[index - 1].value : 0;
      const rate = index === 0 ? null : (prev > 0 ? Math.round((stage.value / prev) * 1000) / 10 : 0);
      return { ...stage, width: Math.max(2, Math.round((stage.value / max) * 100)), rate };
    });
  }, [analytics]);

  const runAnalyzeAll = async () => {
    await runAction("analyze-all", () => httpRequest("/api/admin/ops/analyze-buddies", {
      method: "POST",
      body: { all: true },
    }), {
      success: (res) => (res?.ai_used ? "策略 Agent 已完成全部搭子分析" : "模型暂不可用，已更新基础搭子洞察"),
    });
  };

  const toggleAutopilot = async () => {
    await runAction("autopilot-toggle", () => httpRequest("/api/admin/ops/autopilot", {
      method: "POST",
      body: { enabled: !autopilotEnabled },
    }), {
      success: (res) => (res?.autopilot?.enabled === false ? "已暂停团队自治运行" : "已开启团队自治运行，各 Agent 会按计划自行工作"),
    });
  };

  const changeInterval = async (value) => {
    await runAction("autopilot-interval", () => httpRequest("/api/admin/ops/autopilot", {
      method: "POST",
      body: { intervalMinutes: Number(value) },
    }), { success: `自治运行间隔已设为每 ${value} 分钟一轮` });
  };

  const runAutopilotNow = async () => {
    const result = await runAction("autopilot-run", () => httpRequest("/api/admin/ops/autopilot/run", {
      method: "POST",
      body: {},
    }), {
      success: (res) => (res?.started ? "团队已开始本轮自治工作，页面会自动刷新进度" : "上一轮还在进行中，稍后会自动更新"),
    });
    window.setTimeout(() => { refresh?.(); }, 1200);
    if (!result?.started) return;
    window.setTimeout(() => { refresh?.(); }, 4000);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#c9d5ef] bg-[#F4F7FD] px-4 py-3 text-xs leading-5 text-[#384877]/70">
        <span className="font-semibold text-[#384877]">合规边界：</span>
        运营 Agent 只基于产品公开信息、公开联网检索与已导出/已授权的公开资料工作；不抓取登录后或私域数据、不自动群发、不绕过平台规则。所有触达草稿都需要人工确认后发送，对方拒绝即停止联系。
      </div>

      <OpsCard
        title="团队自治运行"
        subtitle="开启后，服务端会按设定间隔自动推进每个 Agent：策略分析、公开情报、投放方案、文案策划、投放草稿准备、线索回复草稿和反馈筛选推送。外部发布与发送仍保留人工确认。"
        icon={Bot}
        action={(
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Pill tone={autopilotRunning ? "blue" : autopilotEnabled ? "green" : "gray"}>
              {autopilotRunning ? "本轮工作中…" : autopilotEnabled ? "自治运行中" : "已暂停"}
            </Pill>
            <button
              type="button"
              disabled={busy["autopilot-toggle"]}
              onClick={toggleAutopilot}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                autopilotEnabled ? "border border-[#c9d5ef] bg-white text-[#384877] hover:bg-[#F4F6FB]" : "bg-[#384877] text-white hover:bg-[#2e3a62]"
              }`}
            >
              {busy["autopilot-toggle"] ? <RefreshCw className="h-3 w-3 animate-spin" /> : autopilotEnabled ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {autopilotEnabled ? "暂停自治" : "开启自治"}
            </button>
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="flex items-center gap-1 text-[10px] text-[#384877]/50"><Clock3 className="h-3 w-3" /> 运行间隔</div>
            <select
              value={intervalMinutes}
              disabled={busy["autopilot-interval"]}
              onChange={(event) => changeInterval(event.target.value)}
              className="mt-1 w-full rounded-lg border border-[#c9d5ef] bg-white px-2 py-1 text-xs text-[#384877]"
            >
              {[15, 30, 60, 180, 360].map((minutes) => (
                <option key={minutes} value={minutes}>每 {minutes >= 60 ? `${minutes / 60} 小时` : `${minutes} 分钟`}一轮</option>
              ))}
            </select>
          </div>
          <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="text-[10px] text-[#384877]/50">上一轮完成</div>
            <div className="mt-1 text-xs font-medium text-[#384877]">{autopilot.lastCycleAt ? fmtDateTime(autopilot.lastCycleAt) : "尚未运行"}</div>
            <div className="mt-0.5 text-[10px] text-[#384877]/45">{autopilotEnabled && autopilot.nextRunAt ? `下轮约 ${fmtDateTime(autopilot.nextRunAt)}` : "开启后自动安排"}</div>
          </div>
          <div className="flex flex-col justify-between gap-2 rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="text-[10px] leading-4 text-[#384877]/50">
              {autopilotRunning ? "团队正在自主处理本轮任务，完成后自动更新结果。" : (autopilot.lastCycleSummary || "开启后各 Agent 会按到期任务自行工作。")}
            </div>
            <BusyButton
              busy={busy["autopilot-run"] || autopilotRunning}
              onClick={runAutopilotNow}
              className="!justify-center !py-1 !text-[11px]"
            >
              {autopilotRunning ? "团队工作中…" : busy["autopilot-run"] ? "正在启动…" : "立即让团队工作一轮"}
            </BusyButton>
          </div>
        </div>
        {cycles.length > 0 && (
          <details className="mt-3 rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] px-3 py-2">
            <summary className="cursor-pointer text-[11px] font-medium text-[#384877]/60">
              查看最近 {Math.min(cycles.length, 5)} 轮自治工作记录
            </summary>
            <div className="mt-2 space-y-2">
              {cycles.slice(0, 5).map((cycle) => (
                <div key={cycle.id} className="rounded-lg bg-white px-2.5 py-2 text-[11px] leading-5 text-[#384877]/65">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill tone={cycle.status === "success" ? "green" : cycle.status === "error" ? "rose" : "gray"}>
                      {cycle.status === "success" ? "已完成工作" : cycle.status === "error" ? "有异常" : "仅检查"}
                    </Pill>
                    <Pill tone="gray">{cycle.trigger === "manual" ? "手动触发" : "定时自治"}</Pill>
                    <span className="text-[10px] text-[#384877]/35">{fmtDateTime(cycle.startedAt)}</span>
                  </div>
                  <p className="mt-1">{cycle.summary}</p>
                </div>
              ))}
            </div>
          </details>
        )}
      </OpsCard>

      <OpsCard
        title="运营 Agent 团队"
        subtitle="六个角色分工协作：看搭子、写文案、定投放、采情报、做沟通、筛反馈。开启自治后会按到期任务自行推进，也可以在下方手动指派工作。"
        icon={Sparkles}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(snapshot?.agents || []).map((agent) => {
            const Icon = AGENT_ICONS[agent.id] || Sparkles;
            const latest = runs.find((run) => run.agent === agent.id);
            const stateA = agentStates[agent.id];
            const stateB = agent.id === "planner" ? agentStates.campaigns : null;
            const state = [stateA, stateB].filter(Boolean).sort((a, b) => String(b.lastAttemptAt || "").localeCompare(String(a.lastAttemptAt || "")))[0] || null;
            const status = state?.lastStatus || latest?.status;
            const statusLabel = status === "success" ? "自治正常" : status === "degraded" ? "兜底完成" : status === "error" ? "需关注" : status === "idle" ? "待命中" : "";
            const statusTone = status === "success" ? "green" : status === "error" ? "rose" : status === "degraded" ? "amber" : "gray";
            const summary = state?.lastSummary || latest?.summary || "还没有运行记录，等待任务。";
            const time = state?.lastAttemptAt || latest?.createdAt;
            const action = AGENT_ACTIONS[agent.id];
            return (
              <div key={agent.id} className="rounded-2xl border border-[#c9d5ef] bg-[#FAFBFE] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#384877]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[#384877]">{agent.role}</div>
                      <div className="text-[11px] text-[#384877]/45">{agent.name}</div>
                    </div>
                  </div>
                  {statusLabel && (
                    <Pill tone={statusTone}>
                      {statusLabel}
                    </Pill>
                  )}
                </div>
                <p className="mt-2 min-h-[32px] text-[11px] leading-5 text-[#384877]/55">
                  {summary}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10px] text-[#384877]/35">{time ? fmtDateTime(time) : "未运行"}</span>
                  {agent.id === "strategist" ? (
                    <BusyButton
                      busy={busy["analyze-all"]}
                      variant="outline"
                      onClick={runAnalyzeAll}
                      className="!px-2.5 !py-1 !text-[11px]"
                    >
                      {busy["analyze-all"] ? "分析中…" : action.label}
                    </BusyButton>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onTab(action.tab)}
                      className="rounded-full border border-[#c9d5ef] bg-white px-2.5 py-1 text-[11px] font-medium text-[#384877] hover:bg-[#F4F6FB]"
                    >
                      {action.label}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </OpsCard>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="投放计划" value={fmtNumber(totals.campaigns)} sub={`进行中 ${totals.active_campaigns || 0}`} />
        <Kpi label="累计曝光" value={fmtNumber(totals.impressions)} sub={`点击率 ${fmtRate(totals.ctr)}`} />
        <Kpi label="点击 / 落地访问" value={`${fmtNumber(totals.clicks)} / ${fmtNumber(totals.visits)}`} sub={`访问率 ${fmtRate(totals.visit_rate)}`} />
        <Kpi label="认领转化" value={fmtNumber(totals.claims)} sub={`认领率 ${fmtRate(totals.claim_rate)}`} />
        <Kpi label="沟通线索" value={fmtNumber(totals.leads)} sub={`点击→线索 ${fmtRate(totals.lead_rate)}`} />
        <Kpi label="人工转化" value={fmtNumber(totals.conversions)} sub={`线索转化率 ${fmtRate(totals.conversion_rate)}`} />
        <Kpi label="重要反馈" value={fmtNumber(feedbackSummary.important)} sub={`共 ${feedbackSummary.total || 0} 条 · 已分析 ${feedbackSummary.analyzed || 0}`} />
        <Kpi label="已分析搭子" value={`${insights.filter((item) => item.analysis_source === "agent").length}/${insights.length}`} sub="策略 Agent 洞察" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <OpsCard title="运营转化漏斗" subtitle="曝光 → 点击 → 落地访问 → 认领转化 → 沟通线索 → 人工转化" icon={TrendingUp}>
          {!totals.campaigns ? (
            <EmptyState>还没有投放计划。先到「文案工坊」生成文案，再创建一条带追踪链接的投放。</EmptyState>
          ) : (
            <div className="space-y-3">
              {funnel.map((stage) => (
                <div key={stage.label}>
                  <div className="mb-1 flex items-center justify-between text-xs text-[#384877]/70">
                    <span>{stage.label}</span>
                    <span>
                      {fmtNumber(stage.value)}
                      {stage.rate != null && <span className="ml-2 text-[#384877]/45">环比 {stage.rate}%</span>}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF2FF]">
                    <div className="h-full rounded-full bg-[#384877] transition-all" style={{ width: `${stage.width}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </OpsCard>

        <OpsCard title="近 14 天追踪趋势" subtitle="由追踪链接自动统计的点击、落地访问和认领" icon={Activity}>
          {trend.every((item) => !item.clicks && !item.visits && !item.claims) ? (
            <EmptyState>暂无追踪事件。创建投放计划后，把追踪链接发到内容里即可自动统计。</EmptyState>
          ) : (
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe4f3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => (d ? d.slice(5) : "")} tick={{ fontSize: 10, fill: "#384877" }} stroke="#c9d5ef" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#384877" }} stroke="#c9d5ef" />
                  <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #c9d5ef", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="clicks" name="点击" stroke={OPS_BLUE} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="visits" name="落地访问" stroke="#5b6c9e" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="claims" name="认领" stroke="#059669" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </OpsCard>
      </div>

      <OpsCard
        title="分渠道效果"
        subtitle="点击 = 人工记录点击 + 追踪链接点击；认领由带 ref 的 Store 入口自动统计"
        icon={BarChart3}
      >
        {(analytics?.by_platform || []).length === 0 ? (
          <EmptyState>暂无渠道数据</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-[#c9d5ef] text-left text-[11px] text-[#384877]/55">
                  <th className="py-2 pr-3 font-medium">平台</th>
                  <th className="py-2 pr-3 text-right font-medium">计划</th>
                  <th className="py-2 pr-3 text-right font-medium">曝光</th>
                  <th className="py-2 pr-3 text-right font-medium">点击</th>
                  <th className="py-2 pr-3 text-right font-medium">CTR</th>
                  <th className="py-2 pr-3 text-right font-medium">落地访问</th>
                  <th className="py-2 pr-3 text-right font-medium">认领</th>
                  <th className="py-2 pr-3 text-right font-medium">线索</th>
                  <th className="py-2 text-right font-medium">转化</th>
                </tr>
              </thead>
              <tbody>
                {(analytics?.by_platform || []).map((row) => (
                  <tr key={row.key} className="border-b border-[#c9d5ef]/50 last:border-0">
                    <td className="py-2 pr-3 font-medium text-[#384877]">{row.label}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{row.campaigns}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{fmtNumber(row.impressions)}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{fmtNumber(row.clicks)}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{fmtRate(row.ctr)}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{fmtNumber(row.visits)}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{fmtNumber(row.claims)}</td>
                    <td className="py-2 pr-3 text-right text-[#384877]">{fmtNumber(row.leads)}</td>
                    <td className="py-2 text-right text-[#384877]">{fmtNumber(row.conversions)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </OpsCard>

      <OpsCard title="最近工作记录" subtitle="Agent 每次生成、分析与推送都会留下记录" icon={RefreshCw}>
        {runs.length === 0 ? (
          <EmptyState>还没有 Agent 运行记录</EmptyState>
        ) : (
          <div className="space-y-2">
            {runs.slice(0, 8).map((run) => (
              <div key={run.id} className="flex items-start justify-between gap-3 rounded-xl bg-[#FAFBFE] px-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-medium text-[#384877]">{run.agent_role || run.agent}</span>
                    <Pill tone={run.status === "success" ? "green" : "amber"}>{run.status === "success" ? "成功" : "兜底"}</Pill>
                    {run.buddyId && run.buddyId !== "all" && (
                      <span className="text-[10px] text-[#384877]/40">
                        {insights.find((item) => item.id === run.buddyId)?.name || run.buddyId}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[#384877]/65">{run.summary}</p>
                </div>
                <span className="shrink-0 text-[10px] text-[#384877]/35">{fmtDateTime(run.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </OpsCard>

      <div className="flex items-center gap-2 text-[11px] text-[#384877]/45">
        <ShieldCheck className="h-3.5 w-3.5" />
        反馈摘要可一键推送给管理员站内通知；配置 SMTP 后同时发送到核心团队邮箱。
      </div>
    </div>
  );
}

function analyticTrend(list) {
  return list.map((item) => ({ ...item }));
}
