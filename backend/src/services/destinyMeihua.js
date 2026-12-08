// 梅花易数：以农历年支、月、日、时起上下卦与动爻，展示本卦、互卦、变卦与体用关系。
// 排卦是确定性的；解读只作传统文化与自我反思参考。
import fs from "node:fs";
import { Solar } from "lunar-javascript";

const HEXAGRAMS = JSON.parse(fs.readFileSync(new URL("../data/ichingHexagrams.json", import.meta.url), "utf8"));
const BY_BINARY = new Map(HEXAGRAMS.map((hexagram) => [hexagram.lines.join(""), hexagram]));
const DISCLAIMER = "梅花易数属于传统文化与自我反思工具，不构成对具体事件、医疗、法律、投资、婚姻或人身安全的确定性判断；请把卦象当作整理问题和行动的一个视角。";
const ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

// 先天八卦数：乾一、兑二、离三、震四、巽五、坎六、艮七、坤八。
// lines 按“初爻→上爻”排列。
const TRIGRAMS = [
  { number: 1, name: "乾", nature: "天", element: "金", lines: [1, 1, 1], direction: "西北", image: "天行健" },
  { number: 2, name: "兑", nature: "泽", element: "金", lines: [1, 1, 0], direction: "西", image: "泽上有水" },
  { number: 3, name: "离", nature: "火", element: "火", lines: [1, 0, 1], direction: "南", image: "明两作离" },
  { number: 4, name: "震", nature: "雷", element: "木", lines: [1, 0, 0], direction: "东", image: "雷出地奋" },
  { number: 5, name: "巽", nature: "风", element: "木", lines: [0, 1, 1], direction: "东南", image: "随风巽" },
  { number: 6, name: "坎", nature: "水", element: "水", lines: [0, 1, 0], direction: "北", image: "水洊至" },
  { number: 7, name: "艮", nature: "山", element: "土", lines: [0, 0, 1], direction: "东北", image: "兼山艮" },
  { number: 8, name: "坤", nature: "地", element: "土", lines: [0, 0, 0], direction: "西南", image: "地势坤" },
];
const TRIGRAM_BY_LINES = new Map(TRIGRAMS.map((item) => [item.lines.join(""), item]));

const ELEMENT_CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
const ELEMENT_GENERATES = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };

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

function hexagramByBinary(binary) {
  const found = BY_BINARY.get(binary);
  if (!found) throw new Error("无法识别卦象");
  return found;
}

function trigramForNumber(value) {
  const index = ((value - 1) % 8 + 8) % 8;
  return TRIGRAMS[index];
}

function trigramForLines(lines) {
  return TRIGRAM_BY_LINES.get(lines.join("")) || null;
}

function relationOf(bodyElement, useElement) {
  if (bodyElement === useElement) {
    return { key: "same", label: "体用比和", summary: "体用同属一行，节奏相对一致；重点在把力量用在一个方向上，避免原地打转。" };
  }
  if (ELEMENT_GENERATES[bodyElement] === useElement) {
    return { key: "body-generates-use", label: "体生用（泄）", summary: "你在为这件事持续投入，容易付出多于回报；先确认投入是否有边界和反馈。" };
  }
  if (ELEMENT_GENERATES[useElement] === bodyElement) {
    return { key: "use-generates-body", label: "用生体（助）", summary: "外部条件对你有滋养，适合借力推进；但要分清哪些是真实支持，哪些只是期待。" };
  }
  if (ELEMENT_CONTROLS[bodyElement] === useElement) {
    return { key: "body-controls-use", label: "体克用（耗）", summary: "你有能力推动这件事，但会比较耗神；控制节奏、别把所有责任都揽过来。" };
  }
  return { key: "use-controls-body", label: "用克体（压力）", summary: "外部压力偏强，硬推容易受挫；先补条件、找支持，再决定推进速度。" };
}

function movingLineName(index, yang) {
  const positions = ["初", "二", "三", "四", "五", "上"];
  if (index === 0) return `初${yang ? "九" : "六"}`;
  if (index === 5) return `上${yang ? "九" : "六"}`;
  return `${yang ? "九" : "六"}${positions[index]}`;
}

export function castMeihua({ question = "", date, time } = {}) {
  const moment = parseMoment(date, time);
  const solar = Solar.fromYmdHms(moment.year, moment.month, moment.day, moment.hour, moment.minute, 0);
  const lunar = solar.getLunar();
  const yearNumber = Math.max(1, ZHI.indexOf(lunar.getYearZhi()) + 1);
  const monthNumber = Math.max(1, Math.abs(lunar.getMonth()));
  const dayNumber = Math.max(1, lunar.getDay());
  const hourNumber = Math.max(1, ZHI.indexOf(lunar.getTimeZhi()) + 1);
  const upperSum = yearNumber + monthNumber + dayNumber;
  const lowerSum = upperSum + hourNumber;
  const movingNumber = ((lowerSum - 1) % 6) + 1;
  const upper = trigramForNumber(upperSum);
  const lower = trigramForNumber(lowerSum);
  const originalBinary = [...lower.lines, ...upper.lines];
  const changedBinary = originalBinary.map((line, index) => (index === movingNumber - 1 ? (line ? 0 : 1) : line));
  const mutualBinary = [...originalBinary.slice(1, 4), ...originalBinary.slice(2, 5)];
  const original = hexagramByBinary(originalBinary.join(""));
  const changed = hexagramByBinary(changedBinary.join(""));
  const mutual = hexagramByBinary(mutualBinary.join(""));
  const movingLineYang = originalBinary[movingNumber - 1] === 1;
  const movingInLower = movingNumber <= 3;
  const bodyTrigram = movingInLower ? upper : lower;
  const useTrigram = movingInLower ? lower : upper;
  const relation = relationOf(bodyTrigram.element, useTrigram.element);
  const movingText = original.line_texts?.[movingNumber - 1] || "";
  const movingImage = original.line_images?.[movingNumber - 1] || "";
  return {
    method: "梅花易数 · 时间起卦",
    question: cleanText(question, 800),
    date: moment.dateText,
    time: moment.timeText,
    lunar_date: `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    day_gan_zhi: lunar.getDayInGanZhiExact(),
    numbers: {
      year_zhi: lunar.getYearZhi(),
      year: yearNumber,
      month: monthNumber,
      day: dayNumber,
      hour_zhi: lunar.getTimeZhi(),
      hour: hourNumber,
      upper_sum: upperSum,
      lower_sum: lowerSum,
      moving: movingNumber,
    },
    upper: { number: upper.number, name: upper.name, nature: upper.nature, element: upper.element, direction: upper.direction, image: upper.image },
    lower: { number: lower.number, name: lower.name, nature: lower.nature, element: lower.element, direction: lower.direction, image: lower.image },
    original: {
      number: original.number,
      name: original.name,
      symbol: original.symbol,
      binary: originalBinary.join(""),
      text: original.text,
      image: original.image,
      upper: upper.name,
      lower: lower.name,
    },
    mutual: { number: mutual.number, name: mutual.name, symbol: mutual.symbol, text: mutual.text, image: mutual.image },
    changed: { number: changed.number, name: changed.name, symbol: changed.symbol, binary: changedBinary.join(""), text: changed.text, image: changed.image },
    moving_line: {
      number: movingNumber,
      name: movingLineName(movingNumber - 1, movingLineYang),
      yin_yang: movingLineYang ? "阳" : "阴",
      text: movingText,
      image: movingImage,
    },
    body_use: {
      body: { trigram: bodyTrigram.name, nature: bodyTrigram.nature, element: bodyTrigram.element },
      use: { trigram: useTrigram.name, nature: useTrigram.nature, element: useTrigram.element },
      relation: relation.label,
      relation_key: relation.key,
      summary: relation.summary,
    },
    sources: [
      { source: "《周易》", chapter: `${original.name}卦·卦辞`, quote: original.text },
      ...(original.image ? [{ source: "《周易》", chapter: `${original.name}卦·大象`, quote: original.image }] : []),
      ...(movingText ? [{ source: "《周易》", chapter: `${original.name}卦·${movingLineName(movingNumber - 1, movingLineYang)}`, quote: movingText }] : []),
      ...(changed.name !== original.name ? [{ source: "《周易》", chapter: `${changed.name}卦·卦辞`, quote: changed.text }] : []),
    ],
    disclaimer: DISCLAIMER,
  };
}

export function summarizeMeihuaForPrompt(cast) {
  if (!cast) return "";
  return `起卦时间：${cast.date} ${cast.time}（${cast.lunar_date}，日干支${cast.day_gan_zhi}）
起卦数：年支${cast.numbers.year}、月${cast.numbers.month}、日${cast.numbers.day}、时支${cast.numbers.hour}；上卦${cast.upper.name}（${cast.upper.nature}${cast.upper.element}），下卦${cast.lower.name}（${cast.lower.nature}${cast.lower.element}），动爻第${cast.moving_line.number}爻。
本卦：${cast.original.name}（${cast.original.symbol}）——${cast.original.text}
大象：${cast.original.image}
动爻：${cast.moving_line.name}——${cast.moving_line.text}
互卦：${cast.mutual.name}（${cast.mutual.text}）
变卦：${cast.changed.name}（${cast.changed.text}）
体用：体卦${cast.body_use.body.trigram}${cast.body_use.body.element}，用卦${cast.body_use.use.trigram}${cast.body_use.use.element}，${cast.body_use.relation}。`;
}

export { DISCLAIMER as MEIHUA_DISCLAIMER };
