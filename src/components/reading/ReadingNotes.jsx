import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Camera,
  Loader2,
  MessageCircle,
  PenLine,
  Quote,
  RefreshCw,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { httpRequest } from "@/api/httpClient";
import { useBuddyState, todayKey } from "@/components/buddy/panels/shared";
import { VoiceInputButton, appendVoiceText } from "@/components/buddy/panels/VoiceInput";
import { formatShanghai } from "@/lib/timeCore";
import {
  buildNoteCommentPatch,
  buildNoteRemovePatch,
  buildNoteReplyPatch,
  buildReadingNoteAddPatch,
  cleanBook,
  readingInProgressBooks,
} from "@/lib/buddyCapturePatch";
import {
  classifyReadingNote,
  composeExcerptReplyText,
  composeThoughtFeedbackText,
  hasReadingReply,
  readingNoteTypeLabel,
  sanitizeExcerptReply,
  sanitizeNoteReview,
} from "@/lib/readingStudio";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "thought", label: "写想法", Icon: PenLine },
  { key: "excerpt", label: "存摘抄", Icon: Quote },
  { key: "all", label: "全部", Icon: StickyNote },
];

function noteBook(note) {
  return cleanBook(note?.book) || "未归类";
}

function noteDate(note) {
  const created = formatShanghai(note?.created_at, "M月d日");
  if (created) return created;
  const day = String(note?.day || "").trim();
  const match = day.match(/^\d{4}-(\d{2})-(\d{2})$/);
  return match ? `${Number(match[1])}月${Number(match[2])}日` : day;
}

function formatCommentTime(value) {
  const formatted = formatShanghai(value, "M月d日 HH:mm");
  if (formatted) return formatted;
  return String(value || "").slice(5, 16);
}

async function requestThoughtFeedback(book, thought) {
  const result = await httpRequest("/api/buddies/reading/thought/respond", {
    method: "POST",
    body: { book, thought },
  });
  const response = sanitizeExcerptReply(result?.response);
  return { response: hasReadingReply(response) ? response : null, source: result?.source || "ai" };
}

async function requestExcerptFeedback(book, quote, page = "") {
  const result = await httpRequest("/api/buddies/reading/excerpt/respond", {
    method: "POST",
    body: { book, quote, page, thought: "" },
  });
  const response = sanitizeExcerptReply(result?.response);
  return { response: hasReadingReply(response) ? response : null, source: result?.source || "ai" };
}

function NoteComments({ note, index, tint, draft, onDraft, onComment, onReview, commenting, reviewing }) {
  const comments = Array.isArray(note.comments) ? note.comments.filter((item) => item && item.text) : [];
  const accent = tint?.[2] || "#5b4a76";
  return (
    <div className="mt-3 border-t border-stone-100 pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-500">
          <MessageCircle className="h-3 w-3" style={{ color: accent }} /> 再次评论与回顾
          {comments.length > 0 && <span className="text-stone-400">· {comments.length}</span>}
        </div>
        <button
          type="button"
          onClick={() => onReview(note, index)}
          disabled={reviewing}
          className="inline-flex items-center gap-1 rounded-full border border-[#ddd3e8] bg-[#fbf9fd] px-2.5 py-1 text-[9.5px] font-medium text-[#5b4a76] transition-colors hover:bg-white disabled:opacity-50"
        >
          {reviewing ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <RefreshCw className="h-2.5 w-2.5" />}
          {reviewing ? "搭子正在回顾…" : "请搭子一起回顾"}
        </button>
      </div>
      {comments.length === 0 ? (
        <p className="mt-2 text-[10px] leading-relaxed text-stone-400">
          还没有评论。重读这条笔记时，写下此刻的新想法，或请搭子陪你回顾一次。
        </p>
      ) : (
        <div className="mt-2 space-y-1.5">
          {comments.map((comment, commentIndex) => {
            const isBuddy = comment.role === "buddy";
            return (
              <div
                key={comment.id || `${comment.at || ""}-${commentIndex}`}
                className={cn(
                  "rounded-xl px-2.5 py-2",
                  isBuddy ? "border border-[#e9e0f2] bg-[#fbf8fe]" : "bg-[#FAF9F7]"
                )}
              >
                <div className="flex items-center justify-between gap-2 text-[8px] text-stone-400">
                  <span className={cn("font-medium", isBuddy ? "text-[#5b4a76]" : "text-stone-500")}>
                    {isBuddy ? (comment.kind === "review" ? "读书搭子 · 回顾" : "读书搭子") : "我"}
                  </span>
                  <span>{formatCommentTime(comment.at)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-stone-600">{comment.text}</p>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-2 flex items-end gap-1.5">
        <div className="relative min-w-0 flex-1">
          <input
            value={draft}
            onChange={(event) => onDraft(event.target.value.slice(0, 600))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onComment(note, index);
              }
            }}
            placeholder="再写一句评论或重读时的想法…"
            disabled={commenting}
            className="min-h-[40px] w-full rounded-full border border-stone-200 bg-white pl-3 pr-11 text-[11px] text-stone-700 placeholder:text-stone-400 focus:border-[#b7a6cc] focus:outline-none disabled:opacity-60"
          />
          <VoiceInputButton
            iconOnly
            onText={(spoken) => onDraft(appendVoiceText(draft, spoken, 600))}
            disabled={commenting}
            size="md"
            labels={{ idle: "语音输入评论", recording: "停止录音", transcribing: "识别中…" }}
            className="absolute right-1 top-1/2 -translate-y-1/2"
          />
        </div>
        <button
          type="button"
          onClick={() => onComment(note, index)}
          disabled={!String(draft || "").trim() || commenting}
          className="inline-flex h-[40px] shrink-0 items-center gap-1 rounded-full px-3 text-[10px] font-medium text-white transition-transform active:scale-95 disabled:opacity-40"
          style={{ background: accent }}
        >
          {commenting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} 评论
        </button>
      </div>
    </div>
  );
}

function ReadingNoteCard({
  note,
  index,
  tint,
  commentDraft,
  onDraftChange,
  onComment,
  onReview,
  onRemove,
  onRefreshReply,
  commenting,
  reviewing,
  refreshing,
}) {
  const category = classifyReadingNote(note);
  const label = readingNoteTypeLabel(note);
  const text = String(note.text || "").trim();
  const quote = String(note.quote || "").trim();
  const reply = String(note.reply || "").trim();
  const question = String(note.question || "").trim();
  const aiReply = note.ai_reply && typeof note.ai_reply === "object" ? sanitizeExcerptReply(note.ai_reply) : null;
  const hasAiReply = aiReply && (aiReply.reply || aiReply.summary || aiReply.book_lens || aiReply.deeper_lens || aiReply.personal_link || aiReply.question);
  const accent = tint?.[2] || "#5b4a76";
  const isExcerpt = category === "excerpt";
  const showLegacyBody = isExcerpt && text && text !== quote;
  const dateLabel = noteDate(note);
  const canRespond = Boolean(isExcerpt ? (quote || text) : text);
  const refreshButton = canRespond ? (
    <button
      type="button"
      onClick={() => onRefreshReply?.(note, index)}
      disabled={refreshing}
      title={`结合《${noteBook(note)}》的实际内容重新回应`}
      className="inline-flex items-center gap-1 rounded-full border border-[#ddd3e8] bg-white/80 px-2 py-0.5 text-[9px] font-normal text-[#5b4a76] transition-colors hover:bg-white disabled:opacity-50"
    >
      {refreshing ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <RefreshCw className="h-2.5 w-2.5" />}
      {refreshing ? "重新读这本书…" : "重新回应"}
    </button>
  ) : null;

  return (
    <article
      className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_1px_3px_rgba(28,25,23,0.04)] transition-colors hover:border-[#d9cde5]"
    >
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: accent }} />
      <div className="p-3.5 pl-4 sm:p-4 sm:pl-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-medium"
              style={{ backgroundColor: `${tint?.[1] || "#786491"}22`, color: accent }}
            >
              {isExcerpt ? <Quote className="h-2.5 w-2.5" /> : note.kind === "deep_dialogue" || note.source === "deep_dialogue" ? <BookOpen className="h-2.5 w-2.5" /> : <PenLine className="h-2.5 w-2.5" />}
              {label}
            </span>
            <span className="truncate text-[10.5px] text-stone-400">《{noteBook(note)}》</span>
            {dateLabel && <span className="text-[9.5px] text-stone-300">· {dateLabel}</span>}
          </div>
          <button
            type="button"
            onClick={() => onRemove(index)}
            aria-label="删除这条读书笔记"
            title="删除笔记"
            className="-mr-1 -mt-1 shrink-0 rounded-full p-1.5 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {isExcerpt ? (
          <>
            {note.image_url && (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-stone-100 bg-stone-50">
                <img
                  src={note.image_url}
                  alt={note.attachment_name || "书页照片"}
                  className="max-h-72 w-full object-contain"
                />
                <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/45 px-1.5 py-0.5 text-[8px] text-white backdrop-blur">
                  <Camera className="h-2.5 w-2.5" /> 书页照片
                </span>
              </div>
            )}
            {showLegacyBody && (
              <p className="mt-3 whitespace-pre-wrap text-[12px] leading-relaxed text-stone-600">{text}</p>
            )}
            {quote && (
              <blockquote
                className="relative mt-3 rounded-r-xl border-l-[3px] bg-[#FAF9F7] py-2.5 pl-3.5 pr-3"
                style={{ borderColor: accent }}
              >
                <Quote className="absolute right-2.5 top-2 h-4 w-4 opacity-15" style={{ color: accent }} />
                <p className="whitespace-pre-wrap pr-4 text-[13.5px] leading-[1.85] text-stone-700">{quote}</p>
                {note.page && (
                  <footer className="mt-1.5 text-[9px] text-stone-400">摘自《{noteBook(note)}》第 {note.page} 页</footer>
                )}
              </blockquote>
            )}
          </>
        ) : (
          <>
            {note.image_url && (
              <img
                src={note.image_url}
                alt={note.attachment_name || "书页图片"}
                className="mt-3 max-h-72 w-full rounded-xl border border-stone-100 bg-stone-50 object-contain"
              />
            )}
            {text && <p className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-[1.85] text-stone-800">{text}</p>}
            {quote && quote !== text && (
              <blockquote className="mt-2.5 rounded-r-lg border-l-2 bg-[#FAF9F7] py-2 pl-3 pr-3" style={{ borderColor: tint?.[1] || "#786491" }}>
                <p className="whitespace-pre-wrap text-[11.5px] leading-relaxed text-stone-500">{quote}</p>
              </blockquote>
            )}
          </>
        )}

        {/* 搭子回应：新版是连贯成段的真实内容；旧笔记的五段式回应仍兼容展示 */}
        {hasAiReply ? (
          <div className="mt-3 overflow-hidden rounded-2xl border border-[#e8dff0] bg-[linear-gradient(160deg,#fcfaff_0%,#f8f4fb_100%)]">
            <div className="flex items-center gap-1.5 border-b border-[#eee6f4] px-3 py-2 text-[10px] font-semibold text-[#5b4a76]">
              <Sparkles className="h-3.5 w-3.5" /> 搭子的回应
              <span className="ml-auto flex items-center">{refreshButton}</span>
            </div>
            <div className="space-y-2.5 px-3 py-3">
              {aiReply.reply ? (
                <div className="space-y-2">
                  {aiReply.reply.split(/\n{2,}/).map((paragraph, pIndex) => (
                    <p key={pIndex} className="whitespace-pre-wrap text-[12px] leading-[1.9] text-stone-700">{paragraph}</p>
                  ))}
                </div>
              ) : (
                <>
                  {aiReply.summary && (
                    <p className="text-[11.5px] font-medium leading-relaxed text-stone-700">{aiReply.summary}</p>
                  )}
                  {aiReply.book_lens && (
                    <div>
                      <div className="text-[9px] font-medium tracking-wider text-[#786491]">
                        {isExcerpt ? "站在书的角度" : "书会怎样回应"}
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-[11.5px] leading-[1.8] text-stone-600">{aiReply.book_lens}</p>
                    </div>
                  )}
                  {aiReply.deeper_lens && (
                    <div>
                      <div className="text-[9px] font-medium tracking-wider text-[#786491]">
                        {isExcerpt ? "再往更高维度想" : "再往高处想"}
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-[11.5px] leading-[1.8] text-stone-600">{aiReply.deeper_lens}</p>
                    </div>
                  )}
                  {aiReply.personal_link && (
                    <div className="rounded-xl bg-white/80 px-2.5 py-2">
                      <div className="text-[9px] font-medium tracking-wider text-[#5b4a76]">与你此刻的连接</div>
                      <p className="mt-0.5 whitespace-pre-wrap text-[11.5px] leading-[1.8] text-stone-600">{aiReply.personal_link}</p>
                    </div>
                  )}
                </>
              )}
              {aiReply.question && (
                <p className="border-t border-[#eee6f4] pt-2 text-[10.5px] leading-relaxed text-stone-500">
                  留给你的问题 · {aiReply.question}
                </p>
              )}
            </div>
          </div>
        ) : reply ? (
          <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7]/80 px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-[10px] font-medium" style={{ color: accent }}>
              <Sparkles className="h-3 w-3" /> 搭子的共读回应
              <span className="ml-auto">{refreshButton}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-[12px] leading-[1.8] text-stone-600">{reply}</p>
            {question && (
              <p className="mt-2 border-t border-stone-200/70 pt-1.5 text-[10.5px] leading-relaxed text-stone-400">
                继续想想 · {question}
              </p>
            )}
          </div>
        ) : canRespond ? (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#ddd3e8] bg-[#fbf9fd] px-3 py-2 text-[10px] text-stone-500">
            <span>还没有搭子的回应，请它结合《{noteBook(note)}》来读一读。</span>
            <button
              type="button"
              onClick={() => onRefreshReply?.(note, index)}
              disabled={refreshing}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#ddd3e8] bg-white px-2.5 py-1 text-[10px] font-medium text-[#5b4a76] transition-colors hover:bg-[#faf7fd] disabled:opacity-50"
            >
              {refreshing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {refreshing ? "正在读这本书…" : "请搭子回应"}
            </button>
          </div>
        ) : null}

        <NoteComments
          note={note}
          index={index}
          tint={tint}
          draft={commentDraft}
          onDraft={(value) => onDraftChange(index, value)}
          onComment={onComment}
          onReview={onReview}
          commenting={commenting}
          reviewing={reviewing}
        />
      </div>
    </article>
  );
}

function BookSelect({ value, options, onChange, disabled = false, id }) {
  const generatedId = useId();
  const listId = `${id || "reading-book"}-${generatedId}`;
  const opts = options.includes(value) ? options : [value, ...options].filter(Boolean);
  return (
    <>
      <div className="relative w-[148px] max-w-full">
        <input
          id={id}
          list={listId}
          value={value}
          onChange={(event) => onChange(cleanBook(event.target.value) || event.target.value.slice(0, 40))}
          disabled={disabled}
          maxLength={40}
          placeholder="书名（可输入或选择）"
          className="min-h-[40px] w-full rounded-xl border border-stone-200 bg-white pl-2.5 pr-11 text-[11px] text-stone-700 placeholder:text-stone-400 outline-none focus:border-[#b7a6cc] disabled:opacity-60"
        />
        <VoiceInputButton
          iconOnly
          onText={(spoken) => onChange(cleanBook(spoken) || String(spoken || "").slice(0, 40))}
          disabled={disabled}
          size="md"
          labels={{ idle: "语音输入书名", recording: "停止录音", transcribing: "识别中…" }}
          className="absolute right-1 top-1/2 -translate-y-1/2"
        />
      </div>
      <datalist id={listId}>
        {opts.map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>
    </>
  );
}

/** 读书笔记：写想法（灵感速记）+ 存摘抄（拍照 / 写明页面）→ AI 专业回应 → 评论与回顾。 */
export default function ReadingNotes({ tint }) {
  const { state, patch } = useBuddyState("reading");
  const queryClient = useQueryClient();
  const accent = tint?.[2] || "#5b4a76";
  const [tab, setTab] = useState("thought");
  const [activeBook, setActiveBook] = useState("__all");

  const rawNotes = Array.isArray(state.notes) ? state.notes : [];
  const entries = useMemo(() => rawNotes
    .map((note, index) => ({ note, index }))
    .filter(({ note }) => note && typeof note === "object")
    .reverse(), [rawNotes]);
  const categoryCounts = useMemo(() => {
    const counts = { thought: 0, excerpt: 0, all: entries.length };
    entries.forEach(({ note }) => {
      counts[classifyReadingNote(note)] += 1;
    });
    return counts;
  }, [entries]);
  const tabEntries = useMemo(() => (
    tab === "all" ? entries : entries.filter(({ note }) => classifyReadingNote(note) === tab)
  ), [entries, tab]);
  const bookCounts = useMemo(() => {
    const map = new Map();
    tabEntries.forEach(({ note }) => {
      const title = noteBook(note);
      map.set(title, (map.get(title) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [tabEntries]);
  const filterBook = activeBook === "__all" || bookCounts.has(activeBook) ? activeBook : "__all";
  const visibleEntries = filterBook === "__all"
    ? tabEntries
    : tabEntries.filter(({ note }) => noteBook(note) === filterBook);

  const bookOptions = useMemo(() => {
    const list = [];
    const add = (value) => {
      const title = cleanBook(value);
      if (title && !list.includes(title)) list.push(title);
    };
    readingInProgressBooks(state).forEach(add);
    (Array.isArray(state.shelf_want) ? state.shelf_want : []).forEach(add);
    (Array.isArray(state.shelf_done) ? state.shelf_done : []).forEach((item) => add(item?.title || item));
    add(state.current_book);
    if (list.length === 0) list.push("在读的书");
    return list.slice(0, 40);
  }, [state]);

  const [formBook, setFormBook] = useState(() => bookOptions[0] || "在读的书");
  const formBookTouchedRef = useRef(false);
  const updateFormBook = (value) => {
    formBookTouchedRef.current = true;
    setFormBook(value);
  };
  // 搭子档案异步到达后，默认选中当前在读的第一本书；用户手动选过/输入过就不再覆盖。
  useEffect(() => {
    if (formBookTouchedRef.current) return;
    if (bookOptions[0] && bookOptions[0] !== formBook) setFormBook(bookOptions[0]);
  }, [bookOptions, formBook]);
  const effectiveFormBook = cleanBook(formBook) || bookOptions[0] || "在读的书";

  const latestState = () => {
    const latestMine = queryClient.getQueryData(["buddies", "mine"]);
    return latestMine?.buddies?.reading?.state || state;
  };

  const syncNoteToJournal = ({ title, content, scene, extraTags = [] }) => {
    base44.entities.Note.create({
      title: `${title} · 《${effectiveFormBook}》`,
      content,
      source_type: "buddy_reading",
      tags: ["读书笔记", "心签", ...extraTags],
      metadata: {
        _extraFields: {
          source_buddy: "reading",
          source_buddy_name: "读书搭子",
          source_scene: `${scene} · 《${effectiveFormBook}》`,
        },
      },
    }).catch(() => {});
  };

  /* ---------- 写想法 ---------- */
  const [thoughtText, setThoughtText] = useState("");
  const [savingThought, setSavingThought] = useState(false);

  const saveThought = async () => {
    const content = thoughtText.trim();
    if (!content || savingThought) return;
    setSavingThought(true);
    let response = null;
    try {
      const result = await requestThoughtFeedback(effectiveFormBook, content);
      response = result.response;
    } catch (_error) {
      response = null;
    }
    const reply = response ? composeThoughtFeedbackText(response) : "";
    try {
      const result = buildReadingNoteAddPatch(
        latestState(),
        {
          text: content,
          book: effectiveFormBook,
          day: todayKey(),
          kind: "thought",
          source: "quick_thought",
          ...(reply ? { reply, ai_reply: response } : {}),
        },
        todayKey()
      );
      if (!result) {
        toast.info("这条想法已经记在笔记里了");
        return;
      }
      patch(result.patch);
      syncNoteToJournal({
        title: "写想法",
        content: reply ? `${content}\n\n${reply}` : content,
        scene: "读书笔记 · 写想法",
        extraTags: ["写想法"],
      });
      setThoughtText("");
      setTab("thought");
      setActiveBook("__all");
      toast.success(response
        ? "想法已存入，搭子也写下了回应"
        : "想法已存入；搭子刚才没连上，之后可在笔记里点「请搭子回应」");
    } finally {
      setSavingThought(false);
    }
  };

  /* ---------- 存摘抄 ---------- */
  const [excerptMode, setExcerptMode] = useState("manual");
  const [quote, setQuote] = useState("");
  const [excerptPage, setExcerptPage] = useState("");
  const [excerptImage, setExcerptImage] = useState(null);
  const [excerptBusy, setExcerptBusy] = useState("");
  const [excerptError, setExcerptError] = useState("");
  const [excerptNotice, setExcerptNotice] = useState("");
  const fileRef = useRef(null);

  const handlePhotoFile = async (file) => {
    if (!file || excerptBusy) return;
    if (file.size > 20 * 1024 * 1024) {
      setExcerptError("照片不能超过 20MB，可以用手机压缩后再试。");
      return;
    }
    setExcerptError("");
    setExcerptNotice("");
    try {
      setExcerptBusy("upload");
      const form = new FormData();
      form.append("file", file);
      const uploaded = await httpRequest("/api/uploads", { method: "POST", body: form });
      setExcerptImage({ url: uploaded.file_url, name: uploaded.file_name || file.name, type: uploaded.file_type || file.type || "" });
      setExcerptBusy("extract");
      const extracted = await httpRequest("/api/buddies/reading/excerpt/extract", {
        method: "POST",
        body: {
          attachment: {
            url: uploaded.file_url,
            name: uploaded.file_name || file.name,
            type: uploaded.file_type || file.type || "",
          },
        },
      });
      const recognized = String(extracted?.text || "").trim();
      if (recognized) {
        setQuote(recognized.slice(0, 2500));
        if (extracted?.page && !excerptPage.trim()) setExcerptPage(String(extracted.page).slice(0, 20));
        if (extracted?.book) updateFormBook(cleanBook(extracted.book));
        setExcerptNotice(`已从书页识别出 ${recognized.length} 字，可以直接校对或补充后再存入摘抄。`);
        toast.success("书页文字已识别，校对后就能存摘抄");
      } else {
        setExcerptError("没有从照片里识别出清晰文字，可以重拍一张更清晰的书页，或直接写下摘抄内容。");
      }
    } catch (error) {
      setExcerptError(error?.data?.message || error?.message || "书页识别没成功，可以重拍或直接手动写下摘抄。");
    } finally {
      setExcerptBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submitExcerpt = async () => {
    const content = quote.trim();
    if (content.length < 2) {
      setExcerptError("摘抄内容至少需要几个字。");
      return;
    }
    if (excerptBusy) return;
    setExcerptError("");
    setExcerptBusy("respond");
    let response = null;
    try {
      const result = await requestExcerptFeedback(effectiveFormBook, content, excerptPage.trim());
      response = result.response;
    } catch (_error) {
      response = null;
    }
    const reply = response ? composeExcerptReplyText(response) : "";
    try {
      const result = buildReadingNoteAddPatch(
        latestState(),
        {
          text: content,
          quote: content,
          book: effectiveFormBook,
          page: excerptPage.trim(),
          kind: "excerpt",
          source: excerptMode === "photo" ? "excerpt_photo" : "excerpt_manual",
          image_url: excerptMode === "photo" && excerptImage?.url ? excerptImage.url : "",
          attachment_name: excerptMode === "photo" && excerptImage?.name ? excerptImage.name : "",
          ...(reply ? { reply, ai_reply: response } : {}),
          day: todayKey(),
        },
        todayKey()
      );
      if (!result) {
        toast.info("这条摘抄已经存过了");
      } else {
        patch(result.patch);
        syncNoteToJournal({
          title: "存摘抄",
          content: reply ? `${content}\n\n${reply}` : content,
          scene: "读书笔记 · 存摘抄",
          extraTags: ["存摘抄"],
        });
        toast.success(response
          ? "摘抄已存入，搭子也写下了回应"
          : "摘抄已存入；搭子刚才没连上，之后可在笔记里点「请搭子回应」");
      }
      setQuote("");
      setExcerptPage("");
      setExcerptImage(null);
      setExcerptNotice("");
      setExcerptError("");
      setTab("excerpt");
      setActiveBook("__all");
    } finally {
      setExcerptBusy("");
    }
  };

  /* ---------- 评论 / 回顾 ---------- */
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentingIndex, setCommentingIndex] = useState(null);
  const [reviewingIndex, setReviewingIndex] = useState(null);
  const [replyingIndex, setReplyingIndex] = useState(null);

  const addComment = (note, index) => {
    const text = String(commentDrafts[index] || "").trim();
    if (!text || commentingIndex != null) return;
    const result = buildNoteCommentPatch(latestState(), index, {
      role: "user",
      text,
      at: new Date().toISOString(),
    });
    setCommentingIndex(index);
    try {
      if (!result) {
        toast.info("评论没有保存成功，再试一次");
        return;
      }
      patch(result.patch);
      setCommentDrafts((current) => ({ ...current, [index]: "" }));
    } finally {
      setCommentingIndex(null);
    }
  };

  const reviewNote = async (note, index) => {
    if (reviewingIndex != null) return;
    setReviewingIndex(index);
    try {
      const result = await httpRequest("/api/buddies/reading/notes/review", {
        method: "POST",
        body: {
          note: {
            book: noteBook(note),
            kind: String(note.kind || ""),
            source: String(note.source || ""),
            text: String(note.text || "").slice(0, 2500),
            quote: String(note.quote || "").slice(0, 2500),
            page: String(note.page || "").slice(0, 20),
            reply: String(note.reply || "").slice(0, 3000),
            comments: (Array.isArray(note.comments) ? note.comments : [])
              .filter((item) => item?.text)
              .slice(-10)
              .map((item) => ({ role: item.role === "buddy" ? "buddy" : "user", text: String(item.text).slice(0, 600) })),
          },
        },
      });
      const response = sanitizeNoteReview(result);
      if (!response.reply) {
        toast.info("搭子这次没接上，稍后再试一次");
        return;
      }
      const commentText = [response.reply, response.question ? `留给你的问题：${response.question}` : ""].filter(Boolean).join("\n");
      const patchResult = buildNoteCommentPatch(latestState(), index, {
        role: "buddy",
        kind: "review",
        text: commentText,
        at: new Date().toISOString(),
      });
      if (patchResult) {
        patch(patchResult.patch);
        toast.success("搭子写了一段回顾");
      }
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "搭子暂时没连上，稍后再试");
    } finally {
      setReviewingIndex(null);
    }
  };

  const refreshReply = async (note, index) => {
    if (replyingIndex != null) return;
    setReplyingIndex(index);
    try {
      const book = noteBook(note);
      const isExcerpt = classifyReadingNote(note) === "excerpt";
      const result = isExcerpt
        ? await requestExcerptFeedback(book, String(note.quote || note.text || "").slice(0, 2500), String(note.page || "").slice(0, 20))
        : await requestThoughtFeedback(book, String(note.text || "").slice(0, 1200));
      if (!result.response) {
        toast.info("搭子这次没接上，稍后再试一次");
        return;
      }
      const reply = isExcerpt ? composeExcerptReplyText(result.response) : composeThoughtFeedbackText(result.response);
      const patchResult = buildNoteReplyPatch(latestState(), index, { reply, ai_reply: result.response });
      if (!patchResult) return;
      patch(patchResult.patch);
      toast.success("搭子重新写了回应");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "搭子暂时没连上，稍后再试");
    } finally {
      setReplyingIndex(null);
    }
  };

  const removeNote = (index) => {
    if (!window.confirm("删除这条读书笔记？删除后无法恢复。")) return;
    const nextPatch = buildNoteRemovePatch(latestState(), index);
    if (!nextPatch) return;
    patch(nextPatch);
    toast.success("已删除这条笔记");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <h2 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-stone-900">
            <BookMarked className="h-4 w-4" style={{ color: accent }} /> 读书笔记
          </h2>
          <p className="mt-0.5 text-[11px] text-stone-400">
            {entries.length > 0
              ? `写想法 ${categoryCounts.thought} 条 · 存摘抄 ${categoryCounts.excerpt} 条`
              : "把读书时的灵感与摘抄留在这里"}
          </p>
        </div>
        <div className="flex rounded-full border border-[#e7e0ec] bg-white p-0.5">
          {TABS.map((item) => {
            const active = tab === item.key;
            const Icon = item.Icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setActiveBook("__all");
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[10.5px] transition-colors sm:px-3",
                  active ? "font-medium text-white shadow-sm" : "text-stone-500 hover:text-stone-700"
                )}
                style={active ? { background: accent } : undefined}
              >
                <Icon className="h-3 w-3" /> {item.label}
                <span className={cn("text-[8.5px]", active ? "text-white/70" : "text-stone-400")}>{categoryCounts[item.key]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 写想法 */}
      {tab === "thought" && (
        <section className="relative overflow-hidden rounded-2xl border border-[#e7e0ec] bg-[linear-gradient(150deg,#fbf9fd_0%,#f6f1f9_65%,#fbf6f0_100%)] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-white text-[#5b4a76] shadow-sm">
                <PenLine className="h-3.5 w-3.5" />
              </span>
              <div>
                <div className="text-[12px] font-semibold text-stone-800">写想法</div>
                <div className="text-[9px] text-stone-400">灵感瞬间先记下来，可以打字或点语音说，存入后会得到搭子的回应</div>
              </div>
            </div>
            <BookSelect value={effectiveFormBook} options={bookOptions} onChange={updateFormBook} disabled={savingThought} />
          </div>
          <textarea
            value={thoughtText}
            onChange={(event) => setThoughtText(event.target.value.slice(0, 1200))}
            rows={3}
            placeholder="例如：这里说的“记忆的容器”让我想到外婆家的院子……"
            className="mt-2.5 w-full resize-none rounded-xl border border-[#e2d9ea] bg-white/90 px-3 py-2.5 text-[12.5px] leading-relaxed text-stone-800 placeholder:text-stone-400 focus:border-[#b7a6cc] focus:bg-white focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <VoiceInputButton
                onText={(spoken) => setThoughtText((current) => appendVoiceText(current, spoken, 1200))}
                disabled={savingThought}
                size="md"
                labels={{ idle: "语音记录", recording: "停止录音", transcribing: "识别中…" }}
                className="border-[#d9cbe8] bg-white text-[#5b4a76] hover:border-[#b7a6cc] hover:text-[#4b3b62]"
              />
              <span className="truncate text-[9px] text-stone-400">{thoughtText.length}/1200</span>
            </div>
            <button
              type="button"
              onClick={saveThought}
              disabled={!thoughtText.trim() || savingThought}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-medium text-white transition-transform active:scale-95 disabled:opacity-40"
              style={{ background: accent }}
            >
              {savingThought ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <StickyNote className="h-3.5 w-3.5" />}
              {savingThought ? "搭子正在读你的想法…" : "存进想法"}
            </button>
          </div>
        </section>
      )}

      {/* 存摘抄 */}
      {tab === "excerpt" && (
        <section className="relative overflow-hidden rounded-2xl border border-[#e7e0ec] bg-[linear-gradient(150deg,#fbf9fd_0%,#f5eff8_65%,#fbf6f0_100%)] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-white text-[#5b4a76] shadow-sm">
                <Quote className="h-3.5 w-3.5" />
              </span>
              <div>
                <div className="text-[12px] font-semibold text-stone-800">写笔记 · 存摘抄</div>
                <div className="text-[9px] text-stone-400">拍照识别书页、语音或手写记录页面；存入后会得到搭子的专业回应</div>
              </div>
            </div>
            <div className="flex rounded-full border border-[#e7e0ec] bg-white p-0.5">
              {[
                { key: "photo", label: "拍照识别", Icon: Camera },
                { key: "manual", label: "写明页面", Icon: PenLine },
              ].map((item) => {
                const active = excerptMode === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => { setExcerptMode(item.key); setExcerptError(""); }}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] transition-colors",
                      active ? "font-medium text-white" : "text-stone-500 hover:text-stone-700"
                    )}
                    style={active ? { background: accent } : undefined}
                  >
                    <item.Icon className="h-3 w-3" /> {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[9px] text-stone-400">书名</span>
              <BookSelect value={effectiveFormBook} options={bookOptions} onChange={updateFormBook} disabled={Boolean(excerptBusy)} />
            </label>
            <label className="flex w-[96px] shrink-0 flex-col gap-1">
              <span className="text-[9px] text-stone-400">页码（可选）</span>
              <input
                value={excerptPage}
                onChange={(event) => setExcerptPage(event.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                inputMode="numeric"
                placeholder="如 52"
                disabled={Boolean(excerptBusy)}
                className="min-h-[34px] w-full rounded-xl border border-stone-200 bg-white px-2.5 text-[11px] text-stone-700 placeholder:text-stone-400 focus:border-[#b7a6cc] focus:outline-none"
              />
            </label>
          </div>

          {excerptMode === "photo" && (
            <div className="mt-2.5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) handlePhotoFile(file);
                }}
              />
              {excerptImage ? (
                <div className="relative overflow-hidden rounded-xl border border-[#e2d9ea] bg-white">
                  <img src={excerptImage.url} alt={excerptImage.name || "书页照片"} className="max-h-48 w-full object-contain" />
                  <button
                    type="button"
                    onClick={() => { setExcerptImage(null); setExcerptNotice(""); }}
                    disabled={Boolean(excerptBusy)}
                    aria-label="移除书页照片"
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  {excerptBusy === "extract" && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-[10px] text-stone-600 backdrop-blur-[1px]">
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> 正在识别书页上的文字…
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={Boolean(excerptBusy)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#cdbcdc] bg-white/75 px-3 py-4 text-[11px] text-stone-600 transition-colors hover:border-[#b7a6cc] hover:bg-white disabled:opacity-50"
                >
                  {excerptBusy === "upload" ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> 正在上传书页照片…</>
                  ) : (
                    <><Camera className="h-4 w-4" style={{ color: accent }} /> 拍照或选择一张书页照片</>
                  )}
                </button>
              )}
              <p className="mt-1.5 text-[9px] leading-relaxed text-stone-400">
                拍下想留下的那一段书页，系统会识别出文字填到下方，你可以先校对再存入。
              </p>
            </div>
          )}

          <div className="mt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] text-stone-400">
                {excerptMode === "photo" ? "识别出的摘抄文字（可校对）" : "写明书的页面内容"}
              </span>
              {excerptNotice && <span className="truncate text-[9px] text-[#5b4a76]">{excerptNotice}</span>}
            </div>
            <textarea
              value={quote}
              onChange={(event) => setQuote(event.target.value.slice(0, 2500))}
              rows={excerptMode === "photo" ? 4 : 3}
              placeholder={excerptMode === "photo"
                ? "拍照识别后文字会出现在这里；也可以直接在这里补充或修正…"
                : "把书页上的文字写在这里，或直接粘贴你想留下的那段话…"}
              disabled={Boolean(excerptBusy)}
              className="mt-1 w-full resize-none rounded-xl border border-[#e2d9ea] bg-white/90 px-3 py-2.5 text-[12.5px] leading-[1.8] text-stone-800 placeholder:text-stone-400 focus:border-[#b7a6cc] focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>

          {excerptError && (
            <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[10.5px] leading-relaxed text-rose-700">
              {excerptError}
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <VoiceInputButton
                onText={(spoken) => setQuote((current) => appendVoiceText(current, spoken, 2500))}
                disabled={Boolean(excerptBusy)}
                size="md"
                labels={{ idle: "语音记录", recording: "停止录音", transcribing: "识别中…" }}
                className="border-[#d9cbe8] bg-white text-[#5b4a76] hover:border-[#b7a6cc] hover:text-[#4b3b62]"
              />
              <span className="truncate text-[9px] text-stone-400">
                {quote.trim().length > 0 ? `${quote.trim().length}/2500` : "可以口述书页上的那段话"}
              </span>
            </div>
            <button
              type="button"
              onClick={submitExcerpt}
              disabled={Boolean(excerptBusy) || quote.trim().length < 2}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-medium text-white transition-transform active:scale-95 disabled:opacity-40"
              style={{ background: accent }}
            >
              {excerptBusy === "respond" ? (
                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> 搭子正在读这段摘抄…</>
              ) : (
                <><Sparkles className="h-3.5 w-3.5" /> 存摘抄并请搭子回应</>
              )}
            </button>
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-stone-400">
            存入后会结合这本书的实际内容与你的阅读档案，由搭子写一段具体回应。
          </p>
        </section>
      )}

      {bookCounts.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ key: "__all", label: "全部", count: tabEntries.length }, ...bookCounts.map(([title, count]) => ({ key: title, label: title, count }))].map((item) => {
            const active = filterBook === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveBook(item.key)}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-[10.5px] transition-colors",
                  active
                    ? "font-medium text-white shadow-sm"
                    : "border border-stone-200 bg-white text-stone-500 hover:border-stone-300 hover:text-stone-700"
                )}
                style={active ? { backgroundColor: accent } : undefined}
              >
                {item.key === "__all" ? "全部" : `《${item.label}》`} {item.count}
              </button>
            );
          })}
        </div>
      )}

      {entries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-200 bg-white/70 px-5 py-8 text-center">
          <span
            className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${tint?.[1] || "#786491"}1a`, color: accent }}
          >
            <StickyNote className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-stone-700">还没有读书笔记</p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-stone-400">
            在「写想法」里记下灵感瞬间，或在「存摘抄」里留下打动你的书页；对话里的深度共读也可以选择存入笔记。
          </p>
        </div>
      )}

      {entries.length > 0 && visibleEntries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-stone-200 bg-white/70 px-5 py-6 text-center text-xs text-stone-400">
          {tab === "thought" ? "这里还没有想法，写下此刻的一个念头吧。" : tab === "excerpt" ? "这里还没有摘抄，拍一页书或写下书页上的那段话吧。" : "还没有笔记"}
        </div>
      )}

      <div className="space-y-3">
        {visibleEntries.map(({ note: n, index }) => (
          <ReadingNoteCard
            key={n.id || index}
            note={n}
            index={index}
            tint={tint}
            commentDraft={commentDrafts[index] || ""}
            onDraftChange={(idx, value) => setCommentDrafts((current) => ({ ...current, [idx]: value }))}
            onComment={addComment}
            onReview={reviewNote}
            onRemove={removeNote}
            onRefreshReply={refreshReply}
            commenting={commentingIndex === index}
            reviewing={reviewingIndex === index}
            refreshing={replyingIndex === index}
          />
        ))}
      </div>
    </div>
  );
}
