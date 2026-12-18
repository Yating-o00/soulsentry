// 全后端统一时间口径：北京时间（Asia/Shanghai，UTC+8）。
// 不依赖服务器或用户设备时区，所有日期键、时刻、星期、提示词时间上下文都从这里取。

export const CHINA_TIME_ZONE = "Asia/Shanghai";
export const CHINA_TIME_CONTEXT_MARKER = "【当前时间（系统统一口径：北京时间 Asia/Shanghai，UTC+8）】";
const DAY_MS = 24 * 3600 * 1000;
const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const WEEK_ORDER = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

const pad = (n) => String(n).padStart(2, "0");

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CHINA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function toDate(input) {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? new Date() : input;
  if (input === undefined || input === null || input === "") return new Date();
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** 获取任意时刻在北京时间下的年月日时分秒与日期键。 */
export function chinaParts(input = new Date()) {
  const date = toDate(input);
  const map = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const dateKey = `${map.year}-${map.month}-${map.day}`;
  return {
    year,
    month,
    day,
    hour,
    minute: map.minute,
    second: map.second,
    date: dateKey,
    time: `${hour}:${map.minute}`,
    timeWithSeconds: `${hour}:${map.minute}:${map.second}`,
    dateTime: `${dateKey} ${hour}:${map.minute}`,
    weekday: WEEKDAY_LABELS[dow],
    weekdayDow: dow,
    monthDay: `${month}月${day}日`,
  };
}

/** 北京时间今日（或偏移 offsetDays 天）的日期键 YYYY-MM-DD。 */
export function chinaDate(input = new Date(), offsetDays = 0) {
  const p = chinaParts(input);
  if (!offsetDays) return p.date;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + offsetDays));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 北京时间此刻的 HH:mm。 */
export function chinaTime(input = new Date()) {
  return chinaParts(input).time;
}

/** 北京时间此刻的 YYYY-MM-DD HH:mm。 */
export function chinaDateTime(input = new Date()) {
  return chinaParts(input).dateTime;
}

/** 北京时间此刻的完整可读时间，用于提示词与展示。 */
export function chinaNowText(input = new Date()) {
  const p = chinaParts(input);
  return `${p.date} ${p.weekday} ${p.time}（北京时间 UTC+8）`;
}

/** 北京时间日期键对应的 UTC 起止区间 [start, end)。 */
export function chinaDayRange(dateStr) {
  const key = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || "")) ? dateStr : chinaDate();
  const start = new Date(`${key}T00:00:00+08:00`);
  return [start, new Date(start.getTime() + DAY_MS)];
}

function dateKeyToUtcDate(key) {
  const [y, m, d] = String(key).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function utcDateToDateKey(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function shiftDateKey(key, days) {
  const d = dateKeyToUtcDate(key);
  d.setUTCDate(d.getUTCDate() + days);
  return utcDateToDateKey(d);
}

/** 预计算常用相对日期锚点，供模型/规划器统一使用。 */
export function chinaAnchors(input = new Date()) {
  const p = chinaParts(input);
  const today = p.date;
  const todayMonIdx = (p.weekdayDow + 6) % 7;
  const thisWeek = {};
  const nextWeek = {};
  for (let i = 0; i < 7; i += 1) {
    thisWeek[WEEK_ORDER[i]] = shiftDateKey(today, i - todayMonIdx);
    nextWeek[WEEK_ORDER[i]] = shiftDateKey(today, i - todayMonIdx + 7);
  }
  let nextYear = p.year;
  let nextMonth = p.month + 1;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  const nextMonthFirstKey = `${nextYear}-${pad(nextMonth)}-01`;
  const firstDow = dateKeyToUtcDate(nextMonthFirstKey).getUTCDay();
  const nextMonthFirst = {};
  for (let i = 0; i < 7; i += 1) {
    const targetDow = (i + 1) % 7;
    const diff = (targetDow - firstDow + 7) % 7;
    nextMonthFirst[WEEK_ORDER[i]] = shiftDateKey(nextMonthFirstKey, diff);
  }
  const nextMonthEnd = utcDateToDateKey(new Date(Date.UTC(nextYear, nextMonth, 0)));
  return {
    today,
    tomorrow: shiftDateKey(today, 1),
    dayAfterTomorrow: shiftDateKey(today, 2),
    threeDaysLater: shiftDateKey(today, 3),
    weekLater: shiftDateKey(today, 7),
    thisWeek,
    nextWeek,
    nextMonthFirst,
    nextMonthEnd,
  };
}

/** 注入所有模型调用的统一时间上下文，避免生成内容使用模型记忆里的旧日期。 */
export function chinaTimePromptContext(input = new Date()) {
  const p = chinaParts(input);
  const a = chinaAnchors(input);
  return [
    CHINA_TIME_CONTEXT_MARKER,
    `现在：${p.date} ${p.weekday} ${p.time}`,
    `今天=${a.today}，明天=${a.tomorrow}，后天=${a.dayAfterTomorrow}，大后天=${a.threeDaysLater}，一周后=${a.weekLater}`,
    `本周：${WEEK_ORDER.map((label) => `${label}=${a.thisWeek[label]}`).join(" ")}`,
    `下周：${WEEK_ORDER.map((label) => `${label}=${a.nextWeek[label]}`).join(" ")}`,
    `下月月底=${a.nextMonthEnd}`,
    "规则：所有相对时间（今天/明天/后天/本周/下周/X点/X分钟后等）、生成计划/日程/截止时间/问事应期时，一律以这个北京时间为基准；需要日期用 YYYY-MM-DD，需要时刻用 HH:mm（+08:00 时区 ISO）；不要使用模型记忆里的旧年份或旧日期。若用户输入、图片或文件里明确写了某个日期/时间，以原文为准，不要用当前时间覆盖。",
  ].join("\n");
}

/**
 * 给模型 messages 注入统一北京时间上下文：
 * - 已有 system 消息：追加到 system 内容后；
 * - 没有 system 消息：在最前面补一条 system；
 * - 已有同一标记时跳过，避免重复。
 */
export function withChinaTimeContext(messages, input = new Date()) {
  if (!Array.isArray(messages) || messages.length === 0) return messages;
  const already = messages.some((message) => {
    const content = message?.content;
    if (typeof content === "string") return content.includes(CHINA_TIME_CONTEXT_MARKER);
    if (Array.isArray(content)) return content.some((part) => typeof part?.text === "string" && part.text.includes(CHINA_TIME_CONTEXT_MARKER));
    return false;
  });
  if (already) return messages;
  const context = chinaTimePromptContext(input);
  const next = messages.map((message) => ({ ...message }));
  const systemIndex = next.findIndex((message) => message?.role === "system");
  if (systemIndex >= 0) {
    const system = next[systemIndex];
    if (Array.isArray(system.content)) {
      next[systemIndex] = { ...system, content: [...system.content, { type: "text", text: context }] };
    } else {
      const base = typeof system.content === "string" ? system.content.trimEnd() : "";
      next[systemIndex] = { ...system, content: base ? `${base}\n\n${context}` : context };
    }
    return next;
  }
  next.unshift({ role: "system", content: context });
  return next;
}
