// 钦天对话：问事 / 流年 / 合盘 / 择吉日四个意图。
// 结构化数据全部由确定性服务生成，AI 只负责把数据组织成对话式回答；
// 每条建议都可以直接落成任务或心签，避免“只说不做”。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { buildDailyAlmanac, buildAuspiciousDates } from "./destinyAlmanac.js";
import { buildAnnualReport, buildCompatibility, buildSimplifiedBazi } from "./destinyBaziSimplified.js";

const INTENTS = {
  ask: { label: "问事", description: "结合今日黄历与你的八字结构，回答一个具体问题" },
  annual: { label: "流年", description: "看某一年的干支主题、五行关系与行动重点" },
  compat: { label: "合盘", description: "对照两个人的日主、日支与五行互补" },
  auspicious: { label: "择吉日", description: "按搬家、结婚、开业等事项筛选传统黄历上的合适日期" },
};
const INTENT_ALIASES = {
  ask: "ask", question: "ask", 问事: "ask", 问答: "ask",
  annual: "annual", year: "annual", 流年: "annual", 年运: "annual",
  compat: "compat", compatibility: "compat", 合盘: "compat", 合婚: "compat",
  auspicious: "auspicious", date: "auspicious", 择吉日: "auspicious", 择日: "auspicious", 吉日: "auspicious",
};
const DISCLAIMER = "钦天对话属于传统文化研究与自我反思工具，不构成对命运、医疗、法律、投资、婚姻或人身安全的确定性判断。";

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1600) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function todayKey() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

export function normalizeQintianIntent(intent) {
  const raw = String(intent || "ask").trim().toLowerCase();
  return INTENT_ALIASES[raw] || "ask";
}

function almanacDigest(almanac) {
  return `${almanac.date} ${almanac.weekday}，${almanac.lunar_date}，${almanac.gan_zhi.year}年${almanac.gan_zhi.month}月${almanac.gan_zhi.day}日；值神${almanac.tian_shen}（${almanac.tian_shen_type}），宜${almanac.yi.slice(0, 6).join("、") || "—"}，忌${almanac.ji.slice(0, 4).join("、") || "—"}；喜神${almanac.directions.xi}、财神${almanac.directions.cai}；三运评分 ${almanac.scores.map((item) => `${item.label}${item.score}`).join(" / ")}。`;
}

function baziDigest(bazi) {
  return `四柱：${bazi.year_pillar} ${bazi.month_pillar} ${bazi.day_pillar} ${bazi.hour_pillar}；日主${bazi.day_master}${bazi.day_master_element}（${bazi.day_master_strength.label}）；五行${bazi.five_elements.map((item) => `${item.element}${item.pct}%`).join("、")}。`;
}

function buildAskData({ birth, targetDate, targetTime }) {
  const almanac = buildDailyAlmanac(targetDate || todayKey());
  let bazi = null;
  try {
    if (birth?.date) bazi = buildSimplifiedBazi({ birth });
  } catch (_error) {
    bazi = null;
  }
  return { almanac, bazi, targetTime };
}

function buildAnnualData({ birth, year }) {
  const targetYear = Number(year) || Number(todayKey().slice(0, 4));
  if (!birth?.date) return { missing: "birth", targetYear };
  return { report: buildAnnualReport({ birth, year: targetYear }), targetYear };
}

function buildCompatData({ birth, partnerBirth }) {
  if (!birth?.date || !partnerBirth?.date) return { missing: "both_birth" };
  return { compatibility: buildCompatibility({ birthA: birth, birthB: partnerBirth }) };
}

function buildAuspiciousData({ event, startDate, days, birth, keyword }) {
  return { auspicious: buildAuspiciousDates({ event, startDate, days, birth, keyword }) };
}

function taskSuggestion(title, description, dueDate, key) {
  return { id: key, type: "task", title: cleanText(title, 80), description: cleanText(description, 220), due_date: dueDate || null };
}

function noteSuggestion(title, content, key) {
  return { id: key, type: "note", title: cleanText(title, 80), content: cleanMultiline(content, 1600) };
}

function buildFallback({ intent, question, data }) {
  if (intent === "ask") {
    const { almanac, bazi } = data;
    const sections = [
      { title: "今日黄历", content: almanacDigest(almanac), items: almanac.scores.map((item) => `${item.label} ${item.score}：${item.note}`) },
    ];
    if (bazi) {
      sections.push({ title: "你的结构", content: baziDigest(bazi), items: [bazi.day_master_personality, ...bazi.day_master_strength.notes] });
    }
    const best = almanac.scores.slice().sort((a, b) => b.score - a.score)[0];
    return {
      title: "先把今天能做的事收拢",
      answer: `${almanac.summary}。${bazi ? `你的日主是${bazi.day_master}${bazi.day_master_element}，${bazi.day_master_strength.label}，更适合先稳住节奏再推进。` : "你还没有填写出生信息，这次先以今日黄历为参照。"}关于「${cleanText(question, 80) || "你问的这件事"}」，传统模型能提供的是观察角度，不是结果承诺：先把问题拆成一件今天能验证的小事，再根据反馈调整。`,
      sections,
      suggestions: [
        taskSuggestion(`把「${cleanText(question, 24) || "今天的问题"}」写成一件可验证的小事`, `今天是${almanac.date}，${best.label}评分${best.score}。先做最小的一步，晚上回看真实反馈。`, `${almanac.date}T21:00:00+08:00`, "ask-task"),
        noteSuggestion("钦天问事记录", `${almanacDigest(almanac)}\n\n问题：${question || "—"}\n\n结论：先做一件可验证的小事，再根据反馈调整。`, "ask-note"),
      ],
      basis: [almanacDigest(almanac), ...(bazi ? [baziDigest(bazi)] : [])],
    };
  }
  if (intent === "annual") {
    if (data.missing) {
      return {
        title: "先补一份出生信息",
        answer: "流年报告需要出生日期与时辰。填写后我会按年柱立春、月柱节气的规则排出四柱，再看目标流年与日主的关系。",
        sections: [],
        suggestions: [noteSuggestion("流年报告待补出生信息", "需要出生日期（公历或农历）与出生时间，才能生成简化四柱与流年关系。", "annual-birth")],
        basis: [],
        missing: "birth",
      };
    }
    const report = data.report;
    return {
      title: `${report.year} ${report.year_gan_zhi} · ${report.ten_god_group}主题`,
      answer: report.summary,
      sections: report.sections,
      suggestions: [
        taskSuggestion(`${report.year} 年在「${report.focus}」上的一个季度目标`, `流年${report.year_gan_zhi}，对日主为${report.ten_god}。把年度主题落成一个可检查的季度目标，不用流年替代现实决策。`, `${report.year}-01-31T21:00:00+08:00`, "annual-goal"),
        noteSuggestion(`${report.year} 流年报告`, `${report.summary}\n\n${report.sections.map((section) => `${section.title}：${section.content}`).join("\n\n")}\n\n建议：${report.advice.join("；")}`, "annual-note"),
      ],
      basis: [`${report.year} 年 ${report.year_gan_zhi}；日主${report.day_master}${report.day_master_element}；流年十神${report.ten_god}（${report.ten_god_group}）`],
      report,
    };
  }
  if (intent === "compat") {
    if (data.missing) {
      return {
        title: "需要两个人的出生信息",
        answer: "合盘要分别排出两个人的四柱，再看日主、日支与五行互补。请把两份出生日期与时辰都填上；如果只知道日期，时间可按 12:00 先看近似盘。",
        sections: [],
        suggestions: [noteSuggestion("合盘待补信息", "需要两个人的出生日期与时辰，才能做简化合盘。", "compat-birth")],
        basis: [],
        missing: "both_birth",
      };
    }
    const compatibility = data.compatibility;
    return {
      title: `${compatibility.people[0].name} × ${compatibility.people[1].name} · ${compatibility.level}`,
      answer: `这份合盘的结构分是 ${compatibility.score}（传统模型下的匹配参考，不是关系判决）。${compatibility.sections[0]?.content || ""}`,
      sections: compatibility.sections,
      suggestions: [
        taskSuggestion("和对方做一次 30 分钟的关系复盘", "按“钱、时间、家务、情绪支持”四项各说一条现状和一条期待，不急着说服对方。", null, "compat-talk"),
        noteSuggestion("合盘观察记录", `${compatibility.sections.map((section) => `${section.title}：${section.content}`).join("\n\n")}\n\n建议：${compatibility.advice.join("；")}`, "compat-note"),
      ],
      basis: compatibility.people.map((person) => `${person.name}：${person.pillars.join(" ")}，日主${person.day_master}${person.day_element}`),
      compatibility,
    };
  }
  const auspicious = data.auspicious;
  const top = auspicious.matches[0];
  const bestSections = [
    {
      title: `${auspicious.event_label} · 未来 ${auspicious.days} 天`,
      content: top ? `最匹配的是 ${top.date}（${top.weekday}，${top.lunar_date}，${top.gan_zhi.day}日，匹配分 ${top.score}）。${top.reasons.join("；")}。` : auspicious.note,
      items: auspicious.matches.slice(0, 5).map((match) => `${match.date} ${match.weekday} · ${match.gan_zhi.day} · ${match.score} 分 · ${match.reasons.join("；")}`),
    },
    { title: "怎么用这份结果", content: auspicious.note, items: ["先按现实条件筛掉不可行的日期，再看传统宜忌", "重要事项仍要确认场地、证件、天气与家人时间", "分数只代表规则匹配度，不代表结果好坏"] },
  ];
  return {
    title: top ? `${auspicious.event_label}：优先看 ${top.date}` : `${auspicious.event_label}：这段时间没有明显匹配日`,
    answer: top ? `${auspicious.event_label}可以优先看 ${top.date}（${top.weekday}，${top.gan_zhi.day}日）。${top.reasons.join("；")}。${auspicious.note}` : auspicious.note,
    sections: bestSections,
    suggestions: top ? [
      taskSuggestion(`确认 ${top.date} 的${auspicious.event_label}安排`, `黄历匹配分 ${top.score}。先确认现实条件（场地/证件/同行人），再决定是否落定。`, `${top.date}T10:00:00+08:00`, "auspicious-task"),
      noteSuggestion(`${auspicious.event_label}候选日`, auspicious.matches.slice(0, 5).map((match) => `${match.date} ${match.weekday} ${match.gan_zhi.day}日 ${match.score}分：${match.reasons.join("；")}`).join("\n"), "auspicious-note"),
    ] : [noteSuggestion(`${auspicious.event_label}择日记录`, auspicious.note, "auspicious-note")],
    basis: [auspicious.note],
    auspicious,
  };
}

function sanitizeAnswer(raw, fallback, intent) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 5)
    .map((section) => ({
      title: cleanText(section?.title, 30),
      content: cleanMultiline(section?.content, 1200),
      items: cleanList(section?.items, 6, 180),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  const suggestions = (Array.isArray(data.suggestions) ? data.suggestions : [])
    .slice(0, 3)
    .map((item, index) => ({
      id: cleanText(item?.id, 40) || `${intent}-${index}`,
      type: item?.type === "note" ? "note" : "task",
      title: cleanText(item?.title, 80),
      description: cleanText(item?.description, 220),
      content: cleanMultiline(item?.content, 1600),
      due_date: /^\d{4}-\d{2}-\d{2}/.test(String(item?.due_date || "")) ? String(item.due_date).slice(0, 30) : null,
    }))
    .filter((item) => item.title);
  return {
    title: cleanText(data.title, 60) || fallback.title,
    answer: cleanMultiline(data.answer, 1800) || fallback.answer,
    sections: sections.length > 0 ? sections : fallback.sections,
    suggestions: suggestions.length > 0 ? suggestions : fallback.suggestions,
    basis: fallback.basis,
    missing: fallback.missing,
  };
}

export async function runQintian({ intent, question, birth, partnerBirth, event, keyword, startDate, days, year, targetDate, targetTime } = {}) {
  const normalizedIntent = normalizeQintianIntent(intent);
  const data = normalizedIntent === "ask" ? buildAskData({ birth, targetDate, targetTime })
    : normalizedIntent === "annual" ? buildAnnualData({ birth, year })
      : normalizedIntent === "compat" ? buildCompatData({ birth, partnerBirth })
        : buildAuspiciousData({ event, keyword, startDate, days, birth });
  const fallback = buildFallback({ intent: normalizedIntent, question, data, targetYear: data.targetYear });
  const intentLabel = INTENTS[normalizedIntent].label;
  if (data.missing) {
    return { intent: normalizedIntent, intent_label: intentLabel, ...fallback, disclaimer: DISCLAIMER, used_ai: false };
  }
  const facts = normalizedIntent === "ask"
    ? `${almanacDigest(data.almanac)}${data.bazi ? `\n${baziDigest(data.bazi)}` : ""}`
    : normalizedIntent === "annual"
      ? `${data.report.summary}\n${data.report.sections.map((section) => `${section.title}：${section.content}`).join("\n")}\n建议：${data.report.advice.join("；")}`
      : normalizedIntent === "compat"
        ? `${data.compatibility.sections.map((section) => `${section.title}：${section.content}`).join("\n")}\n建议：${data.compatibility.advice.join("；")}`
        : `候选日：${data.auspicious.matches.map((match) => `${match.date} ${match.score}分 ${match.reasons.join("；")}`).join("\n") || data.auspicious.note}`;
  const prompt = `意图：${intentLabel}
用户问题：${String(question || "").slice(0, 800) || "（没有额外问题）"}

确定性数据（只可基于这些事实作答，不要补造盘面或日期）：
${facts}

请输出严格 JSON：
{"title":"回答标题（40字内）","answer":"300-600 字的对话式详细回答：先复述你理解的问题，再回应问题，再给传统结构解释，最后落到现实行动；如果是问事，要具体到这件事的变量、时机和可验证动作","sections":[{"title":"先回答你","content":"直接回应问题（250-500字）","items":[]},{"title":"依据","content":"引用上面的确定性数据，术语用括号解释（250-500字）","items":[]},{"title":"关键变量与行动","content":"这件事的可控变量、需要观察的信号、今天/本周能做的动作（250-500字）","items":["具体行动"]}],"suggestions":[{"id":"唯一短id","type":"task|note","title":"可直接创建的约定/心签标题（40字内）","description":"为什么要做、怎么做（120字内）","content":"type=note 时的正文","due_date":"YYYY-MM-DDTHH:mm:ss+08:00 或 null"}]}
要求：
1. 只使用给定数据，不编造具体事件、收入、疾病、婚姻结果或日期；
2. 语言温和、克制、通俗，不用恐吓式表达；
3. 给 1-3 条可以直接落成任务或心签的建议；
4. 明确这是传统文化参考，不替用户做现实决策。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是「钦天对话」助手，熟悉黄历、四柱八字与传统文化边界。你只根据服务端提供的确定性数据回答问题，把术语翻译成日常语言，并给出可执行的小建议；不编造经文、盘面或事件，不做确定性预言，不替代医疗、法律、投资或安全决策。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 4500,
      fetchTimeout: 40000,
      preferDeepSeek: true,
    });
    return { intent: normalizedIntent, intent_label: intentLabel, ...sanitizeAnswer(result.data, fallback, normalizedIntent), disclaimer: DISCLAIMER, used_ai: true };
  } catch (error) {
    console.warn("[destiny/qintian] 回答降级:", error?.message || error);
    return { intent: normalizedIntent, intent_label: intentLabel, ...fallback, disclaimer: DISCLAIMER, used_ai: false };
  }
}

export { DISCLAIMER as QINTIAN_DISCLAIMER, INTENTS as QINTIAN_INTENTS };
