// 命理搭子的确定性排盘层：
// - iztro 负责紫微斗数（本命十二宫、大限、流年/流月/流日/流时）
// - lunar-javascript 负责八字四柱、十神、藏干、五行、大运
// - qimen-dunjia 负责问事时刻的奇门时盘
// 只产出结构化盘面，不做吉凶结论；解读交给后续 Agent。
import { astro } from "iztro";
import { Lunar, Solar } from "lunar-javascript";
import { chartToObject, generateChartByDatetime } from "qimen-dunjia";
import { buildBaziShensha, buildChengGu, buildDaYunDetails } from "./destinyBaziExtras.js";

const GENDERS = { male: "男", female: "女" };

function pad(value, size = 2) {
  return String(value).padStart(size, "0");
}

export function clockParts(time, fallback = "12:00") {
  const match = String(time || fallback).match(/^(\d{1,2}):(\d{2})$/);
  const hour = match ? Math.min(23, Math.max(0, Number(match[1]))) : 12;
  const minute = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
  return { hour, minute, text: `${pad(hour)}:${pad(minute)}` };
}

/** iztro 的时辰序号：0=早子，1=丑…11=亥，12=晚子。 */
export function timeIndexFromClock(time) {
  const { hour } = clockParts(time);
  if (hour === 23) return 12;
  if (hour === 0) return 0;
  return Math.floor((hour + 1) / 2);
}

function splitDate(date) {
  const match = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new Error("日期格式应为 YYYY-MM-DD");
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function targetMoment(targetDate, targetTime) {
  const date = splitDate(targetDate);
  const { hour, minute, text } = clockParts(targetTime);
  return { ...date, hour, minute, time: text };
}

function compactStar(star) {
  return {
    name: String(star?.name || "").slice(0, 20),
    brightness: String(star?.brightness || "").slice(0, 8),
    mutagen: String(star?.mutagen || "").slice(0, 8),
  };
}

function compactScope(scope) {
  if (!scope || typeof scope !== "object") return null;
  return {
    name: String(scope.name || "").slice(0, 16),
    index: Number(scope.index) || 0,
    heavenlyStem: String(scope.heavenlyStem || "").slice(0, 4),
    earthlyBranch: String(scope.earthlyBranch || "").slice(0, 4),
    mutagen: (Array.isArray(scope.mutagen) ? scope.mutagen : []).map((item) => String(item || "").slice(0, 8)).slice(0, 4),
    stars: (Array.isArray(scope.stars) ? scope.stars : [])
      .slice(0, 12)
      .map((palaceStars) => (Array.isArray(palaceStars) ? palaceStars : [])
        .map((star) => String(star?.name || "").slice(0, 12))
        .filter(Boolean)
        .slice(0, 8)),
  };
}

function buildZiwei(birth) {
  const { year, month, day } = splitDate(birth.date);
  const timeIndex = timeIndexFromClock(birth.time);
  const gender = GENDERS[birth.gender] || "女";
  const astrolabe = birth.calendar === "lunar"
    ? astro.byLunar(`${year}-${month}-${day}`, timeIndex, gender, false, true, "zh-CN")
    : astro.bySolar(`${year}-${month}-${day}`, timeIndex, gender, true, "zh-CN");
  return {
    solar_date: astrolabe.solarDate,
    lunar_date: astrolabe.lunarDate,
    chinese_date: astrolabe.chineseDate,
    time: astrolabe.time,
    time_range: astrolabe.timeRange,
    zodiac: astrolabe.zodiac,
    sign: astrolabe.sign,
    soul: astrolabe.soul,
    body: astrolabe.body,
    five_elements_class: astrolabe.fiveElementsClass,
    soul_palace_branch: astrolabe.earthlyBranchOfSoulPalace,
    body_palace_branch: astrolabe.earthlyBranchOfBodyPalace,
    palaces: (astrolabe.palaces || []).map((palace) => ({
      index: Number(palace.index) || 0,
      name: String(palace.name || "").slice(0, 12),
      heavenly_stem: String(palace.heavenlyStem || "").slice(0, 4),
      earthly_branch: String(palace.earthlyBranch || "").slice(0, 4),
      is_body_palace: palace.isBodyPalace === true,
      is_original_palace: palace.isOriginalPalace === true,
      major_stars: (palace.majorStars || []).map(compactStar).slice(0, 4),
      minor_stars: (palace.minorStars || []).map(compactStar).slice(0, 8),
      adjective_stars: (palace.adjectiveStars || []).map((star) => String(star?.name || "").slice(0, 12)).filter(Boolean).slice(0, 8),
      decadal: palace.decadal ? { range: palace.decadal.range, heavenly_stem: palace.decadal.heavenlyStem, earthly_branch: palace.decadal.earthlyBranch } : null,
      ages: (Array.isArray(palace.ages) ? palace.ages : []).slice(0, 6),
    })),
    astrolabe,
  };
}

function buildBazi(birth) {
  const { year, month, day } = splitDate(birth.date);
  const { hour, minute } = clockParts(birth.time);
  const lunar = birth.calendar === "lunar"
    ? Lunar.fromYmdHms(year, month, day, hour, minute, 0)
    : Solar.fromYmdHms(year, month, day, hour, minute, 0).getLunar();
  const eightChar = lunar.getEightChar();
  const pillars = ["Year", "Month", "Day", "Time"];
  const baziPillars = {};
  for (const key of pillars) {
    baziPillars[key.toLowerCase()] = {
      gan: eightChar[`get${key}Gan`](),
      zhi: eightChar[`get${key}Zhi`](),
      gan_zhi: eightChar[`get${key}`](),
      shi_shen_gan: eightChar[`get${key}ShiShenGan`](),
      shi_shen_zhi: eightChar[`get${key}ShiShenZhi`](),
      hide_gan: eightChar[`get${key}HideGan`](),
      wu_xing: eightChar[`get${key}WuXing`](),
      na_yin: eightChar[`get${key}NaYin`](),
      di_shi: eightChar[`get${key}DiShi`](),
      xun_kong: eightChar[`get${key}XunKong`](),
    };
  }
  const daYun = buildDaYunDetails(lunar, birth.gender, eightChar.getDayGan());
  const xunKongByPillar = Object.fromEntries(pillars.map((key) => [key.toLowerCase(), baziPillars[key.toLowerCase()].xun_kong]));
  const shensha = buildBaziShensha({
    pillars: baziPillars,
    dayStem: eightChar.getDayGan(),
    yearBranch: eightChar.getYearZhi(),
    dayBranch: eightChar.getDayZhi(),
    xunKongByPillar,
  });
  return {
    day_master: eightChar.getDayGan(),
    day_branch: eightChar.getDayZhi(),
    solar_date: lunar.getSolar().toYmd(),
    lunar_date: lunar.toString(),
    pillars: baziPillars,
    tai_yuan: eightChar.getTaiYuan(),
    ming_gong: eightChar.getMingGong(),
    shen_gong: eightChar.getShenGong(),
    da_yun: daYun,
    shensha,
    cheng_gu: buildChengGu(lunar),
  };
}

function buildQimen(targetDate, targetTime) {
  const { year, month, day, hour, time } = targetMoment(targetDate, targetTime);
  try {
    const chart = generateChartByDatetime(`${year}${pad(month)}${pad(day)}${pad(hour)}`);
    const data = chartToObject(chart);
    const directions = Array.isArray(data["方位"]) ? data["方位"] : [];
    const palette = directions.map((direction, index) => ({
      index,
      direction: String(direction || "").slice(0, 8),
      earth_stem: String(data["地盤"]?.[index] || "").slice(0, 4),
      heaven_stem: String(data["天盤"]?.[index] || "").slice(0, 4),
      door: String(data["天門"]?.[index] || "").slice(0, 8),
      star: String(data["九星"]?.[index] || "").slice(0, 8),
      god: String(data["八神"]?.[index] || "").slice(0, 8),
    }));
    return {
      time: `${targetDate} ${time}`,
      pillars: {
        year: String(data["年柱"] || "").slice(0, 8),
        month: String(data["月柱"] || "").slice(0, 8),
        day: String(data["日柱"] || "").slice(0, 8),
        time: String(data["時柱"] || "").slice(0, 8),
      },
      yin_yang: String(data["陰陽"] || "").slice(0, 4),
      ju: Number(data["局數"]) || null,
      jie_qi: String(data["節氣"] || "").slice(0, 12),
      san_yuan: String(data["三元"] || "").slice(0, 8),
      zhi_fu: String(data["值符"] || "").slice(0, 8),
      zhi_shi: String(data["值使"] || "").slice(0, 8),
      zhi_fu_palace: String(data["值符落宮"] || "").slice(0, 8),
      zhi_shi_palace: String(data["值使落宮"] || "").slice(0, 8),
      favorable_doors: palette.filter((item) => ["開門", "休門", "生門"].includes(item.door)).map((item) => ({ direction: item.direction, door: item.door })),
      caution_doors: palette.filter((item) => ["死門", "驚門", "傷門"].includes(item.door)).map((item) => ({ direction: item.direction, door: item.door })),
      palaces: palette,
      note: "奇门时盘只描述此刻的时空结构，不构成对结果的保证。",
    };
  } catch (error) {
    return { time: `${targetDate} ${time}`, error: error?.message || "奇门排盘失败", palaces: [] };
  }
}

/** 没有出生信息时，只取问事时刻的奇门时盘。 */
export function buildQimenOnly(targetDate, targetTime) {
  const now = new Date(Date.now() + 8 * 3600000);
  const date = targetDate || now.toISOString().slice(0, 10);
  const time = targetTime || now.toISOString().slice(11, 16);
  return buildQimen(date, time);
}

/** 生成一份结构化命盘：紫微 + 八字 + 指定时刻的运限/奇门。 */
export function buildDestinyChart({ birth, targetDate, targetTime } = {}) {
  if (!birth || typeof birth !== "object") throw new Error("缺少出生信息");
  if (!GENDERS[birth.gender]) throw new Error("请选择性别");
  const calendar = birth.calendar === "lunar" ? "lunar" : "solar";
  const time = clockParts(birth.time).text;
  const normalized = { ...birth, calendar, time };
  const now = new Date(Date.now() + 8 * 3600000);
  const fallbackDate = now.toISOString().slice(0, 10);
  const fallbackTime = now.toISOString().slice(11, 16);
  const target = targetDate || fallbackDate;
  const targetClock = targetTime || fallbackTime;
  const { astrolabe, ...ziwei } = buildZiwei(normalized);
  let horoscope = null;
  try {
    const { year, month, day } = splitDate(target);
    const parsedTarget = new Date(`${year}-${pad(month)}-${pad(day)}T12:00:00+08:00`);
    const h = astrolabe.horoscope(parsedTarget);
    horoscope = {
      solar_date: h.solarDate,
      lunar_date: h.lunarDate,
      decadal: compactScope(h.decadal),
      yearly: compactScope(h.yearly),
      monthly: compactScope(h.monthly),
      daily: compactScope(h.daily),
      hourly: compactScope(h.hourly),
    };
  } catch (error) {
    horoscope = { error: error?.message || "运限计算失败" };
  }
  return {
    engine: "iztro+lunar-javascript+qimen-dunjia",
    generated_at: new Date().toISOString(),
    target_date: target,
    target_time: targetClock,
    ziwei,
    bazi: buildBazi(normalized),
    horoscope,
    qimen: buildQimen(target, targetClock),
    disclaimer: "命盘是传统文化中的结构化模型，用于文化学习与自我反思，不构成对命运、医疗、法律或投资的确定性判断。",
  };
}

/** 给 Agent 用的紧凑盘面摘要，避免把整个星盘 JSON 塞进提示词。 */
export function summarizeChartForPrompt(chart) {
  if (!chart || typeof chart !== "object") return "（未提供本命盘）";
  const ziwei = chart.ziwei || {};
  const bazi = chart.bazi || {};
  const horoscope = chart.horoscope || {};
  const qimen = chart.qimen || {};
  const palaceLines = (ziwei.palaces || []).slice(0, 12).map((palace) => {
    const majors = (palace.major_stars || []).map((star) => `${star.name}${star.mutagen ? `(${star.mutagen})` : ""}`).join("、") || "空宫";
    return `${palace.name}(${palace.heavenly_stem}${palace.earthly_branch})：${majors}`;
  }).join("；");
  const pillarLines = Object.entries(bazi.pillars || {}).map(([key, value]) => (
    `${key === "year" ? "年" : key === "month" ? "月" : key === "day" ? "日" : "时"}柱 ${value.gan_zhi}（${value.shi_shen_gan}）`
  )).join("；");
  const scopeLine = ["decadal", "yearly", "monthly", "daily", "hourly"]
    .map((key) => {
      const scope = horoscope[key];
      return scope ? `${scope.name || key}：${scope.heavenlyStem}${scope.earthlyBranch}，四化 ${(scope.mutagen || []).join("/")}` : "";
    })
    .filter(Boolean)
    .join("；");
  const qimenPalaces = (qimen.palaces || [])
    .filter((item) => item.door)
    .map((item) => `${item.direction}${item.door}/${item.star}/${item.god}`)
    .join("；");
  return [
    `紫微：命主${ziwei.soul || "?"}，身主${ziwei.body || "?"}，${ziwei.five_elements_class || "?"}，命宫${ziwei.soul_palace_branch || "?"}，身宫${ziwei.body_palace_branch || "?"}`,
    `十二宫：${palaceLines}`,
    `八字：日主${bazi.day_master || "?"}；${pillarLines}`,
    (bazi.da_yun || []).slice(0, 6).map((item) => `${item.start_year}-${item.end_year} ${item.gan_zhi}`).join("；"),
    scopeLine ? `运限：${scopeLine}` : "",
    qimen.palaces?.length ? `奇门（${qimen.time}，${qimen.yin_yang || ""}${qimen.ju || "?"}局，值符${qimen.zhi_fu || "?"}，值使${qimen.zhi_shi || "?"}）：${qimenPalaces}` : "",
  ].filter(Boolean).join("\n").slice(0, 7000);
}
