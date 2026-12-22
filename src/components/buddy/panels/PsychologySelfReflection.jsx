// 自我照见 · 场景化虚拟人对话：
// 走进一个场景，与虚拟人进行【自我照见】或【倾诉与回应】；
// 虚拟人针对不同情绪给出不同反应，并始终附上专业心理指导。
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen, Brain, Check, ChevronDown, ChevronUp, HeartHandshake, Lightbulb, ListChecks,
  Loader2, MessageCircle, RotateCcw, Send, ShieldCheck, Sparkles, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { formatShanghai } from "@/lib/timeCore";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";
import {
  PSYCHOLOGY_EMOTIONS,
  PSYCHOLOGY_EMPTY_REFLECTION,
  PSYCHOLOGY_SCENES,
  PSYCHOLOGY_SCENE_MODES,
  detectSceneEmotion,
  getEmotionProfile,
  getPsychologyScene,
  getSceneMode,
  normalizeEmotionLabel,
  sceneOpening,
} from "../../../../shared/psychologyScene.js";
import { PanelCard, useBuddyState } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { VoiceTextarea } from "./VoiceInput";
import { SceneMini, SceneStage } from "./PsychologySceneStage";

const EMOTIONS = PSYCHOLOGY_EMOTIONS.map((item) => item.label);
const MODES = Object.values(PSYCHOLOGY_SCENE_MODES);
const REFLECTION_ROWS = [
  ["fact", "发生了什么"],
  ["feeling", "当时的感受"],
  ["body", "身体的感觉"],
  ["interpretation", "当时的想法"],
  ["need", "在意的需要"],
  ["perspective", "换个角度"],
  ["action", "想试的一小步"],
];

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function timeLabel(value) {
  return value ? formatShanghai(value, "MM-dd HH:mm") : "";
}

function emptyReflection() {
  return { ...PSYCHOLOGY_EMPTY_REFLECTION };
}

function isSceneSession(entry) {
  return Boolean(entry && entry.sceneId && Array.isArray(entry.messages) && entry.messages.length > 0);
}

function sessionTitle(scene, mode, reflection) {
  const modeMeta = getSceneMode(mode);
  if (modeMeta.key === "reflect" && String(reflection?.fact || "").trim()) {
    return String(reflection.fact).trim().slice(0, 24);
  }
  return `${scene.name} · ${modeMeta.label}`;
}

function createSession(scene, mode) {
  const now = new Date().toISOString();
  const modeMeta = getSceneMode(mode);
  return {
    id: uid("reflect"),
    title: sessionTitle(scene, modeMeta.key, null),
    createdAt: now,
    updatedAt: now,
    status: "active",
    source: "scene_dialogue",
    sceneId: scene.id,
    mode: modeMeta.key,
    emotion: "",
    lastEmotion: "",
    intensity: 3,
    messages: [
      {
        id: uid("msg"),
        role: "companion",
        text: sceneOpening(scene, modeMeta.key),
        data: { intro: true, tone: getEmotionProfile("复杂").tone, emotion: "" },
      },
    ],
    reflection: emptyReflection(),
    step: 0,
    stage: "see",
    completed: false,
    summary: "",
  };
}

function normalizeSession(entry) {
  const scene = getPsychologyScene(entry.sceneId);
  const mode = PSYCHOLOGY_SCENE_MODES[entry.mode] ? entry.mode : "reflect";
  return {
    ...entry,
    title: entry.title || `${scene.name} · ${getSceneMode(mode).label}`,
    sceneId: scene.id,
    mode,
    emotion: normalizeEmotionLabel(entry.emotion) || entry.emotion || "",
    lastEmotion: normalizeEmotionLabel(entry.lastEmotion) || entry.lastEmotion || "",
    intensity: Math.min(5, Math.max(1, Number(entry.intensity) || 3)),
    messages: Array.isArray(entry.messages) ? entry.messages : [],
    reflection: { ...emptyReflection(), ...(entry.reflection || {}) },
    step: Math.min(3, Math.max(0, Number(entry.step) || 0)),
    completed: Boolean(entry.completed),
    summary: entry.summary || "",
  };
}

function CrisisCard({ crisis }) {
  if (!crisis) return null;
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> {crisis.title || "先确保你此刻的安全"}
      </div>
      <p className="mt-1 text-[10.5px] leading-6 text-stone-700">{crisis.reflection}</p>
      <ul className="mt-2 space-y-1">
        {(crisis.actions || []).map((item, index) => (
          <li key={index} className="text-[10px] leading-5 text-rose-700">· {item}</li>
        ))}
      </ul>
      <p className="mt-2 text-[9px] leading-relaxed text-rose-500">{crisis.disclaimer}</p>
    </div>
  );
}

function StepTracker({ step, completed }) {
  const steps = PSYCHOLOGY_SCENE_MODES.reflect.steps;
  return (
    <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      {steps.map((item, index) => {
        const done = completed || index < step;
        const active = !completed && index === step;
        return (
          <div
            key={item.key}
            className={cn(
              "rounded-xl border px-2 py-1.5 transition-colors",
              done ? "border-transparent bg-[#f1ecf5]" : active ? "border-[#cbbfd6] bg-[#faf7fc]" : "border-stone-100 bg-white"
            )}
          >
            <div className="flex items-center gap-1">
              <span
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-medium",
                  done ? "bg-[#5b4868] text-white" : active ? "bg-[#e6dcec] text-[#5b4868]" : "bg-stone-100 text-stone-400"
                )}
              >
                {done ? <Check className="h-2.5 w-2.5" /> : index + 1}
              </span>
              <span className={cn("truncate text-[9px] font-medium", done || active ? "text-[#5b4868]" : "text-stone-400")}>
                {item.label}
              </span>
            </div>
            <div className="mt-0.5 line-clamp-1 text-[8px] text-stone-400">{item.hint}</div>
          </div>
        );
      })}
    </div>
  );
}

function CompanionMessage({ message, scene, expanded, onToggle, fallbackProfile, tint }) {
  const data = message.data || {};
  if (data.risk === "high") {
    return (
      <div className="flex items-start gap-2">
        <div className="mt-0.5 shrink-0"><Orb size={26} tint={tint} /></div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 text-[9px] text-stone-400">{scene.companion.name} · {scene.companion.role}</div>
          <CrisisCard crisis={data} />
        </div>
      </div>
    );
  }
  const profile = getEmotionProfile(data.emotion || fallbackProfile.label);
  const hasGuide = Boolean(data.professional_view || data.guidance?.length || data.technique?.name);
  const open = Boolean(expanded);
  return (
    <div className="flex items-start gap-2">
      <div className="mt-0.5 shrink-0"><Orb size={26} tint={tint} /></div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-medium text-stone-500">{scene.companion.name}</span>
          <span className="text-[8px] text-stone-300">{scene.companion.role}</span>
          {data.tone && !data.intro && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[8px] font-medium text-[#5b4868]"
              style={{ backgroundColor: `${profile.ambience.glow}2e` }}
            >
              {data.tone}
            </span>
          )}
          {data.emotion && !data.intro && (
            <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[8px] text-stone-500">
              {data.emotion}{data.emotion_intensity ? ` ${data.emotion_intensity}/5` : ""}
            </span>
          )}
          {data.risk === "watch" && (
            <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[8px] text-rose-600">先照顾安全</span>
          )}
        </div>
        <div className="mt-1 rounded-2xl rounded-tl-md border border-stone-100 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
          <p className="whitespace-pre-wrap text-[11.5px] leading-6 text-stone-800">{message.text}</p>
          {data.question && !data.intro && (
            <div className="mt-2 flex items-start gap-1.5 rounded-xl bg-[#f7f2fa] px-2.5 py-2">
              <MessageCircle className="mt-0.5 h-3 w-3 shrink-0 text-[#7b6488]" />
              <p className="text-[10px] leading-5 text-[#6b5a77]">
                <span className="font-medium">{scene.companion.name}想轻轻问你：</span>{data.question}
              </p>
            </div>
          )}
        </div>
        {hasGuide && !data.intro && (
          <div className="mt-1.5 overflow-hidden rounded-2xl border border-[#e6dcec] bg-[#faf7fc]">
            <button
              type="button"
              onClick={onToggle}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-[10px] font-semibold text-[#5b4868]">
                <Brain className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">专业心理指导{data.framework ? ` · ${data.framework}` : ""}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[8.5px] text-[#7b6488]">
                {open ? "收起" : "展开"}{open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </span>
            </button>
            {open && (
              <div className="space-y-2 border-t border-[#ebe2f1] bg-white px-3 py-2.5">
                {data.professional_view && (
                  <p className="text-[10.5px] leading-5 text-stone-600">{data.professional_view}</p>
                )}
                {data.guidance?.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1 text-[8.5px] tracking-widest text-stone-400">
                      <ListChecks className="h-3 w-3" /> 可以试试
                    </div>
                    {data.guidance.map((item, index) => (
                      <div key={`${item.title || "guide"}-${index}`} className="rounded-xl bg-[#faf7fc] px-2.5 py-1.5">
                        {item.title && <div className="text-[10px] font-medium text-stone-800">{item.title}</div>}
                        {item.detail && <p className="mt-0.5 text-[10px] leading-5 text-stone-600">{item.detail}</p>}
                      </div>
                    ))}
                  </div>
                )}
                {data.technique?.name && (
                  <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[9px] font-semibold text-[#4d6180]">
                      <Lightbulb className="h-3 w-3 shrink-0" /> 今天可以练：{data.technique.name}
                    </div>
                    {data.technique.steps?.length > 0 && (
                      <ol className="mt-1 space-y-0.5">
                        {data.technique.steps.map((step, index) => (
                          <li key={index} className="flex items-start gap-1.5 text-[9.5px] leading-5 text-stone-600">
                            <span className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-white text-[7.5px] text-[#4d6180]">
                              {index + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
                {data.needs?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[8px] tracking-widest text-stone-400">可能的需要</span>
                    {data.needs.slice(0, 4).map((item) => (
                      <span key={item} className="rounded-full border border-stone-200 px-1.5 py-0.5 text-[8px] text-stone-500">{item}</span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function LegacyRecordCard({ entry, onClose }) {
  const event = entry.event || {};
  const experiment = entry.experiment || {};
  const review = entry.review || {};
  const rows = [
    ["发生了什么", event.fact],
    ["当时的解释", event.interpretation],
    ["当时的情绪", [event.emotion, event.intensity ? `强度 ${event.intensity}/10` : ""].filter(Boolean).join(" · ")],
    ["还有哪些可能", entry.perspectives?.situation],
    ["更准确的一句话", entry.distinction?.preciseStatement],
    ["我想试的一小步", experiment.action],
    ["新的认识", review.newBelief],
  ].filter(([, value]) => String(value || "").trim());
  return (
    <PanelCard>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-semibold text-stone-800">
          {entry.title || "一次照见"} <span className="ml-1 text-[8px] font-normal text-stone-400">已保存的记录</span>
        </div>
        <button type="button" onClick={onClose} className="shrink-0 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">收起</button>
      </div>
      <div className="mt-2 space-y-1.5">
        {rows.length === 0 ? (
          <p className="text-[9px] text-stone-400">这次记录没有更多内容。</p>
        ) : rows.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-[#faf7fc] px-2.5 py-1.5">
            <div className="text-[8px] tracking-widest text-[#7b6488]">{label}</div>
            <p className="mt-0.5 text-[10px] leading-5 text-stone-600">{value}</p>
          </div>
        ))}
      </div>
    </PanelCard>
  );
}

export default function PsychologySelfReflection({ buddy, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const data = state?.psychology?.self_reflection && typeof state.psychology.self_reflection === "object"
    ? state.psychology.self_reflection
    : { sessions: [], currentId: null };
  const sessions = Array.isArray(data.sessions) ? data.sessions : [];
  const [session, setSession] = useState(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [legacyRecord, setLegacyRecord] = useState(null);
  const [expandedGuides, setExpandedGuides] = useState({});
  const chatRef = useRef(null);
  const accent = tint?.[2] || "#5b4868";

  const activeScene = session ? getPsychologyScene(session.sceneId) : null;
  const modeMeta = session ? getSceneMode(session.mode) : null;
  const lastUserText = useMemo(() => {
    if (!session) return "";
    for (let index = session.messages.length - 1; index >= 0; index -= 1) {
      if (session.messages[index].role === "user") return session.messages[index].text || "";
    }
    return "";
  }, [session]);
  const latestCompanion = useMemo(() => {
    if (!session) return null;
    for (let index = session.messages.length - 1; index >= 0; index -= 1) {
      if (session.messages[index].role === "companion") return session.messages[index];
    }
    return null;
  }, [session]);
  const displayEmotion = normalizeEmotionLabel(session?.emotion)
    || normalizeEmotionLabel(latestCompanion?.data?.emotion)
    || detectSceneEmotion(lastUserText)
    || "复杂";
  const displayProfile = getEmotionProfile(displayEmotion);
  const activeStep = session ? Math.min(3, Math.max(0, Number(session.step) || 0)) : 0;
  const reflection = session?.reflection || emptyReflection();
  const hasReflection = REFLECTION_ROWS.some(([key]) => String(reflection[key] || "").trim());

  const saveSession = (entry) => {
    if (!entry?.id) return;
    const nextSessions = [entry, ...sessions.filter((item) => item.id !== entry.id)].slice(0, 20);
    patch({ psychology: { self_reflection: { sessions: nextSessions, currentId: entry.id } } });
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
    if (session?.id === id) setSession(null);
    if (legacyRecord?.id === id) setLegacyRecord(null);
    toast.success("已删除这次照见");
  };

  useEffect(() => {
    const element = chatRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [session?.messages?.length, sending]);

  const enterScene = (scene) => {
    const next = createSession(scene, "reflect");
    setSession(next);
    setDraft("");
    setError("");
    setExpandedGuides({});
    setLegacyRecord(null);
  };

  const openSession = (entry) => {
    setSession(normalizeSession(entry));
    setDraft("");
    setError("");
    setExpandedGuides({});
    setLegacyRecord(null);
  };

  const saveIfStarted = (current) => {
    if (current?.messages?.some((message) => message.role === "user")) saveSession(current);
  };

  const leaveScene = () => {
    if (sending) return;
    saveIfStarted(session);
    setSession(null);
    setDraft("");
    setError("");
    setExpandedGuides({});
  };

  const switchMode = (nextMode) => {
    if (!session || sending || session.mode === nextMode) return;
    saveIfStarted(session);
    const next = createSession(activeScene, nextMode);
    next.emotion = session.emotion;
    next.intensity = session.intensity;
    setSession(next);
    setDraft("");
    setError("");
    setExpandedGuides({});
  };

  const restartScene = () => {
    if (!session || sending) return;
    saveIfStarted(session);
    const next = createSession(activeScene, session.mode);
    next.emotion = session.emotion;
    next.intensity = session.intensity;
    setSession(next);
    setDraft("");
    setError("");
    setExpandedGuides({});
  };

  const chooseEmotion = (label) => {
    if (!session) return;
    setSession((current) => (current ? { ...current, emotion: current.emotion === label ? "" : label } : current));
  };

  const chooseIntensity = (value) => {
    if (!session) return;
    setSession((current) => (current ? { ...current, intensity: value } : current));
  };

  const sendMessage = async (overrideText) => {
    if (!session || !activeScene || sending) return;
    const content = String(overrideText ?? draft).trim();
    if (!content) {
      toast.info(session.mode === "reflect" ? "说说此刻想照见的事" : "先写下你想说的话");
      return;
    }
    const history = session.messages
      .slice(-10)
      .map((message) => ({ role: message.role, text: String(message.text || "").slice(0, 1000) }));
    const userMessage = { id: uid("msg"), role: "user", text: content };
    const optimistic = {
      ...session,
      messages: [...session.messages, userMessage],
      updatedAt: new Date().toISOString(),
    };
    setSession(optimistic);
    setDraft("");
    setError("");
    setSending(true);
    saveSession(optimistic);
    const userTurn = optimistic.messages.filter((message) => message.role === "user").length;
    try {
      const result = await httpRequest("/api/psychology/scene/dialogue", {
        method: "POST",
        body: {
          sceneId: session.sceneId,
          mode: session.mode,
          text: content,
          emotion: session.emotion || "",
          intensity: session.intensity || 3,
          history,
          reflection: session.reflection || emptyReflection(),
          turn: Math.max(0, userTurn - 1),
        },
      });
      const response = result?.response || {};
      const companionMessage = {
        id: uid("msg"),
        role: "companion",
        text: response.reply || response.reflection || "我在这里。",
        data: response,
      };
      const isReflect = session.mode === "reflect";
      const mergedReflection = isReflect
        ? { ...emptyReflection(), ...(session.reflection || {}), ...(response.reflection_update || {}) }
        : session.reflection;
      const isCrisis = response.risk === "high";
      const nextStep = isReflect && Number.isFinite(Number(response.step))
        ? Math.min(3, Math.max(0, Number(response.step)))
        : session.step;
      const completed = !isCrisis && Boolean(response.completed);
      const next = {
        ...optimistic,
        emotion: session.emotion || "",
        lastEmotion: normalizeEmotionLabel(response.emotion) || session.lastEmotion || "",
        intensity: session.intensity || 3,
        messages: [...optimistic.messages, companionMessage],
        reflection: mergedReflection,
        step: nextStep,
        stage: response.stage || session.stage || "see",
        completed,
        status: completed ? "completed" : optimistic.status,
        summary: response.summary || (completed ? optimistic.summary : ""),
        title: sessionTitle(activeScene, session.mode, mergedReflection),
        updatedAt: new Date().toISOString(),
      };
      setSession(next);
      saveSession(next);
      if (completed && !session.completed) toast.success("这次照见已完成");
    } catch (requestError) {
      const message = requestError?.data?.message || requestError?.message || "虚拟人暂时没有回应上来，请稍后再试";
      setError(message);
      toast.error(message);
    } finally {
      setSending(false);
    }
  };

  if (!session) {
    return (
      <div className="space-y-3">
        <PanelCard>
          <SectionTitle icon={Sparkles} extra={<Badge tone="indigo">场景化 · 虚拟人对话</Badge>}>自我照见</SectionTitle>
          <p className="mt-1 text-[10px] leading-5 text-stone-400">
            走进一个场景，虚拟人会陪你完成一次【自我照见】或【倾诉与回应】。不同的情绪，会被不同的方式接住；每一次回应都包含专业心理指导。
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {MODES.map((item) => (
              <div key={item.key} className="rounded-2xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5b4868]">
                  {item.key === "reflect" ? <Brain className="h-3.5 w-3.5" /> : <HeartHandshake className="h-3.5 w-3.5" />}
                  【{item.label}】
                </div>
                <p className="mt-1 text-[9.5px] leading-5 text-stone-500">{item.hint}</p>
              </div>
            ))}
          </div>
        </PanelCard>

        <PanelCard>
          <SectionTitle icon={Sparkles} extra={<span className="text-[8px] text-stone-400">选一个此刻想待的场景</span>}>场景入口</SectionTitle>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {PSYCHOLOGY_SCENES.map((scene) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => enterScene(scene)}
                className="group rounded-2xl border border-stone-100 bg-white p-2 text-left transition-all hover:-translate-y-0.5 hover:border-[#cbbfd6] hover:shadow-[0_10px_24px_-18px_rgba(91,72,104,0.55)]"
              >
                <SceneMini scene={scene} profile={getEmotionProfile("复杂")} />
                <div className="mt-2 px-1 pb-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-stone-800">{scene.name}</span>
                    <span className="truncate text-[8px] text-stone-400">{scene.companion.name} · {scene.companion.role}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[9px] leading-4 text-stone-500">{scene.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {scene.suggestions.slice(0, 2).map((item) => (
                      <span key={item} className="rounded-full bg-[#f7f2fa] px-1.5 py-0.5 text-[8px] text-[#6b5a77]">{item}</span>
                    ))}
                  </div>
                </div>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[8.5px] leading-relaxed text-stone-400">进入场景后，可以随时在【自我照见】和【倾诉与回应】之间切换。</p>
        </PanelCard>

        {legacyRecord && <LegacyRecordCard entry={legacyRecord} onClose={() => setLegacyRecord(null)} />}

        {sessions.length > 0 && (
          <PanelCard>
            <SectionTitle icon={BookOpen} extra={<span className="text-[8px] text-stone-400">{sessions.length} 次</span>}>照见记录</SectionTitle>
            <div className="mt-2 space-y-1.5">
              {sessions.map((entry) => {
                const sceneSession = isSceneSession(entry);
                const scene = getPsychologyScene(entry.sceneId);
                const entryMode = getSceneMode(entry.mode);
                const lastText = sceneSession
                  ? ([...entry.messages].reverse().find((item) => item.role === "user")?.text || "")
                  : (entry.event?.fact || entry.event?.interpretation || "");
                return (
                  <div key={entry.id} className="flex items-start gap-1 rounded-xl border border-stone-100 bg-white transition-colors hover:border-[#cbbfd6]">
                    <button
                      type="button"
                      onClick={() => (sceneSession ? openSession(entry) : setLegacyRecord(entry))}
                      className="min-w-0 flex-1 px-2.5 py-2 text-left"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="truncate text-[10px] font-medium text-stone-700">{entry.title || scene.name || "一次照见"}</span>
                        <span className="shrink-0 text-[8px] text-stone-400">{timeLabel(entry.updatedAt)}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1">
                        <Badge tone={entry.status === "completed" ? "emerald" : "amber"}>
                          {entry.status === "completed" ? "已完成" : sceneSession ? "进行中" : `第 ${Math.min(2, Number(entry.step) || 0) + 1} 步`}
                        </Badge>
                        {sceneSession && <Badge tone="indigo">{scene.companion.name} · {entryMode.label}</Badge>}
                        {(entry.lastEmotion || normalizeEmotionLabel(entry.emotion) || entry.event?.emotion) && (
                          <Badge>{entry.lastEmotion || normalizeEmotionLabel(entry.emotion) || entry.event?.emotion}</Badge>
                        )}
                        <span className="line-clamp-1 min-w-0 flex-1 text-[8px] text-stone-400">{lastText || (sceneSession ? scene.name : "尚未填写")}</span>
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
                );
              })}
            </div>
          </PanelCard>
        )}
      </div>
    );
  }

  const isReflect = modeMeta.key === "reflect";
  const statusText = sending
    ? `${activeScene.companion.name}正在认真想怎么回应你…`
    : latestCompanion?.data?.body_cue
      ? `${activeScene.companion.name}${latestCompanion.data.body_cue}`
      : activeScene.companion.style;
  const userMessageCount = session.messages.filter((message) => message.role === "user").length;
  const latestCompanionId = latestCompanion?.role === "companion" ? latestCompanion.id : "";
  const modePlaceholder = modeMeta.placeholder;

  return (
    <div className="space-y-3">
      <SceneStage
        scene={activeScene}
        profile={displayProfile}
        speaking={sending}
        statusText={statusText}
        onBack={leaveScene}
      />

      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-full bg-stone-100 p-1">
            {MODES.map((item) => (
              <button
                key={item.key}
                type="button"
                disabled={sending}
                onClick={() => switchMode(item.key)}
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-medium transition-colors disabled:opacity-60",
                  session.mode === item.key ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"
                )}
              >
                {item.key === "reflect" ? <Brain className="h-3 w-3 shrink-0" /> : <HeartHandshake className="h-3 w-3 shrink-0" />}
                【{item.label}】
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={restartScene}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-stone-200 px-2.5 py-1.5 text-[9px] text-stone-500 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3 shrink-0" /> 重新开始
          </button>
        </div>
        {isReflect && <StepTracker step={activeStep} completed={session.completed} />}
        <p className="mt-2 text-[9.5px] leading-5 text-stone-400">{modeMeta.hint}</p>
      </PanelCard>

      <PanelCard>
        <SectionTitle
          icon={MessageCircle}
          extra={<Badge tone="indigo">{activeScene.companion.name} · {modeMeta.label}</Badge>}
        >
          {activeScene.name} · 虚拟人对话
        </SectionTitle>

        <div className="mt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[9px] tracking-widest text-stone-400">此刻的情绪 · 虚拟人会据此调整回应</span>
            <div className="flex items-center gap-1 text-[9px] text-stone-400">
              <span className="mr-0.5">强度</span>
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => chooseIntensity(value)}
                  className={cn(
                    "h-5 w-5 rounded-full border text-[8.5px] transition-colors",
                    session.intensity === value ? "border-transparent bg-stone-800 text-white" : "border-stone-200 bg-white text-stone-500"
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {EMOTIONS.map((emotion) => {
              const active = session.emotion === emotion;
              return (
                <button
                  key={emotion}
                  type="button"
                  onClick={() => chooseEmotion(emotion)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[9.5px] transition-colors",
                    active ? "border-transparent text-white" : "border-stone-200 bg-white text-stone-500 hover:border-[#cbbfd6]"
                  )}
                  style={active ? { backgroundColor: getEmotionProfile(emotion).ambience.glow, color: "#2b2233" } : undefined}
                >
                  {emotion}
                </button>
              );
            })}
          </div>
        </div>

        <div ref={chatRef} className="mt-3 max-h-[460px] space-y-3 overflow-y-auto pr-1">
          {session.messages.map((message) => (
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end pl-8">
                <div
                  className="max-w-[88%] rounded-2xl rounded-tr-md px-3 py-2 text-[11.5px] leading-6 text-white shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                  style={{ backgroundColor: accent }}
                >
                  <p className="whitespace-pre-wrap">{message.text}</p>
                </div>
              </div>
            ) : (
              <CompanionMessage
                key={message.id}
                message={message}
                scene={activeScene}
                expanded={expandedGuides[message.id] ?? message.id === latestCompanionId}
                onToggle={() => setExpandedGuides((current) => ({
                  ...current,
                  [message.id]: !(current[message.id] ?? message.id === latestCompanionId),
                }))}
                fallbackProfile={displayProfile}
                tint={tint}
              />
            )
          ))}
          {sending && (
            <div className="flex items-start gap-2">
              <div className="mt-0.5 shrink-0"><Orb size={26} tint={tint} /></div>
              <div className="rounded-2xl rounded-tl-md border border-stone-100 bg-white px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[10px] text-stone-500">
                  <span className="psy-dot h-1.5 w-1.5 rounded-full bg-[#7b6488]" />
                  <span className="psy-dot h-1.5 w-1.5 rounded-full bg-[#7b6488]" style={{ animationDelay: "0.15s" }} />
                  <span className="psy-dot h-1.5 w-1.5 rounded-full bg-[#7b6488]" style={{ animationDelay: "0.3s" }} />
                  <span className="ml-1">{activeScene.companion.name}正在回应…</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}

        {userMessageCount === 0 && !sending && (
          <div className="mt-3">
            <div className="text-[8.5px] tracking-widest text-stone-400">不知道从哪开始？点一句试试</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {activeScene.suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => sendMessage(item)}
                  className="rounded-full border border-[#d9cde2] bg-white px-2.5 py-1 text-[9px] text-[#6b5a77] transition-colors hover:bg-[#f7f2fa]"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        )}

        <div
          className="mt-3"
          onKeyDown={(event) => {
            if (
              event.key === "Enter"
              && !event.shiftKey
              && !event.nativeEvent?.isComposing
              && event.keyCode !== 229
              && event.target?.tagName === "TEXTAREA"
            ) {
              event.preventDefault();
              sendMessage();
            }
          }}
        >
          <VoiceTextarea
            value={draft}
            onChange={(value) => setDraft(value.slice(0, 1000))}
            rows={2}
            maxLength={1000}
            placeholder={modePlaceholder}
            inputClassName="text-[11.5px] leading-6"
            voiceSize="xs"
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-[8.5px] text-stone-400">仅你可见 · 自动保存到照见记录</span>
          <button
            type="button"
            onClick={() => sendMessage()}
            disabled={sending || !draft.trim()}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 py-2 text-[10px] font-medium text-white transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: accent }}
          >
            {sending ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <Send className="h-3 w-3 shrink-0" />}
            {sending ? "在回应…" : `说给${activeScene.companion.name}听`}
          </button>
        </div>
      </PanelCard>

      {isReflect && (hasReflection || session.completed) && (
        <PanelCard>
          <SectionTitle
            icon={BookOpen}
            extra={<span className="text-[8px] text-stone-400">{session.completed ? "已完成" : `第 ${activeStep + 1} / 4 步`}</span>}
          >
            本次照见线索
          </SectionTitle>
          <div className="mt-2 space-y-1.5">
            {REFLECTION_ROWS.filter(([key]) => String(reflection[key] || "").trim()).map(([key, label]) => (
              <div key={key} className="rounded-xl bg-[#faf7fc] px-2.5 py-1.5">
                <div className="text-[8px] tracking-widest text-[#7b6488]">{label}</div>
                <p className="mt-0.5 text-[10px] leading-5 text-stone-600">{reflection[key]}</p>
              </div>
            ))}
          </div>
          {session.completed && session.summary && (
            <div className="mt-2 rounded-2xl border border-[#d9e7df] bg-[#f6faf8] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700">
                <Check className="h-3 w-3 shrink-0" /> 这次照见完成了
              </div>
              <p className="mt-1 whitespace-pre-wrap text-[10px] leading-5 text-emerald-900">{session.summary}</p>
            </div>
          )}
        </PanelCard>
      )}

      <p className="px-1 text-[8px] leading-relaxed text-stone-400">
        虚拟人的回应基于心理学框架，是陪伴式心理指导，不是心理诊断或治疗；若情绪持续影响睡眠、工作或人身安全，请尽快联系专业心理服务或医疗人员。危机时可拨打 12356，紧急情况拨打 120 / 110。
      </p>
    </div>
  );
}
