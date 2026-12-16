import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, BookOpenCheck, Clock3, History, Image as ImageIcon, Loader2, MessageCircle, PenLine, Plus, Sparkles, StickyNote, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { httpRequest } from "@/api/httpClient";
import { formatShanghai } from "@/lib/timeCore";
import {
  buildNoteRemovePatch,
  buildReadingNoteAddPatch,
  buildShelfRemovePatch,
  cleanReadingThoughtText,
  readingInProgressBooks,
  shouldCaptureReadingThought,
} from "@/lib/buddyCapturePatch";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import { PanelCard, ProgressBar, TintButton, useBuddyAgent, useBuddyState, todayKey } from "./shared";
import BuddyChatPanel from "./BuddyChatPanel";

const parseGoal = (mins) => parseInt(String(mins || "20"), 10) || 20;

function ReadingArtifact({
  book, done, goal, pct, page = 0, totalPages = 0, readingCount = 0, tint, dailyQuestion,
  checkinDone, checkinPending, onLogMinutes, onSaveNote, onExpand,
  knowledge, expanding, onDismissKnowledge, archiveCount, archiveLoading, onOpenArchive,
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const saveNote = (event) => {
    event.preventDefault();
    const text = noteText.trim();
    if (!text) return;
    onSaveNote?.(text);
    setNoteText("");
    setNoteOpen(false);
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
          <form onSubmit={saveNote} className="col-span-2 flex items-center gap-1.5">
            <input
              autoFocus
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              placeholder="一句话记下此刻的想法…"
              maxLength={500}
              className="h-9 min-w-0 flex-1 rounded-full border border-stone-200 bg-white px-3 text-[16px] text-stone-700 outline-none placeholder:text-stone-400 focus:border-stone-400 sm:text-[11px]"
            />
            <button
              type="submit"
              disabled={!noteText.trim()}
              className="h-9 shrink-0 rounded-full px-2.5 text-[10px] font-medium text-white disabled:opacity-40"
              style={{ background: tint[2] }}
            >
              存下
            </button>
            <button
              type="button"
              onClick={() => { setNoteOpen(false); setNoteText(""); }}
              className="h-9 shrink-0 px-1 text-[10px] text-stone-400"
            >
              取消
            </button>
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

  const addReadingNote = useCallback(({ text, reply = "", question = "", kind, source }) => {
    // 上一轮对话的 capture 可能已经追加了读书记录，从最新缓存取 notes，避免把新记录覆盖掉
    const latestMine = queryClient.getQueryData(["buddies", "mine"]);
    const latestState = latestMine?.buddies?.reading?.state || state;
    const result = buildReadingNoteAddPatch(
      latestState,
      { text, book, day: today, reply, question, kind, source },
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

  const saveQuickNote = (text) => {
    const content = cleanReadingThoughtText(text).slice(0, 500);
    if (!content) return;
    const record = addReadingNote({ text: content, kind: "quick_note", source: "quick_note" });
    if (!record) {
      toast.info("这条想法已经在笔记里了");
      return;
    }
    syncNoteToJournal({ title: "读书笔记", content, scene: "随手笔记" });
    toast.success("已存进读书笔记");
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
        )}
        onAfterSend={({ text, reply, data }) => {
          if (!text || data?.buddy_receipt) return;
          const capture = data?.capture && typeof data.capture === "object" ? data.capture : null;
          if (capture?.kind === "reading_log" && capture?.data) {
            const d = capture.data || {};
            if (String(d.summary || "").trim() || String(d.quote || "").trim() || String(d.note || "").trim()) return;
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

/** 书架：在读 / 想读（可排队、可换读）/ 读完（毕业记录） */
export function ShelfPanel({ profile, tint }) {
  const { state, patch } = useBuddyState("reading");
  const [wantInput, setWantInput] = useState("");

  const cleanTitle = (value) => String(value || "").trim().replace(/[《》]/g, "").trim();
  const readingBooks = readingInProgressBooks(state);
  const current = cleanTitle(state.current_book);
  const want = (Array.isArray(state.shelf_want) ? state.shelf_want : []).map(cleanTitle).filter(Boolean);
  const doneList = Array.isArray(state.shelf_done) ? state.shelf_done.filter(Boolean) : [];
  const doneTitles = new Set(doneList.map((item) => cleanTitle(item?.title || item)).filter(Boolean));
  const progressMap = state.reading_progress && typeof state.reading_progress === "object" ? state.reading_progress : {};
  const totalsMap = state.reading_totals && typeof state.reading_totals === "object" ? state.reading_totals : {};

  const addWantTitle = (raw) => {
    const title = cleanTitle(raw);
    if (!title) return;
    if (want.includes(title) || readingBooks.includes(title) || doneTitles.has(title)) {
      toast.info(`《${title}》已经在书架里了`);
      return;
    }
    patch({ shelf_want: [...want, title] });
  };

  const addWant = () => {
    const title = cleanTitle(wantInput);
    if (!title) return;
    if (want.includes(title) || readingBooks.includes(title) || doneTitles.has(title)) {
      toast.info(`《${title}》已经在书架里了`);
      setWantInput("");
      return;
    }
    patch({ shelf_want: [...want, title] });
    setWantInput("");
  };

  const switchTo = (title) => {
    const clean = cleanTitle(title);
    if (!clean) return;
    const nextReading = readingBooks.includes(clean) ? readingBooks : [...readingBooks, clean];
    patch({
      current_book: clean,
      shelf_reading: nextReading,
      shelf_want: want.filter((w) => w !== clean),
      daily_question: null,
    });
    toast.success(`开始共读《${clean}》`);
  };

  const continueReading = (title) => {
    const clean = cleanTitle(title);
    if (!clean) return;
    const nextReading = readingBooks.includes(clean) ? readingBooks : [...readingBooks, clean];
    if (clean === current && nextReading.length === readingBooks.length) return;
    patch({
      current_book: clean,
      shelf_reading: nextReading,
      daily_question: null,
    });
    toast.success(`继续读《${clean}》`);
  };

  const removeBook = (title, section) => {
    const clean = cleanTitle(title);
    if (!clean) return;
    if (!window.confirm(`从书架删除《${clean}》？读书笔记会保留。`)) return;
    const nextPatch = buildShelfRemovePatch(state, clean, section);
    if (!nextPatch) return;
    patch(nextPatch);
    toast.success(`已从书架删除《${clean}》`);
  };

  const finishBook = (title) => {
    const clean = cleanTitle(title);
    if (!clean) return;
    const remainingReading = readingBooks.filter((item) => item !== clean);
    const notesCount = (Array.isArray(state.notes) ? state.notes : []).filter((note) => cleanTitle(note?.book) === clean).length;
    const nextDone = doneList.some((item) => cleanTitle(item?.title || item) === clean)
      ? doneList
      : [...doneList, { title: clean, finished_at: todayKey(), notes: notesCount }];
    const active = current || readingBooks[0] || "";
    let nextCurrent = active;
    let nextWant = [...want];
    let nextReading = remainingReading;
    if (active === clean || !nextCurrent) {
      if (remainingReading.length > 0) {
        nextCurrent = remainingReading[0];
      } else if (want[0]) {
        nextCurrent = want[0];
        nextReading = [want[0]];
        nextWant = want.slice(1);
      } else {
        nextCurrent = null;
      }
    }
    patch({
      shelf_reading: nextReading,
      shelf_done: nextDone,
      current_book: nextCurrent,
      ...(nextWant.length !== want.length ? { shelf_want: nextWant } : {}),
      daily_question: null,
    });
    toast.success(`《${clean}》读完了，了不起`);
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-baseline justify-between px-1">
          <h3 className="text-[11px] tracking-widest text-stone-400">在读</h3>
          <span className="text-[10px] text-stone-400">{readingBooks.length} 本 · 可同时读多本</span>
        </div>
        <div className="mt-2 space-y-2">
          {readingBooks.length === 0 && (
            <PanelCard>
              <p className="text-xs leading-5 text-stone-400">
                还没有在读的书。可以从下方「想读」选一本开始，或直接在对话里说「《书名》读到第几页」。
              </p>
            </PanelCard>
          )}
          {readingBooks.map((title) => {
            const page = Math.max(0, Number(progressMap[title] ?? progressMap[cleanTitle(title)]) || 0);
            const total = Math.max(0, Number(totalsMap[title] ?? totalsMap[cleanTitle(title)]) || 0);
            const isActive = title === current;
            return (
              <PanelCard key={title}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-stone-900">《{title}》</span>
                      {isActive && (
                        <span className="rounded-full px-2 py-0.5 text-[9px] font-medium text-white" style={{ background: tint[2] }}>
                          当前对话
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10px] text-stone-400">
                      {page > 0
                        ? `读到第 ${page}${total > 0 ? ` / ${total}` : ""} 页`
                        : "还没有记录页数"}
                    </div>
                    {page > 0 && total > 0 && (
                      <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, Math.round((page / total) * 100))}%`, background: tint[1] }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => continueReading(title)}
                        className="rounded-full border px-2.5 py-1 text-[10px]"
                        style={{ borderColor: tint[2], color: tint[2] }}
                      >
                        继续读
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => finishBook(title)}
                      className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
                    >
                      读完了
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBook(title, "reading")}
                      aria-label={`从书架删除《${title}》`}
                      title="从书架删除"
                      className="rounded-full p-1.5 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </PanelCard>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="px-1 text-[11px] tracking-widest text-stone-400">想读 · 可同时排多本</h3>
        <div className="mt-2 space-y-2">
          {want.length === 0 && (
            <PanelCard>
              <p className="text-xs text-stone-400">搭子按你的偏好推荐，点一下就排进队列（示例）：</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {(profile?.answers?.genre === "商业成长"
                  ? ["纳瓦尔宝典", "穷查理宝典", "原则"]
                  : profile?.answers?.genre === "文学小说"
                    ? ["活着", "百年孤独", "克拉拉与太阳"]
                    : ["置身事内", "人类简史", "枪炮、病菌与钢铁"]
                ).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => addWantTitle(t)}
                    className="rounded-full border border-dashed px-3 py-1.5 text-xs transition-colors hover:bg-stone-50"
                    style={{ borderColor: tint[1], color: tint[2] }}
                  >
                    ＋《{t}》
                  </button>
                ))}
              </div>
            </PanelCard>
          )}
          {want.map((title) => (
            <PanelCard key={title}>
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate font-medium text-stone-900">《{title}》</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button onClick={() => switchTo(title)} className="rounded-full border px-3 py-1 text-xs" style={{ borderColor: tint[2], color: tint[2] }}>
                    开始读这本
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBook(title, "want")}
                    aria-label={`从书架删除《${title}》`}
                    title="从书架删除"
                    className="rounded-full p-1.5 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </PanelCard>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addWant();
            }}
          >
            <input
              value={wantInput}
              onChange={(e) => setWantInput(e.target.value)}
              placeholder="想读的书，先排进队列…"
              className="min-h-[44px] flex-1 rounded-full border border-stone-200 bg-white px-4 text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400"
            />
            <TintButton tint={tint} outline className="!px-4" disabled={!wantInput.trim()}>
              <Plus className="w-4 h-4" />
            </TintButton>
          </form>
        </div>
      </div>

      {doneList.length > 0 && (
        <div>
          <h3 className="px-1 text-[11px] tracking-widest text-stone-400">读完 · 可同时记录多本</h3>
          <PanelCard>
            {doneList.map((b) => {
              const title = cleanTitle(b?.title || b);
              return (
                <div key={title} className="flex items-center justify-between gap-2 py-1">
                  <span className="min-w-0 flex-1 truncate text-stone-700">《{title}》</span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-xs text-stone-400">读完 · 笔记 {b.notes ?? 0} 条</span>
                    <button
                      type="button"
                      onClick={() => removeBook(title, "done")}
                      aria-label={`从书架删除《${title}》`}
                      title="从书架删除"
                      className="rounded-full p-1.5 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </PanelCard>
        </div>
      )}
    </div>
  );
}

const noteBookTitle = (note) => String(note?.book || "").replace(/[《》]/g, "").trim() || "未归类";
const noteDateLabel = (note) => {
  const created = formatShanghai(note?.created_at, "M月d日");
  if (created) return created;
  const day = String(note?.day || "").trim();
  const match = day.match(/^\d{4}-(\d{2})-(\d{2})$/);
  return match ? `${Number(match[1])}月${Number(match[2])}日` : day;
};
function readingNoteMeta(note) {
  if (note?.source === "page_image" || note?.image_url) return { label: "书页图片", Icon: ImageIcon };
  if (note?.source === "chat_thought" || note?.kind === "thought") return { label: "对话随想", Icon: MessageCircle };
  if (note?.kind === "quick_note" || note?.source === "quick_note") return { label: "随手记", Icon: StickyNote };
  if (note?.reply) return { label: "共读对话", Icon: BookOpen };
  return { label: "读书笔记", Icon: PenLine };
}

/** 读书笔记：书页识别、随手记与对话随想的沉淀 */
export function ReadingNotesPanel({ tint }) {
  const { state, patch } = useBuddyState("reading");
  const [activeBook, setActiveBook] = useState("__all");
  const rawNotes = Array.isArray(state.notes) ? state.notes : [];
  const entries = rawNotes
    .map((note, index) => ({ note, index }))
    .filter(({ note }) => note && typeof note === "object")
    .reverse();
  const bookCounts = new Map();
  entries.forEach(({ note }) => {
    const title = noteBookTitle(note);
    bookCounts.set(title, (bookCounts.get(title) || 0) + 1);
  });
  const books = [...bookCounts.entries()].sort((a, b) => b[1] - a[1]);
  const filterBook = activeBook === "__all" || bookCounts.has(activeBook) ? activeBook : "__all";
  const visibleEntries = filterBook === "__all"
    ? entries
    : entries.filter(({ note }) => noteBookTitle(note) === filterBook);

  const removeNote = (index) => {
    if (!window.confirm("删除这条读书笔记？删除后无法恢复。")) return;
    const nextPatch = buildNoteRemovePatch(state, index);
    if (!nextPatch) return;
    patch(nextPatch);
    toast.success("已删除这条笔记");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-[18px] font-semibold tracking-tight text-stone-900">读书笔记</h2>
          <p className="mt-0.5 text-[11px] text-stone-400">
            {entries.length > 0 ? `共 ${entries.length} 条想法` : "把读书时的想法留在这里"}
          </p>
        </div>
      </div>

      {books.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ key: "__all", label: "全部", count: entries.length }, ...books.map(([title, count]) => ({ key: title, label: title, count }))].map((item) => {
            const active = filterBook === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveBook(item.key)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] transition-colors ${
                  active
                    ? "font-medium text-white shadow-sm"
                    : "border border-stone-200 bg-white text-stone-500 hover:border-stone-300 hover:text-stone-700"
                }`}
                style={active ? { backgroundColor: tint[2] } : undefined}
              >
                {item.key === "__all" ? "全部" : `《${item.label}》`} {item.count}
              </button>
            );
          })}
        </div>
      )}

      {entries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-200 bg-white/70 px-5 py-9 text-center">
          <span
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${tint[1]}1a`, color: tint[2] }}
          >
            <StickyNote className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-stone-700">还没有读书笔记</p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-stone-400">
            在对话里聊聊书里的想法，或点「记下想法」随手记一句，都会沉淀在这里。
          </p>
        </div>
      )}

      {entries.length > 0 && visibleEntries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-200 bg-white/70 px-5 py-7 text-center text-xs text-stone-400">
          这本书还没有笔记
        </div>
      )}

      <div className="space-y-3">
        {visibleEntries.map(({ note: n, index }) => {
          const { label, Icon } = readingNoteMeta(n);
          const text = String(n.text || "").trim();
          const quote = String(n.quote || "").trim();
          const reply = String(n.reply || "").trim();
          const question = String(n.question || "").trim();
          const dateLabel = noteDateLabel(n);
          return (
            <article
              key={n.id || index}
              className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_1px_3px_rgba(28,25,23,0.04)] transition-colors hover:border-stone-300"
            >
              <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: tint[1] }} />
              <div className="p-4 pl-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                      style={{ backgroundColor: `${tint[1]}22`, color: tint[2] }}
                    >
                      <Icon className="h-3 w-3" /> {label}
                    </span>
                    <span className="truncate text-[11px] text-stone-400">《{noteBookTitle(n)}》</span>
                    {dateLabel && <span className="text-[10px] text-stone-300">· {dateLabel}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeNote(index)}
                    aria-label="删除这条读书笔记"
                    title="删除笔记"
                    className="-mr-1 -mt-1 shrink-0 rounded-full p-1.5 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {n.image_url && (
                  <img
                    src={n.image_url}
                    alt={n.attachment_name || "书页图片"}
                    className="mt-3 max-h-72 w-full rounded-xl border border-stone-100 bg-stone-50 object-contain"
                  />
                )}
                {text && (
                  <p className="mt-3 whitespace-pre-wrap text-[15px] leading-7 text-stone-800">{text}</p>
                )}
                {quote && quote !== text && (
                  <blockquote
                    className="mt-3 rounded-r-lg border-l-2 bg-[#FAF9F7] py-2 pl-3 pr-3"
                    style={{ borderColor: tint[1] }}
                  >
                    <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-stone-500">{quote}</p>
                  </blockquote>
                )}
                {reply && (
                  <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7]/80 px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-medium" style={{ color: tint[2] }}>
                      <Sparkles className="h-3 w-3" /> 搭子回应
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-stone-600">{reply}</p>
                    {question && (
                      <p className="mt-2 border-t border-stone-200/70 pt-1.5 text-[11px] leading-relaxed text-stone-400">
                        继续想想 · {question}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
