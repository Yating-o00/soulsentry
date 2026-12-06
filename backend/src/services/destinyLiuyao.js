// 六爻金钱卦：铜钱值 → 本卦/变卦 → 《周易》卦辞与爻辞 → 白话解读。
// 卦象元数据用 liuyao 装卦；经文来自公有领域的《周易》古经（简体转写），
// 解读只做文化参考，不预测具体事件。
import fs from "node:fs";
import { randomInt } from "node:crypto";
import { Solar } from "lunar-javascript";
import { 六爻卦 } from "liuyao";
import { STEMS } from "./destinyGanzhi.js";

const HEXAGRAMS = JSON.parse(fs.readFileSync(new URL("../data/ichingHexagrams.json", import.meta.url), "utf8"));
const BY_BINARY = new Map(HEXAGRAMS.map((hexagram) => [hexagram.lines.join(""), hexagram]));
const LINE_NAMES = ["初", "二", "三", "四", "五", "上"];
const SIX_GODS = ["青龙", "朱雀", "勾陈", "腾蛇", "白虎", "玄武"];
const SIX_GOD_START = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5]; // 甲乙青龙、丙丁朱雀、戊勾陈、己腾蛇、庚辛白虎、壬癸玄武
const VALUE_LABELS = { 6: "老阴", 7: "少阳", 8: "少阴", 9: "老阳" };
const MOVING_VALUES = new Set([6, 9]);
const DISCLAIMER = "六爻解卦属于传统文化与自我反思工具，不构成对具体事件、医疗、法律、投资、婚姻或人身安全的确定性判断；请把卦象当作整理问题和行动的一个视角。";

function pad(value) {
  return String(value).padStart(2, "0");
}

function todayParts() {
  const now = new Date(Date.now() + 8 * 3600000);
  return { date: now.toISOString().slice(0, 10), time: now.toISOString().slice(11, 16) };
}

function parseDateTime(date, time) {
  const fallback = todayParts();
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? date : fallback.date;
  const timeText = /^\d{1,2}:\d{2}$/.test(String(time || "")) ? time : fallback.time;
  const [year, month, day] = dateText.split("-").map(Number);
  const [hour, minute] = timeText.split(":").map(Number);
  return { dateText, timeText, year, month, day, hour: Math.min(23, hour), minute: Math.min(59, minute) };
}

function binaryFromValues(values) {
  return values.map((value) => (value === 7 || value === 9 ? "1" : "0")).join("");
}

function changedValues(values) {
  return values.map((value) => {
    if (value === 6) return 7;
    if (value === 9) return 8;
    return value;
  });
}

function hexagramByBinary(binary) {
  const found = BY_BINARY.get(binary);
  if (!found) throw new Error("无法识别卦象");
  return found;
}

function parseSixRelative(text) {
  const match = /^(.{2})([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])([木火土金水])$/.exec(String(text || ""));
  if (!match) return { relative: String(text || ""), stem: "", branch: "", element: "" };
  return { relative: match[1], stem: match[2], branch: match[3], element: match[4] };
}

function linePositionName(index, yang) {
  if (index === 0) return `初${yang ? "九" : "六"}`;
  if (index === 5) return `上${yang ? "九" : "六"}`;
  return `${yang ? "九" : "六"}${LINE_NAMES[index]}`;
}

function buildCoins(value) {
  const heads = value - 6;
  return Array.from({ length: 3 }, (_, index) => (index < heads ? "正" : "反"));
}

function tossLines() {
  return Array.from({ length: 6 }, () => {
    let heads = 0;
    const coins = Array.from({ length: 3 }, () => {
      const head = randomInt(0, 2) === 1;
      if (head) heads += 1;
      return head ? "正" : "反";
    });
    return { value: 6 + heads, coins };
  });
}

function normalizeLines(rawLines) {
  if (rawLines !== undefined && rawLines !== null) {
    if (!Array.isArray(rawLines) || rawLines.length !== 6) throw new Error("六爻需要正好 6 次摇卦结果");
    const values = rawLines.map((value) => Number(value));
    if (!values.every((value) => Number.isInteger(value) && value >= 6 && value <= 9)) {
      throw new Error("每次摇卦的结果只能是 6、7、8、9");
    }
    return values.map((value) => ({ value, coins: buildCoins(value) }));
  }
  return tossLines();
}

function buildLineDetails(values, hexagram, sixRelations, dayGanZhi = "") {
  const dayStemIndex = STEMS.indexOf(String(dayGanZhi || "").slice(0, 1));
  const godStart = SIX_GOD_START[dayStemIndex >= 0 ? dayStemIndex : 0] || 0;
  return values.map((value, index) => {
    const yang = value === 7 || value === 9;
    const parsed = parseSixRelative(sixRelations[index]);
    const classical = hexagram.line_texts[index] || "";
    const image = hexagram.line_images[index] || "";
    return {
      index,
      position: index + 1,
      position_name: linePositionName(index, yang),
      value,
      value_label: VALUE_LABELS[value],
      yin_yang: yang ? "阳" : "阴",
      moving: MOVING_VALUES.has(value),
      six_god: SIX_GODS[(godStart + index) % 6],
      six_relative: parsed.relative,
      gan_zhi: `${parsed.stem}${parsed.branch}`,
      element: parsed.element,
      text: classical,
      image,
    };
  });
}

function buildSources(hexagram, changed, lineDetails) {
  const sources = [{ source: "《周易》", chapter: `${hexagram.name}卦·卦辞`, quote: hexagram.text }];
  if (hexagram.image) sources.push({ source: "《周易》", chapter: `${hexagram.name}卦·大象`, quote: hexagram.image });
  for (const line of lineDetails.filter((item) => item.moving)) {
    sources.push({ source: "《周易》", chapter: `${hexagram.name}卦·${line.position_name}`, quote: line.text });
    if (line.image) sources.push({ source: "《周易》", chapter: `${hexagram.name}卦·${line.position_name}小象`, quote: line.image });
  }
  if (changed && changed.name !== hexagram.name) {
    sources.push({ source: "《周易》", chapter: `${changed.name}卦·卦辞`, quote: changed.text });
  }
  return sources;
}

export function castLiuyao({ question = "", lines, date, time } = {}) {
  const moment = parseDateTime(date, time);
  const solar = Solar.fromYmdHms(moment.year, moment.month, moment.day, moment.hour, moment.minute, 0);
  const lunar = solar.getLunar();
  const dayGanZhi = lunar.getDayInGanZhiExact();
  const tosses = normalizeLines(lines);
  const values = tosses.map((item) => item.value);
  const originalBinary = binaryFromValues(values);
  const original = hexagramByBinary(originalBinary);
  const changedBinary = binaryFromValues(changedValues(values));
  const changed = changedBinary === originalBinary ? null : hexagramByBinary(changedBinary);
  const meta = 六爻卦.从阳数字符串创建(values.map((value) => String(value - 6)).join(""));
  if (!meta) throw new Error("无法装卦，请重新摇卦");
  const lineDetails = buildLineDetails(values, original, meta.六亲干支五行, dayGanZhi);
  const movingLines = lineDetails.filter((line) => line.moving);
  return {
    question: String(question || "").trim().slice(0, 800),
    date: moment.dateText,
    time: moment.timeText,
    day_gan_zhi: dayGanZhi,
    xun_kong: lunar.getDayXunKong(),
    tosses: tosses.map((item, index) => ({
      index,
      position: index + 1,
      value: item.value,
      coins: item.coins,
      label: VALUE_LABELS[item.value],
      yin_yang: item.value === 7 || item.value === 9 ? "阳" : "阴",
      moving: MOVING_VALUES.has(item.value),
    })),
    original: {
      number: original.number,
      name: original.name,
      symbol: original.symbol,
      binary: originalBinary,
      text: original.text,
      tuan: original.tuan,
      image: original.image,
      palace: meta.宫,
      element: meta.五行,
      palace_info: meta.宫位信息,
      six_clash: meta.六冲六合 || "",
      shi_line: meta.世爻 + 1,
      ying_line: meta.应爻 + 1,
      lines: lineDetails,
    },
    changed: changed ? {
      number: changed.number,
      name: changed.name,
      symbol: changed.symbol,
      binary: changedBinary,
      text: changed.text,
      image: changed.image,
    } : null,
    moving_lines: movingLines,
    sources: buildSources(original, changed, lineDetails),
    disclaimer: DISCLAIMER,
  };
}

export function summarizeLiuyaoForPrompt(cast) {
  if (!cast) return "";
  const original = cast.original || {};
  const lines = (original.lines || []).map((line) => `${line.position_name}（${line.value_label}${line.moving ? "·动" : ""}）${line.six_god} ${line.six_relative}${line.element}：${line.text}${line.image ? ` 小象：${line.image}` : ""}`).join("\n");
  return `起卦时间：${cast.date} ${cast.time}，日干支${cast.day_gan_zhi}，旬空${cast.xun_kong}
本卦：${original.name}（${original.palace || ""}${original.element || ""}，${original.palace_info || ""}，世爻第${original.shi_line}爻，应爻第${original.ying_line}爻${original.six_clash ? `，${original.six_clash}` : ""}）
卦辞：${original.text}
大象：${original.image}
六爻：
${lines}
动爻：${(cast.moving_lines || []).map((line) => line.position_name).join("、") || "无（静卦）"}
变卦：${cast.changed ? `${cast.changed.name}：${cast.changed.text}` : "无"}`;
}

export { DISCLAIMER as LIUYAO_DISCLAIMER, LINE_NAMES };
