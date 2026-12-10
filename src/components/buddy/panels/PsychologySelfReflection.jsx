// 自我照见：五步认知更新练习（还原 → 区分 → 多视角 → 微实验 → 复盘）。
// 参考心栈「照见」原型，数据保存在搭子状态里；不做诊断，不替用户定义自己。
import React, { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Heart, Loader2, NotebookPen, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, useBuddyState } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { VoiceInput, VoiceTextarea } from "./VoiceInput";

const STEPS = [
  { short: "还原", title: "还原一次具体经历", subtitle: "先把摄像机拍到的，与脑海里的判断分开。" },
  { short: "区分", title: "区分事实与解释", subtitle: "不强迫自己积极，只让描述更准确、更有边界。" },
  { short: "多视角", title: "寻找其他可能", subtitle: "原来的解释是一种可能，不一定是唯一事实。" },
  { short: "微实验", title: "设计一个现实微实验", subtitle: "用一个小行动获得新经验，而不是反复想明白。" },
  { short: "更新", title: "复盘并更新观点", subtitle: "保留被验证的部分，也允许旧认识被修改。" },
];
const AFFIRMATIONS = [
  { title: "你已经开始认真地看见自己。", body: "愿意把事实、解释和情绪写下来，不是软弱或想太多，而是在理解自己如何保护、如何应对。", strength: "诚实观察" },
  { title: "你为旧结论留出了一点空间。", body: "找到例外、把「我总是」改成更准确的描述，是在慢慢拿回对自己的解释权。接纳当下，不等于放弃改变。", strength: "允许例外" },
  { title: "你没有急着成为标准答案。", body: "允许多种解释同时存在，是一种认知弹性。你可以保留不确定，也可以继续寻找更适合自己的理解。", strength: "多视角思考" },
  { title: "你把理解变成了一小步行动。", body: "真正的突破不一定是跨越很大的距离，也可以是在旧反应出现时，为自己多创造一个新选择。", strength: "行动勇气" },
  { title: "你正在更新对自己的认识。", body: "新认识不必比旧认识更积极，只需要更符合这次证据，并且给你留下一点行动空间。", strength: "认知更新" },
];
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

function timeLabel(value) {
  return String(value || "").replace("T", " ").slice(5, 16);
}

function Field({ label, value, onChange, placeholder, hint, rows = 3 }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] font-medium text-stone-600">{label}</span>
        {hint && <span className="text-[8px] text-stone-400">{hint}</span>}
      </div>
      <VoiceTextarea
        value={value}
        onChange={onChange}
        rows={rows}
        placeholder={placeholder}
        inputClassName="px-2.5 py-2 text-[10px] leading-5"
        voiceSize="xs"
        className="mt-1"
      />
    </label>
  );
}

export default function PsychologySelfReflection({ buddy, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const data = state?.psychology?.self_reflection && typeof state.psychology.self_reflection === "object"
    ? state.psychology.self_reflection
    : { sessions: [], currentId: null, manual: [] };
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  const manual = Array.isArray(data.manual) ? data.manual : [];
  const [session, setSession] = useState(null);
  const [energyIndex, setEnergyIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const accent = tint?.[2] || "#5b4868";

  const persist = (next, extra = {}) => {
    const nextSessions = [next, ...sessions.filter((item) => item.id !== next.id)].slice(0, 20);
    const nextData = {
      sessions: nextSessions,
      currentId: next.id,
      manual: extra.manual || manual,
    };
    setSaving(true);
    patch({ psychology: { self_reflection: nextData } });
    window.setTimeout(() => setSaving(false), 350);
  };

  const start = () => {
    const next = newSession();
    setSession(next);
    setFeedback(null);
    persist(next);
  };

  const open = (entry) => {
    setSession(entry);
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

  const valid = () => {
    if (!session) return false;
    if (session.step === 0) return Boolean(session.event.fact.trim() && session.event.interpretation.trim() && session.event.action.trim());
    if (session.step === 1) return Boolean(session.distinction.cameraFact.trim() && session.distinction.preciseStatement.trim());
    if (session.step === 2) return [session.perspectives.self, session.perspectives.situation, session.perspectives.relationship].filter((item) => item.trim()).length >= 2;
    if (session.step === 3) return Boolean(session.experiment.action.trim() && session.experiment.prediction.trim());
    return Boolean(session.review.actual.trim() && session.review.newBelief.trim());
  };

  const nextStep = () => {
    if (!session || !valid()) {
      toast.info("先完成本步的关键内容");
      return;
    }
    const step = Math.min(4, session.step + 1);
    const next = {
      ...session,
      step,
      maxStep: Math.max(session.maxStep, step),
      status: step === 4 ? "active" : session.status,
      updatedAt: new Date().toISOString(),
    };
    setSession(next);
    persist(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const prevStep = () => {
    if (!session) return;
    const next = { ...session, step: Math.max(0, session.step - 1), updatedAt: new Date().toISOString() };
    setSession(next);
    persist(next);
  };

  const askFeedback = async () => {
    if (!session || feedbackLoading) return;
    if (!session.event.fact.trim() && !session.event.interpretation.trim()) {
      toast.info("先写下发生了什么或你当时的解释");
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
    if (!session || !valid()) {
      toast.info("先把这次复盘写完");
      return;
    }
    const next = { ...session, step: 4, maxStep: 4, status: "completed", updatedAt: new Date().toISOString() };
    setSession(next);
    persist(next);
    toast.success("这次照见已完成");
  };

  const addManual = (kind, text) => {
    if (!text?.trim()) return;
    const entry = { id: `manual_${Date.now().toString(36)}`, kind, text: text.trim().slice(0, 260), createdAt: new Date().toISOString() };
    const nextManual = [entry, ...manual].slice(0, 30);
    if (session) persist(session, { manual: nextManual });
    else patch({ psychology: { self_reflection: { sessions, currentId: data.currentId || null, manual: nextManual } } });
    toast.success("已写入个人说明书");
  };

  const writeSessionToManual = () => {
    if (!session) return;
    const entries = [
      ["观察", session.event.fact],
      ["新认识", session.review.newBelief],
      ["责任", session.review.responsibility],
      ["能量", ENERGY_CARDS[energyIndex]],
    ].filter(([, text]) => text?.trim()).map(([kind, text], index) => ({
      id: `manual_${Date.now().toString(36)}_${index}`,
      kind,
      text: text.trim().slice(0, 260),
      createdAt: new Date().toISOString(),
    }));
    if (entries.length === 0) {
      toast.info("先写下一点观察或新认识");
      return;
    }
    const nextManual = [...entries, ...manual].slice(0, 30);
    persist(session, { manual: nextManual });
    toast.success("已写入个人说明书");
  };

  if (!session) {
    return (
      <div className="space-y-3">
        <PanelCard>
          <SectionTitle icon={Sparkles} extra={<Badge tone="indigo">5 步 · 自我照见</Badge>}>自我照见</SectionTitle>
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">不急着给自己下结论。用五步把一次具体经历拆开：看见事实、解释和情绪，找到例外和其他可能，再设计一个小实验，最后更新对自己的认识。</p>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-5">
            {STEPS.map((step, index) => (
              <div key={step.short} className="rounded-xl border border-stone-100 bg-white px-2 py-2">
                <div className="text-[8px] tracking-widest text-stone-400">0{index + 1}</div>
                <div className="mt-0.5 text-[10px] font-semibold text-stone-700">{step.short}</div>
                <p className="mt-0.5 text-[8px] leading-4 text-stone-400">{step.subtitle}</p>
              </div>
            ))}
          </div>
          <button type="button" onClick={start} className="mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}><Plus className="h-3 w-3" /> 开始一次照见</button>
          <p className="mt-1 text-[8px] text-stone-400">内容只保存在这颗搭子的状态里，不代表诊断，也不替你做人生决定。</p>
        </PanelCard>

        {sessions.length > 0 && (
          <PanelCard>
            <SectionTitle icon={BookOpen} extra={<span className="text-[8px] text-stone-400">{sessions.length} 次</span>}>照见记录</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {sessions.map((entry) => (
                <button key={entry.id} type="button" onClick={() => open(entry)} className="w-full rounded-xl border border-stone-100 bg-white px-2.5 py-2 text-left transition-colors hover:border-[#cbbfd6]">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-[10px] font-medium text-stone-700">{entry.title || "一次照见"}</span>
                    <span className="text-[8px] text-stone-400">{timeLabel(entry.updatedAt)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1">
                    <Badge tone={entry.status === "completed" ? "emerald" : "amber"}>{entry.status === "completed" ? "已完成" : `第 ${entry.step + 1} 步`}</Badge>
                    <span className="line-clamp-1 text-[8px] text-stone-400">{entry.event.fact || entry.event.interpretation || "尚未填写"}</span>
                  </div>
                </button>
              ))}
            </div>
          </PanelCard>
        )}

        <PanelCard>
          <SectionTitle icon={Heart} extra={<Badge tone="emerald">可以收藏</Badge>}>个人说明书</SectionTitle>
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">把被验证的观察、例外和新认识留在这里，慢慢形成一份更准确的「关于我」的说明书。</p>
          {manual.length === 0 ? (
            <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center text-[9px] text-stone-400">完成一次照见，或收下一句能量卡，就会出现在这里。</p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {manual.slice(0, 12).map((entry) => (
                <div key={entry.id} className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1"><Badge tone="indigo">{entry.kind}</Badge><span className="text-[8px] text-stone-400">{timeLabel(entry.createdAt)}</span></div>
                  <p className="mt-0.5 text-[10px] leading-5 text-stone-600">{entry.text}</p>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard>
          <SectionTitle icon={Sparkles}>今天的能量卡</SectionTitle>
          <p className="mt-2 rounded-xl bg-[#f7f2fa] px-3 py-2.5 text-[11px] leading-6 text-[#6b5a77]">{ENERGY_CARDS[energyIndex]}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setEnergyIndex((current) => (current + 1) % ENERGY_CARDS.length)} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">换一句</button>
            <button type="button" onClick={() => addManual("能量", ENERGY_CARDS[energyIndex])} className="rounded-full border border-[#cbbfd6] px-2.5 py-1 text-[9px] text-[#6b5a77]">收进说明书</button>
          </div>
        </PanelCard>
      </div>
    );
  }

  const step = STEPS[session.step] || STEPS[0];
  const affirmation = AFFIRMATIONS[session.step] || AFFIRMATIONS[4];

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => { persist(session); setSession(null); }} className="inline-flex items-center gap-1 text-[9px] text-stone-500"><ArrowLeft className="h-3 w-3" /> 返回</button>
          <div className="flex items-center gap-1">
            {STEPS.map((item, index) => (
              <button key={item.short} type="button" onClick={() => { if (index <= session.maxStep) { setSession({ ...session, step: index }); persist({ ...session, step: index }); } }} className={`h-1.5 w-6 rounded-full ${index <= session.step ? "bg-[#7b6488]" : "bg-stone-100"}`} aria-label={item.short} />
            ))}
          </div>
          <span className="text-[8px] text-stone-400">{saving ? <Loader2 className="inline h-3 w-3 animate-spin" /> : "已自动保存"}</span>
        </div>
        <div className="mt-2">
          <div className="text-[8px] tracking-widest text-stone-400">第 {session.step + 1} / 5 步 · {step.short}</div>
          <div className="mt-0.5 text-[14px] font-semibold text-stone-900">{step.title}</div>
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{step.subtitle}</p>
        </div>
      </PanelCard>

      <PanelCard>
        {session.step === 0 && (
          <div className="space-y-2.5">
            <Field label="发生了什么" hint="只写摄像机拍得到的画面和声音" value={session.event.fact} onChange={(value) => update("event.fact", value)} placeholder="例如：在会议里提出想法后，现场沉默了几秒，主持人接着进入下一议题。" />
            <Field label="当时脑海里怎么解释" value={session.event.interpretation} onChange={(value) => update("event.interpretation", value)} placeholder="例如：大家觉得我的想法很幼稚，我不适合公开表达。" />
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-[9px] font-medium text-stone-600">最强情绪</span>
                <VoiceInput
                  value={session.event.emotion}
                  onChange={(value) => update("event.emotion", value.slice(0, 30))}
                  placeholder="例如：紧张、委屈、愤怒"
                  inputClassName="px-2.5 py-2 text-[10px]"
                  voiceSize="xs"
                  className="mt-1"
                />
              </label>
              <label className="block">
                <span className="text-[9px] font-medium text-stone-600">情绪强度 {session.event.intensity}/10</span>
                <input type="range" min="1" max="10" value={session.event.intensity} onChange={(event) => update("event.intensity", Number(event.target.value))} className="mt-3 w-full accent-[#7b6488]" />
              </label>
            </div>
            <Field label="我当时的行动" value={session.event.action} onChange={(value) => update("event.action", value)} placeholder="例如：之后的讨论里没有再发言。" />
            <Field label="这个行动带来了什么影响" value={session.event.impact} onChange={(value) => update("event.impact", value)} placeholder="例如：暂时轻松了一些，但会后反复回想，更不敢表达。" />
          </div>
        )}

        {session.step === 1 && (
          <div className="space-y-2.5">
            <Field label="摄像机事实" hint="去掉「故意、总是、不在乎、我很差」等判断" value={session.distinction.cameraFact} onChange={(value) => update("distinction.cameraFact", value)} placeholder="例如：我发言后有几秒沉默，主持人接着进入下一议题；没有听到与会者评价我的想法。" />
            <Field label="例外：有没有一次不完全一样" value={session.distinction.exception} onChange={(value) => update("distinction.exception", value)} placeholder="例如：上次提前准备后，我在三人讨论中完整表达过一次，事后也没有人否定我。" />
            <Field label="更准确的描述" value={session.distinction.preciseStatement} onChange={(value) => update("distinction.preciseStatement", value)} placeholder="例如：我在人数较多、准备不足、回应不明确的场合，更容易怀疑自己。" />
          </div>
        )}

        {session.step === 2 && (
          <div className="space-y-2.5">
            <p className="rounded-lg bg-[#faf7fc] px-2.5 py-2 text-[9px] leading-5 text-[#6b5a77]">试着同时保留三种可能：我的状态、当时的情境、双方的互动。你不需要立刻决定哪一个才是真的。</p>
            <Field label="我的状态" value={session.perspectives.self} onChange={(value) => update("perspectives.self", value)} placeholder="当时睡眠、压力、期待和身体状态怎样？" />
            <Field label="情境因素" value={session.perspectives.situation} onChange={(value) => update("perspectives.situation", value)} placeholder="时间、场合、议程、对方处境里，还有哪些可能？" />
            <Field label="关系互动" value={session.perspectives.relationship} onChange={(value) => update("perspectives.relationship", value)} placeholder="对方的反应还可能意味着什么？我可以怎样确认？" />
            <div className="flex flex-wrap gap-1.5">
              {[["self", "我的状态"], ["situation", "情境"], ["relationship", "关系互动"]].map(([key, label]) => (
                <button key={key} type="button" onClick={() => update("perspectives.selected", key)} className={`rounded-full border px-2.5 py-1 text-[9px] ${session.perspectives.selected === key ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={session.perspectives.selected === key ? { backgroundColor: accent } : undefined}>{session.perspectives.selected === key ? <Check className="mr-0.5 inline h-3 w-3" /> : null}{label}视角</button>
              ))}
            </div>
          </div>
        )}

        {session.step === 3 && (
          <div className="space-y-2.5">
            <p className="rounded-lg bg-[#faf7fc] px-2.5 py-2 text-[9px] leading-5 text-[#6b5a77]">实验不是为了证明你足够好，而是收集一条新信息。把行动缩小到即使紧张，也有可能完成。</p>
            <Field label="我想试的一个小行动" value={session.experiment.action} onChange={(value) => update("experiment.action", value)} placeholder="例如：下次三人讨论前准备一句话，并完整表达一次。" />
            <Field label="我预测会发生什么" value={session.experiment.prediction} onChange={(value) => update("experiment.prediction", value)} placeholder="把担心也写下来，复盘时才有可对照的信息。" />
            <label className="block">
              <span className="text-[9px] font-medium text-stone-600">时间范围</span>
              <select value={session.experiment.timeframe} onChange={(event) => update("experiment.timeframe", event.target.value)} className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-600 outline-none focus:border-[#7b6488]">
                {["今天", "三天内", "一周内", "两周内"].map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>
        )}

        {session.step === 4 && (
          <div className="space-y-2.5">
            <Field label="实际发生了什么" value={session.review.actual} onChange={(value) => update("review.actual", value)} placeholder="只记录事实和对方的真实反馈。" />
            <Field label="这次经历支持了什么" value={session.review.supported} onChange={(value) => update("review.supported", value)} placeholder="哪些旧判断被验证了？" />
            <Field label="又没有支持什么" value={session.review.unsupported} onChange={(value) => update("review.unsupported", value)} placeholder="哪些旧判断需要修改或放下？" />
            <Field label="新的认识" value={session.review.newBelief} onChange={(value) => update("review.newBelief", value)} placeholder="新认识不必更积极，只需要更符合这次证据，并留下行动空间。" />
            <Field label="这件事里，我愿意承担的责任" hint="只承担属于你的那一小部分" value={session.review.responsibility || ""} onChange={(value) => update("review.responsibility", value)} placeholder="例如：我可以主动确认一次，而不是替对方猜；对方的选择不属于我的责任。" />
          </div>
        )}

        <div className="mt-3 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
          <div className="text-[8px] tracking-widest text-[#4d6180]">这一步的正向反馈 · {affirmation.strength}</div>
          <div className="mt-0.5 text-[10px] font-medium text-stone-700">{affirmation.title}</div>
          <p className="mt-0.5 text-[9px] leading-5 text-stone-500">{affirmation.body}</p>
        </div>

        <div className="mt-3 rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[8px] tracking-widest text-[#6b5a77]">换一个角度</div>
              <p className="mt-0.5 text-[9px] leading-5 text-stone-500">让搭子帮你看见资源、另一面、真善美，也看见现实里需要承担的部分。</p>
            </div>
            <button type="button" onClick={askFeedback} disabled={feedbackLoading} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#5a4868] px-3 py-1.5 text-[9px] font-medium text-white disabled:opacity-50">
              {feedbackLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {feedbackLoading ? "正在换角度…" : "让搭子陪我看"}
            </button>
          </div>
          {feedback?.risk === "high" ? (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-rose-700">{feedback.title || "先确保你此刻的安全"}</div>
              <p className="mt-0.5 text-[9px] leading-5 text-stone-700">{feedback.reflection || feedback.answer}</p>
              <ul className="mt-1 space-y-0.5">{(feedback.actions || []).map((item, index) => <li key={index} className="text-[9px] leading-4 text-rose-700">· {item}</li>)}</ul>
            </div>
          ) : feedback ? (
            <div className="mt-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-stone-800">{feedback.title}</div>
              <p className="rounded-lg bg-white px-2.5 py-2 text-[9px] leading-5 text-[#6b5a77]">{feedback.affirmation}</p>
              <div className="space-y-1">
                {(feedback.reframes || []).map((item) => (
                  <div key={item.lens} className="rounded-lg bg-white px-2.5 py-1.5">
                    <div className="text-[8px] font-medium text-stone-500">{item.lens}</div>
                    <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{item.reframe}</p>
                  </div>
                ))}
              </div>
              {(feedback.both_sides || []).length > 0 && (
                <div className="rounded-lg bg-white px-2.5 py-1.5">
                  <div className="text-[8px] font-medium text-stone-500">这件事的两面</div>
                  <ul className="mt-0.5 space-y-0.5">{feedback.both_sides.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-600">· {item}</li>)}</ul>
                </div>
              )}
              {(feedback.goodness || []).length > 0 && (
                <div className="rounded-lg bg-[#eef7f1] px-2.5 py-1.5">
                  <div className="text-[8px] font-medium text-emerald-700">看见真善美</div>
                  <ul className="mt-0.5 space-y-0.5">{feedback.goodness.map((item, index) => <li key={index} className="text-[9px] leading-4 text-emerald-800">· {item}</li>)}</ul>
                </div>
              )}
              {feedback.responsibility && (
                <div className="rounded-lg bg-[#faf9f7] px-2.5 py-1.5">
                  <div className="text-[8px] font-medium text-stone-500">回到现实责任</div>
                  <p className="mt-0.5 text-[9px] leading-5 text-stone-600">我愿意承担：{feedback.responsibility.mine}</p>
                  <p className="mt-0.5 text-[9px] leading-5 text-stone-500">不属于我的：{feedback.responsibility.not_mine}</p>
                  <p className="mt-0.5 text-[9px] leading-5 text-stone-600">下一步：{feedback.responsibility.next}</p>
                </div>
              )}
              {(feedback.steps || []).length > 0 && <ul className="space-y-0.5">{feedback.steps.map((item, index) => <li key={index} className="text-[9px] leading-4 text-stone-500">· {item}</li>)}</ul>}
              <p className="text-[8px] leading-4 text-stone-400">{feedback.caveat || feedback.disclaimer}</p>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {session.step > 0 && <button type="button" onClick={prevStep} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-[9px] text-stone-500"><ArrowLeft className="h-3 w-3" /> 上一步</button>}
          {session.step < 4 ? (
            <button type="button" onClick={nextStep} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>存下这一步 <ArrowRight className="h-3 w-3" /></button>
          ) : (
            <>
              <button type="button" onClick={finish} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}><Check className="h-3 w-3" /> 完成这次照见</button>
              <button type="button" onClick={writeSessionToManual} className="inline-flex items-center gap-1 rounded-full border border-[#cbbfd6] px-3 py-1.5 text-[9px] text-[#6b5a77]"><NotebookPen className="h-3 w-3" /> 写入个人说明书</button>
            </>
          )}
        </div>
      </PanelCard>
    </div>
  );
}
