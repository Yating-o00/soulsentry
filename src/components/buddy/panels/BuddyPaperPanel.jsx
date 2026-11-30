import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle, BookOpen, CheckCircle2, ChevronRight, ExternalLink, FileText, HelpCircle,
  Loader2, PenLine, Search, Sparkles, Trash2, Upload, X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import BuddyModuleIcon from "@/components/buddy/BuddyModuleIcon";
import { useBuddyAgent, useBuddyState } from "./shared";

const MAX_MATERIALS = 5;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.json,.html,.htm,.xlsx,.xls,.png,.jpg,.jpeg,.webp";

const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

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
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    try {
      const segmenter = new Intl.Segmenter("zh", { granularity: "sentence" });
      const segments = Array.from(segmenter.segment(cleaned));
      return segments
        .map((s) => s.segment.trim())
        .filter((s) => s.length > 0)
        .map((s) => (/[。！？；.!?]$/.test(s) ? s : `${s}。`));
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
  if (out.length === 0 && cleaned) return [cleaned];
  return out;
}

function parsePaper(text) {
  const rawParas = String(text || "")
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return rawParas.map((para) => segmentSentences(para)).filter((arr) => arr.length > 0);
}

function sentenceKey(paragraphIndex, sentenceIndex) {
  return `${paragraphIndex}:${sentenceIndex}`;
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

function RefCard({ ref, accent }) {
  return (
    <article className="rounded-xl border border-stone-100 bg-white p-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium leading-snug text-stone-800">{ref.authors || "文献"}</p>
        {ref.url && (
          <a
            href={ref.url}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 text-stone-400 hover:text-[#384877]"
            title={domainOf(ref.url)}
          >
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
      {ref.conclusion && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{ref.conclusion}</p>}
      {ref.url && (
        <p className="mt-1 truncate text-[9px] text-stone-400">{domainOf(ref.url)}</p>
      )}
    </article>
  );
}

export default function BuddyPaperPanel({ module, buddy, tint }) {
  const accent = tint?.[2] || "#384877";
  const queryClient = useQueryClient();
  const { call, calling } = useBuddyAgent(buddy.id);
  const { state, patch } = useBuddyState(buddy.id);
  const fileRef = useRef(null);

  const persisted = state?.paper_panels?.[module.id] || {};
  const [paperId, setPaperId] = useState(persisted.paper_id || null);
  const [paperText, setPaperText] = useState("");
  const [paragraphs, setParagraphs] = useState([]);
  const [analysis, setAnalysis] = useState(persisted.analysis || null);
  const [selectedKey, setSelectedKey] = useState(persisted.selected_key || null);
  const [detailMap, setDetailMap] = useState(persisted.detail_map || {});
  const [searchQuery, setSearchQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [loadingText, setLoadingText] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["buddy", buddy.id, "feature-materials", module.id],
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials`),
    enabled: !!buddy?.id && !!module?.id,
  });
  const materials = data?.materials || [];

  const { data: textData, isLoading: textLoading } = useQuery({
    queryKey: ["buddy", buddy.id, "feature-materials", module.id, paperId, "text"],
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/features/${module.id}/materials/${paperId}/text`),
    enabled: !!paperId && !!buddy?.id && !!module?.id,
  });

  useEffect(() => {
    if (textData?.material?.text) {
      const text = String(textData.material.text);
      setPaperText(text);
      setParagraphs(parsePaper(text));
    }
  }, [textData]);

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

  const flagsByKey = useMemo(() => {
    const map = new Map();
    if (!analysis?.sentence_flags) return map;
    for (const f of analysis.sentence_flags) {
      map.set(sentenceKey(f.paragraph_index, f.sentence_index), f);
    }
    return map;
  }, [analysis]);

  const allLiterature = useMemo(() => {
    const list = analysis?.literature ? [...analysis.literature] : [];
    return list;
  }, [analysis]);

  const selected = useMemo(() => {
    if (!selectedKey) return null;
    const [pi, si] = selectedKey.split(":").map(Number);
    const text = paragraphs[pi]?.[si] || "";
    return { paragraphIndex: pi, sentenceIndex: si, text };
  }, [selectedKey, paragraphs]);

  const selectedFlag = selectedKey ? flagsByKey.get(selectedKey) : null;
  const selectedDetail = selectedKey ? detailMap[selectedKey] : null;

  const busy = calling || uploading || textLoading;

  const upload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    if (materials.length >= MAX_MATERIALS) {
      toast.info(`这个功能最多保留 ${MAX_MATERIALS} 份参考资料，先删掉一份再加`);
      return;
    }
    setUploading(true);
    let added = 0;
    for (const file of files.slice(0, MAX_MATERIALS - materials.length)) {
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
          setPaperId(saved.material.id);
        }
      } catch (error) {
        toast.error(error?.data?.message || error?.message || `「${file.name}」没能加进参考资料`);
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
      if (paperId === id) {
        setPaperId(null);
        setPaperText("");
        setParagraphs([]);
      }
      toast.success("论文资料已移除");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "移除失败，再试一次");
    } finally {
      setDeletingId(null);
    }
  };

  const runAgent = async (action, extra = {}) => {
    if (calling) return null;
    setLoadingText(action === "analyze" ? "正在逐句分析论文与文献…" : action === "search" ? "正在检索文献…" : "正在补文献与改写…");
    try {
      const payload = {
        feature_id: module.id,
        action,
        literature: allLiterature,
        ...extra,
      };
      const result = await call({ mode: "paper", payload });
      return result;
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "分析失败，再试一次");
      return null;
    } finally {
      setLoadingText("");
    }
  };

  const analyzePaper = async () => {
    if (!paperText.trim()) {
      toast.info("先上传或选择一篇论文");
      return;
    }
    const result = await runAgent("analyze", { paper_text: paperText.slice(0, 5000) });
    if (!result) return;
    setAnalysis({
      reply: result.reply,
      title: result.title,
      literature: result.literature || [],
      sentence_flags: result.sentence_flags || [],
      next_section: result.next_section,
    });
    if (result.reply) toast.success(result.reply);
  };

  const searchLiterature = async (overrideQuery) => {
    const query = String(overrideQuery ?? searchQuery).trim();
    if (!query) return;
    const result = await runAgent("search", { query, paper_text: paperText.slice(0, 2000) });
    if (!result?.literature?.length) {
      toast.info("没检索到新的可引文献，换个关键词试试");
      return;
    }
    setSearchQuery(query);
    setAnalysis((prev) => ({
      ...prev,
      reply: result.reply || prev?.reply,
      title: result.title || prev?.title,
      literature: [...(prev?.literature || []), ...result.literature],
    }));
    toast.success(`新增 ${result.literature.length} 条文献`);
  };

  const selectSentence = async (paragraphIndex, sentenceIndex) => {
    const key = sentenceKey(paragraphIndex, sentenceIndex);
    setSelectedKey(key);
    if (detailMap[key]) return;
    const sentence = paragraphs[paragraphIndex]?.[sentenceIndex] || "";
    const context = [
      paragraphs[paragraphIndex]?.[sentenceIndex - 1],
      sentence,
      paragraphs[paragraphIndex]?.[sentenceIndex + 1],
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 1200);
    const result = await runAgent("sentence", {
      sentence,
      sentence_context: context,
      paper_text: paperText.slice(0, 3000),
    });
    if (!result?.sentence_detail) return;
    setDetailMap((prev) => ({ ...prev, [key]: result.sentence_detail }));
  };

  return (
    <div className="space-y-3">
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
              <span className="shrink-0 rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[8px] text-[#384877]">
                论文修改
              </span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-stone-400">
              {module.hint || "左侧上传论文，右侧检索文献；逐句对应、标出依据、给改写与过渡框架。"}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-600">
              <FileText className="h-3 w-3" /> 论文资料
              <span className="font-normal text-stone-400">{materials.length}/{MAX_MATERIALS}</span>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading || materials.length >= MAX_MATERIALS}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[9px] text-stone-500 disabled:opacity-40"
            >
              {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
              {uploading ? "上传中" : "上传"}
            </button>
          </div>
          {isLoading ? (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-stone-400">
              <Loader2 className="h-3 w-3 animate-spin" /> 正在读资料…
            </p>
          ) : materials.length === 0 ? (
            <p className="mt-1.5 text-[10px] leading-relaxed text-stone-400">
              上传你的论文（PDF / Word / 文本），左侧会显示段落与逐句解析。
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1">
              {materials.map((material) => (
                <li
                  key={material.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1.5",
                    paperId === material.id ? "bg-white ring-1 ring-[#384877]/20" : "bg-white"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setPaperId(material.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <FileText className="h-3 w-3 shrink-0 text-stone-400" />
                    <span className={cn("min-w-0 flex-1 truncate text-[10px]", paperId === material.id ? "text-[#384877]" : "text-stone-600")}>
                      {material.name}
                    </span>
                  </button>
                  <span className="shrink-0 text-[8px] text-stone-400">{materialDate(material.created_at)}</span>
                  <button
                    type="button"
                    onClick={() => removeMaterial(material.id)}
                    disabled={deletingId === material.id}
                    aria-label={`移除 ${material.name}`}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-stone-50 hover:text-rose-500 disabled:opacity-40"
                  >
                    {deletingId === material.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                  </button>
                </li>
              ))}
            </ul>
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

        {analysis?.reply && (
          <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2 text-[11px] leading-relaxed text-stone-700">
            <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-medium" style={{ color: accent }}>
              <Sparkles className="h-3 w-3" /> {analysis.title || "分析结果"}
            </span>
            {analysis.reply}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={analyzePaper}
            disabled={!paperText.trim() || busy}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium text-white disabled:opacity-50"
            style={{ background: accent }}
          >
            {busy && loadingText.includes("分析") ? <Loader2 className="h-3 w-3 animate-spin" /> : <BookOpen className="h-3 w-3" />}
            开始逐句分析
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2 py-1">
            <Search className="h-3 w-3 shrink-0 text-stone-400" />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value.slice(0, 120))}
              onKeyDown={(event) => {
                if (event.key === "Enter") searchLiterature();
              }}
              placeholder="检索更多文献…"
              className="min-w-0 flex-1 bg-transparent text-[11px] text-stone-700 placeholder:text-stone-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={searchLiterature}
              disabled={!searchQuery.trim() || busy}
              className="shrink-0 text-[10px] font-medium disabled:opacity-40"
              style={{ color: accent }}
            >
              检索
            </button>
          </div>
        </div>
      </section>

      {paperText && paragraphs.length > 0 && (
        <section className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* 左侧：论文原文 */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <SectionTitle icon={FileText}>论文原文</SectionTitle>
              <span className="text-[9px] text-stone-400">逐句点击可查看文献与改写</span>
            </div>
            <div className="max-h-[min(640px,60dvh)] space-y-3 overflow-y-auto pr-1">
              {paragraphs.map((sentences, pi) => (
                <p key={pi} className="text-[12px] leading-relaxed text-stone-700">
                  {sentences.map((sentence, si) => {
                    const key = sentenceKey(pi, si);
                    const flag = flagsByKey.get(key);
                    const meta = statusMeta(flag?.status || "needs_support");
                    const isSelected = selectedKey === key;
                    return (
                      <span
                        key={si}
                        onClick={() => selectSentence(pi, si)}
                        className={cn(
                          "mx-0.5 inline cursor-pointer rounded px-1 py-0.5 transition-colors",
                          isSelected ? "ring-1 ring-[#384877]" : "hover:bg-stone-100",
                          flag ? meta.bg : ""
                        )}
                        title={flag ? `${meta.label}：${flag.note || ""}` : ""}
                      >
                        {sentence}
                        {flag && (
                          <span
                            className={cn("ml-0.5 inline-block h-1.5 w-1.5 rounded-full align-middle", meta.dot)}
                          />
                        )}
                      </span>
                    );
                  })}
                </p>
              ))}
            </div>
            {flagsByKey.size > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 text-[9px]">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> 有依据
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> 待补证据
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> 待重写
                </span>
              </div>
            )}
          </div>

          {/* 右侧：文献与改写 */}
          <div className="space-y-3">
            {selected ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <SectionTitle icon={PenLine}>选中句子</SectionTitle>
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-stone-300 hover:bg-stone-50 hover:text-stone-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <p className="rounded-xl bg-[#FAF9F7] p-2.5 text-[11px] leading-relaxed text-stone-700">
                  {selected.text}
                </p>
                {selectedFlag && (
                  <div className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px]", selectedFlag.status === "supported" ? "border-emerald-100 bg-emerald-50 text-emerald-700" : selectedFlag.status === "stuck" ? "border-rose-100 bg-rose-50 text-rose-700" : "border-amber-100 bg-amber-50 text-amber-700")}>
                    {React.createElement(statusMeta(selectedFlag.status).icon, { className: "h-3 w-3" })}
                    {statusMeta(selectedFlag.status).label}
                    {selectedFlag.note && ` · ${selectedFlag.note}`}
                  </div>
                )}

                {calling && !selectedDetail ? (
                  <p className="mt-3 flex items-center gap-1 text-[10px] text-stone-400">
                    <Loader2 className="h-3 w-3 animate-spin" /> 正在补文献与改写…
                  </p>
                ) : (
                  <>
                    {(selectedDetail?.refs?.length > 0 || selectedFlag?.refs?.length > 0) && (
                      <div className="mt-3">
                        <SectionTitle icon={BookOpen}>可引文献</SectionTitle>
                        <div className="space-y-2">
                          {(selectedDetail?.refs || selectedFlag?.refs || []).map((ref, idx) => (
                            <RefCard key={idx} ref={ref} accent={accent} />
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedDetail?.rewrites?.length > 0 && (
                      <div className="mt-3">
                        <SectionTitle icon={PenLine}>学术改写</SectionTitle>
                        <div className="space-y-2">
                          {selectedDetail.rewrites.map((rw, idx) => (
                            <div key={idx} className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                              <p className="text-[11px] leading-relaxed text-stone-700">{rw.text}</p>
                              <div className="mt-1.5 flex flex-wrap gap-1 text-[9px]">
                                <span className="rounded-full bg-white px-1.5 py-0.5 text-stone-500">{rw.tone || "学术语气"}</span>
                                <span className="rounded-full bg-white px-1.5 py-0.5 text-stone-500">{rw.journal || "期刊风格"}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {selectedDetail?.transition_note && (
                      <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                        <SectionTitle icon={ChevronRight}>衔接建议</SectionTitle>
                        <p className="text-[10px] leading-relaxed text-stone-600">{selectedDetail.transition_note}</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-stone-200 bg-white p-4 text-center">
                <p className="text-[11px] text-stone-500">点击左侧任意句子，查看可引文献、改写与衔接建议。</p>
              </div>
            )}

            {analysis?.next_section && (
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <SectionTitle icon={Sparkles}>下一节过渡框架</SectionTitle>
                <p className="text-[12px] font-medium text-stone-800">{analysis.next_section.heading || "下一节"}</p>
                <div className="mt-2 space-y-2">
                  {analysis.next_section.outline?.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                      <div className="flex items-start gap-2">
                        <span
                          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] text-white"
                          style={{ background: accent }}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] leading-relaxed text-stone-700">{item.point}</p>
                          {item.evidence_needed && (
                            <p className="mt-1 text-[10px] text-amber-700">待补证据：{item.evidence_needed}</p>
                          )}
                          {item.citation_position && (
                            <p className="mt-0.5 text-[10px] text-stone-500">引用位置：{item.citation_position}</p>
                          )}
                          {item.suggested_search && (
                            <button
                              type="button"
                              onClick={() => searchLiterature(item.suggested_search)}
                              className="mt-1 inline-flex items-center gap-0.5 text-[9px] hover:underline"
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
            )}

            {allLiterature.length > 0 && (
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <SectionTitle icon={BookOpen}>文献卡片</SectionTitle>
                <div className="max-h-[min(360px,40dvh)] space-y-2 overflow-y-auto pr-1">
                  {allLiterature.map((ref, idx) => (
                    <RefCard key={`${ref.title}-${idx}`} ref={ref} accent={accent} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {paperId && !paperText && textLoading && (
        <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-stone-200 bg-white p-6 text-[11px] text-stone-400">
          <Loader2 className="h-4 w-4 animate-spin" /> 正在读取论文文本…
        </div>
      )}
    </div>
  );
}
