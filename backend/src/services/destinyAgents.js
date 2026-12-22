// 命理搭子的三个 Agent 层：
// 情境 Agent 决定这次该看哪些维度；解读 Agent 基于结构化盘面 + RAG 生成有出处的通俗解读；
// 知识库 Agent 只回答命理概念与学习方法，不替用户做现实决策。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { summarizeChartForPrompt } from "./destinyChart.js";
import { destinyKnowledgePrompt, relatedDestinyEntries, searchDestinyKnowledge } from "./destinyKnowledge.js";

const DIMENSION_OPTIONS = [
  "紫微命宫", "十二宫", "大限", "流年", "流月", "流日",
  "八字十神", "日主强弱", "五行生克", "大运", "奇门方位", "奇门用神",
];
const DIMENSION_SET = new Set(DIMENSION_OPTIONS);

const DISCLAIMER = "命理解读属于传统文化研究与自我反思，不构成对命运、医疗、法律、投资或人身安全的确定性判断；请把建议当作观察和行动的参考，而不是替代现实决策。";

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1200) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cleanDimensions(value) {
  const list = (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, 20))
    .filter((item) => DIMENSION_SET.has(item));
  return [...new Set(list)].slice(0, 6);
}

function fallbackContext(question) {
  const text = String(question || "");
  let dimensions = ["紫微命宫", "流年", "八字十神"];
  let questionType = "综合";
  let focusPalaces = ["命宫"];
  if (/(事业|工作|升职|创业|职业|跳槽|合作|谈判)/.test(text)) {
    dimensions = ["十二宫", "流年", "八字十神", "奇门方位"];
    questionType = "事业";
    focusPalaces = ["官禄", "命宫", "迁移"];
  } else if (/(感情|恋爱|婚姻|伴侣|关系|分手|复合)/.test(text)) {
    dimensions = ["十二宫", "流年", "八字十神"];
    questionType = "感情";
    focusPalaces = ["夫妻", "命宫", "福德"];
  } else if (/(财运|钱|收入|投资|生意|副业)/.test(text)) {
    dimensions = ["十二宫", "流年", "八字十神", "大运"];
    questionType = "财运";
    focusPalaces = ["财帛", "官禄", "田宅"];
  } else if (/(健康|身体|睡眠|焦虑|情绪)/.test(text)) {
    dimensions = ["十二宫", "流年", "五行生克"];
    questionType = "身心";
    focusPalaces = ["疾厄", "福德", "命宫"];
  } else if (/(学业|考试|考研|考公|学习|论文)/.test(text)) {
    dimensions = ["十二宫", "流年", "八字十神"];
    questionType = "学业";
    focusPalaces = ["官禄", "命宫", "父母"];
  } else if (/(出行|搬家|方位|时机|什么时候|要不要|决策|选择)/.test(text)) {
    dimensions = ["奇门方位", "奇门用神", "流日"];
    questionType = "决策";
    focusPalaces = ["迁移", "命宫"];
  }
  return {
    question_type: questionType,
    main_concern: cleanText(question, 120) || "用户没有填写具体问题",
    dimensions,
    reason: "根据问题主题先取与它最相关的宫位、时间层级和奇门维度；没有命盘时以问事时刻为主。",
    focus_palaces: focusPalaces,
    qimen_question: cleanText(question, 160),
    time_scope: "先看当前流年/流日，再结合大限或大运；具体行动窗口结合奇门方位。",
    fallback: true,
  };
}

export function sanitizeDestinyContext(raw, question = "") {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const dimensions = cleanDimensions(data.dimensions);
  if (dimensions.length === 0) return fallbackContext(question);
  return {
    question_type: cleanText(data.question_type, 20) || "综合",
    main_concern: cleanText(data.main_concern, 160) || cleanText(question, 160),
    dimensions,
    reason: cleanText(data.reason, 400),
    focus_palaces: cleanList(data.focus_palaces, 4, 12).filter((palace) => /^(命宫|兄弟|夫妻|子女|财帛|疾厄|迁移|仆役|官禄|田宅|福德|父母)$/.test(palace)),
    qimen_question: cleanText(data.qimen_question, 200),
    time_scope: cleanText(data.time_scope, 120),
    fallback: false,
  };
}

/** 情境 Agent：先理解问题，再决定调用哪些命理维度。 */
export async function runDestinyContext({ question, chart } = {}) {
  const summary = summarizeChartForPrompt(chart);
  const prompt = `用户的问题：${String(question || "").slice(0, 800)}

可用盘面摘要：
${summary}

可选维度：${DIMENSION_OPTIONS.join("、")}

请只输出 JSON：
{"question_type":"事业|感情|财运|学业|身心|决策|综合","main_concern":"你理解到的核心关切（80字内）","dimensions":["从可选维度中选择 2-5 个真正相关的"],"reason":"为什么选这些维度（120字内）","focus_palaces":["需要重点看的宫位，如 命宫/官禄/夫妻/财帛/疾厄/迁移/福德"],"qimen_question":"如果要起奇门，把问题收敛成一句可判断的事（80字内）","time_scope":"这次重点看流年/流月/流日/大限中的哪些层级"}
要求：不要一次把所有维度都选上；没有命盘时不要假装有本命盘，以奇门和问事时刻为主。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的情境分析 Agent。你熟悉紫微斗数、八字与奇门遁甲的适用边界，负责判断用户当下真正问的是什么、需要哪些盘面维度，不负责下结论。输出严格 JSON，不要编造盘面。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1800,
      fetchTimeout: 22000,
      preferDeepSeek: true,
    });
    return sanitizeDestinyContext(result.data, question);
  } catch (error) {
    console.warn("[destiny/context] 情境分析降级:", error?.message || error);
    return fallbackContext(question);
  }
}

function sourceFromEntry(entry) {
  return {
    title: entry.title,
    source: entry.source,
    chapter: entry.chapter,
    quote: entry.quote || "",
    meaning: entry.meaning,
  };
}

export function sanitizeDestinyReading(raw, entries = []) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const allowedSources = new Map((Array.isArray(entries) ? entries : []).map((entry) => [`${entry.source}::${entry.chapter}`, entry]));
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    // 问事回答要条理清楚、不赘述：最多 6 节，每节只保留一个重点和少量要点。
    .slice(0, 6)
    .map((section) => ({
      title: cleanText(section?.title, 32),
      content: cleanMultiline(section?.content, 800),
      items: cleanList(section?.items, 4, 100),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  const sources = [];
  for (const source of Array.isArray(data.sources) ? data.sources : []) {
    const key = `${cleanText(source?.source, 40)}::${cleanText(source?.chapter, 40)}`;
    const entry = allowedSources.get(key);
    if (entry && !sources.some((item) => `${item.source}::${item.chapter}` === key)) {
      sources.push(sourceFromEntry(entry));
    }
  }
  if (sources.length === 0) sources.push(...entries.slice(0, 3).map(sourceFromEntry));
  const confidence = ["low", "medium", "high"].includes(data.confidence) ? data.confidence : "medium";
  return {
    title: cleanText(data.title, 50) || "命盘解读",
    plain_summary: cleanMultiline(data.plain_summary ?? data.easy_read ?? data.plain, 360),
    summary: cleanMultiline(data.summary, 300),
    confidence,
    sections,
    actions: cleanList(data.actions, 5, 100),
    sources,
    disclaimer: cleanText(data.disclaimer, 400) || DISCLAIMER,
  };
}

/** 解读 Agent：结构化盘面 + RAG + 通俗解读，必须带出处。 */
export async function runDestinyInterpret({ question, chart, context } = {}) {
  const entries = searchDestinyKnowledge(`${question || ""} ${(context?.dimensions || []).join(" ")}`, { limit: 5 });
  const prompt = `用户问题：${String(question || "").slice(0, 800)}
情境分析：${JSON.stringify(context || {})}

命盘摘要：
${summarizeChartForPrompt(chart)}

知识库（已纳入京房八宫纳甲/世应飞伏/卦气、管辂风角占候/射覆/外应等象数传统；只能引用这里的内容，引用时写出来源与篇目；不要编造原文）：
${destinyKnowledgePrompt(entries)}

请用通俗中文输出只含 JSON 的解读。要求：条理清楚、短而具体，总字数控制在 600-900 字；不铺陈背景、不重复、不把术语讲成教科书；先说结论，再给依据和行动。
{"title":"解读标题（30字内）","plain_summary":"说人话：用 2-3 句完全不带命理术语的日常语言，说清这次解读对用户问题的核心意思（80-160字）","summary":"120-180字，直接回答用户问的这件事：主要倾向、最重要的一条提醒。用倾向性表述，不说死","confidence":"low|medium|high","sections":[
{"title":"先回答你这件事","content":"100-180字，直接回应用户的问题，点出最关键的2-3个盘面依据；先说人话，术语第一次出现时用括号解释","items":[]},
{"title":"关键变量","content":"一句话说明怎么判断这件事的走向","items":["变量一：可控/只能观察（30字内）","变量二：可控/只能观察（30字内）","变量三：可控/只能观察（30字内）"]},
{"title":"现在可以做什么","content":"","items":["今天：一个具体动作（30字内）","本周：一个具体动作（30字内）","本月：一个具体动作（30字内）"]},
{"title":"需要现实核实","content":"","items":["最多2条必须去问、去查、去验证的事实（每条30字内）"]}
],"actions":["最多3条现实可执行动作，每条25字内"],"sources":[{"source":"知识库里的书名","chapter":"篇目","quote":"仅在有可靠原文时填写"}],"disclaimer":"不构成确定性判断"}
写作要求：
0. 专业分析 + 易懂表达：专业分析必须落到盘面具体结构（宫位、星曜、四化、十神、五行、卦爻、世应六亲、体用、三传、干支关系等）和现实变量，说明依据，不能泛泛而谈；易懂表达要求每个术语第一次出现时用括号或白话解释，像向朋友解释一样自然，plain_summary 必须完全不带术语。
1. 只写 4-5 个 section，最多 5 个；每个 section 只讲一件新信息，内容不够就省略，不要凑字数。
2. 先讲人话，再讲术语；术语第一次出现时用括号翻译，例如“化忌（可以理解为注意力和压力的落点）”，不要连续堆术语。
3. 每个判断尽量对应知识库出处；找不到出处就降低 confidence，不编造经典原文；sources 最多 3 条。
4. 区分“盘面结构”“传统解释”“现实建议”，不把象征系统说成事实；不预测生死、疾病、投资收益、法律结果或婚姻成败。
5. 不写重复的“推进/等待”长段落。需要讲两种节奏时，只在“关键变量”里各用一句话带过。
6. 如果盘中信息不足，用一句话说明“这张盘只能看到……，不能据此判断……”，并告诉用户还需要补充什么，不要展开成长段。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是命理搭子的解读 Agent。你熟悉紫微斗数、八字、奇门遁甲、六爻，以及京房八宫纳甲、世应飞伏、卦气与管辂风角占候、射覆外应等象数传统，也清楚它们的适用边界。你要同时做到专业分析与通俗易懂：先基于盘面具体结构做专业推演，再用日常语言把术语和结论讲清楚，让没有命理基础的人也能听懂并落到行动。你的任务是把结构化盘面翻译成普通人能理解、能验证、能行动的语言；尤其擅长针对用户问的具体事情做简洁推演：先说结论，再给盘面依据，再拆关键变量和行动。必须区分盘面事实、传统解释和现实建议，不能编造经典原文，不能做确定性预言，不能替代医疗、法律、投资或安全决策。回答用简体中文，语气温和、克制、有出处，简洁、有条理、不赘述。`,
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 3800,
      fetchTimeout: 55000,
    });
    return { reading: sanitizeDestinyReading(result.data, entries), entries };
  } catch (error) {
    console.warn("[destiny/interpret] 解读降级:", error?.message || error);
    const focus = cleanText(question, 160) || "你这次问的事";
    const chartSummary = summarizeChartForPrompt(chart).slice(0, 1400);
    const dimensions = (context?.dimensions || []).map((item) => DIMENSION_OPTIONS.includes(item) ? item : "").filter(Boolean);
    const focusPalaces = context?.focus_palaces || [];
    const reading = sanitizeDestinyReading({
      title: `关于「${focus.slice(0, 18)}」的结构参考`,
      plain_summary: `这次先不把话讲玄：你问的是「${focus}」。盘面只能提示倾向和需要留意的变量，不能替你确认结果；先把问题收窄成一件本周能验证的小事，再根据真实反馈决定下一步。`,
      summary: `你问的是「${focus}」。这次完整解读暂时没有返回，先给一个结构化的参考：${context?.main_concern ? `核心关切是「${context.main_concern}」。` : ""}盘面只能提示倾向和变量，不能确认具体结果；重要事实仍需回到现实核实。`,
      confidence: "low",
      sections: [
        {
          title: "先回答你这件事",
          content: `从盘面能确认的是结构倾向和需要注意的变量，不能确认具体结果、对方真实想法或某一天一定会发生什么。${dimensions.length ? `这次重点看${dimensions.join("、")}；` : ""}${focusPalaces.length ? `对应宫位先看${focusPalaces.join("、")}。` : ""}先把问题收窄成一句可验证的话。`,
          items: [],
        },
        {
          title: "盘面线索",
          content: chartSummary.slice(0, 320),
          items: [],
        },
        {
          title: "关键变量",
          content: "把已知事实和猜测分开，先看哪一项是你能控制的。",
          items: [
            focusPalaces[0] ? `「${focusPalaces[0]}」相关领域，先写下3条已知事实` : "写下3条已知事实，和猜测分开",
            "找一个本周就能验证的小结果",
            "确认最坏情况是否可承受，再决定推进速度",
          ],
        },
        {
          title: "现在可以做什么",
          content: "",
          items: [
            "今天：把问题收窄成一句可验证的话",
            "本周：找一个局外人复述你的判断，听一个盲点",
            "本月：按真实反馈复盘一次，再决定是否调整",
          ],
        },
      ],
      actions: [
        "先把问题收窄成一件本周可验证的小事",
        "把现实条件和盘面分开记录",
        "重要决定留一晚，并找局外人复述判断",
      ],
    }, entries);
    return { reading, entries };
  }
}

const VISUAL_TYPES = new Set(["cycle", "flow", "timeline", "compare", "radial", "diagram"]);
const VISUAL_TONES = ["indigo", "amber", "emerald", "rose", "stone"];

function shortLabel(value, max = 14) {
  const text = cleanText(value, max + 8);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 把模型返回的图解结构收成前端能稳定播放的图形/动画数据；缺失时用检索条目生成关联图。 */
export function sanitizeDestinyVisual(raw, entries = [], query = "") {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const nodes = [];
  const seenNodeIds = new Set();
  for (const [index, node] of (Array.isArray(data.nodes) ? data.nodes : []).slice(0, 8).entries()) {
    if (!node || typeof node !== "object") continue;
    const label = cleanText(node.label, 18);
    if (!label) continue;
    let id = cleanText(node.id, 24) || `n${index + 1}`;
    if (seenNodeIds.has(id)) id = `${id}_${index + 1}`;
    seenNodeIds.add(id);
    nodes.push({
      id,
      label,
      detail: cleanText(node.detail, 110),
      tone: VISUAL_TONES.includes(node.tone) ? node.tone : VISUAL_TONES[index % VISUAL_TONES.length],
    });
  }
  const links = (Array.isArray(data.links) ? data.links : [])
    .slice(0, 12)
    .map((link) => ({
      from: cleanText(link?.from, 24),
      to: cleanText(link?.to, 24),
      label: cleanText(link?.label, 16),
    }))
    .filter((link) => seenNodeIds.has(link.from) && seenNodeIds.has(link.to) && link.from !== link.to);
  const steps = (Array.isArray(data.steps) ? data.steps : [])
    .slice(0, 8)
    .map((step) => (typeof step === "string"
      ? { label: cleanText(step, 18), detail: "" }
      : { label: cleanText(step?.label, 18), detail: cleanText(step?.detail, 110) }))
    .filter((step) => step.label);
  const sides = (Array.isArray(data.sides) ? data.sides : [])
    .slice(0, 2)
    .map((side) => ({
      title: cleanText(side?.title, 16),
      items: cleanList(side?.items, 5, 64),
    }))
    .filter((side) => side.title || side.items.length > 0);
  const title = cleanText(data.title, 36);
  const caption = cleanText(data.caption, 120);
  let type = VISUAL_TYPES.has(data.type) ? data.type : "";
  if (!type) {
    type = sides.length === 2 ? "compare" : steps.length > 0 ? "flow" : nodes.length >= 2 ? "cycle" : nodes.length === 1 ? "radial" : "";
  }
  if (type && (nodes.length > 0 || steps.length > 0 || sides.length > 0)) {
    return { type, title: title || "问题图解", caption, nodes, links, steps, sides };
  }
  const list = (Array.isArray(entries) ? entries : []).filter(Boolean).slice(0, 6);
  if (list.length === 0) return null;
  const topic = shortLabel(query || list[0].title, 16);
  if (list.length === 1) {
    const pieces = String(list[0].meaning || "").split(/[。；;]/).map((item) => item.trim()).filter(Boolean).slice(0, 3);
    return {
      type: "flow",
      title: `${shortLabel(list[0].title, 18)} · 理解路径`,
      caption: "把核心概念拆成几步来理解",
      nodes: [],
      links: [],
      steps: [
        { label: "核心概念", detail: cleanText(list[0].title, 90) },
        ...pieces.map((piece, index) => ({
          label: ["怎么理解", "关键提醒", "使用边界"][index] || `要点 ${index + 1}`,
          detail: cleanText(piece, 90),
        })),
      ],
      sides: [],
    };
  }
  if (list.length === 2) {
    return {
      type: "compare",
      title: `${topic} · 对照理解`,
      caption: "把两个相关概念放在一起比较",
      nodes: [],
      links: [],
      steps: [],
      sides: list.map((entry) => ({
        title: shortLabel(entry.title, 15),
        items: [
          `分类：${entry.category}`,
          cleanText(entry.meaning, 64),
        ],
      })),
    };
  }
  const fallbackNodes = list.slice(0, 5).map((entry, index) => ({
    id: `n${index + 1}`,
    label: shortLabel(String(entry.title || "").split(/[：:]/)[0], 12) || `概念${index + 1}`,
    detail: cleanText(entry.meaning, 100),
    tone: VISUAL_TONES[index % VISUAL_TONES.length],
  }));
  return {
    type: "cycle",
    title: `${topic} · 关联图解`,
    caption: "把检索到的核心概念连成关系图；点击节点可看具体解释",
    nodes: fallbackNodes,
    links: fallbackNodes.map((node, index) => ({
      from: node.id,
      to: fallbackNodes[(index + 1) % fallbackNodes.length].id,
      label: "",
    })),
    steps: [],
    sides: [],
  };
}

export function sanitizeDestinyKnowledgeAnswer(raw, entries = [], query = "") {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const list = (Array.isArray(entries) ? entries : []).filter(Boolean);
  const allowedSources = new Map(list.map((entry) => [`${entry.source}::${entry.chapter}`, entry]));
  const sources = [];
  for (const source of Array.isArray(data.sources) ? data.sources : []) {
    const key = `${cleanText(source?.source, 40)}::${cleanText(source?.chapter, 40)}`;
    const entry = allowedSources.get(key);
    if (entry && !sources.some((item) => `${item.source}::${item.chapter}` === key)) {
      sources.push(sourceFromEntry(entry));
    }
  }
  if (sources.length === 0) sources.push(...list.slice(0, 6).map(sourceFromEntry));
  const fallbackAnswer = list.length > 0
    ? list.map((entry) => `${entry.title}：${entry.meaning}`).join("\n").slice(0, 1600)
    : "暂时没有检索到对应的知识条目，可以换一个更具体的术语或问法。";
  const answer = cleanMultiline(data.answer, 2200) || fallbackAnswer;
  const keyPoints = cleanList(data.key_points, 6, 180);
  const fallbackQuestions = [
    ...list.slice(0, 3).map((entry) => `${shortLabel(entry.title, 18)}怎么理解？`),
  ].filter(Boolean);
  const relatedQuestions = cleanList(data.related_questions, 5, 64);
  const relatedEntries = [...list, ...relatedDestinyEntries(list, { limit: 4 })].slice(0, 6).map((entry) => ({
    id: entry.id,
    title: entry.title,
    category: entry.category,
    source: entry.source,
    chapter: entry.chapter,
    keywords: (Array.isArray(entry.keywords) ? entry.keywords : []).slice(0, 6),
    meaning: cleanText(entry.meaning, 120),
  }));
  const plainSummary = cleanMultiline(data.plain_summary ?? data.easy_read ?? data.plain, 400) || cleanText(answer, 180);
  return {
    answer,
    plain_summary: plainSummary,
    key_points: keyPoints,
    visual: sanitizeDestinyVisual(data.visual, list, query),
    related_questions: relatedQuestions.length > 0 ? relatedQuestions : fallbackQuestions,
    sources,
    related_entries: relatedEntries,
    disclaimer: DISCLAIMER,
  };
}

/** 问答中心 Agent：回答任意命理相关问题，给出专业解释、动态图解、关联追问与可追溯出处。 */
export async function runDestinyKnowledge({ query } = {}) {
  const question = String(query || "").trim().slice(0, 800);
  const entries = searchDestinyKnowledge(question, { limit: 6 });
  if (entries.length === 0) {
    return sanitizeDestinyKnowledgeAnswer({}, [], question);
  }
  const extra = relatedDestinyEntries(entries, { limit: 3 });
  const prompt = `用户的问题：${question}

检索到的知识库条目（已按关联度排序，包含来源与篇目）：
${destinyKnowledgePrompt(entries)}
${extra.length > 0 ? `\n可关联的其他条目：\n${destinyKnowledgePrompt(extra)}` : ""}

请以命理搭子「问答中心」的身份，给出专业、准确、通俗且有出处的回答。只输出 JSON：
{"plain_summary":"说人话：用 2-3 句完全不带命理术语的日常语言，先讲清这个问题的答案（60-150字）","answer":"350-650 字专业解答：先用一句话直接回答，再结合检索条目做专业分析（讲清概念、体系关系、出处依据），最后说明怎么在盘面或学习中使用、常见误解与边界；专业术语第一次出现时用括号或白话解释。问题涉及京房、管辂、八宫、纳甲、世应飞伏、六爻、卦气、风角占候、射覆等时，要讲清各自体系与关系，不要把不同体系混为一谈。","key_points":["3-6 个关键要点，每条 40 字内，具体不要空话"],"visual":{"type":"cycle|flow|timeline|compare|radial|diagram","title":"图解标题（20字内）","caption":"一句话说明这张图怎么看（40字内）","nodes":[{"id":"n1","label":"节点名（4-10字）","detail":"这个节点的具体解释（40字内）","tone":"indigo|amber|emerald|rose|stone"}],"links":[{"from":"n1","to":"n2","label":"关系（可选，6字内）"}],"steps":[{"label":"阶段名（6字内）","detail":"一句解释"}],"sides":[{"title":"左栏标题","items":["要点"]},{"title":"右栏标题","items":["要点"]}]},"related_questions":["3-4 个与当前问题高度相关的追问，能继续深入同一主题"],"sources":[{"source":"书名","chapter":"篇目"}]}

要求：
0. 专业分析 + 易懂表达：专业分析要落到检索条目的具体概念、体系结构、关系与出处，不能泛泛而谈；同时用日常语言把专业内容讲清楚，术语第一次出现时顺手解释，plain_summary 必须完全不带术语。
1. 优先依据给定条目，引用时使用条目里的真实书名与篇目；若问题超出条目，可用公开传统文化通识补充，但写明「通识补充」，绝不编造书名、篇目或经典原文。
2. 关联度要高：围绕用户问题本身作答，先用检索条目里最相关的 2-4 条组织答案；不要堆砌无关术语。
3. 图解必须根据本次问题选择最合适的类型：体系/五行循环用 cycle，步骤/推演流程用 flow 或 timeline，两套体系比较用 compare，核心概念向四周展开用 radial，其他用 diagram；节点 3-6 个，图要有信息量，不要只放装饰性占位词。优先填 nodes+links，步骤型填 steps，对比型填 sides 两项。
4. 对命理术语做通俗解释；区分「传统体系说法」与「现实建议」，不做确定性预言，不替代医疗、法律、投资或安全决策。
5. 全中文输出，answer 不要用 markdown 代码块；只输出 JSON。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的问答中心 Agent，熟悉紫微斗数、八字、奇门遁甲、梅花易数、大六壬、六爻，以及西汉京房八宫纳甲、世应飞伏、卦气与三国管辂风角占候、射覆、外应等象数传统。你负责对任意命理相关问题做专业分析，并用通俗易懂的日常语言讲清楚，给出可追溯出处；同时擅长用结构清晰的图形/动画式图解帮助理解。你只做传统文化知识解释与学习指导，不替用户做确定性预言或现实决策，不编造书目、篇目与原文。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 3200,
      fetchTimeout: 35000,
      preferDeepSeek: true,
    });
    return sanitizeDestinyKnowledgeAnswer(result.data, entries, question);
  } catch (error) {
    console.warn("[destiny/knowledge] 知识回答降级:", error?.message || error);
    const fallback = sanitizeDestinyKnowledgeAnswer({
      answer: entries.slice(0, 4).map((entry) => `${entry.title}：${entry.meaning}`).join("\n").slice(0, 1800),
      key_points: entries.slice(0, 5).map((entry) => `${entry.source} · ${entry.chapter}：${shortLabel(entry.title, 18)}`),
    }, entries, question);
    return { ...fallback, failed: true };
  }
}

export { DIMENSION_OPTIONS, DISCLAIMER };
