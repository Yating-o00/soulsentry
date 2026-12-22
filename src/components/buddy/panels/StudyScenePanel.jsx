// 学习搭子 · 自习小屋：3D 拟人搭子每天自己学习、偶尔放松，记录当天的学习内容，
// 再和用户真实留下的记录做对照；用户叫住它时它会停下来，转身和用户聊两句。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen, Brain, Briefcase, Check, ChevronRight, Clock3, CloudSun, Coffee, CupSoda, Flower2, Gamepad2,
  Headphones, Loader2, MessageCircle, Moon, Music2, NotebookPen, PencilLine, Play, Plus, Send, ShoppingBag,
  Sparkles, Sun, Sunrise, Sunset, Ticket, Users, Volleyball, X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useBuddyAgent, useBuddyState, todayKey } from "./shared";
import { VoiceInputButton, appendVoiceText } from "./VoiceInput";
import StudyScene3D from "../scene/StudyScene3D";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import StudyGrowthComparison from "@/components/study/StudyGrowthComparison";
import {
  CUSTOM_STUDY_MAX_ITEMS,
  SCENE_KIND_LABELS,
  SCENE_PERIOD_LABELS,
  SCENE_QUICK_PROMPTS,
  buildBuddyStudyRecord,
  buildStudyGrowthRows,
  buildStudySceneDay,
  collectUserStudyContent,
  collectUserStudyDay,
  compareStudyDay,
  findSceneBlock,
  localSceneReply,
  periodOfDay,
  recentSceneDateKeys,
  sanitizeCustomStudyItems,
  sceneBubbleLine,
  sceneChatContext,
  sceneDateLabel,
  sceneOpeningLine,
  shanghaiMinutesOfDay,
} from "@/lib/studyScene";
import { buddyStudyFor, buildAutoReview, resolveStudyGoal, shortText } from "@/lib/studyCompanion";

const BLOCK_ICONS = {
  book: BookOpen,
  write: PencilLine,
  think: Brain,
  review: NotebookPen,
  tea: Coffee,
  music: Headphones,
  plant: Flower2,
  window: CloudSun,
  game: Gamepad2,
  stretch: Sparkles,
  moon: Moon,
  cup: CupSoda,
  sports: Volleyball,
  friends: Users,
  shopping: ShoppingBag,
  meeting: Briefcase,
  activity: Ticket,
  music_practice: Music2,
};

const PERIOD_ICONS = {
  dawn: Sunrise,
  morning: Sun,
  noon: Sun,
  afternoon: Sun,
  dusk: Sunset,
  evening: Moon,
  night: Moon,
};

const KIND_TONES = {
  study: { chip: "bg-[#e8eefb] text-[#384877]", soft: "border-[#d7e2f3] bg-[#f5f8fd]", text: "text-[#384877]", dot: "bg-[#384877]" },
  social: { chip: "bg-[#f4ebf3] text-[#7a5a78]", soft: "border-[#ead9e5] bg-[#faf6f9]", text: "text-[#7a5a78]", dot: "bg-[#a47c9f]" },
  outing: { chip: "bg-[#e8f2f1] text-[#3f6a6b]", soft: "border-[#d4e5e3] bg-[#f5faf9]", text: "text-[#3f6a6b]", dot: "bg-[#5f9393]" },
  meeting: { chip: "bg-[#e9edf6] text-[#3f537c]", soft: "border-[#d6deec] bg-[#f6f8fc]", text: "text-[#3f537c]", dot: "bg-[#6478a3]" },
  activity: { chip: "bg-[#f5f0e2] text-[#7a6a3f]", soft: "border-[#e9e0c4] bg-[#fbf9f2]", text: "text-[#7a6a3f]", dot: "bg-[#b09a5e]" },
  leisure: { chip: "bg-[#fbf2e3] text-[#8a6f48]", soft: "border-[#efe1c8] bg-[#fdf9f1]", text: "text-[#8a6f48]", dot: "bg-[#c9a66b]" },
  rest: { chip: "bg-stone-100 text-stone-500", soft: "border-stone-200 bg-stone-50", text: "text-stone-500", dot: "bg-stone-400" },
  routine: { chip: "bg-[#eaf3ef] text-[#4a6b5d]", soft: "border-[#d9e7df] bg-[#f6faf8]", text: "text-[#4a6b5d]", dot: "bg-[#6f9382]" },
};

const PERSONA_LABELS = { gentle: "温柔陪伴", strict: "严格督学", buddy: "战友互卷" };


function BlockIcon({ block, className = "h-3 w-3" }) {
  const Icon = BLOCK_ICONS[block?.icon] || BookOpen;
  return <Icon className={className} />;
}

function clockOf(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function blockStatus(block, nowMinutes) {
  if (!block) return "";
  if (block.endMin <= nowMinutes) return "已记录";
  if (block.startMin <= nowMinutes) return "进行中";
  return "接下来";
}

export default function StudyScenePanel({ buddy, profile, tint, projectTask = null, onOpenModule = null }) {
  const { state, patch, loaded } = useBuddyState("study");
  const { call } = useBuddyAgent(buddy.id);
  const [now, setNow] = useState(() => new Date());
  const today = todayKey();
  const nowMinutes = shanghaiMinutesOfDay(now);
  const period = periodOfDay(nowMinutes);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 20000);
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tick);
    };
  }, []);

  const goal = useMemo(() => resolveStudyGoal(state, profile), [state, profile]);
  const persona = profile?.persona || buddy?.defaultPersona || "gentle";
  const buddyName = buddy?.name || "学习搭子";
  const feedbackList = useMemo(
    () => (Array.isArray(state?.study_feedback) ? state.study_feedback : []),
    [state?.study_feedback]
  );
  const { data: checkinData } = useCheckins(projectTask?.id || "", {
    enabled: projectTask?.category === "checkin" && Boolean(projectTask),
  });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const todayDone = Boolean(checkinData?.done_today);
  const customStudy = useMemo(
    () => sanitizeCustomStudyItems(state?.study_scene_custom?.items),
    [state?.study_scene_custom]
  );
  const userStudyContent = useMemo(
    () => collectUserStudyContent({ state, goal, dateKey: today, today }),
    [state, goal, today]
  );

  const day = useMemo(
    () => buildStudySceneDay({ goal, persona, dateKey: today, customStudy }),
    [goal, persona, today, customStudy]
  );
  const current = useMemo(() => findSceneBlock(day, nowMinutes), [day, nowMinutes]);
  const currentBlock = current?.block || day.blocks[0];
  const todayBuddyRecord = useMemo(
    () => buildBuddyStudyRecord(day, { nowMinutes }),
    [day, nowMinutes]
  );
  const todayUserDay = useMemo(
    () => collectUserStudyDay({ state, goal, dateKey: today, today }),
    [state, goal, today]
  );

  // 记录对照：默认看今天，也可以回看最近几天搭子与各自的记录。
  const dates = useMemo(() => recentSceneDateKeys(today, 5), [today]);
  const [recordDate, setRecordDate] = useState(today);
  useEffect(() => {
    if (!recordDate) setRecordDate(today);
  }, [recordDate, today]);
  const recordDay = useMemo(
    () => (recordDate === today ? day : buildStudySceneDay({ goal, persona, dateKey: recordDate, customStudy })),
    [recordDate, today, day, goal, persona, customStudy]
  );
  const recordBuddy = useMemo(
    () => buildBuddyStudyRecord(recordDay, { nowMinutes: recordDate === today ? nowMinutes : null }),
    [recordDay, recordDate, today, nowMinutes]
  );
  const recordUser = useMemo(
    () => collectUserStudyDay({ state, goal, dateKey: recordDate, today }),
    [state, goal, recordDate, today]
  );

  // ---- 自定义搭子的学习内容：让搭子每天和自己学同一份内容 ----
  const [customInput, setCustomInput] = useState("");
  const saveCustomStudy = (items) => {
    patch({
      study_scene_custom: {
        items: sanitizeCustomStudyItems(items),
        updated_at: new Date().toISOString(),
      },
    });
  };
  const addCustomStudyItem = () => {
    const text = customInput.trim();
    if (!text) return;
    if (customStudy.includes(text)) {
      toast.info("这条已经在搭子的学习内容里了");
      return;
    }
    if (customStudy.length >= CUSTOM_STUDY_MAX_ITEMS) {
      toast.info(`最多先设 ${CUSTOM_STUDY_MAX_ITEMS} 项，挑今天最重要的几项就好`);
      return;
    }
    saveCustomStudy([...customStudy, text.slice(0, 80)]);
    setCustomInput("");
    toast.success("已加入搭子今天的学习内容");
  };
  const removeCustomStudyItem = (index) => {
    saveCustomStudy(customStudy.filter((_, itemIndex) => itemIndex !== index));
  };
  const syncCustomWithUserPlan = () => {
    if (userStudyContent.items.length === 0) {
      toast.info("今天还没有学习计划，先写下今天的小事，或直接添加内容");
      return;
    }
    saveCustomStudy(userStudyContent.items);
    toast.success(`已按你的今日内容同步 ${userStudyContent.items.length} 项，搭子今天会和你学同一份内容`);
  };
  const clearCustomStudy = () => {
    patch({ study_scene_custom: { items: [], updated_at: new Date().toISOString() } });
    toast.success("已恢复按共同目标安排学习内容");
  };

  // 时间轴当前选中的时段（未手动选择时跟随当前时段）
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  useEffect(() => { setSelectedBlockId(null); }, [today]);
  const selectedBlock = day.blocks.find((block) => block.id === selectedBlockId) || currentBlock;
  const selectedTone = KIND_TONES[selectedBlock.kind] || KIND_TONES.study;
  const timelineRef = useRef(null);
  useEffect(() => {
    const scroller = timelineRef.current;
    if (!scroller || !currentBlock?.id) return;
    const chip = scroller.querySelector(`[data-block-id="${currentBlock.id}"]`);
    if (!chip) return;
    scroller.scrollTo({
      left: Math.max(0, chip.offsetLeft - scroller.clientWidth / 2 + chip.clientWidth / 2),
      behavior: "smooth",
    });
  }, [currentBlock?.id, today]);

  // ---- 叫住搭子聊天：搭子会停下手里的活动，走到面前回应 ----
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [talking, setTalking] = useState(false);
  const hydratedRef = useRef(false);
  const talkTimerRef = useRef(null);
  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    hydratedRef.current = false;
    setMessages([]);
    setChatOpen(false);
    setDraft("");
    setTalking(false);
    setSending(false);
  }, [today]);

  useEffect(() => {
    if (hydratedRef.current || !loaded) return;
    hydratedRef.current = true;
    const stored = state?.study_scene_chat;
    if (stored?.date === today && Array.isArray(stored.messages)) {
      setMessages(stored.messages.slice(-16));
    }
  }, [loaded, state?.study_scene_chat, today]);

  useEffect(() => () => {
    if (talkTimerRef.current) window.clearTimeout(talkTimerRef.current);
  }, []);

  useEffect(() => {
    if (!chatOpen) return;
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [chatOpen, messages.length, sending]);

  const persistMessages = useCallback((list) => {
    const trimmed = list.slice(-16).map((message) => ({
      role: message.role === "user" ? "user" : "buddy",
      content: String(message.content || "").slice(0, 600),
      at: message.at || new Date().toISOString(),
    }));
    patch({ study_scene_chat: { date: today, messages: trimmed } });
  }, [patch, today]);

  const stopTalking = useCallback(() => {
    if (talkTimerRef.current) {
      window.clearTimeout(talkTimerRef.current);
      talkTimerRef.current = null;
    }
    setTalking(false);
  }, []);

  const speakFor = useCallback((text) => {
    if (talkTimerRef.current) window.clearTimeout(talkTimerRef.current);
    setTalking(true);
    const ms = Math.min(6500, Math.max(1800, String(text || "").length * 72));
    talkTimerRef.current = window.setTimeout(() => {
      setTalking(false);
      talkTimerRef.current = null;
    }, ms);
  }, []);

  const startChat = () => {
    setChatOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 90);
    if (messages.length === 0) {
      const opening = {
        role: "buddy",
        content: sceneOpeningLine({ persona, block: currentBlock }),
        at: new Date().toISOString(),
      };
      const next = [opening];
      setMessages(next);
      persistMessages(next);
      speakFor(opening.content);
    }
  };

  const endChat = () => {
    setChatOpen(false);
    setDraft("");
    stopTalking();
  };

  const sendMessage = async (override) => {
    const text = String(typeof override === "string" ? override : draft).trim();
    if (!text || sending) return;
    const userMsg = { role: "user", content: text.slice(0, 500), at: new Date().toISOString() };
    const base = [...messages, userMsg].slice(-16);
    setMessages(base);
    setDraft("");
    persistMessages(base);
    stopTalking();

    // 只有「你现在在做什么」「待会去哪」这类事实性快问在本地秒回，其余对话交给模型自然回应。
    const matchedQuick = SCENE_QUICK_PROMPTS.find((prompt) => prompt.text === text);
    const local = matchedQuick && ["你在做什么？", "待会去哪？"].includes(matchedQuick.label)
      ? localSceneReply({
          text,
          goal,
          persona,
          block: currentBlock,
          day,
          buddyRecord: todayBuddyRecord,
          userDay: todayUserDay,
        })
      : null;
    if (local) {
      const reply = { role: "buddy", content: local, at: new Date().toISOString() };
      const next = [...base, reply].slice(-16);
      setMessages(next);
      persistMessages(next);
      speakFor(local);
      return;
    }

    setSending(true);
    try {
      const history = base.slice(-10).map((message) => ({
        role: message.role === "user" ? "user" : "buddy",
        content: message.content,
      }));
      const context = sceneChatContext({
        buddyName,
        goal,
        persona,
        block: currentBlock,
        day,
        buddyRecord: todayBuddyRecord,
        userDay: todayUserDay,
      });
      const data = await call({ mode: "chat", payload: { messages: history, context } });
      const replyText = String(data?.reply || "").trim()
        || "我先停一下，听你说。慢慢来，我在呢。";
      const reply = { role: "buddy", content: replyText, at: new Date().toISOString() };
      const next = [...base, reply].slice(-16);
      setMessages(next);
      persistMessages(next);
      speakFor(replyText);
    } catch (_error) {
      const localFallback = localSceneReply({
        text,
        goal,
        persona,
        block: currentBlock,
        day,
        buddyRecord: todayBuddyRecord,
        userDay: todayUserDay,
      });
      const fallbackTask = shortText(currentBlock?.task || day?.goalTask || "今天的学习内容", 18);
      const fallback = localFallback
        || `刚才网有点卡，我没太听全，但我在呢。你先歇口气，把「${fallbackTask}」挑最小的一步做 5 分钟，做完和我说说感觉怎么样。`;
      const reply = { role: "buddy", content: fallback, at: new Date().toISOString() };
      const next = [...base, reply].slice(-16);
      setMessages(next);
      persistMessages(next);
      speakFor(fallback);
    } finally {
      setSending(false);
    }
  };

  // ---- 记录对照与一键打卡 ----
  const growthRef = useRef(null);
  const feedbackForDate = useCallback(
    (date) => feedbackList.find((item) => item?.date === date && (!item.goal || item.goal === goal.title)) || null,
    [feedbackList, goal.title]
  );
  const previousFeedback = feedbackForDate(dates[1]);
  const carryover = String(previousFeedback?.tomorrow || "").trim();
  const recordFeedback = useMemo(() => feedbackForDate(recordDate), [feedbackForDate, recordDate]);

  // 对照里写下的内容也算用户这一天的记录，用于对照文案与当天汇总。
  const recordUserForView = useMemo(() => {
    if (!recordFeedback) return recordUser;
    if (recordUser.items.some((item) => item?.mode === "一起成长")) return recordUser;
    const activity = String(recordFeedback.activity || "").trim();
    const learned = String(recordFeedback.learned || "").trim();
    const tomorrow = String(recordFeedback.tomorrow || "").trim();
    if (!activity && !learned && !tomorrow) return recordUser;
    const text = [
      activity,
      learned ? `收获：${learned}` : "",
      tomorrow ? `明天：${tomorrow}` : "",
    ].filter(Boolean).join("；").slice(0, 200);
    const item = {
      id: `growth_${recordDate}`,
      mode: "一起成长",
      text,
      at: recordFeedback.at || "",
      minutes: 0,
    };
    return {
      ...recordUser,
      items: [item, ...recordUser.items],
      count: recordUser.count + 1,
      summary: recordUser.count > 0 ? `留下 ${recordUser.count + 1} 条记录` : "记下了今天的对照",
    };
  }, [recordUser, recordFeedback, recordDate]);

  const comparison = useMemo(
    () => compareStudyDay({ day: recordDay, buddyRecord: recordBuddy, userDay: recordUserForView, persona }),
    [recordDay, recordBuddy, recordUserForView, persona]
  );

  const nextDayForRecord = useMemo(() => {
    const base = recordDate || today;
    const parsed = new Date(`${base}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return null;
    parsed.setUTCDate(parsed.getUTCDate() + 1);
    const nextKey = parsed.toISOString().slice(0, 10);
    return buildStudySceneDay({ goal, persona, dateKey: nextKey, customStudy });
  }, [recordDate, today, goal, persona, customStudy]);

  const growthRows = useMemo(
    () => buildStudyGrowthRows({
      buddyRecord: recordBuddy,
      userDay: recordUser,
      dateKey: recordDate,
      today,
      nextDay: nextDayForRecord,
    }),
    [recordBuddy, recordUser, recordDate, today, nextDayForRecord]
  );

  const sceneReviewStudy = useMemo(() => {
    const base = buddyStudyFor(goal, persona, recordDate);
    const latestNote = [...(Array.isArray(recordBuddy.notes) ? recordBuddy.notes : [])].reverse()[0] || null;
    const records = Array.isArray(recordBuddy.records) ? recordBuddy.records : [];
    const activity = records.length > 0
      ? records.slice(-3).map((note) => `${note.label}：${shortText(note.detail, 70)}`).join("；")
      : base.activity;
    const learned = latestNote
      ? `在「${latestNote.label}」里，${shortText(latestNote.detail, 80)}`
      : base.learned;
    const nextTask = nextDayForRecord?.studyBlocks?.[0]?.task || "";
    const tomorrow = nextTask
      ? `明天先练「${nextTask}」，再把今天没顺的 1 处补上。`
      : base.tomorrow;
    return { ...base, activity, learned, tomorrow };
  }, [goal, persona, recordDate, recordBuddy, nextDayForRecord]);

  const review = useMemo(
    () => buildAutoReview({
      entries: recordUser.items,
      feedback: recordFeedback,
      study: sceneReviewStudy,
      goal,
    }),
    [recordUser.items, recordFeedback, sceneReviewStudy, goal]
  );
  const hasReview = recordUser.items.length > 0
    || Boolean(recordFeedback?.activity || recordFeedback?.learned || recordFeedback?.tomorrow)
    || (Array.isArray(recordFeedback?.attachments) && recordFeedback.attachments.length > 0);

  const persistFeedback = (draft) => {
    const remaining = feedbackList.filter((item) => !(item?.date === recordDate && (!item.goal || item.goal === goal.title)));
    const next = {
      ...(recordFeedback || {}),
      ...draft,
      date: recordDate,
      goal: goal.title,
      at: new Date().toISOString(),
    };
    patch({ study_feedback: [next, ...remaining].slice(0, 10) });
  };

  const saveGrowth = (draft) => {
    persistFeedback(draft);
    toast.success("已保存你的对照");
  };

  const handleGrowthCheckin = async (draft) => {
    if (recordDate !== today) {
      toast.info("一键打卡只记今天，先切换到今天");
      return;
    }
    const hasContent = Boolean(
      draft?.activity
      || draft?.learned
      || draft?.tomorrow
      || (Array.isArray(draft?.attachments) && draft.attachments.length > 0)
    );
    if (hasContent) persistFeedback(draft);
    if (projectTask?.category === "checkin" && createCheckin?.mutateAsync) {
      if (todayDone) {
        if (hasContent) toast.success("已保存对照，今天已经打过卡了");
        else toast.info("今天已经打过卡了");
        return;
      }
      const attachments = Array.isArray(draft?.attachments) ? draft.attachments : [];
      const image = attachments.find((file) => (
        file?.isImage
        || String(file?.type || "").startsWith("image/")
        || /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(String(file?.name || ""))
      ));
      const noteText = draft?.activity
        ? `[一起成长] ${draft.activity}`
        : `[一起成长] 今日学习打卡：${goal.task}`;
      try {
        await createCheckin.mutateAsync({
          note: noteText.slice(0, 500),
          ...(image?.url ? { photo_url: image.url } : {}),
          source: "study_scene",
        });
        toast.success("一键打卡成功，今天也一起成长了");
      } catch (error) {
        if (error?.status === 409 || error?.data?.error === "ALREADY_CHECKED_TODAY") {
          toast.info("今天已经打过卡了");
        } else {
          toast.error(error?.message || "打卡失败，请稍后再试");
        }
      }
      return;
    }
    if (hasContent) toast.success("已保存今天的对照");
    else toast.info("先写下今天做了什么，再一键打卡");
  };

  const lastBuddyMessage = [...messages].reverse().find((message) => message.role === "buddy");
  const stageBubble = chatOpen
    ? (sending ? "我在想怎么回你…" : lastBuddyMessage?.content || "我在听，你说。")
    : sceneBubbleLine({ block: currentBlock, persona });
  const PeriodIcon = PERIOD_ICONS[period] || Sun;
  const currentTone = KIND_TONES[currentBlock.kind] || KIND_TONES.study;
  const selectedStatus = blockStatus(selectedBlock, nowMinutes);

  return (
    <div className="space-y-3">
      {/* 小屋标题 */}
      <section className="rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-700">
            <Sparkles className="h-3.5 w-3.5 text-[#384877]" /> {buddyName}的自习小屋
          </div>
          <span className="shrink-0 rounded-full bg-[#f2f5fc] px-2.5 py-1 text-[9px] text-[#4d6180]">
            {PERSONA_LABELS[persona] || PERSONA_LABELS.gentle}
          </span>
        </div>
      </section>

      {/* 3D 场景 */}
      <section className="overflow-hidden rounded-3xl border border-[#d9e0ef] bg-white shadow-[0_22px_55px_-38px_rgba(36,48,88,0.7)]">
        <div
          className={cn("group relative h-[310px] sm:h-[390px] lg:h-[430px]", !chatOpen && "cursor-pointer")}
          onClick={!chatOpen ? startChat : undefined}
        >
          <StudyScene3D
            block={currentBlock}
            chatting={chatOpen}
            talking={talking}
            thinking={sending}
            tint={tint}
            persona={persona}
            period={period}
          />

          {/* 顶部：搭子此刻的状态 */}
          <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
            <div className="min-w-0 max-w-[70%] rounded-2xl border border-white/55 bg-white/80 px-2.5 py-1.5 shadow-[0_8px_20px_-16px_rgba(30,40,72,0.6)] backdrop-blur-md">
              <div className="flex items-center gap-1.5">
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", chatOpen ? "bg-[#384877] text-white" : currentTone.chip)}>
                  {chatOpen ? <MessageCircle className="h-3 w-3" /> : <BlockIcon block={currentBlock} className="h-3 w-3" />}
                </span>
                <span className="truncate text-[10px] font-medium text-stone-800">
                  {chatOpen ? "已停下来 · 正在听你说" : currentBlock.label}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[8.5px] text-stone-500">
                <span className="inline-flex items-center gap-0.5">
                  <Clock3 className="h-2.5 w-2.5" />
                  {currentBlock.start}–{currentBlock.end}
                </span>
                {!chatOpen && (
                  <span>
                    · {SCENE_KIND_LABELS[currentBlock.kind] || ""}
                    {currentBlock.kind === "study" ? ` · 已学 ${Math.max(1, Math.round(current?.elapsedMin || 0))}/${currentBlock.minutes} 分钟` : ""}
                  </span>
                )}
                {chatOpen && <span className="truncate">· 刚才在「{currentBlock.label}」</span>}
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/55 bg-white/78 px-2.5 py-1 text-[9px] text-stone-600 backdrop-blur-md">
              <PeriodIcon className="h-3 w-3 text-[#5b6c9e]" />
              {SCENE_PERIOD_LABELS[period]} · {today.slice(5).replace("-", "/")}
            </span>
          </div>

          {/* 底部：搭子的一句话与操作 */}
          <div className="absolute inset-x-2 bottom-2 z-10 flex items-end justify-between gap-2 sm:inset-x-3 sm:bottom-3">
            <div className="min-w-0 max-w-[68%] rounded-2xl rounded-bl-md border border-white/60 bg-white/86 px-3 py-2 text-[10px] leading-relaxed text-stone-700 shadow-[0_10px_26px_-20px_rgba(28,36,64,0.7)] backdrop-blur-md">
              <span className="mr-1 font-medium text-[#384877]">{buddyName}：</span>
              <span className="line-clamp-3">{shortText(stageBubble, 110)}</span>
            </div>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                if (chatOpen) endChat();
                else startChat();
              }}
              className={cn(
                "inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-medium transition-transform active:scale-95",
                chatOpen
                  ? "border border-white/70 bg-white/90 text-stone-600 shadow-sm backdrop-blur-md"
                  : "bg-[#384877] text-white shadow-[0_10px_24px_-12px_rgba(36,48,88,0.9)]"
              )}
            >
              {chatOpen ? <Play className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
              {chatOpen ? "让它继续学习" : "叫住搭子聊聊"}
            </button>
          </div>
          {!chatOpen && (
            <div className="pointer-events-none absolute inset-x-0 top-[42%] z-[5] flex justify-center">
              <span className="rounded-full bg-[#1f2740]/35 px-2.5 py-1 text-[9px] text-white/90 opacity-0 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100">
                点画面叫住搭子
              </span>
            </div>
          )}
        </div>

        {/* 停下来聊天的对话区 */}
        {chatOpen && (
          <div className="border-t border-stone-100 bg-white px-3 py-3 sm:px-4" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-700">
                <MessageCircle className="h-3.5 w-3.5 text-[#384877]" /> 和{buddyName}说两句
              </div>
              <div className="flex items-center gap-1">
                {onOpenModule && (
                  <button
                    type="button"
                    onClick={() => onOpenModule("今日")}
                    className="inline-flex min-h-[24px] items-center gap-0.5 rounded-full px-2 text-[9px] text-stone-400 transition-colors hover:bg-stone-50 hover:text-stone-600"
                  >
                    去今日页继续聊 <ChevronRight className="h-2.5 w-2.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={endChat}
                  aria-label="让搭子继续学习"
                  className="rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto rounded-2xl bg-[#FAF9F7] p-2">
              {messages.map((message, index) => (
                <div
                  key={`${message.at || "msg"}_${index}`}
                  className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "max-w-[86%] whitespace-pre-wrap break-words rounded-2xl px-2.5 py-1.5 text-[10px] leading-relaxed",
                      message.role === "user"
                        ? "rounded-br-md bg-[#384877] text-white"
                        : "rounded-bl-md border border-stone-100 bg-white text-stone-700"
                    )}
                  >
                    {message.content}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-stone-100 bg-white px-2.5 py-1.5 text-[10px] text-stone-400">
                    <Loader2 className="h-3 w-3 animate-spin" /> 正在想怎么回你…
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {SCENE_QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt.label}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(prompt.text)}
                  className="rounded-full border border-[#d8e2f0] bg-white px-2.5 py-1 text-[9px] text-[#384877] transition-colors hover:bg-[#f4f7fd] disabled:opacity-50"
                >
                  {prompt.label}
                </button>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <div className="flex min-h-[38px] flex-1 items-center gap-1 rounded-2xl border border-stone-200 bg-white px-2.5 focus-within:border-[#384877]">
                <input
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value.slice(0, 500))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="说点什么，搭子会停下来听你说…"
                  disabled={sending}
                  className="min-w-0 flex-1 bg-transparent py-2 text-[11px] text-stone-700 outline-none placeholder:text-stone-400 disabled:opacity-60"
                />
                <VoiceInputButton
                  iconOnly
                  size="sm"
                  disabled={sending}
                  onText={(spoken) => setDraft((value) => appendVoiceText(value, spoken, 500))}
                />
              </div>
              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={sending || !draft.trim()}
                aria-label="发送"
                className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#384877] text-white transition-opacity active:opacity-80 disabled:opacity-40"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 今天的节奏 */}
      <section className="rounded-2xl border border-stone-200 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-widest text-stone-400">
            今天的节奏
          </div>
          <span className="shrink-0 text-[9px] text-stone-400">{day.headline}</span>
        </div>

        <div ref={timelineRef} className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {day.blocks.map((block) => {
            const tone = KIND_TONES[block.kind] || KIND_TONES.study;
            const active = selectedBlock.id === block.id;
            const done = block.endMin <= nowMinutes;
            const isNow = block.startMin <= nowMinutes && nowMinutes < block.endMin;
            return (
              <button
                key={block.id}
                type="button"
                data-block-id={block.id}
                onClick={() => setSelectedBlockId(block.id)}
                aria-pressed={active}
                className={cn(
                  "flex min-w-[104px] shrink-0 flex-col items-start gap-1 rounded-xl border px-2 py-1.5 text-left transition-colors",
                  active ? cn(tone.soft, "ring-1 ring-inset ring-[#384877]/25") : "border-stone-100 bg-white hover:border-stone-200"
                )}
              >
                <span className="flex w-full items-center justify-between gap-1 text-[8px] text-stone-400">
                  <span>{block.start}</span>
                  {isNow ? (
                    <span className="rounded-full bg-[#384877] px-1.5 py-0.5 text-[7px] font-medium text-white">现在</span>
                  ) : done ? (
                    <Check className="h-2.5 w-2.5 text-stone-300" />
                  ) : null}
                </span>
                <span className={cn("flex items-center gap-1 text-[9.5px] font-medium", active ? "text-stone-800" : "text-stone-600")}>
                  <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full", tone.chip)}>
                    <BlockIcon block={block} className="h-2.5 w-2.5" />
                  </span>
                  <span className="truncate">{block.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className={cn("mt-2 rounded-xl border px-3 py-2.5", selectedTone.soft)}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className={cn("flex h-6 w-6 items-center justify-center rounded-lg bg-white/80", selectedTone.text)}>
                <BlockIcon block={selectedBlock} className="h-3.5 w-3.5" />
              </span>
              <div>
                <div className="text-[11px] font-medium text-stone-800">{selectedBlock.label}</div>
                <div className="text-[8.5px] text-stone-500">
                  {selectedBlock.start}–{selectedBlock.end} · {SCENE_KIND_LABELS[selectedBlock.kind] || ""}
                </div>
              </div>
            </div>
            <span className={cn("rounded-full bg-white/80 px-2 py-0.5 text-[8.5px] font-medium", selectedTone.text)}>
              {selectedBlock.id === currentBlock.id && nowMinutes < selectedBlock.endMin ? "正在进行" : selectedStatus}
            </span>
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-stone-600">{selectedBlock.detail}</p>
        </div>
      </section>

      {/* 记录对照：搭子与用户逐项对应的「今日 · 一起成长」 */}
      <section ref={growthRef} className="rounded-2xl border border-stone-200 bg-white p-3.5 scroll-mt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] font-medium tracking-widest text-stone-400">记录对照</div>
          <span className="text-[9px] text-stone-400">{sceneDateLabel(recordDate, today)} · {recordBuddy.summary}</span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {dates.map((dateKey) => {
            const active = dateKey === recordDate;
            return (
              <button
                key={dateKey}
                type="button"
                onClick={() => setRecordDate(dateKey)}
                aria-pressed={active}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[9px] transition-colors",
                  active
                    ? "border-[#384877] bg-[#384877] font-medium text-white"
                    : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"
                )}
              >
                {sceneDateLabel(dateKey, today)}
              </button>
            );
          })}
        </div>

        {recordDate === today && carryover && (
          <p className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-700">
            昨天定下的下一步：{carryover}
          </p>
        )}
        <div className="mt-2.5">
          <StudyGrowthComparison
            key={recordDate}
            buddy={buddy}
            rows={growthRows}
            feedback={recordFeedback}
            onSave={saveGrowth}
            onCheckin={handleGrowthCheckin}
            checkedIn={recordDate === today && todayDone}
            checkinPending={Boolean(createCheckin?.isPending)}
            checkinDisabled={recordDate !== today}
            dateLabel={sceneDateLabel(recordDate, today) === "今天" ? "今日" : sceneDateLabel(recordDate, today)}
            tint={tint}
          />
        </div>

        <div className="mt-2.5 rounded-2xl border border-[#dce5f3] bg-gradient-to-r from-[#f5f8fd] to-[#fbf9f5] px-3 py-2.5">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[#384877] ring-1 ring-[#dce5f3]">
              <Sparkles className="h-3 w-3" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] leading-relaxed text-stone-700">{comparison.message}</p>
              <p className="mt-1 text-[9px] font-medium text-[#384877]">{comparison.cheer}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 自动复盘：根据所选日期的真实记录与搭子当天的学习生成 */}
      <section className="rounded-2xl border border-stone-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-medium tracking-widest text-stone-400">自动复盘</div>
            <div className="mt-0.5 text-[9px] text-stone-400">{sceneDateLabel(recordDate, today)} · {recordUserForView.summary}</div>
          </div>
          <label className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500">
            <span>看哪一天</span>
            <input
              type="date"
              value={recordDate}
              max={today}
              onChange={(event) => {
                const next = event.target.value;
                if (next) setRecordDate(next);
              }}
              className="bg-transparent text-[9px] text-stone-700 outline-none"
            />
          </label>
        </div>

        {!hasReview ? (
          <div className="mt-2.5 rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-4 text-center">
            <p className="text-[10px] font-medium text-stone-600">这一天还没有记录</p>
            <p className="mt-1 text-[9px] leading-relaxed text-stone-400">
              {recordDate === today
                ? "先在「记录对照」里写下今天做了什么，或一键打卡，复盘会自动生成。"
                : "可以切换到有记录的一天，或在「记录对照」里补记这一天。"}
            </p>
          </div>
        ) : (
          <>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              <article className="rounded-2xl border border-[#dce5f3] bg-[#f7f9fd] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-800">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#384877] ring-1 ring-[#dce5f3]">
                    <BookOpen className="h-3 w-3" />
                  </span>
                  搭子复盘
                </div>
                <dl className="mt-2 space-y-1.5">
                  <div>
                    <dt className="text-[8.5px] font-medium text-[#64789b]">做了什么</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-relaxed text-stone-700">{review.buddy.action}</dd>
                  </div>
                  <div>
                    <dt className="text-[8.5px] font-medium text-[#64789b]">收获了什么</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-relaxed text-stone-700">{review.buddy.insight}</dd>
                  </div>
                  <div>
                    <dt className="text-[8.5px] font-medium text-[#64789b]">下一步方向</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-relaxed text-stone-700">{review.buddy.direction}</dd>
                  </div>
                </dl>
              </article>
              <article className="rounded-2xl border border-stone-200 bg-[#FAF9F7] p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-700">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-stone-500 ring-1 ring-stone-200">
                    <PencilLine className="h-3 w-3" />
                  </span>
                  你的复盘
                </div>
                <dl className="mt-2 space-y-1.5">
                  <div>
                    <dt className="text-[8.5px] font-medium text-stone-400">做了什么</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-relaxed text-stone-700">{review.user.action}</dd>
                  </div>
                  <div>
                    <dt className="text-[8.5px] font-medium text-stone-400">收获了什么</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-relaxed text-stone-700">{review.user.insight}</dd>
                  </div>
                  <div>
                    <dt className="text-[8.5px] font-medium text-stone-400">下一步方向</dt>
                    <dd className="mt-0.5 text-[9.5px] leading-relaxed text-stone-700">{review.user.direction}</dd>
                  </div>
                </dl>
              </article>

            </div>

            <div className="mt-2.5 rounded-2xl border border-stone-100 bg-[#FAF9F7] px-3 py-2.5">
              <div className="text-[9px] font-medium text-stone-500">再想一想</div>
              <p className="mt-1 text-[9.5px] leading-relaxed text-stone-600">{review.gainPrompt}</p>
              <p className="mt-1 text-[9.5px] leading-relaxed text-stone-600">{review.nextPrompt}</p>
              <button
                type="button"
                onClick={() => growthRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="mt-2 inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#d8e2f0] bg-white px-3 text-[9.5px] font-medium text-[#384877] transition-colors hover:bg-[#f4f7fd]"
              >
                写下我的答案 <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </section>


      {/* 自定义搭子的学习内容 */}
      <section className="rounded-2xl border border-stone-200 bg-white p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-widest text-stone-500">
            <PencilLine className="h-3 w-3" /> 自定义搭子的学习内容
          </div>
          <span className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-[9px]",
            customStudy.length > 0 ? "bg-[#eef2fb] text-[#384877]" : "bg-[#FAF9F7] text-stone-400"
          )}>
            {customStudy.length > 0 ? `已同步 ${customStudy.length} 项` : "跟随共同目标"}
          </span>
        </div>

        {customStudy.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {customStudy.map((item, index) => (
              <span key={`${item}-${index}`} className="inline-flex items-center gap-1 rounded-full border border-[#d8e2f0] bg-[#f7f9fd] px-2.5 py-1 text-[9.5px] text-[#384877]">
                <span className="max-w-[220px] truncate">{item}</span>
                <button
                  type="button"
                  onClick={() => removeCustomStudyItem(index)}
                  aria-label={`移除 ${item}`}
                  className="rounded-full p-0.5 text-stone-400 transition-colors hover:bg-white hover:text-rose-500"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={customInput}
            onChange={(event) => setCustomInput(event.target.value.slice(0, 80))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                addCustomStudyItem();
              }
            }}
            placeholder="如阅读 30 页、复习数学考试 1 张试卷、足球、摄影、健身、商务英语…"
            className="min-w-0 flex-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[10px] text-stone-700 outline-none placeholder:text-stone-400 focus:border-[#384877]"
          />
          <button
            type="button"
            onClick={addCustomStudyItem}
            disabled={!customInput.trim()}
            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full bg-[#384877] px-3 text-[9.5px] font-medium text-white disabled:opacity-40"
          >
            <Plus className="h-3 w-3" /> 添加
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={syncCustomWithUserPlan}
            disabled={userStudyContent.items.length === 0}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-[#d8e2f0] bg-[#f7f9fd] px-2.5 text-[9px] font-medium text-[#384877] transition-colors hover:bg-[#eef3fb] disabled:opacity-40"
          >
            <Check className="h-3 w-3" /> 同步今日计划{userStudyContent.items.length > 0 ? `（${userStudyContent.items.length}）` : ""}
          </button>
          {customStudy.length > 0 && (
            <button
              type="button"
              onClick={clearCustomStudy}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[9px] text-stone-500 transition-colors hover:border-stone-300"
            >
              <X className="h-2.5 w-2.5" /> 恢复默认
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
