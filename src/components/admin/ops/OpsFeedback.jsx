import React, { useMemo, useState } from "react";
import { Inbox, Filter, Send, Sparkles, AlertTriangle, CheckCircle2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { OpsCard, Pill, BusyButton, EmptyState, selectClass, fmtDateTime } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2, P3: 3 };
const PRIORITY_TONES = { P0: "rose", P1: "amber", P2: "blue", P3: "gray" };
const CATEGORY_LABELS = {
  bug: "故障 / Bug",
  feature: "功能建议",
  pricing: "价格 / 付费",
  experience: "体验",
  content: "内容",
  risk: "安全 / 风险",
  praise: "表扬",
  other: "其他",
};
const SENTIMENT_LABELS = { positive: "正向", neutral: "中性", negative: "负向", mixed: "混合" };

export default function OpsFeedback({ snapshot, busy, runAction, onSelectBuddy }) {
  const feedback = snapshot?.feedback || [];
  const summary = snapshot?.feedback_summary || {};
  const digests = snapshot?.workspace?.digests || [];
  const [sourceFilter, setSourceFilter] = useState("all");
  const [importantOnly, setImportantOnly] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState("all");

  const list = useMemo(() => {
    return feedback
      .filter((item) => sourceFilter === "all" || item.source === sourceFilter)
      .filter((item) => !importantOnly || item.analysis?.important)
      .filter((item) => priorityFilter === "all" || item.analysis?.priority === priorityFilter)
      .sort((a, b) => {
        const pa = a.analysis ? (PRIORITY_ORDER[a.analysis.priority] ?? 3) : 9;
        const pb = b.analysis ? (PRIORITY_ORDER[b.analysis.priority] ?? 3) : 9;
        if (pa !== pb) return pa - pb;
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      });
  }, [feedback, sourceFilter, importantOnly, priorityFilter]);

  const analyze = async () => {
    const result = await runAction("feedback-analyze", () => httpRequest("/api/admin/ops/feedback/analyze", {
      method: "POST",
      body: { force: true },
    }), {
      success: (res) => (res?.analyzed
        ? `分析 ${res.analyzed} 条反馈，筛出 ${res.important} 条重要反馈`
        : `没有新反馈需要分析，当前重要反馈 ${res?.important || 0} 条`),
    });
    if (result && !result.ai_used && result.analyzed > 0) toast.info("模型暂不可用，已用规则完成筛选");
  };

  const pushDigest = async () => {
    const result = await runAction("feedback-digest", () => httpRequest("/api/admin/ops/feedback/digest", {
      method: "POST",
      body: {},
    }), {
      success: (res) => {
        const notified = res?.notified_admins || 0;
        if (res?.email_status === "sent") return `已发送邮件摘要，并通知 ${notified} 位管理员`;
        return `已生成摘要并写入 ${notified} 位管理员站内通知（SMTP 未配置，邮件未发送）`;
      },
    });
    if (result?.email_status && result.email_status !== "sent") {
      toast.info("核心团队邮件未发出，但站内通知与摘要已保存");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#c9d5ef] bg-white px-4 py-3">
          <div className="text-[11px] text-[#384877]/50">全部反馈</div>
          <div className="mt-1 text-2xl font-bold text-[#384877]">{summary.total || 0}</div>
        </div>
        <div className="rounded-2xl border border-[#c9d5ef] bg-white px-4 py-3">
          <div className="text-[11px] text-[#384877]/50">已分析</div>
          <div className="mt-1 text-2xl font-bold text-[#384877]">{summary.analyzed || 0}</div>
        </div>
        <div className="rounded-2xl border border-[#c9d5ef] bg-white px-4 py-3">
          <div className="text-[11px] text-[#384877]/50">重要反馈</div>
          <div className="mt-1 text-2xl font-bold text-[#384877]">{summary.important || 0}</div>
        </div>
        <div className="rounded-2xl border border-[#c9d5ef] bg-white px-4 py-3">
          <div className="text-[11px] text-[#384877]/50">已推送摘要</div>
          <div className="mt-1 text-2xl font-bold text-[#384877]">{digests.length}</div>
        </div>
      </div>

      <OpsCard
        title="反馈分析 Agent · 小析"
        subtitle="汇总产品内用户反馈与运营沟通中沉淀的反馈，按 P0-P3 筛选重要内容并整理成核心团队摘要。"
        icon={Inbox}
        action={(
          <div className="flex flex-wrap gap-1.5">
            <BusyButton busy={busy["feedback-analyze"]} variant="outline" onClick={analyze}>
              <Sparkles className="h-3 w-3" /> {busy["feedback-analyze"] ? "筛选分析中…" : "运行反馈筛选"}
            </BusyButton>
            <BusyButton busy={busy["feedback-digest"]} onClick={pushDigest}>
              <Send className="h-3 w-3" /> {busy["feedback-digest"] ? "推送中…" : "推送重要反馈给核心团队"}
            </BusyButton>
          </div>
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[#384877]/40" />
          <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)} className={`${selectClass} !w-auto !py-1 !text-xs`}>
            <option value="all">全部来源</option>
            <option value="user">产品内用户反馈</option>
            <option value="ops">运营沟通反馈</option>
          </select>
          <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} className={`${selectClass} !w-auto !py-1 !text-xs`}>
            <option value="all">全部优先级</option>
            <option value="P0">P0 · 紧急</option>
            <option value="P1">P1 · 高</option>
            <option value="P2">P2 · 中</option>
            <option value="P3">P3 · 低</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#384877]/60">
            <input type="checkbox" checked={importantOnly} onChange={(event) => setImportantOnly(event.target.checked)} />
            仅看重要反馈
          </label>
          <span className="text-[11px] text-[#384877]/40">当前显示 {list.length} 条</span>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-[#384877]/45">
          重要反馈会写入管理员站内通知；邮件推送目标由环境变量 OPS_TEAM_TO 控制（未配置时回退到反馈邮箱）。
        </p>
      </OpsCard>

      <OpsCard title="反馈列表" subtitle="按优先级排序；未分析的反馈会排在后面，可先运行筛选" icon={Inbox}>
        {list.length === 0 ? (
          <EmptyState>暂时没有符合条件的反馈。</EmptyState>
        ) : (
          <div className="space-y-3">
            {list.slice(0, 80).map((item) => {
              const analysis = item.analysis || null;
              return (
                <article key={item.key || item.id} className={`rounded-2xl border p-3.5 ${analysis?.important ? "border-[#b8c7e6] bg-[#FAFBFE]" : "border-[#e3e9f4] bg-white"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {analysis ? (
                          <>
                            <Pill tone={PRIORITY_TONES[analysis.priority] || "gray"}>{analysis.priority || "P2"}</Pill>
                            <Pill tone={analysis.important ? "green" : "gray"}>{analysis.important ? "重要" : "一般"}</Pill>
                            <Pill tone="gray">{CATEGORY_LABELS[analysis.category] || analysis.category || "其他"}</Pill>
                            {analysis.sentiment && <Pill tone="gray">{SENTIMENT_LABELS[analysis.sentiment] || analysis.sentiment}</Pill>}
                          </>
                        ) : (
                          <Pill tone="amber">待分析</Pill>
                        )}
                        <Pill tone={item.source === "user" ? "blue" : "purple"}>
                          {item.source === "user" ? "产品内用户反馈" : "运营沟通反馈"}
                        </Pill>
                        {item.platform && <Pill tone="gray">{item.platform}</Pill>}
                        {analysis?.buddyId && (
                          <button type="button" onClick={() => onSelectBuddy(analysis.buddyId)} className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] text-[#384877]">
                            {snapshot?.insights?.find((buddy) => buddy.id === analysis.buddyId)?.name || analysis.buddyId}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] text-[#384877]/35">
                        {fmtDateTime(item.createdAt)} · {item.contact ? `联系：${item.contact}` : "无联系方式"}
                      </div>
                    </div>
                    {analysis?.source && <span className="text-[10px] text-[#384877]/35">{analysis.source === "agent" ? "Agent 分析" : "规则筛选"}</span>}
                  </div>
                  {analysis && (
                    <div className="mt-2 rounded-xl bg-white px-3 py-2">
                      <div className="text-[13px] font-medium leading-6 text-[#384877]">{analysis.summary}</div>
                      {analysis.action && (
                        <div className="mt-1 flex items-start gap-1 text-[11px] leading-5 text-[#384877]/65">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>建议动作：{analysis.action}</span>
                        </div>
                      )}
                      {(analysis.keyNeeds || []).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {(analysis.keyNeeds || []).map((need) => <Pill key={need} tone="purple">{need}</Pill>)}
                        </div>
                      )}
                    </div>
                  )}
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] text-[#384877]/45">查看反馈原文</summary>
                    <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-[#F4F7FD] px-3 py-2 text-xs leading-5 text-[#384877]/70">{item.content}</p>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </OpsCard>

      <OpsCard title="已推送的核心团队摘要" subtitle="每次推送都会保存摘要快照，站内通知和邮件结果可回溯" icon={MailCheck}>
        {digests.length === 0 ? (
          <EmptyState>还没有推送过摘要。完成反馈筛选后点击「推送重要反馈给核心团队」。</EmptyState>
        ) : (
          <div className="space-y-3">
            {digests.slice(0, 10).map((digest) => (
              <article key={digest.id} className="rounded-2xl border border-[#e3e9f4] bg-[#FAFBFE] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#384877]">{digest.title}</div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill tone="blue">{digest.count} 条重要反馈</Pill>
                    <Pill tone={digest.email?.sent ? "green" : "amber"}>
                      {digest.email?.sent ? "邮件已发送" : `邮件未发送（${digest.email?.reason || "not_configured"}）`}
                    </Pill>
                    <Pill tone="gray">站内通知 {digest.notified_admins || 0} 人</Pill>
                    <span className="text-[10px] text-[#384877]/35">{fmtDateTime(digest.createdAt)}</span>
                  </div>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-[11px] text-[#384877]/50">查看摘要内容</summary>
                  <div className="mt-2 space-y-1.5">
                    {(digest.items || []).map((item, index) => (
                      <div key={`${item.key || index}`} className="rounded-lg bg-white px-2.5 py-2 text-[11px] leading-5 text-[#384877]/70">
                        <span className="mr-1 font-medium text-[#384877]">[{item.priority}]</span>
                        {item.summary}
                        {item.action && <div className="text-[#384877]/45">建议：{item.action}</div>}
                      </div>
                    ))}
                  </div>
                </details>
              </article>
            ))}
          </div>
        )}
      </OpsCard>

      <div className="flex items-start gap-1.5 text-[11px] leading-5 text-[#384877]/45">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        反馈原文可能包含用户联系方式，仅管理员可见；对外引用请先征得用户同意并去除个人信息。
      </div>
    </div>
  );
}
