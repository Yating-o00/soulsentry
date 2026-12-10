// AI 联网定制心理测试：根据用户想了解的工作/生活主题，检索相关视角后生成原创趣味自评。
// 只做自我观察，不生成临床量表、不贴病理标签。
import { FAST_TEXT_MODELS, invokeKimiText, invokeKimiWebSearch } from "../lib/kimi.js";
import { sanitizeWebReferences } from "../lib/webReferences.js";
import {
  PSYCHOLOGY_TEST_DISCLAIMER,
  PSYCHOLOGY_TEST_SCALE,
  scoreTestDefinition,
} from "./psychologyTests.js";

export { scoreTestDefinition as scoreGeneratedPsychologyTest };

const COMBO_FALLBACK = {
  id: "ai_island",
  title: "荒岛求生——你的隐藏性格",
  category: "生活",
  tagline: "你会带哪三样东西上荒岛",
  minutes: 2,
  type: "combo",
  description: "从 6 样物品里选 3 样，看出你面对未知时的优先级和隐藏性格。",
  disclaimer: PSYCHOLOGY_TEST_DISCLAIMER,
  questions: [
    {
      id: "items",
      text: "你独自漂流到一座荒岛，岛上允许你带 5 样东西，但你只能从以下选项中选择 3 样。你会选哪三样？",
      pick: 3,
      options: [
        { id: "knife", label: "一把瑞士军刀", interpretation: "务实派，遇到问题先想解决方案，朋友眼中“靠谱担当”。", emoji: "🔪" },
        { id: "notebook", label: "一本空白笔记本和笔", interpretation: "内心戏丰富，独处能力极强，可能需要《荒野作家》这个头衔。", emoji: "📓" },
        { id: "lighter", label: "一个打火机", interpretation: "生存本能强，但可能有点“控制欲”——毕竟火种=权力。", emoji: "🔥" },
        { id: "mirror", label: "一面镜子", interpretation: "自恋指数偏高（划掉），其实是注重自我形象和反思的人。", emoji: "🪞" },
        { id: "noodles", label: "一箱泡面", interpretation: "诚实面对欲望，人生信条是“先吃饱再说”。", emoji: "🍜" },
        { id: "parrot", label: "一只会说话的鹦鹉", interpretation: "社交需求极高，宁可饿着也要有人聊天，孤独恐惧症晚期。", emoji: "🦜" },
      ],
    },
  ],
  combos: [],
};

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

export function fallbackGeneratedPsychologyTest(topic = "") {
  return {
    test: { ...COMBO_FALLBACK, id: `ai_${Date.now().toString(36)}`, generated: false, fallback: true },
    references: [],
    web_used: false,
    notice: "联网出题暂时没有成功，先用一套经典趣味组合题。",
  };
}

function normalizeGeneratedComboTest(raw, topic = "") {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const detectedCategory = detectPsychologyTopicCategory(topic);
  const category = detectedCategory !== "生活" ? detectedCategory : (cleanText(data.category, 12) || "生活");
  const type = String(data.type || "").toLowerCase() === "choice" ? "choice" : "combo";

  const rawQuestion = data.question && typeof data.question === "object" ? data.question : (Array.isArray(data.questions) ? data.questions[0] : null);
  const minOptions = type === "choice" ? 2 : 4;
  if (!rawQuestion || !Array.isArray(rawQuestion.options) || rawQuestion.options.length < minOptions) {
    throw new Error("生成的组合题选项不足");
  }

  const optionMap = new Map();
  const options = [];
  const maxOptions = type === "choice" ? 4 : 8;
  for (const item of rawQuestion.options.slice(0, maxOptions)) {
    const label = cleanText(item?.label, 40);
    const interpretation = cleanText(item?.interpretation, 220);
    if (!label || !interpretation) continue;
    let id = String(item?.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    if (!id || optionMap.has(id)) id = `o${options.length + 1}`;
    while (optionMap.has(id)) id = `o${options.length + 1}_${optionMap.size}`;
    optionMap.set(id, true);
    options.push({
      id,
      label,
      interpretation,
      emoji: cleanText(item?.emoji, 4) || ["🔹", "🔸", "🔺", "🔻", "🔶", "🔷", "💠", "⚜️"][options.length % 8],
    });
  }
  if (options.length < minOptions) throw new Error("生成的组合题有效选项不足");

  const rawPick = Math.round(Number(rawQuestion.pick) || 3);
  const pick = type === "choice" ? 1 : Math.max(1, Math.min(options.length - 1, rawPick));
  const id = /^[A-Za-z0-9_-]{1,48}$/.test(String(data.id || ""))
    ? String(data.id)
    : `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const combos = type === "combo"
    ? (Array.isArray(data.combos) ? data.combos : [])
      .filter((item) => Array.isArray(item.ids) && item.ids.length === pick && item.ids.every((optId) => optionMap.has(String(optId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24))))
      .map((item) => ({
        ids: item.ids.map((optId) => String(optId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)),
        title: cleanText(item.title, 20),
        note: cleanText(item.note, 160),
      }))
      .filter((item) => item.title && item.note)
      .slice(0, 3)
    : [];

  return {
    id,
    title: cleanText(data.title, 30) || `关于「${cleanText(topic, 12) || "此刻"}」的趣味测试`,
    category,
    tagline: cleanText(data.tagline, 40) || (type === "choice" ? "选一个最像你的答案" : "选一个最像你的组合"),
    minutes: Math.max(1, Math.min(5, Math.round(Number(data.minutes) || 2))),
    description: cleanText(data.description, 160) || "一份根据你的主题生成的趣味非标测试，没有标准答案，只用于自我观察。",
    type,
    disclaimer: PSYCHOLOGY_TEST_DISCLAIMER,
    questions: [
      {
        id: "q1",
        text: cleanText(rawQuestion.text, 160) || (type === "choice" ? "下面几个选项中，请选出最像你此刻状态的一个。" : "下面几个选项中，请选出最吸引你的几项。"),
        pick,
        options,
      },
    ],
    combos,
    generated: true,
  };
}

export function normalizeGeneratedPsychologyTest(raw, topic = "") {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  if (data.type === "combo" || (data.question && Array.isArray(data.question?.options))) {
    return normalizeGeneratedComboTest(raw, topic);
  }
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
  return `用户想做一份关于「${topic}」的趣味心理自评测试，可能涉及工作、生活、关系或自我状态。这次希望是非标准化趣味题：不给符合/不符合量表，而是用一个有画面感的小场景，让用户做选择。题型可以从下面两种里选一种最适合用户主题的：

- 组合选择：给出 4-8 个具体选项，让用户选 1-4 项（如荒岛求生带哪几样、周末选哪几件事、会议桌上你会坐哪几个位置）。
- 情境二选一/三选一：给出一个两难或三难情境，让用户选一个最想采取的行动（如“好友爽约，你会 A. 自己吃 B. 约别人 C. 回家躺着”）。

联网检索到的相关视角（只作为选题和框架灵感，不能照抄题目，不能引用其中的诊断结论，也不要声称这些来源得出了某个确定结论）：
${webAnswer ? webAnswer.slice(0, 2400) : "（本轮没有检索到可用材料，请基于通用心理学常识原创）"}

请为用户生成一份原创趣味非标测试，严格输出简体中文 JSON：
{"title":"测试标题（20字内，轻松有画面感）","category":"工作|情感|社交|自我觉察|生活","tagline":"一句副标题（20字内）","minutes":2,"description":"这段测试想帮用户看见什么（60字内）","type":"combo|choice","question":{"text":"一个有画面感的场景题（80字内）","pick":3,"options":[{"id":"a","label":"选项名（12字内）","interpretation":"选中此项的性格/倾向解读，轻松但有洞察（80字内）","emoji":"一个 emoji"},{"id":"b",...}]},"combos":[{"ids":["a","b","c"],"title":"组合名（10字内）","note":"这个特定组合揭示的整体倾向（60字内）"}]}

要求：
1. 选项要具体、有画面感、带 emoji，避免抽象形容词堆砌；combo 一般 4-8 个选项，choice 一般 2-3 个选项。
2. type 说明：combo 表示选 pick 项；choice 表示单选（pick 为 1）。
3. 每个选项的 interpretation 要正向、有洞察，既看见资源也允许代价；不贴病理标签、不比较优劣。
4. combos 仅用于 combo 题型，可选，最多 3 个有代表性的特定组合解读；choice 题型可以留空数组。
5. 结果用于照见自我、接纳自我和提升自我，不做诊断、不提供用药或治疗建议，不生成临床量表或人格障碍相关内容。
6. 必须原创，不要照搬检索材料里的现成题目。`;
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
