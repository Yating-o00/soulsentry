// 倾诉与回应：先做情绪承接，再帮助用户看见需要；不做诊断、不替代专业帮助。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";

const DISCLAIMER = "这是一段陪伴式倾听，不是心理诊断或治疗。若情绪持续影响睡眠、工作或人身安全，请尽快联系专业心理服务或医疗人员。";
const CRISIS_DISCLAIMER = "你现在的安全比任何分析都重要。请优先联系现实中的人陪着你，并寻求专业帮助。";
const CRISIS_RE = /(自杀|轻生|不想活|活不下去|结束生命|伤害自己|自残|割腕|跳楼|想死|杀了自己|伤害别人|杀了他|同归于尽|服药自杀)/;
const WATCH_RE = /(撑不住|绝望|没有意义|活着好累|不想醒来|崩溃|消失就好了)/;
const EMOTIONS = ["焦虑", "难过", "愤怒", "委屈", "孤独", "疲惫", "复杂", "说不清"];

// 四个陪伴阶段：先照见，再理解，练习接纳，最后走向提升；危机情况单独优先。
export const PSYCHOLOGY_STAGES = {
  see: {
    key: "see",
    label: "照见自我",
    focus: "先让情绪有名字，不急着分析和解决。",
    guidance: ["把刚刚发生的事写成一句话", "标出此刻最强的感受和身体位置", "先做一个让身体慢下来的动作"],
  },
  understand: {
    key: "understand",
    label: "理解模式",
    focus: "把事实、猜测和需要分开，看看这件事反复触发了什么。",
    guidance: ["分别写下事实、猜测和感受", "找出最在意、最没有被满足的需要", "回忆类似情境里自己通常怎么应对"],
  },
  accept: {
    key: "accept",
    label: "接纳自我",
    focus: "先停止对自己的攻击，允许此刻的自己和情绪存在。",
    guidance: ["把“我真没用”改写成“我现在很难受”", "像安慰朋友一样对自己说一句话", "允许今天只做到一小步"],
  },
  grow: {
    key: "grow",
    label: "提升自我",
    focus: "把已经看见的东西，落成一个今天能执行的小动作。",
    guidance: ["选一个最小、最不费力的行动", "提前想好遇到阻力时怎么回应", "完成后记录一次新的经验"],
  },
  safety: {
    key: "safety",
    label: "安全优先",
    focus: "此刻最重要的不是分析，而是让你安全地度过这一段时间。",
    guidance: ["联系一个现实中可以陪你的人", "离开可能伤害自己的地点或物品", "拨打 12356；有立即风险时拨打 120 / 110"],
  },
};

const ACCEPT_STAGE_RE = /(都是我|怪我|我没用|我真没用|讨厌自己|恨自己|羞耻|自责|不够好|失败者|看不起自己|都是我的错)/;
const SEE_STAGE_RE = /(崩溃|受不了|快疯了|想哭|气死|害怕|慌|失眠|睡不着|刚刚|今天发生|现在很|特别难受|好累|撑不住)/;
const GROW_STAGE_RE = /(怎么办|如何|要不要|想改变|想提升|下一步|怎么拒绝|怎么沟通|我想试试|能做什么|想变得)/;

export function detectPsychologyStage(text = "") {
  const content = String(text || "");
  if (ACCEPT_STAGE_RE.test(content)) return "accept";
  if (SEE_STAGE_RE.test(content)) return "see";
  if (GROW_STAGE_RE.test(content)) return "grow";
  return "understand";
}

function stageFields(key) {
  const stage = PSYCHOLOGY_STAGES[key] || PSYCHOLOGY_STAGES.understand;
  return {
    stage: stage.key,
    stage_label: stage.label,
    stage_focus: stage.focus,
    stage_guidance: [...stage.guidance],
    stage_reason: `你此刻更接近「${stage.label}」阶段，先按这个阶段的节奏来。`,
  };
}

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1600) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

export function detectPsychologyRisk(text) {
  const content = String(text || "");
  if (CRISIS_RE.test(content)) return "high";
  if (WATCH_RE.test(content)) return "watch";
  return "none";
}

export function crisisResponse() {
  return {
    risk: "high",
    title: "先确保你此刻的安全",
    reflection: "谢谢你把这句很难说出口的话说出来。现在最重要的不是分析对错，也不是立刻解决所有问题，而是让你先安全地度过这一刻。",
    validation: "你会这样想，说明你已经撑了很久。你不需要一个人扛。",
    needs: ["有人陪在身边", "离开可能伤害自己的物品或地点", "尽快联系专业帮助"],
    questions: ["你现在身边有可以马上联系的人吗？", "你能先离开让你不安全的地方吗？"],
    actions: [
      "立刻联系一个你信任的人，告诉 TA：“我现在状态很不好，需要你陪我。”",
      "拨打 12356 全国心理援助热线；如果存在立即伤害自己或他人的风险，拨打 120 / 110。",
      "把可能伤害自己的物品放远，去有人的公共空间，先保证这一小时的安全。",
    ],
    safety: "high",
    ...stageFields("safety"),
    disclaimer: CRISIS_DISCLAIMER,
  };
}

function fallbackListening({ text, emotion }) {
  const selected = EMOTIONS.includes(emotion) ? emotion : "复杂";
  const reflections = {
    焦虑: "听起来你现在被很多“万一”推着走，身体和脑子都没有真正停下来。焦虑常常不是你想太多，而是你在试图提前控制不确定。",
    难过: "听起来你正在经历一段不容易的失落。难过不需要马上被修好，它更像是在提醒你：有些东西对你很重要。",
    愤怒: "听起来你被冒犯了，愤怒可能在替你守住一条被越过的边界。愤怒本身不是问题，关键是它想保护什么。",
    委屈: "听起来你付出了很多，却没有被看见。委屈常常来自“我明明很在意，但对方没有接住”。",
    孤独: "听起来你身边可能有人，但真正被理解的感觉很少。孤独不是你有问题，而是连接的需要没有被回应。",
    疲惫: "听起来你已经撑了很久，身体和心理都在提醒你需要恢复。现在不一定要更努力，可能更需要减负。",
    复杂: "听起来这件事不是一句“好”或“不好”能概括的。你可以同时感到难过、愤怒、舍不得，也可以暂时说不清。",
    说不清: "说不清也没关系。很多时候，情绪需要先被允许存在，才会慢慢显出名字。",
  };
  return {
    risk: "none",
    ...stageFields(detectPsychologyStage(text)),
    title: "先陪你把这一刻看清楚",
    reflection: reflections[selected],
    validation: "你愿意说出来，本身就是在照顾自己。你不需要先想明白，才有资格被听见。",
    strength: "你能把这件事说出来，说明你还在为自己寻找出口。这份愿意面对的力量，值得被看见。",
    needs: ["被理解", "一点安全空间", "把感受说具体"],
    questions: [
      "这件事里，最让你难受的那个瞬间是什么？",
      "如果此刻有一个需要被满足，它最可能是什么？",
      "你希望对方（或你自己）现在怎么做，会让你好受一点？",
    ],
    actions: ["先做三次慢呼吸，把脚踩在地上", "把“事实”和“我的猜测”各写一句", "找一个可信的人，只说一句“我现在不太好”"],
    safety: "none",
    disclaimer: DISCLAIMER,
  };
}

function sanitizeListening(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const stage = ["see", "understand", "accept", "grow"].includes(data.stage)
    ? stageFields(data.stage)
    : stageFields(fallback.stage);
  return {
    risk: ["none", "watch", "high"].includes(data.risk) ? data.risk : fallback.risk,
    ...stage,
    stage_reason: cleanText(data.stage_reason, 120) || stage.stage_reason,
    title: cleanText(data.title, 40) || fallback.title,
    reflection: cleanMultiline(data.reflection, 1000) || fallback.reflection,
    validation: cleanMultiline(data.validation, 600) || fallback.validation,
    strength: cleanMultiline(data.strength, 500) || fallback.strength,
    needs: cleanList(data.needs, 5, 60).length > 0 ? cleanList(data.needs, 5, 60) : fallback.needs,
    questions: cleanList(data.questions, 5, 120).length > 0 ? cleanList(data.questions, 5, 120) : fallback.questions,
    actions: cleanList(data.actions, 5, 160).length > 0 ? cleanList(data.actions, 5, 160) : fallback.actions,
    safety: data.safety === "watch" ? "watch" : fallback.safety,
    disclaimer: DISCLAIMER,
  };
}

export async function runPsychologyListening({ text, emotion = "", intensity = 3 } = {}) {
  const content = cleanMultiline(text, 2000);
  if (!content) throw new Error("先写下你想说的话");
  const risk = detectPsychologyRisk(content);
  if (risk === "high") return crisisResponse();
  const fallback = fallbackListening({ text: content, emotion });
  if (risk === "watch") fallback.safety = "watch";
  const prompt = `用户正在倾诉：
${content}

情绪标签：${EMOTIONS.includes(emotion) ? emotion : "未选择"}
主观强度：${Math.max(1, Math.min(5, Number(intensity) || 3))}/5

请用简体中文输出严格 JSON：
{"stage":"see|understand|accept|grow","stage_reason":"为什么判断用户在这个阶段（50字内）","title":"回应标题（24字内）","reflection":"先复述你听到的核心感受与处境，让用户感到被理解（200-400字，不急着给建议）","validation":"一句温和的确认，承认这份感受有它的来处（80字内）","strength":"正向反馈：具体指出用户已经做过的努力、资源或力量（80字内）","needs":["可能没有被满足的 3 个需要"],"questions":["3 个开放式问题，帮助用户继续探索，不要盘问"],"actions":["2-4 个今天能做的小动作，不要空泛"],"safety":"none|watch"}
阶段判断与回应方式：
- see（照见此刻）：情绪很满、事情刚发生、暂时难以思考。先稳定和命名感受，少分析。
- understand（看见模式）：能叙述事情，但困惑、反复想。帮用户分清事实、猜测与需要。
- accept（练习接纳）：出现自责、羞耻、“我不够好”等自我攻击。先停止评判，再谈改变。
- grow（走向提升）：用户已经看见问题，想要改变、练习边界或沟通。给一个最小可执行动作。
reflection、questions、actions 必须匹配你判断的阶段，不要四个阶段用同一套话术。
要求：
1. 先共情、再提问；必须包含一段具体的正向反馈，让用户看见自己的资源和力量，但不要空泛夸奖。除非用户明确要建议，不要长篇指导。
2. 不做诊断、不贴人格标签、不承诺治疗效果，不替代专业帮助。
3. 不评判、不比较、不强行积极；允许矛盾和说不清。
4. 如果用户提到自伤、自杀或伤害他人，safety 必须是 watch，并明确建议联系身边人和专业帮助；严重风险应直接建议 120/110/12356。
5. 语言温和、具体、像一个人，而不是客服话术。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心理搭子的倾听者，擅长反映感受、确认需要、提出开放式问题。你不做诊断、不提供医疗或用药建议，不替用户做人生决定。遇到自伤、自杀或伤害他人的风险，优先引导用户联系现实中的支持与专业帮助。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2600,
      fetchTimeout: 35000,
      preferDeepSeek: true,
    });
    return sanitizeListening(result.data, fallback);
  } catch (error) {
    console.warn("[psychology/listen] 回应降级:", error?.message || error);
    return fallback;
  }
}

function heuristicPractice(caseText, response) {
  const text = String(response || "");
  const questionCount = (text.match(/[？?]/g) || []).length;
  const empathyHits = (text.match(/(听起来|我能理解|你一定|似乎|好像|难受|委屈|害怕|孤独|不容易|很累)/g) || []).length;
  const judgmentHits = (text.match(/(你应该|你必须|想开点|这有什么|别想太多|至少你|比你惨)/g) || []).length;
  const adviceHits = (text.match(/(建议你|不如|可以试试|你要不要)/g) || []).length;
  const empathy = Math.max(1, Math.min(5, 2 + empathyHits - judgmentHits));
  const curiosity = Math.max(1, Math.min(5, 1 + Math.min(3, questionCount)));
  const respect = Math.max(1, Math.min(5, 5 - judgmentHits * 2));
  const advice = Math.max(1, Math.min(5, 3 + (adviceHits > 0 && empathyHits === 0 ? -2 : adviceHits > 0 ? 0 : 1)));
  const overall = Math.round(((empathy + curiosity + respect + advice) / 4) * 10) / 10;
  return {
    scores: { empathy, curiosity, respect, advice },
    overall,
    feedback: [
      empathyHits > 0 ? "你有先接住对方的感受，这很重要。" : "可以先用一句“听起来你……”复述感受，让对方知道你在听。",
      questionCount > 0 ? "你留了问题空间，对方可以继续说。" : "试着加一个开放式问题，而不是马上给结论。",
      judgmentHits > 0 ? "“你应该/想开点”这类表达容易让对方 shutdown，换成好奇会更好。" : "你没有急着评判，保持了尊重。",
      adviceHits > 0 && empathyHits === 0 ? "在给建议前，先确认对方现在是想被听见，还是想要办法。" : "建议的时机比较克制。",
    ],
    better_response: `听起来这件事让你很${empathyHits > 0 ? "难受" : "在意"}。你愿意多说一点，最让你卡住的是哪一部分？`,
    next_try: "下一次先复述感受，再问一个开放问题，最后才问对方是否需要建议。",
    disclaimer: DISCLAIMER,
  };
}

function sanitizePractice(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const rawScores = data.scores && typeof data.scores === "object" ? data.scores : {};
  const score = (key) => Math.max(1, Math.min(5, Math.round(Number(rawScores[key]) || fallback.scores[key])));
  const scores = { empathy: score("empathy"), curiosity: score("curiosity"), respect: score("respect"), advice: score("advice") };
  return {
    scores,
    overall: Math.round(((scores.empathy + scores.curiosity + scores.respect + scores.advice) / 4) * 10) / 10,
    feedback: cleanList(data.feedback, 6, 220).length > 0 ? cleanList(data.feedback, 6, 220) : fallback.feedback,
    better_response: cleanMultiline(data.better_response, 600) || fallback.better_response,
    next_try: cleanText(data.next_try, 200) || fallback.next_try,
    disclaimer: DISCLAIMER,
  };
}

export async function runPsychologyPractice({ caseText, response } = {}) {
  const caseContent = cleanMultiline(caseText, 1200);
  const answer = cleanMultiline(response, 1200);
  if (!caseContent || !answer) throw new Error("先阅读案例并写下你的回应");
  const fallback = heuristicPractice(caseContent, answer);
  const prompt = `案例：
${caseContent}

用户的回应：
${answer}

请评估这段回应，输出严格 JSON：
{"scores":{"empathy":1-5,"curiosity":1-5,"respect":1-5,"advice":1-5},"feedback":["3-5 条具体反馈，先肯定再指出可以调整的地方"],"better_response":"一段更合适的示范回应（120字内）","next_try":"下一次可以练习的一个重点（60字内）"}
评分维度：
- empathy：是否先接住感受，而不是急着分析。
- curiosity：是否留出空间让对方继续表达。
- respect：是否有评判、说教、否定。
- advice：是否在对方需要时才给建议，且建议具体。
要求：不做诊断，不评判用户人格；反馈具体、温和、可操作。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心理搭子的回应教练，帮助用户练习倾听与回应。你评估的是回应方式，不评估案例中的人。你不做诊断，不给医疗建议，输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2400,
      fetchTimeout: 30000,
      preferDeepSeek: true,
    });
    return sanitizePractice(result.data, fallback);
  } catch (error) {
    console.warn("[psychology/practice] 评估降级:", error?.message || error);
    return fallback;
  }
}

export { DISCLAIMER as PSYCHOLOGY_LISTENING_DISCLAIMER, EMOTIONS as PSYCHOLOGY_EMOTIONS };
