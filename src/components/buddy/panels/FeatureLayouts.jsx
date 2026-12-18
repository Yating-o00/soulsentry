import React, { useEffect, useRef, useState } from "react";
import {
  Check, Clock3, Copy, ExternalLink, FileSearch, FileText, GraduationCap, Lightbulb,
  Loader2, Scale, BookOpen, X,
} from "lucide-react";
import { isTraceableSourceUrl } from "@/lib/buddyLayouts";
import { httpRequest } from "@/api/httpClient";

const domainOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function statusClass(status) {
  if (/有效/.test(status)) return "bg-emerald-50 text-emerald-700 border-emerald-100";
  if (/废止|失效/.test(status)) return "bg-rose-50 text-rose-700 border-rose-100";
  if (/修订|修改/.test(status)) return "bg-amber-50 text-amber-700 border-amber-100";
  return "bg-stone-100 text-stone-500 border-stone-100";
}

function SectionTitle({ children, icon: Icon }) {
  return (
    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400">
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </div>
  );
}

function SourceLink({ url, title, accent }) {
  // 旧结果里可能还存着首页/搜索页链接；这里再兜一层，只把具体详情页做成可点击来源。
  if (!url || !isTraceableSourceUrl(url)) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-full items-center gap-1 truncate text-[9px] underline underline-offset-2"
      style={{ color: accent }}
    >
      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
      {title || domainOf(url)}
    </a>
  );
}

const STATUTE_KINDS = new Set(["法条", "司法解释", "条例"]);
const CASE_KINDS = new Set(["案例", "同类案例", "指导案例", "裁判文书", "判例"]);

const CASE_FIELD_LABELS = ["案号", "法院", "裁判日期", "案由", "基本案情", "争议焦点", "裁判理由", "裁判结果", "裁判要旨", "适用法条", "条文原文"];

function hasCaseDetail(card) {
  if (!card) return false;
  if (STATUTE_KINDS.has(card.kind) || CASE_KINDS.has(card.kind)) return true;
  if (Array.isArray(card.sections) && card.sections.some((s) => s?.label && s?.value)) return true;
  // 旧结果没有标准 kind/sections，但标题或副标题能看出是案例/条文时也允许查看完整信息。
  return /案号|法院|裁判|案例|判例|条文|法条/.test(`${card.kind || ""} ${card.title || ""} ${card.subtitle || ""} ${card.detail || ""}`);
}

/** 旧结果常把案号、法院、裁判理由挤在一段 detail 里；按字段名拆开，用户不用自己找。 */
function splitDetailSections(detail) {
  const text = String(detail || "");
  if (!text) return [];
  const hits = [];
  for (const label of CASE_FIELD_LABELS) {
    const re = new RegExp(`${label}\\s*[：:]`, "g");
    let match;
    while ((match = re.exec(text)) !== null) {
      hits.push({ label, index: match.index, contentStart: match.index + match[0].length });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  if (hits.length < 2) return [];
  return hits
    .map((hit, index) => {
      const end = index + 1 < hits.length ? hits[index + 1].index : text.length;
      return {
        label: hit.label,
        value: text.slice(hit.contentStart, end).replace(/^[；;，,\s]+/, "").trim(),
      };
    })
    .filter((section) => section.value);
}

function caseSections(card) {
  const sections = Array.isArray(card?.sections) ? card.sections.filter((s) => s?.label && s?.value) : [];
  if (sections.length > 0) {
    // sections 之外，detail 里常还有补充事实/理由；一并放进来，避免「全部信息」漏内容。
    if (card?.detail && !sections.some((s) => String(s.value).includes(String(card.detail).slice(0, 40)))) {
      return [...sections, { label: "补充说明", value: card.detail }];
    }
    return sections;
  }
  const parsed = splitDetailSections(card?.detail);
  if (parsed.length >= 2) {
    // detail 里已经带了字段名，就按字段展示，比整段文字更好核对。
    if (card?.body && !parsed.some((s) => s.value.includes(card.body))) {
      return [{ label: "裁判要旨 / 核心结论", value: card.body }, ...parsed];
    }
    return parsed;
  }
  // 兼容旧结果：没有结构化 sections 时，至少把 summary/detail 摆出来。
  const fallback = [];
  if (card?.subtitle) fallback.push({ label: "基本信息", value: card.subtitle });
  if (card?.body) fallback.push({ label: "裁判要旨 / 核心结论", value: card.body });
  if (card?.detail) fallback.push({ label: "完整内容", value: card.detail });
  return fallback;
}

/**
 * 案例/法条「全部信息」：
 * - 先把结果里的结构化字段逐条摊开（案号、法院、裁判日期、事实、理由、结果、适用法条）；
 * - 来源站点禁止 iframe 时，可以点「读取原文全文」由服务端抽取正文，直接在应用里核对；
 * - 信息不全时给出一次点击就能补全的入口，不让用户自己再检索。
 */
function CaseDetailDialog({ card, accent, buddyId, featureId, artifact, onFollowup, onPreview, onClose, autoFullText = false }) {
  const [fullText, setFullText] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    setFullText("");
    setSourceTitle("");
    setError("");
    setCopied(false);
  }, [card?.title]);

  const sections = caseSections(card);
  const hasSource = Boolean(card?.source_url && isTraceableSourceUrl(card.source_url));
  const canFetchFullText = hasSource && buddyId && featureId;

  const loadFullText = async () => {
    if (!canFetchFullText || loading) return;
    setLoading(true);
    setError("");
    try {
      const data = await httpRequest(
        `/api/buddies/${buddyId}/features/${featureId}/source-text?url=${encodeURIComponent(card.source_url)}`
      );
      setFullText(String(data?.source?.text || ""));
      setSourceTitle(String(data?.source?.title || ""));
      requestAnimationFrame(() => bodyRef.current?.scrollTo({ top: 0 }));
    } catch (err) {
      setError(err?.data?.message || err?.message || "读取原文失败，可以点「在浏览器打开」直接查看");
    } finally {
      setLoading(false);
    }
  };

  // 用户这次明确要了全文：打开「全部信息」时直接把原文全文读出来，不用再点一次。
  const autoLoadedRef = useRef(false);
  useEffect(() => {
    if (!autoFullText || autoLoadedRef.current || !canFetchFullText) return;
    autoLoadedRef.current = true;
    loadFullText();
  }, [autoFullText, canFetchFullText]);

  const copyAll = async () => {
    const text = [
      card?.title,
      card?.subtitle,
      ...sections.map((section) => `${section.label}：${section.value}`),
      fullText ? `\n原文全文：\n${fullText}` : "",
      card?.source_url ? `\n来源：${card.source_url}` : "",
    ].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("浏览器不允许复制，请手动选择文字");
    }
  };

  const completeInfo = () => {
    const known = sections.map((section) => `${section.label}：${section.value}`).join("；");
    onFollowup?.(
      `请补全${card?.kind || "案例"}「${card?.title || ""}」的全部信息：案号、法院、裁判日期、案由、基本案情、争议焦点、裁判理由、裁判结果、适用法条，并给出能直接打开原文的详情页。已知信息：${(known || card?.detail || "暂无").slice(0, 500)}`,
      artifact
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[96] flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[9px] font-medium text-white"
                style={{ background: accent }}
              >
                {card?.kind || "案例"}
              </span>
              {card?.status && (
                <span className={`rounded-full border px-1.5 py-0.5 text-[9px] ${statusClass(card.status)}`}>
                  {card.status}
                </span>
              )}
            </div>
            <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-stone-900">{card?.title}</h3>
            {card?.subtitle && <p className="mt-0.5 text-[11px] leading-relaxed text-stone-500">{card.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭全部信息"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={bodyRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-400">
              {card?.source && <span>来源：{card.source}</span>}
              {hasSource && <span className="truncate">{domainOf(card.source_url)}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {hasSource && (
                <button
                  type="button"
                  onClick={() => onPreview?.(card.source_url, card?.title || "原文")}
                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[10px] text-stone-600 hover:border-stone-300"
                >
                  <ExternalLink className="h-3 w-3" /> 原文小窗
                </button>
              )}
              {canFetchFullText && (
                <button
                  type="button"
                  onClick={loadFullText}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium text-white disabled:opacity-50"
                  style={{ background: accent }}
                >
                  {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileSearch className="h-3 w-3" />}
                  {loading ? "正在读取…" : fullText ? "重新读取全文" : "读取原文全文"}
                </button>
              )}
              <button
                type="button"
                onClick={copyAll}
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[10px] text-stone-500 hover:border-stone-300"
              >
                <Copy className="h-3 w-3" /> {copied ? "已复制" : "复制"}
              </button>
            </div>
          </div>

          {sections.length > 0 ? (
            <div className="space-y-1.5">
              {sections.map((section, index) => (
                <div key={`${section.label}-${index}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2">
                  <div className="text-[9px] font-medium tracking-wide text-stone-400">{section.label}</div>
                  <p className="mt-0.5 whitespace-pre-wrap text-[11px] leading-relaxed text-stone-700">{section.value}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-4 text-center">
              <p className="text-[11px] leading-relaxed text-stone-500">
                这次只检索到摘要，案号、法院、裁判理由等完整信息还没拿到。可以点下方「补全全部信息」，让搭子再检索一次。
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-[10px] leading-relaxed text-rose-600">{error}</p>
          )}

          {fullText && (
            <div className="rounded-xl border border-stone-200 bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-stone-700">原文全文 · 应用内阅读</div>
                  <div className="mt-0.5 truncate text-[9px] text-stone-400">
                    {sourceTitle || card?.source || domainOf(card.source_url)} · 约 {fullText.length} 字
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(fullText).then(() => setCopied(true)).catch(() => {});
                  }}
                  className="shrink-0 text-[9px] text-stone-400 hover:text-stone-600"
                >
                  复制全文
                </button>
              </div>
              <div className="max-h-[42vh] overflow-y-auto px-3 py-2.5">
                <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-stone-700">{fullText}</p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 px-4 py-3">
          <p className="text-[9px] leading-relaxed text-stone-400">
            法条与案例仅做资料整理，不替代执业律师意见；以来源原文为准。
          </p>
          <div className="flex items-center gap-2">
            {onFollowup && (
              <button
                type="button"
                onClick={completeInfo}
                className="rounded-full border px-3 py-1.5 text-[10px] font-medium"
                style={{ borderColor: `${accent}55`, color: accent }}
              >
                补全全部信息
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-stone-100 px-3 py-1.5 text-[10px] text-stone-600 hover:bg-stone-200"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 法条与案例专用布局：
 * 把条文、效力状态、关联案例和来源按「可核对」的方式排开，
 * 让用户一眼看到「这条现在还有效吗」「有没有同类判例」「原文在哪」。
 */
export function LawLayout({ artifact, tint, onFollowup, onPreview, buddyId, featureId }) {
  const accent = tint?.[2] || "#384877";
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  const statutes = cards.filter((card) => STATUTE_KINDS.has(card.kind));
  const cases = cards.filter((card) => CASE_KINDS.has(card.kind));
  const others = cards.filter((card) => !STATUTE_KINDS.has(card.kind) && !CASE_KINDS.has(card.kind));
  const steps = Array.isArray(artifact?.steps) ? artifact.steps : [];
  const tips = Array.isArray(artifact?.tips) ? artifact.tips : [];
  const actions = Array.isArray(artifact?.actions) ? artifact.actions : [];
  const [expandedRows, setExpandedRows] = useState(new Set());
  const [detailCard, setDetailCard] = useState(null);

  const toggleRow = (key) => {
    setExpandedRows((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // 法条/案例统一用整行横条：左边序号和标题，右边直接给「查看原文」和展开全文，
  // 避免一条案例占满一屏，也让来源链接始终在同一行、随时可以核对。
  const renderRow = (card, key, index) => {
    const expanded = expandedRows.has(key);
    return (
      <article key={key} className="overflow-hidden rounded-xl border border-stone-100 bg-white">
        <div className="flex items-start gap-2.5 p-2.5">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FAF9F7] text-[8px] font-medium text-stone-400">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <h4 className="text-[12px] font-semibold leading-snug text-stone-800">{card.title}</h4>
              {card.kind && (
                <span className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] text-stone-500">{card.kind}</span>
              )}
              {card.status && (
                <span className={`rounded-full border px-1.5 py-0.5 text-[8px] font-medium ${statusClass(card.status)}`}>
                  {card.status}
                </span>
              )}
            </div>
            {card.subtitle && <p className="mt-0.5 text-[9px] text-stone-500">{card.subtitle}</p>}
            {card.body && <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-stone-600">{card.body}</p>}
          </div>
          <div className="flex max-w-[42%] shrink-0 flex-col items-end gap-1">
            {card.source && <span className="max-w-full truncate text-[8px] text-stone-400">{card.source}</span>}
            {isTraceableSourceUrl(card.source_url) && (
              <SourceLink url={card.source_url} title="查看原文" accent={accent} />
            )}
            <div className="flex items-center gap-2">
              {hasCaseDetail(card) && (
                <button
                  type="button"
                  onClick={() => setDetailCard(card)}
                  className="inline-flex items-center gap-0.5 whitespace-nowrap text-[9px] font-medium"
                  style={{ color: accent }}
                >
                  <FileSearch className="h-2.5 w-2.5" /> 全部信息
                </button>
              )}
              {card.detail && (
                <button
                  type="button"
                  onClick={() => toggleRow(key)}
                  className="whitespace-nowrap text-[9px] font-medium text-stone-400 hover:text-stone-600"
                >
                  {expanded ? "收起" : "展开全文"}
                </button>
              )}
            </div>
          </div>
        </div>
        {expanded && (card.detail || (Array.isArray(card.sections) && card.sections.length > 0)) && (
          <div className="border-t border-stone-100 bg-[#FAF9F7] px-3 py-2.5">
            {Array.isArray(card.sections) && card.sections.length > 0 && (
              <div className="mb-2 space-y-1">
                {card.sections.map((section, sectionIndex) => (
                  <div key={`${section.label}-${sectionIndex}`} className="flex gap-2 text-[10px] leading-relaxed">
                    <span className="w-14 shrink-0 text-stone-400">{section.label}</span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap text-stone-600">{section.value}</span>
                  </div>
                ))}
              </div>
            )}
            {card.detail && (
              <p className="whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{card.detail}</p>
            )}
            {isTraceableSourceUrl(card.source_url) && (
              <div className="mt-2">
                <SourceLink url={card.source_url} title={`在官网核对：${card.source || "原文"}`} accent={accent} />
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-3.5 p-3.5">
      {statutes.length > 0 && (
        <div>
          <SectionTitle icon={Scale}>相关法条</SectionTitle>
          <div className="space-y-1.5">
            {statutes.map((card, index) => renderRow(card, `statute-${index}`, index))}
          </div>
        </div>
      )}

      {cases.length > 0 && (
        <div>
          <SectionTitle icon={BookOpen}>关联案例</SectionTitle>
          <div className="space-y-1.5">
            {cases.map((card, index) => renderRow(card, `case-${index}`, index))}
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div>
          <SectionTitle icon={Lightbulb}>解读与提示</SectionTitle>
          <div className="space-y-1.5">
            {others.map((card, index) => renderRow(card, `other-${index}`, index))}
          </div>
        </div>
      )}

      {steps.length > 0 && (
        <div>
          <SectionTitle icon={Check}>可执行步骤</SectionTitle>
          <LawSteps steps={steps} accent={accent} artifact={artifact} onFollowup={onFollowup} onPreview={onPreview} />
        </div>
      )}

      {tips.length > 0 && (
        <div className="rounded-xl bg-[#fbf7ee] px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#8a6f48]">
            <Lightbulb className="h-3 w-3" /> 关键提醒
          </div>
          <ul className="mt-1 space-y-1">
            {tips.map((tip) => (
              <li key={tip} className="text-[10px] leading-relaxed text-stone-600">· {tip}</li>
            ))}
          </ul>
        </div>
      )}

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {actions.map((action, index) => (
            <button
              key={`${action.label}-${index}`}
              type="button"
              onClick={() => onFollowup?.(action.prompt, artifact)}
              className="rounded-full border border-[#c9d5ef] bg-[#EEF2FF] px-2.5 py-1 text-[9px] font-medium text-[#384877] hover:bg-[#e3e9fa]"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      {detailCard && (
        <CaseDetailDialog
          card={detailCard}
          accent={accent}
          buddyId={buddyId}
          featureId={featureId}
          artifact={artifact}
          onFollowup={onFollowup}
          onPreview={onPreview}
          autoFullText={artifact?.full_text_ref?.type === "source" && artifact?.full_text_ref?.url === detailCard?.source_url}
          onClose={() => setDetailCard(null)}
        />
      )}
    </div>
  );
}

function LawSteps({ steps, accent, artifact = null, onFollowup = null, onPreview = null }) {
  const [done, setDone] = useState(() => new Set(steps.map((s, i) => (s.done ? i : null)).filter((i) => i != null)));

  const toggle = (index) => {
    const next = new Set(done);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setDone(next);
  };

  const execute = (step, index) => {
    toggle(index);
    const action = step?.action;
    if (action?.type === "open_source" && action.url && isTraceableSourceUrl(action.url)) {
      onPreview?.(action.url, action.label || step.title || "原文");
      return;
    }
    const prompt = action?.prompt || `执行步骤「${step.title || ""}」：${step.detail || ""}`;
    onFollowup?.(prompt, artifact);
  };

  return (
    <div className="space-y-1.5">
      {steps.map((step, index) => {
        const isDone = done.has(index);
        return (
          <div
            key={`${step.title}-${index}`}
            className="flex w-full items-start gap-2 rounded-xl border border-stone-100 bg-white px-2.5 py-2 transition-colors hover:border-stone-200"
          >
            <button
              type="button"
              onClick={() => toggle(index)}
              aria-label={isDone ? `取消完成 ${step.title}` : `完成 ${step.title}`}
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors"
              style={isDone ? { background: accent, borderColor: accent } : { borderColor: "#d6d3d1" }}
            >
              {isDone && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
            </button>
            <button type="button" onClick={() => toggle(index)} className="min-w-0 flex-1 text-left">
              <span className={`block text-[11px] font-medium ${isDone ? "text-stone-400 line-through" : "text-stone-700"}`}>
                {step.title}
              </span>
              {step.detail && (
                <span className={`mt-0.5 block text-[10px] leading-relaxed ${isDone ? "text-stone-300" : "text-stone-500"}`}>
                  {step.detail}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => execute(step, index)}
              className="mt-0.5 shrink-0 rounded-full border border-[#c9d5ef] bg-[#EEF2FF] px-2 py-1 text-[9px] font-medium text-[#384877] hover:bg-[#e3e9fa]"
            >
              {step.action?.label || "执行"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * 论文/文献专用布局：
 * 按学术阅读顺序呈现：标题/来源 → 摘要 → 研究问题 → 方法 → 结论/要点 → 引用。
 */
export function PaperLayout({ artifact, tint }) {
  const accent = tint?.[2] || "#384877";
  const authors = Array.isArray(artifact?.authors) ? artifact.authors : [];
  const keywords = Array.isArray(artifact?.keywords) ? artifact.keywords : [];
  const references = Array.isArray(artifact?.references) ? artifact.references : [];
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];

  return (
    <div className="space-y-3.5 p-3.5">
      {(artifact?.journal || artifact?.year || authors.length > 0) && (
        <div className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
            {artifact?.journal && <span className="font-medium text-stone-700">{artifact.journal}</span>}
            {artifact?.year && <span>{artifact.year}</span>}
            {authors.length > 0 && <span>作者：{authors.join("、")}</span>}
          </div>
          {keywords.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {keywords.map((keyword) => (
                <span key={keyword} className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-500">{keyword}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {artifact?.abstract && (
        <div>
          <SectionTitle icon={FileText}>摘要</SectionTitle>
          <p className="text-[11px] leading-relaxed text-stone-700">{artifact.abstract}</p>
        </div>
      )}

      {(artifact?.problem || artifact?.research_question) && (
        <div className="rounded-xl border border-stone-100 bg-white p-3">
          <SectionTitle icon={Lightbulb}>研究问题</SectionTitle>
          <p className="text-[11px] leading-relaxed text-stone-700">{artifact.problem || artifact.research_question}</p>
        </div>
      )}

      {artifact?.method && (
        <div>
          <SectionTitle icon={BookOpen}>方法</SectionTitle>
          <p className="text-[11px] leading-relaxed text-stone-700">{artifact.method}</p>
        </div>
      )}

      {(artifact?.conclusion || artifact?.findings || artifact?.contribution) && (
        <div className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-3">
          <SectionTitle icon={GraduationCap}>结论与贡献</SectionTitle>
          {artifact.conclusion && <p className="text-[11px] leading-relaxed text-stone-700">{artifact.conclusion}</p>}
          {Array.isArray(artifact.findings) && artifact.findings.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {artifact.findings.map((finding, index) => (
                <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {finding}</li>
              ))}
            </ul>
          )}
          {artifact.contribution && <p className="mt-1.5 text-[10px] leading-relaxed text-stone-500">{artifact.contribution}</p>}
        </div>
      )}

      {cards.length > 0 && (
        <div>
          <SectionTitle icon={BookOpen}>要点卡片</SectionTitle>
          <div className="space-y-2">
            {cards.map((card, index) => (
              <article key={`${card.title}-${index}`} className="rounded-xl border border-stone-100 bg-white p-3">
                <h4 className="text-[12px] font-semibold text-stone-800">{card.title}</h4>
                {card.body && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{card.body}</p>}
              </article>
            ))}
          </div>
        </div>
      )}

      {references.length > 0 && (
        <div>
          <SectionTitle icon={ExternalLink}>引用</SectionTitle>
          <ol className="mt-1 space-y-1">
            {references.slice(0, 6).map((ref, index) => (
              <li key={index} className="text-[10px] leading-relaxed text-stone-600">
                <span className="text-stone-400">[{index + 1}]</span> {ref.title || ref}
                {ref.url && (
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-1 inline-flex items-center gap-0.5 text-[9px]"
                    style={{ color: accent }}
                  >
                    <ExternalLink className="h-2.5 w-2.5" /> 来源
                  </a>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/**
 * 学习/备考专用布局：
 * 把「知识点 → 例题 → 易错点 → 可执行步骤」串起来，强调"先理解、再练习、再避开坑"。
 */
export function StudyLayout({ artifact, tint, onFollowup }) {
  const accent = tint?.[2] || "#384877";
  const knowledgePoints = Array.isArray(artifact?.knowledge_points)
    ? artifact.knowledge_points
    : (Array.isArray(artifact?.key_points) ? artifact.key_points : []);
  const exercises = Array.isArray(artifact?.exercises) ? artifact.exercises : [];
  const mistakes = Array.isArray(artifact?.common_mistakes) ? artifact.common_mistakes : [];
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  const steps = Array.isArray(artifact?.steps) ? artifact.steps : [];
  const [expandedExercises, setExpandedExercises] = useState(new Set());

  const toggleExercise = (index) => {
    setExpandedExercises((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="space-y-3.5 p-3.5">
      {knowledgePoints.length > 0 && (
        <div>
          <SectionTitle icon={BookOpen}>核心知识点</SectionTitle>
          <div className="space-y-1.5">
            {knowledgePoints.map((point, index) => {
              const title = typeof point === "string" ? point : point.title;
              const detail = typeof point === "object" ? point.detail || point.body : "";
              return (
                <div key={index} className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                  <div className="flex items-start gap-2">
                    <span
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] text-white"
                      style={{ background: accent }}
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-stone-800">{title}</p>
                      {detail && <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{detail}</p>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {exercises.length > 0 && (
        <div>
          <SectionTitle icon={GraduationCap}>例题与解析</SectionTitle>
          <div className="space-y-2">
            {exercises.map((exercise, index) => {
              const expanded = expandedExercises.has(index);
              const title = typeof exercise === "string" ? exercise : exercise.title || exercise.question;
              const answer = typeof exercise === "object" ? exercise.answer || exercise.detail || exercise.solution : "";
              return (
                <div key={index} className="rounded-xl border border-stone-100 bg-white p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 text-[11px] font-medium text-stone-800">{title}</p>
                    {answer && (
                      <button
                        type="button"
                        onClick={() => toggleExercise(index)}
                        className="shrink-0 text-[9px]"
                        style={{ color: accent }}
                      >
                        {expanded ? "收起解析" : "看解析"}
                      </button>
                    )}
                  </div>
                  {expanded && answer && (
                    <div className="mt-2 rounded-lg border border-stone-100 bg-[#FAF9F7] p-2.5">
                      <p className="text-[10px] leading-relaxed text-stone-600">{answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mistakes.length > 0 && (
        <div className="rounded-xl border border-amber-100 bg-[#fbf7ee] p-3">
          <SectionTitle icon={Lightbulb}>常见易错点</SectionTitle>
          <ul className="mt-1 space-y-1">
            {mistakes.map((mistake, index) => (
              <li key={index} className="text-[10px] leading-relaxed text-stone-600">
                · {typeof mistake === "string" ? mistake : mistake.title || mistake.text}
              </li>
            ))}
          </ul>
        </div>
      )}

      {cards.length > 0 && (
        <div>
          <SectionTitle icon={BookOpen}>补充要点</SectionTitle>
          <div className="space-y-2">
            {cards.map((card, index) => (
              <article key={`${card.title}-${index}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-3">
                <h4 className="text-[12px] font-semibold text-stone-800">{card.title}</h4>
                {card.body && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{card.body}</p>}
              </article>
            ))}
          </div>
        </div>
      )}

      {steps.length > 0 && (
        <div>
          <SectionTitle icon={Check}>可执行步骤</SectionTitle>
          <LawSteps steps={steps} accent={accent} artifact={artifact} onFollowup={onFollowup} />
        </div>
      )}
    </div>
  );
}


/**
 * 时间线/流程专用布局：
 * 适合旅行日程、项目阶段、训练周期等按时间推进的内容。
 */
export function TimelineLayout({ artifact, tint }) {
  const accent = tint?.[2] || "#384877";
  const events = Array.isArray(artifact?.timeline)
    ? artifact.timeline
    : (Array.isArray(artifact?.events) ? artifact.events : []);
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  const steps = Array.isArray(artifact?.steps) ? artifact.steps : [];

  const items = events.length > 0
    ? events.map((event, index) => ({
        title: typeof event === "string" ? event : event.title || event.name,
        time: typeof event === "object" ? (event.time || event.date || event.stage || `第 ${index + 1} 步`) : `第 ${index + 1} 步`,
        detail: typeof event === "object" ? event.detail || event.body || event.note : "",
      }))
    : cards.map((card, index) => ({
        title: card.title,
        time: card.subtitle || `第 ${index + 1} 项`,
        detail: card.body,
      }));

  return (
    <div className="space-y-3.5 p-3.5">
      {items.length > 0 && (
        <div className="relative pl-4">
          <div className="absolute left-[7px] top-2 bottom-2 w-px" style={{ background: `${accent}30` }} />
          <div className="space-y-3">
            {items.map((item, index) => (
              <div key={index} className="relative">
                <span
                  className="absolute -left-4 top-1 h-2 w-2 rounded-full border-2 border-white"
                  style={{ background: accent }}
                />
                <div className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                  <div className="flex items-center gap-1.5 text-[9px]" style={{ color: accent }}>
                    <Clock3 className="h-2.5 w-2.5" />
                    {item.time}
                  </div>
                  <h4 className="mt-0.5 text-[12px] font-semibold text-stone-800">{item.title}</h4>
                  {item.detail && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{item.detail}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {steps.length > 0 && (
        <div>
          <SectionTitle icon={Check}>可执行步骤</SectionTitle>
          <LawSteps steps={steps} accent={accent} />
        </div>
      )}
    </div>
  );
}

/**
 * 对比/选型专用布局：
 * 适合方案对比、产品选型、多选题分析等需要横向对照的内容。
 */
export function ComparisonLayout({ artifact, tint }) {
  const accent = tint?.[2] || "#384877";
  const comparisons = Array.isArray(artifact?.comparisons)
    ? artifact.comparisons
    : (Array.isArray(artifact?.options) ? artifact.options : []);
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  const criteria = Array.isArray(artifact?.criteria) ? artifact.criteria : [];

  const items = comparisons.length > 0
    ? comparisons.map((item) => ({
        title: item.title || item.name || item.option,
        pros: Array.isArray(item.pros) ? item.pros : [],
        cons: Array.isArray(item.cons) ? item.cons : [],
        score: item.score,
        tags: Array.isArray(item.tags) ? item.tags : [],
        body: item.detail || item.body || "",
      }))
    : cards.map((card) => ({
        title: card.title,
        pros: [],
        cons: [],
        score: null,
        tags: card.tags || [],
        body: card.body,
      }));

  return (
    <div className="space-y-3.5 p-3.5">
      {criteria.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {criteria.map((criterion) => (
            <span key={criterion} className="rounded-full bg-[#eef2ff] px-2 py-0.5 text-[9px] text-[#384877]">
              {criterion}
            </span>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="rounded-xl border border-stone-100 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-[12px] font-semibold text-stone-800">{item.title}</h4>
              {item.score != null && (
                <span
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium text-white"
                  style={{ background: accent }}
                >
                  {item.score} 分
                </span>
              )}
            </div>
            {item.tags.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {item.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] text-stone-500">{tag}</span>
                ))}
              </div>
            )}
            {item.body && <p className="mt-1.5 text-[10px] leading-relaxed text-stone-600">{item.body}</p>}
            {item.pros.length > 0 && (
              <div className="mt-2">
                <span className="text-[9px] font-medium text-emerald-700">适合</span>
                <ul className="mt-0.5 space-y-0.5">
                  {item.pros.map((pro, i) => (
                    <li key={i} className="text-[10px] leading-relaxed text-stone-600">· {pro}</li>
                  ))}
                </ul>
              </div>
            )}
            {item.cons.length > 0 && (
              <div className="mt-1.5">
                <span className="text-[9px] font-medium text-rose-700">注意</span>
                <ul className="mt-0.5 space-y-0.5">
                  {item.cons.map((con, i) => (
                    <li key={i} className="text-[10px] leading-relaxed text-stone-600">· {con}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
