// 育儿搭子的循证指导：
// - 只允许引用权威机构来源，拒绝模型编造的链接；
// - 成长食谱/健康指导/急救建议统一清洗与截断；
// - 成长档案的 AI 回应只做温暖、具体的正向反馈，不做诊断。

export const PARENTING_SOURCES = [
  { title: "WHO Child Growth Standards", url: "https://www.who.int/tools/child-growth-standards", org: "世界卫生组织（WHO）" },
  { title: "中国居民膳食指南（2022）", url: "http://dg.cnsoc.org/", org: "中国营养学会" },
  { title: "中国 0-6 岁儿童健康管理服务规范", url: "http://www.nhc.gov.cn/", org: "国家卫生健康委" },
  { title: "CDC Growth Charts", url: "https://www.cdc.gov/growthcharts/", org: "美国疾控中心（CDC）" },
  { title: "HealthyChildren.org", url: "https://www.healthychildren.org/", org: "美国儿科学会（AAP）" },
  { title: "中国疾病预防控制中心", url: "https://www.chinacdc.cn/", org: "中国疾控中心" },
  { title: "中国红十字会应急救护", url: "https://www.redcross.org.cn/", org: "中国红十字会" },
];

const SOURCE_BY_URL = new Map(PARENTING_SOURCES.map((source) => [source.url, source]));

const PARENTING_RE = /(育儿|养育|宝宝|婴儿|幼儿|儿童|孩子|亲子|生长发育|身高体重|辅食|喂养|早教|儿科|托育|幼儿园|parenting|baby|toddler|infant|child|pediatric)/i;
const PARENTING_STRONG_RE = /(育儿|养育|宝宝|婴儿|幼儿|儿童|亲子|生长发育|身高体重|辅食|喂养|早教|儿科|parenting|baby|toddler|infant|pediatric)/i;

export function looksLikeParentingBuddy(customBuddy) {
  if (!customBuddy || typeof customBuddy !== "object") return false;
  const corpus = [
    customBuddy.name,
    customBuddy.slogan,
    customBuddy.description,
    customBuddy.expertise,
    ...(Array.isArray(customBuddy.abilities) ? customBuddy.abilities : []),
    ...(Array.isArray(customBuddy.actions) ? customBuddy.actions : []),
    ...(Array.isArray(customBuddy.modules) ? customBuddy.modules : []).flatMap((module) => [
      module?.label,
      module?.hint,
      module?.instructions,
    ]),
  ].filter(Boolean).join(" ");
  if (!PARENTING_RE.test(corpus)) return false;
  return PARENTING_STRONG_RE.test(corpus) || /育儿|宝宝|孩子/.test(String(customBuddy.name || ""));
}

function cleanText(value, max = 200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function sanitizeParentingReferences(raw) {
  const seen = new Set();
  const picked = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const url = cleanText(item?.url, 300);
    const source = SOURCE_BY_URL.get(url);
    if (!source || seen.has(url)) continue;
    seen.add(url);
    picked.push({ ...source });
    if (picked.length >= 5) break;
  }
  // 至少给出 WHO / 中国营养学会 / 国家卫健委三个权威入口，方便用户自行核对。
  for (const source of PARENTING_SOURCES.slice(0, 3)) {
    if (picked.length >= 5) break;
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    picked.push({ ...source });
  }
  return picked.slice(0, 5);
}

/** 清洗「本周食谱 + 健康指导 + 急救」的结构化结果。 */
export function sanitizeParentingGuidance(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const growth = data.growth && typeof data.growth === "object" ? data.growth : {};
  const recipes = (Array.isArray(data.weekly_recipes) ? data.weekly_recipes : [])
    .slice(0, 7)
    .map((item, index) => ({
      day: cleanText(item?.day, 8) || `第 ${index + 1} 天`,
      breakfast: cleanText(item?.breakfast, 120),
      lunch: cleanText(item?.lunch, 120),
      dinner: cleanText(item?.dinner, 120),
      snack: cleanText(item?.snack, 80),
      note: cleanText(item?.note, 120),
    }))
    .filter((item) => item.breakfast || item.lunch || item.dinner);
  const firstAid = (Array.isArray(data.first_aid) ? data.first_aid : [])
    .slice(0, 5)
    .map((item) => ({
      scenario: cleanText(item?.scenario, 40),
      steps: cleanList(item?.steps, 6, 160),
      call_emergency: item?.call_emergency === true,
    }))
    .filter((item) => item.scenario && item.steps.length > 0);

  // 按需方案：用户问早餐就给早餐，问发烧就给应急处理，不再固定套一周全餐模板。
  const mealPlan = (Array.isArray(data.meal_plan) ? data.meal_plan : [])
    .slice(0, 7)
    .map((item, index) => {
      const items = cleanList(item?.items, 6, 80);
      return {
        day: cleanText(item?.day, 8) || `第 ${index + 1} 天`,
        meal: cleanText(item?.meal, 240) || items.join("；"),
        note: cleanText(item?.note, 120),
        items,
      };
    })
    .filter((item) => item.meal || item.items.length > 0);
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 8)
    .map((item) => ({
      title: cleanText(item?.title, 40),
      content: cleanText(item?.content, 800),
      items: cleanList(item?.items, 8, 160),
    }))
    .filter((item) => item.title && (item.content || item.items.length > 0));
  const emergencyRaw = data.emergency && typeof data.emergency === "object" ? data.emergency : {};
  const emergency = {
    red_flags: cleanList(emergencyRaw.red_flags, 8, 160),
    immediate_steps: cleanList(emergencyRaw.immediate_steps, 10, 160),
    do_not: cleanList(emergencyRaw.do_not, 6, 160),
    call_120: cleanList(emergencyRaw.call_120, 6, 160),
    scenarios: firstAid,
  };
  const hasEmergency = emergency.red_flags.length > 0
    || emergency.immediate_steps.length > 0
    || emergency.do_not.length > 0
    || emergency.call_120.length > 0
    || firstAid.length > 0;
  const kind = ["meal_plan", "emergency", "growth", "nutrition", "other"].includes(data.kind)
    ? data.kind
    : mealPlan.length > 0
      ? "meal_plan"
      : hasEmergency
        ? "emergency"
        : "other";
  return {
    title: cleanText(data.title, 60),
    kind,
    summary: cleanText(data.summary, 400),
    meal_scope: cleanText(data.meal_scope, 30),
    meal_plan: mealPlan,
    sections,
    emergency: hasEmergency ? emergency : null,
    disclaimer: cleanText(data.disclaimer, 300),
    growth: {
      status: cleanText(growth.status, 200),
      highlights: cleanList(growth.highlights, 5, 140),
      watch: cleanList(growth.watch, 5, 140),
    },
    weekly_recipes: recipes,
    nutrition: cleanList(data.nutrition, 6, 160),
    exercise: cleanList(data.exercise, 6, 160),
    other: cleanList(data.other, 6, 160),
    first_aid: firstAid,
    references: sanitizeParentingReferences(data.references),
  };
}

/** 清洗成长档案的 AI 温暖回应。 */
export function sanitizeParentingArchiveReply(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    reply: cleanText(data.reply, 300),
    highlight: cleanText(data.highlight, 100),
    suggestion: cleanText(data.suggestion, 140),
  };
}

/** 让搭子聊天也能接住育儿记录（成长档案 / 最近一次身高体重 / 本周计划）。 */
export function summarizeParentingState(profile) {
  const parenting = profile?.state?.parenting && typeof profile.state.parenting === "object"
    ? profile.state.parenting
    : null;
  if (!parenting) return "";
  const child = parenting.child && typeof parenting.child === "object" ? parenting.child : {};
  const pieces = [];
  if (child.name || child.birth_date) {
    pieces.push(`孩子：${cleanText(child.name, 12) || "未命名"}${child.birth_date ? `（${child.birth_date} 出生）` : ""}`);
  }
  const growth = Array.isArray(parenting.growth) ? parenting.growth : [];
  const latest = [...growth].reverse().find((item) => Number(item?.height_cm) > 0 || Number(item?.weight_kg) > 0);
  if (latest) {
    pieces.push(`最近记录 ${latest.date}：身高 ${latest.height_cm || "?"} cm，体重 ${latest.weight_kg || "?"} kg`);
  }
  const weekly = parenting.weekly && typeof parenting.weekly === "object" ? parenting.weekly : null;
  if (weekly?.generated_at) {
    pieces.push(`本周食谱与健康指导生成于 ${String(weekly.generated_at).slice(0, 10)}`);
  }
  const archive = Array.isArray(parenting.archive) ? parenting.archive : [];
  if (archive.length > 0) {
    const last = [...archive].sort((a, b) => String(b?.date || "").localeCompare(String(a?.date || "")))[0];
    pieces.push(`成长档案 ${archive.length} 条，最近一条 ${String(last?.date || "").slice(0, 10)}「${cleanText(last?.title || last?.text, 30)}」`);
  }
  return pieces.join("；");
}

/** 供 AI 提示词使用的权威来源清单（references 只能从这里选）。 */
export function parentingSourcesPrompt() {
  return PARENTING_SOURCES
    .map((source) => `- ${source.title}（${source.org}）：${source.url}`)
    .join("\n");
}

/** 育儿照片专用视觉提示：只描述可观察的成长细节，不做身份识别或外貌评价。 */
export const PARENTING_PHOTO_SYSTEM_PROMPT = `你是「心栈 SoulSentry」的育儿观察助手。家长上传了一张记录孩子成长的照片，请：
1. 用 2-3 句描述画面里可观察到的成长细节：孩子正在做什么、动作或表情、和谁在一起、环境里有什么线索；
2. 只描述看得见的事实，不猜身份、不评价外貌、不做医学判断；如果画面里没有孩子或看不清，就诚实说明；
3. 提炼一个值得家长看见的积极细节。
只输出 JSON：{"extracted_text":"画面描述","content_type":"note","confidence":0.9,"suggestion":{"title":"成长瞬间","content":"一段温暖的观察","tags":["成长记录"]}}`;
