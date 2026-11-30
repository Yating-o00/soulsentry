import React, { useState } from "react";
import { Check, Clock3, ExternalLink, Scale, BookOpen, GraduationCap, Lightbulb, FileText } from "lucide-react";
import { isTraceableSourceUrl } from "@/lib/buddyLayouts";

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

/**
 * 法条与案例专用布局：
 * 把条文、效力状态、关联案例和来源按「可核对」的方式排开，
 * 让用户一眼看到「这条现在还有效吗」「有没有同类判例」「原文在哪」。
 */
export function LawLayout({ artifact, tint, onFollowup, onPreview }) {
  const accent = tint?.[2] || "#384877";
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  const statutes = cards.filter((card) => ["法条", "司法解释"].includes(card.kind));
  const cases = cards.filter((card) => ["案例", "同类案例"].includes(card.kind));
  const others = cards.filter((card) => !["法条", "司法解释", "案例", "同类案例"].includes(card.kind));
  const steps = Array.isArray(artifact?.steps) ? artifact.steps : [];
  const tips = Array.isArray(artifact?.tips) ? artifact.tips : [];
  const actions = Array.isArray(artifact?.actions) ? artifact.actions : [];
  const [expandedRows, setExpandedRows] = useState(new Set());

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
          <div className="flex max-w-[40%] shrink-0 flex-col items-end gap-1">
            {card.source && <span className="max-w-full truncate text-[8px] text-stone-400">{card.source}</span>}
            {isTraceableSourceUrl(card.source_url) && (
              <SourceLink url={card.source_url} title="查看原文" accent={accent} />
            )}
            {card.detail && (
              <button
                type="button"
                onClick={() => toggleRow(key)}
                className="text-[9px] font-medium"
                style={{ color: accent }}
              >
                {expanded ? "收起" : "展开全文"}
              </button>
            )}
          </div>
        </div>
        {expanded && card.detail && (
          <div className="border-t border-stone-100 bg-[#FAF9F7] px-3 py-2.5">
            <p className="whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{card.detail}</p>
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
