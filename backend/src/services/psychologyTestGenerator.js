// AI 联网定制心理测试：根据用户想了解的工作/生活主题，检索相关视角后生成原创趣味自评。
// 只做自我观察，不生成临床量表、不贴病理标签。
import { FAST_TEXT_MODELS, invokeKimiText, invokeKimiWebSearch } from "../lib/kimi.js";
import { sanitizeWebReferences } from "../lib/webReferences.js";
import {
  getPsychologyTest,
  PSYCHOLOGY_TEST_DISCLAIMER,
  PSYCHOLOGY_TEST_SCALE,
  scoreTestDefinition,
} from "./psychologyTests.js";

export { scoreTestDefinition as scoreGeneratedPsychologyTest };

const CATEGORY_RULES = [
  { category: "工作", re: /(工作|职场|领导|同事|加班|职业|倦怠|辞职|升职|失业|面试|上班)/ },
  { category: "情感", re: /(关系|伴侣|恋爱|婚姻|亲密|分手|冷战|暗恋|喜欢|家庭|父母|孩子)/ },
  { category: "社交", re: /(社交|朋友|孤独|拒绝|讨好|合群|边界|人际|聚会)/ },
  { category: "自我觉察", re: /(自我|自信|自卑|内耗|焦虑|情绪|压力|失眠|拖延|完美|价值|意义)/ },
];

export function detectPsychologyTopicCategory(topic = "") {
  const text = String(topic || "");
  return CATEGORY_RULES.find((item) => item.re.test(text))?.category || "生活";
}

function cleanText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

const FALLBACK_TESTS = [
  { re: /(工作|职场|领导|同事|加班|职业|倦怠|辞职|升职|上班)/, id: "work" },
  { re: /(关系|伴侣|恋爱|婚姻|亲密|分手|冷战|喜欢)/, id: "relationship" },
  { re: /(社交|朋友|孤独|拒绝|讨好|合群|人际)/, id: "social_battery" },
  { re: /(焦虑|内耗|失眠|压力|情绪|反复)/, id: "rumination_index" },
  { re: /(自我|自信|自卑|价值|意义|完美)/, id: "selfcare" },
];

export function fallbackGeneratedPsychologyTest(topic = "") {
  const picked = FALLBACK_TESTS.find((item) => item.re.test(String(topic || "")))?.id || "personality";
  const test = getPsychologyTest(picked) || getPsychologyTest("personality");
  return {
    test: { ...test, generated: false, fallback: true },
    references: [],
    web_used: false,
    notice: "联网出题暂时没有成功，先为你选一套最接近的原创测试。",
  };
}

export function normalizeGeneratedPsychologyTest(raw, topic = "") {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const detectedCategory = detectPsychologyTopicCategory(topic);
  const category = detectedCategory !== "生活" ? detectedCategory : (cleanText(data.category, 12) || "生活");
  const rawDimensions = Array.isArray(data.dimensions) ? data.dimensions.slice(0, 5) : [];
  const dimensionMap = new Map();
  const dimensionAliases = new Map();
  for (const item of rawDimensions) {
    const originalKey = String(item?.key || "").trim();
    let key = originalKey.replace(/[^A-Za-z0-9_]/g, "").slice(0, 24) || `d${dimensionMap.size + 1}`;
    while (dimensionMap.has(key)) key = `${key.slice(0, 20)}_${dimensionMap.size + 1}`;
    const label = cleanText(item?.label, 12);
    const high = cleanText(item?.high, 220);
    const low = cleanText(item?.low, 220);
    if (!label || !high || !low) continue;
    dimensionAliases.set(originalKey, key);
    dimensionAliases.set(label, key);
    dimensionMap.set(key, {
      key,
      label,
      description: cleanText(item?.description, 80),
      high,
      low,
      suggestions: cleanList(item?.suggestions, 3, 60),
      negative: item?.negative === true,
    });
  }
  if (dimensionMap.size < 2) throw new Error("生成的测试维度不足");

  const seenIds = new Set();
  const questions = [];
  for (const item of Array.isArray(data.questions) ? data.questions.slice(0, 12) : []) {
    const text = cleanText(item?.text, 80);
    const rawDimension = String(item?.dimension || "");
    const dimension = dimensionAliases.get(rawDimension) || rawDimension;
    if (!text || !dimensionMap.has(dimension)) continue;
    let id = String(item?.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    if (!id || seenIds.has(id)) id = `q${questions.length + 1}`;
    while (seenIds.has(id)) id = `q${questions.length + 1}_${seenIds.size}`;
    seenIds.add(id);
    questions.push({ id, text, dimension, ...(item?.reverse === true ? { reverse: true } : {}) });
  }
  const usedDimensions = new Set(questions.map((item) => item.dimension));
  const dimensions = [...dimensionMap.values()].filter((item) => usedDimensions.has(item.key));
  if (dimensions.length < 2 || questions.length < 4) throw new Error("生成的测试题目不足");

  const id = /^[A-Za-z0-9_-]{1,48}$/.test(String(data.id || ""))
    ? String(data.id)
    : `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    title: cleanText(data.title, 30) || `关于「${cleanText(topic, 12) || "此刻"}」的小测试`,
    category,
    tagline: cleanText(data.tagline, 40) || "换一个角度看看自己",
    minutes: Math.max(1, Math.min(8, Math.round(Number(data.minutes) || 3))),
    description: cleanText(data.description, 160) || "一份根据你的主题生成的原创自评，只用于自我观察。",
    dimensions,
    questions,
    scale: PSYCHOLOGY_TEST_SCALE,
    generated: true,
    disclaimer: PSYCHOLOGY_TEST_DISCLAIMER,
  };
}

function buildPrompt(topic, webAnswer) {
  return `用户想做一份关于「${topic}」的趣味心理自评测试，可能涉及工作、生活、关系或自我状态。

联网检索到的相关视角（只作为选题和框架灵感，不能照抄题目，不能引用其中的诊断结论，也不要声称这些来源得出了某个确定结论）：
${webAnswer ? webAnswer.slice(0, 2400) : "（本轮没有检索到可用材料，请基于通用心理学常识原创）"}

请为用户生成一份原创自评测试，严格输出简体中文 JSON：
{"title":"测试标题（20字内，轻松有画面感）","category":"工作|情感|社交|自我觉察|生活","tagline":"一句副标题（20字内）","minutes":3,"description":"这段测试想帮用户看见什么（60字内）","dimensions":[{"key":"英文小写维度键","label":"维度名（6字内）","description":"这个维度看什么（30字内）","high":"得分高时的正向解释，说明资源与可能的代价（80字内）","low":"得分低时的正向解释，说明资源与可能的代价（80字内）","suggestions":["一个可执行的小动作","另一个小动作"]}],"questions":[{"id":"q1","text":"生活化的问题（40字内）","dimension":"维度键","reverse":false}]}

要求：
1. 3 个维度（最少 2 个、最多 4 个），每个维度 2-3 题，总题数 6-9 题；题目要像日常场景或小选择，有画面感，避免“你是否患有……”等病理化措辞。
2. 五级量表由系统统一提供，题目里不要写选项；题目可以带一点趣味和反差，但必须能认真回答。
3. high/low 都要正向、具体，既看见资源也允许代价；不贴人格标签、不比较优劣；suggestions 要小到今天就能做。
4. 结果用于照见自我、接纳自我和提升自我，不做诊断、不提供用药或治疗建议，不生成临床量表或人格障碍相关内容。
5. 必须原创，不要照搬检索材料里的现成题目。`;
}

export async function generatePsychologyTest({ topic = "" } = {}) {
  const cleanTopic = cleanText(topic, 120);
  if (!cleanTopic) throw new Error("先说说你想测什么");
  let webAnswer = "";
  let references = [];
  try {
    const search = await invokeKimiWebSearch({
      query: `${cleanTopic} 心理学 自评 维度 资源 视角 工作 生活`,
      maxRounds: 2,
      totalTimeout: 12000,
      models: FAST_TEXT_MODELS,
    });
    webAnswer = String(search?.answer || "").trim();
    references = sanitizeWebReferences(search?.references, 5);
  } catch (error) {
    console.warn("[psychology/test-generate] 联网检索降级:", error?.message || error);
  }
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是心理搭子的趣味测试设计师，擅长把日常处境变成轻松、可回答的自评题。你只做自我观察，不做诊断，不生成临床量表，不贴病理标签；所有解释都要同时看见资源与代价，并给出正向、可执行的小建议。输出严格 JSON。",
      prompt: buildPrompt(cleanTopic, webAnswer),
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 5000,
      fetchTimeout: 38000,
      preferDeepSeek: true,
    });
    return {
      test: normalizeGeneratedPsychologyTest(result.data, cleanTopic),
      references,
      web_used: Boolean(webAnswer),
      notice: "",
    };
  } catch (error) {
    console.warn("[psychology/test-generate] AI 出题降级:", error?.message || error);
    return fallbackGeneratedPsychologyTest(cleanTopic);
  }
}
