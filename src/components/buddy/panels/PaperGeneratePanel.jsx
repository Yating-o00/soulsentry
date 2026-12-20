// 论文搭子 · 生成论文：
// 用户提出主题 → AI 同时检索上传资料库与联网来源，先组织论文结构 →
// 用户确认/微调结构后生成初步论文方案 → 确认方案后同步到「论文修改」逐字编辑。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle, ArrowDown, ArrowUp, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight, Copy,
  Database, ExternalLink, FileText, Files, LibraryBig, Loader2, PenLine, Plus, RefreshCw, Search,
  Sparkles, Trash2, Upload, Wand2, X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import BuddyModuleIcon from "@/components/buddy/BuddyModuleIcon";
import FullTextBlock from "./FullTextBlock";
import { useBuddyAgent, useBuddyState } from "./shared";
import {
  draftSectionsToOutline,
  filterPaperMaterials,
  formatGeneratedPaperText,
  joinPaperKeywords,
  outlineForPayload,
  paperFeatureFromModules,
  paperTextStats,
  paperWorkingSnapshot,
  parsePaperWorkingSnapshot,
  splitPaperCitations,
  splitPaperKeywords,
} from "@/lib/paperGeneration";

const ACCEPT = ".pdf,.doc,.docx,.wps,.wpt,.rtf,.odt,.pptx,.txt,.md,.csv,.json,.html,.htm,.xlsx,.xls,.png,.jpg,.jpeg,.webp,.caj";

const TOPIC_EXAMPLES = [
  "人工智能对高校教学的影响",
  "短视频使用与大学生睡眠质量的关系",
  "城市社区绿色空间的健康效益",
];

const PAPER_TYPES = ["课程论文", "文献综述", "开题报告", "研究设计", "期刊论文"];

const QUICK_REVISIONS = [
  "补充近三年权威数据和年份",
  "加强文献综述与理论框架",
  "写清研究方法、数据口径与局限",
  "语言更学术、论证更紧凑",
];

function SectionLabel({ children, icon: Icon }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400">
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </div>
  );
}

function StepBadge({ step, label, active = false }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold",
          active ? "bg-[#384877] text-white" : "bg-[#eef2fb] text-[#384877]"
        )}
      >
        {step}
      </span>
      <span className="text-[11px] font-semibold tracking-wide text-stone-800">{label}</span>
    </div>
  );
}

function ReferenceList({ references = [], accent }) {
  const list = Array.isArray(references) ? references.filter(Boolean) : [];
  if (list.length === 0) return null;
  return (
    <div className="space-y-1.5">
      {list.map((ref, index) => (
        <div key={`${ref.url || ref.title || index}-${index}`} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
          <div className="flex items-start gap-2">
            <span
              className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-medium text-white"
              style={{ backgroundColor: accent }}
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1">
                <p className="text-[10.5px] font-medium leading-snug text-stone-800">{ref.title || "来源"}</p>
                {ref.quality && (
                  <span className="shrink-0 rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[7.5px] text-[#384877]">{ref.quality}</span>
                )}
              </div>
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">
                {[ref.authors, ref.year, ref.source].filter(Boolean).join(" · ") || "作者/年份待核对"}
              </p>
              {ref.conclusion && <p className="mt-0.5 text-[9.5px] leading-relaxed text-stone-600">{ref.conclusion}</p>}
              {ref.quote && (
                <blockquote className="mt-1 rounded-lg border-l-2 bg-[#FAF9F7] px-2 py-1 text-[9px] leading-relaxed text-stone-600" style={{ borderColor: `${accent}70` }}>
                  “{ref.quote}”
                </blockquote>
              )}
              {ref.url && (
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex max-w-full items-center gap-1 text-[8.5px] font-medium hover:underline"
                  style={{ color: accent }}
                >
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">查看来源</span>
                </a>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function NotesList({ title, items = [], accent }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (list.length === 0) return null;
  return (
    <div>
      <div className="mb-1 text-[9px] font-medium tracking-widest text-stone-400">{title}</div>
      <ul className="space-y-1">
        {list.map((item, index) => (
          <li key={`${item}-${index}`} className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-stone-600">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdviceList({ items = [], accent }) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (list.length === 0) return null;
  return (
    <div className="rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2.5">
      <div className="mb-1.5 flex items-center gap-1 text-[9px] font-medium tracking-widest text-[#4d6180]">
        <Sparkles className="h-3 w-3" /> 专业性指导
      </div>
      <ul className="space-y-1.5">
        {list.map((item, index) => (
          <li key={`${item}-${index}`} className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-stone-600">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DataSourceList({ sources = [], accent }) {
  const list = Array.isArray(sources) ? sources.filter(Boolean) : [];
  if (list.length === 0) return null;
  return (
    <div>
      <SectionLabel icon={Database}>数据来源与检索依据（{list.length}）</SectionLabel>
      <div className="space-y-1.5">
        {list.map((source, index) => (
          <div key={`${source.url || source.name}-${index}`} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-medium leading-snug text-stone-800">{source.name || source.publisher}</span>
              {source.quality && (
                <span className="shrink-0 rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[7.5px] text-[#384877]">{source.quality}</span>
              )}
            </div>
            {(source.publisher || source.year) && (
              <p className="mt-0.5 text-[8.5px] text-stone-500">{[source.publisher, source.year].filter(Boolean).join(" · ")}</p>
            )}
            {source.usage && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-600">{source.usage}</p>}
            {source.url && (
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex max-w-full items-center gap-1 text-[8.5px] font-medium hover:underline"
                style={{ color: accent }}
              >
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">查看数据/报告来源</span>
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PaperGeneratePanel({ buddy, profile, tint, modules = [], onOpenModule = null }) {
  const accent = tint?.[2] || "#384877";
  const queryClient = useQueryClient();
  const { state, patchAsync } = useBuddyState(buddy.id);
  const { call, calling } = useBuddyAgent(buddy.id);
  const fileRef = useRef(null);
  const draftRef = useRef(null);
  const paperFeature = useMemo(() => paperFeatureFromModules(modules), [modules]);

  const [topic, setTopic] = useState("");
  const [requirements, setRequirements] = useState("");
  const [materialsQuery, setMaterialsQuery] = useState("");
  const [selectedMaterialIds, setSelectedMaterialIds] = useState([]);
  const [previewMaterialId, setPreviewMaterialId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(true);

  const [outlineResult, setOutlineResult] = useState(null);
  const [editedOutline, setEditedOutline] = useState([]);
  const [outlineEditing, setOutlineEditing] = useState(false);
  const [draftResult, setDraftResult] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");
  const [draftEditing, setDraftEditing] = useState(false);

  const lastSync = state?.paper_generator?.last_sync || null;
  const workingKey = useMemo(() => `soulsentry_paper_generator_${buddy.id}`, [buddy.id]);
  const hydratedRef = useRef(false);

  // 本机保存工作区：刷新/切换栏目后，主题、结构、初稿与手动调整都不丢。
  useEffect(() => {
    hydratedRef.current = false;
    try {
      const saved = parsePaperWorkingSnapshot(window.localStorage.getItem(workingKey));
      if (saved) {
        setTopic(saved.topic || "");
        setRequirements(saved.requirements || "");
        setSelectedMaterialIds(saved.selectedMaterialIds || []);
        setOutlineResult(saved.outlineResult || null);
        setEditedOutline(Array.isArray(saved.editedOutline) ? saved.editedOutline : []);
        setDraftResult(saved.draftResult || null);
        setRevisionNote(saved.revisionNote || "");
      }
    } catch {
      // 浏览器禁用本地存储时继续使用当前会话
    }
    const timer = window.setTimeout(() => {
      hydratedRef.current = true;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [workingKey]);

  useEffect(() => {
    if (!hydratedRef.current) return undefined;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(workingKey, JSON.stringify(paperWorkingSnapshot({
          topic,
          requirements,
          revisionNote,
          selectedMaterialIds,
          outlineResult,
          editedOutline,
          draftResult,
        })));
      } catch {
        // 超出本地存储上限时忽略，不影响当前编辑
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [workingKey, topic, requirements, revisionNote, selectedMaterialIds, outlineResult, editedOutline, draftResult]);

  const { data: libraryData, isLoading: libraryLoading } = useQuery({
    queryKey: ["buddy", buddy.id, "paper-materials"],
    queryFn: () => httpRequest(`/api/buddies/${buddy.id}/paper-materials`),
    enabled: !!buddy?.id,
  });
  const materials = libraryData?.materials || [];
  const filteredMaterials = useMemo(() => filterPaperMaterials(materials, materialsQuery), [materials, materialsQuery]);
  const totalChars = Number(libraryData?.total_chars) || materials.reduce((sum, item) => sum + (Number(item.chars) || 0), 0);
  const busy = calling || uploading || syncing || Boolean(busyAction);

  const refreshLibrary = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "paper-materials"] });
    queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "materials"] });
  }, [buddy.id, queryClient]);

  const toggleMaterial = (id) => {
    setSelectedMaterialIds((current) => (
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    ));
  };

  const selectAllVisible = () => {
    setSelectedMaterialIds((current) => [...new Set([...current, ...filteredMaterials.map((item) => item.id)])]);
  };

  const uploadFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0 || uploading) return;
    setUploading(true);
    let added = 0;
    const newIds = [];
    for (const file of files) {
      try {
        const formData = new FormData();
        formData.append("file", file);
        const uploaded = await httpRequest("/api/uploads", { method: "POST", body: formData });
        const body = {
          file_url: uploaded.file_url,
          name: uploaded.file_name || file.name,
          type: uploaded.file_type || file.type,
        };
        let created = null;
        try {
          created = await httpRequest(`/api/buddies/${buddy.id}/materials`, { method: "POST", body });
        } catch (firstError) {
          if (!paperFeature?.id) throw firstError;
          created = await httpRequest(`/api/buddies/${buddy.id}/features/${paperFeature.id}/materials`, { method: "POST", body });
        }
        if (created?.material?.id) newIds.push(created.material.id);
        added += 1;
      } catch (error) {
        toast.error(error?.data?.message || error?.message || `「${file.name}」上传失败`);
      }
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (added > 0) {
      if (newIds.length > 0) {
        setSelectedMaterialIds((current) => [...new Set([...current, ...newIds])]);
      }
      refreshLibrary();
      toast.success(draftResult
        ? `已新增 ${added} 份资料并自动勾选；点「按调整说明更新方案」或「重新生成」即可用上新资料`
        : `已收下 ${added} 份资料并自动勾选，进入${buddy.name}的资料库`);
    }
  };

  const appendRequirement = (label) => {
    setRequirements((current) => {
      const value = String(current || "").trim();
      if (!value) return `${label}方向`;
      if (value.includes(label)) return value;
      return `${value}；${label}方向`.slice(0, 800);
    });
  };

  const generateOutline = async () => {
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      toast.info("先写下一个论文主题");
      return;
    }
    if (busy) return;
    setBusyAction("outline");
    setDraftResult(null);
    try {
      const result = await call({
        mode: "paper_generate",
        payload: {
          action: "outline",
          topic: cleanTopic.slice(0, 300),
          requirements: requirements.trim().slice(0, 800),
          material_ids: selectedMaterialIds,
        },
      });
      const outline = Array.isArray(result?.outline) ? result.outline : [];
      if (!result || outline.length === 0) {
        toast.info(result?.reply || "这次没有整理出结构，可以调整主题或资料后重试");
        return;
      }
      setOutlineResult(result);
      setEditedOutline(outline.map((item, index) => ({ ...item, id: item.id || `s${index + 1}` })));
      setOutlineEditing(false);
      toast.success(result.degraded ? "已保留部分结构，可以稍后重试补充" : "论文结构已生成，可以调整后生成初步方案");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "生成论文结构失败，再试一次");
    } finally {
      setBusyAction("");
    }
  };

  const generateDraft = async (options = {}) => {
    const isRevision = Boolean(options?.revision) && Boolean(draftResult);
    if (isRevision && !revisionNote.trim()) {
      toast.info("先写下想调整的方向，例如补充近三年数据、加强研究方法或精简语言");
      return;
    }
    const outline = isRevision && draftResult?.sections?.length
      ? draftSectionsToOutline(draftResult)
      : outlineForPayload(editedOutline);
    if (outline.length === 0) {
      toast.info("先生成论文结构");
      return;
    }
    if (busy) return;
    setBusyAction(isRevision ? "revise" : "draft");
    try {
      const result = await call({
        mode: "paper_generate",
        payload: {
          action: "draft",
          topic: topic.trim().slice(0, 300),
          requirements: requirements.trim().slice(0, 800),
          outline,
          material_ids: selectedMaterialIds,
          ...(isRevision ? {
            revision_instruction: revisionNote.trim().slice(0, 800),
            current_draft: {
              title: draftResult.title || "",
              abstract: draftResult.abstract || "",
              sections: (Array.isArray(draftResult.sections) ? draftResult.sections : []).slice(0, 16).map((section) => ({
                title: section.title || "",
                content: String(section.content || "").slice(0, 1200),
              })),
            },
          } : {}),
        },
      });
      if (!result || (!Array.isArray(result.sections) || result.sections.length === 0)) {
        toast.info(result?.reply || "这次没有生成正文，可以再试一次");
        return;
      }
      setDraftResult(result);
      setDraftEditing(false);
      if (isRevision) setRevisionNote("");
      toast.success(result.degraded
        ? "已生成部分方案，可以稍后重试补充"
        : isRevision
          ? "已按调整说明更新方案，可继续手动调整或同步到论文修改"
          : "初步论文方案已生成；还可以继续上传资料、调整结构或直接修改内容");
      window.setTimeout(() => draftRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "生成初步方案失败，再试一次");
    } finally {
      setBusyAction("");
    }
  };

  const updateOutlineItem = (index, patch) => {
    setEditedOutline((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  };

  const removeOutlineItem = (index) => {
    setEditedOutline((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const updateDraft = (patch) => {
    setDraftResult((current) => (current ? { ...current, ...patch } : current));
  };

  const updateDraftSection = (index, patch) => {
    setDraftResult((current) => {
      if (!current) return current;
      const sections = Array.isArray(current.sections) ? current.sections : [];
      return {
        ...current,
        sections: sections.map((section, sectionIndex) => (sectionIndex === index ? { ...section, ...patch } : section)),
      };
    });
  };

  const addDraftSection = (afterIndex = null) => {
    setDraftResult((current) => {
      if (!current) return current;
      const sections = Array.isArray(current.sections) ? [...current.sections] : [];
      const insertAt = afterIndex == null ? sections.length : afterIndex + 1;
      sections.splice(insertAt, 0, { title: "新章节", content: "", citations: [] });
      return { ...current, sections };
    });
  };

  const removeDraftSection = (index) => {
    setDraftResult((current) => {
      if (!current) return current;
      const sections = Array.isArray(current.sections) ? current.sections : [];
      return { ...current, sections: sections.filter((_, sectionIndex) => sectionIndex !== index) };
    });
  };

  const moveDraftSection = (index, direction) => {
    setDraftResult((current) => {
      if (!current) return current;
      const sections = Array.isArray(current.sections) ? [...current.sections] : [];
      const target = index + direction;
      if (target < 0 || target >= sections.length) return current;
      [sections[index], sections[target]] = [sections[target], sections[index]];
      return { ...current, sections };
    });
  };

  const toggleDraftEditing = () => {
    if (draftEditing) {
      setDraftEditing(false);
      toast.success("已保存你对结构与内容的调整");
    } else {
      setDraftEditing(true);
    }
  };

  const syncToPaper = async () => {
    if (!draftResult || syncing) return;
    const text = formatGeneratedPaperText(draftResult);
    if (!text || text.replace(/\s/g, "").length < 30) {
      toast.info("方案内容太少，先重新生成一份完整方案");
      return;
    }
    if (!paperFeature?.id) {
      toast.error("这颗搭子还没有「论文修改」功能，请先在页面模块里添加「修改论文」后再同步");
      return;
    }
    setSyncing(true);
    try {
      const title = String(draftResult.title || topic || "未命名论文").trim().slice(0, 80);
      const saved = await httpRequest(`/api/buddies/${buddy.id}/features/${paperFeature.id}/materials/text`, {
        method: "POST",
        body: { name: `论文初稿 · ${title}`, text: text.slice(0, 2_000_000) },
      });
      const materialId = saved?.material?.id;
      if (!materialId) throw new Error("没有返回同步后的论文资料");
      await patchAsync({
        paper_panels: {
          [paperFeature.id]: { paper_id: materialId, analysis: null, selected_key: null, detail_map: {} },
        },
        paper_generator: {
          last_sync: {
            material_id: materialId,
            title,
            topic: topic.trim().slice(0, 200),
            feature_id: paperFeature.id,
            at: new Date().toISOString(),
          },
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["buddy", buddy.id, "feature-materials", paperFeature.id] });
      queryClient.removeQueries({ queryKey: ["buddy", buddy.id, "feature-paper-draft", paperFeature.id, materialId] });
      toast.success("已同步到论文修改，可以直接逐字编辑了");
      if (onOpenModule) onOpenModule(paperFeature.id);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "同步到论文修改失败，再试一次");
    } finally {
      setSyncing(false);
    }
  };

  const copyDraft = async () => {
    if (!draftResult) return;
    try {
      await navigator.clipboard.writeText(formatGeneratedPaperText(draftResult));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      toast.success("已复制完整论文方案");
    } catch (_error) {
      toast.info("浏览器不允许复制，可以手动全选复制");
    }
  };

  const outlineTitle = outlineResult?.title || draftResult?.title || "";
  const outlineAbstract = outlineResult?.abstract || "";
  const outlineKeywords = Array.isArray(outlineResult?.keywords) ? outlineResult.keywords : [];
  const allReferences = useMemo(() => {
    const source = draftResult?.references?.length ? draftResult.references : outlineResult?.references || [];
    return Array.isArray(source) ? source.filter(Boolean) : [];
  }, [draftResult, outlineResult]);
  const usedMaterials = useMemo(() => {
    const list = draftResult?.materials || outlineResult?.materials || [];
    return Array.isArray(list) ? list : [];
  }, [draftResult, outlineResult]);
  const draftStats = useMemo(() => (draftResult ? paperTextStats(draftResult) : null), [draftResult]);
  const outlineStats = useMemo(() => (outlineResult ? paperTextStats(outlineResult) : null), [outlineResult]);

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${accent}12`, color: accent }}
          >
            <BuddyModuleIcon module={{ icon: "file-pen-line", type: "paper_generate" }} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-[15px] font-semibold text-stone-900">生成论文</h2>
              <span className="shrink-0 rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[8px] text-[#384877]">先结构 · 再方案 · 可持续调整</span>
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-stone-400">
              提出论文主题后，搭子会检索你的资料库，并联合学术数据库与联网检索（学术文献、权威数据与统计、政策报告、国际研究）给出专业依据；先生成结构，再生成初步方案，之后仍可继续上传资料、手动调整结构与内容，或按调整说明更新方案，最后同步到「论文修改」逐字打磨。
            </p>
          </div>
        </div>

        {lastSync?.material_id && paperFeature && modules.some((module) => module.id === lastSync.feature_id) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2">
            <div className="min-w-0 text-[10px] leading-relaxed text-stone-600">
              上次已同步《{lastSync.title || "论文初稿"}》到论文修改
              <span className="ml-1 text-stone-400">{lastSync.topic ? `· ${lastSync.topic}` : ""}</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenModule?.(lastSync.feature_id)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[9px] font-medium text-[#384877] ring-1 ring-[#dce5f3]"
            >
              继续修改 <ChevronRight className="h-2.5 w-2.5" />
            </button>
          </div>
        )}
      </section>

      {/* 1. 主题与资料 */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <StepBadge step="1" label="主题与资料" active={!outlineResult || outlineEditing} />
          <span className="text-[9px] text-stone-400">
            资料库 {libraryLoading ? "…" : `${materials.length} 份 · 共 ${totalChars} 字`}
          </span>
        </div>

        <div className="mt-3">
          <label className="block">
            <span className="text-[9px] tracking-widest text-stone-400">论文主题</span>
            <textarea
              value={topic}
              onChange={(event) => setTopic(event.target.value.slice(0, 300))}
              rows={2}
              placeholder="例如：人工智能对高校教学的影响"
              className="mt-1 w-full resize-none rounded-xl border border-stone-200 bg-white px-3 py-2 text-[12px] leading-relaxed text-stone-800 outline-none placeholder:text-stone-300 focus:border-[#384877]"
            />
          </label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {TOPIC_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setTopic(example)}
                className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8.5px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] tracking-widest text-stone-400">补充要求（可选）</span>
            {PAPER_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => appendRequirement(type)}
                className="rounded-full border border-[#dbe4f3] bg-[#f7f9fd] px-2 py-0.5 text-[8px] text-[#4d6180] hover:bg-[#eef3fb]"
              >
                {type}
              </button>
            ))}
          </div>
          <textarea
            value={requirements}
            onChange={(event) => setRequirements(event.target.value.slice(0, 800))}
            rows={2}
            placeholder="可选：字数、语言、学科方向、引用格式、必须包含的章节或数据…"
            className="mt-1.5 w-full resize-none rounded-xl border border-stone-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-stone-700 outline-none placeholder:text-stone-300 focus:border-[#384877]"
          />
        </div>

        {/* 资料库 */}
        <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setLibraryOpen((value) => !value)}
              className="flex items-center gap-1.5 text-[10px] font-medium text-stone-600"
            >
              <LibraryBig className="h-3 w-3" /> 论文资料库
              <span className="font-normal text-stone-400">{materials.length} 份</span>
              {libraryOpen ? <ChevronDown className="h-3 w-3 text-stone-400" /> : <ChevronRight className="h-3 w-3 text-stone-400" />}
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex min-h-[24px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[9px] text-stone-500 disabled:opacity-40"
              >
                {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                {uploading ? "上传中" : "上传资料"}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              multiple
              className="hidden"
              onChange={(event) => uploadFiles(event.target.files)}
            />
          </div>

          {libraryOpen && (
            <div className="mt-2">
              <div className="flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2 py-1">
                <Search className="h-3 w-3 shrink-0 text-stone-400" />
                <input
                  value={materialsQuery}
                  onChange={(event) => setMaterialsQuery(event.target.value.slice(0, 80))}
                  placeholder="按文件名筛选资料…"
                  className="min-w-0 flex-1 bg-transparent text-[10px] text-stone-700 outline-none placeholder:text-stone-300"
                />
              </div>

              {libraryLoading ? (
                <p className="mt-2 flex items-center gap-1 text-[10px] text-stone-400">
                  <Loader2 className="h-3 w-3 animate-spin" /> 正在读取资料库…
                </p>
              ) : materials.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-stone-200 bg-white/70 px-2.5 py-3 text-center text-[9.5px] leading-relaxed text-stone-400">
                  还没有资料。上传论文、笔记、数据或PDF均可；资料数量不限，之后在论文搭子里随时可以查阅全文。
                </p>
              ) : (
                <>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[8.5px] text-stone-400">
                    <span>
                      {selectedMaterialIds.length > 0
                        ? `已勾选 ${selectedMaterialIds.length} 份，将优先以全文交给 AI`
                        : "未勾选时，AI 会自动按主题从全部资料中检索相关片段"}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <button type="button" onClick={selectAllVisible} className="text-[#384877] hover:underline">全选</button>
                      {selectedMaterialIds.length > 0 && (
                        <button type="button" onClick={() => setSelectedMaterialIds([])} className="text-stone-400 hover:underline">清空</button>
                      )}
                    </span>
                  </div>
                  <div className="mt-1.5 max-h-56 space-y-1 overflow-y-auto pr-0.5">
                    {filteredMaterials.length === 0 ? (
                      <p className="rounded-lg bg-white px-2.5 py-2 text-center text-[9px] text-stone-400">没有匹配「{materialsQuery}」的资料</p>
                    ) : filteredMaterials.map((material) => {
                      const selected = selectedMaterialIds.includes(material.id);
                      const previewing = previewMaterialId === material.id;
                      return (
                        <div key={material.id} className={cn("rounded-lg border bg-white", selected ? "border-[#384877]/40" : "border-stone-100")}>
                          <div className="flex items-center gap-2 px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() => toggleMaterial(material.id)}
                              aria-pressed={selected}
                              aria-label={`${selected ? "取消选择" : "选择"} ${material.name}`}
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                                selected ? "border-[#384877] bg-[#384877] text-white" : "border-stone-300 bg-white"
                              )}
                            >
                              {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                            </button>
                            <FileText className="h-3 w-3 shrink-0 text-stone-400" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[10px] text-stone-700">{material.name}</p>
                              <p className="text-[8px] text-stone-400">
                                {(material.chars || 0).toLocaleString()} 字 · {material.scope_label || "资料库"}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewMaterialId(previewing ? null : material.id)}
                              className="shrink-0 rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
                            >
                              {previewing ? "收起全文" : "看全文"}
                            </button>
                          </div>
                          {previewing && (
                            <div className="border-t border-stone-100 p-1.5">
                              <FullTextBlock
                                source={{ type: "material", material_id: material.id, name: material.name }}
                                buddyId={buddy.id}
                                tint={tint}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={generateOutline}
          disabled={!topic.trim() || busy}
          className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full text-[12px] font-medium text-white transition-opacity active:opacity-85 disabled:opacity-45"
          style={{ background: accent }}
        >
          {busyAction === "outline" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          {busyAction === "outline" ? "正在检索学术文献、权威数据与官方报告，组织论文结构…" : outlineResult ? "重新生成论文结构" : "生成论文结构"}
        </button>
        {busyAction === "outline" && (
          <p className="mt-1.5 text-center text-[9px] leading-relaxed text-stone-400">
            会读取资料库（{materials.length} 份），并多路检索学术数据库、权威统计与官方报告，通常需要 15–40 秒
          </p>
        )}
      </section>

      {/* 2. 论文结构 */}
      {outlineResult && (
        <section className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StepBadge step="2" label="论文结构" active={!draftResult} />
            <div className="flex flex-wrap items-center gap-1.5">
              {outlineStats && (
                <span className="rounded-full bg-stone-50 px-2 py-0.5 text-[8px] text-stone-400">
                  {editedOutline.length} 节 · 建议约 {editedOutline.reduce((sum, item) => sum + (Number(item.word_count) || 0), 0) || "—"} 字
                </span>
              )}
              <button
                type="button"
                onClick={() => setOutlineEditing((value) => !value)}
                className={cn(
                  "inline-flex min-h-[26px] items-center gap-1 rounded-full border px-2.5 text-[9px]",
                  outlineEditing ? "border-[#384877] bg-[#f6f8fd] text-[#384877]" : "border-stone-200 text-stone-500"
                )}
              >
                <PenLine className="h-2.5 w-2.5" /> {outlineEditing ? "完成修改" : "修改结构"}
              </button>
            </div>
          </div>

          {outlineResult.reply && (
            <div className="mt-2.5 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2 text-[10.5px] leading-relaxed text-stone-700">
              <span className="mr-1 inline-flex items-center gap-1 font-medium" style={{ color: accent }}>
                <Sparkles className="h-3 w-3" /> 结构思路
              </span>
              {outlineResult.reply}
            </div>
          )}

          {(outlineTitle || outlineAbstract) && (
            <div className="mt-2.5 rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2.5">
              {outlineTitle && <h3 className="text-[13px] font-semibold leading-snug text-stone-900">{outlineTitle}</h3>}
              {outlineAbstract && <p className="mt-1 text-[10.5px] leading-relaxed text-stone-600">{outlineAbstract}</p>}
              {outlineKeywords.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {outlineKeywords.map((keyword) => (
                    <span key={keyword} className="rounded-full bg-white px-2 py-0.5 text-[8.5px] text-[#4d6180]">{keyword}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="mt-3 space-y-2">
            {editedOutline.map((item, index) => (
              <article key={item.id || index} className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                    style={{ backgroundColor: accent }}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    {outlineEditing ? (
                      <div className="space-y-1.5">
                        <input
                          value={item.title || ""}
                          onChange={(event) => updateOutlineItem(index, { title: event.target.value.slice(0, 120) })}
                          className="w-full rounded-lg border border-stone-200 px-2 py-1 text-[11.5px] font-medium text-stone-800 outline-none focus:border-[#384877]"
                        />
                        <textarea
                          value={item.purpose || ""}
                          onChange={(event) => updateOutlineItem(index, { purpose: event.target.value.slice(0, 400) })}
                          rows={2}
                          placeholder="本节要回答的问题与核心论点"
                          className="w-full resize-none rounded-lg border border-stone-200 px-2 py-1 text-[10px] leading-relaxed text-stone-700 outline-none focus:border-[#384877]"
                        />
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-[12px] font-semibold leading-snug text-stone-800">{item.title}</h4>
                        {item.word_count > 0 && <span className="shrink-0 text-[8.5px] text-stone-400">约 {item.word_count} 字</span>}
                      </div>
                    )}
                    {!outlineEditing && item.purpose && (
                      <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{item.purpose}</p>
                    )}
                    {Array.isArray(item.points) && item.points.length > 0 && (
                      <ul className="mt-1.5 space-y-0.5">
                        {item.points.map((point, pointIndex) => (
                          <li key={`${point}-${pointIndex}`} className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-stone-600">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {(item.evidence || (Array.isArray(item.sources) && item.sources.length > 0)) && (
                      <div className="mt-1.5 space-y-1 rounded-lg bg-[#FAF9F7] px-2 py-1.5 text-[9px] leading-relaxed text-stone-500">
                        {item.evidence && <p><span className="text-stone-400">证据/资料：</span>{item.evidence}</p>}
                        {Array.isArray(item.sources) && item.sources.length > 0 && (
                          <p><span className="text-stone-400">参考：</span>{item.sources.join("；")}</p>
                        )}
                      </div>
                    )}
                  </div>
                  {outlineEditing && editedOutline.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeOutlineItem(index)}
                      aria-label={`删除 ${item.title || `第 ${index + 1} 节`}`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-rose-50 hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {allReferences.length > 0 && !draftResult && (
            <div className="mt-3">
              <SectionLabel icon={BookOpen}>结构与检索到的来源（{allReferences.length}）</SectionLabel>
              <div className="max-h-64 overflow-y-auto pr-0.5">
                <ReferenceList references={allReferences.slice(0, 12)} accent={accent} />
              </div>
            </div>
          )}

          {(outlineResult.material_usage?.length > 0 || outlineResult.notes?.length > 0) && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <NotesList title="资料使用说明" items={outlineResult.material_usage} accent={accent} />
              <NotesList title="写作建议与待核实项" items={outlineResult.notes} accent={accent} />
            </div>
          )}

          {outlineResult.professional_advice?.length > 0 && (
            <div className="mt-3">
              <AdviceList items={outlineResult.professional_advice} accent={accent} />
            </div>
          )}

          {outlineResult.data_sources?.length > 0 && (
            <div className="mt-3">
              <DataSourceList sources={outlineResult.data_sources} accent={accent} />
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => generateDraft()}
              disabled={busy || editedOutline.length === 0}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full text-[12px] font-medium text-white transition-opacity active:opacity-85 disabled:opacity-45"
              style={{ background: accent }}
            >
              {busyAction === "draft" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              {busyAction === "draft" ? "正在结合结构与专业来源撰写初步方案…" : draftResult ? "按当前结构重新生成方案" : "生成初步论文方案"}
            </button>
            {outlineEditing && (
              <button
                type="button"
                onClick={() => setOutlineEditing(false)}
                className="inline-flex min-h-[38px] items-center rounded-full border border-stone-200 px-4 text-[11px] text-stone-500"
              >
                完成修改
              </button>
            )}
          </div>
          {busyAction === "draft" && (
            <p className="mt-1.5 text-center text-[9px] leading-relaxed text-stone-400">
              会严格按你确认的结构写作，并引用学术文献与权威数据来源，通常需要 20–50 秒
            </p>
          )}
        </section>
      )}

      {/* 3. 初步论文方案 */}
      {draftResult && (
        <section ref={draftRef} className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StepBadge step="3" label="初步论文方案" active />
            <div className="flex flex-wrap items-center gap-1.5 text-[8.5px] text-stone-400">
              {draftStats && (
                <span className="rounded-full bg-stone-50 px-2 py-0.5">
                  {draftStats.chars.toLocaleString()} 字 · {draftStats.sections} 节 · {draftStats.references} 条参考
                </span>
              )}
              {usedMaterials.length > 0 && (
                <span className="rounded-full bg-[#f2f5fc] px-2 py-0.5 text-[#4d6180]">使用了 {usedMaterials.length} 份资料</span>
              )}
              <button
                type="button"
                onClick={toggleDraftEditing}
                disabled={busy}
                className={cn(
                  "inline-flex min-h-[26px] items-center gap-1 rounded-full border px-2.5 text-[9px] disabled:opacity-40",
                  draftEditing ? "border-[#384877] bg-[#f6f8fd] text-[#384877]" : "border-stone-200 bg-white text-stone-500"
                )}
              >
                <PenLine className="h-2.5 w-2.5" /> {draftEditing ? "完成调整" : "调整结构/内容"}
              </button>
            </div>
          </div>

          {draftResult.degraded && (
            <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] leading-relaxed text-amber-700">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" /> 这次只生成了一部分，可以再点「重新生成方案」补全。
            </div>
          )}

          {/* 方案生成后仍可继续上传资料；新上传资料会自动勾选，下次更新/重生成时优先用全文 */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2">
            <p className="min-w-0 flex-1 text-[9.5px] leading-relaxed text-stone-500">
              资料库共 {materials.length} 份{selectedMaterialIds.length > 0 ? `，本轮已勾选 ${selectedMaterialIds.length} 份` : ""}。生成方案后仍可继续上传；新上传的资料会自动勾选，下一次更新方案时优先使用全文。
            </p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-full border border-[#384877]/30 bg-white px-2.5 text-[9px] font-medium text-[#384877] disabled:opacity-40"
            >
              {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
              {uploading ? "上传中…" : "继续上传资料"}
            </button>
          </div>

          {draftResult.reply && (
            <div className="mt-2.5 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2 text-[10.5px] leading-relaxed text-stone-700">
              <span className="mr-1 inline-flex items-center gap-1 font-medium" style={{ color: accent }}>
                <Sparkles className="h-3 w-3" /> 方案说明
              </span>
              {draftResult.reply}
            </div>
          )}

          <article className="mt-3 rounded-2xl border border-stone-100 bg-white p-4">
            {draftEditing ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-dashed border-[#c9d5ef] bg-[#f7f9fd] px-3 py-2 text-[9.5px] leading-relaxed text-[#4d6180]">
                  可直接修改题目、摘要、关键词、章节顺序与正文；调整会保存在本机，并在同步到「论文修改」时一并带入。
                </div>
                <label className="block">
                  <span className="text-[9px] tracking-widest text-stone-400">论文题目</span>
                  <input
                    value={draftResult.title || ""}
                    onChange={(event) => updateDraft({ title: event.target.value.slice(0, 200) })}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-center text-[13px] font-semibold text-stone-900 outline-none focus:border-[#384877]"
                  />
                </label>
                <label className="block">
                  <span className="text-[9px] tracking-widest text-stone-400">摘要</span>
                  <textarea
                    value={draftResult.abstract || ""}
                    onChange={(event) => updateDraft({ abstract: event.target.value.slice(0, 2000) })}
                    rows={4}
                    className="mt-1 w-full resize-y rounded-lg border border-stone-200 px-2.5 py-2 text-[11px] leading-relaxed text-stone-700 outline-none focus:border-[#384877]"
                  />
                </label>
                <label className="block">
                  <span className="text-[9px] tracking-widest text-stone-400">关键词（用分号或逗号分隔）</span>
                  <input
                    value={joinPaperKeywords(draftResult.keywords)}
                    onChange={(event) => updateDraft({ keywords: splitPaperKeywords(event.target.value) })}
                    className="mt-1 w-full rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
                  />
                </label>
                <div className="space-y-2">
                  {(Array.isArray(draftResult.sections) ? draftResult.sections : []).map((section, index, list) => (
                    <div key={index} className="rounded-xl border border-stone-200 bg-[#FAF9F7] p-2.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                          style={{ backgroundColor: accent }}
                        >
                          {index + 1}
                        </span>
                        <input
                          value={section.title || ""}
                          onChange={(event) => updateDraftSection(index, { title: event.target.value.slice(0, 120) })}
                          placeholder="章节标题"
                          className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11.5px] font-medium text-stone-800 outline-none focus:border-[#384877]"
                        />
                        <button
                          type="button"
                          onClick={() => moveDraftSection(index, -1)}
                          disabled={index === 0}
                          aria-label="上移章节"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-white hover:text-stone-700 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDraftSection(index, 1)}
                          disabled={index === list.length - 1}
                          aria-label="下移章节"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-white hover:text-stone-700 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDraftSection(index)}
                          aria-label="删除章节"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-300 hover:bg-rose-50 hover:text-rose-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <textarea
                        value={section.content || ""}
                        onChange={(event) => updateDraftSection(index, { content: event.target.value.slice(0, 12000) })}
                        rows={5}
                        placeholder="章节正文，段落之间空一行"
                        className="mt-1.5 w-full resize-y rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-[11px] leading-[1.9] text-stone-700 outline-none focus:border-[#384877]"
                      />
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="shrink-0 text-[8.5px] text-stone-400">引用/来源</span>
                        <input
                          value={Array.isArray(section.citations) ? section.citations.join("；") : ""}
                          onChange={(event) => updateDraftSection(index, { citations: splitPaperCitations(event.target.value, 10) })}
                          placeholder="用分号分隔，如：国家统计局，2024；【资料：访谈记录.pdf】"
                          className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-[9.5px] text-stone-600 outline-none focus:border-[#384877]"
                        />
                      </div>
                      <div className="mt-1.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => addDraftSection(index)}
                          className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8.5px] text-stone-500 hover:border-stone-300"
                        >
                          <Plus className="h-2.5 w-2.5" /> 在此节后插入
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => addDraftSection(null)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-[10px] text-stone-500"
                  >
                    <Plus className="h-3 w-3" /> 添加新章节
                  </button>
                  <button
                    type="button"
                    onClick={toggleDraftEditing}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 text-[10px] font-medium text-white"
                    style={{ background: accent }}
                  >
                    <Check className="h-3 w-3" /> 完成调整
                  </button>
                </div>
              </div>
            ) : (
              <>
                {draftResult.title && (
                  <h3 className="text-center text-[16px] font-semibold leading-snug text-stone-900">{draftResult.title}</h3>
                )}
                {draftResult.abstract && (
                  <div className="mt-3 rounded-xl bg-[#FAF9F7] px-3 py-2.5">
                    <div className="text-[9px] font-medium tracking-widest text-stone-400">摘要</div>
                    <p className="mt-1 whitespace-pre-wrap text-[11px] leading-[1.9] text-stone-700">{draftResult.abstract}</p>
                  </div>
                )}
                {Array.isArray(draftResult.keywords) && draftResult.keywords.length > 0 && (
                  <p className="mt-2 text-[10px] text-stone-600">
                    <span className="text-stone-400">关键词：</span>{draftResult.keywords.join("；")}
                  </p>
                )}
                <div className="mt-3 space-y-3">
                  {(Array.isArray(draftResult.sections) ? draftResult.sections : []).map((section, index) => (
                    <section key={`${section.title || "section"}-${index}`}>
                      {section.title && (
                        <h4 className="text-[12.5px] font-semibold leading-snug text-stone-800">{section.title}</h4>
                      )}
                      {section.content && (
                        <div className="mt-1 space-y-2">
                          {String(section.content).split(/\n{2,}/).filter(Boolean).map((paragraph, paragraphIndex) => (
                            <p key={paragraphIndex} className="whitespace-pre-wrap text-[11px] leading-[1.95] text-stone-700">{paragraph}</p>
                          ))}
                        </div>
                      )}
                      {Array.isArray(section.citations) && section.citations.length > 0 && (
                        <p className="mt-1 text-[8.5px] text-stone-400">引用：{section.citations.join("；")}</p>
                      )}
                    </section>
                  ))}
                </div>
                {allReferences.length > 0 && (
                  <div className="mt-4 border-t border-stone-100 pt-3">
                    <div className="mb-1.5 text-[9px] font-medium tracking-widest text-stone-400">参考文献与来源</div>
                    <div className="space-y-1">
                      {allReferences.map((ref, index) => (
                        <div key={`${ref.url || ref.title}-${index}`} className="flex items-start gap-1.5 text-[9px] leading-relaxed text-stone-500">
                          <span className="shrink-0">[{index + 1}]</span>
                          <span className="min-w-0 break-words">
                            {[ref.authors, ref.title, ref.source, ref.year].filter(Boolean).join(". ")}
                            {ref.quality && (
                              <span className="ml-1 rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[7.5px] text-[#384877]">{ref.quality}</span>
                            )}
                            {ref.url && (
                              <a href={ref.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 hover:underline" style={{ color: accent }}>
                                <ExternalLink className="h-2 w-2" /> 链接
                              </a>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {(draftResult.material_usage?.length > 0 || draftResult.notes?.length > 0) && (
                  <div className="mt-4 grid gap-2 border-t border-stone-100 pt-3 sm:grid-cols-2">
                    <NotesList title="资料使用说明" items={draftResult.material_usage} accent={accent} />
                    <NotesList title="需要确认或补充" items={draftResult.notes} accent={accent} />
                  </div>
                )}
              </>
            )}
          </article>

          {(draftResult.professional_advice?.length > 0 || draftResult.data_sources?.length > 0) && (
            <div className="mt-3 space-y-2.5">
              {draftResult.professional_advice?.length > 0 && (
                <AdviceList items={draftResult.professional_advice} accent={accent} />
              )}
              {draftResult.data_sources?.length > 0 && (
                <DataSourceList sources={draftResult.data_sources} accent={accent} />
              )}
            </div>
          )}

          {usedMaterials.length > 0 && (
            <div className="mt-2.5">
              <SectionLabel icon={Files}>本方案实际使用的资料</SectionLabel>
              <div className="flex flex-wrap gap-1.5">
                {usedMaterials.map((item) => (
                  <span key={`${item.id || item.name}-${item.mode}`} className="rounded-full border border-[#dbe4f3] bg-[#f7f9fd] px-2 py-0.5 text-[8.5px] text-[#4d6180]">
                    {item.name}{item.mode === "full" ? " · 全文" : " · 片段"}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 rounded-xl border border-[#dce5f3] bg-[#f7f9fd] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#384877]">
              <Wand2 className="h-3 w-3" /> 让搭子按调整说明更新方案
            </div>
            <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">
              可以先手动修改结构/内容，也可以写下调整方向；更新会结合最新资料库与外部专业检索，未要求改动的部分尽量保留。
            </p>
            <textarea
              value={revisionNote}
              onChange={(event) => setRevisionNote(event.target.value.slice(0, 800))}
              rows={2}
              placeholder="例如：补充近三年国家统计局数据；把研究方法写具体；增加一节反例讨论；语言更学术…"
              className="mt-2 w-full resize-none rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-[11px] leading-relaxed text-stone-700 outline-none placeholder:text-stone-300 focus:border-[#384877]"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {QUICK_REVISIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRevisionNote(item)}
                  className="rounded-full border border-[#dbe4f3] bg-white px-2 py-0.5 text-[8px] text-[#4d6180] hover:bg-[#eef3fb]"
                >
                  {item}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => generateDraft({ revision: true })}
              disabled={busy || !revisionNote.trim()}
              className="mt-2 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full border bg-white text-[11px] font-medium disabled:opacity-40"
              style={{ borderColor: accent, color: accent }}
            >
              {busyAction === "revise" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              {busyAction === "revise" ? "正在结合最新资料与专业检索更新方案…" : "按调整说明更新方案"}
            </button>
          </div>

          {!paperFeature && (
            <div className="mt-3 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-700">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              当前搭子还没有「修改论文」功能；先在页面模块里添加「论文修改」，就可以把方案同步进去逐字修改。
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={syncToPaper}
              disabled={syncing || !paperFeature}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full text-[12px] font-medium text-white transition-opacity active:opacity-85 disabled:opacity-45"
              style={{ background: accent }}
            >
              {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {syncing ? "正在同步到论文修改…" : "确认方案并同步到论文修改"}
            </button>
            <button
              type="button"
              onClick={copyDraft}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-[10px] text-stone-500"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "已复制" : "复制全文"}
            </button>
            <button
              type="button"
              onClick={() => generateDraft()}
              disabled={busy}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-[10px] text-stone-500 disabled:opacity-40"
            >
              {busyAction === "draft" ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              重新生成
            </button>
          </div>
          <p className="mt-2 text-center text-[9px] leading-relaxed text-stone-400">
            同步后会在「论文修改」里打开这篇初稿：左侧可直接逐字编辑，右侧可逐句对照文献、补改写与下一节框架
          </p>
        </section>
      )}

      {/* 免责/核对提醒 */}
      <section className="rounded-2xl border border-stone-100 bg-white/70 px-3.5 py-2.5 text-[9px] leading-relaxed text-stone-400">
        <span className="font-medium text-stone-500">小提示：</span>
        论文结构与初步方案由 AI 结合资料库、OpenAlex 学术数据库与多路联网检索（学术文献、权威数据与统计、政策与报告、国际研究）整理，并优先标注学术期刊、官方统计与政府/国际组织来源；引用、数据和链接请以原文核对。资料库不限份数，生成方案后仍可继续上传资料、调整结构或内容；所有已上传资料都会保存在论文搭子的统一资料库中，可在「论文修改」「资料」或对话里随时调取全文。
      </section>
    </div>
  );
}
