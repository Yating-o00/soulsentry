// 塔罗专业解读：以韦特—史密斯体系与荣格原型为参考，结合用户问题、牌阵位置与正逆位，
// 生成结构化的反思性解读；不做宿命论预测，也不替代医疗、法律或投资判断。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { tarotDeck, TAROT_SUITS, spreadMeta, spreadPositions } from "../../../shared/tarotDeck.js";
import { analyzeTarotQuestion, buildTarotLocalInterpretation } from "../../../shared/tarotGuidance.js";

const TAROT_STRONG_RE = /(塔罗|塔羅|tarot|牌阵|大阿尔克那|大阿卡纳|阿尔克那|阿卡纳|韦特|抽牌|翻牌)/i;
const TAROT_EXCLUDE_RE = /(命理|八字|四柱|紫微|斗数|奇门|六壬|梅花|排盘)/i;

export function looksLikeTarotBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.description,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint, module?.instructions]) : []),
  ].filter(Boolean).join(" ");
  if (!TAROT_STRONG_RE.test(corpus)) return false;
  const name = String(buddy.name || "");
  return /(塔罗|塔羅|tarot)/i.test(name)
    || (TAROT_STRONG_RE.test(corpus) && !TAROT_EXCLUDE_RE.test(name));
}

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cardForId(id) {
  const numeric = Number(id);
  return tarotDeck.find((card) => card.id === numeric) || tarotDeck[0];
}

function suitLabelOf(card) {
  if (card?.id <= 21) return "大阿尔克那";
  return TAROT_SUITS.find((item) => item.id === card?.suit)?.label || "小阿尔克那";
}

function normalizedDraws(spread, cards) {
  const positions = spreadPositions[spread] || spreadPositions.single;
  return (Array.isArray(cards) ? cards : []).map((item, index) => {
    const card = cardForId(item?.cardId ?? item);
    const reversed = Boolean(item?.reversed);
    const position = positions[index] || positions[positions.length - 1] || { name: "当下", description: "这件事此刻的象征" };
    return { index, card, reversed, position };
  });
}

/** 本地牌义综合（模型不可用时的专业兜底，保证与牌阵结构一一对应，并给出结合问题的指导） */
export function buildFallbackTarotInterpretation({ question = "", theme = "", spread = "single", cards = [] } = {}) {
  return buildTarotLocalInterpretation({ question, theme, spread, cards });
}

export function buildTarotPrompt({ question = "", theme = "", spread = "single", cards = [] } = {}) {
  const draws = normalizedDraws(spread, cards);
  const spreadInfo = spreadMeta.find((item) => item.id === spread) || spreadMeta[0];
  const analysis = analyzeTarotQuestion(question, theme, spread);
  const drawLines = draws.map((item) => {
    const keywords = item.reversed ? item.card.reversed : item.card.upright;
    const meaning = item.reversed ? item.card.reversedText : item.card.uprightText;
    return `${item.index + 1}. 位置「${item.position.name}」（${item.position.description}）：${item.card.name} ${item.card.english} · ${suitLabelOf(item.card)} · ${item.reversed ? "逆位" : "正位"} · 原型：${item.card.essence} · 关键词：${keywords.join("、")} · 参考牌义：${meaning}`;
  }).join("\n");
  return `用户的问题：${cleanText(question, 400) || "此刻，我有什么值得看见？"}
问题类型判断：${analysis.domainLabel}（请按这一类型的问题给出有针对性、能落到现实的指导；如果问题本身模糊，先点明你的理解，再给条件化的建议）
探索主题：${cleanText(theme, 30) || "自我成长"}
牌阵：${spreadInfo.name}（${spreadInfo.tagline}；${spreadInfo.bestFor}）
抽出的牌（完整 78 张韦特体系牌组：22 张大阿尔克那 + 56 张小阿尔克那；请按牌阵位置逐一回应）：
${drawLines}

小阿尔克那解读提示：权杖对应火元素（行动、热情、创造），圣杯对应水元素（情感、关系、直觉），宝剑对应风元素（思绪、沟通、冲突与决断），星币对应土元素（现实、工作、金钱、身体与稳定）；数字牌结合数字阶段，侍从/骑士/王后/国王结合宫廷角色与成熟度来读，不要把小牌当作大牌的缩小版。

请用专业塔罗解读师的方法完成这次深度解读，既要专业分析，也要说得通俗易懂：
1. 专业分析：先看整体结构——牌面气质、正逆位比例、大牌原型在这个问题上的分量，以及牌与牌之间的呼应、张力、推进或停滞；每张牌都要落到具体牌面象征、位置、正逆位与用户问题的关联，不能只复述牌义或泛泛而谈。summary 要直接回答用户的问题在问什么。
2. 再逐位置深度解读：每张牌的 reading 必须完成三层——①这张牌在此位置的象征与心理动力；②把它放回用户的具体问题（点出问题中的对象、选择、关系或处境）意味着什么、可能对应哪些真实场景；③它提示的盲点、资源或取舍。禁止只复述牌库参考牌义，禁止用「观察假设」「镜子」等套话代替具体分析。
3. 每张牌还要给 guidance：针对用户问题的具体指导（可判断、可执行，例如该怎么沟通、先比较什么、这周先验证什么），必须结合该牌位置与正逆位，不能与 reading 重复或空泛。
4. 易懂表达：用日常语言解释专业术语，第一次出现牌阵/原型/正逆位等术语时顺手翻译成人话；plain_summary 必须完全不带塔罗术语，用 2-3 句话说清这次解读对用户问题的核心提醒与下一步。
4. 逆位不要简单说成坏结果：说明它在这个问题里是受阻、过度、内化、延迟还是需要换一种表达；正位也要说明可能过度使用的风险。
5. work_life 要贴合用户问题对应的场景（工作、关系、学习、选择、财务等）写出具体表现；reflection 必须直接扣住用户的问题。
6. 提供 3-4 条与问题直接相关、具体可执行的行动建议，并给一个验证解读的现实观察点。
7. 不做宿命论预测，不制造恐惧，不诊断心理或医疗问题，不替用户做法律/投资决定；不编造用户经历；不同牌位不要使用相同句式。
只输出严格 JSON（不要 Markdown 代码块或 JSON 之外的文字）：
{"plain_summary":"说人话：用 2-3 句完全不带塔罗术语的日常语言，说明这次解读和用户问题的关系（80-150字）","summary":"整体核心主题（140-220字，先回答这次牌阵在说什么）","synthesis":"牌阵关系与动态（140-240字，说明牌与牌之间如何呼应/冲突/推进，以及逆位比例的意义）","positions":[{"index":0,"position":"位置名","card":"牌名","reversed":false,"heading":"一句话核心洞察（16字内）","reading":"结合用户问题与位置的深度解读（220-360字，必须包含牌面象征→放回用户问题→盲点/资源三层）","guidance":"针对用户问题的具体指导（80-160字，可判断、可执行，不能空泛套话）","evidence":"牌面象征、正逆位与位置依据（70-120字）","work_life":"贴合用户问题场景的具体表现（80-140字）","reflection":"一个直接扣住用户问题的现实验证反思问题（30-60字）"}],"advice":["针对用户问题的具体可执行建议1","建议2","建议3"],"verification":"如何在接下来一周围绕用户问题用现实证据验证这次解读（60-100字）"}`;
}

/** 清洗模型返回，并把位置/牌名/正逆位强制对齐真实抽牌结果，避免模型错位。 */
export function normalizeTarotInterpretation(raw, { question = "", theme = "", spread = "single", cards = [] } = {}) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const draws = normalizedDraws(spread, cards);
  const fallback = buildFallbackTarotInterpretation({ question, theme, spread, cards });
  const rawPositions = Array.isArray(data.positions) ? data.positions : [];
  const byIndex = new Map();
  rawPositions.forEach((item, arrayIndex) => {
    if (!item || typeof item !== "object") return;
    const idx = Number.isInteger(Number(item.index)) ? Number(item.index) : arrayIndex;
    if (!byIndex.has(idx)) byIndex.set(idx, item);
  });
  const positions = draws.map((draw, index) => {
    const item = byIndex.get(index) || rawPositions[index] || {};
    const base = fallback.positions[index];
    return {
      index,
      position: draw.position.name,
      card: draw.card.name,
      reversed: draw.reversed,
      heading: cleanText(item.heading, 48) || base.heading,
      reading: cleanText(item.reading, 720) || base.reading,
      guidance: cleanText(item.guidance ?? item.action_guide ?? item.advice, 380) || base.guidance,
      evidence: cleanText(item.evidence, 260) || base.evidence,
      work_life: cleanText(item.work_life ?? item.daily_life, 300) || base.work_life,
      reflection: cleanText(item.reflection ?? item.question, 180) || base.reflection,
    };
  });
  const summary = cleanText(data.summary, 420);
  const synthesis = cleanText(data.synthesis, 460);
  if (!summary && !synthesis && positions.every((item, index) => item.reading === fallback.positions[index].reading)) {
    return null;
  }
  const plainSummary = cleanText(data.plain_summary ?? data.easy_read ?? data.plain, 360);
  return {
    plain_summary: plainSummary || fallback.plain_summary,
    summary: summary || fallback.summary,
    synthesis: synthesis || fallback.synthesis,
    positions,
    advice: cleanList(data.advice, 5, 150).length > 0 ? cleanList(data.advice, 5, 150) : fallback.advice,
    verification: cleanText(data.verification, 220) || fallback.verification,
  };
}

export async function runTarotInterpret({ question = "", theme = "", spread = "single", cards = [] } = {}) {
  const safeSpread = spreadPositions[spread] ? spread : "single";
  const context = { question: cleanText(question, 500), theme: cleanText(theme, 30), spread: safeSpread, cards };
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心栈的专业塔罗解读师，熟悉完整 78 张韦特—史密斯体系（大阿尔克那、四花色小阿尔克那与宫廷牌）及荣格原型视角，擅长把象征转译为可理解的心理动力与现实行动。你的解读必须同时做到专业分析与通俗易懂：专业分析要结构清晰、有层次、具体而不武断，先整体后逐位，每张牌先讲清牌面象征，再明确放回用户的具体问题与处境，指出盲点或资源并给出针对这个问题的具体指导；通俗表达要求把专业术语翻成日常语言，plain_summary 用不带术语的 2-3 句话讲明白。不同牌位使用不同分析角度，不重复套话，不只复述牌义。区分牌面象征、传统牌义与个人推论；不做宿命论预言，不制造恐惧，不诊断心理或医疗问题，不替用户做法律或投资决定。语气温和、克制、专业，不写空泛神秘话术。只输出严格 JSON。",
      prompt: buildTarotPrompt(context),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 7600,
      fetchTimeout: 62000,
      preferDeepSeek: true,
    });
    const interpretation = normalizeTarotInterpretation(result, context);
    if (!interpretation) throw new Error("解读格式不完整");
    return { interpretation: { ...interpretation, source: "ai" }, source: "ai", notice: "" };
  } catch (error) {
    console.warn("[tarot/interpret] AI 解读降级:", error?.message || error);
    return {
      interpretation: { ...buildFallbackTarotInterpretation(context), source: "fallback" },
      source: "fallback",
      notice: "联网深度解读暂时不可用，先用本地牌义按牌阵结构为你完成这次解读。",
    };
  }
}

function cardsMentionedInQuestion(question) {
  const text = String(question || "").toLowerCase();
  if (!text) return [];
  return tarotDeck.filter((card) => {
    const english = String(card.english || "").toLowerCase();
    const shortName = String(card.name || "").replace(/[权杖圣杯宝剑星币]/, "");
    return text.includes(String(card.name || "").toLowerCase())
      || (english && text.includes(english))
      || (shortName.length >= 2 && /[权杖圣杯宝剑星币]/.test(String(card.name || "")) && text.includes(String(card.name).toLowerCase()))
      || (card.id <= 21 && text.includes(english.replace(/^the\s+/i, "")));
  }).slice(0, 3);
}

/** 本地塔罗问答兜底：围绕牌义/牌阵/提问方式给出可直接使用的回答，不做预测。 */
export function buildLocalTarotAnswer(question = "", matchedCards = []) {
  const text = cleanText(question, 300);
  if (matchedCards.length > 0) {
    const card = matchedCards[0];
    return `${card.name}（${card.english}）的原型是「${card.essence}」。正位常对应「${card.upright.join("、")}」：${card.uprightText}\n\n逆位不代表坏结果，更常表示「${card.reversed.join("、")}」：${card.reversedText}\n\n如果你是在一次抽牌里遇到它，可以把牌阵位置和你的问题告诉我，我们再把它放回具体处境里理解。`;
  }
  if (/(同[一]?张|重复|总抽到|老是抽到|反复出现)/.test(text)) {
    return "同一张牌反复出现，在塔罗里常被当作一个“值得多看一眼的主题”，而不是预测被证明。你可以先看它的关键词最近是否在你的选择、关系或情绪里反复出现，再问自己：我是在回应它，还是在回避它？把它当作提醒，比当作裁判更有用。";
  }
  if (/(正位|逆位)/.test(text)) {
    return "正位通常表示这张牌的主题比较顺畅地表达出来；逆位不等于坏结果，更常表示能量受阻、过度使用、转向内在或需要换一种方式表达。判断时还要结合牌阵位置和你的具体问题，别只按“好/坏”二分。";
  }
  if (/(牌阵|选哪个|怎么选)/.test(text)) {
    return `牌阵是给问题安排的观察顺序。具体的小问题可以先用「单张指引」；想梳理事情来龙去脉用「时间三张」；比较两个选择用「二选一」；关系互动用「关系镜像」；想从多个层面检查自己可以用「四元素」或「七脉轮自省」。先选能回答你问题结构的那个，而不是追求更复杂的牌阵。`;
  }
  if (/(怎么问|如何提问|该问什么|问什么)/.test(text)) {
    return "一个适合塔罗的问题，通常包含具体处境、你真正关心的时间范围和你想看见的方向。与其问“结果会不会好”，不如问“面对现在的情况，我忽略了什么 / 我还能怎么选择”。问题越贴近真实生活，牌面越容易成为有用的反思材料。";
  }
  return "塔罗更适合被当作一面象征的镜子：先看牌面原型、正逆位和牌阵位置，再把这些象征放回你的真实处境里核对。它可以帮你换一个角度理解自己的需要和选择，但不替你做确定性的预测。你可以把具体问题或者抽到的牌告诉我，我们继续往下聊。";
}

export function buildTarotAnswerPrompt({ question = "", history = [] } = {}) {
  const text = cleanText(question, 500);
  const matched = cardsMentionedInQuestion(text);
  const historyLines = (Array.isArray(history) ? history : [])
    .filter((item) => item && (item.role === "user" || item.role === "assistant") && String(item.content || "").trim())
    .slice(-8)
    .map((item) => `${item.role === "user" ? "用户" : "塔罗解答师"}：${cleanText(item.content, 600)}`)
    .join("\n");
  const cardContext = matched.length > 0
    ? `\n用户问到了这些牌，可参考牌库释义（不要照抄，结合问题解释）：\n${matched.map((card) => `- ${card.name}（${card.english}，原型${card.essence}）：正位 ${card.upright.join("、")} — ${card.uprightText}；逆位 ${card.reversed.join("、")} — ${card.reversedText}`).join("\n")}\n`
    : "";
  return `用户问了一个塔罗相关问题：${text}
${historyLines ? `此前的对话：\n${historyLines}\n` : ""}${cardContext}
请以专业、温和、克制的塔罗解答师身份直接回答，兼顾专业分析与通俗易懂：
1. 先直接回应用户真正问的问题，再给出专业分析（牌面象征、正逆位、牌阵/原型与问题的关联）和一两个具体例子；解释专业术语时顺手翻成日常语言，不要绕圈子或只重复牌义。
2. 区分牌面象征、传统牌义与你的个人推论；不确定的地方明确说明，不编造经典原文或作者的确定结论。
3. 如果是牌义问题，结合正位、逆位和它可能的日常/工作/关系表现；如果是做法问题，给清晰可执行的建议；如果信息不足，可以追问一个最关键的问题。
4. 不做宿命论预测，不制造恐惧，不诊断心理或医疗问题，不替用户做法律/投资决定；若用户表达自伤或危机，优先建议联系身边人、心理援助热线 12356，紧急时拨打 120/110。
5. 用自然中文段落回答，通常 2-4 段、150-350 字，复杂问题可适当展开；不要输出 JSON 或 Markdown 标题。`;
}

export async function answerTarotQuestion({ question = "", history = [] } = {}) {
  const safeQuestion = cleanText(question, 500);
  const matchedCards = cardsMentionedInQuestion(safeQuestion);
  if (!safeQuestion) throw new Error("先写下你想问的塔罗问题");
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心栈的塔罗解答师，熟悉完整 78 张韦特—史密斯塔罗、牌阵与象征阅读，也了解荣格原型视角。你温和、清晰、有边界，像一位有经验的塔罗老师：既有专业分析（牌面象征、正逆位、牌阵与心理动力），又能用日常语言把专业内容讲得通俗易懂；先回答问题，再解释，不故弄玄虚，不做宿命论预测，不制造恐惧，不诊断或替代医疗/法律/投资建议。回答自然流畅、有层次，只输出简体中文正文。",
      prompt: buildTarotAnswerPrompt({ question: safeQuestion, history }),
      models: FAST_TEXT_MODELS,
      maxTokens: 2600,
      fetchTimeout: 42000,
      preferDeepSeek: true,
    });
    const answer = String(result?.text || result?.content || "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .slice(0, 3000);
    if (!answer) throw new Error("塔罗解答没有返回内容");
    return { answer, source: "ai", notice: "" };
  } catch (error) {
    console.warn("[tarot/ask] AI 解答降级:", error?.message || error);
    return {
      answer: buildLocalTarotAnswer(safeQuestion, matchedCards),
      source: "fallback",
      notice: "联网塔罗解答暂时不可用，先用本地牌义与塔罗知识库回答。",
    };
  }
}
