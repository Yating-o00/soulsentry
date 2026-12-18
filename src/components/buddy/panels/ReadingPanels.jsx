import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, BookOpenCheck, Clock3, History, Loader2, Sparkles, StickyNote, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { httpRequest } from "@/api/httpClient";
import { formatShanghai } from "@/lib/timeCore";
import {
  buildReadingNoteAddPatch,
  cleanReadingThoughtText,
  readingInProgressBooks,
  shouldCaptureReadingThought,
} from "@/lib/buddyCapturePatch";
import { composeThoughtFeedbackText, fallbackThoughtFeedback, isDeepReadingExchange, sanitizeExcerptReply } from "@/lib/readingStudio";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import { ProgressBar, useBuddyAgent, useBuddyState, todayKey } from "./shared";
import BuddyChatPanel from "./BuddyChatPanel";
import { VoiceInputButton, appendVoiceText } from "./VoiceInput";

const parseGoal = (mins) => parseInt(String(mins || "20"), 10) || 20;

function ReadingArtifact({
  book, done, goal, pct, page = 0, totalPages = 0, readingCount = 0, tint, dailyQuestion,
  checkinDone, checkinPending, onLogMinutes, onSaveNote, onExpand,
  knowledge, expanding, onDismissKnowledge, archiveCount, archiveLoading, onOpenArchive,
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const saveNote = async (event) => {
    event.preventDefault();
    const text = noteText.trim();
    if (!text || savingNote) return;
    setSavingNote(true);
    try {
      const saved = await onSaveNote?.(text);
      if (saved === false) return;
      setNoteText("");
      setNoteOpen(false);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] tracking-widest text-stone-400">在读</span>
        <span className="text-[10px] text-stone-400">读到哪里，想到哪里</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <h3 className="truncate text-[15px] font-semibold text-stone-900">《{book}》</h3>
        <span className="shrink-0 text-[11px] text-stone-500">
          <span className="font-semibold" style={{ color: tint[2] }}>{done}</span> / {goal} 分钟
        </span>
      </div>
      {readingCount > 1 && (
        <div className="mt-0.5 text-[10px] text-stone-400">书架在读 {readingCount} 本 · 可在「书架」里切换</div>
      )}
      {page > 0 && (
        <div className="mt-1 flex items-center gap-2 text-[11px] text-stone-500">
          <span>
            读到第 <span className="font-semibold" style={{ color: tint[2] }}>{page}</span>
            {totalPages > 0 ? ` / ${totalPages}` : ""} 页
          </span>
          {totalPages > 0 && (
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-stone-100">
              <span
                className="block h-full rounded-full"
                style={{ width: `${Math.min(100, Math.round((page / totalPages) * 100))}%`, background: tint[1] }}
              />
            </span>
          )}
        </div>
      )}
      <div className="mt-2">
        <ProgressBar pct={pct} tint={tint} />
      </div>
      <p className="mt-2.5 rounded-xl bg-[#FAF9F7] px-3 py-2 text-[12px] leading-relaxed text-stone-600">
        {dailyQuestion}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onLogMinutes?.(goal)}
          disabled={checkinPending}
          className="col-span-2 flex min-h-[32px] items-center justify-center gap-1.5 rounded-full px-2 text-[10px] font-medium text-white disabled:opacity-50"
          style={{ background: tint[2] }}
        >
          <BookOpenCheck className="h-3.5 w-3.5" />
          {checkinDone ? `今日已打卡，再记 ${goal} 分钟` : `打卡 ${goal} 分钟`}
        </button>
        <button
          type="button"
          onClick={() => onLogMinutes?.(10)}
          disabled={checkinPending}
          className="flex min-h-[30px] items-center justify-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[10px] text-stone-600 disabled:opacity-50"
        >
          <Clock3 className="h-3 w-3" /> 再记 10 分钟
        </button>
        {noteOpen ? (
          <form onSubmit={saveNote} className="col-span-2 space-y-1.5">
            <input
              autoFocus
              value={noteText}
              onChange={(event) => setNoteText(event.target.value.slice(0, 500))}
              placeholder="一句话记下此刻的想法…"
              maxLength={500}
              disabled={savingNote}
              className="h-10 w-full rounded-xl border border-stone-200 bg-white px-3 text-[16px] text-stone-700 outline-none placeholder:text-stone-400 focus:border-stone-400 disabled:opacity-60 sm:text-[11px]"
            />
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <VoiceInputButton
                  onText={(spoken) => setNoteText((current) => appendVoiceText(current, spoken, 500))}
                  disabled={savingNote}
                  size="md"
                  labels={{ idle: "语音", recording: "停止录音", transcribing: "识别中…" }}
                />
                <span className="truncate text-[9px] text-stone-400">{noteText.length}/500</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { setNoteOpen(false); setNoteText(""); }}
                  disabled={savingNote}
                  className="h-9 shrink-0 px-1 text-[10px] text-stone-400 disabled:opacity-40"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={!noteText.trim() || savingNote}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-[10px] font-medium text-white disabled:opacity-50"
                  style={{ background: tint[2] }}
                >
                  {savingNote && <Loader2 className="h-3 w-3 animate-spin" />}
                  {savingNote ? "搭子回应中…" : "存下"}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="flex min-h-[30px] items-center justify-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[10px] text-stone-600"
          >
            <StickyNote className="h-3 w-3" /> 记下想法
          </button>
        )}
        <button
          type="button"
          onClick={onExpand}
          disabled={expanding}
          className={noteOpen ? "flex min-h-[30px] items-center justify-center gap-1 rounded-full border border-dashed border-stone-300 bg-white px-2 text-[10px] text-stone-500 disabled:opacity-50" : "col-span-2 flex min-h-[30px] items-center justify-center gap-1 rounded-full border border-dashed border-stone-300 bg-white px-2 text-[10px] text-stone-500 disabled:opacity-50"}
        >
          {expanding ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {expanding ? "正在拓展…" : "拓展这个知识点"}
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenArchive}
        disabled={archiveLoading}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-[10px] text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700 disabled:opacity-50"
      >
        {archiveLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <History className="h-3 w-3" />}
        {archiveLoading ? "正在读取存档…" : `完整对话存档 · ${archiveCount || 0} 条`}
      </button>

      {knowledge && (
        <div className="mt-2 rounded-xl border border-stone-200 bg-[#FAF9F7] p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[9px] tracking-widest text-stone-400">
                <Sparkles className="h-3 w-3" /> 知识拓展
              </div>
              <h4 className="mt-0.5 text-[12px] font-semibold leading-snug text-stone-800">
                {knowledge.title || "这一段背后的内容"}
              </h4>
              {knowledge.summary && (
                <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{knowledge.summary}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onDismissKnowledge}
              aria-label="收起知识拓展"
              className="shrink-0 p-1 text-stone-300 hover:text-stone-500"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-1.5 max-h-[min(210px,23dvh)] space-y-2 overflow-y-auto pr-1">
            {(knowledge.sections || []).length > 0 ? (
              knowledge.sections.map((section, index) => (
                <div key={`${section.heading}-${index}`} className="rounded-lg bg-white px-2.5 py-2">
                  {section.heading && <div className="text-[9px] font-medium text-stone-500">{section.heading}</div>}
                  <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{section.content}</p>
                </div>
              ))
            ) : (
              <p className="text-[10px] leading-relaxed text-stone-600">
                {knowledge.content || knowledge.reply || "这次没有生成可展开的内容，可以再试一次。"}
              </p>
            )}
          </div>
          {knowledge.takeaway && (
            <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[9px] leading-relaxed text-stone-600">
              带走一句 · {knowledge.takeaway}
            </p>
          )}
          {knowledge.question && (
            <p className="mt-1 text-[9px] leading-relaxed text-stone-400">继续想想 · {knowledge.question}</p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 读书搭子第一栏：只保留一个聊天输入口。
 * 今日进度、搭子的问题、讲书后的回应，全部收进聊天面板里的「在读」卡片；
 * 用户说「读了 20 分钟」会自动记时，讲一段书会得到回应 + 下一问，不再需要第二个输入框。
 */
export function ReadingChatPanel({ buddy, profile, tint, projectTask = null }) {
  const { call } = useBuddyAgent("reading");
  const { state, patch } = useBuddyState("reading");
  const queryClient = useQueryClient();
  const { data: checkinData } = useCheckins(projectTask?.id || "", {
    enabled: projectTask?.category === "checkin" && !!projectTask,
  });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const [expanding, setExpanding] = useState(false);
  const [knowledge, setKnowledge] = useState(null);
  const [pendingDialogue, setPendingDialogue] = useState(null);
  const [lastTalk, setLastTalk] = useState(() => {
    const notes = Array.isArray(state.notes) ? state.notes : [];
    const last = [...notes].reverse().find((note) => note?.reply);
    return last ? { text: last.text || "", book: last.book || "", reply: last.reply, question: last.question || "" } : null;
  });
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveMessages, setArchiveMessages] = useState([]);
  const [archiveCount, setArchiveCount] = useState(0);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const archiveQueueRef = useRef([]);
  const archiveTimerRef = useRef(null);
  const archiveFlushRef = useRef(null);
  const retroArchivedRef = useRef(false);

  const readingBooks = readingInProgressBooks(state);
  const currentBookClean = String(state.current_book || "").replace(/[《》]/g, "").trim();
  const book = (currentBookClean && readingBooks.includes(currentBookClean) ? currentBookClean : readingBooks[0] || currentBookClean || profile?.answers?.book || "人类简史");
  const progressMap = state.reading_progress && typeof state.reading_progress === "object" ? state.reading_progress : {};
  const totalsMap = state.reading_totals && typeof state.reading_totals === "object" ? state.reading_totals : {};
  const currentPage = Math.max(0, Number(progressMap[book]) || 0);
  const totalPages = Math.max(0, Number(totalsMap[book]) || 0);
  const goal = parseGoal(profile?.answers?.mins);
  const today = todayKey();
  const done = state.mins?.[today] || 0;
  const pct = Math.min(100, Math.round((done / goal) * 100));
  // 换书后不要继续显示上一本书的回应
  const lastTalkForBook = lastTalk && (!lastTalk.book || lastTalk.book === book) ? lastTalk : null;
  useEffect(() => {
    setPendingDialogue(null);
  }, [book]);
  const dailyQuestion = lastTalkForBook?.question || state.daily_question || `读完今天这段——《${book}》里哪个观点最戳你？`;

  const flushArchive = useCallback(async () => {
    const queued = archiveQueueRef.current.splice(0);
    if (queued.length === 0) return;
    try {
      const result = await httpRequest("/api/buddies/reading/chat-archive", {
        method: "POST",
        body: { book, messages: queued },
      });
      setArchiveCount(Number(result?.total) || 0);
      if (Number(result?.added) > 0) {
        setArchiveMessages((current) => {
          const keyOf = (message) => `${message.at}|${message.role}|${String(message.content || "").slice(0, 160)}`;
          const seen = new Set(current.map(keyOf));
          const added = queued.filter((message) => !seen.has(keyOf(message)));
          if (added.length === 0) return current;
          return [...current, ...added].sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
        });
      }
    } catch (error) {
      // 网络失败时把消息放回队列，下一条对话会一起重试，避免丢存档。
      archiveQueueRef.current.unshift(...queued);
      console.warn("[reading] 对话存档同步失败:", error?.message || error);
    }
  }, [book]);

  const queueArchive = useCallback((payload) => {
    const messages = Array.isArray(payload?.messages) ? payload.messages : [];
    if (messages.length === 0) return;
    archiveQueueRef.current.push(...messages.map((message) => {
      const attachmentText = (Array.isArray(message.attachments) ? message.attachments : [])
        .map((attachment) => `[附件] ${attachment.name || attachment.file_name || ""}${attachment.url ? ` ${attachment.url}` : ""}`.trim())
        .filter(Boolean)
        .join("\n");
      return {
        role: message.role === "user" ? "user" : "buddy",
        content: [message.content, attachmentText].filter(Boolean).join("\n").slice(0, 3000),
        at: message.at || new Date().toISOString(),
      };
    }));
    if (archiveTimerRef.current) clearTimeout(archiveTimerRef.current);
    archiveTimerRef.current = setTimeout(() => {
      archiveTimerRef.current = null;
      flushArchive();
    }, 600);
  }, [flushArchive]);

  // 历史聊天可能只在状态里保留了最近 40 条；首次进入时补存一次，服务端会去重。
  useEffect(() => {
    if (retroArchivedRef.current) return;
    const chat = Array.isArray(state.chat) ? state.chat : [];
    if (chat.length === 0) return;
    retroArchivedRef.current = true;
    queueArchive({ messages: chat });
  }, [state.chat, queueArchive]);

  // 读取当前这本书的完整存档；新对话写入后只更新计数和本地列表。
  const loadArchive = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const data = await httpRequest(`/api/buddies/reading/chat-archive?book=${encodeURIComponent(book)}`);
      setArchiveMessages(Array.isArray(data?.messages) ? data.messages : []);
      setArchiveCount(Number(data?.total) || 0);
    } catch (_error) {
      // 存档接口失败不应影响聊天本身
    } finally {
      setArchiveLoading(false);
    }
  }, [book]);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

  const openArchive = useCallback(() => {
    setArchiveOpen(true);
    loadArchive();
  }, [loadArchive]);

  useEffect(() => { archiveFlushRef.current = flushArchive; }, [flushArchive]);

  useEffect(() => () => {
    if (archiveTimerRef.current) clearTimeout(archiveTimerRef.current);
    // 离开页面时把最后 600ms 内还没发出的消息补存，避免丢对话。
    archiveFlushRef.current?.();
  }, []);

  const addReadingNote = useCallback(({ text, reply = "", question = "", kind, source, ai_reply = null, book: bookOverride = "" }) => {
    // 上一轮对话的 capture 可能已经追加了读书记录，从最新缓存取 notes，避免把新记录覆盖掉
    const latestMine = queryClient.getQueryData(["buddies", "mine"]);
    const latestState = latestMine?.buddies?.reading?.state || state;
    const result = buildReadingNoteAddPatch(
      latestState,
      { text, book: bookOverride || book, day: today, reply, question, kind, source, ...(ai_reply ? { ai_reply } : {}) },
      today
    );
    if (!result) return null;
    patch(result.patch);
    return result.record;
  }, [book, patch, queryClient, state, today]);

  const syncNoteToJournal = useCallback(({ title, content, scene, extraTags = [] }) => {
    base44.entities.Note.create({
      title: `${title} · 《${book}》`,
      content,
      source_type: "buddy_reading",
      tags: ["读书笔记", "心签", ...extraTags],
      metadata: {
        _extraFields: {
          source_buddy: "reading",
          source_buddy_name: "读书搭子",
          source_scene: `${scene} · 《${book}》`,
          ...(projectTask?.id ? { source_task_id: projectTask.id, source_task_title: projectTask.title } : {}),
        },
      },
    }).catch(() => {});
  }, [book, projectTask]);

  const saveChatThought = ({ text, reply }) => {
    if (!shouldCaptureReadingThought(text)) return;
    const thought = cleanReadingThoughtText(text).slice(0, 1200);
    if (!thought) return;
    const safeReply = String(reply || "").slice(0, 1600);
    const record = addReadingNote({
      text: thought,
      reply: safeReply,
      kind: "thought",
      source: "chat_thought",
    });
    if (!record) return;
    setLastTalk({ text: thought, book, reply: safeReply, question: "" });
    syncNoteToJournal({
      title: "读书随想",
      content: safeReply ? `我的想法：${thought}\n\n搭子回应：${safeReply}` : `我的想法：${thought}`,
      scene: "对话随想",
      extraTags: ["对话随想"],
    });
    toast.success("已记进读书笔记");
  };

  const saveDeepDialogue = () => {
    if (!pendingDialogue) return;
    const record = addReadingNote({
      text: pendingDialogue.userText,
      reply: pendingDialogue.reply,
      kind: "deep_dialogue",
      source: "deep_dialogue",
      book: pendingDialogue.book,
    });
    if (!record) {
      toast.info("这段深度共读已经存入笔记了");
      setPendingDialogue(null);
      return;
    }
    syncNoteToJournal({
      title: "深度共读",
      content: `我的想法：${pendingDialogue.userText}\n\n搭子的回应：${pendingDialogue.reply}`,
      scene: "深度共读",
      extraTags: ["深度共读"],
    });
    toast.success("这段深度共读已存入笔记");
    setPendingDialogue(null);
  };

  const logMinutes = (minutes) => {
    const amount = Math.max(1, Number(minutes) || 0);
    const current = Number(state.mins?.[today]) || 0;
    patch({ mins: { ...(state.mins || {}), [today]: current + amount } });
    if (projectTask?.category === "checkin" && !checkinData?.done_today && !createCheckin.isPending) {
      createCheckin.mutate({ note: `阅读 ${amount} 分钟` }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        onError: (error) => toast.error(error?.message || "打卡没成功，再点一下试试"),
      });
    }
    toast.success(`已记录阅读 ${amount} 分钟`);
  };

  const saveQuickNote = async (text) => {
    const content = cleanReadingThoughtText(text).slice(0, 500);
    if (!content) return false;
    let response = null;
    let source = "ai";
    try {
      const result = await httpRequest("/api/buddies/reading/thought/respond", {
        method: "POST",
        body: { book, thought: content },
      });
      response = sanitizeExcerptReply(result?.response);
      source = result?.source || "ai";
      if (!response.book_lens && !response.deeper_lens && !response.personal_link) {
        response = fallbackThoughtFeedback({ book, thought: content });
        source = "fallback";
      }
    } catch (_error) {
      response = fallbackThoughtFeedback({ book, thought: content });
      source = "fallback";
      toast.info("搭子的回应慢了一点，先用参考回应记下，稍后可以再回顾");
    }
    const reply = composeThoughtFeedbackText(response) || response.summary || "";
    const record = addReadingNote({ text: content, kind: "quick_note", source: "quick_note", reply, ai_reply: response });
    if (!record) {
      toast.info("这条想法已经在笔记里了");
      return false;
    }
    syncNoteToJournal({ title: "读书笔记", content: `${content}${reply ? `\n\n${reply}` : ""}`, scene: "随手笔记" });
    toast.success(source === "ai" ? "已存进读书笔记，搭子也写下了回应" : "已存进读书笔记并附上参考回应");
    return true;
  };

  const expandKnowledge = async () => {
    if (expanding) return;
    const topic = String(lastTalkForBook?.text || lastTalkForBook?.question || dailyQuestion || "今天的阅读主题").slice(0, 180);
    setExpanding(true);
    try {
      const data = await call({ mode: "expand", payload: { book, topic } });
      const sections = (Array.isArray(data?.sections) ? data.sections : [])
        .map((section) => ({
          heading: String(section?.heading || "").slice(0, 30),
          content: String(section?.content || "").slice(0, 800),
        }))
        .filter((section) => section.content)
        .slice(0, 4);
      setKnowledge({
        book,
        topic,
        title: String(data?.title || "这一段背后的内容").slice(0, 40),
        summary: String(data?.summary || "").slice(0, 160),
        sections,
        content: String(data?.content || data?.reply || "").slice(0, 1600),
        takeaway: String(data?.takeaway || "").slice(0, 120),
        question: String(data?.question || "").slice(0, 120),
      });
    } catch (error) {
      toast.error(error?.message || "知识拓展没生成成功，再试一次");
    } finally {
      setExpanding(false);
    }
  };

  return (
    <>
      <BuddyChatPanel
        buddy={buddy}
        profile={profile}
        tint={tint}
        projectTask={projectTask}
        artifacts={() => (
          <div className="space-y-2">
            {pendingDialogue && pendingDialogue.book === book && (
              <section className="relative overflow-hidden rounded-2xl border border-[#d9cbe8] bg-[linear-gradient(135deg,#fbf8fe_0%,#f4edf8_60%,#fbf6f0_100%)] p-3 shadow-[0_8px_24px_-20px_rgba(64,45,80,0.45)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#5b4a76]">
                      <Sparkles className="h-3.5 w-3.5" /> 把刚才这段深度共读存入笔记？
                    </div>
                    <p className="mt-0.5 text-[9px] text-stone-400">《{pendingDialogue.book}》· 存入后可以在读书笔记里继续评论、回顾</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDialogue(null)}
                    aria-label="暂不保存这段对话"
                    className="shrink-0 rounded-full p-1 text-stone-300 hover:bg-white/70 hover:text-stone-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  <div className="rounded-xl bg-white/80 px-2.5 py-2">
                    <div className="text-[8px] tracking-wider text-stone-400">我的想法</div>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-stone-600">{pendingDialogue.userText}</p>
                  </div>
                  <div className="rounded-xl bg-white/80 px-2.5 py-2">
                    <div className="text-[8px] tracking-wider text-stone-400">搭子的回应</div>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-stone-600">{pendingDialogue.reply}</p>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={saveDeepDialogue}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3.5 text-[10.5px] font-medium text-white transition-transform active:scale-95"
                    style={{ background: tint?.[2] || "#5b4a76" }}
                  >
                    <BookOpenCheck className="h-3 w-3" /> 存入笔记
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDialogue(null)}
                    className="text-[10px] text-stone-400 transition-colors hover:text-stone-600"
                  >
                    先不存，继续聊
                  </button>
                </div>
              </section>
            )}
            <ReadingArtifact
              book={book}
              done={done}
              goal={goal}
              page={currentPage}
              totalPages={totalPages}
              readingCount={readingBooks.length}
              pct={pct}
              tint={tint}
              dailyQuestion={dailyQuestion}
              checkinDone={Boolean(checkinData?.done_today)}
              checkinPending={createCheckin.isPending}
              onLogMinutes={logMinutes}
              onSaveNote={saveQuickNote}
              onExpand={expandKnowledge}
              knowledge={knowledge?.book === book ? knowledge : null}
              expanding={expanding}
              onDismissKnowledge={() => setKnowledge(null)}
              archiveCount={archiveCount}
              archiveLoading={archiveLoading}
              onOpenArchive={openArchive}
            />
          </div>
        )}
        onAfterSend={({ text, reply, data }) => {
          if (!text || data?.buddy_receipt) return;
          const capture = data?.capture && typeof data.capture === "object" ? data.capture : null;
          if (capture?.kind === "reading_log" && capture?.data) {
            const d = capture.data || {};
            if (String(d.summary || "").trim() || String(d.quote || "").trim() || String(d.note || "").trim()) return;
          }
          if (isDeepReadingExchange({ text, reply, data })) {
            // 深度共读不自动写入笔记，交给用户决定是否把这一轮存入笔记。
            setPendingDialogue({
              id: `${Date.now()}`,
              book,
              userText: cleanReadingThoughtText(text).slice(0, 1200),
              reply: String(reply || "").slice(0, 3000),
              at: new Date().toISOString(),
            });
            return;
          }
          saveChatThought({ text, reply: data ? reply : "" });
        }}
        onChatStored={queueArchive}
      />

      {archiveOpen && (
        <div
          className="fixed inset-0 z-[96] flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setArchiveOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
                  <History className="h-4 w-4" style={{ color: tint[2] }} /> 完整对话存档
                </h3>
                <p className="mt-0.5 text-[10px] text-stone-400">《{book}》· 已保存 {archiveCount} 条对话</p>
              </div>
              <button type="button" onClick={() => setArchiveOpen(false)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
              {archiveLoading && archiveMessages.length === 0 ? (
                <p className="flex items-center gap-1.5 py-6 text-[11px] text-stone-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在读取这本书的全部对话…
                </p>
              ) : archiveMessages.length === 0 ? (
                <div className="rounded-xl border border-dashed border-stone-200 px-4 py-8 text-center">
                  <History className="mx-auto h-5 w-5 text-stone-300" />
                  <p className="mt-2 text-[11px] text-stone-500">还没有存档对话。你在「在读」里说的每一句话都会自动存到这里。</p>
                </div>
              ) : (
                archiveMessages.map((message, index) => (
                  <div key={`${message.at}-${index}`} className={message.role === "user" ? "ml-8" : "mr-8"}>
                    <div className={`text-[8px] text-stone-400 ${message.role === "user" ? "text-right" : ""}`}>
                      {message.role === "user" ? "我" : "搭子"} · {formatShanghai(message.at, "MM-dd HH:mm")}
                    </div>
                    <div
                      className={`mt-0.5 whitespace-pre-wrap rounded-2xl px-3 py-2 text-[11px] leading-relaxed ${
                        message.role === "user"
                          ? "rounded-tr-md bg-[#384877] text-white"
                          : "rounded-tl-md border border-stone-200 bg-[#FAF9F7] text-stone-700"
                      }`}
                    >
                      {message.content}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="border-t border-stone-200 px-4 py-2 text-[9px] leading-relaxed text-stone-400">
              在读对话会自动保存，切换书目后仍按书分开归档；这里展示的是完整历史，不受聊天窗口最近 40 条限制。
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export { default as ShelfPanel } from "@/components/reading/ReadingLibrary";
export { default as ReadingNotesPanel } from "@/components/reading/ReadingNotes";
