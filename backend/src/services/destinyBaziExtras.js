// 四柱扩展：纳音、常用神煞、袁天罡称骨、大运与流年。
// 神煞流派与起例不一，本页按常见子平/三命规则整理，显示依据，不做吉凶断言。
import { LunarUtil } from "lunar-javascript";
import { tenGod } from "./destinyGanzhi.js";

const PILLAR_KEYS = ["year", "month", "day", "hour"];
const PILLAR_LABELS = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
const ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

const NAYIN = LunarUtil.NAYIN || {};
const NOBLE = { 甲: ["丑", "未"], 戊: ["丑", "未"], 庚: ["丑", "未"], 乙: ["子", "申"], 己: ["子", "申"], 丙: ["亥", "酉"], 丁: ["亥", "酉"], 壬: ["卯", "巳"], 癸: ["卯", "巳"], 辛: ["午", "寅"] };
const TAIJI = { 甲: ["子", "午"], 乙: ["子", "午"], 丙: ["卯", "酉"], 丁: ["卯", "酉"], 戊: ["辰", "戌", "丑", "未"], 己: ["辰", "戌", "丑", "未"], 庚: ["寅", "亥"], 辛: ["寅", "亥"], 壬: ["巳", "申"], 癸: ["巳", "申"] };
const WENCHANG = { 甲: "巳", 乙: "午", 丙: "申", 丁: "酉", 戊: "申", 己: "酉", 庚: "亥", 辛: "子", 壬: "寅", 癸: "卯" };
const GUOYIN = { 甲: "戌", 乙: "亥", 丙: "丑", 丁: "寅", 戊: "丑", 己: "寅", 庚: "辰", 辛: "巳", 壬: "未", 癸: "申" };
const LU = { 甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳", 己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子" };
const YANGREN = { 甲: "卯", 乙: "辰", 丙: "午", 丁: "未", 戊: "午", 己: "未", 庚: "酉", 辛: "戌", 壬: "子", 癸: "丑" };
const FEIREN = { 甲: "酉", 乙: "戌", 丙: "子", 丁: "丑", 戊: "子", 己: "丑", 庚: "卯", 辛: "辰", 壬: "午", 癸: "未" };
const JINYU = { 甲: "辰", 乙: "巳", 丙: "未", 丁: "申", 戊: "未", 己: "申", 庚: "戌", 辛: "亥", 壬: "丑", 癸: "寅" };
const HONGYAN = { 甲: "午", 乙: "午", 丙: "寅", 丁: "未", 戊: "辰", 己: "辰", 庚: "戌", 辛: "酉", 壬: "子", 癸: "申" };
const TIANDE = { 寅: "丁", 卯: "申", 辰: "壬", 巳: "辛", 午: "亥", 未: "甲", 申: "癸", 酉: "寅", 戌: "丙", 亥: "乙", 子: "巳", 丑: "庚" };
const YUEDE = { 寅: "丙", 午: "丙", 戌: "丙", 申: "壬", 子: "壬", 辰: "壬", 亥: "甲", 卯: "甲", 未: "甲", 巳: "庚", 酉: "庚", 丑: "庚" };
const HONGLUAN = { 子: "卯", 丑: "寅", 寅: "丑", 卯: "子", 辰: "亥", 巳: "戌", 午: "酉", 未: "申", 申: "未", 酉: "午", 戌: "巳", 亥: "辰" };
const TIANXI = { 子: "酉", 丑: "申", 寅: "未", 卯: "午", 辰: "巳", 巳: "辰", 午: "卯", 未: "寅", 申: "丑", 酉: "子", 戌: "亥", 亥: "戌" };
const GUCHEN = { 亥: "寅", 子: "寅", 丑: "寅", 寅: "巳", 卯: "巳", 辰: "巳", 巳: "申", 午: "申", 未: "申", 申: "亥", 酉: "亥", 戌: "亥" };
const GUASU = { 亥: "戌", 子: "戌", 丑: "戌", 寅: "丑", 卯: "丑", 辰: "丑", 巳: "辰", 午: "辰", 未: "辰", 申: "未", 酉: "未", 戌: "未" };
const KUIGANG = new Set(["庚辰", "庚戌", "壬辰", "戊戌"]);
const YINCHA = new Set(["丙子", "丁丑", "戊寅", "辛卯", "壬辰", "癸巳", "丙午", "丁未", "戊申", "辛酉", "壬戌", "癸亥"]);
const SHIE = new Set(["甲辰", "乙巳", "壬申", "丙申", "丁亥", "庚辰", "戊戌", "癸亥", "辛巳", "己丑"]);
const JINSHEN = new Set(["乙丑", "己巳", "癸酉"]);
const TIANCHU = { 甲: "巳", 丙: "巳", 乙: "午", 丁: "午", 戊: "申", 己: "申", 庚: "亥", 辛: "亥", 壬: "寅", 癸: "寅" };
const FUXING = { 甲: ["寅", "子"], 丙: ["寅", "子"], 乙: ["丑", "卯"], 癸: ["丑", "卯"], 戊: ["申"], 己: ["未"], 丁: ["亥"], 庚: ["午"], 辛: ["巳"], 壬: ["辰"] };
const LIUXIA = { 甲: "酉", 乙: "戌", 丙: "未", 丁: "申", 戊: "巳", 己: "午", 庚: "辰", 辛: "卯", 壬: "亥", 癸: "寅" };
const LIUXIU = new Set(["丙午", "丁未", "戊子", "戊午", "己丑", "己未"]);
const SHILING = new Set(["甲辰", "乙亥", "丙辰", "丁酉", "戊午", "庚戌", "庚寅", "辛亥", "壬寅", "癸未"]);
const RIDE = new Set(["甲寅", "丙辰", "戊辰", "庚辰", "壬戌"]);
const RIGUI = new Set(["丁酉", "丁亥", "癸巳", "癸卯"]);
const TIANGUAN = { 甲: "未", 乙: "辰", 丙: "巳", 丁: "酉", 戊: "戌", 己: "卯", 庚: "亥", 辛: "酉", 壬: "寅", 癸: "午" };
const STEM_HE = { 甲: "己", 己: "甲", 乙: "庚", 庚: "乙", 丙: "辛", 辛: "丙", 丁: "壬", 壬: "丁", 戊: "癸", 癸: "戊" };
const BRANCH_HE = { 子: "丑", 丑: "子", 寅: "亥", 亥: "寅", 卯: "戌", 戌: "卯", 辰: "酉", 酉: "辰", 巳: "申", 申: "巳", 午: "未", 未: "午" };
const YUEDE_HE = { 寅: "辛", 午: "辛", 戌: "辛", 申: "丁", 子: "丁", 辰: "丁", 亥: "己", 卯: "己", 未: "己", 巳: "乙", 酉: "乙", 丑: "乙" };
const SI_FEI = { 春: ["庚申", "辛酉"], 夏: ["壬子", "癸亥"], 秋: ["甲寅", "乙卯"], 冬: ["丙午", "丁巳"] };
const RIZUO_CAIKU = new Set(["丁丑", "戊辰", "辛未", "壬戌"]);
const BAZHUAN = new Set(["甲寅", "乙卯", "丁未", "戊戌", "己未", "庚申", "辛酉", "癸丑"]);
const JIUCHOU = new Set(["丁酉", "戊子", "戊午", "己卯", "己酉", "辛卯", "辛酉", "壬子", "壬午"]);
const GULUAN = new Set(["乙巳", "丁巳", "辛亥", "戊申", "甲寅", "壬子", "丙午", "戊午"]);
const BRANCH_OPPOSITE = { 子: "午", 丑: "未", 寅: "申", 卯: "酉", 辰: "戌", 巳: "亥", 午: "子", 未: "丑", 申: "寅", 酉: "卯", 戌: "辰", 亥: "巳" };

/** 四柱神煞目录：当前收录 50 种，按常见子平/三命规则起例。 */
export const BAZI_SHENSHA_CATALOG = [
  "天乙贵人", "太极贵人", "文昌贵人", "国印贵人", "禄神", "羊刃", "飞刃", "金舆", "红艳煞", "天厨贵人",
  "福星贵人", "流霞", "天德贵人", "月德贵人", "天医", "桃花", "华盖", "将星", "驿马", "劫煞",
  "灾煞", "亡神", "红鸾", "天喜", "孤辰", "寡宿", "三奇贵人", "六秀日", "十灵日", "日德",
  "日贵", "魁罡", "阴差阳错", "十恶大败", "金神", "天赦", "天罗", "地网", "空亡", "天官贵人",
  "天德合", "月德合", "四废日", "日坐财库", "八专日", "九丑日", "岁破", "丧门", "吊客", "孤鸾煞",
];

function clean(value, max = 80) {
  return String(value ?? "").trim().slice(0, max);
}

function branchOf(pillar) {
  return String(pillar?.branch ?? pillar?.zhi ?? "").slice(0, 2);
}

function stemOf(pillar) {
  return String(pillar?.stem ?? pillar?.gan ?? "").slice(0, 2);
}

function pillarGanZhi(pillar) {
  return clean(pillar?.gan_zhi ?? `${stemOf(pillar)}${branchOf(pillar)}`, 8);
}

const TRINE_TARGETS = {
  桃花: { 申: "酉", 子: "酉", 辰: "酉", 寅: "卯", 午: "卯", 戌: "卯", 巳: "午", 酉: "午", 丑: "午", 亥: "子", 卯: "子", 未: "子" },
  华盖: { 申: "辰", 子: "辰", 辰: "辰", 寅: "戌", 午: "戌", 戌: "戌", 巳: "丑", 酉: "丑", 丑: "丑", 亥: "未", 卯: "未", 未: "未" },
  将星: { 申: "子", 子: "子", 辰: "子", 寅: "午", 午: "午", 戌: "午", 巳: "酉", 酉: "酉", 丑: "酉", 亥: "卯", 卯: "卯", 未: "卯" },
  驿马: { 申: "寅", 子: "寅", 辰: "寅", 寅: "申", 午: "申", 戌: "申", 巳: "亥", 酉: "亥", 丑: "亥", 亥: "巳", 卯: "巳", 未: "巳" },
  劫煞: { 申: "巳", 子: "巳", 辰: "巳", 寅: "亥", 午: "亥", 戌: "亥", 巳: "寅", 酉: "寅", 丑: "寅", 亥: "申", 卯: "申", 未: "申" },
  灾煞: { 申: "午", 子: "午", 辰: "午", 寅: "子", 午: "子", 戌: "子", 巳: "卯", 酉: "卯", 丑: "卯", 亥: "酉", 卯: "酉", 未: "酉" },
  亡神: { 申: "亥", 子: "亥", 辰: "亥", 寅: "巳", 午: "巳", 戌: "巳", 巳: "申", 酉: "申", 丑: "申", 亥: "寅", 卯: "寅", 未: "寅" },
};

export function naYinOf(ganZhi) {
  return NAYIN[clean(ganZhi, 4)] || "";
}

function seasonOfMonthBranch(branch) {
  if (["寅", "卯", "辰"].includes(branch)) return "春";
  if (["巳", "午", "未"].includes(branch)) return "夏";
  if (["申", "酉", "戌"].includes(branch)) return "秋";
  return "冬";
}

/**
 * 常用四柱神煞。不是「所有流派的所有神煞」，而是把命理搭子会用到的常见项目逐柱列出，
 * 并保留起例依据，方便用户自行核对。
 */
export function buildBaziShensha({ pillars = {}, dayStem = "", yearBranch = "", dayBranch = "", xunKongByPillar = {} } = {}) {
  const byPillar = Object.fromEntries(PILLAR_KEYS.map((key) => [key, []]));
  const items = [];
  const seen = new Set();
  const add = (name, key, basis) => {
    const id = `${name}:${key}`;
    if (seen.has(id) || !byPillar[key]) return;
    seen.add(id);
    const item = { name, pillar: key, pillar_label: PILLAR_LABELS[key], basis };
    byPillar[key].push(item);
    items.push(item);
  };
  const branches = Object.fromEntries(PILLAR_KEYS.map((key) => [key, branchOf(pillars[key])]));
  const stems = Object.fromEntries(PILLAR_KEYS.map((key) => [key, stemOf(pillars[key])]));
  const monthBranch = branches.month;
  const dayGz = `${stems.day}${branches.day}`;
  const targetBranch = (target, name, basis) => {
    for (const key of PILLAR_KEYS) if (branches[key] === target) add(name, key, basis);
  };
  const targetStem = (target, name, basis) => {
    for (const key of PILLAR_KEYS) if (stems[key] === target) add(name, key, basis);
  };

  // 以日干（或年干）起的贵人/禄刃类
  for (const baseStem of [dayStem, stems.year].filter(Boolean)) {
    for (const target of NOBLE[baseStem] || []) targetBranch(target, "天乙贵人", `以${baseStem}干查天乙贵人`);
    if (TIANGUAN[baseStem]) targetBranch(TIANGUAN[baseStem], "天官贵人", `以${baseStem}干查天官贵人`);
  }
  for (const target of TAIJI[dayStem] || []) targetBranch(target, "太极贵人", `以日干${dayStem}查太极贵人`);
  if (WENCHANG[dayStem]) targetBranch(WENCHANG[dayStem], "文昌贵人", `以日干${dayStem}查文昌贵人`);
  if (GUOYIN[dayStem]) targetBranch(GUOYIN[dayStem], "国印贵人", `以日干${dayStem}查国印贵人`);
  if (LU[dayStem]) targetBranch(LU[dayStem], "禄神", `以日干${dayStem}查禄神`);
  if (YANGREN[dayStem]) targetBranch(YANGREN[dayStem], "羊刃", `以日干${dayStem}查羊刃`);
  if (FEIREN[dayStem]) targetBranch(FEIREN[dayStem], "飞刃", `以日干${dayStem}查飞刃`);
  if (JINYU[dayStem]) targetBranch(JINYU[dayStem], "金舆", `以日干${dayStem}查金舆`);
  if (HONGYAN[dayStem]) targetBranch(HONGYAN[dayStem], "红艳煞", `以日干${dayStem}查红艳`);
  if (TIANCHU[dayStem]) targetBranch(TIANCHU[dayStem], "天厨贵人", `以日干${dayStem}查天厨`);
  for (const target of FUXING[dayStem] || []) targetBranch(target, "福星贵人", `以日干${dayStem}查福星`);
  if (LIUXIA[dayStem]) targetBranch(LIUXIA[dayStem], "流霞", `以日干${dayStem}查流霞`);
  // 以月支起的天德/月德/天医及德合
  if (TIANDE[monthBranch]) {
    const target = TIANDE[monthBranch];
    targetStem(target, "天德贵人", `以月支${monthBranch}查天德`);
    targetBranch(target, "天德贵人", `以月支${monthBranch}查天德`);
    if (STEM_HE[target]) targetStem(STEM_HE[target], "天德合", `以月支${monthBranch}查天德合`);
    else if (BRANCH_HE[target]) targetBranch(BRANCH_HE[target], "天德合", `以月支${monthBranch}查天德合`);
  }
  if (YUEDE[monthBranch]) targetStem(YUEDE[monthBranch], "月德贵人", `以月支${monthBranch}查月德`);
  if (YUEDE_HE[monthBranch]) targetStem(YUEDE_HE[monthBranch], "月德合", `以月支${monthBranch}查月德合`);
  const tianyiTarget = ZHI[(ZHI.indexOf(monthBranch) - 1 + 12) % 12];
  if (tianyiTarget) targetBranch(tianyiTarget, "天医", `以月支${monthBranch}查天医`);
  // 以年支（并以日支辅助）起的桃花、华盖、将星、驿马、劫煞、灾煞、亡神
  const bases = [...new Set([yearBranch, dayBranch].filter(Boolean))];
  for (const base of bases) {
    for (const name of ["桃花", "华盖", "将星", "驿马", "劫煞", "灾煞", "亡神"]) {
      const target = TRINE_TARGETS[name]?.[base];
      if (target) targetBranch(target, name, `以${base === yearBranch ? "年支" : "日支"}${base}查${name}`);
    }
  }
  if (HONGLUAN[yearBranch]) targetBranch(HONGLUAN[yearBranch], "红鸾", `以年支${yearBranch}查红鸾`);
  if (TIANXI[yearBranch]) targetBranch(TIANXI[yearBranch], "天喜", `以年支${yearBranch}查天喜`);
  if (GUCHEN[yearBranch]) targetBranch(GUCHEN[yearBranch], "孤辰", `以年支${yearBranch}查孤辰`);
  if (GUASU[yearBranch]) targetBranch(GUASU[yearBranch], "寡宿", `以年支${yearBranch}查寡宿`);
  if (BRANCH_OPPOSITE[yearBranch]) targetBranch(BRANCH_OPPOSITE[yearBranch], "岁破", `以年支${yearBranch}查冲位岁破`);
  const yearIdx = ZHI.indexOf(yearBranch);
  if (yearIdx >= 0) {
    targetBranch(ZHI[(yearIdx + 2) % 12], "丧门", `以年支${yearBranch}查丧门`);
    targetBranch(ZHI[(yearIdx - 2 + 12) % 12], "吊客", `以年支${yearBranch}查吊客`);
  }
  // 日柱/时柱特殊格
  const allStems = new Set(stems ? Object.values(stems) : []);
  if (["甲", "戊", "庚"].every((stem) => allStems.has(stem)) || ["乙", "丙", "丁"].every((stem) => allStems.has(stem)) || ["壬", "癸", "辛"].every((stem) => allStems.has(stem))) {
    add("三奇贵人", "day", "四柱天干见三奇组合");
  }
  if (LIUXIU.has(dayGz)) add("六秀日", "day", `日柱${dayGz}为六秀日`);
  if (SHILING.has(dayGz)) add("十灵日", "day", `日柱${dayGz}为十灵日`);
  if (RIDE.has(dayGz)) add("日德", "day", `日柱${dayGz}为日德`);
  if (RIGUI.has(dayGz)) add("日贵", "day", `日柱${dayGz}为日贵`);
  if (KUIGANG.has(dayGz)) add("魁罡", "day", `日柱${dayGz}为魁罡`);
  if (YINCHA.has(dayGz)) add("阴差阳错", "day", `日柱${dayGz}为阴差阳错`);
  if (SHIE.has(dayGz)) add("十恶大败", "day", `日柱${dayGz}为十恶大败`);
  if (RIZUO_CAIKU.has(dayGz)) add("日坐财库", "day", `日柱${dayGz}为日坐财库`);
  if (BAZHUAN.has(dayGz)) add("八专日", "day", `日柱${dayGz}为八专日`);
  if (JIUCHOU.has(dayGz)) add("九丑日", "day", `日柱${dayGz}为九丑日`);
  if (GULUAN.has(dayGz)) add("孤鸾煞", "day", `日柱${dayGz}为孤鸾日`);
  for (const key of ["day", "hour"]) {
    if (JINSHEN.has(`${stems[key]}${branches[key]}`)) add("金神", key, `${PILLAR_LABELS[key]}${stems[key]}${branches[key]}为金神`);
  }
  const season = seasonOfMonthBranch(monthBranch);
  if ((SI_FEI[season] || []).includes(dayGz)) add("四废日", "day", `${season}季${dayGz}为四废日`);
  const tianshe = { 春: "戊寅", 夏: "甲午", 秋: "戊申", 冬: "甲子" }[season];
  if (tianshe && dayGz === tianshe) add("天赦", "day", `${season}季${dayGz}为天赦`);
  if (["戌", "亥"].includes(branches.day)) add("天罗", "day", `日支${branches.day}落戌亥为天罗`);
  if (["辰", "巳"].includes(branches.day)) add("地网", "day", `日支${branches.day}落辰巳为地网`);
  // 空亡：按各柱旬空逐柱标出
  for (const key of PILLAR_KEYS) {
    const kong = xunKongByPillar[key] || xunKongByPillar.day || "";
    if (kong && kong.includes(branches[key])) add("空亡", key, `${PILLAR_LABELS[key]}落旬空${kong}`);
  }
  return {
    by_pillar: byPillar,
    items,
    count: items.length,
    catalog_size: BAZI_SHENSHA_CATALOG.length,
    catalog: BAZI_SHENSHA_CATALOG,
    note: `已收录 ${BAZI_SHENSHA_CATALOG.length} 种常见神煞，按常见子平/三命规则逐柱列出；不同流派起例与吉凶解释可能不同，请当作结构化参考，不作为吉凶结论。`,
  };
}

const CHENGGU_YEAR = {
  甲子: 1.2, 乙丑: 0.9, 丙寅: 0.6, 丁卯: 0.7, 戊辰: 1.2, 己巳: 0.5, 庚午: 0.9, 辛未: 0.8, 壬申: 0.7, 癸酉: 0.8,
  甲戌: 1.5, 乙亥: 0.9, 丙子: 1.6, 丁丑: 0.8, 戊寅: 0.8, 己卯: 1.9, 庚辰: 1.2, 辛巳: 0.6, 壬午: 0.8, 癸未: 0.7,
  甲申: 0.5, 乙酉: 1.5, 丙戌: 0.6, 丁亥: 1.6, 戊子: 1.5, 己丑: 0.7, 庚寅: 0.9, 辛卯: 1.2, 壬辰: 1.0, 癸巳: 0.7,
  甲午: 1.5, 乙未: 0.6, 丙申: 0.5, 丁酉: 1.4, 戊戌: 1.4, 己亥: 0.9, 庚子: 0.7, 辛丑: 0.7, 壬寅: 0.9, 癸卯: 1.2,
  甲辰: 0.8, 乙巳: 0.7, 丙午: 1.3, 丁未: 0.5, 戊申: 1.4, 己酉: 0.5, 庚戌: 0.9, 辛亥: 1.7, 壬子: 0.5, 癸丑: 0.7,
  甲寅: 1.2, 乙卯: 0.8, 丙辰: 0.8, 丁巳: 0.6, 戊午: 1.9, 己未: 0.6, 庚申: 0.8, 辛酉: 1.6, 壬戌: 1.0, 癸亥: 0.6,
};
const CHENGGU_MONTH = [0.6, 0.7, 1.8, 0.9, 0.5, 1.6, 0.9, 1.5, 1.8, 0.8, 0.9, 0.5];
const CHENGGU_DAY = [0.5, 1.0, 0.8, 1.5, 1.6, 1.5, 0.8, 1.6, 0.8, 1.6, 0.9, 1.7, 0.8, 1.7, 1.0, 0.8, 0.9, 1.8, 0.5, 1.5, 1.0, 0.9, 0.8, 0.9, 1.5, 1.8, 0.7, 0.8, 1.6, 0.6];
const CHENGGU_HOUR = { 子: 0.6, 丑: 0.6, 寅: 0.7, 卯: 1.0, 辰: 0.9, 巳: 1.6, 午: 1.0, 未: 0.8, 申: 0.8, 酉: 0.9, 戌: 0.6, 亥: 0.6 };

function liangQian(value) {
  const totalQian = Math.round((Number(value) || 0) * 10);
  const liang = Math.floor(totalQian / 10);
  const qian = totalQian % 10;
  return { text: `${liang} 两${qian ? ` ${qian} 钱` : ""}`, liang, qian, total_qian: totalQian };
}

function chengguBand(totalQian) {
  if (totalQian < 30) return { key: "early", label: "早年锻炼", summary: "称骨偏轻，传统解释多指早年需要自己摸索、靠行动积累；把注意力放在可重复的小进步上。" };
  if (totalQian < 40) return { key: "steady", label: "稳中积累", summary: "传统解释偏向先劳后稳：靠持续投入、关系和技能逐步积累，不宜急于求成。" };
  if (totalQian < 50) return { key: "balanced", label: "衣食渐足", summary: "传统解释偏向中年渐稳、衣食渐足；真正的变量仍是选择、关系和长期行动。" };
  if (totalQian < 60) return { key: "abundant", label: "福禄渐厚", summary: "传统解释偏向资源与机会较多，也提醒不要因顺境而停止学习和修正。" };
  return { key: "strong", label: "厚重有力", summary: "传统解释偏向承载力强、资源丰厚；越是有力，越需要边界、谦逊和现实核实。" };
}

export function buildChengGu(lunar) {
  if (!lunar) return null;
  const yearGz = lunar.getYearInGanZhi();
  const month = Math.max(1, Math.min(12, Math.abs(lunar.getMonth())));
  const day = Math.max(1, Math.min(30, lunar.getDay()));
  const hourBranch = lunar.getTimeZhi();
  const parts = [
    { key: "year", label: "年", value: CHENGGU_YEAR[yearGz] || 0, detail: yearGz },
    { key: "month", label: "月", value: CHENGGU_MONTH[month - 1] || 0, detail: `${month} 月` },
    { key: "day", label: "日", value: CHENGGU_DAY[day - 1] || 0, detail: `${day} 日` },
    { key: "hour", label: "时", value: CHENGGU_HOUR[hourBranch] || 0, detail: `${hourBranch}时` },
  ];
  const total = parts.reduce((sum, item) => sum + Number(item.value || 0), 0);
  const formatted = liangQian(total);
  return {
    method: "袁天罡称骨",
    year_gan_zhi: yearGz,
    lunar_month: month,
    lunar_day: day,
    hour_branch: hourBranch,
    parts,
    total: Math.round(total * 10) / 10,
    total_text: formatted.text,
    band: chengguBand(formatted.total_qian),
    note: "称骨为民间传统算法，版本较多，仅作文化参考，不是命运、能力或人生价值的判断。",
  };
}

export function buildDaYunDetails(lunar, gender = "female", dayStem = "") {
  if (!lunar) return [];
  try {
    const eightChar = lunar.getEightChar();
    const yun = eightChar.getYun(gender === "male" ? 1 : 0);
    return yun.getDaYun(9)
      .filter((item) => item.getGanZhi())
      .map((item) => {
        const ganZhi = item.getGanZhi();
        const liuNian = item.getLiuNian(10).map((year) => ({
          year: year.getYear(),
          age: year.getAge(),
          gan_zhi: year.getGanZhi(),
          ten_god: tenGod(dayStem || eightChar.getDayGan(), year.getGanZhi()[0]),
          na_yin: naYinOf(year.getGanZhi()),
        }));
        return {
          start_year: item.getStartYear(),
          end_year: item.getEndYear(),
          start_age: item.getStartAge(),
          end_age: item.getEndAge(),
          gan_zhi: ganZhi,
          ten_god: tenGod(dayStem || eightChar.getDayGan(), ganZhi[0]),
          na_yin: naYinOf(ganZhi),
          liu_nian: liuNian,
        };
      });
  } catch (_error) {
    return [];
  }
}

export { NAYIN as BAZI_NAYIN, PILLAR_LABELS as BAZI_PILLAR_LABELS };
