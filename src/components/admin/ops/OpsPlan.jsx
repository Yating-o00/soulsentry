import React, { useMemo, useState } from "react";
import { Compass, Megaphone, Target, TrendingUp, FlaskConical, Wallet, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { OpsCard, Pill, BusyButton, EmptyState, inputClass, selectClass, fmtDateTime, fmtRate } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

export default function OpsPlan({ snapshot, busy, runAction, buddyId, onBuddyChange, onGoCampaigns }) {
  const insights = snapshot?.insights || [];
  const platforms = snapshot?.platforms || [];
  const plans = snapshot?.workspace?.plans || [];
  const [focusPlatform, setFocusPlatform] = useState("");
  const [budget, setBudget] = useState("");
  const buddyFiltered = useMemo(
    () => plans.filter((plan) => !buddyId || plan.buddyId === buddyId),
    [plans, buddyId]
  );

  const generate = async () => {
    if (!buddyId) {
      toast.info("先选择一颗搭子");
      return;
    }
    await runAction("plan-generate", () => httpRequest("/api/admin/ops/plan", {
      method: "POST",
      body: { buddyId, focusPlatform, budget: budget.trim() },
    }), {
      success: (res) => (res?.ai_used ? "投放 Agent 已生成获客与投放方案" : "模型暂不可用，已生成基础投放方案"),
    });
  };

  return (
    <div className="space-y-4">
      <OpsCard
        title="投放策划 Agent · 小投"
        subtitle="结合搭子洞察、市场情报和已有投放数据，给出平台优先级、内容矩阵、触达打法、KPI 和实验计划。"
        icon={Compass}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">搭子</span>
            <select value={buddyId} onChange={(event) => onBuddyChange(event.target.value)} className={`${selectClass} mt-1`}>
              {insights.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">优先平台（可选）</span>
            <select value={focusPlatform} onChange={(event) => setFocusPlatform(event.target.value)} className={`${selectClass} mt-1`}>
              <option value="">由 Agent 推荐</option>
              {platforms.map((item) => (
                <option key={item.name} value={item.name}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">预算参考（可选）</span>
            <input value={budget} onChange={(event) => setBudget(event.target.value.slice(0, 80))} placeholder="例如：首月 2000 元 / 仅自然流量" className={`${inputClass} mt-1`} />
          </label>
        </div>
        <div className="mt-3 flex justify-end">
          <BusyButton busy={busy["plan-generate"]} onClick={generate}>
            {busy["plan-generate"] ? "投放 Agent 规划中…" : "生成投放与获客方案"}
          </BusyButton>
        </div>
      </OpsCard>

      {buddyFiltered.length === 0 ? (
        <EmptyState>这颗搭子还没有投放方案，先生成一版；你可以再结合「市场情报」补充检索结果。</EmptyState>
      ) : (
        buddyFiltered.slice(0, 10).map((plan) => (
          <OpsCard
            key={plan.id}
            title={plan.title}
            subtitle={`${plan.buddyName} · ${plan.focusPlatform || "全平台"} · ${fmtDateTime(plan.createdAt)}`}
            icon={Compass}
            action={(
              <div className="flex items-center gap-1.5">
                <Pill tone={plan.source === "agent" ? "green" : "amber"}>{plan.source === "agent" ? "Agent 生成" : "模板兜底"}</Pill>
                <button
                  type="button"
                  onClick={() => onGoCampaigns(plan.buddyId, plan.platforms?.[0]?.name || plan.focusPlatform || "小红书")}
                  className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-2.5 py-1 text-[11px] font-medium text-[#384877] hover:bg-[#F4F6FB]"
                >
                  <Megaphone className="h-3 w-3" /> 新建投放
                </button>
              </div>
            )}
          >
            <p className="text-[13px] leading-6 text-[#384877]/80">{plan.summary}</p>

            {(plan.targetSegments || []).length > 0 && (
              <div className="mt-3">
                <div className="flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40"><Users className="h-3 w-3" /> 目标人群</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(plan.targetSegments || []).map((segment) => <Pill key={segment}>{segment}</Pill>)}
                </div>
              </div>
            )}

            {(plan.platforms || []).length > 0 && (
              <div className="mt-3">
                <div className="flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40"><Target className="h-3 w-3" /> 平台打法</div>
                <div className="mt-1.5 grid gap-2 md:grid-cols-2">
                  {(plan.platforms || []).map((platform) => (
                    <div key={platform.name} className="rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#384877]">{platform.name}</span>
                        <Pill tone={platform.fitScore >= 80 ? "green" : platform.fitScore >= 65 ? "blue" : "gray"}>
                          适配 {platform.fitScore}
                        </Pill>
                      </div>
                      {platform.why && <p className="mt-1 text-[11px] leading-5 text-[#384877]/65">{platform.why}</p>}
                      <div className="mt-2 flex flex-wrap gap-1">
                        {(platform.formats || []).map((format) => <Pill key={format} tone="gray">{format}</Pill>)}
                        {(platform.keywords || []).slice(0, 5).map((word) => <Pill key={word}>#{word}</Pill>)}
                      </div>
                      <div className="mt-2 space-y-1 text-[11px] leading-5 text-[#384877]/55">
                        {platform.cadence && <div>节奏：{platform.cadence}</div>}
                        {(platform.bestTimes || []).length > 0 && <div>时段：{platform.bestTimes.join("、")}</div>}
                        {(platform.communities || []).length > 0 && <div>社区：{platform.communities.join("、")}</div>}
                        {(platform.acquisition_tactics || []).length > 0 && <div>获客：{platform.acquisition_tactics.join("；")}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(plan.contentPillars || []).length > 0 && (
              <div className="mt-3">
                <div className="flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40"><TrendingUp className="h-3 w-3" /> 内容选题矩阵</div>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  {(plan.contentPillars || []).map((pillar, index) => (
                    <div key={`${pillar.theme}-${index}`} className="rounded-xl bg-[#F4F7FD] px-3 py-2 text-xs leading-5 text-[#384877]/75">
                      <div className="font-semibold text-[#384877]">{pillar.theme}<span className="ml-1.5 font-normal text-[#384877]/40">{pillar.format}</span></div>
                      <div className="mt-0.5">{pillar.angle}</div>
                      {pillar.cta && <div className="mt-1 text-[11px] text-[#384877]/45">引导：{pillar.cta}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <details className="mt-3 rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] px-3 py-2.5">
              <summary className="cursor-pointer text-xs font-medium text-[#384877]/70">展开触达话术边界、KPI、实验和预算</summary>
              <div className="mt-3 space-y-3 text-xs leading-5 text-[#384877]/70">
                {(plan.outreachPlaybook || []).length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] tracking-widest text-[#384877]/40">触达原则</div>
                    {(plan.outreachPlaybook || []).map((item, index) => (
                      <div key={`${item.scenario}-${index}`} className="mb-1 rounded-lg bg-white px-2.5 py-2">
                        <div className="font-medium text-[#384877]">{item.scenario}{item.channel ? ` · ${item.channel}` : ""}</div>
                        <div>{item.message}</div>
                        {item.compliance && <div className="text-[11px] text-amber-700/80">边界：{item.compliance}</div>}
                      </div>
                    ))}
                  </div>
                )}
                {(plan.kpis || []).length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] tracking-widest text-[#384877]/40">KPI 观察项</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(plan.kpis || []).map((kpi) => <Pill key={kpi.metric} tone="blue">{kpi.metric}：{kpi.target}</Pill>)}
                    </div>
                  </div>
                )}
                {(plan.experiments || []).length > 0 && (
                  <div>
                    <div className="mb-1 flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40"><FlaskConical className="h-3 w-3" /> 实验计划</div>
                    <ul className="space-y-1">
                      {(plan.experiments || []).map((item) => <li key={item}>· {item}</li>)}
                    </ul>
                  </div>
                )}
                {(plan.budgetPlan || []).length > 0 && (
                  <div>
                    <div className="mb-1 flex items-center gap-1 text-[10px] tracking-widest text-[#384877]/40"><Wallet className="h-3 w-3" /> 预算分配</div>
                    <ul className="space-y-1">
                      {(plan.budgetPlan || []).map((item) => <li key={item.item}>· {item.item} {fmtRate(item.percent)}：{item.note}</li>)}
                    </ul>
                  </div>
                )}
                {(plan.complianceNotes || []).length > 0 && (
                  <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{plan.complianceNotes.join("；")}</span>
                  </div>
                )}
              </div>
            </details>
          </OpsCard>
        ))
      )}
    </div>
  );
}
