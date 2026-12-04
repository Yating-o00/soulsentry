import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle, BookOpen, Check, CheckCircle2, ChevronRight, Copy, ExternalLink, FileText, HelpCircle,
  Loader2, PenLine, RefreshCw, Save, Search, Sparkles, Upload, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import BuddyModuleIcon from "@/components/buddy/BuddyModuleIcon";
import { useBuddyAgent, useBuddyState } from "./shared";
import FullTextBlock from "./FullTextBlock";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_DRAFT_CHARS = 200000;
const ACCEPT = ".pdf,.doc,.docx,.wps,.wpt,.rtf,.odt,.pptx,.txt,.md,.csv,.json,.html,.htm,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.caj";

const domainOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function materialDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function segmentSentences(text) {
  if (!text) return [];
  const cleaned = String(text).replace(/\r/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const finalize = (sentence) => {
    const value = sentence.trim();
    if (!value) return "";
    if (/[。！？；.!?;]$/.test(value)) return value;
    // 短标题不硬加句号，避免「一、研究问题。」这种别扭的展示。
    if (value.length <= 30 && !/[，,、]/.test(value)) return value;
    return `${value}。`;
  };
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    try {
      const segmenter = new Intl.Segmenter("zh", { granularity: "sentence" });
      return Array.from(segmenter.segment(cleaned))
        .map((s) => finalize(s.segment))
        .filter(Boolean);
    } catch {
      // fallthrough
    }
  }
  const parts = cleaned.split(/([。！？；.!?]+)/).filter(Boolean);
  const out = [];
  for (let i = 0; i < parts.length; i += 2) {
    const body = parts[i]?.trim();
    const punct = parts[i + 1] || "";
    if (!body) continue;
    out.push(`${body}${punct || "。"}`);
  }
  if (out.length === 0) return [cleaned];
  return out;
}

function parsePaper(text) {
  const cleaned = String(text || "").replace(/\r/g, "").trim();
  if (!cleaned) return [];
  let blocks = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  // 用户在左侧编辑时通常只按一次回车：没有空行就把每个换行当作段落。
  if (blocks.length <= 1) {
    blocks = cleaned.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  }
  return blocks
    .map((block) => segmentSentences(block))
    .filter((sentences) => sentences.length > 0);
}

function sentenceKey(paragraphIndex, sentenceIndex) {
  return `${paragraphIndex}:${sentenceIndex}`;
}

/** 资料提取结果带【文件名】包装；论文正文展示时去掉，避免把长文件名当成标题。 */
function stripMaterialHeader(value) {
  return String(value || "").replace(/^【[^】]{1,300}】\s*\n?/, "");
}

function textFromParagraphs(paragraphs) {
  return paragraphs
    .map((sentences) => sentences.join(""))
    .filter(Boolean)
    .join("\n\n");
}

/**
 * 非逐句操作只需要给模型一个有代表性的节选：
 * 续写/下一节看文末，逐句补文献看开头和文末；长论文不整篇塞进提示词。
 */
function paperExcerpt(text, action) {
  const value = String(text || "");
  const max = 6000;
  if (value.length <= max) return value;
  if (action === "continue" || action === "framework") {
    return `（前文略）\n${value.slice(-max)}`;
  }
  const head = value.slice(0, 1800);
  return `${head}\n\n（中间省略）\n\n${value.slice(-(max - head.length))}`;
}

function statusMeta(status) {
  switch (status) {
    case "supported":
      return {
        label: "有依据",
        icon: CheckCircle2,
        dot: "bg-emerald-500",
        bg: "bg-emerald-50",
        text: "text-emerald-700",
        border: "border-emerald-100",
      };
    case "stuck":
      return {
        label: "待重写",
        icon: AlertCircle,
        dot: "bg-rose-500",
        bg: "bg-rose-50",
        text: "text-rose-700",
        border: "border-rose-100",
      };
    case "needs_support":
    default:
      return {
        label: "待补证据",
        icon: HelpCircle,
        dot: "bg-amber-500",
        bg: "bg-amber-50",
        text: "text-amber-700",
        border: "border-amber-100",
      };
  }
}

function SectionTitle({ children, icon: Icon }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400">
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </div>
  );
}

function dedupeRefs(refs) {
  const seen = new Set();
  return (Array.isArray(refs) ? refs : []).filter((ref) => {
    if (!ref || (!ref.title && !ref.authors && !ref.conclusion && !ref.url)) return false;
    const key = [ref.url || "", ref.title || "", ref.authors || "", ref.conclusion || ""].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sameRef(a, b) {
  if (!a || !b) return false;
  if (a.url && b.url) return a.url === b.url;
  const authorA = String(a.authors || "").toLowerCase();
  const authorB = String(b.authors || "").toLowerCase();
  if (!authorA || !authorB || authorA !== authorB) return false;
  return !a.title || !b.title || String(a.title).toLowerCase() === String(b.title).toLowerCase();
}

function RefCard({ ref, accent, compact = false, buddyId, featureId }) {
  const [fullText, setFullText] = useState("");
  const [fullTextOpen, setFullTextOpen] = useState(false);
  const [fullTextLoading, setFullTextLoading] = useState(false);
  const [fullTextError, setFullTextError] = useState("");
  const [copied, setCopied] = useState(false);
  // 旧分析/检索结果可能混入空引用；单张卡片失败不应让整页白屏。
  if (!ref || typeof ref !== "object") return null;
  const quote = String(ref.quote || "").trim();

  // 文献检索结果里的「原文」不能停在摘要：按来源链接读取正文全文。
  const loadFullText = async () => {
    if (!ref.url || !buddyId || !featureId || fullTextLoading) return;
    if (fullText) {
      setFullTextOpen((value) => !value);
      return;
    }
    setFullTextLoading(true);
    setFullTextError("");
    try {
      const data = await httpRequest(
        `/api/buddies/${buddyId}/features/${featureId}/source-text?url=${encodeURIComponent(ref.url)}`
      );
      setFullText(String(data?.source?.text || ""));
      setFullTextOpen(true);
    } catch (error) {
      setFullTextError(error?.data?.message || error?.message || "读取原文失败，可打开原文链接核对");
    } finally {
      setFullTextLoading(false);
    }
  };

  return (
    <article className={cn("rounded-xl border border-stone-100 bg-white", compact ? "p-2" : "p-2.5")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium leading-snug text-stone-800">{ref.title || "相关文献"}</p>
          <p className="mt-0.5 text-[9px] text-stone-500">
            {[ref.authors, ref.year].filter(Boolean).join(" · ") || "作者年份待核对"}
            {ref.source ? ` · ${ref.source}` : ""}
          </p>
        </div>
      </div>

      {quote ? (
        <blockquote
          className="mt-1.5 rounded-lg border-l-2 bg-[#FAF9F7] px-2 py-1.5"
          style={{ borderColor: `${accent}70` }}
        >
          <div className="flex items-center gap-1 text-[8px] text-stone-400">
            <BookOpen className="h-2.5 w-2.5" />
            原文句子{ref.quote_source ? ` · ${ref.quote_source}` : ""}
          </div>
          <p className="mt-0.5 text-[10px] leading-relaxed text-stone-700">“{quote}”</p>
        </blockquote>
      ) : (
        <p className="mt-1 text-[9px] leading-relaxed text-stone-400">
          未获取到原文完整句，可点「读取全文」或打开原文链接核对。
        </p>
      )}

      {ref.conclusion && (
        <div className="mt-1">
          {quote && <div className="text-[8px] tracking-wide text-stone-300">核心结论</div>}
          <p className="text-[10px] leading-relaxed text-stone-600">{ref.conclusion}</p>
        </div>
      )}

      {ref.url ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <a
            href={ref.url}
            target="_blank"
            rel="noreferrer"
            title={ref.url}
            className="inline-flex max-w-full items-center gap-1 text-[9px] font-medium hover:underline"
            style={{ color: accent }}
          >
            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">原文链接 · {domainOf(ref.url) || ref.url}</span>
          </a>
          {buddyId && featureId && (
            <button
              type="button"
              onClick={loadFullText}
              disabled={fullTextLoading}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-stone-200 px-1.5 py-0.5 text-[8px] text-stone-500 hover:border-stone-300 disabled:opacity-50"
            >
              {fullTextLoading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <FileText className="h-2.5 w-2.5" />}
              {fullTextLoading ? "读取中…" : fullText ? (fullTextOpen ? "收起全文" : "展开全文") : "读取全文"}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-1.5 text-[8px] text-stone-400">原文链接：未检索到，建议按标题检索原文核对。</p>
      )}

      {fullTextError && (
        <p className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[8px] leading-relaxed text-rose-600">{fullTextError}</p>
      )}
      {fullText && fullTextOpen && (
        <div className="mt-1.5 overflow-hidden rounded-lg border border-stone-200 bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-stone-100 bg-[#FAF9F7] px-2 py-1">
            <span className="text-[8px] font-medium text-stone-500">原文全文 · 约 {fullText.length} 字</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(fullText);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                } catch { /* 忽略复制失败 */ }
              }}
              className="inline-flex items-center gap-0.5 text-[8px] text-stone-400 hover:text-stone-600"
            >
              {copied ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
              {copied ? "已复制" : "复制全文"}
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto px-2 py-1.5">
            <p className="whitespace-pre-wrap text-[10px] leading-relaxed text-stone-700">
              {fullText.length > 80000 ? `${fullText.slice(0, 80000)}\n\n（全文共 ${fullText.length} 字，已展示前 80000 字；可点「复制全文」取得完整内容。）` : fullText}
            </p>
          </div>
        </div>
      )}
    </article>
  );
}

function pruneAnalysis(result, paragraphs) {
  const flags = Array.isArray(result?.sentence_flags) ? result.sentence_flags : [];
  const seen = new Set();
  const kept = [];
  const sentenceTexts = {};
  for (const flag of flags) {
    const pi = Number(flag?.paragraph_index);
    const si = Number(flag?.sentence_index);
    const text = paragraphs[pi]?.[si];
    if (!text) continue;
    const key = sentenceKey(pi, si);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ ...flag, paragraph_index: pi, sentence_index: si });
    sentenceTexts[key] = text;
  }
  return {
    reply: result?.reply || "",
    title: result?.title || "",
    literature: dedupeRefs(result?.literature),
    sentence_flags: kept,
    sentence_texts: sentenceTexts,
    next_section: result?.next_section || null,
    continuation: result?.continuation || "",
    full_text_ref: result?.full_text_ref || null,
  };
}

function reindexAnalysis(analysis, paragraphs) {
  if (!analysis?.sentence_flags?.length || !analysis?.sentence_texts) return analysis;
  const pools = new Map();
  for (const flag of analysis.sentence_flags) {
    const oldKey = sentenceKey(flag.paragraph_index, flag.sentence_index);
    const text = analysis.sentence_texts[oldKey];
    if (!text) continue;
    if (!pools.has(text)) pools.set(text, []);
    pools.get(text).push(flag);
  }
  const next = [];
  const seen = new Set();
  paragraphs.forEach((sentences, pi) => {
    sentences.forEach((sentence, si) => {
      const pool = pools.get(sentence);
      const flag = pool?.shift();
      if (!flag) return;
      const key = sentenceKey(pi, si);
      if (seen.has(key)) return;
      seen.add(key);
      next.push({ ...flag, paragraph_index: pi, sentence_index: si });
    });
  });
  if (next.length === analysis.sentence_flags.length && next.every((flag, index) => {
    const prev = analysis.sentence_flags[index];
    return prev && prev.paragraph_index === flag.paragraph_index && prev.sentence_index === flag.sentence_index;
  })) {
    return analysis;
  }
  return { ...analysis, sentence_flags: next, _stale: next.length < analysis.sentence_flags.length };
}

function countFlags(flagsByKey) {
  const counts = { supported: 0, needs_support: 0, stuck: 0 };
  flagsByKey.forEach((flag) => {
    const status = flag?.status === "supported" ? "supported" : flag?.status === "stuck" ? "stuck" : "needs_support";
    counts[status] += 1;
  });
  return counts;
}

function sentenceSnippet(text, max = 60) {
  const value = String(text || "").trim();
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/**
 * 论文修改：
 * 左栏是可直接编辑/续写的工作稿，右栏把文献按「逐句对照 → 可引文献 → 改写 → 下一节框架」铺开。
 * 论文原文与工作稿分开保存：原始提取文本不改，用户编辑存在隐藏的工作稿记录里。
 */
export default function BuddyPaperPanel({ module, buddy, tint }) {
  const accent = tint?.[2] || "#384877";
  const queryClient = useQueryClient();
  const { call, calling } = useBuddyAgent(buddy.id);
  const { state, patch } = useBuddyState(buddy.id);
  const fileRef = useRef(null);
  const editorRef = useRef(null);
  const leftScrollRef = useRef(null);
  const saveTimerRef = useRef(null);
  const latestEditRef = useRef("");
  const pendingDetailRef = useRef(new Set());
  const autoTriedRef = useRef(new Set());
  const selectionTimerRef = useRef(null);
  const selectionSeqRef = useRef(0);
  // 只在切换论文/首次载入时用服务端文本初始化编辑器，自动保存回写不能重置光标。
  const initializedPaperRef = useRef("");

  const persisted = state?.paper_panels?.[module.id] || {};
  const [paperId, setPaperId] = useState(persisted.paper_id || null);
  const [sourceText, setSourceText] = useState("");
  const [workingText, setWorkingText] = useState("");
  const [hasDraft, setHasDraft] = useState(false);
  // 论文默认就是可编辑的整篇文档：用户点进去就能改、能选字检索文献。
  const [editMode, setEditMode] = useState(true);
  const [editorText, setEditorText] = useState("");
  const [saveState, setSaveState] = useState("idle");
  const [analysis, setAnalysis] = useState(persisted.analysis || null);
  const [selectedKey, setSelectedKey] = useState(persisted.selected_key || null);
  const [detailMap, setDetailMap] = useState(persisted.detail_map || {});
  const [rightTab, setRightTab] = useState("map");
  const [searchQuery, setSearchQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loadingText, setLoadingText] = useState("");
  const [generating, setGenerating] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteName, setPasteName] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [loadingDetailKey, setLoadingDetailKey] = useState(null);
  const [selection, setSelection] = useState(null);
  const [selectionDetail, setSelectionDetail] = useState(null);
  const [selectionLoading, setSelectionLoading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["buddy", buddy.id, "feature-materials", module.id],
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials`),
    enabled: !!buddy?.id && !!module?.id,
  });
  const materials = data?.materials || [];

  const { data: textData, isLoading: textLoading, isError: textError } = useQuery({
    queryKey: ["buddy", buddy.id, "feature-materials", module.id, paperId, "text"],
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials/${paperId}/text`),
    enabled: !!paperId && !!buddy?.id && !!module?.id,
  });

  const draftQueryKey = ["buddy", buddy.id, "feature-paper-draft", module.id, paperId];
  const { data: draftData, isLoading: draftLoading, isError: draftError } = useQuery({
    queryKey: draftQueryKey,
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/paper-draft?material_id=${encodeURIComponent(paperId)}`),
    enabled: !!paperId && !!buddy?.id && !!module?.id,
  });

  // 原文和工作稿都就绪后，才刷新左侧文档，避免先显示原文又被草稿覆盖。
  useEffect(() => {
    if (!paperId) {
      initializedPaperRef.current = "";
      setSourceText("");
      setWorkingText("");
      setEditorText("");
      setHasDraft(false);
      return;
    }
    // 工作稿接口失败时不能把整篇论文一起卡住：原文能读就先展示原文。
    if (textData === undefined || (draftData === undefined && !draftError)) return;
    if (textData?.material?.id !== paperId) return;
    const source = stripMaterialHeader(textData.material.text);
    const draftText = draftData?.draft?.material_id === paperId
      ? stripMaterialHeader(draftData.draft.text)
      : "";
    setSourceText(source);
    setHasDraft(Boolean(draftText));
    const next = draftText || source;
    setWorkingText(next);
    // 自动保存会把文本写回查询缓存；只有切换论文/首次载入时才覆盖编辑器，
    // 否则用户正在打字时光标会被拉回开头（看起来像跳到页眉）。
    if (initializedPaperRef.current !== paperId) {
      initializedPaperRef.current = paperId;
      setEditorText(next);
      setSaveState(draftText ? "saved" : "idle");
    }
  }, [paperId, textData, draftData, draftError]);

  useEffect(() => {
    patch({
      paper_panels: {
        [module.id]: {
          paper_id: paperId,
          analysis,
          selected_key: selectedKey,
          detail_map: detailMap,
        },
      },
    });
  }, [paperId, analysis, selectedKey, detailMap]);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    if (selectionTimerRef.current) clearTimeout(selectionTimerRef.current);
  }, []);

  // 离开面板时自动保存窗口里可能还有最后几次输入；直接补一次 PUT，避免丢字。
  useEffect(() => () => {
    const pending = latestEditRef.current;
    if (!pending || !paperId) return;
    latestEditRef.current = "";
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/paper-draft`, {
      method: "PUT",
      body: { material_id: paperId, text: pending },
    }).catch(() => {});
  }, [buddy.id, module.id, paperId]);

  // 长论文逐字重新分句会卡输入框；编辑时用延迟值刷新右侧映射，输入本身保持流畅。
  const deferredEditorText = useDeferredValue(editorText);
  const paragraphs = useMemo(
    () => parsePaper(editMode ? deferredEditorText : workingText),
    [editMode, deferredEditorText, workingText]
  );

  // 整篇展开：文本框高度跟随内容，不再出现论文内部的小滚动条。
  // 不能每次输入都先把高度设成 auto——长论文会让页面瞬间变矮，
  // 浏览器把滚动位置拉回顶部（用户看到的就是「光标跳到页眉」）。
  useEffect(() => {
    if (!editMode) return;
    const grow = () => {
      const element = editorRef.current;
      if (!element) return;
      const next = Math.max(560, element.scrollHeight);
      if (next > element.offsetHeight) element.style.height = `${next}px`;
    };
    grow();
    window.addEventListener("resize", grow);
    return () => window.removeEventListener("resize", grow);
  }, [deferredEditorText, editMode]);

  // 切换论文时允许重新收缩到实际内容高度；只在这一刻做一次折叠。
  useEffect(() => {
    if (!editMode) return;
    const element = editorRef.current;
    if (!element) return;
    element.style.height = "560px";
    element.style.height = `${Math.max(560, element.scrollHeight)}px`;
  }, [paperId, editMode]);

  const effectiveAnalysis = useMemo(
    () => reindexAnalysis(analysis, paragraphs),
    [analysis, paragraphs]
  );

  const flagsByKey = useMemo(() => {
    const map = new Map();
    if (!effectiveAnalysis?.sentence_flags) return map;
    for (const flag of effectiveAnalysis.sentence_flags) {
      map.set(sentenceKey(flag.paragraph_index, flag.sentence_index), flag);
    }
    return map;
  }, [effectiveAnalysis]);

  const allLiterature = useMemo(
    () => dedupeRefs([
      ...(effectiveAnalysis?.literature || []),
      ...(effectiveAnalysis?.sentence_flags || []).flatMap((flag) => flag.refs || []),
    ]),
    [effectiveAnalysis]
  );

  const selected = useMemo(() => {
    if (!selectedKey) return null;
    const [pi, si] = selectedKey.split(":").map(Number);
    const text = paragraphs[pi]?.[si];
    if (!text) return null;
    return { paragraphIndex: pi, sentenceIndex: si, text };
  }, [selectedKey, paragraphs]);

  const selectedFlag = selectedKey ? flagsByKey.get(selectedKey) : null;
  const selectedDetail = selectedKey ? detailMap[selectedKey] : null;
  const selectedRefs = useMemo(
    () => dedupeRefs([...(selectedDetail?.refs || []), ...(selectedFlag?.refs || [])]),
    [selectedDetail, selectedFlag]
  );
  const selectedRewrites = useMemo(
    () => (selectedDetail?.rewrites?.length ? selectedDetail.rewrites : selectedFlag?.rewrites || []),
    [selectedDetail, selectedFlag]
  );

  // 左侧选区和右侧逐句标记共用同一块「相关文献」卡片，选什么就查什么。
  const activeText = selection?.text || selected?.text || "";
  const activeFlag = selection ? null : selectedFlag;
  const activeRefs = selection ? dedupeRefs(selectionDetail?.refs || []) : selectedRefs;
  const activeRewrites = selection ? (selectionDetail?.rewrites || []) : selectedRewrites;
  const activeTransition = selection ? selectionDetail?.transition_note : selectedDetail?.transition_note;
  const activeLoading = selection ? selectionLoading : loadingDetailKey === selectedKey;


  const counts = useMemo(() => countFlags(flagsByKey), [flagsByKey]);
  const totalSentences = useMemo(
    () => paragraphs.reduce((sum, sentences) => sum + sentences.length, 0),
    [paragraphs]
  );
  const wordCount = useMemo(
    () => (editMode ? editorText : workingText).replace(/\s/g, "").length,
    [editMode, editorText, workingText]
  );
  const busy = calling || uploading || textLoading;
  const analysisStale = Boolean(effectiveAnalysis?._stale);

  const flushSave = useCallback(async (text) => {
    if (!paperId) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    latestEditRef.current = "";
    setSaveState("saving");
    try {
      const result = await httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/paper-draft`, {
        method: "PUT",
        body: { material_id: paperId, text },
      });
      setHasDraft(true);
      setSaveState("saved");
      queryClient.setQueryData(["buddy", buddy.id, "feature-paper-draft", module.id, paperId], {
        draft: {
          material_id: paperId,
          text,
          chars: result?.draft?.chars ?? text.length,
          updated_at: result?.draft?.updated_at || new Date().toISOString(),
        },
      });
    } catch (error) {
      setSaveState("error");
      toast.error(error?.data?.message || error?.message || "工作稿保存失败，请再点一次保存");
    }
  }, [buddy.id, module.id, paperId, queryClient]);

  const queueSave = useCallback((text) => {
    latestEditRef.current = text;
    setSaveState("dirty");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      if (latestEditRef.current === text) flushSave(text);
    }, 900);
  }, [flushSave]);

  const applyWorkingText = useCallback((next, { save = true } = {}) => {
    setWorkingText(next);
    setEditorText(next);
    if (save) queueSave(next);
  }, [queueSave]);

  const switchPaper = (id) => {
    if (id === paperId) return;
    // 切换前先落盘，避免 900ms 自动保存窗口里的最后几次修改丢到新论文上。
    if (latestEditRef.current) flushSave(latestEditRef.current);
    latestEditRef.current = "";
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setPaperId(id);
    setAnalysis(null);
    setDetailMap({});
    setSelectedKey(null);
    setSelection(null);
    setSelectionDetail(null);
    setSelectionLoading(false);
    selectionSeqRef.current += 1;
    if (selectionTimerRef.current) {
      clearTimeout(selectionTimerRef.current);
      selectionTimerRef.current = null;
    }
    autoTriedRef.current.clear();
    pendingDetailRef.current.clear();
    setLoadingDetailKey(null);
    setRightTab("map");
    setEditMode(true);
    setHasDraft(false);
    setSaveState("idle");
  };

  const runAgent = async (action, extra = {}, context = {}) => {
    if (calling) {
      toast.info("上一步还在处理，稍等一下再继续");
      return null;
    }
    const activeText = context.text ?? workingText;
    const activeParagraphs = context.paragraphs ?? paragraphs;
    setLoadingText(
      action === "analyze" ? "正在逐句对照论文与文献…"
        : action === "search" ? "正在检索文献…"
          : action === "framework" ? "正在生成下一节过渡框架…"
            : action === "continue" ? "正在顺着当前论证续写…"
              : "正在补文献与改写…"
    );
    try {
      const payload = {
        feature_id: module.id,
        action,
        literature: allLiterature,
        paper_text: paperExcerpt(activeText, action),
        // 只有逐句分析需要完整编号；其余操作传节选，省下上下文预算留给文献与改写。
        ...(action === "analyze" ? { paper_paragraphs: activeParagraphs } : {}),
        ...extra,
      };
      return await call({ mode: "paper", payload });
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "分析失败，再试一次");
      return null;
    } finally {
      setLoadingText("");
    }
  };

  const analyzePaper = async () => {
    const activeText = editMode ? editorText : workingText;
    const activeParagraphs = parsePaper(activeText);
    if (!activeText.trim() || activeParagraphs.length === 0) {
      toast.info("先上传或选择一篇论文");
      return;
    }
    if (editMode) {
      setWorkingText(activeText);
      flushSave(activeText);
    }
    const result = await runAgent("analyze", {}, { text: activeText, paragraphs: activeParagraphs });
    if (!result) return;
    const pruned = pruneAnalysis(result, activeParagraphs);
    setAnalysis(pruned);
    setSelectedKey(null);
    setDetailMap({});
    autoTriedRef.current.clear();
    setRightTab("map");
    if (result.reply) toast.success(result.reply);
    if (pruned.sentence_flags.length === 0) {
      toast.info("这次没有生成逐句标记，可以重试一次");
    }
  };

  const searchLiterature = async (overrideQuery) => {
    const query = String(overrideQuery ?? searchQuery).trim();
    if (!query) return;
    const result = await runAgent("search", { query });
    if (!result?.literature?.length) {
      toast.info("没检索到新的可引文献，换个关键词试试");
      return;
    }
    setSearchQuery(query);
    setAnalysis((prev) => ({
      ...(prev || { sentence_flags: [], sentence_texts: {}, next_section: null }),
      reply: result.reply || prev?.reply || "",
      title: result.title || prev?.title || "",
      literature: dedupeRefs([...(prev?.literature || []), ...result.literature]),
      ...(result.full_text_ref ? { full_text_ref: result.full_text_ref } : {}),
    }));
    toast.success(`新增 ${result.literature.length} 条文献`);
  };

  const generateFramework = async () => {
    const activeText = editMode ? editorText : workingText;
    if (!activeText.trim()) {
      toast.info("先上传或写一段论文正文");
      return;
    }
    setGenerating("framework");
    try {
      const result = await runAgent("framework", {}, { text: activeText, paragraphs: parsePaper(activeText) });
      if (!result?.next_section) {
        toast.info("这次没生成框架，再试一次");
        return;
      }
      setAnalysis((prev) => ({
        ...(prev || { sentence_flags: [], sentence_texts: {}, literature: [] }),
        next_section: result.next_section,
        reply: result.reply || prev?.reply || "",
      }));
      setRightTab("next");
      toast.success("下一节过渡框架已生成");
    } finally {
      setGenerating("");
    }
  };

  const generateContinuation = async () => {
    const activeText = editMode ? editorText : workingText;
    const activeParagraphs = parsePaper(activeText);
    if (!activeText.trim()) {
      toast.info("先有已写内容，搭子才能接着写");
      return;
    }
    setGenerating("continue");
    try {
      const result = await runAgent("continue", {}, { text: activeText, paragraphs: activeParagraphs });
      const continuation = String(result?.continuation || "").trim();
      if (!continuation) {
        toast.info("这次没写出续写段落，再试一次");
        return;
      }
      setAnalysis((prev) => prev ? { ...prev, continuation } : prev);
      setRightTab("next");
      toast.success("续写段落已生成，确认后可插入文末");
    } finally {
      setGenerating("");
    }
  };

  const loadSentenceDetail = useCallback(async (paragraphIndex, sentenceIndex, key, sentence) => {
    if (!sentence || pendingDetailRef.current.has(key)) return;
    pendingDetailRef.current.add(key);
    setLoadingDetailKey(key);
    const contextText = [
      paragraphs[paragraphIndex]?.[sentenceIndex - 1],
      sentence,
      paragraphs[paragraphIndex]?.[sentenceIndex + 1],
    ].filter(Boolean).join(" ").slice(0, 1200);
    try {
      const result = await call({
        mode: "paper",
        payload: {
          feature_id: module.id,
          action: "sentence",
          sentence,
          sentence_context: contextText,
          paper_text: paperExcerpt(editMode ? editorText : workingText, "sentence"),
          literature: allLiterature,
        },
      });
      if (!result?.sentence_detail) return;
      setDetailMap((prev) => {
        const next = { ...prev, [key]: result.sentence_detail };
        const keys = Object.keys(next);
        if (keys.length > 40) delete next[keys[0]];
        return next;
      });
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这一句的文献与改写没取到，再点一次试试");
    } finally {
      pendingDetailRef.current.delete(key);
      setLoadingDetailKey((current) => (current === key ? null : current));
    }
  }, [allLiterature, call, editMode, editorText, module.id, paragraphs, workingText]);

  const searchSelection = useCallback(async (text, context) => {
    const value = String(text || "").trim().slice(0, 1000);
    if (value.length < 4) return;
    const sequence = selectionSeqRef.current + 1;
    selectionSeqRef.current = sequence;
    setSelectionLoading(true);
    try {
      const result = await call({
        mode: "paper",
        payload: {
          feature_id: module.id,
          action: "sentence",
          sentence: value,
          sentence_context: context,
          paper_text: paperExcerpt(editorText, "sentence"),
          literature: allLiterature,
        },
      });
      if (sequence !== selectionSeqRef.current) return;
      const detail = result?.sentence_detail;
      setSelectionDetail(detail && typeof detail === "object"
        ? detail
        : {
            refs: [],
            rewrites: [],
            transition_note: result?.reply || "这次没有检索到直接对应的文献，可以换个更具体的句子，或点「重新检索」再试一次。",
          });
    } catch (error) {
      if (sequence !== selectionSeqRef.current) return;
      setSelectionDetail({
        refs: [],
        rewrites: [],
        transition_note: error?.data?.message || error?.message || "文献检索失败，再选一次或点「重新检索」试试",
      });
    } finally {
      if (sequence === selectionSeqRef.current) setSelectionLoading(false);
    }
  }, [allLiterature, call, editorText, module.id]);

  // 在整篇文档里选中任意文字：右侧自动检索对应文献，无需先做逐句分析。
  const handleEditorSelection = () => {
    const element = editorRef.current;
    if (!element) return;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    if (end - start < 6) {
      setSelection(null);
      setSelectionDetail(null);
      setSelectionLoading(false);
      selectionSeqRef.current += 1;
      if (selectionTimerRef.current) {
        clearTimeout(selectionTimerRef.current);
        selectionTimerRef.current = null;
      }
      return;
    }
    const value = element.value;
    const text = value.slice(start, end).replace(/\s+/g, " ").trim().slice(0, 1000);
    if (text.replace(/\s/g, "").length < 6) return;
    const context = `${value.slice(Math.max(0, start - 450), start)}\n【选中】${text}\n${value.slice(end, end + 450)}`.slice(0, 2200);
    setSelectedKey(null);
    setSelection({ text, start, end, context });
    if (selection?.start === start && selection?.end === end && selectionDetail) return;
    setSelectionDetail(null);
    setSelectionLoading(true);
    if (selectionTimerRef.current) clearTimeout(selectionTimerRef.current);
    selectionTimerRef.current = setTimeout(() => {
      selectionTimerRef.current = null;
      searchSelection(text, context);
    }, 550);
  };

  const selectSentence = (paragraphIndex, sentenceIndex) => {
    setSelection(null);
    setSelectionDetail(null);
    setSelectionLoading(false);
    selectionSeqRef.current += 1;
    if (selectionTimerRef.current) {
      clearTimeout(selectionTimerRef.current);
      selectionTimerRef.current = null;
    }
    setSelectedKey(sentenceKey(paragraphIndex, sentenceIndex));
  };

  const clearActive = () => {
    setSelection(null);
    setSelectionDetail(null);
    setSelectionLoading(false);
    selectionSeqRef.current += 1;
    if (selectionTimerRef.current) {
      clearTimeout(selectionTimerRef.current);
      selectionTimerRef.current = null;
    }
    setSelectedKey(null);
  };

  const retryActive = () => {
    if (selection?.text) {
      searchSelection(selection.text, selection.context);
    } else if (selected && selectedKey) {
      loadSentenceDetail(selected.paragraphIndex, selected.sentenceIndex, selectedKey, selected.text);
    }
  };

  // 选中待补证据/待重写的句子时自动取文献与改写；上一轮请求结束后补触发，
  // 已经尝试过的句子不自动重试，避免网络失败时反复扣点。
  useEffect(() => {
    if (!selectedKey || !selected || calling) return;
    const flag = flagsByKey.get(selectedKey);
    const hasRefs = Boolean(flag?.refs?.length || detailMap[selectedKey]?.refs?.length);
    const needsDetail = !detailMap[selectedKey] && (!flag || flag.status !== "supported" || !hasRefs);
    if (!needsDetail || autoTriedRef.current.has(selectedKey)) return;
    autoTriedRef.current.add(selectedKey);
    loadSentenceDetail(selected.paragraphIndex, selected.sentenceIndex, selectedKey, selected.text);
  }, [selectedKey, selected, calling, flagsByKey, detailMap, loadSentenceDetail]);

  const locateSentence = (paragraphIndex, sentenceIndex) => {
    if (editMode) {
      setWorkingText(editorText);
      setEditMode(false);
      if (latestEditRef.current) flushSave(editorText);
    }
    selectSentence(paragraphIndex, sentenceIndex);
    setTimeout(() => {
      const element = document.getElementById(`paper-sentence-${paragraphIndex}-${sentenceIndex}`);
      element?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 60);
  };

  const applyRewrite = (rewriteText) => {
    if (!selectedKey || !rewriteText) return;
    const [pi, si] = selectedKey.split(":").map(Number);
    const nextParagraphs = paragraphs.map((sentences, paragraphIndex) =>
      paragraphIndex === pi
        ? sentences.map((sentence, sentenceIndex) => (sentenceIndex === si ? rewriteText : sentence))
        : sentences
    );
    const nextText = textFromParagraphs(nextParagraphs);
    applyWorkingText(nextText);
    setAnalysis((prev) => {
      if (!prev) return prev;
      // 用当前实际位置（可能经过编辑重排）重建 flags，避免把改写状态记到旧索引上。
      const currentFlags = effectiveAnalysis?.sentence_flags || [];
      const sentenceTexts = {};
      const sentenceFlags = currentFlags.map((flag) => {
        const isTarget = flag.paragraph_index === pi && flag.sentence_index === si;
        const text = isTarget
          ? rewriteText
          : nextParagraphs[flag.paragraph_index]?.[flag.sentence_index] || "";
        if (text) sentenceTexts[sentenceKey(flag.paragraph_index, flag.sentence_index)] = text;
        return isTarget ? { ...flag, status: "supported", note: "已采用改写" } : flag;
      });
      return {
        ...prev,
        sentence_texts: sentenceTexts,
        sentence_flags: sentenceFlags,
        _stale: false,
      };
    });
    toast.success("已替换到工作稿，上传的原文不会被覆盖");
  };

  const applySelectionRewrite = (rewriteText) => {
    if (!selection || !rewriteText) return;
    const base = editorText;
    const next = `${base.slice(0, selection.start)}${rewriteText}${base.slice(selection.end)}`;
    setEditorText(next);
    setWorkingText(next);
    setSelection({ ...selection, text: rewriteText, end: selection.start + rewriteText.length });
    setSelectionDetail((prev) => (prev ? { ...prev, rewrites: [] } : prev));
    queueSave(next);
    toast.success("已替换选区，原文不会被覆盖");
  };

  const insertContinuation = () => {
    const continuation = String(effectiveAnalysis?.continuation || "").trim();
    if (!continuation) return;
    const base = (editMode ? editorText : workingText).trim();
    const next = base ? `${base}\n\n${continuation}` : continuation;
    applyWorkingText(next);
    setAnalysis((prev) => prev ? { ...prev, continuation: "" } : prev);
    setEditMode(false);
    toast.success("续写段落已插入文末，可以直接继续修改");
  };

  const toggleEditMode = () => {
    clearActive();
    if (!editMode) {
      setEditorText(workingText);
      latestEditRef.current = "";
      setEditMode(true);
      // 进入编辑后把光标放到文末，用户点「续写」就能直接接着写。
      setTimeout(() => {
        const element = editorRef.current;
        if (!element) return;
        element.focus();
        element.setSelectionRange(element.value.length, element.value.length);
      }, 60);
      return;
    }
    const next = editorText;
    setWorkingText(next);
    setEditMode(false);
    if (saveTimerRef.current || latestEditRef.current) flushSave(next);
  };

  const createTextMaterial = async () => {
    const text = pasteText.trim();
    if (text.length < 20) {
      toast.info("至少粘贴一段正文（20 字以上）");
      return;
    }
    setUploading(true);
    try {
      const saved = await httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials/text`, {
        method: "POST",
        body: {
          name: pasteName.trim() || "粘贴的论文",
          text,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "feature-materials", module.id] });
      if (saved?.material?.id) {
        setPasteOpen(false);
        setPasteText("");
        setPasteName("");
        switchPaper(saved.material.id);
      }
      toast.success("正文已收下，左侧可以直接编辑、续写");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "正文没能保存，再试一次");
    } finally {
      setUploading(false);
    }
  };

  const upload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setUploading(true);
    let added = 0;
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`「${file.name}」超过 20MB，换个小一点的文件`);
        continue;
      }
      try {
        const formData = new FormData();
        formData.append("file", file);
        const uploaded = await httpRequest("/api/uploads", { method: "POST", body: formData });
        const saved = await httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials`, {
          method: "POST",
          body: {
            file_url: uploaded.file_url,
            name: uploaded.file_name || file.name,
            type: uploaded.file_type || file.type,
          },
        });
        added += 1;
        if (saved?.material?.id) {
          switchPaper(saved.material.id);
        }
      } catch (error) {
        toast.error(error?.data?.message || error?.message || `「${file.name}」没能加进论文资料`);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (added > 0) {
      await queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "feature-materials", module.id] });
      toast.success(`已收下 ${added} 份论文资料`);
    }
  };

  const removeMaterial = async (id) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials/${id}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "feature-materials", module.id] });
      queryClient.removeQueries({ queryKey: ["buddy", buddy.id, "feature-paper-draft", module.id, id] });
      if (paperId === id) {
        setPaperId(null);
        setSourceText("");
        setWorkingText("");
        setEditorText("");
        setHasDraft(false);
        setAnalysis(null);
        setDetailMap({});
        setSelectedKey(null);
      }
      toast.success("论文资料已移除");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "移除失败，再试一次");
    } finally {
      setDeletingId(null);
    }
  };

  const flagKeysForLiterature = (ref) => {
    const keys = [];
    flagsByKey.forEach((flag, key) => {
      if ((flag.refs || []).some((candidate) => sameRef(candidate, ref))) keys.push(key);
    });
    return keys;
  };

  const nextSection = effectiveAnalysis?.next_section;
  const continuation = effectiveAnalysis?.continuation || "";
  const activeMaterial = materials.find((material) => material.id === paperId);

  return (
    <div
      className={cn("space-y-3 rounded-2xl transition-shadow", dragActive && "ring-2 ring-[#384877]/30")}
      onDragOver={(event) => {
        if (Array.from(event.dataTransfer?.types || []).includes("Files")) {
          event.preventDefault();
          setDragActive(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setDragActive(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer?.files?.length) return;
        event.preventDefault();
        setDragActive(false);
        upload(event.dataTransfer.files);
      }}
    >
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${accent}12`, color: accent }}
          >
            <BuddyModuleIcon module={module} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-stone-900">{module.label}</h2>
              <span className="shrink-0 rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[8px] text-[#384877]">论文修改</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-stone-400">
              {module.hint || "左侧论文可直接编辑、续写；右侧逐句对照文献、补改写与下一节框架。"}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-600">
              <FileText className="h-3 w-3" /> 论文资料
              <span className="font-normal text-stone-400">{materials.length} 份</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPasteOpen(true)}
                disabled={uploading}
                className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[9px] text-stone-500 disabled:opacity-40"
              >
                <PenLine className="h-3 w-3" /> 粘贴正文
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[9px] text-stone-500 disabled:opacity-40"
              >
                {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                {uploading ? "上传中" : "上传论文"}
              </button>
            </div>
          </div>
          {isLoading ? (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-stone-400">
              <Loader2 className="h-3 w-3 animate-spin" /> 正在读资料…
            </p>
          ) : materials.length === 0 ? (
            <p className="mt-1.5 text-[10px] leading-relaxed text-stone-400">
              上传 PDF / Word / WPS / PPT / 文本；扫描件会自动尝试 OCR。读不出文字时，也可以点「粘贴正文」。
            </p>
          ) : (
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
              {materials.map((material) => (
                <div
                  key={material.id}
                  className={cn(
                    "flex shrink-0 items-center gap-1 rounded-full border px-2 py-1",
                    paperId === material.id ? "border-[#384877]/30 bg-white" : "border-stone-200 bg-white/70"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => switchPaper(material.id)}
                    className="flex max-w-[150px] items-center gap-1 text-[10px]"
                  >
                    <FileText className={cn("h-3 w-3 shrink-0", paperId === material.id ? "text-[#384877]" : "text-stone-400")} />
                    <span className={cn("truncate", paperId === material.id ? "text-[#384877]" : "text-stone-600")}>
                      {material.name}
                    </span>
                    <span className="shrink-0 text-[8px] text-stone-400">{materialDate(material.created_at)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeMaterial(material.id)}
                    disabled={deletingId === material.id}
                    aria-label={`移除 ${material.name}`}
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-rose-50 hover:text-rose-500 disabled:opacity-40"
                  >
                    {deletingId === material.id ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <X className="h-2.5 w-2.5" />}
                  </button>
                </div>
              ))}
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            onChange={(event) => upload(event.target.files)}
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={analyzePaper}
            disabled={!workingText.trim() || busy}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-white disabled:opacity-50"
            style={{ background: accent }}
          >
            {busy && loadingText.includes("分析") ? <Loader2 className="h-3 w-3 animate-spin" /> : <BookOpen className="h-3 w-3" />}
            开始逐句分析
          </button>
          <button
            type="button"
            onClick={generateFramework}
            disabled={(!workingText.trim() && !editorText.trim()) || busy || generating === "framework"}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] text-stone-600 disabled:opacity-50"
          >
            {generating === "framework" ? <Loader2 className="h-3 w-3 animate-spin" /> : <ChevronRight className="h-3 w-3" />}
            下一节框架
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2 py-1">
            <Search className="h-3 w-3 shrink-0 text-stone-400" />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value.slice(0, 120))}
              onKeyDown={(event) => {
                if (event.key === "Enter") searchLiterature();
              }}
              placeholder="检索可引文献…"
              className="min-w-0 flex-1 bg-transparent text-[11px] text-stone-700 placeholder:text-stone-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => searchLiterature()}
              disabled={!searchQuery.trim() || busy}
              className="shrink-0 text-[10px] font-medium disabled:opacity-40"
              style={{ color: accent }}
            >
              检索
            </button>
          </div>
        </div>

        {effectiveAnalysis?.reply && (
          <div className="mt-2.5 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2 text-[11px] leading-relaxed text-stone-700">
            <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-medium" style={{ color: accent }}>
              <Sparkles className="h-3 w-3" /> {effectiveAnalysis.title || "分析结果"}
            </span>
            {effectiveAnalysis.reply}
          </div>
        )}
        {loadingText && (
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-stone-400">
            <Loader2 className="h-3 w-3 animate-spin" /> {loadingText}
          </p>
        )}
      </section>

      {paperId && (textLoading || draftLoading) ? (
        <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-white p-6 text-[11px] text-stone-400">
          <Loader2 className="h-4 w-4 animate-spin" /> 正在读取论文与工作稿…
        </div>
      ) : paperId ? (
        <>
          {textError && (
            <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-700">
              这份论文的文本没有读出来，可能是扫描件或文件已过期。可以重新上传，或直接点左侧「粘贴正文」。
            </div>
          )}
          {draftError && !textError && (
            <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-700">
              工作稿暂时没读出来，当前先显示论文原文；继续编辑会自动保存新的工作稿。
            </div>
          )}
          <section className="grid grid-cols-1 items-start gap-3 md:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* 左栏：整篇展开、直接编辑的论文文档 */}
          <div className="flex min-w-0 flex-col rounded-2xl border border-stone-200 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <SectionTitle icon={FileText}>论文正文</SectionTitle>
                  {hasDraft && (
                    <span className="rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[8px] text-[#384877]">已编辑</span>
                  )}
                  <span className="rounded-full bg-stone-50 px-1.5 py-0.5 text-[8px] text-stone-400">
                    {editMode ? "可直接编辑" : "逐句标记"}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[9px] text-stone-400">
                  {activeMaterial?.name || "未命名论文"} · {wordCount} 字 · {paragraphs.length} 段
                  {editMode ? " · 全文展开" : ` · ${totalSentences} 句`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {editMode && (
                  <button
                    type="button"
                    onClick={() => flushSave(editorText)}
                    disabled={saveState === "saving"}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[9px] text-stone-500 disabled:opacity-50"
                  >
                    {saveState === "saving" ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Save className="h-2.5 w-2.5" />}
                    保存
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleEditMode}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium",
                    editMode ? "border border-stone-200 text-stone-600" : "text-white"
                  )}
                  style={editMode ? undefined : { background: accent }}
                >
                  {editMode ? <BookOpen className="h-2.5 w-2.5" /> : <PenLine className="h-2.5 w-2.5" />}
                  {editMode ? "查看逐句标记" : "继续编辑"}
                </button>
              </div>
            </div>

            {editMode ? (
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-1 border-b border-stone-100 bg-[#FAF9F7] px-4 py-1.5 text-[9px] text-stone-400">
                  <span>整篇展开 · 光标可以直接修改、续写；选中任意文字，右侧自动检索相关文献</span>
                  <span className="shrink-0">
                    {saveState === "saving" ? "正在保存…"
                      : saveState === "dirty" ? "有未保存的修改"
                        : saveState === "error" ? "保存失败，点上方「保存」重试"
                          : hasDraft ? "工作稿已自动保存" : "修改会自动保存为工作稿"}
                  </span>
                </div>
                <textarea
                  ref={editorRef}
                  value={editorText}
                  onChange={(event) => {
                    const value = event.target.value.slice(0, MAX_DRAFT_CHARS);
                    setEditorText(value);
                    setWorkingText(value);
                    setSelection(null);
                    setSelectionDetail(null);
                    setSelectionLoading(false);
                    selectionSeqRef.current += 1;
                    if (selectionTimerRef.current) {
                      clearTimeout(selectionTimerRef.current);
                      selectionTimerRef.current = null;
                    }
                    queueSave(value);
                  }}
                  onSelect={handleEditorSelection}
                  onBlur={() => {
                    if (latestEditRef.current) flushSave(editorText);
                  }}
                  spellCheck={false}
                  placeholder="在这里直接修改论文，或把光标放到文末继续写…"
                  className="min-h-[560px] w-full resize-none overflow-hidden bg-white px-5 py-4 text-[13px] leading-[1.95] text-stone-800 outline-none placeholder:text-stone-300"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-3 py-1.5 text-[9px] text-stone-400">
                  <span>原文不会被覆盖；引用、改写和续写都写入工作稿</span>
                  <span>{hasDraft ? "已保存工作稿" : "尚未生成工作稿"} · 自动保存</span>
                </div>
              </div>
            ) : (
              <div ref={leftScrollRef} className="min-h-[320px] space-y-3 px-3.5 py-3">
                {paragraphs.map((sentences, pi) => (
                  <div key={`paragraph-${pi}`}>
                    <div className="mb-1 flex items-center gap-1.5 text-[8px] tracking-widest text-stone-300">
                      第 {pi + 1} 段
                      {sentences.some((_, si) => flagsByKey.has(sentenceKey(pi, si))) && (
                        <span className="rounded-full bg-stone-50 px-1 py-0.5 tracking-normal text-stone-400">
                          {sentences.filter((_, si) => flagsByKey.has(sentenceKey(pi, si))).length} 句已标
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] leading-[1.95] text-stone-700">
                      {sentences.map((sentence, si) => {
                        const key = sentenceKey(pi, si);
                        const flag = flagsByKey.get(key);
                        const meta = statusMeta(flag?.status || "needs_support");
                        const isSelected = selectedKey === key;
                        return (
                          <span
                            key={si}
                            id={`paper-sentence-${pi}-${si}`}
                            onClick={() => selectSentence(pi, si)}
                            className={cn(
                              "mx-0.5 inline cursor-pointer rounded px-1 py-0.5 transition-colors",
                              isSelected ? "ring-1 ring-[#384877]" : "hover:bg-stone-100",
                              flag ? meta.bg : ""
                            )}
                            title={flag ? `${meta.label}：${flag.note || ""}` : "点击查看可引文献与改写"}
                          >
                            {sentence}
                            {flag && (
                              <span className={cn("ml-0.5 inline-block h-1.5 w-1.5 rounded-full align-middle", meta.dot)} />
                            )}
                          </span>
                        );
                      })}
                    </p>
                  </div>
                ))}
                {(flagsByKey.size > 0 || analysisStale) && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2 text-[9px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> 有依据 {counts.supported}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> 待补证据 {counts.needs_support}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> 待重写 {counts.stuck}
                    </span>
                    {analysisStale && (
                      <button
                        type="button"
                        onClick={analyzePaper}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700"
                      >
                        <RefreshCw className="h-2.5 w-2.5" /> 原文已修改，重新分析
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 右栏：随左侧选区实时检索文献 */}
          <div className="min-w-0 space-y-3 md:sticky md:top-3 md:max-h-[calc(100dvh-1.5rem)] md:overflow-y-auto md:pb-2">
            {activeText ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-3.5">
                <div className="mb-1.5 flex items-start justify-between gap-2">
                  <SectionTitle icon={selection ? BookOpen : PenLine}>
                    {selection ? "选中内容 · 相关文献" : "选中句子 · 相关文献"}
                  </SectionTitle>
                  <button
                    type="button"
                    onClick={clearActive}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-stone-300 hover:bg-stone-50 hover:text-stone-500"
                    aria-label="取消选中"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <p className="max-h-36 overflow-y-auto rounded-xl bg-[#FAF9F7] p-2.5 text-[11px] leading-relaxed text-stone-700">
                  {activeText}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {activeFlag ? (
                    <div className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px]", activeFlag.status === "supported" ? "border-emerald-100 bg-emerald-50 text-emerald-700" : activeFlag.status === "stuck" ? "border-rose-100 bg-rose-50 text-rose-700" : "border-amber-100 bg-amber-50 text-amber-700")}>
                      {React.createElement(statusMeta(activeFlag.status).icon, { className: "h-3 w-3" })}
                      {statusMeta(activeFlag.status).label}
                      {activeFlag.note && ` · ${activeFlag.note}`}
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[9px] text-stone-500">
                      {selection ? "来自左侧选区 · 自动检索" : "这一句还没有分析标记"}
                    </span>
                  )}
                  {selection && (
                    <span className="text-[8px] text-stone-400">
                      {activeText.replace(/\s/g, "").length} 字
                    </span>
                  )}
                </div>

                <div className="mt-2.5">
                  <SectionTitle icon={BookOpen}>可引文献检索</SectionTitle>
                  <p className="mb-1.5 text-[8px] leading-relaxed text-stone-400">
                    已上传论文全文 {sourceText.replace(/\s/g, "").length} 字，左侧可直接查看；文献卡片里的「读取全文」会抓取来源正文，不再只看摘要。
                  </p>
                  {activeLoading ? (
                    <p className="flex items-center gap-1 rounded-xl border border-dashed border-stone-200 px-2.5 py-2 text-[10px] leading-relaxed text-stone-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> 正在检索相关内容对应的文献…
                    </p>
                  ) : activeRefs.length > 0 ? (
                    <div className="space-y-1.5">
                      {activeRefs.filter(Boolean).slice(0, 4).map((ref, index) => (
                        <RefCard key={`${ref.url || ref.title}-${index}`} ref={ref} accent={accent} compact buddyId={buddy.id} featureId={module.id} />
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-stone-200 px-2.5 py-2 text-[10px] leading-relaxed text-stone-400">
                      还没有匹配到直接对应的文献。可以换个更具体的句子/段落，或点下方「重新检索」再试一次。
                    </p>
                  )}
                </div>

                {activeRewrites.length > 0 && (
                  <div className="mt-2.5">
                    <SectionTitle icon={Wand2}>学术改写</SectionTitle>
                    <div className="space-y-1.5">
                      {activeRewrites.map((rewrite, index) => (
                        <div key={`${rewrite.text}-${index}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                          <p className="text-[11px] leading-relaxed text-stone-700">{rewrite.text}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[8px]">
                            {rewrite.tone && <span className="rounded-full bg-white px-1.5 py-0.5 text-stone-500">语气 · {rewrite.tone}</span>}
                            {rewrite.journal && <span className="rounded-full bg-white px-1.5 py-0.5 text-stone-500">适合 · {rewrite.journal}</span>}
                          </div>
                          <button
                            type="button"
                            onClick={() => (selection ? applySelectionRewrite(rewrite.text) : applyRewrite(rewrite.text))}
                            className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-medium"
                            style={{ color: accent }}
                          >
                            <PenLine className="h-2.5 w-2.5" /> {selection ? "应用到选区" : "应用到工作稿"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTransition && (
                  <div className="mt-2.5 rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2">
                    <SectionTitle icon={ChevronRight}>衔接建议</SectionTitle>
                    <p className="text-[10px] leading-relaxed text-stone-600">{activeTransition}</p>
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={retryActive}
                    disabled={activeLoading || calling}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50"
                    style={{ background: accent }}
                  >
                    {activeLoading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Sparkles className="h-2.5 w-2.5" />}
                    {activeLoading ? "检索中…" : activeRefs.length > 0 ? "重新检索" : "检索相关文献"}
                  </button>
                  {!selection && selected && (
                    <button
                      type="button"
                      onClick={() => locateSentence(selected.paragraphIndex, selected.sentenceIndex)}
                      className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500"
                    >
                      定位原文
                    </button>
                  )}
                  {selection && (
                    <button
                      type="button"
                      onClick={clearActive}
                      className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500"
                    >
                      清除选区
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-700">
                  <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} /> 选中内容，检索相关文献
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-stone-500">
                  在左侧正文里选中任意句子或段落，右侧会自动检索相关文献（作者年份、核心结论、原文链接）和改写建议，不需要先做逐句分析。
                </p>
                <p className="mt-1 text-[9px] leading-relaxed text-stone-400">
                  也可以点上方「开始逐句分析」，得到全文逐句的有依据 / 待补证据 / 待重写标记。
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-stone-200 bg-white">
              <div className="flex items-center gap-1 border-b border-stone-100 px-2.5 pt-2">
                {[
                  { value: "map", label: `逐句对照 ${totalSentences}` },
                  { value: "refs", label: `文献 ${allLiterature.length}` },
                  { value: "next", label: "下一节" },
                ].map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setRightTab(tab.value)}
                    className={cn(
                      "shrink-0 rounded-t-lg px-2.5 py-1.5 text-[10px] transition-colors",
                      rightTab === tab.value ? "bg-[#FAF9F7] font-medium text-stone-800" : "text-stone-400 hover:text-stone-600"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {rightTab === "map" && (
                <div className="max-h-[min(560px,58dvh)] overflow-y-auto px-2.5 py-2.5">
                  {counts.supported + counts.needs_support + counts.stuck === 0 ? (
                    <div className="rounded-xl bg-[#FAF9F7] px-3 py-4 text-center">
                      <p className="text-[10px] leading-relaxed text-stone-500">
                        还没有逐句标记。点上方「开始逐句分析」，左侧标出有依据 / 待补证据 / 待重写，右侧同步列出对应文献。
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {paragraphs.map((sentences, pi) => (
                        <div key={`map-${pi}`}>
                          <div className="mb-1 text-[8px] tracking-widest text-stone-300">第 {pi + 1} 段</div>
                          <div className="space-y-1">
                            {sentences.map((sentence, si) => {
                              const key = sentenceKey(pi, si);
                              const flag = flagsByKey.get(key);
                              const meta = statusMeta(flag?.status || "needs_support");
                              const refs = flag?.refs || [];
                              return (
                                <button
                                  key={si}
                                  type="button"
                                  onClick={() => locateSentence(pi, si)}
                                  className={cn(
                                    "flex w-full items-start gap-1.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-stone-50",
                                    selectedKey === key && "bg-[#FAF9F7] ring-1 ring-stone-200"
                                  )}
                                >
                                  <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", flag ? meta.dot : "bg-stone-300")} />
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-[10px] leading-relaxed text-stone-600">{sentenceSnippet(sentence, 72)}</span>
                                    <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[8px] text-stone-400">
                                      <span className={flag ? meta.text : ""}>{flag ? meta.label : "未分析"}</span>
                                      {refs.length > 0 && <span>· {refs.length} 条文献</span>}
                                    </span>
                                    {refs.length > 0 && (
                                      <span className="mt-0.5 block truncate text-[8px] text-stone-400">
                                        {refs.filter(Boolean).slice(0, 2).map((ref) => ref.title || ref.authors || "相关文献").join(" · ")}
                                      </span>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {rightTab === "refs" && (
                <div className="max-h-[min(560px,58dvh)] overflow-y-auto px-2.5 py-2.5">
                  {analysis?.full_text_ref && (
                    <div className="mb-2">
                      <FullTextBlock
                        source={analysis.full_text_ref}
                        buddyId={buddy.id}
                        featureId={module.id}
                        tint={tint}
                      />
                    </div>
                  )}
                  {allLiterature.length === 0 ? (
                    <div className="rounded-xl bg-[#FAF9F7] px-3 py-4 text-center">
                      <p className="text-[10px] leading-relaxed text-stone-500">
                        还没有文献卡片。点「开始逐句分析」自动检索，或在上方输入关键词检索。
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {allLiterature.filter(Boolean).map((ref, index) => {
                        const keys = flagKeysForLiterature(ref);
                        return (
                          <div key={`${ref.title || ref.url}-${index}`}>
                            <RefCard ref={ref} accent={accent} buddyId={buddy.id} featureId={module.id} />
                            {keys.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1 pl-1">
                                {keys.slice(0, 3).map((key) => {
                                  const [pi, si] = key.split(":").map(Number);
                                  const flag = flagsByKey.get(key);
                                  const meta = statusMeta(flag?.status || "needs_support");
                                  return (
                                    <button
                                      key={key}
                                      type="button"
                                      onClick={() => locateSentence(pi, si)}
                                      className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] text-stone-500 hover:text-stone-700"
                                    >
                                      <span className={cn("h-1 w-1 rounded-full", meta.dot)} />
                                      <span className="truncate">{sentenceSnippet(paragraphs[pi]?.[si], 26)}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {rightTab === "next" && (
                <div className="max-h-[min(560px,58dvh)] overflow-y-auto px-2.5 py-2.5">
                  {nextSection ? (
                    <div className="space-y-2">
                      <div className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                        <div className="flex items-center gap-1.5 text-[8px] tracking-widest text-stone-400">
                          <ChevronRight className="h-3 w-3" /> 下一节过渡框架
                        </div>
                        <p className="mt-1 text-[12px] font-medium text-stone-800">{nextSection.heading || "下一节"}</p>
                        <div className="mt-2 space-y-1.5">
                          {(nextSection.outline || []).map((item, index) => (
                            <div key={`${item.point}-${index}`} className="rounded-lg border border-stone-100 bg-white p-2">
                              <div className="flex items-start gap-1.5">
                                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] text-white" style={{ background: accent }}>
                                  {index + 1}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[10px] leading-relaxed text-stone-700">{item.point}</p>
                                  {item.evidence_needed && (
                                    <p className="mt-0.5 text-[9px] leading-relaxed text-amber-700">待补证据：{item.evidence_needed}</p>
                                  )}
                                  {item.citation_position && (
                                    <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">引用位置：{item.citation_position}</p>
                                  )}
                                  {item.suggested_search && (
                                    <button
                                      type="button"
                                      onClick={() => searchLiterature(item.suggested_search)}
                                      className="mt-1 inline-flex items-center gap-0.5 text-[8px] hover:underline"
                                      style={{ color: accent }}
                                    >
                                      <Search className="h-2.5 w-2.5" /> {item.suggested_search}
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={generateFramework}
                          disabled={busy || generating === "framework"}
                          className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-600 disabled:opacity-50"
                        >
                          {generating === "framework" ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <ChevronRight className="h-2.5 w-2.5" />}
                          重新生成框架
                        </button>
                        <button
                          type="button"
                          onClick={generateContinuation}
                          disabled={busy || generating === "continue"}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50"
                          style={{ background: accent }}
                        >
                          {generating === "continue" ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Wand2 className="h-2.5 w-2.5" />}
                          按框架续写一段
                        </button>
                      </div>
                      {continuation && (
                        <div className="rounded-xl border border-[#c9d5ef] bg-[#EEF2FF] p-2.5">
                          <div className="text-[8px] font-medium tracking-widest text-[#384877]">续写草稿 · 未插入</div>
                          <p className="mt-1 whitespace-pre-wrap text-[10px] leading-relaxed text-stone-700">{continuation}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={insertContinuation}
                              className="rounded-full bg-white px-2 py-0.5 text-[9px] font-medium text-[#384877]"
                            >
                              插入到文末
                            </button>
                            <button
                              type="button"
                              onClick={() => setAnalysis((prev) => prev ? { ...prev, continuation: "" } : prev)}
                              className="rounded-full px-2 py-0.5 text-[9px] text-stone-500"
                            >
                              丢弃
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#FAF9F7] px-3 py-4 text-center">
                      <p className="text-[10px] leading-relaxed text-stone-500">
                        还没有下一节框架。先做逐句分析，或点上方「下一节框架」，我会基于已写段落给出过渡结构、待补证据与引用位置。
                      </p>
                      <button
                        type="button"
                        onClick={generateFramework}
                        disabled={busy || generating === "framework"}
                        className="mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50"
                        style={{ background: accent }}
                      >
                        {generating === "framework" ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <ChevronRight className="h-2.5 w-2.5" />}
                        生成下一节框架
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-dashed border-stone-200 bg-white px-4 py-10 text-center">
          <BookOpen className="mx-auto h-6 w-6" style={{ color: accent }} />
          <p className="mt-2 text-[12px] font-medium text-stone-700">
            {materials.length > 0 ? "选择一份论文资料开始" : "上传一篇论文，或直接把正文粘贴进工作稿"}
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-stone-400">
            上传后左侧整篇展开，可直接编辑、续写；选中任意文字，右侧自动检索相关文献。扫描件读不出文字时，也可以直接粘贴正文或把文件拖进本页。
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-white"
              style={{ background: accent }}
            >
              <Upload className="h-3 w-3" /> 上传论文
            </button>
            <button
              type="button"
              onClick={() => setPasteOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] text-stone-600"
            >
              <PenLine className="h-3 w-3" /> 粘贴正文
            </button>
          </div>
          {materials.length > 0 && (
            <p className="mt-2 text-[9px] text-stone-400">也可以在上方资料条里选择一份已上传的论文。</p>
          )}
        </section>
      )}

      {pasteOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-stone-900/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!uploading) setPasteOpen(false);
          }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-3">
              <div>
                <h3 className="text-[14px] font-semibold text-stone-900">粘贴论文正文</h3>
                <p className="mt-0.5 text-[10px] leading-relaxed text-stone-400">
                  扫描件读不出文字时，把正文粘贴进来也能逐句分析；最多 20 万字。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                disabled={uploading}
                aria-label="关闭粘贴正文"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
              <input
                value={pasteName}
                onChange={(event) => setPasteName(event.target.value.slice(0, 120))}
                placeholder="论文标题（可选，方便在资料条里认出）"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-[12px] text-stone-700 placeholder:text-stone-300 focus:border-stone-300 focus:outline-none"
              />
              <textarea
                value={pasteText}
                onChange={(event) => setPasteText(event.target.value.slice(0, MAX_DRAFT_CHARS))}
                placeholder="把论文正文粘贴到这里，段落之间空一行即可…"
                className="min-h-[240px] w-full resize-y rounded-xl border border-stone-200 px-3 py-2.5 text-[12px] leading-[1.9] text-stone-700 placeholder:text-stone-300 focus:border-stone-300 focus:outline-none"
              />
              <p className="text-right text-[9px] text-stone-400">{pasteText.replace(/\s/g, "").length} 字</p>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-stone-200 px-4 py-3">
              <p className="text-[9px] leading-relaxed text-stone-400">原文会单独保留，编辑和续写不会覆盖它。</p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPasteOpen(false)}
                  disabled={uploading}
                  className="rounded-full px-3 py-1.5 text-[10px] text-stone-500 disabled:opacity-40"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={createTextMaterial}
                  disabled={uploading || pasteText.trim().length < 20}
                  className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[10px] font-medium text-white disabled:opacity-50"
                  style={{ background: accent }}
                >
                  {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <PenLine className="h-3 w-3" />}
                  {uploading ? "保存中…" : "开始分析"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
