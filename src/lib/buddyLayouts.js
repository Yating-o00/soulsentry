// 搭子智能功能结果的动态布局决策器：
// 不依赖单一 artifact.layout 字段，而是根据内容结构、领域关键词和 feature 元信息
// 共同推断最适合的排版。新增领域时只需要在这里增加识别规则，不必改动渲染组件。

export const LAYOUTS = {
  guide: "guide",       // 通用方案：头图 + 卡片/列表 + 步骤 + 提醒
  cards: "cards",       // 横向卡片：菜单、选项、训练计划
  list: "list",         // 整行横条：逐项展开
  law: "law",           // 法条与案例：条文 → 效力 → 案例 → 来源
  paper: "paper",       // 论文/文献：摘要 → 问题 → 方法 → 结论 → 引用
  study: "study",       // 学习/备考：知识点 → 例题 → 易错点 → 步骤
  language: "language", // 口语练习：双语表达 + 反馈
  checklist: "checklist", // 以可勾选清单为主
  timeline: "timeline", // 时间线/流程
  comparison: "comparison", // 对比/对照表
};

const SOURCE_SEARCH_HOST_RE = /(^|\.)(baidu|bing|google|sogou|so|sm|duckduckgo|yahoo|yandex)\.(com|cn|net|com\.cn)$/i;
const SOURCE_GENERIC_PATH_RE = /^\/(?:$|(?:index|home|default|search|results?|list|category|categories|channel|tags?|topics?)(?:[/.?#]|$))/i;
const SOURCE_BARE_TOPIC_RE = /^(?:case|cases|law|laws|statute|statutes|judgment|judgments|document|documents|doc|docs|wenshu|news|zixun|fabu|article|articles|content|detail|channel|column|topic|topics|list|index)$/i;

/**
 * 来源链接是否指向具体内容（案例/条文详情页）。
 * 与后端 isTraceableReferenceUrl 保持一致：首页、栏目页、搜索结果页不展示为可点击来源，
 * 避免用户点进去还要在数据库里再检索一次。旧结果也会经过这里过滤。
 */
export function isTraceableSourceUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol)) return false;
    if (SOURCE_SEARCH_HOST_RE.test(url.hostname.toLowerCase())) return false;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (SOURCE_GENERIC_PATH_RE.test(path)) return false;
    if (path === "/s") return false;
    const segments = path.split("/").filter(Boolean);
    const hasIdQuery = /[?&](?:id|docid|doc_id|contentid|articleid|lawid|caseid|caseno|judgementid|judgmentid|documentid|recordid|detail|target)=/i.test(url.search);
    if (segments.length === 1 && SOURCE_BARE_TOPIC_RE.test(segments[0]) && !hasIdQuery) return false;
    let score = path === "/" ? 0 : 2;
    score += Math.min(segments.length, 3);
    if (/\d{3,}/.test(`${path}${url.search}`)) score += 1;
    if (/\.(?:s?html?|aspx?|jsp|php)$/i.test(path)) score += 1;
    if (/(?:detail|article|content|case|judgment|doc|document|view|show|info|law|statute|wenshu)/i.test(path)) score += 1;
    if (hasIdQuery) score += 1;
    return score >= 2;
  } catch {
    return false;
  }
}

const LAW_KEYWORDS = /法条|法律|法规|条例|司法解释|判例|案例|裁判|诉讼|合同|劳动|侵权|刑法|民法|行政法|知识产权|合规|律师|legal|law|statute|case law/i;
const PAPER_KEYWORDS = /论文|文献|研究|综述|摘要|方法|结论|引用|abstract|method|conclusion|reference|paper|thesis/i;
const STUDY_KEYWORDS = /学习|知识点|考点|例题|错题|题目|解析|备考|考试|费曼|记忆|理解|study|exam|quiz|knowledge/i;
const TIMELINE_KEYWORDS = /时间线|流程|阶段|步骤|日程|计划表|timeline|process|schedule|stage/i;
const COMPARISON_KEYWORDS = /对比|比较|对照|优劣|方案|选型|vs|versus|comparison|compare/i;

function matches(text, regex) {
  return regex.test(String(text || ""));
}

function joinArtifactText(artifact) {
  const parts = [
    artifact?.title,
    artifact?.subtitle,
    ...(Array.isArray(artifact?.cards) ? artifact.cards.map((c) => `${c.title} ${c.subtitle} ${c.kind} ${c.body}`) : []),
    ...(Array.isArray(artifact?.steps) ? artifact.steps.map((s) => `${s.title} ${s.detail}`) : []),
    ...(Array.isArray(artifact?.tips) ? artifact.tips : []),
    ...(Array.isArray(artifact?.badges) ? artifact.badges : []),
  ];
  return parts.filter(Boolean).join(" ");
}

function hasKind(artifact, kinds) {
  const set = new Set(kinds);
  return (Array.isArray(artifact?.cards) ? artifact.cards : []).some((card) => set.has(String(card?.kind || "").trim()));
}

function hasField(artifact, fields) {
  if (!artifact || typeof artifact !== "object") return false;
  return fields.some((field) => artifact[field] != null);
}

function lawSignals(artifact) {
  const text = joinArtifactText(artifact);
  if (hasKind(artifact, ["法条", "案例", "同类案例", "司法解释"])) return true;
  if ((Array.isArray(artifact?.cards) ? artifact.cards : []).some((card) => card?.status)) return true;
  if (matches(text, LAW_KEYWORDS)) return true;
  return false;
}

function paperSignals(artifact) {
  const text = joinArtifactText(artifact);
  if (hasKind(artifact, ["论文", "文献", "研究"])) return true;
  if (hasField(artifact, ["abstract", "method", "conclusion", "references", "doi", "journal", "authors"])) return true;
  if (matches(text, PAPER_KEYWORDS)) return true;
  return false;
}

function studySignals(artifact) {
  const text = joinArtifactText(artifact);
  if (hasKind(artifact, ["知识点", "例题", "考点", "错题", "真题"])) return true;
  if (hasField(artifact, ["knowledge_points", "exercises", "common_mistakes", "key_points"])) return true;
  if (matches(text, STUDY_KEYWORDS)) return true;
  return false;
}

function languageSignals(artifact, featureMeta = {}) {
  if (featureMeta?.mode === "language") return true;
  if (Array.isArray(artifact?.phrases) && artifact.phrases.length > 0) return true;
  if (artifact?.feedback && typeof artifact.feedback === "object") return true;
  return false;
}

function listSignals(artifact) {
  if (artifact?.layout === "list") return true;
  const cards = Array.isArray(artifact?.cards) ? artifact.cards : [];
  if (cards.length >= 3 && cards.every((card) => String(card?.detail || "").length > 60)) return true;
  return false;
}

function checklistSignals(artifact) {
  const steps = Array.isArray(artifact?.steps) ? artifact.steps : [];
  if (steps.length >= 4 && steps.every((step) => step?.title && !step?.action?.url)) return true;
  return false;
}

function timelineSignals(artifact) {
  if (hasField(artifact, ["timeline", "events"])) return true;
  if (hasKind(artifact, ["阶段", "时间线", "流程", "日程"])) return true;
  if (matches(joinArtifactText(artifact), TIMELINE_KEYWORDS)) return true;
  return false;
}

function comparisonSignals(artifact) {
  if (hasField(artifact, ["comparisons", "options"])) return true;
  if (hasKind(artifact, ["对比", "方案", "选项"])) return true;
  if (matches(joinArtifactText(artifact), COMPARISON_KEYWORDS)) return true;
  return false;
}

/**
 * 根据 artifact 内容和功能元信息推断最合适的布局。
 * @param {object} artifact - 后端 sanitizeFeatureArtifact 清洗后的结果
 * @param {object} featureMeta - 当前功能模块的元信息：{ mode, label, instructions, hint }
 * @returns {string} 布局键，属于 LAYOUTS
 */
export function inferLayout(artifact, featureMeta = {}) {
  if (!artifact || typeof artifact !== "object") return LAYOUTS.guide;

  if (languageSignals(artifact, featureMeta)) return LAYOUTS.language;
  if (lawSignals(artifact)) return LAYOUTS.law;
  if (paperSignals(artifact)) return LAYOUTS.paper;
  if (studySignals(artifact)) return LAYOUTS.study;
  if (timelineSignals(artifact)) return LAYOUTS.timeline;
  if (comparisonSignals(artifact)) return LAYOUTS.comparison;
  if (checklistSignals(artifact)) return LAYOUTS.checklist;
  if (listSignals(artifact)) return LAYOUTS.list;
  if (artifact?.layout === "cards") return LAYOUTS.cards;

  return LAYOUTS.guide;
}

/**
 * 根据功能元信息推断该功能倾向产出的内容领域，用于前端预处理/占位提示。
 */
export function inferDomain(featureMeta = {}) {
  const corpus = [
    featureMeta?.label,
    featureMeta?.hint,
    featureMeta?.instructions,
    featureMeta?.placeholder,
  ].filter(Boolean).join(" ");
  if (matches(corpus, LAW_KEYWORDS)) return "law";
  if (matches(corpus, PAPER_KEYWORDS)) return "paper";
  if (matches(corpus, STUDY_KEYWORDS)) return "study";
  return "general";
}

/**
 * 布局的元信息：名称、一句话说明、适用场景。
 */
export function layoutMeta(layout) {
  const map = {
    [LAYOUTS.guide]: { label: "方案指导", desc: "结论 + 卡片/步骤 + 提醒，适合大多数可执行建议" },
    [LAYOUTS.cards]: { label: "横向卡片", desc: "菜单、选项、训练计划等可横向滑动的候选" },
    [LAYOUTS.list]: { label: "整行横条", desc: "法条、案例、长条目等整行展示、逐条展开的内容" },
    [LAYOUTS.law]: { label: "法条案例", desc: "条文原文、效力状态、关联案例与来源链接" },
    [LAYOUTS.paper]: { label: "论文文献", desc: "摘要、研究问题、方法、结论与引用" },
    [LAYOUTS.study]: { label: "学习备考", desc: "知识点、例题、易错点与可执行步骤" },
    [LAYOUTS.language]: { label: "口语练习", desc: "双语表达、纠错反馈与跟读" },
    [LAYOUTS.checklist]: { label: "执行清单", desc: "以可勾选步骤为主，强调逐条完成" },
    [LAYOUTS.timeline]: { label: "时间线", desc: "按时间顺序呈现流程或阶段" },
    [LAYOUTS.comparison]: { label: "对比表", desc: "多个方案/对象的多维度对照" },
  };
  return map[layout] || map[LAYOUTS.guide];
}

/**
 * 判断某个 artifact 是否包含某个布局所需的关键字段。
 * 用于组件内决定是否渲染该布局的专属区块。
 */
export function supportsSection(artifact, section) {
  if (!artifact) return false;
  switch (section) {
    case "abstract":
      return Boolean(artifact.abstract);
    case "authors":
      return Array.isArray(artifact.authors) && artifact.authors.length > 0;
    case "journal":
      return Boolean(artifact.journal);
    case "references":
      return Array.isArray(artifact.references) && artifact.references.length > 0;
    case "knowledge_points":
      return Array.isArray(artifact.knowledge_points) && artifact.knowledge_points.length > 0;
    case "exercises":
      return Array.isArray(artifact.exercises) && artifact.exercises.length > 0;
    case "common_mistakes":
      return Array.isArray(artifact.common_mistakes) && artifact.common_mistakes.length > 0;
    case "cases":
      return hasKind(artifact, ["案例", "同类案例"]);
    case "statutes":
      return hasKind(artifact, ["法条", "司法解释"]);
    default:
      return false;
  }
}
