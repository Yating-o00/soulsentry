// 六爻白话解读 Agent：经文由服务端提供，AI 只负责把本卦/变卦、动爻、世应
// 翻译成用户能理解的语言；出处与原文始终由服务端拼装，避免模型编造经文。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { summarizeLiuyaoForPrompt } from "./destinyLiuyao.js";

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
  const sections = [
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
  ];
  const actions = moving.length === 0
    ? ["把问题收窄成一件本周可以验证的小事", "先按现有节奏推进，不急着同时改多个方向", "记录一周后的真实反馈，再决定是否调整"]
    : moving.map((line) => `${line.position_name}提示：${line.text.replace(/^[^：]+：/, "").slice(0, 40)}……先把这一爻对应的现实动作做出来，再谈下一步`);
  return {
    title: `六爻 · ${original.name}${cast.changed ? `之${cast.changed.name}` : ""}`,
    summary: `这次得到${original.name}${cast.changed ? `，动爻后走向${cast.changed.name}` : "（静卦）"}。${tone[0]}`,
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
        plain: cleanMultiline(item?.plain, 600),
        advice: cleanText(item?.advice, 220),
      };
    })
    .filter(Boolean);
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 6)
    .map((section) => ({
      title: cleanText(section?.title, 30),
      content: cleanMultiline(section?.content, 1400),
      items: cleanList(section?.items, 6, 180),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  return {
    title: cleanText(data.title, 50) || `六爻 · ${cast.original.name}${cast.changed ? `之${cast.changed.name}` : ""}`,
    summary: cleanMultiline(data.summary, 500) || `这次得到${cast.original.name}${cast.changed ? `之${cast.changed.name}` : ""}，先把卦辞与现实处境放在一起看。`,
    confidence: ["low", "medium", "high"].includes(data.confidence) ? data.confidence : "medium",
    sections: sections.length > 0 ? sections : fallbackReading(cast).sections,
    line_readings: lineReadings,
    actions: cleanList(data.actions, 6, 180),
    timing: cleanText(data.timing, 300),
    disclaimer: DISCLAIMER,
    sources: cast.sources,
    fallback: false,
  };
}

export async function runLiuyaoInterpret({ cast, question } = {}) {
  if (!cast?.original) throw new Error("缺少六爻卦象");
  const prompt = `用户问事：${String(question || cast.question || "没有填写具体问题").slice(0, 800)}

六爻盘面（经文由服务端提供，引用时必须原样使用）：
${summarizeLiuyaoForPrompt(cast)}

请输出严格 JSON：
{"title":"解读标题（30字内）","summary":"一句话总体判断（160字内，用倾向性语言，不下绝对结论）","confidence":"low|medium|high","sections":[{"title":"卦象总览","content":"本卦/变卦/世应/六亲的结构说明（300字内）"},{"title":"全盘解读","content":"结合用户问题，把卦象翻译成现实语言（400字内）"},{"title":"动爻解读","content":"逐条解释动爻；静卦说明以卦辞为主（500字内）"}],"line_readings":[{"position":1-6,"plain":"这一爻的白话解释（200字内）","advice":"这一爻对应的具体行动（80字内）"}],"actions":["3-5 条今天/本周能做的行动"],"timing":"应期与观察窗口的传统说明，不要编造具体日期"}
要求：
1. 只能使用给出的卦辞、爻辞、小象，不得编造或改写经文；
2. 区分“卦象结构”“传统解释”“现实建议”，不要把象征说成事实；
3. 不预测生死、疾病诊断、投资收益、法律结果或婚姻成败；
4. 动爻只解释实际动的那几爻；静卦不要硬造动爻；
5. 语言通俗、温和、可执行，避免恐吓和宿命论。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是六爻解卦师，熟悉《周易》卦爻辞、世应、六亲与六神。你的职责是把卦象翻译成普通人能理解、能行动的语言，同时明确传统文化边界。你不编造经文，不做确定性预言，不替代医疗、法律、投资或安全决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 4500,
      fetchTimeout: 35000,
      preferDeepSeek: true,
    });
    return sanitizeReading(result.data, cast);
  } catch (error) {
    console.warn("[destiny/liuyao] 解读降级:", error?.message || error);
    return fallbackReading(cast);
  }
}

export { DISCLAIMER as LIUYAO_READING_DISCLAIMER };
