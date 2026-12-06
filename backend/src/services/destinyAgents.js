// 命理搭子的三个 Agent 层：
// 情境 Agent 决定这次该看哪些维度；解读 Agent 基于结构化盘面 + RAG 生成有出处的通俗解读；
// 知识库 Agent 只回答命理概念与学习方法，不替用户做现实决策。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { summarizeChartForPrompt } from "./destinyChart.js";
import { destinyKnowledgePrompt, searchDestinyKnowledge } from "./destinyKnowledge.js";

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
    .slice(0, 7)
    .map((section) => ({
      title: cleanText(section?.title, 30),
      content: cleanMultiline(section?.content, 1400),
      items: cleanList(section?.items, 6, 180),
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
    summary: cleanText(data.summary, 500),
    confidence,
    sections,
    actions: cleanList(data.actions, 6, 180),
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

知识库（只能引用这里的内容，引用时写出来源与篇目；不要编造原文）：
${destinyKnowledgePrompt(entries)}

请用通俗中文输出只含 JSON 的解读：
{"title":"解读标题（30字内）","summary":"一句话结论（160字内，使用倾向性表述，不做绝对断言）","confidence":"low|medium|high","sections":[{"title":"盘面依据","content":"引用具体宫位/星曜/干支/奇门结构（300字内）","items":[]},{"title":"通俗解释","content":"把术语翻译成日常语言（300字内）","items":[]},{"title":"可以怎么做","content":"可选说明","items":["可验证的小行动"]}],"actions":["接下来可以尝试的一步"],"sources":[{"source":"知识库里的书名","chapter":"篇目","quote":"仅在有可靠原文时填写"}],"disclaimer":"不构成确定性判断"}
要求：
1. 先区分“盘面结构”“传统解释”“现实建议”三层，不要把象征系统说成事实；
2. 每个重要判断尽量对应一条知识库出处；找不到出处就降低 confidence；
3. 不用恐吓式语言，不预测生死、疾病诊断、投资收益或法律结果；
4. 如果盘中信息不足，明确说“这张盘只能看到……，不能据此判断……”。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是命理搭子的解读 Agent。你熟悉紫微斗数、八字与奇门遁甲的传统术语，也清楚它们的适用边界。你的任务是把结构化盘面翻译成普通人能理解、能验证、能行动的语言；必须区分盘面事实、传统解释和现实建议，不能编造经典原文，不能做确定性预言，不能替代医疗、法律、投资或安全决策。回答用简体中文，语气温和、克制、有出处。`,
      prompt,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 5000,
      fetchTimeout: 40000,
    });
    return { reading: sanitizeDestinyReading(result.data, entries), entries };
  } catch (error) {
    console.warn("[destiny/interpret] 解读降级:", error?.message || error);
    const reading = sanitizeDestinyReading({
      title: "这次先给你盘面与知识库线索",
      summary: "解读模型暂时没有返回完整结果，我先把这次命盘的关键结构和对应的知识库条目接住；可以稍后重试生成完整解读。",
      confidence: "low",
      sections: [
        { title: "盘面摘要", content: summarizeChartForPrompt(chart).slice(0, 900) },
        { title: "知识库参考", content: entries.map((entry) => `${entry.title}（${entry.source}·${entry.chapter}）：${entry.meaning}`).join("\n").slice(0, 1600) },
      ],
      actions: ["先把问题收窄成一件可验证的小事，再重试解读", "把现实条件和盘面分开记录，避免用标签替代判断"],
    }, entries);
    return { reading, entries };
  }
}

export function sanitizeDestinyKnowledgeAnswer(raw, entries) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    answer: cleanMultiline(data.answer, 1400) || (entries[0]?.meaning || "暂时没有检索到对应的知识条目，可以换一个更具体的术语。"),
    key_points: cleanList(data.key_points, 6, 160),
    sources: (Array.isArray(entries) ? entries : []).slice(0, 5).map(sourceFromEntry),
    disclaimer: DISCLAIMER,
  };
}

/** 知识库 Agent：只做概念解释与学习路径，不替用户做现实决策。 */
export async function runDestinyKnowledge({ query } = {}) {
  const entries = searchDestinyKnowledge(query, { limit: 5 });
  if (entries.length === 0) {
    return { answer: "知识库里暂时没有匹配条目，可以换一个更具体的术语。", key_points: [], sources: [], disclaimer: DISCLAIMER };
  }
  const prompt = `用户想了解：${String(query || "").slice(0, 400)}

知识库条目：
${destinyKnowledgePrompt(entries)}

请只输出 JSON：
{"answer":"用 250-500 字解释这个概念，先给一句话定义，再说明它在盘面里怎么看，最后提醒常见误解","key_points":["3-5 个要点"]}
要求：只基于给定条目；引用来源时写出书名与篇目；不编造原文；不做吉凶断言；语言通俗。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的知识库 Agent，负责解释紫微斗数、八字、奇门遁甲的概念、术语和学习方法。你只做文化知识说明，不替用户预测或做现实决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2200,
      fetchTimeout: 25000,
      preferDeepSeek: true,
    });
    return sanitizeDestinyKnowledgeAnswer(result.data, entries);
  } catch (error) {
    console.warn("[destiny/knowledge] 知识回答降级:", error?.message || error);
    return sanitizeDestinyKnowledgeAnswer({
      answer: entries.map((entry) => `${entry.title}：${entry.meaning}`).join("\n").slice(0, 1400),
      key_points: entries.map((entry) => `${entry.source} · ${entry.chapter}`).slice(0, 5),
    }, entries);
  }
}

export { DIMENSION_OPTIONS, DISCLAIMER };
