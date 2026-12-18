import React, { useState } from "react";
import { MessagesSquare, UserPlus, Sparkles, Inbox, Trash2, AlertTriangle, CheckCircle2, Send } from "lucide-react";
import { toast } from "sonner";
import { OpsCard, Pill, BusyButton, EmptyState, inputClass, selectClass, textareaClass, fmtDateTime } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

const STAGES = [
  ["new", "新线索"],
  ["contacted", "已触达"],
  ["replied", "已回复"],
  ["qualified", "有意向"],
  ["converted", "已转化"],
  ["declined", "明确拒绝"],
];

const STAGE_TONES = { new: "blue", contacted: "purple", replied: "blue", qualified: "green", converted: "green", declined: "gray" };

function LeadCard({ lead, buddyName, busy, runAction }) {
  const [messageRole, setMessageRole] = useState("lead");
  const [messageText, setMessageText] = useState("");
  const [draft, setDraft] = useState(lead.lastDraft || "");
  const [aiMeta, setAiMeta] = useState(null);
  const [extracted, setExtracted] = useState("");

  const updateLead = async (key, body, success) => runAction(key, () => httpRequest(`/api/admin/ops/leads/${lead.id}`, {
    method: "PATCH",
    body,
  }), success ? { success } : {});
  const addMessage = async () => {
    const text = messageText.trim();
    if (!text) {
      toast.info("先输入一条对话内容");
      return;
    }
    const body = { message: { role: messageRole, text } };
    if (messageRole === "us" && lead.stage === "new") body.stage = "contacted";
    await updateLead(`lead-msg-${lead.id}`, body, "已记入对话");
    setMessageText("");
  };

  const generateReply = async () => {
    if (!lead.optIn) {
      toast.info("请先确认对方主动咨询或已授权联系，再生成触达话术");
      return;
    }
    const result = await runAction(`lead-reply-${lead.id}`, () => httpRequest(`/api/admin/ops/leads/${lead.id}/reply`, {
      method: "POST",
      body: { instruction: "" },
    }), {
      success: (res) => (res?.ai_used ? "触达 Agent 已生成回复草稿" : "模型暂不可用，已生成保守回复草稿"),
    });
    if (result?.reply) {
      setDraft(result.reply);
      setAiMeta({ next_step: result.next_step, risk_note: result.risk_note, feedback_hint: result.feedback_hint });
    }
  };

  const useDraft = async () => {
    const text = draft.trim();
    if (!text) {
      toast.info("草稿为空");
      return;
    }
    const body = { message: { role: "us", text } };
    if (lead.stage === "new") body.stage = "contacted";
    await updateLead(`lead-draft-${lead.id}`, body, "已记入对话");
  };

  const extractFeedback = async () => {
    const result = await runAction(`lead-feedback-${lead.id}`, () => httpRequest(`/api/admin/ops/leads/${lead.id}/feedback`, {
      method: "POST",
      body: {},
    }), {
      success: (res) => (res?.ai_used ? "已从对话沉淀一条反馈到反馈中心" : "已用规则整理一条反馈到反馈中心"),
    });
    if (result?.feedback?.analysis?.summary) setExtracted(result.feedback.analysis.summary);
  };

  const removeLead = async () => {
    if (!window.confirm("删除这条线索及其对话？")) return;
    await runAction(`lead-delete-${lead.id}`, () => httpRequest(`/api/admin/ops/leads/${lead.id}`, { method: "DELETE" }), { success: "已删除线索" });
  };

  const messages = Array.isArray(lead.messages) ? lead.messages : [];

  return (
    <article className="rounded-2xl border border-[#c9d5ef] bg-[#FAFBFE] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-semibold text-[#384877]">{lead.name || lead.handle || "未命名线索"}</h3>
            <Pill tone={STAGE_TONES[lead.stage] || "gray"}>{STAGES.find(([value]) => value === lead.stage)?.[1] || lead.stage}</Pill>
            {lead.platform && <Pill tone="gray">{lead.platform}</Pill>}
            {lead.buddyId && <Pill>{buddyName || lead.buddyId}</Pill>}
            {lead.optIn ? <Pill tone="green">已确认可联系</Pill> : <Pill tone="amber">未确认授权</Pill>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[#384877]/40">
            {lead.handle && <span>{lead.handle}</span>}
            {lead.source && <span>来源：{lead.source}</span>}
            <span>更新 {fmtDateTime(lead.updatedAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={lead.stage}
            disabled={busy[`lead-stage-${lead.id}`]}
            onChange={(event) => updateLead(`lead-stage-${lead.id}`, { stage: event.target.value }, "线索阶段已更新")}
            className="rounded-full border border-[#c9d5ef] bg-white px-2 py-1 text-[11px] text-[#384877]"
          >
            {STAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <BusyButton busy={busy[`lead-delete-${lead.id}`]} variant="danger" onClick={removeLead} className="!px-2 !py-1 !text-[11px]">
            <Trash2 className="h-3 w-3" /> 删除
          </BusyButton>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#384877]/60">
          <input
            type="checkbox"
            checked={Boolean(lead.optIn)}
            disabled={busy[`lead-optin-${lead.id}`]}
            onChange={(event) => updateLead(`lead-optin-${lead.id}`, { optIn: event.target.checked }, event.target.checked ? "已标记为可联系" : "已标记为未授权")}
          />
          对方主动咨询或已明确同意联系
        </label>
        {!lead.optIn && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
            <AlertTriangle className="h-3 w-3" /> 未确认授权前不要主动触达
          </span>
        )}
      </div>
      {lead.notes && <p className="mt-2 rounded-lg bg-white px-2.5 py-2 text-[11px] leading-5 text-[#384877]/60">备注：{lead.notes}</p>}

      {messages.length > 0 && (
        <div className="mt-3 max-h-[260px] space-y-2 overflow-y-auto rounded-xl border border-[#e3e9f4] bg-white p-2.5">
          {messages.slice(-20).map((message) => (
            <div key={message.id} className={`flex ${message.role === "us" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[12px] leading-5 ${message.role === "us" ? "bg-[#384877] text-white" : "bg-[#F4F7FD] text-[#384877]/80"}`}>
                <div className="mb-0.5 text-[9px] opacity-55">{message.role === "us" ? "我方" : "对方"} · {fmtDateTime(message.at)}</div>
                <div className="whitespace-pre-wrap">{message.text}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <select value={messageRole} onChange={(event) => setMessageRole(event.target.value)} className={`${selectClass} !w-auto !py-1.5 !text-xs`}>
          <option value="lead">对方来信</option>
          <option value="us">我方已发送</option>
        </select>
        <input
          value={messageText}
          onChange={(event) => setMessageText(event.target.value.slice(0, 2000))}
          placeholder="记录一条对话内容…"
          className={`${inputClass} min-w-[200px] flex-1 !py-1.5 !text-xs`}
        />
        <BusyButton busy={busy[`lead-msg-${lead.id}`]} variant="outline" onClick={addMessage} className="!px-2.5 !py-1.5 !text-[11px]">
          <Send className="h-3 w-3" /> 记入对话
        </BusyButton>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <BusyButton busy={busy[`lead-reply-${lead.id}`]} onClick={generateReply} className="!px-2.5 !py-1.5 !text-[11px]">
          <Sparkles className="h-3 w-3" /> {busy[`lead-reply-${lead.id}`] ? "生成中…" : "触达 Agent 生成回复"}
        </BusyButton>
        <BusyButton busy={busy[`lead-feedback-${lead.id}`]} variant="outline" onClick={extractFeedback} className="!px-2.5 !py-1.5 !text-[11px]">
          <Inbox className="h-3 w-3" /> {busy[`lead-feedback-${lead.id}`] ? "提取中…" : "从对话沉淀反馈"}
        </BusyButton>
      </div>

      {draft && (
        <div className="mt-3 rounded-xl border border-[#e3e9f4] bg-white p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#384877]">回复草稿（人工确认后再发送）</span>
            <BusyButton busy={busy[`lead-draft-${lead.id}`]} variant="outline" onClick={useDraft} className="!px-2 !py-1 !text-[10px]">
              <CheckCircle2 className="h-3 w-3" /> 已发送，记入对话
            </BusyButton>
          </div>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, 1200))}
            rows={3}
            className={`${textareaClass} mt-1.5 !text-xs`}
          />
          {aiMeta && (
            <div className="mt-2 space-y-1 text-[10px] leading-4 text-[#384877]/50">
              {aiMeta.next_step && <div>下一步：{aiMeta.next_step}</div>}
              {aiMeta.risk_note && <div className="text-amber-700/80">边界提醒：{aiMeta.risk_note}</div>}
              {aiMeta.feedback_hint && <div>需求线索：{aiMeta.feedback_hint}</div>}
            </div>
          )}
        </div>
      )}
      {extracted && (
        <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-700">
          已沉淀反馈：{extracted}
        </p>
      )}
    </article>
  );
}

export default function OpsLeads({ snapshot, busy, runAction, buddyId, onBuddyChange }) {
  const insights = snapshot?.insights || [];
  const leads = snapshot?.workspace?.leads || [];
  const platforms = snapshot?.platforms || [];
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [platform, setPlatform] = useState("小红书");
  const [source, setSource] = useState("");
  const [optIn, setOptIn] = useState(true);
  const [notes, setNotes] = useState("");
  const [filterStage, setFilterStage] = useState("all");

  const filtered = leads.filter((lead) => filterStage === "all" || lead.stage === filterStage);

  const createLead = async () => {
    if (!name.trim() && !handle.trim()) {
      toast.info("请填写线索昵称或联系方式");
      return;
    }
    const result = await runAction("lead-create", () => httpRequest("/api/admin/ops/leads", {
      method: "POST",
      body: {
        name: name.trim(),
        handle: handle.trim(),
        platform,
        buddyId,
        source: source.trim(),
        optIn,
        notes: notes.trim(),
      },
    }), { success: "线索已添加" });
    if (!result) return;
    setName("");
    setHandle("");
    setSource("");
    setNotes("");
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#c9d5ef] bg-[#F4F7FD] px-4 py-3 text-xs leading-5 text-[#384877]/70">
        触达 Agent 只负责整理对话和生成回复草稿，不会自动发送消息。请只录入主动咨询、公开留言或已明确同意联系的用户；对方拒绝后立即在阶段里标为「明确拒绝」并停止联系。
      </div>

      <OpsCard title="添加沟通线索" subtitle="来源可以是主动私信、公开评论咨询、社群报名或线下活动登记" icon={UserPlus}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">昵称</span>
            <input value={name} onChange={(event) => setName(event.target.value.slice(0, 60))} placeholder="例如：小宇妈妈" className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">联系方式 / 平台昵称</span>
            <input value={handle} onChange={(event) => setHandle(event.target.value.slice(0, 100))} placeholder="例如：小红书 @小宇妈妈" className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">平台</span>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)} className={`${selectClass} mt-1`}>
              {platforms.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">关注搭子</span>
            <select value={buddyId} onChange={(event) => onBuddyChange(event.target.value)} className={`${selectClass} mt-1`}>
              {insights.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">来源（可选）</span>
            <input value={source} onChange={(event) => setSource(event.target.value.slice(0, 120))} placeholder="例如：笔记评论 / 社群报名 / 朋友介绍" className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">备注（可选）</span>
            <input value={notes} onChange={(event) => setNotes(event.target.value.slice(0, 300))} placeholder="对方最初提到的场景或问题" className={`${inputClass} mt-1`} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[#384877]/60">
            <input type="checkbox" checked={optIn} onChange={(event) => setOptIn(event.target.checked)} />
            我已确认对方主动咨询或明确同意被联系
          </label>
          <BusyButton busy={busy["lead-create"]} onClick={createLead}>
            {busy["lead-create"] ? "添加中…" : "添加线索"}
          </BusyButton>
        </div>
      </OpsCard>

      <OpsCard
        title="线索与沟通"
        subtitle={`${leads.length} 条线索 · ${leads.filter((lead) => lead.optIn).length} 条已确认可联系`}
        icon={MessagesSquare}
        action={(
          <select value={filterStage} onChange={(event) => setFilterStage(event.target.value)} className={`${selectClass} !w-auto !py-1 !text-xs`}>
            <option value="all">全部阶段</option>
            {STAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        )}
      >
        {filtered.length === 0 ? (
          <EmptyState>还没有线索。可以在「投放执行」里把追踪链接带来的主动咨询记录到这里。</EmptyState>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {filtered.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                buddyName={insights.find((item) => item.id === lead.buddyId)?.name}
                busy={busy}
                runAction={runAction}
              />
            ))}
          </div>
        )}
      </OpsCard>
    </div>
  );
}
