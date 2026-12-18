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
  description: "从 6 样物品里选 3 样，看看你面对未知和日常压力时的优先级、资源与隐藏成本。",
  disclaimer: PSYCHOLOGY_TEST_DISCLAIMER,
  questions: [
    {
      id: "items",
      text: "你独自漂流到一座荒岛，岛上允许你带 5 样东西，但你只能从以下选项中选择 3 样。你会选哪三样？",
      pick: 3,
      options: [
        {
          id: "knife",
          label: "一把瑞士军刀",
          interpretation: "你面对不确定时，第一反应是“先找工具、先解决具体问题”。这让你在混乱里显得可靠，但也容易在还没照顾好自己的情绪时，就把所有责任接到手里。",
          daily_life: "家里突然停水停电、周末临时改行程，你往往是那个先找办法、列清单的人；别人慌的时候，你反而会异常冷静。",
          daily_work: "会上突然追加需求，你会先问清截止时间和关键标准，再把任务拆成步骤；同事觉得你靠谱，但你也可能默默背走太多事。",
          suggestion: "下一次接到临时任务，先花两分钟分清：必须现在做、可以晚点做、其实可以不做。",
          emoji: "🔪",
        },
        {
          id: "notebook",
          label: "一本空白笔记本和笔",
          interpretation: "你需要通过整理和表达来安放内心。独处对你不是孤单，而是把零散感受重新命名、把混乱理出头绪的过程；代价是有时会把想法反复咀嚼太久。",
          daily_life: "通勤、睡前或一个人吃饭时，你常在心里复盘今天发生的事；情绪上来时不一定立刻找人，而是先写下来或想清楚。",
          daily_work: "讨论结束后你习惯把重点记成文字，也容易反复回看自己发过的话；这种复盘能提升质量，但别让一次小失误变成整晚的反刍。",
          suggestion: "今晚留十分钟，把脑中的担心写成三行：事实是什么、我的解读是什么、明天能做的一小步是什么。",
          emoji: "📓",
        },
        {
          id: "lighter",
          label: "一个打火机",
          interpretation: "你看重掌控感和行动力，喜欢在局面变冷之前先把火点起来。它能帮你在关键时刻拍板，但太习惯掌控时，身边人可能会觉得自己的空间变小了。",
          daily_life: "朋友聚餐、家庭出游或临时做决定时，你常自然成为那个说“就这么定”的人；效率很高，但偶尔会先于别人一步做好安排。",
          daily_work: "项目卡住时你倾向于先推进、再调整，适合救火和开场；如果每件事都亲自控场，会累，也可能让团队成员少了参与感。",
          suggestion: "下次想立刻拍板前，先多问一句「你更想怎么做」，再一起定。",
          emoji: "🔥",
        },
        {
          id: "mirror",
          label: "一面镜子",
          interpretation: "你很在意自己呈现出来的样子，也有很强的自我观察力。这让你愿意修正细节、维持体面；但压力大时，容易把“别人怎么看我”放大成对自己的审判。",
          daily_life: "出门前、发完消息或朋友圈后，你会回看自己的措辞和表现；你希望被看见，也希望自己值得被喜欢。",
          daily_work: "汇报、发邮件或交作品前，你会反复检查细节，质量意识很强；留意别把一次反馈当成对整个人的评价。",
          suggestion: "下次发出一条让你纠结的消息前，给检查设一个六十秒上限，时间到就发出去。",
          emoji: "🪞",
        },
        {
          id: "noodles",
          label: "一箱泡面",
          interpretation: "你相信先照顾好基本的需要，才有力气面对更大的问题。你懂得及时给自己补充能量；压力大时也容易用即时的舒服来压住更深的疲惫。",
          daily_life: "忙完一天，一顿热饭、甜食或刷一会儿手机常是你最低成本的安慰；你知道怎样让自己先缓过来。",
          daily_work: "连续开会或加班后，你会想先找点舒服的东西续命；与其责怪自己不自律，不如把恢复拆成十分钟的小休息。",
          suggestion: "下次想靠零食或短视频扛过去时，先喝杯水、离开屏幕走三分钟，再决定要不要继续。",
          emoji: "🍜",
        },
        {
          id: "parrot",
          label: "一只会说话的鹦鹉",
          interpretation: "你需要连接感，也习惯通过对话来理解自己。有人回应时你恢复得很快；独处太久则容易放大心里的小声音，需要学会分辨“需要陪伴”和“害怕安静”。",
          daily_life: "开心或委屈时，你很想想找个人说说；周末没人约时会觉得空，和朋友聊一会儿通常就能重新有电。",
          daily_work: "遇到难缠的任务，你常靠和同事讨论、吐槽来理清思路；同时也要为自己留一点不被打扰的专注时间。",
          suggestion: "这周约一次「不用解决问题、只听你说」的聊天，也给自己留半小时不回复消息的独处时间。",
          emoji: "🦜",
        },
      ],
    },
  ],
  combos: [
    {
      ids: ["knife", "lighter", "noodles"],
      title: "先稳住现场组",
      note: "你面对混乱时会先抓行动和即时补给，把局面稳住再说。工作里容易成为救火的人，生活里也常先照顾大家的实际需要；要留意别总是等撑不住才休息。",
      daily_life: "旅行改签、家里临时来客时，你往往先订方案、找吃的、让大家别慌。",
      daily_work: "突发需求下来时你常先顶上，再慢慢整理自己的感受。",
      suggestion: "这周主动给自己留一个不救火的晚上，提前告诉别人那段时间你不处理临时任务。",
    },
    {
      ids: ["notebook", "mirror", "parrot"],
      title: "边感受边确认组",
      note: "你既需要向内整理，也在意关系和外界反馈。日常里可能会在“我想说清楚”和“我怕说错”之间来回；给自己一点时间，也找一个能真实回应你的人。",
      daily_life: "发完一条消息会想很久，和朋友聊完又会在心里复盘自己说得好不好。",
      daily_work: "写方案时细节很到位，但容易因为担心评价而反复修改。",
      suggestion: "选一个信任的人，把最近一件反复回想的小事说出来，只讨论感受，不急着找结论。",
    },
  ],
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

function cleanSceneText(value, max) {
  if (Array.isArray(value)) {
    return cleanText(value.map((item) => cleanText(item, max)).filter(Boolean).join("；"), max);
  }
  return cleanText(value, max);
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
    const interpretation = cleanText(item?.interpretation, 300);
    if (!label || !interpretation) continue;
    const dailyLife = cleanSceneText(item?.daily_life ?? item?.dailyLife ?? item?.life_scene ?? item?.life, 180);
    const dailyWork = cleanSceneText(item?.daily_work ?? item?.dailyWork ?? item?.work_scene ?? item?.work, 180);
    const suggestion = cleanSceneText(item?.suggestion ?? item?.advice ?? item?.small_step, 120);
    let id = String(item?.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24);
    if (!id || optionMap.has(id)) id = `o${options.length + 1}`;
    while (optionMap.has(id)) id = `o${options.length + 1}_${optionMap.size}`;
    optionMap.set(id, true);
    options.push({
      id,
      label,
      interpretation,
      ...(dailyLife ? { daily_life: dailyLife } : {}),
      ...(dailyWork ? { daily_work: dailyWork } : {}),
      ...(suggestion ? { suggestion } : {}),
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
      .map((item) => {
        const dailyLife = cleanSceneText(item?.daily_life ?? item?.dailyLife ?? item?.life_scene, 180);
        const dailyWork = cleanSceneText(item?.daily_work ?? item?.dailyWork ?? item?.work_scene, 180);
        const suggestion = cleanSceneText(item?.suggestion ?? item?.advice, 120);
        return {
          ids: item.ids.map((optId) => String(optId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)),
          title: cleanText(item.title, 24),
          note: cleanText(item.note, 220),
          ...(dailyLife ? { daily_life: dailyLife } : {}),
          ...(dailyWork ? { daily_work: dailyWork } : {}),
          ...(suggestion ? { suggestion } : {}),
        };
      })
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

export function buildGeneratedTestPrompt(topic, webAnswer = "") {
  return `用户想做一份关于「${topic}」的趣味心理自评测试，可能涉及工作、生活、关系或自我状态。这次希望是非标准化趣味题：不给符合/不符合量表，而是用一个有画面感的小场景，让用户做选择。题型可以从下面两种里选一种最适合用户主题的：

- 组合选择：给出 4-8 个具体选项，让用户选 1-4 项。
- 情境二选一/四选一：给出一个两难、三难或四难情境，让用户选一个最想采取的行动。

出题前先在内部把握三点：
1. 场景要落在每个人生活/工作里反复发生的具体时刻，而不是抽象概念。可以从这些常见切片里选与主题最贴近的：工作群临时被 @、周一打开电脑、开会被打断、周五下班前加需求、汇报前改到最后一版、下班后要不要回消息、同事甩来临时任务、通勤路上刷手机、周末被临时约、朋友迟到或爽约、家庭聚餐被追问、和伴侣分配家务、房租/绩效/体检前的担心、睡前复盘白天说错的话、一个人吃饭时的情绪等。题目要具体到用户会想「这说的就是我上周」。
2. 选项必须是真实的人会做出的不同反应或选择，可以是具体动作、物品或应对方式；不要有明显「正确答案」和「糟糕答案」，每个选择都要能理解、有合理性和代价。
3. 解析要同时回答「这说明了什么」和「它在我每天的生活和工作里长什么样」。不要只贴「你是XX型人格」的标签；用「可能 / 在…时你更容易…」这类有边界的表达，解释背后的心理需要、思维习惯或保护机制，并说清资源与隐藏成本。

联网检索到的相关视角（只作为选题和框架灵感，不能照抄题目，不能引用其中的诊断结论，也不要声称这些来源得出了某个确定结论）：
${webAnswer ? webAnswer.slice(0, 2400) : "（本轮没有检索到可用材料，请基于通用心理学常识原创）"}

请为用户生成一份原创趣味非标测试，严格输出简体中文 JSON：
{"title":"测试标题（20字内，轻松有画面感）","category":"工作|情感|社交|自我觉察|生活","tagline":"一句副标题（20字内）","minutes":2,"description":"这段测试想帮用户看见什么（60字内）","type":"combo|choice","question":{"text":"一个有具体时间/地点/触发事件的微场景题（90字内）","pick":3,"options":[{"id":"a","label":"具体到能想象出动作或选择的选项（14字内）","interpretation":"核心解析（110-180字）：这个选择背后的心理需要、思维习惯或保护机制；解释为什么会这样，而不是只贴标签；同时看见资源和可能的代价","daily_life":"日常生活里常见的样子（70-120字）：具体到周末、家人、朋友、独处、消费、作息等常见场景，说明这个特质在日常里怎样出现","daily_work":"工作/学习里常见的样子（70-120字）：具体到开会、汇报、协作、截止日期、临时任务、消息回复、学习任务等场景，说明会怎么反应、别人可能怎么感受到","suggestion":"一个最近一周可以尝试的小动作（40-80字），具体、温和、可执行","emoji":"一个 emoji"},{"id":"b",...}]},"combos":[{"ids":["a","b","c"],"title":"组合名（10字内）","note":"组合解析（100-160字）：这些选择放在一起形成什么主题，如何在工作和生活里反复出现，怎么理解自己","daily_life":"这个组合在生活里常见的样子（70-110字）","daily_work":"这个组合在工作/学习里常见的样子（70-110字）","suggestion":"一个具体的小尝试（40-80字）"}]}

要求：
1. type 说明：combo 表示选 pick 项（一般 4-8 个选项）；choice 表示单选（pick 为 1，一般 2-4 个选项）。
2. 每个选项的 interpretation、daily_life、daily_work、suggestion 都必须填写，且四个字段各有分工：interpretation 讲机制，daily_life 讲生活切片，daily_work 讲工作/学习切片，suggestion 给可执行的小动作。不同选项之间要有区分度，不能换词重复。
3. 解析要结合中国人常见的日常语境（如微信工作群、临时加班、通勤、家庭聚餐、和同事协作、朋友爽约、周末安排等），但不要刻板化，允许不同生活方式。
4. 语气像朋友聊生活观察，自然、具体、有温度；避免术语堆砌、说教、空泛夸奖和绝对化判断；不贴病理标签、不比较优劣、不制造焦虑。
5. combos 仅用于 combo 题型，最多 3 个有代表性的特定组合解读；choice 题型留空数组。combos 的 ids 必须是实际选项 id。
6. 结果用于照见自我、接纳自我和提升自我，不做诊断、不提供用药或治疗建议，不生成临床量表或人格障碍相关内容。
7. 必须原创，不要照搬检索材料里的现成题目；不要输出 Markdown 代码块或 JSON 以外的文字。`;
}

export async function generatePsychologyTest({ topic = "" } = {}) {
  const cleanTopic = cleanText(topic, 120);
  if (!cleanTopic) throw new Error("先说说你想测什么");
  let webAnswer = "";
  let references = [];
  try {
    const search = await invokeKimiWebSearch({
      query: `${cleanTopic} 心理学 日常场景 工作 生活 人际 反应 视角`,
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
      systemPrompt: "你是心理搭子的趣味测试设计师，擅长把工作与生活里反复出现的小场景，变成轻松、有画面感又有洞察的自评题。你懂日常心理学，但不说术语、不做诊断、不贴病理标签、不生成临床量表；解析要结合具体生活和工作场景，既看见资源也说明代价与适用条件，并给一个最近一周能试的小动作。输出严格 JSON。",
      prompt: buildGeneratedTestPrompt(cleanTopic, webAnswer),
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
