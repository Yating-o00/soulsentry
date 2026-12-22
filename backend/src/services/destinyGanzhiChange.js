// 干支易象 · 万象推演：
// 用问事时刻的日柱作「主象」、时柱作「客象」，再以问题文本的稳定指纹选出「变象」；
// 三组干支的象意、五行生克与合冲关系由确定性算法给出，AI 只负责把象意翻译成白话。
// 不使用随机数：同一问题、同一时刻得到同一结果，便于复盘与验证。
import { Solar } from "lunar-javascript";
import { chinaDate, chinaTime } from "../lib/chinaTime.js";
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { destinyKnowledgePrompt, searchDestinyKnowledge } from "./destinyKnowledge.js";
import {
  GANZHI_BRANCHES,
  GANZHI_IMAGERY_DISCLAIMER,
  GANZHI_STEMS,
  getBranchRelation,
  getElementRelation,
  getGanzhiEntry,
  getStemRelation
} from "./destinyGanzhiImagery.js";

const DISCLAIMER = "干支易象推演把天干地支当作一组传统文化象意，用于整理问题、关系与行动节奏；它不构成对具体事件、健康、法律、投资、婚姻或人身安全的确定性判断。";

const PHASES = {
  support: { key: "support", label: "得助", note: "外部条件在滋养这件事，适合借力推进；先分清哪些是真实支持，哪些只是期待。" },
  advance: { key: "advance", label: "推进", note: "你有能力推动这件事，但会比较耗神；控制节奏，别把所有责任都揽过来。" },
  invest: { key: "invest", label: "投入", note: "你在持续为这件事付出，先确认投入有没有边界和反馈，避免单方面消耗。" },
  pressure: { key: "pressure", label: "承压", note: "外部压力偏强，硬推容易受挫；先补条件、找支持，再决定推进速度。" },
  turn: { key: "turn", label: "转折", note: "事情正在拉扯与重新校准，变化本身不等于坏事；先确认事实，再调整方向。" },
  gather: { key: "gather", label: "汇聚", note: "象意上有连接与聚合的力量，适合协商、整合资源，把分散的部分收拢。" },
  steady: { key: "steady", label: "守中", note: "同气或关系不显，先把节奏稳住；不必急着变招，先看清结构。" }
};

const JIAZI = Array.from({ length: 60 }, (_, index) => `${GANZHI_STEMS[index % 10].name}${GANZHI_BRANCHES[index % 12].name}`);

function cleanText(value, max = 800) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function parseMoment(date, time) {
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? date : chinaDate();
  const timeText = /^\d{1,2}:\d{2}$/.test(String(time || "")) ? time : chinaTime();
  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);
  return { dateText, timeText, year, month, day, hour: Math.min(23, hour), minute: Math.min(59, minute) };
}

/** 稳定的文本指纹：只用于从 60 甲子里选变象，不涉及随机数。 */
export function hashText(text) {
  let hash = 2166136261;
  for (const char of String(text || "")) {
    hash ^= char.codePointAt(0) || 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function jiaziIndexOf(ganzhi) {
  const index = JIAZI.indexOf(ganzhi);
  return index >= 0 ? index : 0;
}

function pickPhase(stemRelation, branchRelations, elementRelation) {
  if ([stemRelation, ...branchRelations].some((item) => item?.key === "chong")) return PHASES.turn;
  if (branchRelations.some((item) => ["he", "sanhe", "sanhui"].includes(item.key)) || stemRelation?.key === "he") {
    return PHASES.gather;
  }
  if (elementRelation?.key === "generated") return PHASES.support;
  if (elementRelation?.key === "control") return PHASES.advance;
  if (elementRelation?.key === "controlled") return PHASES.pressure;
  if (elementRelation?.key === "generate") return PHASES.invest;
  return PHASES.steady;
}

function symbolOf(ganzhi, label) {
  const entry = getGanzhiEntry(ganzhi);
  const stem = GANZHI_STEMS.find((item) => item.name === ganzhi[0]) || null;
  const branch = GANZHI_BRANCHES.find((item) => item.name === ganzhi[1]) || null;
  return {
    label,
    ganzhi,
    stem: stem?.name || "",
    branch: branch?.name || "",
    element: entry?.element || stem?.element || "",
    yin_yang: entry?.yin_yang || "",
    persona: entry?.persona || "",
    imagery: entry?.imagery || [],
    qualities: entry?.qualities || [],
    shadow: entry?.shadow || "",
    stem_detail: stem ? { name: stem.name, element: stem.element, yin_yang: stem.yin_yang, persona: stem.persona, imagery: stem.imagery, qualities: stem.qualities } : null,
    branch_detail: branch ? { name: branch.name, element: branch.element, yin_yang: branch.yin_yang, persona: branch.persona, imagery: branch.imagery, qualities: branch.qualities } : null
  };
}

/** 问题里出现的干支象意：只用于给解读提供线索，不改变主客象。 */
export function matchQuestionSignals(question) {
  const text = String(question || "");
  if (!text) return [];
  const scored = [];
  for (const item of [...GANZHI_STEMS, ...GANZHI_BRANCHES]) {
    let score = 0;
    if (text.includes(item.name)) score += 5;
    for (const keyword of item.keywords || []) {
      if (text.includes(keyword)) score += 3;
    }
    for (const word of item.imagery || []) {
      if (text.includes(word)) score += 2;
    }
    for (const quality of item.qualities || []) {
      if (text.includes(quality)) score += 2;
    }
    if (score > 0) {
      scored.push({
        name: item.name,
        type: item.type,
        element: item.element,
        score,
        imagery: item.imagery,
        persona: item.persona
      });
    }
  }
  return scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "zh")).slice(0, 4);
}

/**
 * 确定性推演：
 * 主象 = 日柱（问事人/当下状态），客象 = 时柱（所问之事/外部语境），
 * 变象 = 以问题指纹从六十甲子中选出（变化方向与落点）。
 */
export function castGanzhiChange({ question = "", date, time } = {}) {
  const text = cleanText(question, 800);
  const moment = parseMoment(date, time);
  const solar = Solar.fromYmdHms(moment.year, moment.month, moment.day, moment.hour, moment.minute, 0);
  const lunar = solar.getLunar();
  const pillars = {
    year: lunar.getYearInGanZhiExact(),
    month: lunar.getMonthInGanZhiExact(),
    day: lunar.getDayInGanZhiExact(),
    hour: lunar.getTimeInGanZhi()
  };

  const subject = symbolOf(pillars.day, "主象");
  const guest = symbolOf(pillars.hour, "客象");

  const seed = hashText(`${text}|${moment.dateText}|${moment.timeText}`);
  let changeIndex = (seed + jiaziIndexOf(pillars.day) * 7 + jiaziIndexOf(pillars.hour) * 13) % 60;
  if (JIAZI[changeIndex] === pillars.day || JIAZI[changeIndex] === pillars.hour) {
    changeIndex = (changeIndex + 1) % 60;
  }
  const change = symbolOf(JIAZI[changeIndex], "变象");

  const stemRelation = getStemRelation(subject.stem, guest.stem);
  const branchRelations = getBranchRelation(subject.branch, guest.branch);
  const elementRelation = getElementRelation(subject.element, guest.element);
  const changeBranchRelations = getBranchRelation(subject.branch, change.branch);
  const changeElementRelation = getElementRelation(subject.element, change.element);
  const phase = pickPhase(stemRelation, branchRelations, elementRelation);
  const signals = matchQuestionSignals(text);

  const keywords = [...new Set([
    ...subject.imagery,
    ...guest.imagery,
    ...change.imagery,
    ...subject.qualities,
    ...guest.qualities,
    ...change.qualities
  ])].slice(0, 12);

  return {
    method: "干支易象 · 万象推演",
    question: text,
    date: moment.dateText,
    time: moment.timeText,
    lunar_date: `${lunar.getYearInGanZhiExact()}年 ${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    day_gan_zhi: pillars.day,
    pillars,
    subject,
    guest,
    change,
    relations: {
      stem: stemRelation,
      branches: branchRelations,
      element: elementRelation,
      change_branches: changeBranchRelations,
      change_element: changeElementRelation
    },
    phase,
    signals,
    keywords,
    scene: `${subject.ganzhi}（${subject.persona}）遇 ${guest.ganzhi}（${guest.persona}），变向 ${change.ganzhi}（${change.persona}）。${phase.note}`,
    sources: [
      { source: "《三命通会》", chapter: "天干地支", quote: "" },
      { source: "《三命通会》", chapter: "生克合冲", quote: "" }
    ],
    disclaimer: DISCLAIMER
  };
}

export function summarizeGanzhiChangeForPrompt(cast) {
  if (!cast) return "";
  const relations = [
    cast.relations.stem?.note,
    ...(cast.relations.branches || []).map((item) => item.note),
    cast.relations.change_element?.note
  ].filter(Boolean).join("；");
  return `问事时间：${cast.date} ${cast.time}（${cast.lunar_date}）
四柱：年${cast.pillars.year}、月${cast.pillars.month}、日${cast.pillars.day}、时${cast.pillars.hour}
主象（日柱，问事人/当下状态）：${cast.subject.ganzhi}——${cast.subject.persona}。象意：${cast.subject.imagery.join("、")}。提醒：${cast.subject.shadow}
客象（时柱，所问之事/外部语境）：${cast.guest.ganzhi}——${cast.guest.persona}。象意：${cast.guest.imagery.join("、")}。提醒：${cast.guest.shadow}
变象（变化方向与落点）：${cast.change.ganzhi}——${cast.change.persona}。象意：${cast.change.imagery.join("、")}。提醒：${cast.change.shadow}
关系：${relations || "关系不显，先守住节奏"}
变化阶段：${cast.phase.label}——${cast.phase.note}
问题里出现的象意：${(cast.signals || []).map((item) => `${item.name}（${item.persona}）`).join("、") || "无直接命中的干支词，按主客变三象解读"}`;
}

function cleanMultiline(value, max = 1800) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function fallbackReading(cast) {
  const focus = cast.question || "你这次问的事";
  const relationText = [
    cast.relations.stem?.note,
    ...(cast.relations.branches || []).map((item) => item.note),
    cast.relations.change_element?.note
  ].filter(Boolean).join(" ");
  return {
    title: `干支易象 · ${cast.subject.ganzhi}遇${cast.guest.ganzhi}｜关于「${focus.slice(0, 18)}」`,
    plain_summary: `你问的是「${focus}」。这次象意主要在提醒你先看清自己的状态和外部环境的关系，再决定推进节奏；先做一件本周能验证的小事。`,
    summary: `你问的是「${focus}」。这次以日柱${cast.subject.ganzhi}为主象、时柱${cast.guest.ganzhi}为客象，变象落在${cast.change.ganzhi}，整体呈现「${cast.phase.label}」的节奏。${cast.phase.note} 象意只能帮助你看清关系和变化方向，具体结果仍要回到现实反馈。`,
    confidence: "medium",
    sections: [
      {
        title: "先回答你这件事",
        content: `先不急着问“成不成”。主象${cast.subject.ganzhi}像是你此刻带着的状态：${cast.subject.persona}；客象${cast.guest.ganzhi}像是这件事或外部环境的样子：${cast.guest.persona}。两者相遇时，${cast.phase.note} 变象${cast.change.ganzhi}提示变化可能落在${cast.change.qualities.join("、")}这一面。`,
        items: []
      },
      {
        title: "主象：你此刻的状态",
        content: `${cast.subject.ganzhi}，${cast.subject.yin_yang}，属${cast.subject.element}。象意关键词：${cast.subject.imagery.join("、")}。${cast.subject.shadow}`,
        items: []
      },
      {
        title: "客象：事情与外部的样子",
        content: `${cast.guest.ganzhi}，${cast.guest.yin_yang}，属${cast.guest.element}。象意关键词：${cast.guest.imagery.join("、")}。${cast.guest.shadow}`,
        items: []
      },
      {
        title: "关系与变化落点",
        content: `${relationText || "主客之间没有明显的合冲关系，先按自己的节奏观察。"} 变象${cast.change.ganzhi}的提醒是：${cast.change.shadow}`,
        items: cast.relations.branches.map((item) => `${item.label}：${item.note}`)
      },
      {
        title: "如果现在推进",
        content: `先抓住一个本周能验证的小动作，再根据现实反馈决定是否加码。${cast.phase.key === "pressure" || cast.phase.key === "turn" ? "当前阶段更适合先补条件、校准方向，而不是一次性押上全部资源。" : "当前阶段可以小步推进，但不要因为象意顺利就跳过事实核实。"}`,
        items: []
      },
      {
        title: "需要现实核实的信息",
        content: "干支象意不能替代合同、财务数据、对方明确表态、医生或律师意见。涉及这些内容时，请回到现实确认，再谈行动。",
        items: ["事实、数字与时间节点", "对方或合作方的真实意愿", "涉及健康、法律、投资时先咨询专业人士"]
      }
    ],
    actions: [
      "把问题收窄成一句本周可以验证的话",
      "把事实与猜测分开写",
      "给重要决定至少留一晚"
    ],
    sources: cast.sources,
    disclaimer: DISCLAIMER
  };
}

function sanitizeReading(raw, cast) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const allowed = new Map((cast.sources || []).map((item) => [`${item.source}::${item.chapter}`, item]));
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 8)
    .map((section) => ({
      title: cleanText(section?.title, 40),
      content: cleanMultiline(section?.content, 1600),
      items: cleanList(section?.items, 6, 180)
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  const sources = [];
  for (const item of Array.isArray(data.sources) ? data.sources : []) {
    const key = `${cleanText(item?.source, 40)}::${cleanText(item?.chapter, 40)}`;
    if (allowed.has(key) && !sources.some((source) => `${source.source}::${source.chapter}` === key)) {
      sources.push({ ...allowed.get(key) });
    }
  }
  if (sources.length === 0) sources.push(...cast.sources);
  const fallback = fallbackReading(cast);
  return {
    title: cleanText(data.title, 60) || fallback.title,
    plain_summary: cleanMultiline(data.plain_summary ?? data.easy_read ?? data.plain, 360) || fallback.plain_summary || "",
    summary: cleanMultiline(data.summary, 1000) || fallback.summary,
    confidence: ["low", "medium", "high"].includes(data.confidence) ? data.confidence : "medium",
    sections: sections.length > 0 ? sections : fallback.sections,
    actions: cleanList(data.actions, 8, 220).length > 0 ? cleanList(data.actions, 8, 220) : fallback.actions,
    sources,
    disclaimer: DISCLAIMER
  };
}

export async function runGanzhiChangeInterpret({ question = "", cast } = {}) {
  if (!cast) throw new Error("先完成干支推演");
  const knowledgeEntries = searchDestinyKnowledge(`${question || ""} 干支易象 象意 京房 管辂`, { limit: 4 });
  const prompt = `用户的问题：${String(question || "").slice(0, 800)}

干支易象盘面：
${summarizeGanzhiChangeForPrompt(cast)}

知识库参考（只用于解释干支象意、关系与京房/管辂象数传统关联，不改变盘面数据，不编造原文或书目）：
${destinyKnowledgePrompt(knowledgeEntries)}

请只输出 JSON：
{"title":"解读标题（40字内）","plain_summary":"说人话：用 2-3 句完全不带干支术语的日常语言，说清这次解读对用户问题的核心提醒（80-160字）","summary":"先给 200-350 字的总体回答：直接回应用户问题，并说明主象、客象、变象与变化阶段给出的主要倾向；用倾向性表述，不做绝对断言","confidence":"low|medium|high","sections":[
{"title":"先回答你这件事","content":"直接回应用户的具体问题，先说人话，再点出主客变三象依据（250-450字）","items":[]},
{"title":"主象：你此刻的状态","content":"解释日柱干支的象意如何对应问事人的处境（200-350字）","items":[]},
{"title":"客象：事情与外部的样子","content":"解释时柱干支的象意如何对应所问之事（200-350字）","items":[]},
{"title":"关系与变化落点","content":"说明主客之间的合冲生克与变象的含义（250-450字）","items":["关系提示"]},
{"title":"如果现在推进","content":"推进的具体表现、风险与注意点（180-300字）","items":[]},
{"title":"如果先观察","content":"等待或换一种做法的价值与观察窗口（180-300字）","items":[]},
{"title":"可以怎么做与需要核实的信息","content":"把建议落到具体动作，并列出必须现实核实的内容（200-350字）","items":["具体行动"]}
],"actions":["3-8 条现实可执行动作"],"sources":[{"source":"《三命通会》","chapter":"天干地支","quote":""}]}

要求：
0. 专业分析 + 易懂表达：专业分析要落到主象、客象、变象、干支关系与变化阶段等具体结构，结合实际处境说明依据；同时把术语翻成日常语言，plain_summary 完全不带术语。
1. 必须围绕用户问的具体事情展开，不要泛泛讲干支理论；术语第一次出现时用括号解释。
2. 只能使用盘面提供的象意、关系与阶段，不要编造经典原文或新增干支关系；sources 只能引用盘面给定的出处。
3. 区分“象意结构”“传统解释”“现实建议”三层；不预测生死、疾病、投资结果、法律结果或婚姻成败。
4. 详细但不重复；优先写这件事的变量、时机、风险和可验证动作。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的干支易象解读 Agent。你熟悉十天干、十二地支的象意、五行生克与合冲关系，也了解京房纳甲与管辂取象传统，但清楚它只是传统文化与自我反思工具。你同时做到专业分析与通俗易懂：推演要落到具体干支象意与关系，表达要日常、清楚、可行动。你擅长围绕用户的具体问题，把主象、客象、变象翻译成通俗、有层次、可行动的推演；不编造原文，不做确定性预言，不替代医疗、法律、投资或安全决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 6000,
      fetchTimeout: 45000,
      preferDeepSeek: true
    });
    return sanitizeReading(result.data, cast);
  } catch (error) {
    console.warn("[destiny/ganzhi-change] 解读降级:", error?.message || error);
    return sanitizeReading(null, cast);
  }
}

export { DISCLAIMER as GANZHI_CHANGE_DISCLAIMER, PHASES as GANZHI_CHANGE_PHASES };
