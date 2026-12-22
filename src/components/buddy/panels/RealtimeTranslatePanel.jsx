import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Languages,
  Lightbulb,
  Loader2,
  MessageCircle,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import { serverAsrSupports, voiceLanguageLabel } from "@/lib/voiceLanguages";
import {
  detectTheaterLanguage,
  isTheaterLevel,
  resolveTheaterLevel,
  sanitizeCustomSceneBrief,
  theaterCustomCacheKey,
  theaterLanguageMeta,
  theaterLevelMeta,
  writeTheaterCache,
} from "@/lib/languageTheater";
import {
  MAX_TRANSLATE_HISTORY,
  MAX_TRANSLATE_SESSION_TURNS,
  entriesForSession,
  inferTranslateSessionTitle,
  sanitizeTranslateEntry,
  sanitizeTranslateHistory,
} from "@/lib/languageTranslate";
import { useBuddyState } from "./shared";
import {
  MAX_PRACTICE_ENTRIES,
  capturePracticeSelection,
  practiceSelectionMatches,
  practiceContentVersion,
} from "./translationPracticeSelection";

function normalizeSessionMeta(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim().slice(0, 40);
  if (!id) return null;
  return {
    id,
    started_at: String(raw.started_at || "").slice(0, 40),
    completed_at: String(raw.completed_at || "").slice(0, 40),
    title: String(raw.title || "").slice(0, 40),
  };
}

function formatSessionTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function directionLabel(entry, languageMeta) {
  return entry?.direction === "to_native"
    ? `${languageMeta.label} → 中文`
    : `中文 → ${languageMeta.label}`;
}

function translationSpeechLang(entry, language) {
  return entry?.direction === "to_native" ? "zh-CN" : (entry.language || language);
}

function shortHistoryForRequest(entriesChronological) {
  return entriesChronological.slice(-6).map((entry) => ({
    source_text: entry.source_text,
    translation: entry.translation,
    direction: entry.direction,
    language: entry.language,
  }));
}

function NativeExpressionRow({ expression, onSpeak, language }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-stone-100 bg-white px-2.5 py-2">
      <span className="mt-0.5 shrink-0 rounded-full bg-[#eef2fb] px-1.5 py-0.5 text-[8px] font-medium text-[#4f6296]">
        {expression.style || "地道"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold leading-snug text-stone-800">{expression.text}</p>
        {expression.translation && (
          <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{expression.translation}</p>
        )}
        {expression.note && (
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">{expression.note}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onSpeak(expression.text, language)}
        aria-label="朗读这条表达"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-stone-200 text-stone-400 transition-colors hover:border-[#c9d5f2] hover:text-[#4f6296]"
      >
        <Volume2 className="h-3 w-3" />
      </button>
    </div>
  );
}

function ReplySuggestionRow({ reply, onSpeak, language }) {
  return (
    <div className="flex items-start gap-2 rounded-xl bg-[#f7f9fd] px-2.5 py-2">
      <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[#5b6c9e] shadow-sm">
        <MessageCircle className="h-2.5 w-2.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-medium leading-snug text-stone-800">{reply.text}</p>
        {reply.translation && (
          <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{reply.translation}</p>
        )}
        {reply.note && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">{reply.note}</p>}
      </div>
      <button
        type="button"
        onClick={() => onSpeak(reply.text, language)}
        aria-label="朗读可能的回应"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-400 transition-colors hover:border-[#c9d5f2] hover:text-[#4f6296]"
      >
        <Volume2 className="h-3 w-3" />
      </button>
    </div>
  );
}

function TurnCard({ entry, rich = false, languageMeta, language, onSpeak, onCopy, copiedKey }) {
  return (
    <article className={cn(
      "overflow-hidden rounded-2xl border bg-white",
      rich ? "border-[#c9d5f2]/65 shadow-[0_16px_40px_-34px_rgba(56,72,119,0.6)]" : "border-stone-200"
    )}>
      <div className={cn(
        "flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2",
        rich ? "border-stone-100 bg-[#f7f9fd]" : "border-stone-100 bg-[#FAF9F7]"
      )}>
        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[9px] font-medium text-[#384877] shadow-sm">
          <Languages className="h-2.5 w-2.5" /> {directionLabel(entry, languageMeta)}
        </span>
        {entry.created_at && (
          <span className="text-[9px] text-stone-400">{formatSessionTime(entry.created_at)}</span>
        )}
      </div>

      <div className={cn("space-y-3", rich ? "p-3.5 sm:p-4" : "p-3")}>
        <div>
          <div className="text-[9px] tracking-wider text-stone-400">原句</div>
          <p className={cn("mt-1 leading-relaxed text-stone-600", rich ? "text-[12px]" : "text-[11px]")}>
            {entry.source_text}
          </p>
        </div>

        <div className={cn(
          "rounded-2xl border px-3 py-2.5",
          rich ? "border-[#dce5f3] bg-[#f7f9fd]" : "border-stone-100 bg-[#FAF9F7]"
        )}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[9px] tracking-wider text-[#5b6c9e]">
                {entry.direction === "to_native" ? "中文翻译" : `地道 ${languageMeta.label}`}
              </div>
              <p className={cn("mt-1 font-semibold leading-relaxed text-stone-900", rich ? "text-[15px]" : "text-[12.5px]")}>
                {entry.translation}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onSpeak(entry.translation, translationSpeechLang(entry, language))}
                aria-label="朗读译文"
                title="朗读译文"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#c9d5f2] bg-white text-[#384877] transition-colors hover:bg-[#eef2fb]"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
              {rich && (
                <button
                  type="button"
                  onClick={() => onCopy(`translation-${entry.id}`, entry.translation)}
                  aria-label="复制译文"
                  title="复制译文"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
                >
                  {copiedKey === `translation-${entry.id}`
                    ? <Check className="h-3.5 w-3.5 text-emerald-600" />
                    : <Copy className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          </div>
        </div>

        {rich && entry.native_expressions.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-stone-600">
              <Sparkles className="h-3 w-3 text-[#5b6c9e]" /> 更专业、更地道的说法
            </div>
            <div className="space-y-1.5">
              {entry.native_expressions.map((expression, index) => (
                <NativeExpressionRow
                  key={`${expression.text}-${index}`}
                  expression={expression}
                  onSpeak={onSpeak}
                  language={entry.language || language}
                />
              ))}
            </div>
          </div>
        )}

        {rich && entry.tips.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-stone-600">
              <Lightbulb className="h-3 w-3 text-[#B89A6A]" /> 沟通提示
            </div>
            <ul className="space-y-1">
              {entry.tips.map((tip, index) => (
                <li key={`${tip}-${index}`} className="flex items-start gap-1.5 text-[10px] leading-relaxed text-stone-500">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#B89A6A]" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {rich && entry.reply_suggestions.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-stone-600">
              <MessageCircle className="h-3 w-3 text-[#5b6c9e]" />
              {entry.direction === "to_native" ? "你可以这样接话" : "对方可能会这样回应"}
            </div>
            <div className="space-y-1.5">
              {entry.reply_suggestions.map((reply, index) => (
                <ReplySuggestionRow
                  key={`${reply.text}-${index}`}
                  reply={reply}
                  onSpeak={onSpeak}
                  language={entry.language || language}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * 口语搭子「实时翻译 / 同声传译」：
 * 不预设场景，用户遇到任何真实沟通需要时直接输入或开口，逐句同声传译；
 * 一段沟通完成后，可以把整段真实对话转为口语剧场场景，用专业 native 表达重新演练。
 */
export default function RealtimeTranslatePanel({ buddy, profile, tint, onOpenModule = null }) {
  const accent = tint?.[2] || "#384877";
  const { state, patchAsync } = useBuddyState(buddy.id);
  const queryClient = useQueryClient();
  const translateState = state?.language_translate && typeof state.language_translate === "object"
    ? state.language_translate
    : {};
  const theaterState = state?.language_theater && typeof state.language_theater === "object"
    ? state.language_theater
    : {};

  const language = useMemo(() => detectTheaterLanguage(buddy, profile), [buddy, profile]);
  const languageMeta = useMemo(() => theaterLanguageMeta(language), [language]);
  const level = useMemo(() => (
    isTheaterLevel(theaterState.level) ? theaterState.level : resolveTheaterLevel(buddy, profile)
  ), [theaterState.level, buddy, profile]);
  const levelMeta = useMemo(() => theaterLevelMeta(level), [level]);

  const history = useMemo(
    () => sanitizeTranslateHistory(translateState.history),
    [translateState.history]
  );
  const activeSessionMeta = useMemo(
    () => normalizeSessionMeta(translateState.active_session),
    [translateState.active_session]
  );
  const completedSessionMeta = useMemo(
    () => normalizeSessionMeta(translateState.completed_session),
    [translateState.completed_session]
  );
  const activeEntries = useMemo(
    () => entriesForSession(history, activeSessionMeta?.id || ""),
    [history, activeSessionMeta?.id]
  );
  const completedEntries = useMemo(
    () => entriesForSession(history, completedSessionMeta?.id || ""),
    [history, completedSessionMeta?.id]
  );
  const effectiveActiveSession = activeSessionMeta && activeEntries.length > 0 ? activeSessionMeta : null;
  const effectiveCompletedSession = !effectiveActiveSession && completedSessionMeta && completedEntries.length > 0
    ? completedSessionMeta
    : null;
  const showCompletion = Boolean(effectiveCompletedSession);
  const activeChronological = useMemo(() => [...activeEntries].reverse(), [activeEntries]);
  const completedChronological = useMemo(() => [...completedEntries].reverse(), [completedEntries]);
  const practiceContext = effectiveCompletedSession && {
    key: JSON.stringify([buddy.id, language, effectiveCompletedSession.id, effectiveCompletedSession.completed_at]),
    sessionId: effectiveCompletedSession.id,
    entries: completedEntries,
  };
  const [practiceSelection, setPracticeSelection] = useState(null);
  const [practiceChanged, setPracticeChanged] = useState(false);
  const latestPractice = useRef(null);
  const practiceRequest = useRef(null);
  const currentSelection = practiceSelectionMatches(practiceContext, practiceSelection) ? practiceSelection : null;
  const wholeSession = currentSelection?.source.scope === "whole_session";
  const selectedIds = new Set(currentSelection?.source.entry_ids);
  const practicePreview = wholeSession
    ? completedChronological
    : completedChronological.filter(entry => selectedIds.has(entry.id));
  const practiceOverLimit = practicePreview.length > MAX_PRACTICE_ENTRIES;

  useLayoutEffect(() => {
    latestPractice.current = { context: practiceContext, theaterState, translateState };
    if (practiceSelection && !currentSelection) {
      setPracticeSelection(null);
      setPracticeChanged(true);
    }
    const request = practiceRequest.current;
    if (request && !practiceSelectionMatches(practiceContext, request.selection)) {
      request.controller.abort();
    }
  });

  useLayoutEffect(() => () => {
    latestPractice.current = null;
    practiceRequest.current?.controller.abort();
  }, []);
  const latestActiveEntry = activeEntries[0] || null;
  const activeTitle = useMemo(
    () => inferTranslateSessionTitle(activeEntries, "真实场景沟通"),
    [activeEntries]
  );
  const completedTitle = effectiveCompletedSession?.title
    || inferTranslateSessionTitle(completedEntries, "真实场景沟通");

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [autoRead, setAutoRead] = useState(true);
  const [speechSide, setSpeechSide] = useState("zh-CN");
  const [listening, setListening] = useState(false);
  const [converting, setConverting] = useState(false);

  const sendingRef = useRef(false);
  const autoReadRef = useRef(true);
  const aliveRef = useRef(true);
  const transcriptEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const historyRef = useRef(history);

  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  useEffect(() => { autoReadRef.current = autoRead; }, [autoRead]);
  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => {
  }, [showCompletion]);

  useEffect(() => {
    if (showCompletion || activeEntries.length === 0) return undefined;
    const timer = setTimeout(() => {
      transcriptEndRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    }, 80);
    return () => clearTimeout(timer);
  }, [activeEntries.length, showCompletion]);

  /* ---------- 朗读 ---------- */

  const stopSpeaking = useCallback(() => {
    try {
      if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (_error) {
      // ignore
    }
  }, []);

  const speak = useCallback((text, lang = language) => {
    const value = String(text || "").trim();
    if (!value) return;
    if (typeof window === "undefined" || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      toast.info("当前浏览器不支持朗读，可以直接看文字");
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(value.slice(0, 500));
      utterance.lang = lang || language;
      utterance.rate = 0.95;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (_error) {
      // ignore
    }
  }, [language]);

  const speakEntryTranslation = useCallback((entry) => {
    if (!entry?.translation) return;
    speak(entry.translation, translationSpeechLang(entry, language));
  }, [language, speak]);

  /* ---------- 同声传译 ---------- */

  const translateText = useCallback(async (rawText) => {
    const text = String(rawText ?? input).trim().slice(0, 800);
    if (!text) {
      setError("先输入或说一句要翻译的话。");
      return;
    }
    if (sendingRef.current) return;
    if (effectiveActiveSession && activeEntries.length >= MAX_TRANSLATE_SESSION_TURNS) {
      setError(`这段沟通已经记录了 ${MAX_TRANSLATE_SESSION_TURNS} 句，可以先点「完成本次场景」，再转为口语剧场或开始新的同声传译。`);
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setError("");
    try {
      const session = effectiveActiveSession || {
        id: `tr_session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        started_at: new Date().toISOString(),
      };
      const response = await httpRequest(`/api/buddies/${buddy.id}/translate`, {
        method: "POST",
        body: {
          text,
          language,
          level,
          history: shortHistoryForRequest([...activeEntries].reverse()),
        },
      });
      if (!aliveRef.current) return;
      const rawResult = response?.result;
      if (!rawResult?.translation) throw new Error("翻译结果不完整，请再试一次");
      const entry = sanitizeTranslateEntry({
        ...rawResult,
        id: `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        session_id: session.id,
        created_at: new Date().toISOString(),
        language,
      }, 0);
      if (!entry) throw new Error("翻译结果不完整，请再试一次");
      const nextHistory = sanitizeTranslateHistory([entry, ...historyRef.current]).slice(0, MAX_TRANSLATE_HISTORY);
      historyRef.current = nextHistory;
      // 先用乐观更新把译文展示出来，再在后台保存状态，不把保存网络的耗时挡在实时翻译前面。
      const savePromise = patchAsync({
        language_translate: {
          active_session: session,
          completed_session: null,
          history: nextHistory,
        },
      });
      savePromise.catch((saveError) => {
        console.warn("[translate] 保存同传记录失败:", saveError?.message || saveError);
      });
      if (!aliveRef.current) return;
      setInput("");
      if (autoReadRef.current) speakEntryTranslation(entry);
    } catch (translateError) {
      if (!aliveRef.current) return;
      const message = translateError?.data?.message || translateError?.message || "同声传译暂时不可用，请稍后再试";
      setError(message);
    } finally {
      sendingRef.current = false;
      if (aliveRef.current) setSending(false);
    }
  }, [
    activeEntries,
    buddy.id,
    effectiveActiveSession,
    input,
    language,
    level,
    patchAsync,
    speakEntryTranslation,
  ]);

  /* ---------- 语音输入（中文 / 目标语言） ---------- */

  const handleVoiceText = useCallback((raw) => {
    const text = String(raw || "").trim().slice(0, 800);
    if (!text) return;
    setInput(text);
    translateText(text);
  }, [translateText]);

  const voiceRecorder = useSpeechRecorder({ onText: handleVoiceText, maxSeconds: 30 });
  const voiceRecorderRef = useRef(voiceRecorder);
  voiceRecorderRef.current = voiceRecorder;
  const serverAsr = serverAsrSupports(speechSide);
  const recorderUsable = voiceRecorder.supported && serverAsr;
  const preferRecorder = recorderUsable;
  const recognitionSupported = typeof window !== "undefined"
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const voiceWorking = voiceRecorder.transcribing;
  const voiceActive = listening || voiceRecorder.recording;

  const stopVoice = useCallback(() => {
    voiceRecorderRef.current?.cancel?.();
    try { recognitionRef.current?.abort?.(); } catch (_error) { /* ignore */ }
    recognitionRef.current = null;
    setListening(false);
  }, []);

  useEffect(() => () => {
    stopVoice();
    stopSpeaking();
  }, [stopSpeaking, stopVoice]);

  const toggleListening = useCallback(() => {
    if (sending || voiceWorking) return;
    if (preferRecorder) {
      if (!voiceRecorder.supported) {
        toast.info("当前浏览器不支持录音，先用键盘输入也可以");
        return;
      }
      voiceRecorder.toggle();
      return;
    }
    const Recognition = typeof window !== "undefined"
      ? (window.SpeechRecognition || window.webkitSpeechRecognition)
      : null;
    if (!Recognition) {
      toast.info(`当前浏览器不支持${voiceLanguageLabel(speechSide)}语音识别，先用键盘输入也可以`);
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop?.(); } catch (_error) { /* ignore */ }
      setListening(false);
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.lang = speechSide;
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (event) => {
        const result = event.results?.[0]?.[0];
        const text = String(result?.transcript || "").trim();
        if (text) handleVoiceText(text);
      };
      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === "not-allowed") toast.error("需要麦克风权限才能语音输入");
        else if (event.error !== "aborted" && event.error !== "no-speech") {
          toast.info(`当前网络下${voiceLanguageLabel(speechSide)}语音识别不可用，先用键盘输入也可以`);
        }
      };
      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch (_error) {
      setListening(false);
      toast.error("语音识别启动失败，先用键盘输入也可以");
    }
  }, [handleVoiceText, listening, preferRecorder, sending, speechSide, voiceRecorder, voiceWorking]);

  const speechSideOptions = useMemo(() => {
    const options = [{ code: "zh-CN", label: "中文" }];
    if (language !== "zh-CN") options.push({ code: language, label: languageMeta.label });
    return options;
  }, [language, languageMeta.label]);

  /* ---------- 结束 / 继续 / 新的同传 ---------- */

  const finishSession = async () => {
    if (!effectiveActiveSession || activeEntries.length === 0) return;
    stopVoice();
    stopSpeaking();
    const meta = {
      id: effectiveActiveSession.id,
      started_at: effectiveActiveSession.started_at,
      completed_at: new Date().toISOString(),
      title: inferTranslateSessionTitle(activeEntries, "真实场景沟通"),
    };
    try {
      await patchAsync({
        language_translate: {
          active_session: null,
          completed_session: meta,
        },
      });
      setError("");
      toast.success("本次场景已记录完成，可以选择转为口语剧场再演练");
    } catch (finishError) {
      toast.error(finishError?.data?.message || finishError?.message || "保存本次记录失败，请再试一次");
    }
  };

  const resumeCompletedSession = async () => {
    if (!effectiveCompletedSession) return;
    try {
      await patchAsync({
        language_translate: {
          active_session: {
            id: effectiveCompletedSession.id,
            started_at: effectiveCompletedSession.started_at,
          },
          completed_session: null,
        },
      });
      setError("");
    } catch (resumeError) {
      toast.error(resumeError?.data?.message || resumeError?.message || "继续对话失败，请再试一次");
    }
  };

  const startNewSession = async () => {
    stopVoice();
    stopSpeaking();
    try {
      await patchAsync({
        language_translate: {
          active_session: null,
          completed_session: null,
        },
      });
      setInput("");
      setError("");
      return true;
    } catch (newError) {
      toast.error(newError?.data?.message || newError?.message || "开始新的对话失败，请再试一次");
      return false;
    }
  };

  // 用户明确选择不把这次真实沟通转为口语剧场演练：直接结束本次场景。
  const skipConversion = async () => {
    const saved = await startNewSession();
    if (saved && aliveRef.current) toast.success("已结束本次场景，不转为演练");
  };

  /* ---------- 转为口语剧场 ---------- */

  const choosePractice = (scope, ids) => {
    setPracticeSelection(capturePracticeSelection(latestPractice.current.context, scope, ids));
    setPracticeChanged(false);
  };

  const togglePracticeEntry = (id, checked) => {
    const ids = practicePreview.map(entry => entry.id);
    choosePractice("selection", checked ? [...ids, id] : ids.filter(entryId => entryId !== id));
  };

  const convertToTheater = async () => {
    if (practiceRequest.current || !currentSelection || practiceOverLimit) return;
    if (!practiceSelectionMatches(latestPractice.current.context, currentSelection)) {
      setPracticeSelection(null);
      setPracticeChanged(true);
      return;
    }
    if (!onOpenModule) {
      toast.info("先在页面模块里启用「口语剧场」，再把实操转为剧场场景");
      return;
    }
    const controller = new AbortController();
    practiceRequest.current = { selection: currentSelection, controller };
    const stillCurrent = () => !controller.signal.aborted
      && practiceSelectionMatches(latestPractice.current.context, currentSelection);
    setConverting(true);
    try {
      const contentVersion = await practiceContentVersion(currentSelection);
      if (!stillCurrent()) return;
      const response = await httpRequest('/api/buddies/' + buddy.id + '/theater/custom', {
        method: "POST",
        signal: controller.signal,
        body: {
          level, language,
          translation_source: { ...currentSelection.source, content_version: contentVersion },
        },
      });
      if (!stillCurrent()) return;
      const scene = response?.scene;
      if (!scene || !Array.isArray(scene.beats)) {
        throw new Error("场景没有编排成功，请再试一次");
      }
      const savedBrief = sanitizeCustomSceneBrief(response.brief);
      const currentTheaterState = latestPractice.current.theaterState;
      const latestBriefs = Array.isArray(currentTheaterState.custom_scenes)
        ? currentTheaterState.custom_scenes.filter((item) => item && typeof item === "object")
        : [];
      const theaterPatch = {
        level: savedBrief.level,
        custom_scenes: [savedBrief, ...latestBriefs.filter((item) => item.id !== savedBrief.id)].slice(0, 8),
        pending_brief_id: savedBrief.id,
      };
      // Wait for the save before publishing it to the shared cache.
      await httpRequest("/api/buddies/" + buddy.id + "/state", {
        method: "POST",
        body: { patch: { language_theater: theaterPatch } },
      });
      if (!stillCurrent()) return;
      const queryKey = ["buddies", "mine"];
      const mine = queryClient.getQueryData(queryKey);
      const cachedBuddy = mine?.buddies?.[buddy.id];
      if (cachedBuddy?.state?.language_translate !== latestPractice.current.translateState) return;
      queryClient.setQueryData(queryKey, {
        ...mine,
        buddies: {
          ...mine.buddies,
          [buddy.id]: {
            ...cachedBuddy,
            state: {
              ...cachedBuddy.state,
              language_theater: { ...cachedBuddy.state.language_theater, ...theaterPatch },
            },
          },
        },
      });
      writeTheaterCache(theaterCustomCacheKey(buddy.id, savedBrief.language, savedBrief.level, savedBrief.id), scene);
      toast.success("已转为口语剧场场景，正在进入演练");
      onOpenModule("language_theater");
    } catch (convertError) {
      if (!stillCurrent()) return;
      if (convertError?.data?.error === "TRANSLATION_SELECTION_CHANGED") {
        setPracticeSelection(null);
        setPracticeChanged(true);
      }
      toast.error(convertError?.data?.message || convertError?.message || "转为口语剧场失败，请再试一次");
    } finally {
      practiceRequest.current = null;
      if (latestPractice.current) setConverting(false);
    }
  };

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(String(text || ""));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((current) => (current === key ? "" : current)), 1600);
      toast.success("已复制");
    } catch (_error) {
      toast.info("浏览器不允许复制，可以手动选中复制");
    }
  };

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[24px] border border-[#c9d5f2]/30 bg-[linear-gradient(145deg,#222d49_0%,#384877_48%,#56689a_100%)] p-3.5 text-white shadow-[0_26px_64px_-38px_rgba(30,45,78,0.55)] sm:rounded-[28px] sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#dbe5fb]/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-52 w-52 rounded-full bg-[#5b6c9e]/30 blur-3xl" />
        <div className="relative">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dbe5fb]/30 bg-white/10 px-2.5 py-1 text-[9.5px] tracking-[0.1em] text-[#dbe5fb] sm:text-[10px] sm:tracking-[0.14em]">
                <Languages className="h-3 w-3" /> 同声传译
              </span>
              <h2 className="mt-2 text-[19px] font-semibold leading-snug sm:mt-2.5 sm:text-[22px]">
                实时翻译
              </h2>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 md:justify-end">
              <span className="whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] text-white/80">
                中文 ⇄ {languageMeta.native}
              </span>
              <span className="whitespace-nowrap rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] text-white/80">
                {levelMeta.label} · {levelMeta.cefr}
              </span>
            </div>
          </div>
        </div>
      </section>

      {showCompletion ? (
        <section className="overflow-hidden rounded-2xl border border-[#c9d5f2]/55 bg-white shadow-[0_16px_40px_-32px_rgba(56,72,119,0.6)]">
          <div className="border-b border-stone-100 bg-[#f7f9fd] px-3.5 py-3.5 sm:px-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[9px] font-medium text-[#384877] shadow-sm">
                  <CheckCircle2 className="h-3 w-3" /> 本次场景已完成
                </div>
                <h3 className="mt-1.5 text-[16px] font-semibold text-stone-900">{completedTitle}</h3>
                <p className="mt-0.5 text-[10px] text-stone-500">
                  共完成 {completedEntries.length} 句同声传译
                  {effectiveCompletedSession.completed_at ? ` · ${formatSessionTime(effectiveCompletedSession.completed_at)}` : ""}
                </p>
              </div>
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#384877] shadow-sm">
                <Clapperboard className="h-4 w-4" />
              </span>
            </div>
          </div>

          <div className="space-y-3.5 p-3.5 sm:p-4">
            <div>
              <div className="mb-1.5 text-[10px] font-semibold text-stone-600">这段真实沟通</div>
              <div className="max-h-[min(280px,34dvh)] space-y-1.5 overflow-y-auto pr-0.5">
                {completedChronological.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                    <input
                      type="checkbox"
                      aria-label={"选择译文 " + entry.translation}
                      checked={wholeSession || selectedIds.has(entry.id)}
                      disabled={converting}
                      onChange={event => togglePracticeEntry(entry.id, event.target.checked)}
                    />
                    <span className="mt-0.5 shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-400">
                      {entry.direction === "to_native" ? `${languageMeta.label} → 中` : `中 → ${languageMeta.label}`}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10.5px] leading-relaxed text-stone-500">{entry.source_text}</p>
                      <p className="mt-0.5 text-[11px] font-medium leading-relaxed text-stone-800">{entry.translation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakEntryTranslation(entry)}
                      aria-label="朗读这条译文"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-stone-400 hover:text-[#384877]"
                    >
                      <Volume2 className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
              <label className="flex min-h-8 items-center gap-2">
                <input type="checkbox" checked={wholeSession} disabled={converting}
                  onChange={event => choosePractice(event.target.checked ? "whole_session" : "selection", [])} />
                使用整段沟通
              </label>
              <button type="button" disabled={converting || !currentSelection}
                onClick={() => choosePractice("selection", [])}
                className="min-h-8 rounded-lg px-2 text-[#384877] enabled:hover:bg-[#eef2fb] disabled:text-stone-400">
                清空选段
              </button>
            </div>

            <div className="rounded-2xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-3">
              <div className="text-[10px] font-semibold text-[#38457a]">把这段真实沟通变成一次演练</div>
              <div className="text-[12px] font-semibold text-[#38457a]" aria-live="polite">
                演练预览 · {wholeSession ? "整段沟通" : "所选译文"} · {practicePreview.length} 句
              </div>
              {practiceChanged && <p role="status" className="mt-1 text-[11px] text-amber-900">
                翻译记录已变化，请重新选择要演练的译文。
              </p>}
              {practiceOverLimit && <p role="status" className="mt-1 text-[11px] text-amber-900">
                每次最多演练 {MAX_PRACTICE_ENTRIES} 句，请缩小范围。
              </p>}
              {practicePreview.length > 0 && (
                <ol aria-label="演练预览" className="mt-2 max-h-[min(180px,30dvh)] list-decimal space-y-1 overflow-y-auto pl-5 pr-1 text-[12px] leading-relaxed text-stone-800">
                  {practicePreview.map(entry => <li key={entry.id} className="break-words">{entry.translation}</li>)}
                </ol>
              )}
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={convertToTheater}
                  disabled={converting || !currentSelection || practiceOverLimit}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#384877] px-4 text-[12px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
                >
                  {converting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Clapperboard className="h-3.5 w-3.5" />}
                  {converting ? "正在编排口语剧场场景…" : "转化为口语剧场 · 专业表达重新演练"}
                  {!converting && <ArrowRight className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={skipConversion}
                  disabled={converting}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 text-[11px] font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-[#FAF9F7] disabled:opacity-50"
                >
                  不转为演练
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <button
                type="button"
                onClick={resumeCompletedSession}
                disabled={converting}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" /> 继续这段对话
              </button>
              <button
                type="button"
                onClick={startNewSession}
                disabled={converting}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[#384877] transition-colors hover:bg-[#eef2fb] disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" /> 开始新的同声传译
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="flex flex-col gap-4">
          <section className={cn(
            "overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_10px_30px_-28px_rgba(28,25,23,0.55)]",
            effectiveActiveSession ? "order-2" : "order-1"
          )}>
            <div className="border-b border-stone-100 px-3.5 py-3 sm:px-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: `${accent}12`, color: accent }}>
                      <Languages className="h-3.5 w-3.5" />
                    </span>
                    <h3 className="text-[14px] font-semibold text-stone-900">
                      {effectiveActiveSession ? activeTitle : "实时同声传译"}
                    </h3>
                    {effectiveActiveSession && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-medium text-emerald-700">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> 同传中 · {activeEntries.length} 句
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {speechSideOptions.length > 1 && (
                    <div className="flex rounded-full bg-stone-100 p-0.5">
                      {speechSideOptions.map((option) => (
                        <button
                          key={option.code}
                          type="button"
                          onClick={() => {
                            if (option.code === speechSide) return;
                            stopVoice();
                            setSpeechSide(option.code);
                          }}
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[9px] transition-colors",
                            option.code === speechSide
                              ? "bg-white font-medium text-[#384877] shadow-sm"
                              : "text-stone-500"
                          )}
                        >
                          说{option.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoRead;
                      setAutoRead(next);
                      if (!next) stopSpeaking();
                    }}
                    title={autoRead ? "自动朗读已开启" : "自动朗读已关闭"}
                    aria-label={autoRead ? "关闭自动朗读" : "开启自动朗读"}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full border transition-colors",
                      autoRead
                        ? "border-[#c9d5f2] bg-[#f4f7fd] text-[#384877]"
                        : "border-stone-200 text-stone-400 hover:border-stone-300"
                    )}
                  >
                    {autoRead ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="p-3.5 sm:p-4">
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(event) => {
                    setInput(event.target.value.slice(0, 800));
                    if (error) setError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      translateText(input);
                    }
                  }}
                  rows={2}
                  maxLength={800}
                  disabled={sending}
                  placeholder={`输入中文或${languageMeta.label}，按回车翻译…`}
                  className="min-h-[64px] flex-1 resize-none rounded-xl border border-stone-200 bg-[#FAF9F7] px-3 py-2 text-[12px] leading-relaxed text-stone-800 placeholder:text-stone-400 focus:border-[#7f96c9] focus:bg-white focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={sending || voiceWorking}
                  title={voiceActive ? "停止语音输入" : `说${voiceLanguageLabel(speechSide)}`}
                  aria-label={voiceActive ? "停止语音输入" : "语音输入"}
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50",
                    voiceActive
                      ? "border-rose-300 bg-rose-50 text-rose-600"
                      : "border-stone-200 bg-white text-[#384877] hover:border-[#c9d5f2] hover:bg-[#f4f7fd]"
                  )}
                >
                  {voiceWorking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mic className="h-4 w-4" />}
                </button>
              </div>
              {voiceActive && (
                <p className="mt-1 text-[9px] text-rose-500">
                  {voiceRecorder.recording ? "正在听，说完会自动停止并翻译…" : "正在识别，请稍等…"}
                </p>
              )}
              {!recognitionSupported && !recorderUsable && (
                <p className="mt-1 text-[9px] text-stone-400">当前浏览器暂不支持语音识别，直接用键盘输入也可以。</p>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="min-h-[16px] text-[10px] text-stone-400">
                  {error ? <span className="text-rose-600">{error}</span> : ""}
                </div>
                <button
                  type="button"
                  onClick={() => translateText(input)}
                  disabled={sending || !input.trim()}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-[#384877] px-4 text-[11px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-45"
                >
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {sending ? "同传中…" : "立即翻译"}
                </button>
              </div>
            </div>
          </section>

          {effectiveActiveSession && activeEntries.length > 0 ? (
            <section className="order-1 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#c9d5f2]/55 bg-[#f7f9fd] px-3.5 py-2.5">
                <div className="min-w-0 text-[10px] text-stone-500">
                  已同传 <span className="font-semibold text-[#384877]">{activeEntries.length}</span> 句
                </div>
                <button
                  type="button"
                  onClick={finishSession}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[#384877] px-3.5 text-[10.5px] font-semibold text-white transition-transform active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> 完成本次场景
                </button>
              </div>

              {activeChronological.map((entry) => (
                <TurnCard
                  key={entry.id}
                  entry={entry}
                  rich={entry.id === latestActiveEntry?.id}
                  languageMeta={languageMeta}
                  language={language}
                  onSpeak={speak}
                  onCopy={copyText}
                  copiedKey={copiedKey}
                />
              ))}

              {sending && (
                <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white px-3.5 py-3 text-[11px] text-stone-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#384877]" />
                  正在同声传译下一句并整理地道表达…
                </div>
              )}
              <div ref={transcriptEndRef} />
            </section>
          ) : (
            <section className="order-2 rounded-2xl border border-dashed border-stone-200 bg-white px-4 py-6 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef2fb] text-[#4f6296]">
                <Sparkles className="h-4 w-4" />
              </span>
              <p className="mt-2 text-[11px] text-stone-400">暂无同传记录</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
