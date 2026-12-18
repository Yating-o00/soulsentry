import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  Library,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { useBuddyState, todayKey } from "@/components/buddy/panels/shared";
import { VoiceInputButton, appendVoiceText } from "@/components/buddy/panels/VoiceInput";
import { buildShelfRemovePatch, cleanBook, readingInProgressBooks } from "@/lib/buddyCapturePatch";
import { classifyReadingNote, readingProgressPct } from "@/lib/readingStudio";
import BookCover from "./BookCover";

const BOOK_STATUS_LABEL = {
  reading: "在读",
  current: "当前共读",
  want: "想读",
  done: "已读完",
};

function BookTile({
  title,
  profile,
  page,
  total,
  status,
  badge,
  tint,
  onOpen,
  onQuickAction,
  quickLabel,
}) {
  const pct = readingProgressPct(page, total);
  const subtitle = status === "reading" || status === "current"
    ? page > 0
      ? `第 ${page}${total > 0 ? ` / ${total}` : ""} 页${pct > 0 ? ` · ${pct}%` : ""}`
      : "还没有记录页数"
    : status === "done"
      ? "已读完"
      : "等待翻开";
  return (
    <div className="group flex min-w-0 flex-col items-center">
      <button
        type="button"
        onClick={() => onOpen(title)}
        aria-label={`查看《${title}》详情与摘要`}
        className="relative w-full max-w-[122px] rounded-r-[7px] rounded-l-[3px] outline-none transition-transform duration-200 group-hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-[#786491]/60"
      >
        <BookCover title={title} author={profile?.author || ""} badge={badge} />
      </button>
      <button
        type="button"
        onClick={() => onOpen(title)}
        className="mt-1.5 line-clamp-2 min-h-[28px] w-full max-w-[132px] text-center text-[11px] font-medium leading-[1.35] text-stone-800 transition-colors hover:text-[#5b4a76]"
        title={title}
      >
        {title}
      </button>
      <div className="mt-0.5 text-center text-[9px] leading-relaxed text-stone-400">{subtitle}</div>
      {(status === "reading" || status === "current") && total > 0 && (
        <div className="mt-1 h-1 w-[72%] overflow-hidden rounded-full bg-white/80">
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: tint?.[2] || "#5b4a76" }} />
        </div>
      )}
      {profile?.one_line && status !== "done" && (
        <p className="mt-0.5 line-clamp-1 max-w-[132px] text-center text-[8px] leading-relaxed text-stone-400">
          {profile.one_line}
        </p>
      )}
      <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
        <button
          type="button"
          onClick={() => onOpen(title)}
          className="text-[9px] text-stone-400 underline-offset-2 transition-colors hover:text-[#5b4a76] hover:underline"
        >
          详情 · 摘要
        </button>
        {quickLabel && onQuickAction && (
          <button
            type="button"
            onClick={() => onQuickAction(title)}
            className="rounded-full px-2 py-0.5 text-[9px] font-medium text-white shadow-sm transition-transform active:scale-95"
            style={{ background: tint?.[2] || "#5b4a76" }}
          >
            {quickLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function ShelfSection({ title, subtitle, count, Icon, tint, children, emptyText, emptyIcon: EmptyIcon, footer = null }) {
  return (
    <section className="relative overflow-hidden rounded-[26px] border border-[#e7e0ec] bg-[linear-gradient(180deg,#fbf9fd_0%,#f5f0f8_100%)] p-3.5 shadow-[0_10px_30px_-26px_rgba(64,45,80,0.45)] sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/85 shadow-sm"
            style={{ color: tint?.[2] || "#5b4a76" }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <h3 className="text-[13px] font-semibold tracking-wide text-stone-800">{title}</h3>
              <span className="text-[10px] text-stone-400">{count} 本</span>
            </div>
            {subtitle && <p className="mt-0.5 truncate text-[9px] text-stone-400">{subtitle}</p>}
          </div>
        </div>
      </div>
      {count > 0 ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {children}
          </div>
          {/* 书架隔板 */}
          <div className="mt-4 h-2.5 rounded-full bg-[linear-gradient(180deg,#e4d9cc_0%,#c9b8a6_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_5px_10px_-6px_rgba(72,52,38,0.45)]" />
        </>
      ) : (
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-dashed border-[#ddd3e6] bg-white/55 px-3.5 py-4 text-[11px] leading-relaxed text-stone-400">
          {EmptyIcon && <EmptyIcon className="h-4 w-4 shrink-0 text-stone-300" />}
          <span>{emptyText}</span>
        </div>
      )}
      {footer}
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-2.5">
      <div className="h-3 w-1/3 rounded-full bg-stone-100" />
      <div className="h-2.5 w-full rounded-full bg-stone-100" />
      <div className="h-2.5 w-11/12 rounded-full bg-stone-100" />
      <div className="h-2.5 w-4/5 rounded-full bg-stone-100" />
      <div className="flex items-center gap-1.5 pt-1 text-[10px] text-stone-400">
        <Loader2 className="h-3 w-3 animate-spin" /> 正在翻开这本书，读取简介与摘要…
      </div>
    </div>
  );
}

function BookDetailModal({
  book,
  profile,
  profileLoading,
  profileError,
  notes,
  progress,
  total,
  status,
  tint,
  onClose,
  onRetryProfile,
  onContinue,
  onStartWant,
  onFinish,
  onRemove,
}) {
  if (!book) return null;
  const accent = tint?.[2] || "#5b4a76";
  const pct = readingProgressPct(progress, total);
  const bookNotes = notes
    .filter((note) => cleanBook(note?.book) === cleanBook(book))
    .map((note, index) => ({ note, index }))
    .reverse();
  const recentNotes = bookNotes.slice(0, 3);
  const isReading = status === "reading" || status === "current";
  const isWant = status === "want";
  const isDone = status === "done";
  const profileReady = profile && profile.known !== false;
  const fallbackOnly = profile && profile.known === false;

  return (
    <div
      className="fixed inset-0 z-[96] flex items-end justify-center bg-[#231b2c]/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative shrink-0 overflow-hidden rounded-b-[24px] bg-[linear-gradient(135deg,#f5eff9_0%,#efe6f4_60%,#f7f0ea_100%)] px-4 pb-4 pt-4 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭书籍详情"
            className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/75 text-stone-500 shadow-sm backdrop-blur transition-colors hover:text-stone-800"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3.5 pr-8">
            <div className="w-[74px] shrink-0 sm:w-[86px]">
              <BookCover title={book} author={profile?.author || ""} badge={BOOK_STATUS_LABEL[status] || ""} size="sm" />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-[9px] font-medium" style={{ color: accent }}>
                  {BOOK_STATUS_LABEL[status] || "藏书"}
                </span>
                {profile?.category && (
                  <span className="rounded-full bg-white/65 px-2 py-0.5 text-[9px] text-stone-500">{profile.category}</span>
                )}
                {profile?.author && <span className="text-[10px] text-stone-500">{profile.author}</span>}
              </div>
              <h3 className="mt-1.5 text-[17px] font-semibold leading-snug text-stone-900 sm:text-[19px]">《{book}》</h3>
              {profile?.one_line && (
                <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{profile.one_line}</p>
              )}
              {(isReading || isWant) && (
                <div className="mt-2.5">
                  {progress > 0 ? (
                    <>
                      <div className="flex items-center justify-between text-[10px] text-stone-500">
                        <span>读到第 {progress}{total > 0 ? ` / ${total}` : ""} 页</span>
                        {total > 0 && <span>{pct}%</span>}
                      </div>
                      {total > 0 && (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/80">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: accent }} />
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-[10px] text-stone-400">还没有记录阅读页数</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* 详情与摘要 */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
                <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} /> 书籍详情与摘要
              </h4>
              {profileReady && (
                <button
                  type="button"
                  onClick={onRetryProfile}
                  disabled={profileLoading}
                  className="inline-flex items-center gap-1 text-[9px] text-stone-400 transition-colors hover:text-stone-600 disabled:opacity-50"
                >
                  <RefreshCw className={profileLoading ? "h-2.5 w-2.5 animate-spin" : "h-2.5 w-2.5"} /> 重新获取
                </button>
              )}
            </div>
            <div className="mt-2 rounded-2xl border border-[#ece5f1] bg-[#fbf9fd] px-3.5 py-3">
              {profileLoading && !profile ? (
                <DetailSkeleton />
              ) : profileReady ? (
                <div className="space-y-3">
                  <p className="whitespace-pre-wrap text-[12px] leading-[1.85] text-stone-700">{profile.summary}</p>
                  {profile.themes?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.themes.map((theme) => (
                        <span key={theme} className="rounded-full bg-white px-2 py-0.5 text-[9px] text-[#5b4a76] ring-1 ring-[#e8e0ee]">
                          #{theme}
                        </span>
                      ))}
                    </div>
                  )}
                  {profile.key_ideas?.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[9px] tracking-[0.14em] text-stone-400">核心线索</div>
                      {profile.key_ideas.map((idea, index) => (
                        <div key={`${idea.title}-${index}`} className="flex gap-2 rounded-xl bg-white/80 px-2.5 py-2">
                          <span
                            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-semibold text-white"
                            style={{ background: accent }}
                          >
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-stone-700">{idea.title}</div>
                            {idea.detail && <div className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{idea.detail}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {profile.reader_fit && (
                    <p className="rounded-xl bg-white/70 px-2.5 py-2 text-[10px] leading-relaxed text-stone-500">
                      <span className="text-stone-400">适合谁读 · </span>{profile.reader_fit}
                    </p>
                  )}
                </div>
              ) : fallbackOnly ? (
                <div className="space-y-2">
                  <p className="whitespace-pre-wrap text-[12px] leading-[1.85] text-stone-600">{profile.summary}</p>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-[#fffaf0] px-2.5 py-2 text-[10px] leading-relaxed text-amber-800">
                    <span>{profileError || "这本书暂时没有读到可靠简介，可以先参考你自己的摘录与笔记。"}</span>
                    <button
                      type="button"
                      onClick={onRetryProfile}
                      disabled={profileLoading}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-1 text-[9px] font-medium text-amber-800 ring-1 ring-amber-200 disabled:opacity-50"
                    >
                      {profileLoading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <RefreshCw className="h-2.5 w-2.5" />}
                      重试
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-stone-500">
                    {profileError || "暂时没能读取这本书的简介与摘要。"}
                  </p>
                  <button
                    type="button"
                    onClick={onRetryProfile}
                    disabled={profileLoading}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50"
                    style={{ background: accent }}
                  >
                    {profileLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                    {profileLoading ? "正在读取简介…" : "获取书籍简介与摘要"}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 你的阅读 */}
          <section>
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-700">
              <BookMarked className="h-3.5 w-3.5" style={{ color: accent }} /> 你与这本书
            </h4>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
              <span className="rounded-full bg-[#f5f0f8] px-2.5 py-1">
                {isDone ? "已读完" : isReading ? `在读 · ${progress > 0 ? `第 ${progress} 页` : "未记页数"}` : "想读"}
              </span>
              <span className="rounded-full bg-[#faf5ef] px-2.5 py-1">笔记与摘抄 {bookNotes.length} 条</span>
            </div>
            {recentNotes.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {recentNotes.map(({ note, index }) => {
                  const category = classifyReadingNote(note);
                  const snippet = category === "excerpt"
                    ? String(note.quote || note.text || "").replace(/\s+/g, " ")
                    : String(note.text || "").replace(/\s+/g, " ");
                  return (
                    <div key={note.id || index} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                      <div className="text-[8px] tracking-wider text-stone-400">
                        {category === "excerpt" ? "存摘抄" : "写想法"}
                        {note.page ? ` · 第 ${note.page} 页` : ""}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-stone-600">{snippet}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-2.5 text-[10px] leading-relaxed text-stone-400">
                还没有在这本书下留下想法或摘抄。去「读书笔记」写一句，或上传一页书摘吧。
              </p>
            )}
          </section>
        </div>

        <div className="shrink-0 border-t border-stone-100 bg-white px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {isReading && status !== "current" && (
              <button
                type="button"
                onClick={() => { onContinue(book); onClose(); }}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-[11px] font-medium"
                style={{ borderColor: accent, color: accent }}
              >
                <BookOpen className="h-3.5 w-3.5" /> 继续读这本
              </button>
            )}
            {isReading && (
              <button
                type="button"
                onClick={() => { onFinish(book); onClose(); }}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-medium text-white"
                style={{ background: accent }}
              >
                <BookOpenCheck className="h-3.5 w-3.5" /> 读完了
              </button>
            )}
            {isWant && (
              <button
                type="button"
                onClick={() => { onStartWant(book); onClose(); }}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-medium text-white"
                style={{ background: accent }}
              >
                <BookOpen className="h-3.5 w-3.5" /> 开始读这本 <ArrowRight className="h-3 w-3" />
              </button>
            )}
            {isDone && (
              <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#f5f0f8] px-3 text-[11px] text-stone-500">
                <CheckCircle2 className="h-3.5 w-3.5" /> 已收入「读完」书架
              </span>
            )}
            <button
              type="button"
              onClick={() => { if (onRemove(book, status === "want" ? "want" : isDone ? "done" : "reading")) onClose(); }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-500"
              aria-label={`从书架删除《${book}》`}
              title="从书架删除"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 我的图书馆：在读 / 想读 / 读完 三层的书架式藏书，点击每一本可看详情与摘要。 */
export default function ReadingLibrary({ profile, tint }) {
  const { state, patch } = useBuddyState("reading");
  const [wantInput, setWantInput] = useState("");
  const [detailBook, setDetailBook] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [fallbackProfiles, setFallbackProfiles] = useState({});
  const loadingTitleRef = useRef("");

  const cleanTitle = (value) => cleanBook(value);
  const readingBooks = readingInProgressBooks(state);
  const current = cleanTitle(state.current_book);
  const want = (Array.isArray(state.shelf_want) ? state.shelf_want : []).map(cleanTitle).filter(Boolean);
  const doneRaw = Array.isArray(state.shelf_done) ? state.shelf_done.filter(Boolean) : [];
  const doneTitles = new Set(doneRaw.map((item) => cleanTitle(item?.title || item)).filter(Boolean));
  const doneList = doneRaw.map((item) => ({
    title: cleanTitle(item?.title || item),
    finished_at: item?.finished_at || "",
    notes: item?.notes ?? 0,
  })).filter((item) => item.title);
  const progressMap = state.reading_progress && typeof state.reading_progress === "object" ? state.reading_progress : {};
  const totalsMap = state.reading_totals && typeof state.reading_totals === "object" ? state.reading_totals : {};
  const profiles = state.book_profiles && typeof state.book_profiles === "object" && !Array.isArray(state.book_profiles)
    ? state.book_profiles
    : {};
  const notes = useMemo(() => (Array.isArray(state.notes) ? state.notes.filter((note) => note && typeof note === "object") : []), [state.notes]);
  const accent = tint?.[2] || "#5b4a76";

  const stats = useMemo(() => {
    const allTitles = new Set([...readingBooks, ...want, ...doneTitles].filter(Boolean));
    return {
      total: allTitles.size,
      reading: readingBooks.length,
      want: want.length,
      done: doneTitles.size,
      notes: notes.length,
    };
  }, [readingBooks, want, doneTitles, notes.length]);

  const profileFor = (title) => profiles[title] || null;

  const fetchBookProfile = useCallback(async (title, { force = false } = {}) => {
    const clean = cleanBook(title);
    if (!clean) return;
    if (!force && loadingTitleRef.current === clean) return;
    loadingTitleRef.current = clean;
    setDetailLoading(true);
    setDetailError("");
    try {
      const res = await httpRequest("/api/buddies/reading/book-profile", {
        method: "POST",
        body: { book: clean },
      });
      const profile = res?.profile;
      if (!profile) throw new Error("没有读到这本书的简介");
      if (res?.source === "fallback" || profile.known === false) {
        setFallbackProfiles((prev) => ({ ...prev, [clean]: { ...profile, known: false } }));
        setDetailError(
          res?.source === "fallback"
            ? "简介暂时没读到，可以稍后重试；你留下的想法与摘抄仍然可以回看。"
            : "这本书暂时没辨认出可靠简介，可以先参考你自己的笔记。"
        );
      } else {
        setFallbackProfiles((prev) => {
          const next = { ...prev };
          delete next[clean];
          return next;
        });
        patch({ book_profiles: { [clean]: profile } });
      }
    } catch (error) {
      setDetailError(error?.data?.message || error?.message || "书籍简介暂时没读到，请稍后再试");
      if (!fallbackProfiles[clean] && !profiles[clean]) {
        setFallbackProfiles((prev) => ({
          ...prev,
          [clean]: {
            title: clean,
            author: "",
            category: "",
            one_line: "简介暂时没读到",
            summary: "这本书的简介暂时没有读到。你已经留下的想法与摘抄仍然可以随时回看，稍后可以点「重新获取」。",
            themes: [],
            key_ideas: [],
            reader_fit: "",
            known: false,
          },
        }));
      }
    } finally {
      if (loadingTitleRef.current === clean) loadingTitleRef.current = "";
      setDetailLoading(false);
    }
  }, [fallbackProfiles, patch, profiles]);

  const openBook = (title) => {
    const clean = cleanBook(title);
    if (!clean) return;
    setDetailBook(clean);
    setDetailError("");
    if (!profiles[clean] && !fallbackProfiles[clean]) {
      fetchBookProfile(clean);
    }
  };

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
      shelf_want: want.filter((item) => item !== clean),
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
    if (!clean) return false;
    if (!window.confirm(`从书架删除《${clean}》？读书笔记会保留。`)) return false;
    const nextPatch = buildShelfRemovePatch(state, clean, section);
    if (!nextPatch) return false;
    patch(nextPatch);
    if (detailBook === clean) setDetailBook(null);
    toast.success(`已从书架删除《${clean}》`);
    return true;
  };

  const finishBook = (title) => {
    const clean = cleanTitle(title);
    if (!clean) return;
    const remainingReading = readingBooks.filter((item) => item !== clean);
    const notesCount = notes.filter((note) => cleanTitle(note?.book) === clean).length;
    const nextDone = doneList.some((item) => item.title === clean)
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

  const detailStatus = detailBook
    ? (readingBooks.includes(detailBook) ? (detailBook === current ? "current" : "reading") : want.includes(detailBook) ? "want" : doneTitles.has(detailBook) ? "done" : "reading")
    : null;
  const detailProfile = detailBook ? (profiles[detailBook] || fallbackProfiles[detailBook] || null) : null;

  const renderTile = (title, status) => {
    const page = Math.max(0, Number(progressMap[title] ?? progressMap[cleanTitle(title)]) || 0);
    const total = Math.max(0, Number(totalsMap[title] ?? totalsMap[cleanTitle(title)]) || 0);
    const profileData = profileFor(title);
    const isCurrent = status === "current";
    return (
      <BookTile
        key={title}
        title={title}
        profile={profileData}
        page={page}
        total={total}
        status={status}
        badge={status === "current" ? "共读中" : status === "want" ? "想读" : status === "done" ? "读完" : page > 0 ? `${readingProgressPct(page, total) || ""}${readingProgressPct(page, total) > 0 ? "%" : ""}` : ""}
        tint={tint}
        onOpen={openBook}
        quickLabel={status === "want" ? "开始读" : status === "reading" && !isCurrent ? "继续读" : ""}
        onQuickAction={status === "want" ? switchTo : status === "reading" ? continueReading : null}
      />
    );
  };

  const recommendations = profile?.answers?.genre === "商业成长"
    ? ["纳瓦尔宝典", "穷查理宝典", "原则"]
    : profile?.answers?.genre === "文学小说"
      ? ["活着", "百年孤独", "克拉拉与太阳"]
      : ["置身事内", "人类简史", "枪炮、病菌与钢铁"];

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[28px] border border-[#e3d9ec] bg-[linear-gradient(140deg,#f8f4fb_0%,#efe7f5_52%,#f3ede8_100%)] p-4 shadow-[0_14px_36px_-28px_rgba(60,42,80,0.45)] sm:p-5">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#d8c8e8]/35 blur-2xl" />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/75 px-2.5 py-1 text-[9px] tracking-[0.16em] text-[#5b4a76]">
                <Library className="h-3 w-3" /> 我的图书馆
              </div>
              <h2 className="mt-2 text-[19px] font-semibold tracking-tight text-stone-900 sm:text-[22px]">把想读的，慢慢读成自己的藏书</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                每一本书都能翻开详情与摘要；从书架留下一句想法，或摘下一段真正打动你的文字。
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                { label: "馆藏", value: stats.total, Icon: Library },
                { label: "在读", value: stats.reading, Icon: BookOpen },
                { label: "读完", value: stats.done, Icon: CheckCircle2 },
                { label: "笔记", value: stats.notes, Icon: BookMarked },
              ].map((item) => (
                <div key={item.label} className="min-w-[64px] rounded-2xl border border-white/70 bg-white/65 px-2.5 py-2 text-center backdrop-blur-sm">
                  <item.Icon className="mx-auto h-3.5 w-3.5" style={{ color: accent }} />
                  <div className="mt-1 text-[16px] font-semibold leading-none text-stone-800">{item.value}</div>
                  <div className="mt-1 text-[8px] tracking-wider text-stone-400">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <ShelfSection
        title="在读"
        subtitle="同时翻开几本也可以，点封面查看详情和摘要"
        count={readingBooks.length}
        Icon={BookOpen}
        tint={tint}
        emptyIcon={BookOpen}
        emptyText="书架还没有在读的书。从下方「想读」挑一本开始，或直接在对话里说「《书名》读到第几页」。"
      >
        {readingBooks.map((title) => renderTile(title, title === current ? "current" : "reading"))}
      </ShelfSection>

      <ShelfSection
        title="想读"
        subtitle="排队等着翻开的书"
        count={want.length}
        Icon={Clock3}
        tint={tint}
        emptyIcon={BookMarked}
        emptyText="想读队列还是空的。写下一个书名，或从下面的推荐里挑一本排上书架。"
      >
        {want.map((title) => renderTile(title, "want"))}
      </ShelfSection>

      <div className="rounded-2xl border border-[#e7e0ec] bg-white px-3 py-3">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            addWant();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <input
              value={wantInput}
              onChange={(event) => setWantInput(event.target.value)}
              placeholder="想读的书，先排进书架…"
              className="min-h-[42px] w-full rounded-full border border-[#e2d9ea] bg-[#fbf9fd] pl-4 pr-11 text-[12px] text-stone-800 placeholder:text-stone-400 focus:border-[#b7a6cc] focus:bg-white focus:outline-none"
            />
            <VoiceInputButton
              iconOnly
              onText={(spoken) => setWantInput((current) => appendVoiceText(current, spoken, 40))}
              size="md"
              labels={{ idle: "语音输入书名", recording: "停止录音", transcribing: "识别中…" }}
              className="absolute right-1 top-1/2 -translate-y-1/2"
            />
          </div>
          <button
            type="submit"
            disabled={!wantInput.trim()}
            aria-label="加入想读"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-95 disabled:opacity-40"
            style={{ background: accent }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
        {want.length === 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 px-0.5">
            <span className="text-[9px] text-stone-400">也许你会想读：</span>
            {recommendations.map((title) => (
              <button
                key={title}
                type="button"
                onClick={() => addWantTitle(title)}
                className="rounded-full border border-dashed border-[#cdbcdc] bg-[#fbf9fd] px-2.5 py-1 text-[10px] text-[#5b4a76] transition-colors hover:bg-white"
              >
                ＋《{title}》
              </button>
            ))}
          </div>
        )}
      </div>

      <ShelfSection
        title="读完"
        subtitle="已经走完一趟的书，会作为你的藏书留在这里"
        count={doneList.length}
        Icon={CheckCircle2}
        tint={tint}
        emptyIcon={CheckCircle2}
        emptyText="读完的书会收进这里。慢慢来，读到哪里都算数。"
      >
        {doneList.map((item) => renderTile(item.title, "done"))}
      </ShelfSection>

      <BookDetailModal
        book={detailBook}
        profile={detailProfile}
        profileLoading={detailLoading}
        profileError={detailError}
        notes={notes}
        progress={detailBook ? Math.max(0, Number(progressMap[detailBook]) || 0) : 0}
        total={detailBook ? Math.max(0, Number(totalsMap[detailBook]) || 0) : 0}
        status={detailStatus}
        tint={tint}
        onClose={() => setDetailBook(null)}
        onRetryProfile={() => detailBook && fetchBookProfile(detailBook, { force: true })}
        onContinue={continueReading}
        onStartWant={switchTo}
        onFinish={finishBook}
        onRemove={removeBook}
      />
    </div>
  );
}
