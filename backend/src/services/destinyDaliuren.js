// 大六壬：月将加时 → 天地盘 → 四课 → 三传（贼克/比用/遥克为主）→ 天将。
// 这是面向命理搭子的“简化专业排盘”，保留传统结构，但不宣称覆盖九宗门全部细节。
import { Solar } from "lunar-javascript";

const DISCLAIMER = "大六壬属于传统术数文化，本页为简化排盘与文化解读，不构成对具体事件、医疗、法律、投资、婚姻或人身安全的确定性判断。";
const ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const STEM_HOME = { 甲: "寅", 乙: "辰", 丙: "巳", 丁: "未", 戊: "巳", 己: "未", 庚: "申", 辛: "戌", 壬: "亥", 癸: "丑" };
const STEM_ELEMENT = { 甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土", 己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水" };
const STEM_YIN_YANG = { 甲: "阳", 乙: "阴", 丙: "阳", 丁: "阴", 戊: "阳", 己: "阴", 庚: "阳", 辛: "阴", 壬: "阳", 癸: "阴" };
const BRANCH_ELEMENT = { 子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火", 午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水" };
const ELEMENT_CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
const GENERALS = ["贵人", "螣蛇", "朱雀", "六合", "勾陈", "青龙", "天空", "白虎", "太常", "玄武", "太阴", "天后"];
const NOBLE = {
  甲: ["丑", "未"], 戊: ["丑", "未"], 庚: ["丑", "未"],
  乙: ["子", "申"], 己: ["子", "申"],
  丙: ["亥", "酉"], 丁: ["亥", "酉"],
  壬: ["卯", "巳"], 癸: ["卯", "巳"],
  辛: ["午", "寅"],
};
const ZHONG_QI = [
  ["雨水", "亥", "登明"], ["春分", "戌", "河魁"], ["谷雨", "酉", "从魁"], ["小满", "申", "传送"],
  ["夏至", "未", "小吉"], ["大暑", "午", "胜光"], ["处暑", "巳", "太乙"], ["秋分", "辰", "天罡"],
  ["霜降", "卯", "太冲"], ["小雪", "寅", "功曹"], ["冬至", "丑", "大吉"], ["大寒", "子", "神后"],
];
const JIANG_NAMES = { 亥: "登明", 戌: "河魁", 酉: "从魁", 申: "传送", 未: "小吉", 午: "胜光", 巳: "太乙", 辰: "天罡", 卯: "太冲", 寅: "功曹", 丑: "大吉", 子: "神后" };

function cleanText(value, max = 800) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function parseMoment(date, time) {
  const now = new Date(Date.now() + 8 * 3600000);
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? date : now.toISOString().slice(0, 10);
  const timeText = /^\d{1,2}:\d{2}$/.test(String(time || "")) ? time : now.toISOString().slice(11, 16);
  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);
  return { dateText, timeText, year, month, day, hour: Math.min(23, hour), minute: Math.min(59, minute) };
}

function branchIndex(branch) {
  return ZHI.indexOf(branch);
}

function isYangBranch(branch) {
  return branchIndex(branch) % 2 === 0;
}

function monthGeneral(lunar, dateText, timeText) {
  const key = `${dateText} ${timeText}:00`;
  const table = lunar.getJieQiTable();
  const candidates = [];
  for (const [name, branch, jiang] of ZHONG_QI) {
    const term = table[name];
    if (!term) continue;
    const at = typeof term.toYmdHms === "function" ? term.toYmdHms() : "";
    if (at) candidates.push({ name, branch, jiang, at });
  }
  candidates.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const latest = [...candidates].reverse().find((item) => String(item.at) <= key);
  if (latest) return latest;
  // 极端情况下没有中气表：按公历月份给出近似月将，页面会标注“近似”。
  const approx = [
    ["大寒", "子", "神后"], ["雨水", "亥", "登明"], ["春分", "戌", "河魁"], ["谷雨", "酉", "从魁"],
    ["小满", "申", "传送"], ["夏至", "未", "小吉"], ["大暑", "午", "胜光"], ["处暑", "巳", "太乙"],
    ["秋分", "辰", "天罡"], ["霜降", "卯", "太冲"], ["小雪", "寅", "功曹"], ["冬至", "丑", "大吉"],
  ][new Date(`${dateText}T00:00:00+08:00`).getMonth()];
  return { name: approx[0], branch: approx[1], jiang: approx[2], at: "", approximate: true };
}

function buildSkyPlate(generalBranch, hourBranch) {
  const offset = (branchIndex(generalBranch) - branchIndex(hourBranch) + 12) % 12;
  const map = new Map();
  ZHI.forEach((earth, index) => {
    map.set(earth, ZHI[(index + offset) % 12]);
  });
  return { offset, map };
}

function buildFourLessons({ dayStem, dayBranch, skyOver }) {
  const stemHome = STEM_HOME[dayStem];
  const first = { name: "干阳", lower: stemHome, upper: skyOver(stemHome) };
  const second = { name: "干阴", lower: first.upper, upper: skyOver(first.upper) };
  const third = { name: "支阳", lower: dayBranch, upper: skyOver(dayBranch) };
  const fourth = { name: "支阴", lower: third.upper, upper: skyOver(third.upper) };
  return [first, second, third, fourth].map((item) => ({
    ...item,
    lower_element: BRANCH_ELEMENT[item.lower],
    upper_element: BRANCH_ELEMENT[item.upper],
    lower_yin_yang: isYangBranch(item.lower) ? "阳" : "阴",
    upper_yin_yang: isYangBranch(item.upper) ? "阳" : "阴",
    upper_controls_lower: ELEMENT_CONTROLS[item.upper_element] === item.lower_element,
    lower_controls_upper: ELEMENT_CONTROLS[item.lower_element] === item.upper_element,
  }));
}

function pickInitial(lessons, dayStem) {
  const zei = lessons.filter((item) => item.lower_controls_upper);
  const ke = lessons.filter((item) => !item.lower_controls_upper && item.upper_controls_lower);
  let pool = zei.length > 0 ? zei : ke;
  let method = zei.length > 0 ? "贼克法（下贼上）" : "贼克法（上克下）";
  if (pool.length === 0) {
    const stemElement = STEM_ELEMENT[dayStem];
    const upperControlsStem = lessons.filter((item) => ELEMENT_CONTROLS[item.upper_element] === stemElement);
    const stemControlsUpper = lessons.filter((item) => ELEMENT_CONTROLS[stemElement] === item.upper_element);
    if (upperControlsStem.length > 0 || stemControlsUpper.length > 0) {
      pool = upperControlsStem.length > 0 ? upperControlsStem : stemControlsUpper;
      method = upperControlsStem.length > 0 ? "遥克法（蒿矢）" : "遥克法（弹射）";
    } else {
      return { lesson: lessons[0], method: "无克取干上神（简式）", simplified: true };
    }
  }
  if (pool.length === 1) return { lesson: pool[0], method, simplified: false };
  const dayYang = STEM_YIN_YANG[dayStem] === "阳";
  const matched = pool.filter((item) => isYangBranch(item.upper) === dayYang);
  if (matched.length === 1) return { lesson: matched[0], method: `${method} · 比用`, simplified: false };
  return { lesson: pool[0], method: `${method} · 涉害取先（简式）`, simplified: true };
}

function nobleStart(dayStem, hour, map) {
  const pair = NOBLE[dayStem] || NOBLE.甲;
  const day = hour >= 6 && hour < 18;
  const nobleBranch = pair[day ? 0 : 1];
  const earth = ZHI.find((branch) => map.get(branch) === nobleBranch) || "子";
  const forward = ["亥", "子", "丑", "寅", "卯", "辰"].includes(earth);
  return { nobleBranch, earth, day, forward };
}

function generalForBranch(branch, noble) {
  const nobleIndex = branchIndex(noble.nobleBranch);
  const index = branchIndex(branch);
  const offset = noble.forward ? (index - nobleIndex + 12) % 12 : (nobleIndex - index + 12) % 12;
  return GENERALS[offset];
}

function buildThreeTransmissions(initialBranch, skyOver) {
  const first = initialBranch;
  const second = skyOver(first);
  const third = skyOver(second);
  return [first, second, third];
}

function classOf({ offset, first, second, third }) {
  if (offset === 0) return { name: "伏吟课", note: "月将与占时同宫，天地盘重合；事情容易停在原处，宜先处理内部，再谈推进。" };
  if (offset === 6) return { name: "返吟课", note: "天地盘相对，变化与来回拉扯感较强；适合重新校准方向，不宜硬推。" };
  const set = new Set([first, second, third]);
  const sanhe = [["申", "子", "辰"], ["亥", "卯", "未"], ["寅", "午", "戌"], ["巳", "酉", "丑"]].find((group) => group.every((branch) => set.has(branch)));
  if (sanhe) return { name: "三合课", note: `${sanhe.join("、")}三合，事情有汇合与成局的倾向；重点看各方是否真的同向。` };
  if (new Set([BRANCH_ELEMENT[first], BRANCH_ELEMENT[second], BRANCH_ELEMENT[third]]).size === 1) {
    return { name: "一气课", note: "三传同属一行，主题集中、力量单一；顺着这一类能量做，会比分散用力更有效。" };
  }
  return { name: "常课", note: "按四课克贼与三传走向常规判断，重点看初传的触发点与末传的落点。" };
}

export function castDaliuren({ question = "", date, time } = {}) {
  const moment = parseMoment(date, time);
  const solar = Solar.fromYmdHms(moment.year, moment.month, moment.day, moment.hour, moment.minute, 0);
  const lunar = solar.getLunar();
  const dayGanZhi = lunar.getDayInGanZhiExact();
  const dayStem = dayGanZhi[0];
  const dayBranch = dayGanZhi[1];
  const hourBranch = lunar.getTimeZhi();
  const general = monthGeneral(lunar, moment.dateText, moment.timeText);
  const { offset, map } = buildSkyPlate(general.branch, hourBranch);
  const skyOver = (branch) => map.get(branch) || branch;
  const lessons = buildFourLessons({ dayStem, dayBranch, skyOver });
  const picked = pickInitial(lessons, dayStem);
  const transmissionBranches = buildThreeTransmissions(picked.lesson.upper, skyOver);
  const noble = nobleStart(dayStem, moment.hour, map);
  const plate = ZHI.map((earth) => {
    const sky = map.get(earth);
    return {
      earth,
      sky,
      earth_element: BRANCH_ELEMENT[earth],
      sky_element: BRANCH_ELEMENT[sky],
      general: generalForBranch(sky, noble),
      is_hour: earth === hourBranch,
      is_day_branch: earth === dayBranch,
    };
  });
  const transmissions = transmissionBranches.map((branch, index) => ({
    step: index + 1,
    label: ["初传", "中传", "末传"][index],
    branch,
    element: BRANCH_ELEMENT[branch],
    yin_yang: isYangBranch(branch) ? "阳" : "阴",
    general: generalForBranch(branch, noble),
  }));
  const pattern = classOf({ offset, first: transmissionBranches[0], second: transmissionBranches[1], third: transmissionBranches[2] });
  return {
    method: "大六壬 · 月将加时（简化专业盘）",
    question: cleanText(question, 800),
    date: moment.dateText,
    time: moment.timeText,
    lunar_date: `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    day_gan_zhi: dayGanZhi,
    day_stem: dayStem,
    day_branch: dayBranch,
    day_stem_element: STEM_ELEMENT[dayStem],
    day_stem_yin_yang: STEM_YIN_YANG[dayStem],
    hour_branch: hourBranch,
    day_night: noble.day ? "昼占" : "夜占",
    xun_kong: lunar.getDayXunKong(),
    month_general: {
      branch: general.branch,
      name: general.jiang || JIANG_NAMES[general.branch],
      solar_term: general.name,
      at: general.at,
      approximate: Boolean(general.approximate),
    },
    noble: {
      branch: noble.nobleBranch,
      earth: noble.earth,
      forward: noble.forward,
      label: `${noble.nobleBranch}贵${noble.forward ? "顺行" : "逆行"}`,
    },
    plate,
    four_lessons: lessons,
    initial: {
      branch: picked.lesson.upper,
      element: BRANCH_ELEMENT[picked.lesson.upper],
      lesson: picked.lesson.name,
      method: picked.method,
      simplified: picked.simplified,
    },
    transmissions,
    pattern,
    sources: [
      { source: "《六壬大全》", chapter: "月将加时与四课", quote: "" },
      { source: "《大六壬指南》", chapter: "三传与课体", quote: "" },
    ],
    disclaimer: DISCLAIMER,
  };
}

export function summarizeDaliurenForPrompt(chart) {
  if (!chart) return "";
  const lessons = (chart.four_lessons || []).map((item) => `${item.name}：${item.lower}（${item.lower_element}）→ ${item.upper}（${item.upper_element}）`).join("；");
  const transmissions = (chart.transmissions || []).map((item) => `${item.label}${item.branch}（${item.element}，${item.general}）`).join(" → ");
  const plate = (chart.plate || []).map((item) => `${item.earth}上${item.sky}`).join("、");
  return `起课时间：${chart.date} ${chart.time}（${chart.lunar_date}，${chart.day_gan_zhi}日，${chart.hour_branch}时，${chart.day_night}）
月将：${chart.month_general.branch}将${chart.month_general.name}（${chart.month_general.solar_term}后${chart.month_general.approximate ? "，近似" : ""}）
贵人：${chart.noble.label}，落${chart.noble.earth}
天地盘：${plate}
四课：${lessons}
三传：${transmissions}
课体：${chart.pattern.name}——${chart.pattern.note}
初传取法：${chart.initial.method}`;
}

export { DISCLAIMER as DALIUREN_DISCLAIMER, GENERALS as DALIUREN_GENERALS, STEM_HOME as DALIUREN_STEM_HOME };
