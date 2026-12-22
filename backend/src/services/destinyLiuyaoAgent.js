// 六爻白话解读 Agent：经文由服务端提供，AI 只负责把本卦/变卦、动爻、世应
// 翻译成用户能理解的语言；出处与原文始终由服务端拼装，避免模型编造经文。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { summarizeLiuyaoForPrompt } from "./destinyLiuyao.js";
import { destinyKnowledgePrompt, searchDestinyKnowledge } from "./destinyKnowledge.js";

const DISCLAIMER = "六爻解读属于传统文化与自我反思工具，不构成对具体事件、医疗、法律、投资、婚姻或人身安全的确定性判断。";

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1400) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function toneOf(text) {
  const source = String(text || "");
  const notes = [];
  if (/元亨|亨/.test(source)) notes.push("卦辞里有「亨」，传统上表示局面有通达的可能，但需要条件配合。");
  if (/利贞|贞吉/.test(source)) notes.push("「利贞」提醒守正与持续，比一时快慢更重要。");
  if (/无咎/.test(source)) notes.push("「无咎」不是大吉，而是按现在的做法可以避免明显过失。");
  if (/利涉大川|利有攸往/.test(source)) notes.push("有「利涉大川 / 利有攸往」之意，适合推进重要但需要承担风险的事。");
  if (/勿用|不利|无攸利/.test(source)) notes.push("卦辞出现「勿用 / 不利」，更像是在提醒暂缓或换方式，而不是宣判失败。");
  if (/悔|吝/.test(source)) notes.push("「悔 / 吝」提示有需要修正的地方，越早调整成本越低。");
  if (/凶/.test(source)) notes.push("「凶」在传统文本里是风险提示，不是对现实结果的确定预测。");
  if (notes.length === 0) notes.push("卦辞比较克制，重点在观察局势和守住过程，不必急着求一个绝对答案。");
  return notes;
}

function fallbackReading(cast) {
  const original = cast.original;
  const tone = toneOf(original.text);
  const moving = cast.moving_lines || [];
  const focus = String(cast.question || "").trim().slice(0, 160) || "你这次问的事";
  const sections = [
    {
      title: "先回答你这件事",
      content: `你问的是「${focus}」。这次得到${original.name}${cast.changed ? `，动爻后走向${cast.changed.name}` : "（静卦）"}。卦象能提供的是观察结构和节奏的角度，不能替你确认具体结果或对方的真实想法。先抓住一个重点：${tone[0]} 世爻在第${original.shi_line}爻、应爻在第${original.ying_line}爻，可以先看“自己”和“对方/环境”哪一边更主动。`,
      items: [],
    },
    {
      title: "卦象总览",
      content: `本卦是${original.symbol || ""}${original.name}（${original.palace || ""}${original.element || ""}，${original.palace_info || ""}）。卦辞说：「${original.text}」大象是「${original.image || "—"}」。${cast.changed ? `动爻变化后走向${cast.changed.name}，变卦卦辞是「${cast.changed.text}」。` : "本次没有动爻，是静卦，重点看本卦卦辞与整体结构。"}`,
    },
    {
      title: "全盘解读",
      content: `${tone.join(" ")} 世爻在第${original.shi_line}爻、应爻在第${original.ying_line}爻，世应关系可以用来观察“自己”和“对方/环境”的距离；${original.six_clash ? `本卦为${original.six_clash}，节奏容易快起快落，` : ""}具体判断仍要回到你的真实处境。`,
    },
    {
      title: "动爻提示",
      content: moving.length === 0
        ? "静卦没有动爻，传统上以卦辞和整体卦象为主，说明这件事暂时不宜频繁变招，先把当前结构看清。"
        : moving.map((line) => `${line.position_name}（${line.value_label}）：${line.text}${line.image ? ` 小象：${line.image}` : ""}`).join("\n"),
    },
    {
      title: "关键变量与风险",
      content: "把卦象当作整理变量的工具，而不是结果判决。先分清：哪些条件你能控制，哪些只能等待反馈，哪些必须向对方或专业人士核实。",
      items: [
        "你真正想要的结果和底线是什么",
        "对方/环境最近给出的实际反馈是什么",
        "如果这件事失败，最坏结果你是否能承受",
      ],
    },
    {
      title: "需要现实核实的信息",
      content: "卦象不能替代合同、财务数据、对方明确表态、医生或律师意见。以下信息要回到现实确认，再谈行动。",
      items: [
        "与这件事直接相关的数字、条款或时间节点",
        "对方或合作方的真实意愿与可执行承诺",
        "涉及健康、法律、投资或人身安全时，先咨询对应专业人士",
      ],
    },
  ];
  const actions = moving.length === 0
    ? ["把问题收窄成一件本周可以验证的小事", "先按现有节奏推进，不急着同时改多个方向", "记录一周后的真实反馈，再决定是否调整"]
    : moving.map((line) => `${line.position_name}提示：${line.text.replace(/^[^：]+：/, "").slice(0, 40)}……先把这一爻对应的现实动作做出来，再谈下一步`);
  return {
    title: `六爻 · ${original.name}${cast.changed ? `之${cast.changed.name}` : ""}｜关于「${focus.slice(0, 18)}」`,
    plain_summary: `你问的是「${focus}」。这次卦象主要在提醒你先分清自己能控制的部分和需要观察的部分，再看清节奏和风险，先做一件本周能验证的小事。`,
    summary: `你问的是「${focus}」。这次得到${original.name}${cast.changed ? `，动爻后走向${cast.changed.name}` : "（静卦）"}。${tone[0]} 先把它当作整理问题与节奏的参考，具体结果仍要回到现实反馈。`,
    confidence: "medium",
    sections,
    line_readings: moving.map((line) => ({
      position: line.position,
      position_name: line.position_name,
      text: line.text,
      plain: `${line.text}——这一爻落在「${line.six_relative}」的位置上，提示你把注意力放在${line.six_relative === "官鬼" ? "责任、规则与压力" : line.six_relative === "妻财" ? "资源、成果与投入产出" : line.six_relative === "父母" ? "信息、文书、支持与基础" : line.six_relative === "子孙" ? "表达、创造、放松与解决" : "伙伴、竞争与自我主张"}这一面。`,
      advice: "把这句古文翻译成一个今天能做的具体动作，再观察现实反馈。",
    })),
    actions,
    timing: "传统六爻会结合月建、日辰与旬空看应期；这里不做具体日期预测，建议用一到两周的真实反馈来校准。",
    disclaimer: DISCLAIMER,
    fallback: true,
  };
}

function sanitizeReading(raw, cast) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const moving = cast.moving_lines || [];
  const lineReadings = (Array.isArray(data.line_readings) ? data.line_readings : [])
    .map((item) => {
      const position = Number(item?.position);
      const line = moving.find((candidate) => candidate.position === position);
      if (!line) return null;
      return {
        position,
        position_name: line.position_name,
        text: line.text,
        plain: cleanMultiline(item?.plain, 1000),
        advice: cleanText(item?.advice, 300),
      };
    })
    .filter(Boolean);
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 8)
    .map((section) => ({
      title: cleanText(section?.title, 40),
      content: cleanMultiline(section?.content, 2000),
      items: cleanList(section?.items, 8, 220),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  return {
    title: cleanText(data.title, 60) || `六爻 · ${cast.original.name}${cast.changed ? `之${cast.changed.name}` : ""}`,
    plain_summary: cleanMultiline(data.plain_summary ?? data.easy_read ?? data.plain, 360) || fallbackReading(cast).plain_summary,
    summary: cleanMultiline(data.summary, 900) || `这次得到${cast.original.name}${cast.changed ? `之${cast.changed.name}` : ""}，先把卦辞与现实处境放在一起看。`,
    confidence: ["low", "medium", "high"].includes(data.confidence) ? data.confidence : "medium",
    sections: sections.length > 0 ? sections : fallbackReading(cast).sections,
    line_readings: lineReadings,
    actions: cleanList(data.actions, 10, 240),
    timing: cleanText(data.timing, 500),
    disclaimer: DISCLAIMER,
    sources: cast.sources,
    fallback: false,
  };
}

export async function runLiuyaoInterpret({ cast, question } = {}) {
  if (!cast?.original) throw new Error("缺少六爻卦象");
  const knowledgeEntries = searchDestinyKnowledge(`${question || cast.question || ""} 六爻 世应 六亲 纳甲`, { limit: 4 });
  const prompt = `用户问事：${String(question || cast.question || "没有填写具体问题").slice(0, 800)}

六爻盘面（经文由服务端提供，引用时必须原样使用）：
${summarizeLiuyaoForPrompt(cast)}

知识库参考（只用于解释世应、六亲、纳甲、京房八宫与管辂取象等体系关联，不要改变盘面数据，不要编造经文或书目）：
${destinyKnowledgePrompt(knowledgeEntries)}

请输出严格 JSON 的详细问事解读。用户最关心的是“针对这件事，卦到底在说什么、我接下来怎么做”，不要只做术语科普：
{"title":"解读标题（40字内）","plain_summary":"说人话：用 2-3 句完全不带六爻术语的日常语言，说清这次解卦对用户问题的核心提醒（80-160字）","summary":"250-400 字总体回答：先复述你理解的问题，再给卦象的主要倾向、最关键的风险/机会；用倾向性语言，不下绝对结论","confidence":"low|medium|high","sections":[
{"title":"先回答你这件事","content":"直接回应具体问题：这件事当前的结构、你处在什么位置、最值得注意的一点（300-600字）","items":[]},
{"title":"卦象总览","content":"本卦/变卦、世应、六亲、六神、六冲六合的结构说明；术语第一次出现时用括号解释（300-500字）","items":[]},
{"title":"全盘解读","content":"把卦象翻译成这件事的现实语言：阻力来自哪里、助力在哪里、双方/环境的关系如何（400-700字）","items":[]},
{"title":"动爻解读","content":"逐条解释实际动爻；静卦说明以卦辞为主。每条都要落到这件事的具体含义（400-800字）","items":[]},
{"title":"关键变量与风险","content":"拆出 3-5 个决定这件事走向的变量，说明哪些可控、哪些只能观察（250-450字）","items":["变量一","变量二"]},
{"title":"时间窗口与观察信号","content":"传统应期只作观察窗口，不编造具体日期；写清什么信号出现可以推进、什么信号出现要收手（250-400字）","items":[]},
{"title":"今天、本周、本月可以做什么","content":"把行动落到具体场景，区分今天/本周/本月（300-500字）","items":["具体行动"]},
{"title":"需要现实核实的信息","content":"哪些事实不能从卦象得出，必须去问、去查、去验证（150-300字）","items":[]}
],"line_readings":[{"position":1-6,"plain":"这一爻针对用户问题的白话解释（300-600字）","advice":"这一爻对应的具体行动（120字内）"}],"actions":["5-8 条现实可执行动作"],"timing":"应期与观察窗口的传统说明，不要编造具体日期"}
要求：
0. 专业分析 + 易懂表达：专业分析要落到本卦/变卦、世应、六亲、六神、动爻等具体盘面结构，结合现实问题说明依据；同时用日常语言解释术语，plain_summary 完全不带术语。
1. 只能使用给出的卦辞、爻辞、小象，不得编造或改写经文；
2. 每个术语第一次出现时用括号翻译成日常语言；先讲人话，再讲卦理；
3. 区分“卦象结构”“传统解释”“现实建议”，不要把象征说成事实；
4. 不预测生死、疾病诊断、投资收益、法律结果或婚姻成败；
5. 动爻只解释实际动的那几爻；静卦不要硬造动爻；
6. 详细但不重复：优先写用户问的这件事的场景、变量、时间窗口和可验证动作，语言温和、可执行，避免恐吓和宿命论。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是六爻解卦师，熟悉《周易》卦爻辞、世应、六亲与六神，也了解京房八宫纳甲、世应飞伏与管辂象数占验的关联，但以盘面数据为准。你要同时做到专业分析与通俗易懂：分析要落到具体卦爻结构，表达要日常、清楚、可执行。你的职责是把卦象针对用户问的具体事情做详细、通俗、可行动的解读：先说人话，再引经文，再拆变量、时机、风险和行动。你不编造经文，不做确定性预言，不替代医疗、法律、投资或安全决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 6500,
      fetchTimeout: 50000,
      preferDeepSeek: true,
    });
    return sanitizeReading(result.data, cast);
  } catch (error) {
    console.warn("[destiny/liuyao] 解读降级:", error?.message || error);
    return fallbackReading(cast);
  }
}

export { DISCLAIMER as LIUYAO_READING_DISCLAIMER };
