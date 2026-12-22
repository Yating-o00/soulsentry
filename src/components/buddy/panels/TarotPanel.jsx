// 塔罗搭子：图示化抽牌流程（静心提问 → 洗牌抽牌 → 翻牌解读）+ 牌义图鉴 + 占卜记录。
// 视觉与动画仅作用于本面板；解读以象征反思与现实验证为核心，不做宿命论预测。
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, History, Library, Loader2,
  Plus, Search, ShieldCheck, Shuffle, Sparkles, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { useBuddyState } from "./shared";
import TarotCardView, { TarotBackMark } from "./TarotCardView";
import {
  TAROT_THEMES,
  TAROT_SUITS,
  tarotDeck,
  spreadLabel,
  spreadMeta,
  spreadPositions,
  shuffleDeck,
  tarotCardForId,
  tarotSuitLabel,
  tarotSuitOf,
  buildLocalTarotInterpretation,
  formatTarotDate,
} from "@/lib/tarot";
import "./tarot.css";

const VIEWS = [
  { id: "reading", label: "抽牌", Icon: Sparkles },
  { id: "library", label: "牌义图鉴", Icon: Library },
  { id: "journal", label: "占卜记录", Icon: History },
  { id: "principles", label: "塔罗原理", Icon: BookOpen },
];
const STEPS = ["静心提问", "洗牌抽牌", "翻牌解读"];
const MAX_SAVED_READINGS = 6;

function randomBit() {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0] % 2;
  }
  return Math.floor(Math.random() * 2);
}

function StepFlow({ active }) {
  return (
    <div className="tarot-steps" aria-label="塔罗使用流程">
      {STEPS.map((label, index) => (
        <React.Fragment key={label}>
          <div className={`tarot-step ${index === active ? "active" : ""} ${index < active ? "done" : ""}`}>
            <span className="tarot-step-dot">{index < active ? "✓" : index + 1}</span>
            <span>{label}</span>
          </div>
          {index < STEPS.length - 1 && <span className="tarot-step-line" aria-hidden="true" />}
        </React.Fragment>
      ))}
    </div>
  );
}

export default function TarotPanel({ buddy }) {
  const { state, patch } = useBuddyState(buddy.id);
  const savedReadings = useMemo(
    () => (Array.isArray(state?.tarot?.readings) ? state.tarot.readings.filter(Boolean) : []),
    [state?.tarot?.readings]
  );
  const [view, setView] = useState("reading");
  const [stage, setStage] = useState("question");
  const [question, setQuestion] = useState("");
  const [theme, setTheme] = useState(TAROT_THEMES[0]);
  const [spread, setSpread] = useState("single");
  const [allowReversed, setAllowReversed] = useState(true);
  const [order, setOrder] = useState([]);
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [drawn, setDrawn] = useState([]);
  const [shuffling, setShuffling] = useState(false);
  const [shufflePhase, setShufflePhase] = useState("idle");
  const [current, setCurrent] = useState(null);
  const [note, setNote] = useState("");
  const [interpreting, setInterpreting] = useState(false);
  const [interpretError, setInterpretError] = useState("");
  const [search, setSearch] = useState("");
  const [suitFilter, setSuitFilter] = useState("all");
  const [detailCard, setDetailCard] = useState(null);
  const timersRef = useRef([]);
  const rootRef = useRef(null);

  const needed = spreadMeta.find((item) => item.id === spread)?.count || 1;
  const activePositions = spreadPositions[spread] || spreadPositions.single;
  const cards = current?.cards?.map((item) => ({ ...item, card: tarotCardForId(item.cardId) })) || [];

  const clearShuffleTimers = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  };

  const startShuffleAnimation = () => {
    clearShuffleTimers();
    setShuffling(true);
    setShufflePhase("riffle");
    timersRef.current.push(window.setTimeout(() => setShufflePhase("cut"), 900));
    timersRef.current.push(window.setTimeout(() => setShufflePhase("spread"), 1400));
    timersRef.current.push(window.setTimeout(() => {
      setShuffling(false);
      setShufflePhase("idle");
    }, 2300));
  };

  useEffect(() => () => {
    clearShuffleTimers();
  }, []);

  const scrollTop = () => {
    rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const navigate = (next) => {
    setView(next);
    scrollTop();
  };

  const clearDrawState = () => {
    setSelectedSlots([]);
    setDrawn([]);
  };

  const begin = () => {
    setOrder(shuffleDeck());
    clearDrawState();
    setCurrent(null);
    setNote("");
    setInterpretError("");
    setInterpreting(false);
    setStage("shuffle");
    setView("reading");
    startShuffleAnimation();
    scrollTop();
  };

  const resetRitual = () => {
    clearShuffleTimers();
    setShuffling(false);
    setShufflePhase("idle");
    setStage("question");
    setCurrent(null);
    clearDrawState();
    setNote("");
    setInterpretError("");
    setInterpreting(false);
    setView("reading");
  };

  const newRitual = () => {
    resetRitual();
    setQuestion("");
    setTheme(TAROT_THEMES[0]);
    setSpread("single");
    setAllowReversed(true);
  };

  const shuffleAgain = () => {
    if (shuffling) return;
    setOrder(shuffleDeck());
    clearDrawState();
    startShuffleAnimation();
    toast.info("牌阵已重新洗牌");
  };

  const selectCard = (slot) => {
    if (shuffling || shufflePhase !== "idle" || selectedSlots.includes(slot) || drawn.length >= needed) return;
    if (order[slot] === undefined) return;
    const next = { cardId: order[slot], reversed: allowReversed && randomBit() === 1 };
    setDrawn((items) => [...items, next]);
    setSelectedSlots((items) => [...items, slot]);
  };

  const requestInterpretation = async (reading) => {
    setInterpreting(true);
    setInterpretError("");
    try {
      const data = await httpRequest("/api/tarot/interpret", {
        method: "POST",
        body: {
          question: reading.question,
          theme: reading.theme,
          spread: reading.spread,
          cards: reading.cards.map((item) => ({ cardId: item.cardId, reversed: Boolean(item.reversed) })),
        },
      });
      const interpretation = data?.interpretation || buildLocalTarotInterpretation(reading);
      setCurrent((prev) => (
        prev && prev.id === reading.id
          ? {
              ...prev,
              interpretation,
              interpretation_source: data?.source || interpretation?.source || "local",
              interpretation_notice: data?.notice || "",
            }
          : prev
      ));
    } catch (_error) {
      const local = buildLocalTarotInterpretation(reading);
      setCurrent((prev) => (
        prev && prev.id === reading.id
          ? {
              ...prev,
              interpretation: local,
              interpretation_source: "local",
              interpretation_notice: "联网专业解读暂时不可用，先用本地牌义按牌阵结构完成这次解读。",
            }
          : prev
      ));
      setInterpretError("联网专业解读暂时不可用，现已使用本地牌义综合。");
      toast.info("已先用本地牌义完成这次解读");
    } finally {
      setInterpreting(false);
    }
  };

  const reveal = () => {
    if (drawn.length !== needed) return;
    const reading = {
      id: `tarot-${Date.now()}`,
      createdAt: new Date().toISOString(),
      question: question.trim() || "此刻，我有什么值得看见？",
      theme,
      spread,
      cards: drawn,
      note: "",
      interpretation: null,
    };
    setCurrent(reading);
    setNote("");
    setStage("result");
    setView("reading");
    requestInterpretation(reading);
    scrollTop();
  };

  const saveReading = () => {
    if (!current) return;
    const saved = { ...current, note: note.trim() };
    const exists = savedReadings.some((item) => item.id === saved.id);
    const merged = exists
      ? savedReadings.map((item) => (item.id === saved.id ? saved : item))
      : [saved, ...savedReadings];
    // 一次性状态接口有 6 万字上限：优先保留最新记录，并在预算内舍弃过大的旧解读。
    const next = [];
    let budget = 0;
    for (const item of merged) {
      if (next.length >= MAX_SAVED_READINGS) break;
      const size = JSON.stringify(item).length;
      if (next.length > 0 && budget + size > 36000) break;
      next.push(item);
      budget += size;
    }
    patch({ tarot: { readings: next } });
    setCurrent(saved);
    toast.success(exists ? "占卜记录已更新" : "这次解读已保存到占卜记录");
  };

  const openReading = (reading) => {
    setCurrent(reading);
    setQuestion(reading.question || "");
    setTheme(reading.theme || TAROT_THEMES[0]);
    setSpread(reading.spread || "single");
    setDrawn(Array.isArray(reading.cards) ? reading.cards : []);
    setSelectedSlots([]);
    setNote(reading.note || "");
    setStage("result");
    setView("reading");
    setInterpretError("");
    if (!reading.interpretation) requestInterpretation(reading);
    scrollTop();
  };

  const deleteReading = (id) => {
    if (!window.confirm("删除这条占卜记录？删除后无法恢复。")) return;
    patch({ tarot: { readings: savedReadings.filter((item) => item.id !== id) } });
    toast.success("这条占卜记录已删除");
  };

  const filteredCards = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return tarotDeck.filter((card) => {
      if (suitFilter !== "all" && tarotSuitOf(card) !== suitFilter) return false;
      if (!keyword) return true;
      return [card.name, card.english, card.essence, ...card.upright, ...card.reversed]
        .join(" ").toLowerCase().includes(keyword);
    });
  }, [search, suitFilter]);

  const interpretation = current?.interpretation || null;
  const interpretationSource = interpretation?.source || current?.interpretation_source || "local";
  const bestFor = spreadMeta.find((item) => item.id === spread)?.bestFor || "";

  return (
    <div className="tarot-app" ref={rootRef}>
      <div className="tarot-inner">
        <header className="tarot-topbar">
          <div className="tarot-brand">
            <span className="tarot-brand-sigil" aria-hidden="true">✦</span>
            <div>
              <strong>心栈 · 秘境</strong>
              <small>TAROT & SELF</small>
            </div>
          </div>
          <nav className="tarot-nav" aria-label="塔罗功能">
            {VIEWS.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={view === item.id ? "active" : ""}
                  onClick={() => navigate(item.id)}
                >
                  <Icon size={13} /> {item.label}
                </button>
              );
            })}
          </nav>
          <span className="tarot-local-badge"><ShieldCheck size={12} /> 记录只保存在这颗搭子</span>
        </header>

        {view === "reading" && (
          <>
            <StepFlow active={stage === "question" ? 0 : stage === "shuffle" ? 1 : 2} />

            {stage === "question" && (
              <main className="tarot-question-stage">
                <section className="tarot-question-panel">
                  <span className="tarot-kicker">THE MIRROR · 自我之镜</span>
                  <h2 className="tarot-display-title">牌不是答案，<br />是另一种看法。</h2>
                  <p className="tarot-lead">完整 78 张塔罗牌：22 张大阿尔克那与 56 张小阿尔克那。抽出一组符号，重新理解你正在经历的事情。</p>
                  <div className="mt-4">
                    <label className="tarot-field-label" htmlFor="tarot-question">此刻，你想探索什么？</label>
                    <textarea
                      id="tarot-question"
                      rows={3}
                      maxLength={300}
                      value={question}
                      onChange={(event) => setQuestion(event.target.value)}
                      placeholder="例如：面对现在的工作，我忽略了什么？"
                      className="tarot-textarea"
                    />
                    <div className="tarot-theme-row" role="group" aria-label="探索主题">
                      {TAROT_THEMES.map((item) => (
                        <button
                          key={item}
                          type="button"
                          className={`tarot-chip ${theme === item ? "active" : ""}`}
                          onClick={() => setTheme(item)}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                    <span className="tarot-field-label">选择牌阵</span>
                    <div className="tarot-spread-grid" role="radiogroup" aria-label="选择牌阵">
                      {spreadMeta.map((item) => (
                        <label key={item.id} className={`tarot-spread-option ${spread === item.id ? "selected" : ""}`} title={item.bestFor}>
                          <input
                            type="radio"
                            name="tarot-spread"
                            checked={spread === item.id}
                            onChange={() => setSpread(item.id)}
                          />
                          <span>
                            <strong>{item.name}</strong>
                            <small>{item.tagline}</small>
                          </span>
                          <i>{item.count} 张</i>
                        </label>
                      ))}
                    </div>
                    <p className="tarot-spread-best-for">{bestFor}</p>
                    <label className="tarot-reversed-toggle">
                      <input type="checkbox" checked={allowReversed} onChange={(event) => setAllowReversed(event.target.checked)} />
                      <span>加入逆位</span>
                      <small>逆位不等于坏结果</small>
                    </label>
                    <button type="button" className="tarot-primary-btn w-full" onClick={begin}>
                      静心，开始抽牌 <ArrowRight size={15} />
                    </button>
                    <p className="tarot-boundary">用于娱乐、文化学习与自我反思；不替代医疗、法律、投资或危机决策。</p>
                  </div>
                </section>

                <section className="tarot-deck-stage" aria-label="秘境塔罗牌组预览">
                  <span className="tarot-orbit one" aria-hidden="true" />
                  <span className="tarot-orbit two" aria-hidden="true" />
                  <div className="tarot-deck-stack">
                    <div className="tarot-stack-card third"><TarotCardView flipped={false} /></div>
                    <div className="tarot-stack-card second"><TarotCardView flipped={false} /></div>
                    <div className="tarot-stack-card first"><TarotCardView flipped={false} /></div>
                  </div>
                  <div className="tarot-deck-caption">
                    <span>78</span>
                    <p>完整韦特牌组<br />大阿尔克那 · 小阿尔克那</p>
                  </div>
                </section>
              </main>
            )}

            {stage === "shuffle" && (
              <main className="tarot-draw-stage">
                <section className="tarot-draw-sidebar">
                  <button type="button" className="tarot-back-link" onClick={resetRitual}>
                    <ArrowLeft size={13} /> 返回问题
                  </button>
                  <span className="tarot-kicker">SHUFFLE &amp; CHOOSE</span>
                  <h2>让注意力，<br />停在一张牌上。</h2>
                  <blockquote className="tarot-question-quote">{question.trim() || "此刻，我有什么值得看见？"}</blockquote>
                  <div className="tarot-spread-name">
                    <span>{spreadLabel(spread)} · {needed} 张</span>
                  </div>
                  <div className="tarot-progress">
                    <span>已选择</span>
                    <strong>{drawn.length}<i> / {needed}</i></strong>
                    <div className="tarot-progress-dots">
                      {Array.from({ length: needed }).map((_, index) => (
                        <i key={index} className={index < drawn.length ? "filled" : ""} />
                      ))}
                    </div>
                  </div>
                  <p className="tarot-draw-tip">不用寻找“最有感觉”的正确答案。凭直觉点击牌背，也可以把选择看作一次随机象征练习。</p>
                  <button type="button" className="tarot-secondary-btn" onClick={shuffleAgain} disabled={shuffling}>
                    <Shuffle size={13} /> {shuffling ? "洗牌中…" : "重新洗牌"}
                  </button>
                </section>
                <section className={`tarot-fan-stage ${shufflePhase === "riffle" || shufflePhase === "cut" ? "is-shuffling" : ""} ${shufflePhase === "spread" ? "is-dealing" : ""}`}>
                  {shufflePhase === "riffle" || shufflePhase === "cut" ? (
                    <div className={`tarot-shuffle-scene phase-${shufflePhase}`} aria-label="正在洗牌">
                      <div className="tarot-shuffle-pile left">
                        {Array.from({ length: 7 }).map((_, cardIndex) => (
                          <span key={cardIndex} className="tarot-shuffle-card" style={{ "--i": cardIndex }}>
                            <TarotBackMark />
                          </span>
                        ))}
                      </div>
                      <div className="tarot-shuffle-pile right">
                        {Array.from({ length: 7 }).map((_, cardIndex) => (
                          <span key={cardIndex} className="tarot-shuffle-card" style={{ "--i": cardIndex }}>
                            <TarotBackMark />
                          </span>
                        ))}
                      </div>
                      <div className="tarot-shuffle-caption">
                        <Shuffle size={14} />
                        {shufflePhase === "riffle" ? "正在交错洗牌…" : "切牌，重新整理牌堆…"}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="tarot-draw-mat">
                        <div className="tarot-draw-mat-head">
                          <span>抽牌区 · {spreadLabel(spread)}</span>
                          <span>{drawn.length} / {needed}</span>
                        </div>
                        <div className="tarot-draw-slots">
                          {Array.from({ length: needed }).map((_, index) => {
                            const position = activePositions[index] || activePositions[0];
                            const drawnCard = index < drawn.length ? drawn[index] : null;
                            return (
                              <div key={index} className={`tarot-draw-slot ${drawnCard ? "filled" : ""}`}>
                                <span className="tarot-draw-slot-label">{index + 1} · {position?.name || `第 ${index + 1} 张`}</span>
                                <div className="tarot-draw-slot-card">
                                  {drawnCard ? (
                                    <TarotCardView
                                      key={`${selectedSlots[index]}-${drawnCard.cardId}`}
                                      card={tarotCardForId(drawnCard.cardId)}
                                      drawn={drawnCard}
                                      flipped
                                      className="tarot-placed-card"
                                    />
                                  ) : (
                                    <span className="tarot-draw-slot-ghost"><span>{index + 1}</span></span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="tarot-fan-grid">
                        {order.slice(0, 9).map((cardId, slot) => {
                          const selectedIndex = selectedSlots.indexOf(slot);
                          const selected = selectedIndex >= 0;
                          return (
                            <div key={`${cardId}-${slot}`} className={`tarot-fan-slot slot-${slot} ${selected ? "drawn" : ""}`} style={{ "--slot": slot }}>
                              {selected && <span className="tarot-fan-empty">已抽 {selectedIndex + 1}</span>}
                              <TarotCardView
                                card={tarotCardForId(cardId)}
                                flipped={false}
                                onClick={() => selectCard(slot)}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <div className="tarot-fan-instruction">
                    <span className={drawn.length < needed && !shuffling ? "tarot-fan-pulse" : ""}>
                      {shuffling
                        ? shufflePhase === "riffle"
                          ? "正在交错洗牌……"
                          : shufflePhase === "cut"
                            ? "正在切牌……"
                            : "正在摊开牌阵……"
                        : drawn.length < needed
                          ? `从牌扇中抽牌，再选择 ${needed - drawn.length} 张`
                          : "牌已落入牌阵，可以查看这次解读了"}
                    </span>
                    <button type="button" className="tarot-primary-btn" disabled={drawn.length !== needed || shuffling} onClick={reveal}>
                      查看解读 <ArrowRight size={15} />
                    </button>
                  </div>
                </section>
              </main>
            )}

            {stage === "result" && current && (
              <main className="tarot-result-stage">
                <section className="tarot-result-head">
                  <div>
                    <span className="tarot-kicker">YOUR READING · {current.theme}</span>
                    <h2>{current.question}</h2>
                    <p>{formatTarotDate(current.createdAt)} · {spreadLabel(current.spread)} · {current.cards.length} 张牌</p>
                  </div>
                  <button type="button" className="tarot-secondary-btn" onClick={newRitual}>
                    <Plus size={13} /> 新的探索
                  </button>
                </section>

                <section className={`tarot-spread-layout ${current.spread}`}>
                  {cards.map((item, index) => {
                    const position = (spreadPositions[current.spread] || spreadPositions.single)[index] || spreadPositions.single[0];
                    return (
                      <article
                        key={`${item.cardId}-${index}`}
                        className="tarot-reading-position tarot-reveal"
                        style={{ animationDelay: `${index * 90}ms` }}
                      >
                        <div className="tarot-position-label">
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          <div>
                            <h3>{position.name}</h3>
                            <p>{position.description}</p>
                          </div>
                        </div>
                        <div className="tarot-result-card-wrap">
                          <TarotCardView card={item.card} drawn={item} onClick={() => setDetailCard(item.card)} />
                        </div>
                        <div className="tarot-position-static">
                          <span>{item.card.name} · {item.reversed ? "逆位" : "正位"}</span>
                          <div className="tarot-keyword-row">
                            {(item.reversed ? item.card.reversed : item.card.upright).map((keyword) => (
                              <i key={keyword}>{keyword}</i>
                            ))}
                          </div>
                          <p>{item.reversed ? item.card.reversedText : item.card.uprightText}</p>
                        </div>
                      </article>
                    );
                  })}
                </section>

                <section className="tarot-ai-panel">
                  <div className="tarot-ai-head">
                    <h3><Sparkles size={15} /> 专业解读</h3>
                    <span className="tarot-ai-source">
                      {interpreting
                        ? "正在结合牌阵与问题生成…"
                        : interpretationSource === "ai"
                          ? "AI 专业塔罗解读"
                          : "本地牌义综合"}
                    </span>
                  </div>
                  {interpreting ? (
                    <div className="tarot-interpret-loading" aria-live="polite">
                      <div className="tarot-loading-row">
                        <Loader2 size={13} className="animate-spin" /> 正在看牌与牌之间的关系，逐位置整理成针对你问题的解读…
                      </div>
                      <div className="tarot-shimmer" />
                      <div className="tarot-shimmer short" />
                      <div className="tarot-shimmer tiny" />
                    </div>
                  ) : interpretation ? (
                    <>
                      {interpretation.plain_summary && (
                        <div className="tarot-plain-takeaway">
                          <span>说人话</span>
                          <p>{interpretation.plain_summary}</p>
                        </div>
                      )}
                      <div className="tarot-summary-grid">
                        <div className="tarot-insight-card">
                          <span>整体核心主题</span>
                          <p>{interpretation.summary}</p>
                        </div>
                        <div className="tarot-insight-card">
                          <span>牌阵动态与关系</span>
                          <p>{interpretation.synthesis}</p>
                        </div>
                      </div>
                      {(interpretation.advice?.length > 0 || interpretation.verification) && (
                        <div className="tarot-ai-advice">
                          <span>把象征带回现实</span>
                          <ul>
                            {(interpretation.advice || []).map((item, index) => (
                              <li key={index}><Check size={12} />{item}</li>
                            ))}
                          </ul>
                          {interpretation.verification && <p className="tarot-verification">{interpretation.verification}</p>}
                        </div>
                      )}
                      <div className="tarot-position-readings">
                        {(interpretation.positions || []).map((position, index) => (
                          <div className="tarot-position-reading" key={`${position.position}-${index}`}>
                            <div className="tarot-position-reading-head">
                              <span>{String(index + 1).padStart(2, "0")} · {position.position}</span>
                              <strong>{position.card} · {position.reversed ? "逆位" : "正位"}</strong>
                            </div>
                            {position.heading && (
                              <div className="tarot-reading-block">
                                <h4>核心洞察</h4>
                                <p>{position.heading}</p>
                              </div>
                            )}
                            <div className="tarot-reading-block">
                              <h4>结合你的问题</h4>
                              <p>{position.reading}</p>
                            </div>
                            {position.guidance && (
                              <div className="tarot-reading-block tarot-reading-guidance">
                                <h4>给你的指导</h4>
                                <p>{position.guidance}</p>
                              </div>
                            )}
                            <div className="tarot-reading-block muted">
                              <h4>牌面依据</h4>
                              <p>{position.evidence}</p>
                            </div>
                            {position.work_life && (
                              <div className="tarot-reading-block">
                                <h4>工作 / 生活里的样子</h4>
                                <p>{position.work_life}</p>
                              </div>
                            )}
                            {position.reflection && (
                              <div className="tarot-reading-block muted">
                                <h4>留给自己的问题</h4>
                                <p>{position.reflection}</p>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      {current.interpretation_notice && <p className="tarot-source-note">{current.interpretation_notice}</p>}
                    </>
                  ) : (
                    <p className="tarot-source-note">{interpretError || "正在准备解读…"}</p>
                  )}
                </section>

                <section className="tarot-note-box">
                  <label htmlFor="tarot-note">写下你的共鸣、异议或后续</label>
                  <textarea
                    id="tarot-note"
                    rows={4}
                    maxLength={800}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="哪一句最贴近你？哪一句并不符合？准备如何验证……"
                  />
                  <div className="tarot-note-actions">
                    <small>记录保存在这颗搭子里，可在「占卜记录」回看</small>
                    <button type="button" className="tarot-primary-btn" onClick={saveReading} disabled={interpreting}>
                      <BookOpen size={14} /> {savedReadings.some((item) => item.id === current.id) ? "更新记录" : "保存到占卜记录"}
                    </button>
                  </div>
                </section>
                <p className="tarot-disclaimer">塔罗用于娱乐、文化学习与自我反思，不替代医疗、法律、投资或危机决策。解读是一面镜子，不是对未来的裁决。</p>
              </main>
            )}
          </>
        )}

        {view === "library" && (
          <main>
            <div className="tarot-library-head">
              <div>
                <span className="tarot-kicker">FULL DECK · 78 CARDS</span>
                <h2>七十八张牌的原型图鉴</h2>
                <p>22 张大阿尔克那 + 56 张小阿尔克那（权杖 · 圣杯 · 宝剑 · 星币）。点开任意一张查看原型、正逆位与自我提问。</p>
              </div>
              <div className="tarot-search">
                <Search size={14} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索牌名或关键词" aria-label="搜索牌名或关键词" />
              </div>
            </div>
            <div className="tarot-suit-tabs" role="group" aria-label="按花色筛选牌义">
              {[{ id: "all", label: "全部" }, ...TAROT_SUITS].map((suit) => {
                const count = suit.id === "all" ? tarotDeck.length : tarotDeck.filter((card) => tarotSuitOf(card) === suit.id).length;
                return (
                  <button
                    key={suit.id}
                    type="button"
                    className={suitFilter === suit.id ? "active" : ""}
                    onClick={() => setSuitFilter(suit.id)}
                  >
                    {suit.label} {count}
                  </button>
                );
              })}
            </div>
            {filteredCards.length > 0 ? (
              <div className="tarot-library-grid">
                {filteredCards.map((card) => (
                  <button key={card.id} type="button" className="tarot-library-item" onClick={() => setDetailCard(card)}>
                    <TarotCardView card={card} small />
                    <span>{card.numeral} · {tarotSuitLabel(card)} · {card.essence}</span>
                    <strong>{card.name}</strong>
                    <small>{card.upright.join(" · ")}</small>
                  </button>
                ))}
              </div>
            ) : (
              <div className="tarot-empty">
                <Search size={24} />
                <strong>没有找到这张牌</strong>
                <span>试试「希望」「边界」或「女祭司」。</span>
                <button type="button" className="tarot-secondary-btn" onClick={() => setSearch("")}>清除搜索</button>
              </div>
            )}
          </main>
        )}

        {view === "journal" && (
          <main>
            <div className="tarot-journal-head">
              <span className="tarot-kicker">PRIVATE JOURNAL</span>
              <h2>每一次抽牌，都是一次自我对话</h2>
              <p>保存当时的问题、牌面、解读与笔记；也允许未来的你作出不同理解。</p>
            </div>
            {savedReadings.length > 0 ? (
              <div className="tarot-journal-list">
                {savedReadings.map((reading) => (
                  <article key={reading.id} className="tarot-journal-entry">
                    <div className="tarot-journal-main">
                      <div className="tarot-journal-meta">
                        <span>{formatTarotDate(reading.createdAt)}</span>
                        <i>{reading.theme}</i>
                        <span>· {spreadLabel(reading.spread)}</span>
                      </div>
                      <h3>{reading.question}</h3>
                      <p>{(reading.cards || []).map((item) => {
                        const card = tarotCardForId(item.cardId);
                        return `${card.name}${item.reversed ? "·逆" : "·正"}`;
                      }).join("　/　")}</p>
                    </div>
                    <div className="tarot-journal-actions">
                      <button type="button" className="tarot-ghost-btn" onClick={() => openReading(reading)}>
                        回看 <ChevronRight size={13} />
                      </button>
                      <button type="button" className="tarot-danger-btn" onClick={() => deleteReading(reading.id)} aria-label="删除这条占卜记录">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="tarot-empty">
                <History size={26} />
                <strong>还没有保存的解读</strong>
                <span>完成一次抽牌，写下笔记，就能在这里持续回顾。</span>
                <button type="button" className="tarot-primary-btn" onClick={() => { setView("reading"); setStage("question"); }}>
                  开始第一次探索 <ArrowRight size={14} />
                </button>
              </div>
            )}
          </main>
        )}

        {view === "principles" && (
          <main className="tarot-principles">
            <section className="tarot-principle-hero">
              <span className="tarot-kicker">NOT FATE, BUT A MIRROR</span>
              <h2>牌不替你决定人生，它提供另一种叙述。</h2>
              <p>塔罗以图像、原型和象征组织人类经验。这里把它作为文化学习与自我反思工具，不把随机抽牌包装成经过科学验证的预测。</p>
            </section>
            <div className="tarot-principle-flow">
              {[
                { step: "01", title: "静心提问", text: "把模糊的困扰写成一个此刻真正关心的问题，选择适合的牌阵。" },
                { step: "02", title: "洗牌抽牌", text: "凭直觉点击牌背；正逆位与牌阵位置共同构成观察角度。" },
                { step: "03", title: "翻牌解读", text: "先看整体动态，再逐位置结合问题、牌面象征和现实处境理解。" },
                { step: "04", title: "写下共鸣", text: "记录哪一句贴近你、哪一句不符合；你的联想比标准答案更重要。" },
                { step: "05", title: "现实行动", text: "把象征变成一个最近一周能尝试的小动作，用真实经历检验。" },
                { step: "06", title: "回看记录", text: "允许未来的你作出不同理解；重复出现的是提醒，不是证明。" },
              ].map((item) => (
                <div key={item.step}>
                  <span>{item.step}</span>
                  <strong>{item.title}</strong>
                  <p>{item.text}</p>
                </div>
              ))}
            </div>
            <section>
              <div className="tarot-principle-row">
                <span>01</span>
                <div>
                  <h3>二十二张大牌，是一条「愚者之旅」</h3>
                  <p>从愚者的好奇出发，经过关系、秩序、失去、迷雾与整合，最终来到世界。每张牌像人生经验中的一个章节，而不是孤立答案。</p>
                </div>
              </div>
              <div className="tarot-principle-row">
                <span>02</span>
                <div>
                  <h3>正位与逆位，是能量的不同表达</h3>
                  <p>正位通常更顺畅地呈现主题；逆位可以表示受阻、过度、内化或延迟。逆位并不自动等于坏结果，应结合问题、位置与个人联想理解。</p>
                </div>
              </div>
              <div className="tarot-principle-row">
                <span>03</span>
                <div>
                  <h3>专业解读的层次</h3>
                  <p>先看整体结构与牌阵动态，再逐位置结合问题解读；区分牌面象征、传统牌义与个人推论，并给出可验证的行动，而不是替你做决定。</p>
                </div>
              </div>
              <div className="tarot-principle-row">
                <span>04</span>
                <div>
                  <h3>解读最终要回到现实证据</h3>
                  <p>牌义只提供假设。你的真实经历、他人反馈和可执行行动，才是检验理解是否有帮助的重要依据。重大医疗、法律、投资与安全问题应寻求专业支持。</p>
                </div>
              </div>
            </section>
          </main>
        )}
      </div>

      {detailCard && (
        <div className="tarot-modal-overlay" role="dialog" aria-modal="true" onClick={() => setDetailCard(null)}>
          <div className="tarot-modal" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="tarot-modal-close" onClick={() => setDetailCard(null)} aria-label="关闭牌义">
              <X size={16} />
            </button>
            <div className="tarot-modal-visual">
              <TarotCardView card={detailCard} />
            </div>
            <div className="tarot-modal-content">
              <span>{detailCard.numeral} · {tarotSuitLabel(detailCard)} · {detailCard.essence}</span>
              <h2>{detailCard.name}</h2>
              <p>{detailCard.english}</p>
              <div className="tarot-meaning-block">
                <h3>正位</h3>
                <div className="tarot-keyword-row">
                  {detailCard.upright.map((item) => <i key={item}>{item}</i>)}
                </div>
                <p>{detailCard.uprightText}</p>
              </div>
              <div className="tarot-meaning-block">
                <h3>逆位</h3>
                <div className="tarot-keyword-row">
                  {detailCard.reversed.map((item) => <i key={item}>{item}</i>)}
                </div>
                <p>{detailCard.reversedText}</p>
              </div>
              <div className="tarot-reflection-block">
                <span>留给自己的问题</span>
                <p>{detailCard.prompt}</p>
                <small>{detailCard.action}</small>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
