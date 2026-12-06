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
    .slice(0, 10)
    .map((section) => ({
      title: cleanText(section?.title, 40),
      content: cleanMultiline(section?.content, 2200),
      items: cleanList(section?.items, 8, 220),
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
    title: cleanText(data.title, 60) || "命盘解读",
    summary: cleanMultiline(data.summary, 900),
    confidence,
    sections,
    actions: cleanList(data.actions, 10, 240),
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

请用通俗中文输出只含 JSON 的详细解读。用户特别需要“针对他问的这件事”的详细分析，不要只讲泛泛的命理性格：
{"title":"解读标题（40字内）","summary":"先给一段 250-400 字的总体回答：你怎么理解他的问题、盘面给出的主要倾向、最重要的提醒；用倾向性表述，不做绝对断言","confidence":"low|medium|high","sections":[
{"title":"先回答你这件事","content":"直接回应用户的具体问题，先说人话，再点出盘面依据（300-600字）","items":[]},
{"title":"盘面依据：为什么这样看","content":"引用具体宫位、星曜、四化、干支、十神、奇门结构；每个术语第一次出现时用括号解释（300-600字）","items":[]},
{"title":"这件事的关键变量","content":"把影响这件事的因素拆成 3-5 个，说明哪个是你能控制的、哪个只能观察（300-500字）","items":["变量一","变量二"]},
{"title":"如果现在推进","content":"针对用户问的事，给出推进时的具体表现、风险和注意点（250-450字）","items":[]},
{"title":"如果先等一等 / 换一种做法","content":"给出另一种节奏或替代方案，并说明盘面依据（250-450字）","items":[]},
{"title":"未来 1-3 个月可观察的信号","content":"哪些现实信号出现，说明可以加速；哪些信号出现，说明要收手（250-400字）","items":["可观察信号"]},
{"title":"今天、本周、本月可以做什么","content":"把建议落到具体动作，区分今天/本周/本月（250-500字）","items":["具体行动"]},
{"title":"需要现实核实的信息","content":"哪些事实不能从盘面得出，必须去问、去查、去验证（150-300字）","items":[]}
],"actions":["3-8 条现实可执行动作"],"sources":[{"source":"知识库里的书名","chapter":"篇目","quote":"仅在有可靠原文时填写"}],"disclaimer":"不构成确定性判断"}
写作要求：
1. 这是一次“针对具体问题的详细问事解读”，至少 6 个 section，其中至少 2 个必须直接围绕用户问的这件事；如果问题涉及选择、时机、关系或事业，按上面的推进/等待/互动结构展开；如果问题不适合 A/B，就换成“有利条件/风险点/观察窗口”等同样具体的结构。
2. 先讲人话，再讲术语；术语第一次出现时用括号翻译成日常语言，例如“化忌（可以理解为注意力和压力的落点）”。不要连续堆术语。
3. 每个判断尽量对应知识库出处；找不到出处就降低 confidence，不要编造经典原文。
4. 区分“盘面结构”“传统解释”“现实建议”三层，不要把象征系统说成事实；不预测生死、疾病诊断、投资收益、法律结果或婚姻成败。
5. 详细不等于重复：每一段都要有新的信息，优先写“这件事”的具体场景、风险、时间窗口和可验证动作。
6. 如果盘中信息不足，明确说“这张盘只能看到……，不能据此判断……”，并告诉用户还需要补充什么。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是命理搭子的解读 Agent。你熟悉紫微斗数、八字、奇门遁甲与六爻的传统术语，也清楚它们的适用边界。你的任务是把结构化盘面翻译成普通人能理解、能验证、能行动的语言；尤其擅长针对用户问的具体事情做详细推演：先说人话，再给盘面依据，再拆变量、时机、风险和行动。必须区分盘面事实、传统解释和现实建议，不能编造经典原文，不能做确定性预言，不能替代医疗、法律、投资或安全决策。回答用简体中文，语气温和、克制、有出处，详细但不重复。`,
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 7000,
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
      title: `关于「${focus.slice(0, 20)}」的盘面线索`,
      summary: `你问的是「${focus}」。这次解读模型没有返回完整结果，我先按盘面结构把能确认的部分接住：${context?.main_concern ? `核心关切是「${context.main_concern}」。` : ""}${chartSummary.slice(0, 260)}。这些是传统结构提供的观察角度，不是对结果的承诺；你可以先按下面的变量和行动做一次现实验证，再回来重试完整解读。`,
      confidence: "low",
      sections: [
        {
          title: "先回答你这件事",
          content: `你问的是「${focus}」。从这张盘里能确认的是结构倾向和需要留意的变量，不能确认的是具体结果、对方真实想法或某一天一定会发生什么。${dimensions.length ? `这次重点看的是${dimensions.join("、")}；` : ""}${focusPalaces.length ? `对应到宫位，先看${focusPalaces.join("、")}。` : ""}建议把问题拆成“我现在能控制什么 / 我需要等什么信号 / 我需要向谁核实什么”三栏，再决定下一步。`,
          items: [],
        },
        {
          title: "盘面依据：为什么这样看",
          content: chartSummary,
          items: [],
        },
        {
          title: "这件事的关键变量",
          content: "传统盘面适合用来整理变量，不适合替代事实调查。下面三类信息值得分开记录：一是你自己的真实诉求和底线；二是对方或环境的实际反馈；三是时间窗口内可验证的小结果。盘面只提示哪一类变量更值得注意，不替你下结论。",
          items: [
            focusPalaces[0] ? `重点宫位「${focusPalaces[0]}」对应的现实领域，先写下 3 条已知事实` : "把已知事实与猜测分开写，各列 3 条",
            "找出一个本周就能验证的小结果，而不是等一个宏大答案",
            "把最坏情况写出来，确认自己能否承受，再决定推进速度",
          ],
        },
        {
          title: "可以怎么做",
          content: "先做一个低成本、可回退的动作；如果现实反馈支持，再逐步加码。不要因为盘面出现某个吉象就跳过尽调，也不要因为某个凶象就放弃本来该做的事。",
          items: [
            "今天：把问题收窄成一句可验证的话",
            "本周：找一个局外人复述你的判断，听他指出一个盲点",
            "本月：根据真实反馈复盘一次，再决定是否调整方向",
          ],
        },
        {
          title: "需要现实核实的信息",
          content: "盘面无法替代合同、财务数据、对方明确表态、医生或律师意见。以下信息必须回到现实核实，再谈命理层面的参考。",
          items: [
            "与这件事直接相关的数字、条款或时间节点",
            "对方或合作方的真实意愿与可执行承诺",
            "如果涉及健康、法律、投资或人身安全，先咨询对应专业人士",
          ],
        },
        ...(entries.length > 0 ? [{
          title: "知识库参考",
          content: entries.map((entry) => `${entry.title}（${entry.source}·${entry.chapter}）：${entry.meaning}`).join("\n").slice(0, 1800),
          items: [],
        }] : []),
      ],
      actions: [
        "先把问题收窄成一件本周可以验证的小事",
        "把现实条件和盘面分开记录，避免用标签替代判断",
        "重要决定至少留一晚，并找一个局外人复述你的判断",
      ],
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
      withUsage: true,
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
