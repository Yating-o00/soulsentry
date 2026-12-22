// 梅花易数 / 大六壬的解读 Agent：确定性的卦盘或课盘 + 通俗解读。
// 盘面由服务端排定，AI 只负责组织语言，不编造卦辞、课体或原文。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { MEIHUA_DISCLAIMER, summarizeMeihuaForPrompt } from "./destinyMeihua.js";
import { DALIUREN_DISCLAIMER, summarizeDaliurenForPrompt } from "./destinyDaliuren.js";
import { destinyKnowledgePrompt, searchDestinyKnowledge } from "./destinyKnowledge.js";

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1800) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function sanitizeReading(raw, allowedSources, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const allowed = new Map((Array.isArray(allowedSources) ? allowedSources : []).map((item) => [`${item.source}::${item.chapter}`, item]));
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 9)
    .map((section) => ({
      title: cleanText(section?.title, 40),
      content: cleanMultiline(section?.content, 1800),
      items: cleanList(section?.items, 6, 180),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  const sources = [];
  for (const item of Array.isArray(data.sources) ? data.sources : []) {
    const key = `${cleanText(item?.source, 40)}::${cleanText(item?.chapter, 40)}`;
    const matched = allowed.get(key);
    if (matched && !sources.some((source) => `${source.source}::${source.chapter}` === key)) {
      sources.push({ ...matched });
    }
  }
  if (sources.length === 0) sources.push(...(Array.isArray(allowedSources) ? allowedSources : []).slice(0, 4));
  return {
    title: cleanText(data.title, 60) || fallback.title,
    plain_summary: cleanMultiline(data.plain_summary ?? data.easy_read ?? data.plain, 360) || fallback.plain_summary || "",
    summary: cleanMultiline(data.summary, 1000) || fallback.summary,
    confidence: ["low", "medium", "high"].includes(data.confidence) ? data.confidence : "medium",
    sections: sections.length > 0 ? sections : fallback.sections,
    actions: cleanList(data.actions, 8, 220).length > 0 ? cleanList(data.actions, 8, 220) : fallback.actions,
    sources,
    disclaimer: fallback.disclaimer,
  };
}

function meihuaFallback(question, cast) {
  const focus = cleanText(question, 120) || "你这次问的事";
  return {
    title: `关于「${focus.slice(0, 18)}」的卦象线索`,
    plain_summary: `你问的是「${focus}」。这次卦象更像在提醒你先看清自己能控制的部分和需要观察的部分，再决定下一步；先做一件本周能验证的小事。`,
    summary: `你问的是「${focus}」。本次${cast.original.name}卦，${cast.moving_line.name}动，变${cast.changed.name}卦；体卦${cast.body_use.body.trigram}${cast.body_use.body.element}，用卦${cast.body_use.use.trigram}${cast.body_use.use.element}，${cast.body_use.relation}。${cast.body_use.summary}`,
    sections: [
      { title: "先回答你这件事", content: `先不急着问“成不成”，这张卦更像在提醒你：${cast.body_use.summary} 结合本卦「${cast.original.name}」的卦意，你可以先把问题拆成自己能控制的部分和需要观察的部分，再做下一步。`, items: [] },
      { title: "卦象依据", content: `本卦${cast.original.name}（${cast.original.text}）；互卦${cast.mutual.name}，提示事情内部的互动结构；变卦${cast.changed.name}，提示变化后的落点。动爻${cast.moving_line.name}：${cast.moving_line.text}`, items: [] },
      { title: "关键变量", content: "先看三件事：你真正想要的结果、对方或环境的实际反馈、你愿意承担的代价。卦象只能提示节奏和关系，不能替你确认事实。", items: ["把事实与猜测分开写", "找出一个本周能验证的小结果", "给重要决定留出一晚"] },
      { title: "可以怎么做", content: "先用一个低成本动作试探现实反馈；如果反馈支持，再逐步加码；如果反馈相反，及时收缩，不要因为一张卦象就跳过尽调。", items: ["今天：把问题收窄成一句可验证的话", "本周：找一个局外人复述你的判断", "本月：根据真实反馈复盘一次"] },
    ],
    actions: ["把问题收窄成今天能验证的一步", "把现实条件和卦象分开记录", "重要决定至少留一晚"],
    disclaimer: MEIHUA_DISCLAIMER,
  };
}

export async function runMeihuaInterpret({ question = "", cast } = {}) {
  if (!cast) throw new Error("先起一卦");
  const knowledgeEntries = searchDestinyKnowledge(`${question || ""} 梅花易数 体用 卦象`, { limit: 4 });
  const knowledgeSources = knowledgeEntries.map((entry) => ({
    source: entry.source,
    chapter: entry.chapter,
    quote: entry.quote || "",
    meaning: entry.meaning,
  }));
  const allowedSources = [...(cast.sources || []), ...knowledgeSources];
  const fallback = meihuaFallback(question, cast);
  const prompt = `用户的问题：${String(question || "").slice(0, 800)}

梅花易数盘面：
${summarizeMeihuaForPrompt(cast)}

知识库参考（只用于解释体用、卦象与京房/管辂象数传统关联，不改变盘面数据，不编造卦辞或书目）：
${destinyKnowledgePrompt(knowledgeEntries)}

请只输出 JSON：
{"title":"解读标题（40字内）","plain_summary":"说人话：用 2-3 句完全不带梅花术语的日常语言，说清这次卦象对用户问题的核心提醒（80-160字）","summary":"先给 200-350 字的总体回答：直接回应用户的问题，并说明本卦/动爻/变卦/体用给出的主要倾向；用倾向性表述，不做绝对断言","confidence":"low|medium|high","sections":[
{"title":"先回答你这件事","content":"直接回应用户的具体问题，先说人话，再点出卦象依据（250-450字）","items":[]},
{"title":"卦象依据：本卦、互卦、变卦","content":"解释本卦、互卦、变卦与动爻在这个问题里的含义（250-450字）","items":[]},
{"title":"体用关系与关键变量","content":"说明体卦、用卦、五行生克，以及用户能控制/只能观察的变量（200-350字）","items":["变量"]},
{"title":"如果现在推进","content":"推进的具体表现、风险与注意点（180-300字）","items":[]},
{"title":"如果先等一等","content":"等待或换一种做法的价值与观察窗口（180-300字）","items":[]},
{"title":"今天、本周可以做什么","content":"把建议落到具体动作（180-300字）","items":["具体行动"]},
{"title":"需要现实核实的信息","content":"哪些事实不能从卦象得出，必须去问、去查、去验证（120-220字）","items":[]}
],"actions":["3-8 条现实可执行动作"],"sources":[{"source":"《周易》","chapter":"卦名·卦辞/爻辞","quote":"只能引用盘面里已有的原文"}]}

要求：
0. 专业分析 + 易懂表达：专业分析要落到本卦/互卦/变卦/动爻/体用五行生克等具体盘面结构，结合用户处境说明依据；同时把术语翻成日常语言，plain_summary 完全不带术语。
1. 必须围绕用户问的具体事情展开，不要泛泛讲梅花易数理论；术语第一次出现时用括号解释。
2. 卦辞、爻辞只能引用盘面提供的原文，绝不能编造；互卦、变卦、体用关系都要以盘面为准。
3. 区分“卦象结构”“传统解释”“现实建议”三层；不预测生死、疾病、投资结果、法律结果或婚姻成败。
4. 详细但不重复；优先写这件事的变量、时机、风险和可验证动作。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的梅花易数解读 Agent。你熟悉本卦、互卦、变卦、动爻与体用关系，也了解京房八宫纳甲与管辂象数占验的关联，但清楚它只是传统文化与自我反思工具。你同时做到专业分析与通俗易懂：分析要落到具体卦象结构，表达要用日常语言把术语和结论讲清楚。你擅长针对用户问的具体事情做详细、通俗、有依据的推演，不编造卦辞，不做确定性预言，不替代医疗、法律、投资或安全决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 6000,
      fetchTimeout: 45000,
      preferDeepSeek: true,
    });
    return sanitizeReading(result.data, allowedSources, fallback);
  } catch (error) {
    console.warn("[destiny/meihua] 解读降级:", error?.message || error);
    return sanitizeReading(null, allowedSources, fallback);
  }
}

function daliurenFallback(question, chart) {
  const focus = cleanText(question, 120) || "你这次问的事";
  const transmissionText = (chart.transmissions || []).map((item) => `${item.label}${item.branch}（${item.element}，${item.general}）`).join(" → ");
  return {
    title: `关于「${focus.slice(0, 18)}」的六壬课象`,
    plain_summary: `你问的是「${focus}」。这张课盘主要在提醒你：先找到事情的触发点，再看过程里的阻力和助力，别急着一次押上所有资源；用一到两周的真实反馈来校准。`,
    summary: `你问的是「${focus}」。本课${chart.pattern.name}，三传为${transmissionText}；初传取${chart.initial.method}。${chart.pattern.note}`,
    sections: [
      { title: "先回答你这件事", content: `这张课盘更适合帮你看清事情的发力点与阻力，而不是给一个“行/不行”的答案。${chart.pattern.note} 先看初传提供的触发点，再看末传的落点，结合现实条件决定推进速度。`, items: [] },
      { title: "课盘依据", content: `月将${chart.month_general.branch}将${chart.month_general.name}加${chart.hour_branch}时；日干支${chart.day_gan_zhi}，${chart.day_night}；贵人${chart.noble.label}。四课：${(chart.four_lessons || []).map((item) => `${item.name}${item.lower}→${item.upper}`).join("；")}。三传：${transmissionText}。`, items: [] },
      { title: "关键变量", content: "六壬课盘提示关系中的拉扯、资源流向和节奏；现实里的合同、承诺、数字和对方明确表态仍然必须核实。", items: ["把已确认的事实列出来", "找出初传对应的现实触发点", "给末传对应的结果留出验证时间"] },
      { title: "可以怎么做", content: "先处理初传提示的触发点，再观察中传与末传的变化；不要在课体不明朗时一次性押上全部资源。", items: ["今天：写下你能控制的一步", "本周：核实一个关键事实", "本月：根据反馈调整方向"] },
    ],
    actions: ["先核实一个关键事实", "把推进拆成可回退的小步", "重要决定至少留一晚"],
    disclaimer: DALIUREN_DISCLAIMER,
  };
}

export async function runDaliurenInterpret({ question = "", chart } = {}) {
  if (!chart) throw new Error("先起一课");
  const knowledgeEntries = searchDestinyKnowledge(`${question || ""} 大六壬 三传 课体`, { limit: 4 });
  const knowledgeSources = knowledgeEntries.map((entry) => ({
    source: entry.source,
    chapter: entry.chapter,
    quote: entry.quote || "",
    meaning: entry.meaning,
  }));
  const allowedSources = [...(chart.sources || []), ...knowledgeSources];
  const fallback = daliurenFallback(question, chart);
  const prompt = `用户的问题：${String(question || "").slice(0, 800)}

大六壬课盘（简化专业盘）：
${summarizeDaliurenForPrompt(chart)}

知识库参考（只用于解释三传、课体与象数传统关联，不改变课盘数据，不编造原文或书目）：
${destinyKnowledgePrompt(knowledgeEntries)}

请只输出 JSON：
{"title":"解读标题（40字内）","plain_summary":"说人话：用 2-3 句完全不带六壬术语的日常语言，说清这次课盘对用户问题的核心提醒（80-160字）","summary":"先给 250-400 字的总体回答：直接回应用户问题，并说明课体、四课、三传给出的主要倾向；用倾向性表述，不做绝对断言","confidence":"low|medium|high","sections":[
{"title":"先回答你这件事","content":"直接回应用户的具体问题，先说人话，再点出课盘依据（300-500字）","items":[]},
{"title":"课盘依据：月将、四课与三传","content":"解释月将加时、四课、三传、贵人天将在这个问题里的含义（300-500字）","items":[]},
{"title":"这件事的关键变量","content":"把影响事情的因素拆成 3-5 个，区分可控与只能观察的部分（250-400字）","items":["变量"]},
{"title":"如果现在推进","content":"推进时的具体表现、风险与注意点（250-400字）","items":[]},
{"title":"如果先等一等","content":"等待、换做法或补条件的价值（250-400字）","items":[]},
{"title":"未来 1-3 个月可观察的信号","content":"哪些现实信号出现说明可以加速，哪些说明要收手（200-350字）","items":["信号"]},
{"title":"今天、本周可以做什么","content":"把建议落到具体动作（250-400字）","items":["具体行动"]},
{"title":"需要现实核实的信息","content":"哪些事实不能从课盘得出，必须去问、去查、去验证（150-250字）","items":[]}
],"actions":["3-8 条现实可执行动作"],"sources":[{"source":"课盘提供的书名","chapter":"篇目","quote":"仅在有可靠原文时填写"}]}

要求：
0. 专业分析 + 易懂表达：专业分析要落到月将、四课、三传、贵人天将与课体等具体结构，结合实际处境说明依据；同时把术语翻成日常语言，plain_summary 完全不带术语。
1. 这是简化专业盘，不要声称覆盖九宗门全部细节；如果课体有简化标记，要在回答里如实说明“这是简化取法”。
2. 必须围绕用户问的具体事情展开；术语第一次出现时用括号解释。
3. 三传、四课、月将、贵人、天将只能引用盘面数据，不能编造；不预测生死、疾病、投资结果、法律结果或婚姻成败。
4. 区分“课盘结构”“传统解释”“现实建议”三层；详细但不重复，优先写变量、时机、风险与可验证动作。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的大六壬解读 Agent。你熟悉月将加时、天地盘、四课、三传、贵人天将与课体，也了解京房纳甲世应与管辂占候传统，但清楚这只是传统文化与自我反思工具。你同时做到专业分析与通俗易懂：推演要落到具体课盘结构，表达要像向朋友解释一样清楚。你擅长针对复杂问题做结构化推演，会明确说明简化盘的限制，不编造原文，不做确定性预言，不替代医疗、法律、投资或安全决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 7000,
      fetchTimeout: 55000,
      preferDeepSeek: true,
    });
    return sanitizeReading(result.data, allowedSources, fallback);
  } catch (error) {
    console.warn("[destiny/daliuren] 解读降级:", error?.message || error);
    return sanitizeReading(null, allowedSources, fallback);
  }
}
