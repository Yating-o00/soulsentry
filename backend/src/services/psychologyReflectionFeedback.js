// 自我照见的 AI 反馈：帮助用户跳出单一视角，看见资源与另一面，并回到现实责任。
// 不做诊断、不评判人格、不替用户承担或推卸责任。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { crisisResponse, detectPsychologyRisk, PSYCHOLOGY_LISTENING_DISCLAIMER } from "./psychologyListening.js";

const DISCLAIMER = "这段反馈用于帮助你换一个角度看事情，不是心理诊断，也不替你做人生决定；现实中的人员、事实与责任仍需要你自己核实和承担。";

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function summarizeSession(session = {}) {
  const event = session.event || {};
  const distinction = session.distinction || {};
  const perspectives = session.perspectives || {};
  const review = session.review || {};
  return `事件事实：${cleanText(event.fact, 500) || "未填写"}
当时的解释：${cleanText(event.interpretation, 500) || "未填写"}
情绪：${cleanText(event.emotion, 30) || "未填写"}，强度 ${cleanText(event.intensity, 3) || "未填写"}/10
行动与影响：${cleanText(event.action, 300) || "未填写"}；${cleanText(event.impact, 300) || "未填写"}
摄像机事实：${cleanText(distinction.cameraFact, 500) || "未填写"}
例外：${cleanText(distinction.exception, 400) || "未填写"}
更准确的描述：${cleanText(distinction.preciseStatement, 400) || "未填写"}
我的状态：${cleanText(perspectives.self, 300) || "未填写"}
情境：${cleanText(perspectives.situation, 300) || "未填写"}
关系互动：${cleanText(perspectives.relationship, 300) || "未填写"}
微实验：${cleanText(session.experiment?.action, 300) || "未填写"}；预测：${cleanText(session.experiment?.prediction, 300) || "未填写"}
复盘：实际 ${cleanText(review.actual, 300) || "未填写"}；支持 ${cleanText(review.supported, 300) || "未填写"}；未支持 ${cleanText(review.unsupported, 300) || "未填写"}；新认识 ${cleanText(review.newBelief, 300) || "未填写"}；责任 ${cleanText(review.responsibility, 400) || "未填写"}`;
}

export function buildReflectionFallback(session = {}) {
  const event = session.event || {};
  const review = session.review || {};
  return {
    title: "换一个角度，把这件事放回更大的画面",
    affirmation: `你愿意把「${cleanText(event.fact, 40) || "这件事"}」写下来，说明你还在为自己寻找更清楚的理解。能看见自己的感受，也能继续观察，这是很重要的力量。`,
    reframes: [
      { lens: "我的角度", reframe: "你的感受是真实的，它说明这件事碰到了你在意的东西；感受本身不是事实的全部。" },
      { lens: "对方 / 情境的角度", reframe: "对方的行为也可能来自他的压力、能力和当时的情境；这不等于替你否定感受，而是多了一种可能。" },
      { lens: "更大的角度", reframe: "把这件事放到更长的关系或生活阶段里看，它可能既带来了伤害，也暴露了你真正重视的东西。" },
    ],
    both_sides: [
      "这件事里可能有让你受伤、消耗的部分，也可能有保护过你、提醒你边界或需要的力量。",
      "一个人可以既有善意也有局限；看见善意不等于否认伤害，看见伤害也不等于否定全部。",
    ],
    goodness: [
      "你愿意面对事实，而不是只停在情绪里。",
      "你已经在尝试理解自己，也在寻找更准确的描述。",
      review.newBelief ? `你写下的新认识「${cleanText(review.newBelief, 80)}」本身就是一种成长。` : "你愿意为新的理解留出空间。",
    ],
    responsibility: {
      mine: cleanText(review.responsibility, 300) || "先写下：这件事里，我愿意承担的那一小部分是什么？",
      not_mine: "对方的情绪、选择和人生课题，不等于你必须全部承担；分清边界不是冷漠。",
      next: cleanText(session.experiment?.action, 200) || "选一个现实中今天能做的小动作，并对结果做一次核实。",
    },
    steps: ["把事实、解释和感受各写一句", "找一个可验证的小行动", "完成后记录一次真实反馈"],
    caveat: DISCLAIMER,
  };
}

function sanitizeFeedback(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    title: cleanText(data.title, 60) || fallback.title,
    affirmation: cleanText(data.affirmation, 300) || fallback.affirmation,
    reframes: (Array.isArray(data.reframes) ? data.reframes : [])
      .slice(0, 3)
      .map((item) => ({ lens: cleanText(item?.lens, 30), reframe: cleanText(item?.reframe, 400) }))
      .filter((item) => item.lens && item.reframe),
    both_sides: cleanList(data.both_sides, 4, 260).length ? cleanList(data.both_sides, 4, 260) : fallback.both_sides,
    goodness: cleanList(data.goodness, 4, 220).length ? cleanList(data.goodness, 4, 220) : fallback.goodness,
    responsibility: {
      mine: cleanText(data.responsibility?.mine, 400) || fallback.responsibility.mine,
      not_mine: cleanText(data.responsibility?.not_mine, 400) || fallback.responsibility.not_mine,
      next: cleanText(data.responsibility?.next, 300) || fallback.responsibility.next,
    },
    steps: cleanList(data.steps, 4, 180).length ? cleanList(data.steps, 4, 180) : fallback.steps,
    caveat: cleanText(data.caveat, 300) || fallback.caveat,
  };
}

export async function runPsychologyReflectionFeedback({ session } = {}) {
  const summary = summarizeSession(session);
  if (!summary.trim()) throw new Error("先完成一步照见");
  if (detectPsychologyRisk(summary) === "high") {
    const crisis = crisisResponse();
    return { ...crisis, risk: "high", disclaimer: crisis.disclaimer };
  }
  const fallback = buildReflectionFallback(session);
  const prompt = `用户正在做一次「自我照见」练习，记录如下：
${summary}

请用简体中文输出严格 JSON：
{"title":"反馈标题（30字内）","affirmation":"先给一段具体、非空泛的正向反馈，指出用户已经做过的努力、资源和力量（120字内）","reframes":[{"lens":"我的角度|对方/情境的角度|更大的角度","reframe":"换一个角度看这件事，具体、温和、不否定原感受（120字内）"}],"both_sides":["这件事可能的好与坏、保护与代价，各一条，帮助用户承载两面（每条80字内）"],"goodness":["从这件事和用户的叙述里，具体看见人性中的真善美或资源（2-3条，不要空泛）"],"responsibility":{"mine":"在真实世界里，用户可以承担的那一小部分是什么（80字内）","not_mine":"哪些不属于用户的责任，需要交还或核实（80字内）","next":"一个现实、可验证的下一步（60字内）"},"steps":["2-4 个今天/本周能做的小动作"],"caveat":"一句边界说明"}

要求：
1. 先肯定用户愿意看见和记录，再给出三个视角：自己的角度、对方/情境的角度、更大的全局角度；不要否定用户的感受，也不要替对方辩护。
2. 每件事都有好有坏：同时写出保护/资源与代价/伤害，让用户能承载两面，而不是强行积极。
3. 看见人性中的真善美，但不要说教、不要把伤害合理化；善意和边界可以同时存在。
4. 最后必须回到现实责任：分清“我愿意承担的部分”和“不属于我的部分”，给出一个可核实的小行动；不诊断、不贴人格标签、不提供医疗或用药建议。
5. 语言温和、具体、像一个人；不承诺结果，不替用户做人生决定。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心理搭子的照见陪伴者，擅长帮助用户从单一视角走向多视角，看见资源与局限，并回到现实责任。你不做诊断、不评判人格、不替用户承担或推卸责任，不提供医疗或用药建议。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 4200,
      fetchTimeout: 38000,
      preferDeepSeek: true,
    });
    return { risk: "none", ...sanitizeFeedback(result.data, fallback), disclaimer: DISCLAIMER };
  } catch (error) {
    console.warn("[psychology/reflection] AI 反馈降级:", error?.message || error);
    return { risk: "none", ...fallback, disclaimer: DISCLAIMER };
  }
}

export { DISCLAIMER as REFLECTION_FEEDBACK_DISCLAIMER, PSYCHOLOGY_LISTENING_DISCLAIMER };
