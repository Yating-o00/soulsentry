// 自我照见：三步整理一次具体经历（还原 → 换个角度 → 下一步）。
// 数据保存在搭子状态里；不做诊断，不替用户定义自己。
import React, { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { formatShanghai } from "@/lib/timeCore";
import { PanelCard, useBuddyState } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { VoiceTextarea } from "./VoiceInput";

const STEPS = [
  { short: "还原", title: "发生了什么" },
  { short: "换角度", title: "换个角度" },
  { short: "行动", title: "下一步" },
];
const EMOTIONS = ["平静", "焦虑", "委屈", "愤怒", "难过", "疲惫", "说不清"];
const ENERGY_CARDS = [
  "你不需要先成为更好的人，才值得被自己温柔对待。",
  "过去的反应曾经保护过你；现在，你可以慢慢为自己增加新的选择。",
  "突破不是把自己推向更远的地方，而是在适合的节奏里，比昨天多一点自由。",
  "你可以一边接纳现在的自己，一边学习用新的方式照顾自己。",
  "不是所有坚持都需要用力。有时，真正勇敢的是承认疲惫、调整方向。",
  "你不必证明自己的价值，才能开始过自己认同的生活。",
];
const EMPTY = {
  event: { fact: "", interpretation: "", emotion: "", intensity: 5, action: "", impact: "" },
  distinction: { cameraFact: "", exception: "", preciseStatement: "" },
  perspectives: { self: "", situation: "", relationship: "", selected: "" },
  experiment: { action: "", prediction: "", timeframe: "一周内" },
  review: { actual: "", supported: "", unsupported: "", newBelief: "", responsibility: "" },
};

function newSession() {
  return {
    id: `reflect_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    title: "一次照见",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: "active",
    step: 0,
    maxStep: 0,
    ...EMPTY,
    event: { ...EMPTY.event },
    distinction: { ...EMPTY.distinction },
    perspectives: { ...EMPTY.perspectives },
    experiment: { ...EMPTY.experiment },
    review: { ...EMPTY.review },
  };
}

// 兼容旧版 5 步记录：0→还原，1→换个角度，2 及以后→下一步。
function normalizeStep(entry) {
  return Math.min(2, Math.max(0, Number(entry?.step) || 0));
}

function timeLabel(value) {
  return value ? formatShanghai(value, "MM-dd HH:mm") : "";
}

function Field({ label, value, onChange, placeholder, rows = 2 }) {
  return (
    <label className="block">
      <span className="text-[10px] font-medium text-stone-600">{label}</span>
      <VoiceTextarea
        value={value}
        onChange={onChange}
        rows={rows}
        placeholder={placeholder}
        inputClassName="px-2.5 py-2 text-[11px] leading-5"
        className="mt-1"
      />
    </label>
  );
}

export default function PsychologySelfReflection({ buddy, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const data = state?.psychology?.self_reflection && typeof state.psychology.self_reflection === "object"
    ? state.psychology.self_reflection
    : { sessions: [], currentId: null };
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  const [session, setSession] = useState(null);
  const [energyIndex, setEnergyIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const accent = tint?.[2] || "#5b4868";
  const currentStep = Math.min(2, Math.max(0, Number(session?.step) || 0));

  const persist = (next) => {
    const nextSessions = [next, ...sessions.filter((item) => item.id !== next.id)].slice(0, 20);
    const nextData = {
      sessions: nextSessions,
      currentId: next.id,
    };
    setSaving(true);
    patch({ psychology: { self_reflection: nextData } });
    window.setTimeout(() => setSaving(false), 350);
  };

  const removeSession = (id) => {
    const nextSessions = sessions.filter((item) => item.id !== id);
    patch({
      psychology: {
        self_reflection: {
          sessions: nextSessions,
          currentId: data.currentId === id ? null : data.currentId,
        },
      },
    });
    if (session?.id === id) {
      setSession(null);
      setFeedback(null);
    }
    toast.success("已删除这次照见");
  };

  const start = () => {
    const next = newSession();
    setSession(next);
    setFeedback(null);
    persist(next);
  };

  const open = (entry) => {
    const normalized = {
      ...entry,
      step: normalizeStep(entry),
      maxStep: Math.min(2, Number(entry.maxStep) || 0),
    };
    setSession(normalized);
    setFeedback(entry.ai_feedback || null);
  };

  const update = (path, value) => {
    setSession((current) => {
      if (!current) return current;
      const keys = path.split(".");
      const next = { ...current, updatedAt: new Date().toISOString() };
      let cursor = next;
      for (let index = 0; index < keys.length - 1; index += 1) {
        const key = keys[index];
        cursor[key] = { ...cursor[key] };
        cursor = cursor[key];
      }
      cursor[keys[keys.length - 1]] = value;
      if (keys[0] === "event" && keys[1] === "fact" && (!current.title || current.title === "一次照见")) {
        next.title = value.trim().slice(0, 24) || "一次照见";
      }
      return next;
    });
  };

  const valid = (stepIndex = currentStep) => {
    if (!session) return false;
    if (stepIndex === 0) return Boolean(session.event.fact.trim() && session.event.interpretation.trim());
    if (stepIndex === 1) return Boolean(session.perspectives.situation.trim() || session.distinction.preciseStatement.trim());
    return Boolean(session.experiment.action.trim());
  };

  const nextStep = () => {
    if (!session || !valid()) {
      toast.info("先完成这一步");
      return;
    }
    const step = Math.min(2, currentStep + 1);
    const next = {
      ...session,
      step,
      maxStep: Math.max(Number(session.maxStep) || 0, step),
      updatedAt: new Date().toISOString(),
    };
    setSession(next);
    persist(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const prevStep = () => {
    if (!session) return;
    const next = { ...session, step: Math.max(0, currentStep - 1), updatedAt: new Date().toISOString() };
    setSession(next);
    persist(next);
  };

  const askFeedback = async () => {
    if (!session || feedbackLoading) return;
    if (!session.event.fact.trim() && !session.event.interpretation.trim()) {
      toast.info("先写下发生了什么或当时的解释");
      return;
    }
    setFeedbackLoading(true);
    try {
      const data = await httpRequest("/api/psychology/reflection/feedback", {
        method: "POST",
        body: { session },
      });
      setFeedback(data.feedback);
      const next = { ...session, ai_feedback: data.feedback, updatedAt: new Date().toISOString() };
      setSession(next);
      persist(next);
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "反馈暂时没有准备好");
    } finally {
      setFeedbackLoading(false);
    }
  };

  const finish = () => {
    if (!session || !valid(2)) {
      toast.info("先写下一个想做的小步");
      return;
    }
    const next = { ...session, step: 2, maxStep: 2, status: "completed", updatedAt: new Date().toISOString() };
    setSession(next);
    persist(next);
    toast.success("这次照见已完成");
  };

  if (!session) {
    return (
      <div className="space-y-3">
        <PanelCard>
          <SectionTitle icon={Sparkles} extra={<Badge tone="indigo">3 步</Badge>}>自我照见</SectionTitle>
          <p className="mt-1 text-[10px] text-stone-400">发生了什么 · 换个角度 · 下一步</p>
          <button type="button" onClick={start} className="mt-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>
            <Plus className="h-3 w-3 shrink-0" /> 开始一次照见
          </button>
        </PanelCard>

        {sessions.length > 0 && (
          <PanelCard>
            <SectionTitle icon={BookOpen} extra={<span className="text-[8px] text-stone-400">{sessions.length} 次</span>}>照见记录</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {sessions.map((entry) => (
                <div key={entry.id} className="flex items-start gap-1 rounded-xl border border-stone-100 bg-white transition-colors hover:border-[#cbbfd6]">
                  <button type="button" onClick={() => open(entry)} className="min-w-0 flex-1 px-2.5 py-2 text-left">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-[10px] font-medium text-stone-700">{entry.title || "一次照见"}</span>
                      <span className="text-[8px] text-stone-400">{timeLabel(entry.updatedAt)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1">
                      <Badge tone={entry.status === "completed" ? "emerald" : "amber"}>
                        {entry.status === "completed" ? "已完成" : `第 ${normalizeStep(entry) + 1} 步`}
                      </Badge>
                      <span className="line-clamp-1 text-[8px] text-stone-400">{entry.event.fact || entry.event.interpretation || "尚未填写"}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSession(entry.id)}
                    aria-label="删除这次照见"
                    title="删除这次照见"
                    className="mt-1.5 shrink-0 rounded-full p-1.5 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </PanelCard>
        )}

        <PanelCard>
          <SectionTitle icon={Sparkles}>今天的能量卡</SectionTitle>
          <p className="mt-2 rounded-xl bg-[#f7f2fa] px-3 py-2.5 text-[11px] leading-6 text-[#6b5a77]">{ENERGY_CARDS[energyIndex]}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setEnergyIndex((current) => (current + 1) % ENERGY_CARDS.length)} className="whitespace-nowrap rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">换一句</button>
          </div>
        </PanelCard>
      </div>
    );
  }

  const step = STEPS[currentStep] || STEPS[0];

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => { persist(session); setSession(null); }} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] text-stone-500">
            <ArrowLeft className="h-3 w-3 shrink-0" /> 返回
          </button>
          <div className="flex items-center gap-1">
            {STEPS.map((item, index) => (
              <button
                key={item.short}
                type="button"
                onClick={() => { if (index <= (Number(session.maxStep) || 0)) { const next = { ...session, step: index }; setSession(next); persist(next); } }}
                className={`h-1.5 w-6 rounded-full ${index <= currentStep ? "bg-[#7b6488]" : "bg-stone-100"}`}
                aria-label={item.short}
              />
            ))}
          </div>
          <span className="shrink-0 whitespace-nowrap text-[8px] text-stone-400">{saving ? <Loader2 className="inline h-3 w-3 animate-spin" /> : "已自动保存"}</span>
        </div>
        <div className="mt-2">
          <div className="text-[8px] tracking-widest text-stone-400">第 {currentStep + 1} / 3 步 · {step.short}</div>
          <div className="mt-0.5 text-[14px] font-semibold text-stone-900">{step.title}</div>
        </div>
      </PanelCard>

      <PanelCard>
        {currentStep === 0 && (
          <div className="space-y-2.5">
            <Field label="发生了什么" value={session.event.fact} onChange={(value) => update("event.fact", value)} placeholder="只写看到、听到的事实" />
            <Field label="当时的解释" value={session.event.interpretation} onChange={(value) => update("event.interpretation", value)} placeholder="脑海里冒出的想法或担心" />
            <div>
              <span className="text-[10px] font-medium text-stone-600">当时的情绪</span>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {EMOTIONS.map((emotion) => {
                  const active = session.event.emotion === emotion;
                  return (
                    <button
                      key={emotion}
                      type="button"
                      onClick={() => update("event.emotion", active ? "" : emotion)}
                      className={`whitespace-nowrap rounded-full border px-2.5 py-1 text-[9px] ${active ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`}
                      style={active ? { backgroundColor: accent } : undefined}
                    >
                      {emotion}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {currentStep === 1 && (
          <div className="space-y-2.5">
            <Field label="还有哪些可能" value={session.perspectives.situation} onChange={(value) => update("perspectives.situation", value)} placeholder="当时的状态、场合、对方处境，还可能是什么？" rows={3} />
            <Field label="更准确的一句话" value={session.distinction.preciseStatement} onChange={(value) => update("distinction.preciseStatement", value)} placeholder="把「我总是…」改成更具体、有边界的描述" />
          </div>
        )}

        {currentStep === 2 && (
          <div className="space-y-2.5">
            <Field label="我想试的一小步" value={session.experiment.action} onChange={(value) => update("experiment.action", value)} placeholder="今天或本周能做的一个小动作" />
            <Field label="新的认识" value={session.review.newBelief} onChange={(value) => update("review.newBelief", value)} placeholder="这件事让我更清楚的是什么？" />
          </div>
        )}

        <div className="mt-3 rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-[#6b5a77]">想听听搭子的看法？</span>
            <button type="button" onClick={askFeedback} disabled={feedbackLoading} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#5a4868] px-3 py-1.5 text-[9px] font-medium text-white disabled:opacity-50">
              {feedbackLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {feedbackLoading ? "正在换角度…" : "换一个角度"}
            </button>
          </div>
          {feedback?.risk === "high" ? (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-rose-700">{feedback.title || "先确保你此刻的安全"}</div>
              <p className="mt-0.5 text-[9px] leading-5 text-stone-700">{feedback.reflection || feedback.answer}</p>
            </div>
          ) : feedback ? (
            <div className="mt-2 space-y-1.5 rounded-lg bg-white px-2.5 py-2">
              {feedback.title && <div className="text-[11px] font-semibold text-stone-800">{feedback.title}</div>}
              {feedback.affirmation && <p className="text-[10px] leading-5 text-[#6b5a77]">{feedback.affirmation}</p>}
              {(feedback.reframes || []).slice(0, 2).map((item) => (
                <p key={item.lens} className="text-[9px] leading-5 text-stone-600">
                  <span className="font-medium text-stone-500">{item.lens}：</span>{item.reframe}
                </p>
              ))}
              {feedback.responsibility?.next && (
                <p className="text-[9px] leading-5 text-stone-600"><span className="font-medium text-stone-500">下一步：</span>{feedback.responsibility.next}</p>
              )}
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {currentStep > 0 && (
            <button type="button" onClick={prevStep} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-stone-200 px-3 py-1.5 text-[9px] text-stone-500">
              <ArrowLeft className="h-3 w-3 shrink-0" /> 上一步
            </button>
          )}
          {currentStep < 2 ? (
            <button type="button" onClick={nextStep} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>
              存下这一步 <ArrowRight className="h-3 w-3 shrink-0" />
            </button>
          ) : (
            <button type="button" onClick={finish} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>
              <Check className="h-3 w-3 shrink-0" /> 完成这次照见
            </button>
          )}
        </div>
      </PanelCard>
    </div>
  );
}
