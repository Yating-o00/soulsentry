import React, { useEffect, useMemo, useState } from "react";
import { Check, Clock3, ExternalLink, Globe2, Lightbulb, Sparkles, Volume2 } from "lucide-react";
import { inferLayout, isTraceableSourceUrl, LAYOUTS } from "@/lib/buddyLayouts";
import { ComparisonLayout, LawLayout, PaperLayout, StudyLayout, TimelineLayout } from "./FeatureLayouts";
import FullTextBlock from "./FullTextBlock";

const domainOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function statusClass(status) {
  if (/有效/.test(status)) return "bg-emerald-50 text-emerald-700";
  if (/废止|失效/.test(status)) return "bg-rose-50 text-rose-700";
  if (/修订|修改/.test(status)) return "bg-amber-50 text-amber-700";
  return "bg-stone-100 text-stone-500";
}

/**
 * 智能功能的结构化结果卡：
 * 用图文头图 + 横向方案卡 + 可勾选操作步骤 + 来源卡片来呈现，
 * 避免把可执行的内容铺成一大段纯文字。
 */
export default function FeatureArtifact({ artifact, tint, featureMode = "guide", onFollowup, onSpeak, onStepToggle, buddyId, featureId }) {
  const [doneSteps, setDoneSteps] = useState(() => new Set());
  const [expandedCard, setExpandedCard] = useState(null);
  const [preview, setPreview] = useState(null);
  const accent = tint?.[2] || "#384877";
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  const steps = Array.isArray(artifact?.steps) ? artifact.steps : [];
  const actions = Array.isArray(artifact?.actions) ? artifact.actions : [];
  const tips = Array.isArray(artifact?.tips) ? artifact.tips : [];
  const followups = Array.isArray(artifact?.followups) ? artifact.followups : [];
  const references = (Array.isArray(artifact?.references) ? artifact.references : [])
    .filter((reference) => reference?.url && isTraceableSourceUrl(reference.url));
  const phrases = (Array.isArray(artifact?.phrases) ? artifact.phrases : [])
    .filter((phrase) => phrase?.en || phrase?.zh);
  const feedback = artifact?.feedback && typeof artifact.feedback === "object" ? artifact.feedback : null;
  const languageMode = featureMode === "language" || phrases.length > 0 || Boolean(feedback);
  const heroImage = references.find((reference) => reference.image)?.image || "";
  const doneCount = steps.filter((_, index) => doneSteps.has(index)).length;
  const progress = steps.length ? (doneCount / steps.length) * 100 : 0;
  // 默认用整行横条逐项展示；只有菜单/选项这类明确声明 cards 的结果才用横向滑动卡片。
  const listLayout = artifact?.layout !== "cards";
  const layout = inferLayout(artifact, { mode: featureMode });
  const useSpecializedLayout = [LAYOUTS.law, LAYOUTS.paper, LAYOUTS.study, LAYOUTS.timeline, LAYOUTS.comparison].includes(layout);

  useEffect(() => {
    // 模型根据对话把已完成的步骤标成 done 时自动勾选；用户手动勾选会回写到这条结果里。
    setDoneSteps(new Set(steps.map((step, index) => (step?.done === true ? index : null)).filter((index) => index != null)));
  }, [artifact]);

  useEffect(() => {
    setExpandedCard(null);
  }, [artifact?.title]);

  useEffect(() => {
    if (!preview) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview]);

  const toggleStep = (index) => {
    const nextDone = !doneSteps.has(index);
    setDoneSteps((current) => {
      const next = new Set(current);
      if (nextDone) next.add(index);
      else next.delete(index);
      return next;
    });
    onStepToggle?.(index, nextDone);
  };

  const openPreview = (url, title = "") => {
    if (!url) return;
    setPreview({ url, title });
  };

  const executeStep = (step, index) => {
    // 点击右端按钮 = 处理这条操作：先勾上，再按操作类型选择「当前页小窗打开」或「对话框给出结果」。
    setDoneSteps((current) => new Set(current).add(index));
    onStepToggle?.(index, true);
    const action = step?.action && typeof step.action === "object" ? step.action : null;
    if (action?.type === "open_source") {
      const url = (action.url && isTraceableSourceUrl(action.url) ? action.url : null)
        || cards.find((card) => card.source_url && isTraceableSourceUrl(card.source_url))?.source_url;
      if (url) {
        openPreview(url, action.label || step?.title || "原文");
        return;
      }
    }
    const prompt = action?.prompt
      || `执行步骤「${step?.title || "这一步"}」：${step?.detail || ""}。请给出这一步的处理结果、判断依据和下一步建议。`;
    onFollowup?.(prompt, artifact);
  };

  const badges = useMemo(
    () => (Array.isArray(artifact?.badges) ? artifact.badges.filter(Boolean) : []),
    [artifact]
  );

  const renderCardDetail = (card) => {
    if (!card?.detail) return null;
    const sourceUrl = isTraceableSourceUrl(card.source_url) ? card.source_url : null;
    return (
      <div className="mt-2 rounded-xl border border-stone-200 bg-white p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-[12px] font-semibold leading-snug text-stone-800">{card.title}</h4>
            {card.subtitle && <p className="mt-0.5 text-[9px] text-stone-500">{card.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => setExpandedCard(null)}
            className="shrink-0 text-[9px] text-stone-400 hover:text-stone-600"
          >
            收起
          </button>
        </div>
        <p className="mt-2 whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{card.detail}</p>
        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => {
              event.preventDefault();
              openPreview(sourceUrl, card.title || card.source || "原文");
            }}
            className="mt-2 inline-flex items-center gap-1 text-[9px] text-[#384877] underline underline-offset-2"
          >
            <ExternalLink className="h-2.5 w-2.5" />
            {card.source || "查看来源"}
          </a>
        )}
      </div>
    );
  };

  if (!artifact) return null;

  return (
    <>
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div
        className="relative overflow-hidden px-4 pb-3.5 pt-4 text-white"
        style={{ background: `linear-gradient(135deg, ${accent} 0%, ${accent}d9 62%, #1f2d4d 100%)` }}
      >
        {heroImage && (
          <img
            src={heroImage}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
            onError={(event) => { event.currentTarget.style.display = "none"; }}
          />
        )}
        <div className="absolute -right-6 -top-10 h-28 w-28 rounded-full border border-white/15" />
        <div className="absolute -bottom-12 left-20 h-24 w-24 rounded-full bg-white/5" />
        <div className="relative">
          <div className="flex items-center gap-1.5 text-[9px] tracking-[0.18em] text-white/65">
            <Sparkles className="h-3 w-3" /> 功能结果
          </div>
          <h3 className="mt-1.5 text-[18px] font-semibold leading-snug">{artifact.title}</h3>
          {artifact.subtitle && <p className="mt-1 text-[11px] leading-relaxed text-white/80">{artifact.subtitle}</p>}
          {languageMode && artifact.scenario && (
            <p className="mt-1 text-[10px] leading-relaxed text-white/65">场景：{artifact.scenario}</p>
          )}
          {badges.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1">
              {badges.map((badge) => (
                <span key={badge} className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[9px] text-white/90">
                  {badge}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3.5 p-3.5">
        {artifact?.full_text_ref && (
          <FullTextBlock
            source={artifact.full_text_ref}
            buddyId={buddyId}
            featureId={featureId}
            tint={tint}
          />
        )}

        {languageMode && phrases.length > 0 && (
          <div>
            <div className="mb-1.5 text-[10px] tracking-widest text-stone-400">双语表达</div>
            <div className="space-y-1.5">
              {phrases.map((phrase, index) => (
                <div key={`${phrase.en}-${index}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium leading-snug text-stone-800">{phrase.en}</p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{phrase.zh}</p>
                      {phrase.tip && <p className="mt-1 text-[9px] leading-relaxed text-stone-400">{phrase.tip}</p>}
                    </div>
                    {phrase.en && (
                      <button
                        type="button"
                        onClick={() => onSpeak?.(phrase.en)}
                        aria-label={`朗读 ${phrase.en}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-stone-400 hover:text-stone-700"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {languageMode && feedback && (
          <div className="space-y-1.5">
            <div className="text-[10px] tracking-widest text-stone-400">本轮反馈</div>
            {feedback.good && (
              <div className="rounded-xl bg-[#eef6ef] px-3 py-2">
                <span className="text-[9px] font-medium text-[#456852]">做得好</span>
                <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{feedback.good}</p>
              </div>
            )}
            {feedback.improve && (
              <div className="rounded-xl bg-[#fbf7ee] px-3 py-2">
                <span className="text-[9px] font-medium text-[#8a6f48]">可以更好</span>
                <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{feedback.improve}</p>
              </div>
            )}
            {feedback.next && (
              <div className="rounded-xl bg-[#eef2f8] px-3 py-2">
                <span className="text-[9px] font-medium text-[#4d6180]">下一步</span>
                <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{feedback.next}</p>
              </div>
            )}
          </div>
        )}

        {useSpecializedLayout ? (
          <>
            {layout === LAYOUTS.law && (
              <LawLayout
                artifact={artifact}
                tint={tint}
                onFollowup={onFollowup}
                onPreview={openPreview}
                buddyId={buddyId}
                featureId={featureId}
              />
            )}
            {layout === LAYOUTS.paper && (
              <PaperLayout artifact={artifact} tint={tint} />
            )}
            {layout === LAYOUTS.study && (
              <StudyLayout artifact={artifact} tint={tint} onFollowup={onFollowup} />
            )}
            {layout === LAYOUTS.timeline && (
              <TimelineLayout artifact={artifact} tint={tint} />
            )}
            {layout === LAYOUTS.comparison && (
              <ComparisonLayout artifact={artifact} tint={tint} />
            )}
          </>
        ) : (
          <>
            {cards.length > 0 && (
              <div>
                <div className="mb-1.5 text-[10px] tracking-widest text-stone-400">
                  {listLayout ? "逐项展开" : "方案参考"}
                </div>
                <div className={listLayout
                  ? "space-y-2"
                  : "flex snap-x gap-2 overflow-x-auto pb-1 scrollbar-hide"}>
                  {cards.map((card, index) => {
                    const cardSourceUrl = isTraceableSourceUrl(card.source_url) ? card.source_url : null;
                    return (
                      <React.Fragment key={`${card.title}-${index}`}>
                      <article
                        className={listLayout
                          ? "rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5"
                          : "min-w-[190px] max-w-[230px] shrink-0 snap-start rounded-xl border border-stone-100 bg-[#FAF9F7] p-3"}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <h4 className="text-[12px] font-semibold leading-snug text-stone-800">{card.title}</h4>
                              {card.kind && (
                                <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-500">
                                  {card.kind}
                                </span>
                              )}
                              {card.status && (
                                <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-medium ${statusClass(card.status)}`}>
                                  {card.status}
                                </span>
                              )}
                            </div>
                            {card.subtitle && <p className="mt-0.5 text-[9px] text-stone-500">{card.subtitle}</p>}
                          </div>
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[9px] text-stone-400">
                            {index + 1}
                          </span>
                        </div>
                        {Array.isArray(card.tags) && card.tags.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {card.tags.map((tag) => (
                              <span key={tag} className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-500">{tag}</span>
                            ))}
                          </div>
                        )}
                        {card.body && (
                          <p className={`mt-1.5 text-[10px] leading-relaxed text-stone-600 ${listLayout ? "line-clamp-2" : ""}`}>
                            {card.body}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          {(card.source || cardSourceUrl) && (
                            cardSourceUrl ? (
                              <a
                                href={cardSourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(event) => {
                                  event.preventDefault();
                                  openPreview(cardSourceUrl, card.title || card.source || "原文");
                                }}
                                className="inline-flex max-w-full items-center gap-1 truncate text-[9px] text-[#384877] underline underline-offset-2"
                              >
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                来源：{card.source || domainOf(cardSourceUrl)}
                              </a>
                            ) : (
                              <p className="truncate text-[9px] text-stone-400">来源：{card.source}</p>
                            )
                          )}
                          {card.detail && (
                            <button
                              type="button"
                              onClick={() => setExpandedCard(expandedCard === index ? null : index)}
                              className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-[9px] font-medium"
                              style={{ color: accent }}
                            >
                              {expandedCard === index ? "收起" : "展开详情"}
                            </button>
                          )}
                        </div>
                      </article>
                        {listLayout && expandedCard === index && renderCardDetail(card)}
                      </React.Fragment>
                    );
                  })}
                </div>
                {!listLayout && expandedCard != null && cards[expandedCard] && renderCardDetail(cards[expandedCard])}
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

            {steps.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] tracking-widest text-stone-400">操作步骤</div>
                  <span className="text-[9px] text-stone-400">{doneCount}/{steps.length}</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-stone-100">
                  <div className="h-full rounded-full transition-all duration-300" style={{ width: `${progress}%`, background: accent }} />
                </div>
                <div className="mt-2 space-y-1.5">
                  {steps.map((step, index) => {
                    const done = doneSteps.has(index);
                    return (
                      <div
                        key={`${step.title}-${index}`}
                        className="flex w-full items-start gap-2 rounded-xl border border-stone-100 bg-white px-2.5 py-2 transition-colors hover:border-stone-200"
                      >
                        <button
                          type="button"
                          onClick={() => toggleStep(index)}
                          aria-label={done ? `取消完成 ${step.title}` : `完成 ${step.title}`}
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors"
                          style={done ? { background: accent, borderColor: accent } : { borderColor: "#d6d3d1" }}
                        >
                          {done && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStep(index)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className={`block text-[11px] font-medium ${done ? "text-stone-400 line-through" : "text-stone-700"}`}>
                            {step.title}
                          </span>
                          {step.detail && (
                            <span className={`mt-0.5 block text-[10px] leading-relaxed ${done ? "text-stone-300" : "text-stone-500"}`}>
                              {step.detail}
                            </span>
                          )}
                          {step.minutes != null && (
                            <span className="mt-0.5 inline-flex items-center gap-0.5 text-[8px] text-stone-400">
                              <Clock3 className="h-2.5 w-2.5" /> {step.minutes} 分
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => executeStep(step, index)}
                          className="mt-0.5 shrink-0 rounded-full border border-[#c9d5ef] bg-[#EEF2FF] px-2 py-1 text-[9px] font-medium text-[#384877] hover:bg-[#e3e9fa]"
                          title={step.action?.prompt || `处理「${step.title}」`}
                        >
                          {step.action?.label || "执行"}
                        </button>
                      </div>
                    );
                  })}
                </div>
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
          </>
        )}

        {followups.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {followups.map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => onFollowup?.(question, artifact)}
                className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300 hover:text-stone-700"
              >
                {question}
              </button>
            ))}
          </div>
        )}

        {references.length > 0 && (
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400">
              <Globe2 className="h-3 w-3" /> 参考来源
            </div>
            <div className="space-y-1">
              {references.slice(0, 4).map((reference) => (
                <a
                  key={reference.url}
                  href={reference.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => {
                    event.preventDefault();
                    openPreview(reference.url, reference.title || reference.url);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-stone-100 bg-white px-2 py-1.5 transition-colors hover:border-stone-200"
                >
                  {reference.image ? (
                    <img
                      src={reference.image}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-lg object-cover"
                      onError={(event) => { event.currentTarget.style.display = "none"; }}
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF9F7] text-stone-400">
                      <Globe2 className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] text-stone-700">{reference.title || domainOf(reference.url)}</span>
                    <span className="block truncate text-[8px] text-stone-400">{domainOf(reference.url)}</span>
                  </span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-stone-300" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
    {preview && (
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center bg-stone-900/50 p-3"
        role="dialog"
        aria-modal="true"
        onClick={() => setPreview(null)}
      >
        <div
          className="flex h-[min(82vh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-stone-800">{preview.title || "原文预览"}</p>
              <p className="truncate text-[10px] text-stone-400">{domainOf(preview.url)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <a
                href={preview.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1.5 text-[10px] text-stone-600 hover:border-stone-300"
              >
                <ExternalLink className="h-3 w-3" /> 在浏览器打开
              </a>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-full bg-stone-100 px-2.5 py-1.5 text-[10px] text-stone-600 hover:bg-stone-200"
              >
                关闭
              </button>
            </div>
          </div>
          <div className="border-b border-amber-100 bg-amber-50 px-4 py-1.5 text-[10px] leading-4 text-amber-700">
            如果原文站点不允许嵌入、页面空白，请点右上角「在浏览器打开」。
          </div>
          <iframe
            src={preview.url}
            title={preview.title || "原文"}
            className="min-h-0 flex-1 bg-white"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
      </div>
    )}
    </>
  );
}
