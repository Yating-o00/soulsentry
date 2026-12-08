// 育儿搭子识别与本地数据整理：
// 只在明确的育儿 / 儿童生长发育语境下启用成长曲线、成长档案与专业指导，
// 避免把普通「孩子」相关搭子误判成育儿搭子。

const PARENTING_TERMS = /(育儿|养育|宝宝|婴儿|幼儿|儿童|孩子|亲子|生长发育|身高体重|辅食|喂养|早教|儿科|托育|幼儿园|parenting|baby|toddler|infant|child|pediatric)/i;
const PARENTING_STRONG_TERMS = /(育儿|养育|宝宝|婴儿|幼儿|儿童|亲子|生长发育|身高体重|辅食|喂养|早教|儿科|parenting|baby|toddler|infant|pediatric)/i;

export function isParentingBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  // 教陪/作业陪学是学龄儿童学习场景，不应被塞入婴幼儿成长曲线。
  if (buddy.id === "tutor" || /(教陪|陪学|作业辅导)/.test(String(buddy.name || ""))) return false;
  const home = buddy.home && typeof buddy.home === "object" ? buddy.home : {};
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules : []).flatMap((module) => [
      module?.label,
      module?.hint,
      module?.instructions,
    ]),
    home.title,
    home.subtitle,
    home.focus,
    ...(Array.isArray(home.scenarios) ? home.scenarios.flatMap((item) => [item?.title, item?.goal, item?.prompt]) : []),
    ...(Array.isArray(home.quick_actions) ? home.quick_actions.flatMap((item) => [item?.label, item?.prompt]) : []),
    ...(Array.isArray(home.checklist) ? home.checklist : []),
    ...(Array.isArray(buddy.plan?.lines) ? buddy.plan.lines : []),
  ].filter(Boolean).join(" ");
  if (!PARENTING_TERMS.test(corpus)) return false;
  // 「孩子」单独出现时可能是老师/教练等语境，需要至少一个更强的育儿词；
  // 名称里直接带育儿词时也直接认可。
  return PARENTING_STRONG_TERMS.test(corpus) || /育儿|宝宝|孩子/.test(String(buddy.name || ""));
}

export function ageInMonths(birthDate) {
  const text = String(birthDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const birth = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let months = (now.getUTCFullYear() - birth.getUTCFullYear()) * 12 + (now.getUTCMonth() - birth.getUTCMonth());
  if (now.getUTCDate() < birth.getUTCDate()) months -= 1;
  return months >= 0 ? months : null;
}

export function ageLabel(birthDate) {
  const months = ageInMonths(birthDate);
  if (months == null) return "";
  if (months < 12) return `${months} 个月`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest > 0 ? `${years} 岁${rest} 个月` : `${years} 岁`;
}

export function formatGender(gender) {
  return gender === "male" ? "男孩" : gender === "female" ? "女孩" : gender === "other" ? "其他" : "";
}

/** 把身高/体重记录按日期升序整理，去掉无效值。 */
export function normalizeGrowthRecords(records) {
  return (Array.isArray(records) ? records : [])
    .map((record) => ({
      id: String(record?.id || "").slice(0, 40),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(record?.date || "")) ? String(record.date) : "",
      height_cm: Number(record?.height_cm) > 0 ? Math.round(Number(record.height_cm) * 10) / 10 : null,
      weight_kg: Number(record?.weight_kg) > 0 ? Math.round(Number(record.weight_kg) * 10) / 10 : null,
      note: String(record?.note || "").slice(0, 120),
      created_at: String(record?.created_at || "").slice(0, 40),
    }))
    .filter((record) => record.date && (record.height_cm || record.weight_kg))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-200);
}

export function latestGrowth(records) {
  const list = normalizeGrowthRecords(records);
  for (let index = list.length - 1; index >= 0; index -= 1) {
    if (list[index].height_cm || list[index].weight_kg) return list[index];
  }
  return null;
}

/** 生成用于迷你折线图的数据；一个点也会返回，让家长录入后立刻看到。 */
export function buildGrowthSeries(records, key) {
  const points = normalizeGrowthRecords(records)
    .filter((record) => Number(record[key]) > 0)
    .map((record) => ({ date: record.date, value: Number(record[key]) }));
  if (points.length === 0) return null;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (points.length === 1) {
    const single = { ...points[0], x: 150, y: 48 };
    return { points: [single], path: "", min, max, latest: single, first: single, single: true };
  }
  const pad = Math.max(0.5, (max - min) * 0.15);
  const low = min - pad;
  const high = max + pad;
  const span = high - low || 1;
  const width = 300;
  // 与 MiniChart 的 viewBox 0 0 300 80 保持一致，避免曲线被裁掉。
  const height = 80;
  const step = width / (points.length - 1);
  const plotted = points.map((point, index) => ({
    ...point,
    x: Math.round(index * step * 10) / 10,
    y: Math.round((height - ((point.value - low) / span) * height) * 10) / 10,
  }));
  const path = plotted.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
  return { points: plotted, path, min, max, latest: plotted[plotted.length - 1], first: plotted[0], single: false };
}

export function startOfWeekKey(date = new Date()) {
  const d = new Date(date.getTime());
  const day = (d.getDay() + 6) % 7; // 周一为一周开始
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
}

export function isWeeklyPlanStale(plan) {
  const generated = plan?.generated_at ? Date.parse(plan.generated_at) : NaN;
  if (!Number.isFinite(generated)) return true;
  return Date.now() - generated > 7 * 24 * 3600 * 1000;
}

export const PARENTING_REFERENCE_FALLBACKS = [
  { title: "WHO Child Growth Standards", url: "https://www.who.int/tools/child-growth-standards", org: "世界卫生组织（WHO）" },
  { title: "中国居民膳食指南（2022）", url: "http://dg.cnsoc.org/", org: "中国营养学会" },
  { title: "中国 0-6 岁儿童健康管理服务规范", url: "http://www.nhc.gov.cn/", org: "国家卫生健康委" },
  { title: "HealthyChildren.org", url: "https://www.healthychildren.org/", org: "美国儿科学会（AAP）" },
];
