// 甲子日历与择日：以 lunar-javascript 的黄历数据为确定性底座，
// 三运评分、穿衣色卡和择日排序都是可解释的规则合成，不做命运断言。
import { Solar } from "lunar-javascript";
import { chinaDate } from "../lib/chinaTime.js";
import { BRANCHES, stemElement, branchRelation } from "./destinyGanzhi.js";
import { buildSimplifiedBazi } from "./destinyBaziSimplified.js";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const ZHI_XING_LUCK = { 成: 6, 开: 6, 定: 4, 满: 3, 除: 3, 危: -2, 执: 1, 平: 0, 收: 2, 闭: -6, 破: -8, 建: 0 };
const COLOR_RULES = {
  木: { primary: "青绿 / 墨绿", secondary: "朱红 / 暖橙", avoid: "银白 / 冷灰", note: "日干属木，取木色为主；次选木生火的红橙色；少用金气的银白。" },
  火: { primary: "朱红 / 暖橙", secondary: "米黄 / 驼色", avoid: "藏青 / 玄黑", note: "日干属火，取火色为主；次选火生土的米黄色；少用水气的深蓝黑。" },
  土: { primary: "米黄 / 驼色", secondary: "月白 / 银灰", avoid: "青绿 / 墨绿", note: "日干属土，取土色为主；次选土生金的月白灰；少用木气的青绿。" },
  金: { primary: "月白 / 银灰", secondary: "藏青 / 玄黑", avoid: "朱红 / 暖橙", note: "日干属金，取金色为主；次选金生水的蓝黑；少用火气的红橙。" },
  水: { primary: "藏青 / 玄黑", secondary: "青绿 / 墨绿", avoid: "米黄 / 驼色", note: "日干属水，取水色为主；次选水生木的青绿；少用土气的黄褐。" },
};
const CAREER_ACTIVITIES = ["开市", "交易", "立券", "赴任", "出行", "求财", "纳财", "修造", "动土", "起基", "竖柱", "上梁", "入学", "祈福", "会亲友"];
const WEALTH_ACTIVITIES = ["纳财", "开市", "交易", "立券", "出货", "栽种", "纳畜", "牧养", "求财"];
const LOVE_ACTIVITIES = ["嫁娶", "纳采", "订盟", "会亲友", "安床", "祈福", "求嗣"];

const EVENT_RULES = {
  搬家: { label: "搬家 / 入宅", yi: ["移徙", "入宅", "安床"], ji: ["移徙", "入宅"] },
  结婚: { label: "结婚 / 领证", yi: ["嫁娶", "纳采", "订盟"], ji: ["嫁娶"] },
  开业: { label: "开业 / 开市", yi: ["开市", "交易", "立券"], ji: ["开市"] },
  出行: { label: "出行 / 远行", yi: ["出行", "赴任"], ji: ["出行"] },
  签约: { label: "签约 / 交易", yi: ["立券", "交易", "纳财"], ji: ["立券"] },
  装修: { label: "装修 / 动土", yi: ["修造", "动土", "上梁", "竖柱"], ji: ["修造", "动土"] },
  安床: { label: "安床 / 入宅", yi: ["安床", "入宅", "移徙"], ji: ["安床"] },
  求医: { label: "求医 / 体检", yi: ["求医", "治病", "针灸"], ji: ["求医", "治病"] },
  其他: { label: "其他事项", yi: [], ji: [] },
};
const EVENT_ALIASES = {
  move: "搬家", moving: "搬家", wedding: "结婚", marriage: "结婚", marry: "结婚", open: "开业", business: "开业",
  travel: "出行", trip: "出行", contract: "签约", sign: "签约", renovate: "装修", renovation: "装修",
  bed: "安床", medical: "求医", other: "其他",
};

const DISCLAIMER = "甲子日历、三运评分与择日结果来自传统黄历规则和可解释的权重模型，属于民俗文化参考，不构成对吉凶、医疗、法律、投资或人身安全的确定性判断。";

function pad(value) {
  return String(value).padStart(2, "0");
}

export function normalizeDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ""));
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function dateToSolar(date) {
  const normalized = normalizeDate(date);
  if (!normalized) throw new Error("日期格式应为 YYYY-MM-DD");
  const [year, month, day] = normalized.split("-").map(Number);
  return Solar.fromYmd(year, month, day);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function includesAny(list, activities) {
  const haystack = Array.isArray(list) ? list : [];
  return activities.filter((activity) => haystack.includes(activity));
}

function scoreActivities(yi, ji, activities, base = 52, luck = "") {
  const yiHits = includesAny(yi, activities);
  const jiHits = includesAny(ji, activities);
  let score = base + yiHits.length * 7 - jiHits.length * 12;
  if (luck === "吉") score += 7;
  if (luck === "凶") score -= 6;
  return { score: clamp(score, 18, 96), yiHits, jiHits };
}

function buildScores(lunar) {
  const yi = lunar.getDayYi();
  const ji = lunar.getDayJi();
  const luck = lunar.getDayTianShenLuck();
  const career = scoreActivities(yi, ji, CAREER_ACTIVITIES, 52, luck);
  const wealth = scoreActivities(yi, ji, WEALTH_ACTIVITIES, 52, luck);
  const love = scoreActivities(yi, ji, LOVE_ACTIVITIES, 50, luck);
  const zhiXingScore = ZHI_XING_LUCK[lunar.getZhiXing()] || 0;
  const list = [
    { key: "career", label: "事业运", score: clamp(career.score + zhiXingScore, 15, 97), note: career.yiHits.length ? `宜${career.yiHits.slice(0, 3).join("、")}` : career.jiHits.length ? `忌${career.jiHits.slice(0, 2).join("、")}` : "今日事业类宜忌不突出，按既定节奏推进" },
    { key: "wealth", label: "财运", score: clamp(wealth.score + zhiXingScore, 15, 97), note: wealth.yiHits.length ? `宜${wealth.yiHits.slice(0, 3).join("、")}` : wealth.jiHits.length ? `忌${wealth.jiHits.slice(0, 2).join("、")}` : "财运类事项没有明显偏向，适合做预算与复盘" },
    { key: "love", label: "感情运", score: clamp(love.score + Math.round(zhiXingScore / 2), 15, 97), note: love.yiHits.length ? `宜${love.yiHits.slice(0, 3).join("、")}` : love.jiHits.length ? `忌${love.jiHits.slice(0, 2).join("、")}` : "感情类事项平稳，适合倾听和陪伴" },
  ];
  return list;
}

function buildShichen(lunar) {
  const times = lunar.getTimes().slice(0, 12);
  return times.map((time, index) => {
    const luck = time.getTianShenLuck();
    const yi = time.getYi();
    const ji = time.getJi();
    const score = clamp(55 + (luck === "吉" ? 16 : -12) + Math.min(yi.length, 5) * 2 - Math.min(ji.length, 5) * 3, 8, 96);
    return {
      index,
      branch: BRANCHES[index],
      label: `${BRANCHES[index]}时`,
      range: `${time.getMinHm()}–${time.getMaxHm()}`,
      gan_zhi: time.getGanZhi(),
      tian_shen: time.getTianShen(),
      luck,
      score,
      yi: yi.slice(0, 4),
      ji: ji.slice(0, 3),
      direction: time.getPositionXiDesc(),
    };
  });
}

export function buildDailyAlmanac(date) {
  const normalized = normalizeDate(date);
  const solar = dateToSolar(normalized);
  const lunar = solar.getLunar();
  const yearGz = lunar.getYearInGanZhiExact();
  const monthGz = lunar.getMonthInGanZhiExact();
  const dayGz = lunar.getDayInGanZhiExact2();
  const dayStem = dayGz[0];
  const dayElement = stemElement(dayStem);
  const week = solar.getWeek();
  const times = buildShichen(lunar);
  const scores = buildScores(lunar);
  const xiuName = lunar.getXiu();
  const xiuZheng = lunar.getZheng();
  const xiuAnimal = lunar.getAnimal();
  const xiuGong = lunar.getGong();
  const xiu = {
    name: xiuName,
    full_name: `${xiuName}${xiuZheng}${xiuAnimal}`,
    zheng: xiuZheng,
    animal: xiuAnimal,
    gong: xiuGong,
    shou: lunar.getShou?.() || "",
    luck: lunar.getXiuLuck(),
    song: lunar.getXiuSong(),
  };
  return {
    date: normalized,
    weekday: `星期${WEEKDAYS[week] || ""}`,
    lunar_date: lunar.toString(),
    lunar_short: `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    lunar_year: lunar.getYearInChinese(),
    zodiac: lunar.getYearShengXiao(),
    jie_qi: lunar.getJieQi() || "",
    gan_zhi: { year: yearGz, month: monthGz, day: dayGz, year_branch: yearGz[1], month_branch: monthGz[1], day_branch: dayGz[1] },
    na_yin: lunar.getDayNaYin(),
    xiu,
    zhi_xing: lunar.getZhiXing(),
    xun_kong: lunar.getDayXunKong(),
    yi: lunar.getDayYi().slice(0, 12),
    ji: lunar.getDayJi().slice(0, 10),
    chong: lunar.getDayChongDesc(),
    sha: lunar.getDaySha(),
    tian_shen: lunar.getDayTianShen(),
    tian_shen_type: lunar.getDayTianShenType(),
    tian_shen_luck: lunar.getDayTianShenLuck(),
    ji_shen: lunar.getDayJiShen().slice(0, 8),
    xiong_sha: lunar.getDayXiongSha().slice(0, 8),
    directions: {
      xi: lunar.getDayPositionXiDesc(),
      cai: lunar.getDayPositionCaiDesc(),
      fu: lunar.getDayPositionFuDesc(),
      yang_gui: lunar.getDayPositionYangGuiDesc(),
      yin_gui: lunar.getDayPositionYinGuiDesc(),
    },
    scores,
    colors: { element: dayElement, ...COLOR_RULES[dayElement] },
    shichen: times,
    late_zi: (() => {
      const late = lunar.getTimes()[12];
      return late ? { branch: "子", range: `${late.getMinHm()}–${late.getMaxHm()}`, gan_zhi: late.getGanZhi(), tian_shen: late.getTianShen(), luck: late.getTianShenLuck() } : null;
    })(),
    summary: `${monthGz}月${dayGz}日 · 值日星宿${xiu.full_name}（${xiu.luck}） · 值神${lunar.getDayTianShen()}（${lunar.getDayTianShenType()}） · 冲${lunar.getDayChongDesc()} · 喜神${lunar.getDayPositionXiDesc()}`,
    disclaimer: DISCLAIMER,
  };
}

export function normalizeEvent(event) {
  const raw = String(event || "其他").trim();
  const mapped = EVENT_ALIASES[raw.toLowerCase()] || raw;
  return EVENT_RULES[mapped] ? mapped : "其他";
}

export function buildAuspiciousDates({ event = "其他", startDate, days = 45, birth, keyword = "" } = {}) {
  const eventKey = normalizeEvent(event);
  const rule = EVENT_RULES[eventKey];
  const start = dateToSolar(startDate || chinaDate());
  const span = Math.max(1, Math.min(90, Number(days) || 45));
  let birthBazi = null;
  if (birth?.date) {
    try {
      birthBazi = buildSimplifiedBazi({ birth });
    } catch (_error) {
      birthBazi = null;
    }
  }
  const keywordText = String(keyword || "").trim();
  const activities = rule.yi.length > 0 ? rule.yi : keywordText ? [keywordText] : [];
  const candidates = [];
  for (let offset = 0; offset < span; offset += 1) {
    const solar = Solar.fromYmd(start.getYear(), start.getMonth(), start.getDay()).next(offset);
    const lunar = solar.getLunar();
    const yi = lunar.getDayYi();
    const ji = lunar.getDayJi();
    const hitYi = activities.filter((activity) => yi.includes(activity));
    const hitJi = activities.filter((activity) => ji.includes(activity));
    if (activities.length > 0 && hitYi.length === 0) continue;
    let score = 46 + hitYi.length * 11 - hitJi.length * 20;
    const luck = lunar.getDayTianShenLuck();
    if (luck === "吉") score += 8;
    if (luck === "凶") score -= 7;
    score += ZHI_XING_LUCK[lunar.getZhiXing()] || 0;
    const reasons = [];
    if (hitYi.length > 0) reasons.push(`宜${hitYi.slice(0, 3).join("、")}`);
    if (hitJi.length > 0) reasons.push(`忌${hitJi.slice(0, 2).join("、")}`);
    reasons.push(`值神${lunar.getDayTianShen()}（${lunar.getDayTianShenType()}）`);
    const branches = [lunar.getDayInGanZhiExact2()[1]];
    if (birthBazi) {
      for (const natal of [birthBazi.pillars.day.branch, birthBazi.pillars.year.branch]) {
        const relation = branchRelation(natal, branches[0]);
        if (relation.score !== 0) {
          score += relation.score;
          reasons.push(`与你的${natal === birthBazi.pillars.day.branch ? "日支" : "年支"}${natal}${relation.type}`);
        }
      }
    }
    candidates.push({
      date: `${solar.getYear()}-${pad(solar.getMonth())}-${pad(solar.getDay())}`,
      weekday: `星期${WEEKDAYS[solar.getWeek()] || ""}`,
      lunar_date: lunar.toString(),
      gan_zhi: { year: lunar.getYearInGanZhiExact(), month: lunar.getMonthInGanZhiExact(), day: lunar.getDayInGanZhiExact2() },
      score: clamp(score, 20, 97),
      reasons: reasons.slice(0, 4),
      yi: yi.slice(0, 8),
      ji: ji.slice(0, 5),
    });
  }
  candidates.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date));
  return {
    event: eventKey,
    event_label: rule.label,
    start_date: `${start.getYear()}-${pad(start.getMonth())}-${pad(start.getDay())}`,
    days: span,
    keyword: keywordText,
    matches: candidates.slice(0, 8),
    note: candidates.length === 0 ? `未来 ${span} 天里没有找到同时满足「${rule.label}」主要宜项的日子，可以拉长时间范围或改成「其他」再试。` : `按黄历宜忌、值神吉凶、建除十二神${birthBazi ? "与你的日支/年支关系" : ""}综合排序；分数越高只代表传统规则下更匹配，不代表现实结果。`,
    disclaimer: DISCLAIMER,
  };
}

export { EVENT_RULES, DISCLAIMER as ALMANAC_DISCLAIMER };
