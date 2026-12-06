// 干支历基础：天干地支、五行、十神、藏干与地支刑冲合害。
// 只做确定性数据计算，不在这里做吉凶判断。
export const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
export const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
export const ELEMENTS = ["木", "火", "土", "金", "水"];
export const STEM_ELEMENTS = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"];
export const BRANCH_ELEMENTS = ["水", "土", "木", "木", "土", "火", "火", "土", "金", "金", "土", "水"];
export const BRANCH_ZODIAC = ["鼠", "牛", "虎", "兔", "龙", "蛇", "马", "羊", "猴", "鸡", "狗", "猪"];
export const HIDDEN_STEMS = {
  子: ["癸"],
  丑: ["己", "癸", "辛"],
  寅: ["甲", "丙", "戊"],
  卯: ["乙"],
  辰: ["戊", "乙", "癸"],
  巳: ["丙", "庚", "戊"],
  午: ["丁", "己"],
  未: ["己", "丁", "乙"],
  申: ["庚", "壬", "戊"],
  酉: ["辛"],
  戌: ["戊", "辛", "丁"],
  亥: ["壬", "甲"],
};

export const ELEMENT_GENERATES = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
export const ELEMENT_CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
export const BRANCH_ELEMENT_ORDER = { 水: 0, 木: 1, 火: 2, 土: 3, 金: 4 };

export function stemElement(stem) {
  const index = STEMS.indexOf(stem);
  return index >= 0 ? STEM_ELEMENTS[index] : "";
}

export function branchElement(branch) {
  const index = BRANCHES.indexOf(branch);
  return index >= 0 ? BRANCH_ELEMENTS[index] : "";
}

export function ganZhiFromIndex(index) {
  const normalized = ((index % 60) + 60) % 60;
  return `${STEMS[normalized % 10]}${BRANCHES[normalized % 12]}`;
}

export function ganZhiIndex(ganZhi) {
  const text = String(ganZhi || "");
  const stem = STEMS.indexOf(text[0]);
  const branch = BRANCHES.indexOf(text[1]);
  if (stem < 0 || branch < 0) return -1;
  for (let index = 0; index < 60; index += 1) {
    if (index % 10 === stem && index % 12 === branch) return index;
  }
  return -1;
}

/** 以日主天干看另一个天干的十神。 */
export function tenGod(dayStem, otherStem) {
  const dayIndex = STEMS.indexOf(dayStem);
  const otherIndex = STEMS.indexOf(otherStem);
  if (dayIndex < 0 || otherIndex < 0) return "";
  const dayElement = STEM_ELEMENTS[dayIndex];
  const otherElement = STEM_ELEMENTS[otherIndex];
  const samePolarity = dayIndex % 2 === otherIndex % 2;
  if (otherElement === dayElement) return samePolarity ? "比肩" : "劫财";
  if (ELEMENT_GENERATES[otherElement] === dayElement) return samePolarity ? "偏印" : "正印";
  if (ELEMENT_GENERATES[dayElement] === otherElement) return samePolarity ? "食神" : "伤官";
  if (ELEMENT_CONTROLS[dayElement] === otherElement) return samePolarity ? "偏财" : "正财";
  return samePolarity ? "七杀" : "正官";
}

export function tenGodGroup(tenGodName) {
  if (tenGodName === "比肩" || tenGodName === "劫财") return "比劫";
  if (tenGodName === "食神" || tenGodName === "伤官") return "食伤";
  if (tenGodName === "正财" || tenGodName === "偏财") return "财星";
  if (tenGodName === "正官" || tenGodName === "七杀") return "官杀";
  return "印星";
}

const LIU_HE = ["子丑", "寅亥", "卯戌", "辰酉", "巳申", "午未"];
const SAN_HE = ["申子辰", "亥卯未", "寅午戌", "巳酉丑"];
const LIU_CHONG = ["子午", "丑未", "寅申", "卯酉", "辰戌", "巳亥"];
const LIU_HAI = ["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"];
const SAN_XING = ["寅巳申", "丑戌未", "子卯"];
const SELF_XING = ["辰", "午", "酉", "亥"];

function pairHas(list, a, b) {
  return list.some((pair) => pair.includes(a) && pair.includes(b));
}

export function branchRelation(a, b) {
  const left = String(a || "")[0];
  const right = String(b || "")[0];
  if (!BRANCHES.includes(left) || !BRANCHES.includes(right)) return { type: "", score: 0 };
  if (left === right) {
    if (SELF_XING.includes(left)) return { type: "自刑", score: -4 };
    return { type: "同支", score: 3 };
  }
  if (pairHas(LIU_HE, left, right)) return { type: "六合", score: 16 };
  if (SAN_HE.some((group) => group.includes(left) && group.includes(right))) return { type: "三合", score: 12 };
  if (pairHas(LIU_CHONG, left, right)) return { type: "相冲", score: -18 };
  if (pairHas(LIU_HAI, left, right)) return { type: "相害", score: -9 };
  if (pairHas(SAN_XING, left, right)) return { type: "相刑", score: -11 };
  return { type: "", score: 0 };
}

export { LIU_HE, SAN_HE, LIU_CHONG, LIU_HAI, SAN_XING, SELF_XING };
