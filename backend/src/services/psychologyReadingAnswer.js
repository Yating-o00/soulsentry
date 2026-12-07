// 心理阅读的个性化问答：联网找视角，再由 AI 结合用户的具体问题回应。
// 书籍与案例仍来自站内原创内容，避免 AI 编造书名、作者或不存在的来源。
import { FAST_TEXT_MODELS, invokeKimiText, invokeKimiWebSearch } from "../lib/kimi.js";
import { sanitizeWebReferences } from "../lib/webReferences.js";
import { recommendPsychologyReading } from "./psychologyReading.js";
import {
  crisisResponse,
  detectPsychologyRisk,
  PSYCHOLOGY_LISTENING_DISCLAIMER,
} from "./psychologyListening.js";

function cleanText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function buildReadingAnswerFallback(question = "") {
  const text = cleanText(question, 300);
  const recommendation = recommendPsychologyReading({ need: text });
  return {
    risk: "none",
    title: "先把问题放回你的具体处境",
    answer: `你问的是「${text}」。${recommendation.summary} 这类问题通常没有标准答案，更值得先看清楚：你在什么情境里最容易被触发、你真正需要的是什么、哪些是事实、哪些是担心。先不用逼自己立刻想通，从一个小观察开始就够了。`,
    reflection: "愿意把问题问具体，本身就是在靠近自己。你可以同时在意关系，也保留自己的感受和边界。",
    steps: recommendation.plan,
    affirmation: "你不需要先变得完美，才有资格被理解。",
    entries: recommendation.entries.slice(0, 3),
    references: [],
    web_used: false,
    disclaimer: PSYCHOLOGY_LISTENING_DISCLAIMER,
  };
}

function sanitizeReadingAnswer(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    ...fallback,
    title: cleanText(data.title, 40) || fallback.title,
    answer: cleanMultiline(data.answer, 1600) || fallback.answer,
    reflection: cleanMultiline(data.reflection, 500) || fallback.reflection,
    steps: cleanList(data.steps, 5, 160).length > 0 ? cleanList(data.steps, 5, 160) : fallback.steps,
    affirmation: cleanText(data.affirmation, 140) || fallback.affirmation,
  };
}

export async function answerPsychologyReading({ question = "" } = {}) {
  const text = cleanText(question, 300);
  if (!text) throw new Error("先写下你想问的问题");
  if (detectPsychologyRisk(text) === "high") {
    const crisis = crisisResponse();
    return {
      ...crisis,
      answer: crisis.reflection,
      steps: crisis.actions,
      affirmation: crisis.validation,
      entries: [],
      references: [],
      web_used: false,
      crisis,
    };
  }
  const fallback = buildReadingAnswerFallback(text);
  let webAnswer = "";
  let references = [];
  try {
    const search = await invokeKimiWebSearch({
      query: `${text} 心理学 视角 自助 方法 关系 情绪`,
      maxRounds: 2,
      totalTimeout: 12000,
      models: FAST_TEXT_MODELS,
    });
    webAnswer = String(search?.answer || "").trim();
    references = sanitizeWebReferences(search?.references, 5);
  } catch (error) {
    console.warn("[psychology/reading-ask] 联网检索降级:", error?.message || error);
  }
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心理搭子的阅读陪伴者，擅长把心理学视角落到用户的具体处境里。你不做诊断、不贴人格标签、不提供医疗或用药建议，也不替用户做人生决定。回答要温和、具体、允许矛盾，先接住感受，再给一个能落地的小步。输出严格 JSON。",
      prompt: `用户的问题：
${text}

联网检索到的参考视角（只用于补充专业视角；不要照搬，不要编造来源，也不要把不确定的研究说成定论）：
${webAnswer ? webAnswer.slice(0, 2400) : "（本轮没有检索到可用材料，请基于通用心理学常识回答）"}

请输出严格 JSON：
{"title":"回答标题（24字内）","answer":"针对这个具体问题的回答（300-700字，先复述你听到的处境，再给出 2-3 个理解角度和可执行建议）","reflection":"一句帮助用户照见自己的话（80字内）","steps":["今天能做的小动作 1","小动作 2","小动作 3"],"affirmation":"一句正向、具体、不空泛的确认（60字内）"}

要求：
1. 必须围绕用户问的具体问题，不要泛泛介绍心理学；如果信息不足，先说明需要知道什么，再给一个可操作的下一步。
2. 正向引导，但不强行积极；承认处境里的困难，也指出用户已有的资源和选择空间。
3. 不诊断、不贴标签、不承诺疗效、不推荐药物；涉及医疗或持续失眠、抑郁等问题时，建议寻求专业帮助。
4. 语言像一个人，不要客服腔；不要编造书名、作者或研究数据。`,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 4500,
      fetchTimeout: 35000,
      preferDeepSeek: true,
    });
    return {
      ...sanitizeReadingAnswer(result.data, fallback),
      risk: "none",
      question: text,
      entries: fallback.entries,
      references,
      web_used: Boolean(webAnswer),
    };
  } catch (error) {
    console.warn("[psychology/reading-ask] AI 回答降级:", error?.message || error);
    return { ...fallback, question: text, references, web_used: Boolean(webAnswer) };
  }
}
