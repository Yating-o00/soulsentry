import React from "react";
import { Sparkles, RefreshCw, PenLine, Compass, Users, Target, AlertTriangle, CheckCircle2 } from "lucide-react";
import { OpsCard, Pill, BusyButton, EmptyState, fmtNumber } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

function InsightList({ title, items, tone = "blue" }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <div>
      <div className="text-[10px] tracking-widest text-[#384877]/40">{title}</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {items.slice(0, 8).map((item) => (
          <Pill key={String(item)} tone={tone} className="!whitespace-normal !text-left !leading-4">
            {String(item)}
          </Pill>
        ))}
      </div>
    </div>
  );
}

export default function OpsBuddies({ snapshot, busy, runAction, onUseBuddy }) {
  const insights = snapshot?.insights || [];
  const stats = snapshot?.product_stats || {};
  const activeClaims = Object.values(stats.buddyClaims || {}).reduce((sum, item) => sum + (item?.active || 0), 0);

  const refreshOne = async (buddyId) => {
    await runAction(`analyze-${buddyId}`, () => httpRequest("/api/admin/ops/analyze-buddies", {
      method: "POST",
      body: { buddyId },
    }), {
      success: (res) => (res?.ai_used ? "策略 Agent 已更新这颗搭子的运营画像" : "模型暂不可用，已写入基础洞察"),
    });
  };

  const analyzeAll = async () => {
    await runAction("analyze-all", () => httpRequest("/api/admin/ops/analyze-buddies", {
      method: "POST",
      body: { all: true },
    }), {
      success: (res) => (res?.ai_used ? "全量搭子分析已完成" : "模型暂不可用，已写入基础洞察"),
    });
  };

  return (
    <div className="space-y-4">
      <OpsCard
        title="产品与搭子概览"
        subtitle="策略 Agent 先读取产品结构、搭子能力、目标用户和真实使用数据，再开始内容与投放规划。"
        icon={Users}
        action={(
          <BusyButton busy={busy["analyze-all"]} variant="outline" onClick={analyzeAll}>
            <RefreshCw className="h-3 w-3" /> {busy["analyze-all"] ? "分析中…" : "全量 AI 分析"}
          </BusyButton>
        )}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="text-[10px] text-[#384877]/50">注册用户</div>
            <div className="mt-0.5 text-lg font-bold text-[#384877]">{fmtNumber(stats.totalUsers)}</div>
          </div>
          <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="text-[10px] text-[#384877]/50">近 30 天新增</div>
            <div className="mt-0.5 text-lg font-bold text-[#384877]">{fmtNumber(stats.newUsers30d)}</div>
          </div>
          <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="text-[10px] text-[#384877]/50">陪伴中认领</div>
            <div className="mt-0.5 text-lg font-bold text-[#384877]">{fmtNumber(activeClaims)}</div>
          </div>
          <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
            <div className="text-[10px] text-[#384877]/50">用户反馈</div>
            <div className="mt-0.5 text-lg font-bold text-[#384877]">{fmtNumber(stats.feedbackCount)}</div>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-[#384877]/45">
          搭子画像会随市场情报、投放数据持续更新；AI 刷新失败时会保留可执行的基础洞察，不会让页面空转。
        </p>
      </OpsCard>

      {insights.length === 0 ? (
        <EmptyState>暂无搭子洞察</EmptyState>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {insights.map((buddy) => {
            const analysis = buddy.analysis || buddy.baseline || {};
            const sourceIsAgent = buddy.analysis_source === "agent";
            const busyKey = `analyze-${buddy.id}`;
            return (
              <OpsCard
                key={buddy.id}
                title={buddy.name}
                subtitle={`${buddy.category} · ${buddy.slogan}`}
                icon={Sparkles}
                action={(
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Pill tone={sourceIsAgent ? "green" : "gray"}>{sourceIsAgent ? "AI 已分析" : "基础画像"}</Pill>
                    <BusyButton busy={busy[busyKey]} variant="outline" onClick={() => refreshOne(buddy.id)} className="!px-2.5 !py-1 !text-[11px]">
                      <RefreshCw className="h-3 w-3" /> {busy[busyKey] ? "分析中…" : "AI 刷新"}
                    </BusyButton>
                  </div>
                )}
              >
                <p className="text-[13px] leading-6 text-[#384877]/80">{analysis.summary || buddy.summary}</p>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
                    <div className="flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40">
                      <Target className="h-3 w-3" /> 核心用户
                    </div>
                    <p className="mt-1 text-xs leading-5 text-[#384877]/75">{analysis.coreUser || buddy.coreUsers?.join("、")}</p>
                  </div>
                  <div className="rounded-xl bg-[#F4F7FD] px-3 py-2.5">
                    <div className="flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40">
                      <AlertTriangle className="h-3 w-3" /> 真实痛点
                    </div>
                    <ul className="mt-1 space-y-1 text-xs leading-5 text-[#384877]/75">
                      {(analysis.painPoints || buddy.painPoints || []).slice(0, 3).map((item) => (
                        <li key={item}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-3 space-y-2.5">
                  <InsightList title="差异化价值" items={analysis.valueProps || buddy.differentiators} tone="green" />
                  <InsightList title="内容钩子" items={analysis.hooks} tone="purple" />
                  <InsightList title="搜索关键词" items={analysis.keywords || buddy.keywords} tone="blue" />
                </div>

                <details className="mt-3 rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] px-3 py-2.5">
                  <summary className="cursor-pointer text-xs font-medium text-[#384877]/70">展开功能、选题角度、渠道与合规边界</summary>
                  <div className="mt-3 space-y-3">
                    <InsightList title="搭子功能" items={buddy.features} tone="gray" />
                    <InsightList title="用户场景" items={buddy.scenarios} tone="gray" />
                    <InsightList title="内容选题角度" items={analysis.suggestedAngles} />
                    <InsightList title="常见顾虑" items={analysis.objections} tone="amber" />
                    {Array.isArray(analysis.channels) && analysis.channels.length > 0 && (
                      <div>
                        <div className="text-[10px] tracking-widest text-[#384877]/40">建议渠道</div>
                        <div className="mt-1 space-y-1">
                          {analysis.channels.map((channel) => (
                            <div key={`${channel.name}-${channel.play}`} className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] leading-5 text-[#384877]/70">
                              <span className="font-medium text-[#384877]">{channel.name}</span>
                              {channel.fit && <span className="ml-1 text-[#384877]/40">适配 {channel.fit}</span>}
                              <div>{channel.play}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] leading-5 text-amber-800">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{analysis.compliance || buddy.compliance}</span>
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-[#384877]/40">
                      <CheckCircle2 className="h-3 w-3" />
                      {sourceIsAgent ? "由策略分析 Agent 生成并保存" : "基础画像：点击右上角 AI 刷新生成本搭子专属分析"}
                    </div>
                  </div>
                </details>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onUseBuddy("copy", buddy.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#384877] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2e3a62]"
                  >
                    <PenLine className="h-3 w-3" /> 写运营文案
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseBuddy("plan", buddy.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#c9d5ef] bg-white px-3 py-1.5 text-xs font-medium text-[#384877] hover:bg-[#F4F6FB]"
                  >
                    <Compass className="h-3 w-3" /> 制定投放方案
                  </button>
                </div>
              </OpsCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
