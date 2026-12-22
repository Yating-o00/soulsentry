import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowRightLeft, CalendarClock, CheckCircle2, ChevronDown, FileText, Loader2, Mic, MicOff, Paperclip, Sparkles, Users2, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { createPageUrl } from "@/utils";
import { getAccessToken, httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { isFamilyDoctorHealthBuddy } from "@/lib/buddyModules";
import { applyBuddyCapture } from "@/lib/buddyCapture";
import { readingInProgressBooks } from "@/lib/buddyCapturePatch";
import { studyPlanContextSummary } from "@/lib/studyPlan";
import { listHandoffTargets } from "@/lib/buddyHandoff";
import BuddyHandoffDialog from "@/components/buddy/BuddyHandoffDialog";
import LedgerPreviewCard from "@/components/buddy/LedgerPreviewCard";
import PianoPerformance from "./PianoPerformance";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import {
  VOICE_LANGUAGES,
  cleanSpeechText,
  detectVoiceLanguage,
  isLanguagePracticeBuddy,
  serverAsrSupports,
  voiceLanguageLabel,
} from "@/lib/voiceLanguages";
import { calibrateVoiceTranscript } from "@/lib/voiceCalibration";
import { BuddyMsg, useBuddyAgent, useBuddyState, todayKey } from "./shared";
import FullTextBlock from "./FullTextBlock";
import { PERSONAS, DEFAULT_PERSONA } from "@/lib/buddies";
import {
  activeInjuries,
  computeRunningStats,
  getRunningStatus,
  latestBody,
} from "@/lib/running";

function formatTaskDue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function voiceLanguageForBuddy(buddy) {
  try {
    const stored = localStorage.getItem(`soulsentry_voice_language_${buddy?.id || "unknown"}`);
    if (VOICE_LANGUAGES.some((item) => item.code === stored)) return stored;
  } catch {
    // localStorage 不可用时按默认语言处理
  }
  if (buddy?.custom) {
    const home = buddy.home && typeof buddy.home === "object" ? buddy.home : {};
    const corpus = [
      buddy.name, buddy.slogan, buddy.forWhom, buddy.memory, buddy.expertise,
      ...(buddy.abilities || []), ...(buddy.actions || []), ...(buddy.quickAsks || []),
      home.title, home.subtitle, home.level, home.focus,
      ...(home.quick_actions || []).flatMap((item) => [item?.label, item?.prompt]),
      ...(home.scenarios || []).flatMap((item) => [item?.title, item?.goal, item?.prompt]),
    ].filter(Boolean).join(" ");
    return detectVoiceLanguage(corpus, "zh-CN");
  }
  return "zh-CN";
}

/**
 * 问搭子（每颗搭子空间的专业对话）：不是模板——
 * 每日开场白由 AI 按用户当下真实状态生成（每天一条，不重样）；
 * 自由提问由搭子的人格 + 领域专业知识 + 领域档案 + 实时上下文回答。
 * 对话历史持久化在搭子板块状态里（本搭子可见，跨搭子隔离）。
 */
export default function BuddyChatPanel({ buddy, profile, tint, projectTask, artifacts = null, onAfterSend = null, onBeforeSend = null, onChatStored = null, ephemeral = false, ephemeralSession = null }) {
  const { call } = useBuddyAgent(buddy.id);
  const { state, patch, patchAsync } = useBuddyState(buddy.id);
  const queryClient = useQueryClient();
  const healthChat = isFamilyDoctorHealthBuddy(buddy, profile) || Boolean(state?.family_doctor);
  const [healthSessionEnded, setHealthSessionEnded] = useState(false);
  const healthSession = useMemo(() => {
    if (!healthChat) return null;
    const openingToken = getAccessToken();
    let ended = false;
    function end() {
      ended = true;
      setHealthSessionEnded(true);
    }
    function check(token = getAccessToken()) {
      if (token !== openingToken) end();
      return !ended;
    }
    return {
      end, check,
      assert(token) {
        if (!check(token)) throw new DOMException("Session changed", "AbortError");
      },
    };
  }, [buddy.id, healthChat]);
  useEffect(() => {
    if (!healthSession) return;
    const onStorage = event => {
      if (event.key === "soulsentry_access_token" && event.oldValue !== event.newValue) healthSession.end();
      else healthSession.check();
    };
    const check = () => healthSession.check();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    check();
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [healthSession]);
  // 接力目标：其他已经认领的搭子。缓存与 useBuddyState 共用，不会额外请求。
  const { data: mine } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine"),
    staleTime: 30 * 1000,
  });
  const handoffTargets = useMemo(() => listHandoffTargets(mine, buddy.id), [mine, buddy.id]);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffSource, setHandoffSource] = useState("");
  const [sendingHandoff, setSendingHandoff] = useState(false);
  const [processingInbox, setProcessingInbox] = useState("");
  const [expandedInbox, setExpandedInbox] = useState({});
  const [savingLedgerIndex, setSavingLedgerIndex] = useState(null);
  const [input, setInput] = useState(() => (ephemeral && ephemeralSession?.current ? String(ephemeralSession.current.input || "") : ""));
  const [sending, setSending] = useState(false);
  const [creatingProposal, setCreatingProposal] = useState(false);
  const [creatingTaskIndex, setCreatingTaskIndex] = useState(null);
  const [attachments, setAttachments] = useState(() => (ephemeral && Array.isArray(ephemeralSession?.current?.attachments) ? ephemeralSession.current.attachments : []));
  const [uploading, setUploading] = useState(false);
  const [switchingPersona, setSwitchingPersona] = useState(null);
  const [voiceLanguage, setVoiceLanguage] = useState(() => voiceLanguageForBuddy(buddy));
  const [voicePreview, setVoicePreview] = useState("");
  const [voiceCalibrating, setVoiceCalibrating] = useState(false);
  const [voiceNote, setVoiceNote] = useState(null);
  const [voiceFallback, setVoiceFallback] = useState(false);
  const voiceQueueRef = useRef(Promise.resolve());
  const voiceFallbackStartedRef = useRef(false);
  const isMobile = useIsMobile();
  const longPressTimerRef = useRef(null);
  const longPressStartedRef = useRef(false);
  const [composerRecording, setComposerRecording] = useState(false);
  const scrollRef = useRef(null);
  const fileRef = useRef(null);
  const composerRef = useRef(null);
  const greetedRef = useRef(false);
  const voiceUsedRef = useRef(false);
  const appendVoiceText = (text) => {
    const value = String(text || "").trim();
    if (!value) return;
    setInput((prev) => `${prev}${prev && !/\s$/.test(prev) ? " " : ""}${value}`);
    setVoicePreview("");
  };

  const handleVoiceTranscript = (transcript) => {
    voiceUsedRef.current = true;
    const raw = String(transcript || "").trim();
    if (!raw) return;
    // 先把原始转写填进输入框，用户不用等校准就能发送；
    // 校准完成后只在输入框仍是这句原文时替换，避免覆盖用户已发送/已修改的内容。
    appendVoiceText(raw);
    // 中文聊天不做额外校准；外语口语练习才把转写交给 AI 修同音字和断句。
    if (String(voiceLanguage).startsWith("zh")) return;
    voiceQueueRef.current = voiceQueueRef.current.then(async () => {
      setVoiceCalibrating(true);
      try {
        const calibration = await calibrateVoiceTranscript({
          buddyId: buddy.id,
          transcript: raw,
          language: voiceLanguage,
          context: `${buddy.name || "搭子"} 语音对话`,
        });
        if (calibration?.text) {
          setInput((prev) => {
            if (prev.trim() === raw) return calibration.text;
            if (prev.endsWith(raw)) return `${prev.slice(0, -raw.length)}${calibration.text}`;
            return prev;
          });
        }
        if (calibration?.changed) setVoiceNote(calibration);
      } catch (_error) {
        // 校准失败保留原始转写，不影响继续发送
      } finally {
        setVoiceCalibrating(false);
      }
    });
  };

  const voiceRecorder = useSpeechRecorder({ onText: handleVoiceTranscript });
  // 口语搭子的中/英文识别走已验证可用的录音转写；其他语种仍依赖浏览器语音服务。
  const languagePractice = useMemo(() => isLanguagePracticeBuddy(buddy), [buddy]);
  const serverAsr = serverAsrSupports(voiceLanguage);
  const recorderUsable = voiceRecorder.supported && (!languagePractice || serverAsr);
  const {
    isListening,
    toggle: toggleVoice,
    stop: stopVoice,
    supported: speechSupported,
  } = useVoiceInput(handleVoiceTranscript, {
    lang: voiceLanguage,
    onInterim: setVoicePreview,
    onError: (error) => {
      if (error === "network" || error === "service-not-allowed") {
        if (recorderUsable && !voiceFallbackStartedRef.current) {
          voiceFallbackStartedRef.current = true;
          setVoiceFallback(true);
          toast.info("浏览器语音服务不可用，已切换为录音识别；请直接说话，停顿一下会自动识别");
          // 不再要求用户再点一次：同一次操作里直接开始录音。
          voiceRecorder.toggle();
        } else if (!recorderUsable) {
          toast.info(`当前网络下${voiceLanguageLabel(voiceLanguage)}语音识别不可用，先用键盘输入也可以`);
        }
        return;
      }
      if (error === "not-allowed") {
        toast.error("需要麦克风权限才能语音输入");
      } else if (error !== "aborted" && error !== "no-speech") {
        toast.error("没有听清，再说一次试试");
      }
    },
  });
  const voiceWorking = voiceCalibrating || voiceRecorder.transcribing;
  const voiceActive = isListening || voiceRecorder.recording;
  const preferRecorder = recorderUsable && (voiceFallback || !speechSupported || (languagePractice && serverAsr));

  const toggleVoiceAll = () => {
    if (voiceWorking) return;
    if (preferRecorder) {
      if (!voiceRecorder.supported) {
        toast.info("当前浏览器不支持录音，先用键盘输入也可以");
        return;
      }
      voiceRecorder.toggle();
      return;
    }
    if (!speechSupported) {
      toast.info(
        languagePractice && !serverAsr
          ? `当前浏览器暂不支持${voiceLanguageLabel(voiceLanguage)}语音识别，先用键盘输入也可以`
          : "当前浏览器不支持语音输入，先用键盘输入也可以"
      );
      return;
    }
    voiceFallbackStartedRef.current = false;
    toggleVoice();
  };

  const startComposerVoice = useCallback(() => {
    setComposerRecording(true);
    toggleVoiceAll();
  }, []);

  const stopComposerVoice = useCallback(() => {
    setComposerRecording(false);
    if (voiceActive) toggleVoiceAll();
  }, [voiceActive]);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const onComposerTouchStart = useCallback(() => {
    if (!isMobile || voiceWorking) return;
    longPressStartedRef.current = true;
    longPressTimerRef.current = setTimeout(() => {
      if (longPressStartedRef.current) startComposerVoice();
    }, 500);
  }, [isMobile, voiceWorking, startComposerVoice]);

  const onComposerTouchEnd = useCallback(() => {
    longPressStartedRef.current = false;
    clearLongPress();
    if (composerRecording) stopComposerVoice();
  }, [clearLongPress, composerRecording, stopComposerVoice]);

  const onComposerTouchMove = useCallback(() => {
    longPressStartedRef.current = false;
    clearLongPress();
    if (composerRecording) stopComposerVoice();
  }, [clearLongPress, composerRecording, stopComposerVoice]);

  useEffect(() => () => {
    clearLongPress();
  }, [clearLongPress]);

  // 换搭子时恢复该搭子上次选择的语音语言。
  useEffect(() => {
    voiceRecorder.cancel();
    stopVoice();
    setVoiceLanguage(voiceLanguageForBuddy(buddy));
    setVoicePreview("");
    setVoiceCalibrating(false);
    setVoiceNote(null);
    setVoiceFallback(false);
    voiceFallbackStartedRef.current = false;
    voiceQueueRef.current = Promise.resolve();
    voiceUsedRef.current = false;
  }, [buddy.id]);

  const changeVoiceLanguage = (code) => {
    if (isListening) stopVoice();
    if (voiceRecorder.recording) voiceRecorder.stop();
    setVoiceFallback(false);
    setVoiceNote(null);
    setVoiceLanguage(code);
    try {
      localStorage.setItem(`soulsentry_voice_language_${buddy.id}`, code);
    } catch {
      // 浏览器禁用存储时只保留当前会话
    }
  };

  const speak = (text, lang = voiceLanguage, { silent = false } = {}) => {
    const clean = cleanSpeechText(text);
    if (!clean) return;
    if (typeof window === "undefined" || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      if (!silent) toast.info("当前浏览器不支持语音朗读");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = lang;
    utterance.rate = 0.94;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  // 每颗搭子独立人格：未单独设置时用搭子类型的默认人格
  const activePersonaKey = profile?.persona || buddy.defaultPersona || DEFAULT_PERSONA;

  const persistedChat = useMemo(() => (Array.isArray(state.chat) ? state.chat : []), [state.chat]);
  // 心理搭子等隐私对话：消息只留在当前页面内存，用户点「保存这次对话」才写入档案。
  const privateChat = Boolean(ephemeral);
  const [localChat, setLocalChat] = useState(() => (privateChat && Array.isArray(ephemeralSession?.current?.chat) ? ephemeralSession.current.chat : []));
  const [savingChat, setSavingChat] = useState(false);
  const [chatSaved, setChatSaved] = useState(() => Boolean(privateChat && ephemeralSession?.current?.chatSaved));
  const chat = privateChat ? (localChat.length > 0 ? localChat : persistedChat) : persistedChat;
  useEffect(() => {
    if (!privateChat) return;
    setLocalChat((current) => (current.length > 0 ? current : persistedChat));
  }, [privateChat, persistedChat]);
  // 同一颗搭子空间内切换栏目时保留对话、草稿和附件；离开搭子空间后由父组件卸载清空。
  useEffect(() => {
    if (!privateChat || !ephemeralSession?.current) return;
    ephemeralSession.current.chat = localChat;
  }, [privateChat, ephemeralSession, localChat]);
  useEffect(() => {
    if (!privateChat || !ephemeralSession?.current) return;
    ephemeralSession.current.input = input;
  }, [privateChat, ephemeralSession, input]);
  useEffect(() => {
    if (!privateChat || !ephemeralSession?.current) return;
    ephemeralSession.current.attachments = attachments;
  }, [privateChat, ephemeralSession, attachments]);
  useEffect(() => {
    if (!privateChat || !ephemeralSession?.current) return;
    ephemeralSession.current.chatSaved = chatSaved;
  }, [privateChat, ephemeralSession, chatSaved]);
  const persistChat = useCallback(async (payload) => {
    if (!privateChat) return patchAsync(payload);
    if (!Array.isArray(payload?.chat)) return undefined;
    setLocalChat(payload.chat);
    setChatSaved(false);
    // 隐私模式下，聊天里自动识别出的记录也不落库；只允许保留搭子的问候状态。
    if (payload.greeting) return patchAsync({ greeting: payload.greeting });
    return undefined;
  }, [privateChat, patchAsync]);
  const saveChat = useCallback(async () => {
    if (!privateChat || savingChat || chat.length === 0) return;
    setSavingChat(true);
    try {
      await patchAsync({ chat: chat.slice(-40) });
      setChatSaved(true);
      toast.success("这次对话已保存");
    } catch (error) {
      toast.error(error?.message || "对话保存失败，再试一次");
    } finally {
      setSavingChat(false);
    }
  }, [privateChat, savingChat, chat, patchAsync]);
  // 钢琴弹奏动画较高：出现时给对话区更多高度，保证琴键和动画能完整看到。
  const hasPianoMedia = useMemo(() => chat.some((message) => message?.media?.type === "piano"), [chat]);
  // 别的搭子交来、还没点「知道了」的接力卡
  const inboxItems = useMemo(
    () =>
      (Array.isArray(state.inbox) ? state.inbox : [])
        .filter((item) => item && item.status !== "dismissed" && Array.isArray(item.items) && item.items.length > 0)
        .slice(0, 2),
    [state.inbox]
  );
  const quickAsks = QUICK_ASKS[buddy.id] || (Array.isArray(buddy.quickAsks) ? buddy.quickAsks : []);
  const today = todayKey();

  // 搭子此刻掌握的真实上下文（每日问候与回答都基于它，而不是套话）
  const context = useMemo(() => {
    const a = profile?.answers || {};
    const bits = [
      `今天是 ${today}`,
      profile?.plan_title ? `正在推进的项目：${profile.plan_title}` : null,
      Object.keys(a).length > 0 ? `认领时说的：${Object.values(a).join("；")}` : null,
      projectTask ? `项目约定「${projectTask.title}」今日状态：${projectTask.done_today || projectTask.status === "completed" ? "已完成" : "待赴约"}` : null,
    ];
    // 领域特有上下文
    if (buddy.id === "reading") {
      const readingBooks = readingInProgressBooks({
        ...state,
        ...(state.current_book || !profile?.answers?.book ? {} : { current_book: profile.answers.book }),
      });
      if (readingBooks.length > 0) {
        bits.push(`正在读：${readingBooks.map((title) => `《${title}》`).join("")}`);
      } else {
        bits.push(`正在读《${state.current_book || profile?.answers?.book || "人类简史"}》`);
      }
      if (state.daily_question) bits.push(`当前共读问题：${String(state.daily_question).slice(0, 80)}`);
      if (state.mins?.[today]) bits.push(`今日已读 ${state.mins[today]} 分钟`);
      const readingNotes = Array.isArray(state.notes) ? state.notes : [];
      const lastTalk = [...readingNotes].reverse().find((note) => note?.reply);
      if (lastTalk) {
        bits.push(`最近一次讲书：${String(lastTalk.text || "").slice(0, 60)}；搭子问：${String(lastTalk.question || "").slice(0, 60)}`);
      }
      const recentReadingNotes = readingNotes
        .filter((note) => note && (note.text || note.quote))
        .slice(-4)
        .reverse()
        .map((note) => {
          const excerpt = note.kind === "excerpt" || note.source === "page_image" || note.image_url;
          const body = String(excerpt ? (note.quote || note.text || "") : (note.text || note.quote || "")).replace(/\s+/g, " ").slice(0, 46);
          const latestComment = Array.isArray(note.comments) ? note.comments.filter((item) => item?.text).slice(-1)[0] : null;
          return `《${String(note.book || "在读的书").slice(0, 18)}》${excerpt ? "摘抄" : "想法"}「${body}」${latestComment ? `（最新评论：${String(latestComment.text).slice(0, 28)}）` : ""}`;
        });
      if (recentReadingNotes.length > 0) {
        bits.push(`最近的想法、摘抄与评论：${recentReadingNotes.join("；")}`);
      }
      const currentBookTitle = String(state.current_book || "").replace(/[《》]/g, "").trim();
      const currentProfile = currentBookTitle && state.book_profiles && typeof state.book_profiles === "object"
        ? state.book_profiles[currentBookTitle]
        : null;
      if (currentProfile?.summary) bits.push(`当前这本书的简介：${String(currentProfile.summary).slice(0, 160)}`);
    }
    if (buddy.id === "study") {
      const goal = state.study_goal && typeof state.study_goal === "object" ? state.study_goal : null;
      if (goal) {
        bits.push(`共同学习目标：${goal.title || ""}（${goal.category || "学习"}）；为什么：${goal.why || ""}；今天的小事：${goal.task || ""}；每天约定：${goal.target || 1}${goal.unit || "次"}`);
      }
      const todayJournal = (Array.isArray(state.study_journal) ? state.study_journal : [])
        .filter((entry) => entry?.date === today)
        .slice(0, 3);
      if (todayJournal.length > 0) {
        bits.push(`今天用户留下的学习记录：${todayJournal.map((entry) => entry.text).filter(Boolean).join("；").slice(0, 300)}`);
      }
      const feedback = (Array.isArray(state.study_feedback) ? state.study_feedback : [])
        .find((item) => item?.date === today && (!item.goal || item.goal === (goal?.title || "")));
      if (feedback) {
        bits.push(`今日复盘：${feedback.review || ""}；明日计划：${feedback.tomorrow || ""}${feedback.helpBuddy ? `；给搭子的建议：${feedback.helpBuddy}` : ""}`);
      }
      const studyPlanSummary = studyPlanContextSummary(state, today, Date.now());
      if (studyPlanSummary) bits.push(studyPlanSummary);
    }
    if (buddy.id === "travel" && state.itinerary?.days) {
      // 让聊天本身也知道当前完整行程，用户问「第三天是什么/交通是什么」时不会答不上来
      const itinerary = state.itinerary;
      const topBits = [
        itinerary.summary,
        itinerary.transport ? `交通：${itinerary.transport}` : "",
        itinerary.stay ? `住宿：${itinerary.stay}` : "",
        itinerary.budget ? `预算：${itinerary.budget}` : "",
      ]
        .filter(Boolean)
        .join("；");
      const planBrief = itinerary.days
        .map((day, i) => {
          const activities = Array.isArray(day.activities) && day.activities.length > 0
            ? day.activities
                .map((activity) => `${activity.time ? `${activity.time} ` : ""}${activity.name || ""}${activity.detail ? `（${activity.detail}）` : ""}`)
                .join("；")
            : day.note || "";
          const extras = [
            day.transport ? `交通：${day.transport}` : "",
            day.stay ? `住宿：${day.stay}` : "",
            day.food ? `餐饮：${day.food}` : "",
            day.tip ? `提示：${day.tip}` : "",
          ]
            .filter(Boolean)
            .join("｜");
          return `${day.day || `D${i + 1}`} ${day.title || ""}${activities ? `：${activities}` : ""}${extras ? `｜${extras}` : ""}`;
        })
        .join("；")
        .slice(0, 900);
      bits.push(`当前行程：${[topBits, planBrief].filter(Boolean).join("；").slice(0, 1300)}`);
    }
    if (buddy.id === "study" && state.weekly?.done_count != null) bits.push(`本周已打卡 ${state.weekly.done_count}/7 天`);
    if (buddy.id === "running") {
      const rs = getRunningStatus(profile?.answers || {}, profile, state);
      const stats = computeRunningStats(state);
      const injuries = activeInjuries(state);
      const body = latestBody(state);
      bits.push(
        `今天课表：${rs.todaySession.title}${rs.todaySession.km ? ` ${rs.todaySession.km} km` : ""}；本周完成 ${rs.doneDays.length}/${rs.runDays.length} 次，累计 ${Math.round(stats.totalKm)} km`
      );
      if (injuries.length > 0) bits.push(`在跟踪伤病：${injuries.map((i) => i.area).join("、")}`);
      if (body?.fatigue) bits.push(`最近疲劳 ${body.fatigue}/5，睡眠 ${body.sleep_h || "未记录"} 小时`);
    }
    return bits.filter(Boolean).join("；");
  }, [buddy.id, profile, projectTask, state, today]);

  // 每日开场白：AI 按上下文生成，每天一条
  useEffect(() => {
    if (greetedRef.current || !profile) return;
    greetedRef.current = true;
    if (state.greeting?.date === today && chat.length > 0) return; // 今天已问候过
    (async () => {
      try {
        const data = await call({ mode: "greeting", payload: { context } });
        const text = String(data?.text || "").trim();
        if (!text) return;
        const msg = { role: "buddy", content: text, at: new Date().toISOString() };
        persistChat({ greeting: { date: today, text }, chat: [...chat.slice(-39), msg] });
      } catch (_e) {
        // 问候失败不打扰，静态问候仍在页头
      }
    })();
  }, [profile]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 99999, behavior: "smooth" });
  }, [chat.length, sending]);

  const handleFiles = async (fileList) => {
    const room = 3 - attachments.length;
    if (room <= 0) {
      toast.info("最多随一条消息发送 3 个附件");
      return;
    }
    const files = Array.from(fileList || []).slice(0, room);
    if (files.length === 0) return;
    setUploading(true);
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) {
        toast.error(`「${file.name}」超过 20MB，暂时不能上传`);
        continue;
      }
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await httpRequest("/api/uploads", { method: "POST", body: formData });
        setAttachments((cur) => [...cur, {
          url: res.file_url,
          name: res.file_name,
          type: res.file_type,
          size: res.file_size,
        }].slice(0, 3));
      } catch (error) {
        toast.error(error?.message || `「${file.name}」上传失败`);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const prefillInput = (text) => {
    setInput(String(text || ""));
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const send = async (override) => {
    const text = String(typeof override === "string" ? override : input).trim();
    if ((!text && attachments.length === 0) || sending || uploading) return;
    if (voiceRecorder.recording) {
      voiceRecorder.stop();
      return;
    }
    if (voiceWorking || (healthSession && !healthSession.check())) return;
    const assertSession = healthSession?.assert;
    const ownSession = () => !healthSession || healthSession.check();
    const persistForSend = async payload => {
      if (!assertSession || privateChat) return persistChat(payload);
      const saved = await httpRequest(`/api/buddies/${buddy.id}/state`, {
        method: "POST", body: { patch: payload }, assertSession,
      });
      assertSession();
      queryClient.setQueryData(["buddies", "mine"], old => {
        if (!old?.buddies?.[buddy.id]) return old;
        const previous = old.buddies[buddy.id];
        return { ...old, buddies: { ...old.buddies, [buddy.id]: { ...previous, state: saved.state } } };
      });
      return saved;
    };
    const usedVoice = voiceUsedRef.current;
    const speakLanguage = voiceLanguage;
    voiceUsedRef.current = false;
    setVoicePreview("");
    setVoiceNote(null);
    stopVoice();
    const sentAttachments = attachments;
    let medicationRequestId;
    setInput("");
    setAttachments([]);
    setSending(true);
    const userMsg = {
      role: "user",
      content: text || (sentAttachments.some((a) => (a.type || "").startsWith("image/")) ? "（图片）" : "（文件）"),
      at: new Date().toISOString(),
      ...(sentAttachments.length > 0 ? { attachments: sentAttachments } : {}),
    };
    const base = [...chat, userMsg].slice(-40);
    await persistForSend({ chat: base }).catch(() => {});
    if (!ownSession()) {
      setSending(false);
      return;
    }
    onChatStored?.({ messages: [userMsg] });
    // 本地能力优先：例如音乐搭子的「给我《欢乐颂》的弹奏动画」直接返回可播放动画，
    // 不再绕一圈让模型解释自己不会弹琴。
    if (onBeforeSend) {
      try {
        const intercepted = await onBeforeSend({ text, attachments: sentAttachments, chat: base });
        if (!ownSession()) {
          setSending(false);
          return;
        }
        if (intercepted?.handled) {
          const replyText = String(intercepted.reply || "").trim();
          const replyMsg = {
            role: "buddy",
            content: replyText || "好，已经准备好了。",
            at: new Date().toISOString(),
            ...(intercepted.media ? { media: intercepted.media } : {}),
          };
          await persistForSend({ chat: [...base, replyMsg].slice(-40) }).catch(() => {});
          if (ownSession() && usedVoice && replyText) speak(replyText, speakLanguage, { silent: true });
          setSending(false);
          return;
        }
      } catch (_error) {
        // 本地识别失败时继续走正常对话，不阻挡用户提问
      }
    }
    let lastReply = "";
    let lastData = null;
    try {
      const history = base.slice(-10).map((m) => ({ role: m.role === "user" ? "user" : "buddy", content: m.content }));
      const request = {
        mode: "chat",
        payload: {
          messages: history,
          context,
          ...(usedVoice ? { language: speakLanguage } : {}),
          ...(sentAttachments.length > 0 ? { attachments: sentAttachments } : {}),
        },
      };
      const data = assertSession
        ? (await httpRequest(`/api/buddies/${buddy.id}/agent`, { method: "POST", body: request, assertSession })).data
        : await call(request);
      if (!ownSession()) return;
      lastData = data;
      const reply = String(data?.reply || "").trim();
      const ledger = data?.ledger && typeof data.ledger === "object" ? data.ledger : null;
      const taskSuggestion =
        data?.task && typeof data.task === "object" && String(data.task.title || "").trim()
          ? {
              title: String(data.task.title).trim().slice(0, 60),
              description: String(data.task.description || "").trim().slice(0, 300),
              due_at: data.task.due_at || null,
            }
          : null;
      const replyText =
        reply ||
        (ledger
          ? ledger.entries?.length
            ? `账单识别好了：${ledger.entries.length} 笔，支出 ${ledger.totals?.expense ?? 0} 元，收入 ${ledger.totals?.income ?? 0} 元。请核对明细后保存到账本。`
            : "这张记账单我没看清，能重拍一张完整、正面、没有反光的照片吗？"
          : "");
      lastReply = replyText;
      if (replyText) {
        const proposal = data?.proposal?.type === "create_collab" ? data.proposal : null;
        // 先把搭子的回复上屏，再做数据提取/兜底识别——上传截图时不让用户干等第二次识别
        const replyMsg = {
          role: "buddy",
          content: replyText,
          at: new Date().toISOString(),
          ...(proposal ? { proposal } : {}),
          ...(data?.handoff ? { handoff: data.handoff } : {}),
          ...(taskSuggestion ? { task: taskSuggestion } : {}),
          ...(ledger ? { ledger } : {}),
          ...(data?.buddy_receipt ? { capture: data.buddy_receipt } : {}),
          ...(data?.full_text_ref ? { full_text_ref: data.full_text_ref } : {}),
        };
        await persistForSend({ chat: [...base, replyMsg].slice(-40) }).catch(() => {});
        if (!ownSession()) return;
        onChatStored?.({ messages: [replyMsg] });
        if (data?.buddy_updated || data?.buddy_receipt) {
          queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
        }
        // 用户刚用语音说话：AI 回复自动朗读，形成真正的语音往返。
        if (usedVoice) speak(replyText, speakLanguage, { silent: true });
        // 对话里随手报的数据（跑量 / 读书 / 学习 / 早起…）直接落进搭子的日常记录
        let captureReceipt = null;
        const tryApply = async (capture) => {
          if (capture?.kind === "family_health_medication" && (privateChat || !assertSession || !ownSession())) return null;
          if (capture?.kind === "family_health_medication") medicationRequestId ??= crypto.randomUUID();
          try {
            return await applyBuddyCapture({
              buddyId: buddy.id,
              buddy,
              capture,
              state,
              profile,
              projectTask,
              attachments: sentAttachments,
              queryClient,
              medicationRequestId,
              assertSession,
            });
          } catch (error) {
            if (!ownSession()) return null;
            captureReceipt = {
              kind: capture?.kind,
              title: "识别到数据，但同步没成功",
              detail: error?.message || "稍后可在记录里手动补一次",
              failed: true,
            };
            return null;
          }
        };
        let applied = null;
        if (data?.capture?.kind && data.capture.kind !== "none") {
          applied = await tryApply(data.capture);
          if (!ownSession()) return;
        }
        // 跑步截图走更专注的 run_parse 兜底：即使对话模型漏了 capture，也不丢这次跑步数据
        if (
          !applied &&
          buddy.id === "running" &&
          (sentAttachments.length > 0 ||
            /(跑了|跑完|跑步记录|记录一下|录入).{0,16}\d/i.test(text) ||
            (/\d+(\.\d+)?\s*(公里|km|千米)/i.test(text) && /(用时|耗时|配速|心率|分钟)/.test(text)))
        ) {
          try {
            const parsed = await call({
              mode: "run_parse",
              payload: {
                ...(sentAttachments.length > 0 ? { attachments: sentAttachments } : {}),
                ...(text ? { text } : {}),
              },
            });
            if (Number(parsed?.distance_km) > 0 || Number(parsed?.duration_min) > 0) {
              applied = await tryApply({
                kind: "running_log",
                confidence: Number(parsed?.confidence) || 0.85,
                checkin: false,
                summary: "已识别本次跑步",
                data: {
                  distance_km: parsed?.distance_km ?? null,
                  duration_min: parsed?.duration_min ?? null,
                  avg_hr: parsed?.avg_hr ?? null,
                  date: parsed?.date ?? null,
                },
              });
            }
          } catch (_error) {
            // 兜底识别失败不打断对话，正常回复照常展示
          }
        }
        // 读书书页/截图同理：对话模型漏掉时，用专注的 read_parse 再提一次
        if (
          !applied &&
          buddy.id === "reading" &&
          (sentAttachments.length > 0 ||
            /(读了|读到|看完|读完).{0,16}(\d|分钟|页)/.test(text) ||
            /(\d+\s*(分钟|页)).{0,12}(读|书)/.test(text))
        ) {
          try {
            const parsed = await call({
              mode: "read_parse",
              payload: {
                ...(sentAttachments.length > 0 ? { attachments: sentAttachments } : {}),
                ...(text ? { text } : {}),
              },
            });
            const hasReadingData =
              Boolean(parsed?.book) ||
              Number(parsed?.minutes) > 0 ||
              Number(parsed?.pages_read) > 0 ||
              Boolean(String(parsed?.summary || "").trim());
            if (hasReadingData && parsed?.did_read !== false) {
              applied = await tryApply({
                kind: "reading_log",
                confidence: Number(parsed?.confidence) || 0.85,
                checkin: parsed?.did_read !== false,
                summary: "已识别读书进度",
                data: {
                  book: parsed?.book ?? null,
                  minutes: parsed?.minutes ?? null,
                  pages_read: parsed?.pages_read ?? null,
                  current_page: parsed?.current_page ?? null,
                  total_pages: parsed?.total_pages ?? null,
                  summary: parsed?.summary ?? "",
                  quote: parsed?.quote ?? null,
                  finished: parsed?.finished === true,
                },
              });
            }
          } catch (_error) {
            // 兜底识别失败不打断对话
          }
        }
        if (applied) captureReceipt = applied.receipt;
        // 回执和真实数据一起落库：跑步进 logs、读书进 mins/notes、其他搭子进 captures
        if (captureReceipt) {
          const withReceipt = [...base, { ...replyMsg, capture: captureReceipt }].slice(-40);
          await persistForSend({ ...(applied?.patch || {}), chat: withReceipt }).catch(() => {});
        }
      }
    } catch (_e) {
      if (!ownSession()) return;
      await persistForSend({
        chat: [...base, { role: "buddy", content: "我走神了一下…再说一次好吗？", at: new Date().toISOString() }].slice(-40),
      }).catch(() => {});
    } finally {
      setSending(false);
    }
    // 对话结束后，让搭子把这次沟通整理成聊天内产物（如旅游行程图）；
    // 不 await，避免把对话输入卡在第二次生成上。
    if (onAfterSend && ownSession()) {
      try {
        onAfterSend({ text, attachments: sentAttachments, reply: lastReply, data: lastData });
      } catch (_error) {
        // 产物生成失败不打断聊天
      }
    }
  };

  // 切换这颗搭子的陪伴人格：只影响本搭子，不动全局小助手人格
  const switchPersona = async (key) => {
    if (!key || key === activePersonaKey || switchingPersona) return;
    setSwitchingPersona(key);
    try {
      await httpRequest(`/api/buddies/${buddy.id}/persona`, { method: "POST", body: { persona: key } });
      queryClient.setQueryData(["buddies", "mine"], (old) => {
        if (!old?.buddies?.[buddy.id]) return old;
        return {
          ...old,
          buddies: { ...old.buddies, [buddy.id]: { ...old.buddies[buddy.id], persona: key } },
        };
      });
      queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
      const label = PERSONAS.find((p) => p.key === key)?.name || "新的陪伴方式";
      toast.success(`${buddy.name}已切换为${label}`);
    } catch (error) {
      toast.error(error?.message || "切换人格失败，再试一次");
    } finally {
      setSwitchingPersona(null);
    }
  };

  // 手写账单：用户核对后保存为一条账本心签；重复保存由后端按图片+明细幂等
  const saveLedger = async (ledger, index) => {
    if (!ledger || savingLedgerIndex != null) return;
    setSavingLedgerIndex(index);
    try {
      const res = await httpRequest(`/api/buddies/${buddy.id}/ledger`, {
        method: "POST",
        body: {
          entries: ledger.entries,
          document: ledger.document,
          declared: ledger.declared,
          warnings: ledger.warnings,
          extracted_text: ledger.extracted_text,
          source_image: ledger.source_image,
        },
      });
      const next = chat.map((message, messageIndex) =>
        messageIndex === index
          ? {
              ...message,
              ledger: {
                ...message.ledger,
                saved_note_id: res?.note_id || null,
                saved_note_title: res?.note_title || "",
                warnings: res?.warnings || message.ledger?.warnings || [],
              },
            }
          : message
      );
      await persistChat({ chat: next }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["notes"] });
      toast.success(res?.already_saved ? "这张账单已经保存过了" : "账单已保存到心签账本");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "账单保存失败，再试一次");
    } finally {
      setSavingLedgerIndex(null);
    }
  };

  // 对话里的接力提案：确认后才写入目标搭子，成功后把这张卡改成已交接状态
  const sendSuggestedHandoff = async (handoff, index) => {
    if (!handoff || sendingHandoff) return;
    setSendingHandoff(true);
    try {
      const res = await httpRequest(`/api/buddies/${buddy.id}/handoff`, {
        method: "POST",
        body: {
          to_buddy_id: handoff.to_buddy_id,
          title: handoff.title,
          summary: handoff.summary,
          items: handoff.items,
        },
      });
      const next = chat.map((message, messageIndex) =>
        messageIndex === index
          ? { ...message, handoff: { ...handoff, sent: true, applied: res?.applied || {} } }
          : message
      );
      await persistChat({ chat: next }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
      toast.success(
        res?.applied?.reading_books > 0
          ? `已交给${handoff.to_buddy_name || "搭子"}，${res.applied.reading_books} 本排进了想读`
          : `已交给${handoff.to_buddy_name || "搭子"}`
      );
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "交接失败，再试一次");
    } finally {
      setSendingHandoff(false);
    }
  };

  const openHandoff = (content) => {
    setHandoffSource(String(content || ""));
    setHandoffOpen(true);
  };

  const dismissInbox = (id) => {
    const list = Array.isArray(state.inbox) ? state.inbox : [];
    patch({
      inbox: list.map((item) => (item?.id === id ? { ...item, status: "dismissed" } : item)),
    });
  };

  // 接力不是「知道了」就结束：让目标搭子真正把内容变成可执行方案并保存回接力卡。
  const processInbox = async (item) => {
    if (!item?.id || processingInbox) return;
    setProcessingInbox(item.id);
    try {
      const result = await call({ mode: "handoff", payload: { handoff: item } });
      if (!result || result.failed || (!Array.isArray(result.sections) || result.sections.length === 0)) {
        toast.info("这次没有生成完整方案，再点一次试试");
        return;
      }
      const list = Array.isArray(state.inbox) ? state.inbox : [];
      const next = list.map((entry) => (
        entry?.id === item.id
          ? { ...entry, status: "processed", result, processed_at: new Date().toISOString() }
          : entry
      ));
      // 状态有 6 万字上限：只保留最近几条的完整来源和完整方案。
      const compact = next.slice(0, 20).map((entry, index) => (
        index < 3
          ? entry
          : {
              ...entry,
              source_text: undefined,
              ...(entry.result ? { result: { ...entry.result, sections: [], checklist: [], notes: [] } } : {}),
            }
      ));
      await patchAsync({ inbox: compact });
      setExpandedInbox((current) => ({ ...current, [item.id]: true }));
      const count = result.sections?.length || 0;
      toast.success(count > 0 ? `${item.from_buddy_name || "搭子"}交来的内容已变成 ${count} 步可执行方案` : "方案已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "生成方案失败，再试一次");
    } finally {
      setProcessingInbox("");
    }
  };

  // 对话里的协同小组提案：确认后直接创建一场归属本搭子的协同约定
  const createGroup = async (proposal, index) => {
    if (!proposal || creatingProposal) return;
    setCreatingProposal(true);
    try {
      await httpRequest("/api/tasks", {
        method: "POST",
        body: {
          title: proposal.title,
          description: proposal.goal || "",
          category: "collab",
          status: "pending",
          priority: "medium",
          metadata: {
            collab: {
              scenario: proposal.scenario || "friends",
              goal: proposal.goal || "",
              agent: { enabled: true, paused: false },
              confirmRule: proposal.scenario === "couple" ? "all" : "owner",
            },
            _extraFields: { buddy_id: buddy.id, buddy_name: buddy.name },
          },
        },
      });
      const next = chat.map((m, i) =>
        i === index ? { ...m, proposal: { ...m.proposal, created: true } } : m
      );
      persistChat({ chat: next });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      toast.success(`协同小组「${proposal.title}」已创建，去协同页邀请伙伴`);
    } catch (error) {
      toast.error(error?.message || "创建失败，再试一次");
    } finally {
      setCreatingProposal(false);
    }
  };

  // 对话里的任务/提醒提案：确认后才真正写进约定，创建后卡片就地变成已创建
  const createTask = async (task, index) => {
    if (!task || creatingTaskIndex != null) return;
    setCreatingTaskIndex(index);
    try {
      const due = task.due_at ? new Date(task.due_at) : null;
      const dueISO = due && !Number.isNaN(due.getTime()) ? due.toISOString() : null;
      await httpRequest("/api/tasks", {
        method: "POST",
        body: {
          title: task.title,
          description: task.description || "",
          category: "personal",
          status: "pending",
          priority: "medium",
          ...(dueISO ? { due_at: dueISO, reminder_time: dueISO } : {}),
          metadata: { _extraFields: { buddy_id: buddy.id, buddy_name: buddy.name } },
        },
      });
      const next = chat.map((message, messageIndex) =>
        messageIndex === index ? { ...message, task: { ...message.task, created: true } } : message
      );
      await persistChat({ chat: next }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      toast.success(`约定「${task.title}」已创建，可以在约定页查看`);
    } catch (error) {
      toast.error(error?.message || "创建约定失败，再试一次");
    } finally {
      setCreatingTaskIndex(null);
    }
  };

  if (healthSession && healthSessionEnded) {
    return <p role="status" className="p-3">登录状态已变化，请刷新后继续。</p>;
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-3.5 md:p-4">
      {/* 陪伴人格：对话前先设定，后续对话与协同都按它来 */}
      <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[10px] tracking-widest text-stone-400">陪伴方式</span>
          {PERSONAS.map((p) => {
            const active = p.key === activePersonaKey;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => switchPersona(p.key)}
                disabled={!!switchingPersona}
                aria-pressed={active}
                title={p.desc}
                className={`inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 text-[11px] transition-colors disabled:opacity-60 ${
                  active
                    ? "bg-[#384877] font-medium text-white"
                    : "border border-stone-200 bg-white text-stone-500 hover:border-stone-300 hover:text-stone-700"
                }`}
              >
                {switchingPersona === p.key && <Loader2 className="h-3 w-3 animate-spin" />}
                {p.short || p.name}
              </button>
            );
          })}
          {privateChat && chat.length > 0 && (
            <button
              type="button"
              onClick={saveChat}
              disabled={savingChat}
              className={`ml-auto inline-flex min-h-[28px] shrink-0 items-center rounded-full px-2.5 text-[10px] transition-colors disabled:opacity-40 ${
                chatSaved ? "text-emerald-700" : "text-stone-400 hover:bg-white hover:text-[#5a4868]"
              }`}
            >
              {savingChat ? "保存中…" : chatSaved ? "已保存" : "保存对话"}
            </button>
          )}
        </div>
      </div>

      {/* 今日内容区：打卡、课表、首页卡片等页面内容嵌在对话上方，
          聊天记录在其下方呈现，输入框始终留在最底部。 */}
      {artifacts && (
        <div className="mt-3">
          {typeof artifacts === "function"
            ? artifacts({
                send,
                prefill: prefillInput,
                focus: () => composerRef.current?.focus(),
                focusChat: () => {
                  scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  composerRef.current?.focus();
                },
                scrollChat: () => {
                  scrollRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                },
                attach: () => fileRef.current?.click(),
              })
            : artifacts}
        </div>
      )}

      {chat.length > 0 && (
        <div
          ref={scrollRef}
          className={`mt-3 space-y-3 overflow-y-auto pr-1 ${
            hasPianoMedia
              ? "max-h-[min(560px,70dvh)] min-h-[260px] md:max-h-[560px]"
              : artifacts
                ? "max-h-[min(240px,calc(100dvh_-_520px))] min-h-[120px] md:max-h-[260px]"
                : "max-h-[min(380px,calc(100dvh_-_420px))] min-h-[180px] md:max-h-[340px]"
          }`}
        >
          {chat.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#384877] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#FAF9F7]">
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  {(m.attachments || []).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(m.attachments || []).map((att, ai) =>
                        (att.type || "").startsWith("image/") ? (
                          <a key={att.url || ai} href={att.url} target="_blank" rel="noreferrer" className="block" title="点击查看原图">
                            <img
                              src={att.url}
                              alt={att.name || "图片"}
                              className="max-h-48 w-auto max-w-full rounded-lg border border-white/20 bg-white/10 object-contain md:max-h-60"
                            />
                          </a>
                        ) : (att.type || "").startsWith("video/") ? (
                          <video
                            key={att.url || ai}
                            src={att.url}
                            controls
                            preload="metadata"
                            className="max-h-48 w-auto max-w-full rounded-lg border border-white/20 bg-white/10 md:max-h-60"
                          />
                        ) : (
                          <a
                            key={att.url || ai}
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-[180px] items-center gap-1.5 rounded-lg bg-white/15 px-2 py-1 text-[11px]"
                          >
                            <FileText className="h-3 w-3 shrink-0" />
                            <span className="truncate">{att.name || "文件"}</span>
                          </a>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div key={i}>
                <BuddyMsg tint={tint}>{m.content}</BuddyMsg>
                {m.full_text_ref && (
                  <div className="ml-10 mt-2">
                    <FullTextBlock source={m.full_text_ref} buddyId={buddy.id} tint={tint} />
                  </div>
                )}
                {m.media?.type === "piano" && (
                  <div className="ml-10 mt-2">
                    <PianoPerformance media={m.media} tint={tint} />
                  </div>
                )}
                {(handoffTargets.length > 0 || !voiceLanguage.startsWith("zh")) && (
                  <div className="ml-10 mt-1 flex flex-wrap items-center gap-3">
                    {!voiceLanguage.startsWith("zh") && (
                      <button
                        type="button"
                        onClick={() => speak(m.content, voiceLanguage)}
                        className="inline-flex min-h-[22px] items-center gap-1 text-[10px] text-stone-400 transition-colors hover:text-stone-600"
                        aria-label="朗读回复"
                      >
                        <Volume2 className="h-3 w-3" /> 朗读
                      </button>
                    )}
                    {handoffTargets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openHandoff(m.content)}
                        className="inline-flex min-h-[22px] items-center gap-1 text-[10px] text-stone-400 transition-colors hover:text-[#384877]"
                        aria-label="把这段话交给别的搭子"
                      >
                        <ArrowRightLeft className="h-3 w-3" /> 交给搭子
                      </button>
                    )}
                  </div>
                )}
                {m.capture && (
                  <div
                    className={`ml-10 mt-1.5 flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                      m.capture.failed
                        ? "border-amber-200/70 bg-amber-50/70 text-amber-700"
                        : "border-emerald-200/70 bg-emerald-50/70 text-emerald-700"
                    }`}
                  >
                    {m.capture.failed ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <span className="font-medium">{m.capture.title}</span>
                      {m.capture.detail && <span className="opacity-80"> · {m.capture.detail}</span>}
                    </div>
                  </div>
                )}
                {m.ledger && (
                  <div className="ml-10 mt-2">
                    <LedgerPreviewCard
                      ledger={m.ledger}
                      tint={tint}
                      saving={savingLedgerIndex === i}
                      onSave={() => saveLedger(m.ledger, i)}
                    />
                  </div>
                )}
                {m.task && (
                  <div className="ml-10 mt-2 rounded-2xl border border-[#e6ddc9] bg-[#fbf7ef] p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7a5c1e]">
                      <CalendarClock className="w-3.5 h-3.5" /> 约定提案
                      {formatTaskDue(m.task.due_at) && (
                        <span className="ml-auto text-[10px] font-normal text-[#7a5c1e]/70">
                          {formatTaskDue(m.task.due_at)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-stone-800">{m.task.title}</p>
                    {m.task.description && (
                      <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{m.task.description}</p>
                    )}
                    {m.task.created ? (
                      <p className="mt-2 text-xs font-medium text-emerald-600">
                        ✓ 已创建
                        <Link to={createPageUrl("Tasks")} className="ml-1.5 font-normal underline underline-offset-2">
                          去约定页查看
                        </Link>
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => createTask(m.task, i)}
                        disabled={creatingTaskIndex != null}
                        className="mt-2 min-h-[36px] w-full rounded-full bg-[#384877] text-xs font-medium text-white disabled:opacity-50"
                      >
                        {creatingTaskIndex === i ? "正在创建…" : "创建这条约定"}
                      </button>
                    )}
                  </div>
                )}
                {m.proposal && (
                  <div className="ml-10 mt-2 rounded-2xl border border-[#c9d5ef] bg-[#eef2ff]/60 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#384877]">
                      <Users2 className="w-3.5 h-3.5" /> 协同小组提案
                    </div>
                    <p className="mt-1 text-sm font-semibold text-stone-800">{m.proposal.title}</p>
                    {m.proposal.goal && (
                      <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{m.proposal.goal}</p>
                    )}
                    {m.proposal.created ? (
                      <p className="mt-2 text-xs font-medium text-emerald-600">✓ 已创建，去「协同」页邀请伙伴</p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => createGroup(m.proposal, i)}
                        disabled={creatingProposal}
                        className="mt-2 min-h-[36px] w-full rounded-full bg-[#384877] text-xs font-medium text-white disabled:opacity-50"
                      >
                        {creatingProposal ? "正在创建…" : "创建协同小组"}
                      </button>
                    )}
                  </div>
                )}
                {m.handoff && (
                  <div className="ml-10 mt-2 rounded-2xl border border-[#d9e3f3] bg-[#f5f8fd] p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#384877]">
                      <ArrowRightLeft className="w-3.5 h-3.5" /> 搭子接力
                      <span className="ml-auto truncate text-[10px] font-normal text-stone-400">
                        交给{m.handoff.to_buddy_name || "别的搭子"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-stone-800">{m.handoff.title}</p>
                    {m.handoff.summary && (
                      <p className="mt-0.5 text-xs leading-relaxed text-stone-500">{m.handoff.summary}</p>
                    )}
                    {(m.handoff.items || []).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {(m.handoff.items || []).map((item) => (
                          <span
                            key={item.title}
                            className="rounded-full bg-white px-2 py-0.5 text-[10px] text-stone-600 ring-1 ring-stone-100"
                          >
                            {m.handoff.to_buddy_id === "reading" ? `《${item.title}》` : item.title}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.handoff.sent ? (
                      <p className="mt-2 text-xs font-medium text-emerald-600">
                        ✓ 已交给{m.handoff.to_buddy_name || "搭子"}
                        {m.handoff.applied?.reading_books > 0
                          ? `，${m.handoff.applied.reading_books} 本排进了想读`
                          : ""}
                        <Link
                          to={`${createPageUrl("BuddySpace")}?buddy=${encodeURIComponent(m.handoff.to_buddy_id)}`}
                          className="ml-1.5 font-normal underline underline-offset-2"
                        >
                          去看看
                        </Link>
                      </p>
                    ) : handoffTargets.some((target) => target.id === m.handoff.to_buddy_id) ? (
                      <button
                        type="button"
                        onClick={() => sendSuggestedHandoff(m.handoff, i)}
                        disabled={sendingHandoff}
                        className="mt-2 min-h-[36px] w-full rounded-full bg-[#384877] text-xs font-medium text-white disabled:opacity-50"
                      >
                        {sendingHandoff ? "正在交接…" : `交给${m.handoff.to_buddy_name || "搭子"}`}
                      </button>
                    ) : (
                      <p className="mt-2 text-xs text-stone-400">目标搭子已经收起，这次先不交接。</p>
                    )}
                  </div>
                )}
              </div>
            )
          )}
          {sending && (
            <div className="flex items-center gap-2 pl-10 text-xs text-stone-400">
              <Loader2 className="w-3 h-3 animate-spin" /> {buddy.name}正在看你的真实进度…
            </div>
          )}
        </div>
      )}

      {/* 别的搭子交来的接力卡：目标搭子接住了什么，在这里先让用户看到 */}
      {inboxItems.length > 0 && (
        <div className="mt-3 space-y-2">
          {inboxItems.map((item) => (
            <div key={item.id} className="rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[10px] text-emerald-700">
                <span className="inline-flex items-center gap-1 font-medium">
                  <ArrowRightLeft className="h-3 w-3" />
                  {item.from_buddy_name || "搭子"}交来
                </span>
                <button
                  type="button"
                  onClick={() => dismissInbox(item.id)}
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] text-emerald-700/70 transition-colors hover:bg-emerald-100"
                >
                  知道了
                </button>
              </div>
              <p className="mt-1 text-[12px] font-medium text-stone-800">{item.title}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {item.items.slice(0, 8).map((entry) => (
                  <span key={entry.title} className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-stone-600">
                    {item.to_buddy_id === "reading" ? `《${entry.title}》` : entry.title}
                  </span>
                ))}
              </div>
              <p className="mt-1 text-[10px] leading-4 text-stone-500">
                {item.auto_applied?.reading_books > 0
                  ? `已排进想读 · ${item.auto_applied.reading_books} 本`
                  : item.summary || "在下面的对话里可以接着聊这些内容"}
              </p>

              {item.result ? (
                <div className="mt-2 overflow-hidden rounded-xl border border-emerald-200 bg-white/80">
                  <button
                    type="button"
                    onClick={() => setExpandedInbox((current) => ({ ...current, [item.id]: !current[item.id] }))}
                    className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
                  >
                    <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-medium text-emerald-700">
                      <Sparkles className="h-3 w-3 shrink-0" />
                      <span className="truncate">{item.result.title || "可执行方案"}</span>
                    </span>
                    <span className="shrink-0 text-[9px] text-stone-400">{expandedInbox[item.id] ? "收起方案" : "查看完整方案"}</span>
                  </button>
                  {expandedInbox[item.id] && (
                    <div className="max-h-[46vh] overflow-y-auto border-t border-emerald-100 px-2.5 py-2">
                      {item.result.summary && <p className="text-[10px] leading-relaxed text-stone-600">{item.result.summary}</p>}
                      <div className="mt-1.5 space-y-1.5">
                        {(item.result.sections || []).map((section, index) => (
                          <div key={`${section.title}-${index}`} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5">
                            <div className="text-[10px] font-semibold text-stone-700">{section.title}</div>
                            {section.content && <p className="mt-0.5 whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{section.content}</p>}
                            {(section.items || []).length > 0 && (
                              <ul className="mt-0.5 space-y-0.5">
                                {section.items.map((entry, entryIndex) => (
                                  <li key={entryIndex} className="text-[9px] leading-relaxed text-stone-500">· {entry}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                      {(item.result.checklist || []).length > 0 && (
                        <div className="mt-1.5 rounded-lg border border-stone-100 bg-white px-2 py-1.5">
                          <div className="text-[9px] font-medium text-stone-500">采购 / 准备清单</div>
                          <ul className="mt-0.5 space-y-0.5">
                            {item.result.checklist.map((entry, index) => (
                              <li key={index} className="text-[9px] leading-relaxed text-stone-600">· {entry}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {(item.result.notes || []).length > 0 && (
                        <div className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1.5">
                          <div className="text-[9px] font-medium text-amber-700">执行提醒</div>
                          <ul className="mt-0.5 space-y-0.5">
                            {item.result.notes.map((entry, index) => (
                              <li key={index} className="text-[9px] leading-relaxed text-amber-700">· {entry}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => processInbox(item)}
                  disabled={Boolean(processingInbox)}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[#384877] px-2.5 py-1.5 text-[10px] font-medium text-white disabled:opacity-50"
                >
                  {processingInbox === item.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                  {processingInbox === item.id ? "正在把它变成可执行方案…" : "生成可执行方案"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {chat.length === 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {quickAsks.map((q) => (
            <button
              key={q}
              onClick={() => {
                setInput(q);
              }}
              className="min-h-[32px] rounded-full border border-stone-200 px-3 text-xs text-stone-500 transition-colors hover:border-stone-400"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {attachments.map((att, index) => (
            <div key={`${att.url}-${index}`} className="relative">
              {(att.type || "").startsWith("image/") ? (
                <a href={att.url} target="_blank" rel="noreferrer" className="block" title="点击查看原图">
                  <img
                    src={att.url}
                    alt={att.name || "图片"}
                    className="h-28 w-28 rounded-xl border border-stone-200 bg-[#FAF9F7] object-contain"
                  />
                </a>
              ) : (att.type || "").startsWith("video/") ? (
                <video
                  src={att.url}
                  controls
                  preload="metadata"
                  className="h-28 w-auto max-w-[200px] rounded-xl border border-stone-200 bg-[#FAF9F7]"
                />
              ) : (
                <span className="inline-flex max-w-[180px] items-center gap-1.5 rounded-full border border-stone-200 bg-[#FAF9F7] px-2.5 py-1.5 text-[11px] text-stone-600">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{att.name || "文件"}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setAttachments((cur) => cur.filter((_, i) => i !== index))}
                aria-label="移除附件"
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-stone-700 text-white shadow"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {(voiceRecorder.recording || voiceRecorder.transcribing || voiceCalibrating || (isListening && voicePreview)) && (
        <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-[#FAF9F7] px-3 py-1.5 text-[11px] leading-relaxed text-stone-500">
          {(voiceRecorder.transcribing || voiceCalibrating) && <Loader2 className="h-3 w-3 animate-spin" />}
          {voiceRecorder.recording
            ? "正在录音，说完停顿一下会自动识别…"
            : voiceCalibrating
              ? "已填入识别文字，正在校准，可直接发送…"
              : voiceRecorder.transcribing
                ? "正在识别语音，马上填入输入框…"
                : `正在听：${voicePreview}`}
        </p>
      )}

      {voiceNote?.changed && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#c9d5ef] bg-[#EEF2FF] px-3 py-1.5 text-[10px] leading-relaxed text-[#384877]">
          <Sparkles className="h-3 w-3 shrink-0" />
          <span className="font-medium">语音已校准</span>
          {voiceNote.changes?.length > 0 && (
            <span className="min-w-0 truncate text-[#384877]/80">
              {voiceNote.changes.slice(0, 2).map((change) => `${change.from || "…"}→${change.to || "…"}`).join(" · ")}
            </span>
          )}
          <button
            type="button"
            onClick={() => setVoiceNote(null)}
            className="ml-auto shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[8px]"
          >
            知道了
          </button>
        </div>
      )}

      {/* 随口记下的日常记录：学习/早起/旅行/自定义搭子的数据入口，随时能回看 */}
      {Array.isArray(state.captures) && state.captures.length > 0 && (
        <details className="group mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] text-stone-400 [&::-webkit-details-marker]:hidden">
            <span>日常记录 · {state.captures.length} 条</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {[...state.captures]
              .slice(-8)
              .reverse()
              .map((item, index) => (
                <li key={item.id || `${item.day}-${index}`} className="flex gap-2 text-[12px] leading-relaxed">
                  <span className="shrink-0 text-stone-400">{String(item.day || "").slice(5)}</span>
                  <span className="min-w-0 text-stone-600">{item.topic || item.text || "一条记录"}</span>
                </li>
              ))}
          </ul>
        </details>
      )}

      <div className="buddy-composer-dock mt-3">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className={cn(
          "relative flex min-h-[44px] min-w-0 flex-1 items-end gap-1 rounded-2xl border bg-[#FAF9F7] pl-1.5 pr-2 focus-within:border-stone-400",
          (voiceActive || composerRecording) ? "border-rose-300 bg-rose-50/20" : "border-stone-200"
        )}>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading || attachments.length >= 3}
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-400 transition-colors hover:text-stone-600 disabled:opacity-50"
            title="添加图片或文件（截图、书页会自动记录）"
            aria-label="添加图片或文件，截图和书页会自动记录"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={toggleVoiceAll}
            disabled={sending || uploading || voiceWorking}
            aria-label={voiceActive ? "停止语音输入" : "语音输入"}
            aria-pressed={voiceActive}
            title={voiceWorking
              ? "正在识别语音…"
              : voiceActive
                ? (voiceRecorder.recording ? "停止录音并立即识别" : "停止语音输入")
                : (preferRecorder ? "录音识别" : "用语音输入")}
            className={`mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${
              voiceActive ? "bg-rose-50 text-rose-500" : "text-stone-400 hover:text-stone-600"
            }`}
          >
            {voiceWorking
              ? <Loader2 className="h-4 w-4 animate-spin" />
              : voiceActive
                ? <MicOff className="h-4 w-4" />
                : <Mic className="h-4 w-4" />}
          </button>
          <textarea
            ref={composerRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (voiceNote) setVoiceNote(null);
            }}
            onKeyDown={(e) => {
              // 输入框保持单行；中文输入法组词中的回车不发送。
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData?.files || []);
              if (files.length > 0) {
                e.preventDefault();
                handleFiles(files);
              }
            }}
            onTouchStart={onComposerTouchStart}
            onTouchEnd={onComposerTouchEnd}
            onTouchMove={onComposerTouchMove}
            onContextMenu={(e) => e.preventDefault()}
            placeholder={voiceRecorder.recording
              ? "正在录音，说完停顿一下会自动识别…"
              : voiceCalibrating
                ? "已填入识别文字，正在校准，可直接发送…"
                : voiceRecorder.transcribing
                  ? "正在识别语音…"
                  : isListening
                    ? "正在听，说完再点一下麦克风…"
                    : isMobile
                      ? (CAPTURE_PLACEHOLDERS[buddy.id] || "输入消息…")
                      : (CAPTURE_PLACEHOLDERS[buddy.id] || "聊两句，或上传截图…")}
            className="buddy-composer-input h-10 max-h-10 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-5 text-stone-800 placeholder:text-stone-400 focus:outline-none sm:text-[14px]"
          />
          {(voiceActive || composerRecording) && (
            <span className="buddy-voice-hint active">正在听，松手结束</span>
          )}
        </div>
        <button
          type="submit"
          disabled={(!input.trim() && attachments.length === 0) || sending || uploading || voiceActive}
          className="min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm font-medium text-white transition-transform active:scale-95 disabled:opacity-50"
          style={{ background: tint[2] }}
        >
          发送
        </button>
      </form>
      </div>
      <div className="h-[4.25rem] md:hidden" aria-hidden="true" />

      <div className="mt-1.5 hidden items-center justify-end gap-1.5 text-[9px] text-stone-400 md:flex">
        <span>语音识别</span>
        <select
          value={voiceLanguage}
          onChange={(event) => changeVoiceLanguage(event.target.value)}
          aria-label="语音识别语言"
          title={`语音识别语言：${voiceLanguageLabel(voiceLanguage)}`}
          className="h-6 rounded-full border border-stone-200 bg-white px-2 text-[16px] text-stone-500 outline-none sm:text-[10px]"
        >
          {VOICE_LANGUAGES.map((item) => (
            <option key={item.code} value={item.code}>{item.label}</option>
          ))}
        </select>
      </div>

      <BuddyHandoffDialog
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        fromBuddy={buddy}
        mine={mine}
        sourceText={handoffSource}
        onSent={() => queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] })}
      />

      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.md,.csv"
        onChange={(e) => handleFiles(e.target.files)}
      />
    </section>
  );
}

const CAPTURE_PLACEHOLDERS = {
  running: "报跑量，或上传运动截图…",
  reading: "聊书，或上传书页截图…",
  study: "今天学了什么？说一句…",
  morning: "说声「起来了」就打卡…",
  travel: "聊旅途，搭子自动记…",
};

const QUICK_ASKS = {
  study: ["我学完了", "我有错题", "有点焦虑"],
  travel: ["当地有什么坑要避？", "帮我看看行程合理吗", "预算大概要多少？"],
  reading: ["这本书值不值得读？", "读不进去怎么办？", "给我抛个问题吧"],
  morning: ["总是赖床怎么办？", "几点睡才够？", "周末要不要补觉？"],
  running: ["今天状态一般，怎么调课？", "膝盖有点疼怎么办？", "帮我看看这周跑量合理吗"],
};
