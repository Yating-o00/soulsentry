// 命理搭子识别：只在明确的命理 / 术数语境下启用排盘、流年、奇门与问答中心，
// 避免把普通「心理测试」「星座运势」搭子都误判成命理搭子。
import { shanghaiTodayKey, toShanghaiTimeStr } from "./timeCore.js";
import { isTarotBuddy } from "./tarotBuddy.js";

const DESTINY_TERMS = /(命理|八字|四柱|紫微|斗数|排盘|奇门|遁甲|六壬|梅花|马前课|马钱课|通胜|干支易象|象意|流年|流月|流日|大运|十神|占卜|算命|术数|玄学|星盘|风水|择日|destiny|bazi|ziwei|qimen|liuren|meihua|astrology)/i;
const DESTINY_STRONG_TERMS = /(命理|八字|四柱|紫微|斗数|排盘|奇门|遁甲|六壬|梅花|马前课|马钱课|通胜|干支易象|流年|大运|十神|占卜|术数|玄学|bazi|ziwei|qimen|liuren|meihua)/i;

export function isDestinyBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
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
  if (!DESTINY_TERMS.test(corpus)) return false;
  if (isTarotBuddy(buddy) && !/(命理|八字|四柱|紫微|斗数|排盘|奇门|遁甲|六壬|梅花|马前课|通胜|干支|流年|大运|十神|风水|择日)/i.test(corpus)) return false;
  return DESTINY_STRONG_TERMS.test(corpus) || /命理|八字|紫微|排盘|奇门/.test(String(buddy.name || ""));
}

export function destinyTodayKey() {
  return shanghaiTodayKey(new Date());
}

export function destinyNowTime() {
  return toShanghaiTimeStr(new Date());
}

const BIRTH_PROFILE_KEY = "soulsentry.destiny.birth";

/** 今日页与命理搭子共用一份出生信息，减少重复填写；只在本地保存，不上传额外档案。 */
export function loadBirthProfile() {
  try {
    const raw = window.localStorage.getItem(BIRTH_PROFILE_KEY);
    return raw ? normalizeBirthForm(JSON.parse(raw)) : null;
  } catch (_error) {
    return null;
  }
}

export function saveBirthProfile(raw) {
  try {
    const form = normalizeBirthForm(raw);
    if (!form.date) return;
    window.localStorage.setItem(BIRTH_PROFILE_KEY, JSON.stringify(form));
  } catch (_error) {
    // localStorage 不可用时静默跳过，不影响排盘主流程
  }
}

export function normalizeBirthForm(raw) {
  const form = raw && typeof raw === "object" ? raw : {};
  return {
    name: String(form.name || "").slice(0, 20),
    gender: ["male", "female"].includes(form.gender) ? form.gender : "female",
    calendar: ["solar", "lunar"].includes(form.calendar) ? form.calendar : "solar",
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(form.date || "")) ? form.date : "",
    time: /^\d{1,2}:\d{2}$/.test(String(form.time || "")) ? form.time : "08:30",
  };
}

export function formatScope(scope) {
  if (!scope || typeof scope !== "object") return "";
  return [scope.heavenlyStem, scope.earthlyBranch].filter(Boolean).join("");
}

export const DESTINY_DIMENSION_LABELS = {
  紫微命宫: "命宫",
  十二宫: "十二宫",
  大限: "大限",
  流年: "流年",
  流月: "流月",
  流日: "流日",
  八字十神: "十神",
  日主强弱: "日主",
  五行生克: "五行",
  大运: "大运",
  奇门方位: "奇门方位",
  奇门用神: "奇门用神",
};
