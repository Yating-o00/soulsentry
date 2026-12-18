// 学习搭子的学习计划与番茄钟纯数据层：不依赖 React / 网络 / 浏览器与 Node 特有 API，
// 前端页面、聊天指令、后端附件识别和主对话框能力共用同一套解析、排期、状态与计时规则。

export const STUDY_PLAN_MAX_TASKS = 120;
export const STUDY_PLAN_STATUSES = ["pending", "done", "partial", "skipped"];
export const STUDY_PLAN_STATUS_LABELS = { pending: "待执行", done: "已完成", partial: "做了一部分", skipped: "先跳过" };
export const STUDY_TIMER_DEFAULT_FOCUS_MINUTES = 25;
export const STUDY_TIMER_DEFAULT_BREAK_MINUTES = 5;

const pad2 = (value) => String(value).padStart(2, "0");
const isObj = (value) => value && typeof value === "object" && !Array.isArray(value);
const clampNumber = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
};

/* ---------- 日期与文本工具 ---------- */

/** 北京时间日期键 YYYY-MM-DD。 */
export function studyPlanDateKey(input = new Date()) {
  const date = input instanceof Date ? input : new Date(input);
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Date(safe.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

export function validPlanDateKey(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function addPlanDays(dateKey, amount = 1) {
  const base = validPlanDateKey(dateKey) || studyPlanDateKey();
  const [year, month, day] = base.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + Number(amount || 0)));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

function normalizePlanDigits(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .replace(/[０-９]/g, (character) => String(character.charCodeAt(0) - 65296))
    .replace(/：/g, ":")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/([㐀-鿿])[ \t ]+(?=[㐀-鿿])/g, "$1")
    .replace(/[ \t ]+([:，,。；;])/g, "$1")
    .replace(/:[ \t ]+/g, ":");
}

function compactText(value, max = 200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function normalizeTimeText(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || "").trim());
  if (!match) return "";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return "";
  return `${pad2(hour)}:${pad2(minute)}`;
}

function clockMinutes(time) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function minutesToClock(minutes) {
  const safe = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  return `${pad2(Math.floor(safe / 60))}:${pad2(safe % 60)}`;
}

/* ---------- 学习计划解析与排期 ---------- */

const WEEKDAY_MAP = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

function readPlanDate(line, startDate) {
  const relative = line.match(/今天|明天|后天/);
  if (relative) {
    const amount = relative[0] === "明天" ? 1 : relative[0] === "后天" ? 2 : 0;
    return { date: addPlanDays(startDate, amount), match: relative[0] };
  }
  const dayNumber = line.match(/(?:^|[\s，,；;|])第\s*(\d{1,3})\s*[天日]/) || line.match(/^\s*(?:Day|DAY|day)\s*(\d{1,3})\b/);
  if (dayNumber) {
    const offset = Math.max(0, Math.min(365, Number(dayNumber[1]) - 1));
    return { date: addPlanDays(startDate, offset), match: dayNumber[0].trim() };
  }
  const full = line.match(/(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*日?/);
  if (full) {
    const date = validPlanDateKey(`${full[1]}-${pad2(Number(full[2]))}-${pad2(Number(full[3]))}`);
    if (date) return { date, match: full[0] };
  }
  const chinese = line.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
  const numeric = !chinese ? line.match(/(?<![\d:])(\d{1,2})[/.](\d{1,2})(?![\d:])(?!\s*(?:小时|分钟|分|h|hour|min))/i) : null;
  if (chinese || numeric) {
    const match = chinese || numeric;
    const start = new Date(`${startDate}T12:00:00Z`);
    let year = start.getUTCFullYear();
    let date = validPlanDateKey(`${year}-${pad2(Number(match[1]))}-${pad2(Number(match[2]))}`);
    if (date && addPlanDays(date, 180) < startDate) {
      year += 1;
      date = validPlanDateKey(`${year}-${pad2(Number(match[1]))}-${pad2(Number(match[2]))}`);
    }
    if (date) return { date, match: match[0] };
  }
  const weekday = line.match(/(下周|这周|本周)?\s*(?:周|星期)([一二三四五六日天])/);
  if (weekday) {
    const target = WEEKDAY_MAP[weekday[2]];
    const start = new Date(`${startDate}T12:00:00Z`);
    const diff = (target - start.getUTCDay() + 7) % 7;
    const extra = weekday[1] === "下周" ? 7 : 0;
    return { date: addPlanDays(startDate, diff + extra), match: weekday[0] };
  }
  return null;
}

function adjustHour(hour, period, fallbackPeriod = "") {
  const marker = period || fallbackPeriod;
  if (!marker) return hour;
  if (/下午|晚上|傍晚|晚间/.test(marker) && hour < 12) return hour + 12;
  if (/中午/.test(marker) && hour >= 1 && hour < 11) return hour + 12;
  if (/上午|早上|早晨|凌晨/.test(marker) && hour === 12) return 0;
  return hour;
}

function readPlanTime(line) {
  const range = line.match(/(上午|早上|早晨|凌晨|中午|下午|晚上|傍晚)?\s*(\d{1,2})(?::(\d{1,2})|点(半|\d{1,2})?)?\s*(?:-|–|—|~|～|到|至)\s*(上午|早上|早晨|凌晨|中午|下午|晚上|傍晚)?\s*(\d{1,2})(?::(\d{1,2})|点(半|\d{1,2})?)?/);
  if (range) {
    const startHourRaw = Number(range[2]);
    const endHourRaw = Number(range[6]);
    const startMinute = Number(range[3] ?? (range[4] === "半" ? 30 : range[4] ?? 0));
    const endMinute = Number(range[7] ?? (range[8] === "半" ? 30 : range[8] ?? 0));
    const startHour = adjustHour(startHourRaw, range[1], "");
    const endHour = adjustHour(endHourRaw, range[5], range[1]);
    const duration = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
    if (startHour >= 0 && startHour < 24 && endHour >= 0 && endHour < 24 && startMinute < 60 && endMinute < 60 && duration > 0 && duration <= 720) {
      return {
        time: `${pad2(startHour)}:${pad2(startMinute)}`,
        endTime: `${pad2(endHour)}:${pad2(endMinute)}`,
        duration,
        match: range[0],
      };
    }
  }
  const single = line.match(/(上午|早上|早晨|凌晨|中午|下午|晚上|傍晚)?\s*(?<![\d.])(\d{1,2})(?::(\d{1,2})|点(半|\d{1,2})?)(?![\d.])/);
  if (single) {
    const hourRaw = Number(single[2]);
    const minute = Number(single[3] ?? (single[4] === "半" ? 30 : single[4] ?? 0));
    const hour = adjustHour(hourRaw, single[1], "");
    if (hour >= 0 && hour < 24 && minute < 60) {
      return { time: `${pad2(hour)}:${pad2(minute)}`, endTime: "", duration: null, match: single[0] };
    }
  }
  return null;
}

export function parseStudyDurationMinutes(rawText) {
  const text = normalizePlanDigits(rawText);
  if (!text) return null;
  let total = 0;
  let matched = false;
  if (/半\s*(?:个)?小时|半个小时/.test(text)) {
    total += 30;
    matched = true;
  }
  const hourMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:个)?(?:小时|钟头|hours?|hrs?|h\b)/i);
  if (hourMatch) {
    total += Number(hourMatch[1]) * 60;
    matched = true;
  }
  const minMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分|mins?|minutes?)/i);
  if (minMatch) {
    total += Number(minMatch[1]);
    matched = true;
  }
  if (!matched) return null;
  return Math.max(1, Math.min(720, Math.round(total)));
}

function stripDurationTokens(line) {
  return line
    .replace(/(\d+(?:\.\d+)?)\s*(?:个)?(?:分钟|分|mins?|minutes?)/gi, " ")
    .replace(/(\d+(?:\.\d+)?)\s*(?:个)?(?:小时|钟头|hours?|hrs?)/gi, " ")
    .replace(/半个?小时/g, " ")
    .replace(/(\d+(?:\.\d+)?)\s*h\b/gi, " ");
}

function scheduleMissingTimes(drafts, options) {
  const dayStart = clockMinutes(options.dayStart) ?? 19 * 60;
  const dates = [...new Set(drafts.map((draft) => draft.date))];
  for (const date of dates) {
    const dayTasks = drafts.filter((draft) => draft.date === date);
    const occupied = dayTasks
      .filter((task) => task.time)
      .map((task) => ({
        start: clockMinutes(task.time) ?? 0,
        end: (clockMinutes(task.time) ?? 0) + (Number(task.duration) || options.defaultDuration || 25),
      }));
    let cursor = dayStart;
    for (const task of dayTasks) {
      if (task.time) continue;
      let start = cursor;
      let guard = 0;
      while (guard < 60) {
        const conflict = occupied.find((interval) => start < interval.end && start + task.duration > interval.start);
        if (!conflict) break;
        start = Math.max(start, conflict.end + 10);
        guard += 1;
      }
      start = Math.min(start, 23 * 60 + 30 - task.duration);
      task.time = minutesToClock(Math.max(0, start));
      occupied.push({ start, end: start + task.duration });
      cursor = start + task.duration + 10;
    }
  }
  return drafts;
}

const PLAN_HEADER_KEY_RE = /^(日期|时间|星期|学习计划|学习计划表|学习规划|学习规划表|手写学习计划|计划表|每日安排|课程表|安排表|一周学习计划表|date|time|task|content|duration|notes)$/i;
const PLAN_COLUMN_HEADER_RE = /^(?:日期|时间|星期|学习内容|学习任务|任务内容|内容|时长|备注|安排|天数|完成情况|date|time|task|content|duration|notes)+$/i;
const PLAN_TITLE_STOP_RE = /^(日期|时间|安排|内容|备注|任务|学习计划|学习内容|时长)$/;

/** 把识别/粘贴的文字解析成学习任务草稿，并补齐缺失的日期、开始时间和时长。 */
export function parsePlanTextWithMeta(source, startDate = studyPlanDateKey(), perDay = 2, options = {}) {
  const safeStart = validPlanDateKey(startDate) || studyPlanDateKey();
  const safePerDay = Math.max(1, Math.min(8, Math.round(Number(perDay) || 2)));
  const defaultDuration = Math.max(5, Math.min(720, Math.round(Number(options.defaultDuration) || 25)));
  const dayStart = normalizeTimeText(options.dayStart) || "19:00";
  const normalized = normalizePlanDigits(source);
  const lines = normalized
    .split(/\n|[；;]+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const drafts = [];
  let unscheduled = 0;
  let explicitDateCount = 0;
  let explicitTimeCount = 0;
  for (const original of lines.slice(0, 260)) {
    const headerKey = original.replace(/[|\s,，]/g, "");
    if (PLAN_HEADER_KEY_RE.test(headerKey) || PLAN_COLUMN_HEADER_RE.test(headerKey)) continue;
    let line = original.replace(/^\s*(?:[-*•·●○]|\d{1,2}[、.)．])\s*/, "");
    const date = readPlanDate(line, safeStart);
    if (date) line = line.replace(date.match, " ");
    const time = readPlanTime(line);
    const durationMinutes = parseStudyDurationMinutes(line);
    if (time) line = line.replace(time.match, " ");
    if (durationMinutes != null) line = stripDurationTokens(line);
    const title = line
      .replace(/[|\t]+/g, " ")
      .replace(/[,，]{2,}/g, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/^[\s:：、，,.\-—]+|[\s:：、，,.\-—]+$/g, "")
      .trim();
    if (!title || title.length < 1 || PLAN_TITLE_STOP_RE.test(title)) continue;
    if (drafts.some((draft) => draft.title === title && draft.date === (date?.date || "") && draft.time === (time?.time || ""))) continue;
    let duration = defaultDuration;
    if (time?.duration) duration = time.duration;
    if (durationMinutes != null) duration = durationMinutes;
    const scheduledDate = date?.date ?? addPlanDays(safeStart, Math.floor(unscheduled / safePerDay));
    if (date?.date) explicitDateCount += 1;
    else unscheduled += 1;
    if (time?.time) explicitTimeCount += 1;
    drafts.push({
      title: title.slice(0, 120),
      date: scheduledDate,
      time: time?.time || "",
      duration: Math.max(5, Math.min(720, Math.round(duration))),
      details: "",
    });
    if (drafts.length >= STUDY_PLAN_MAX_TASKS) break;
  }
  scheduleMissingTimes(drafts, { dayStart, defaultDuration });
  return {
    drafts,
    meta: {
      start_date: safeStart,
      per_day: safePerDay,
      day_start: dayStart,
      default_duration: defaultDuration,
      explicit_date_count: explicitDateCount,
      explicit_time_count: explicitTimeCount,
      line_count: lines.length,
    },
  };
}

export function parsePlanText(source, startDate = studyPlanDateKey(), perDay = 2, options = {}) {
  return parsePlanTextWithMeta(source, startDate, perDay, options).drafts;
}

/** 把 AI 或手动整理出的任务补齐日期、时间并排序（不丢弃已有时间）。 */
export function schedulePlanDrafts(rawDrafts, startDate = studyPlanDateKey(), perDay = 2, options = {}) {
  const safeStart = validPlanDateKey(startDate) || studyPlanDateKey();
  const safePerDay = Math.max(1, Math.min(8, Math.round(Number(perDay) || 2)));
  const defaultDuration = Math.max(5, Math.min(720, Math.round(Number(options.defaultDuration) || 25)));
  const dayStart = normalizeTimeText(options.dayStart) || "19:00";
  const drafts = [];
  let unscheduled = 0;
  for (const raw of Array.isArray(rawDrafts) ? rawDrafts : []) {
    if (!raw || typeof raw !== "object") continue;
    const title = compactText(raw.title || raw.name || raw.task || raw.content, 120);
    if (!title) continue;
    const date = validPlanDateKey(raw.date) || addPlanDays(safeStart, Math.floor(unscheduled / safePerDay));
    if (!validPlanDateKey(raw.date)) unscheduled += 1;
    const time = normalizeTimeText(raw.time);
    const duration = Math.max(5, Math.min(720, Math.round(Number(raw.duration) || defaultDuration)));
    drafts.push({ title, date, time, duration, details: compactText(raw.details || raw.note, 300) });
    if (drafts.length >= STUDY_PLAN_MAX_TASKS) break;
  }
  scheduleMissingTimes(drafts, { dayStart, defaultDuration });
  return drafts;
}

/* ---------- 学习计划状态 ---------- */

export function defaultPlanSettings(today = studyPlanDateKey()) {
  return { start_date: validPlanDateKey(today) || studyPlanDateKey(), per_day: 2, day_start: "19:00", default_duration: 25 };
}

export function normalizePlanSettings(raw, today = studyPlanDateKey()) {
  const source = isObj(raw) ? raw : {};
  return {
    start_date: validPlanDateKey(source.start_date) || validPlanDateKey(today) || studyPlanDateKey(),
    per_day: Math.max(1, Math.min(8, Math.round(Number(source.per_day) || 2))),
    day_start: normalizeTimeText(source.day_start) || "19:00",
    default_duration: Math.max(5, Math.min(720, Math.round(Number(source.default_duration) || 25))),
  };
}

export function sanitizePlanTask(raw, index = 0) {
  const source = isObj(raw) ? raw : {};
  const title = compactText(source.title || source.content, 100);
  const date = validPlanDateKey(source.date);
  if (!title || !date) return null;
  const status = STUDY_PLAN_STATUSES.includes(source.status) ? source.status : "pending";
  const task = {
    id: compactText(source.id, 64) || `plan_${Date.now().toString(36)}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    date,
    time: normalizeTimeText(source.time),
    duration: Math.max(5, Math.min(720, Math.round(Number(source.duration) || 25))),
    details: compactText(source.details, 200),
    status,
    source: compactText(source.source, 20) || "manual",
  };
  if (source.checkinAt) task.checkinAt = compactText(source.checkinAt, 40);
  if (source.feedback) task.feedback = compactText(source.feedback, 200);
  if (source.created_at) task.created_at = compactText(source.created_at, 40);
  return task;
}

export function sortPlanTasks(tasks = []) {
  return [...(Array.isArray(tasks) ? tasks : [])].sort((a, b) => {
    const dateCompare = String(a?.date || "").localeCompare(String(b?.date || ""));
    if (dateCompare !== 0) return dateCompare;
    const timeCompare = String(a?.time || "99:99").localeCompare(String(b?.time || "99:99"));
    if (timeCompare !== 0) return timeCompare;
    return String(a?.id || "").localeCompare(String(b?.id || ""));
  });
}

export function sanitizeStudyPlan(raw, today = studyPlanDateKey()) {
  const source = isObj(raw) ? raw : {};
  const tasks = sortPlanTasks(
    (Array.isArray(source.tasks) ? source.tasks : [])
      .map((task, index) => sanitizePlanTask(task, index))
      .filter(Boolean)
      .slice(0, STUDY_PLAN_MAX_TASKS)
  );
  return {
    tasks,
    settings: normalizePlanSettings(source.settings, today),
    updated_at: compactText(source.updated_at, 40) || "",
    imported_at: compactText(source.imported_at, 40) || "",
    source: compactText(source.source, 20) || "",
  };
}

export function createPlanTasksFromDrafts(drafts = [], { source = "manual", now = new Date() } = {}) {
  const stamp = now instanceof Date ? now : new Date(now);
  const iso = stamp.toISOString();
  const baseId = stamp.getTime().toString(36);
  const out = [];
  (Array.isArray(drafts) ? drafts : []).forEach((raw, index) => {
    const draft = isObj(raw) ? raw : {};
    const task = sanitizePlanTask({
      ...draft,
      id: draft.id || `plan_${baseId}_${index}_${Math.random().toString(36).slice(2, 6)}`,
      status: draft.status || "pending",
      source: draft.source || source,
      created_at: draft.created_at || iso,
    }, index);
    if (task) out.push(task);
  });
  return out;
}

/** 追加任务到已有计划（默认保留旧任务，只跳过日期/时间/标题完全相同的重复项）。 */
export function mergePlanTasks(existingTasks = [], drafts = [], options = {}) {
  const source = compactText(options.source, 20) || "upload";
  const max = Math.max(1, Number(options.max) || STUDY_PLAN_MAX_TASKS);
  const existing = (Array.isArray(existingTasks) ? existingTasks : [])
    .map((task, index) => sanitizePlanTask(task, index))
    .filter(Boolean);
  const seen = new Set(existing.map((task) => `${task.date}|${task.time}|${task.title}`));
  const incoming = createPlanTasksFromDrafts(drafts, { source, now: options.now || new Date() });
  const added = [];
  let skipped = 0;
  for (const task of incoming) {
    const key = `${task.date}|${task.time}|${task.title}`;
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    added.push(task);
  }
  const room = Math.max(0, max - existing.length);
  const accepted = added.slice(0, room);
  const truncated = added.length - accepted.length;
  return {
    tasks: sortPlanTasks([...existing, ...accepted]),
    added: accepted.length,
    skipped: skipped + truncated,
    truncated,
  };
}

export function todayPlanTasks(tasks = [], date = studyPlanDateKey()) {
  return sortPlanTasks((Array.isArray(tasks) ? tasks : []).filter((task) => task?.date === date));
}

export function planTaskProgress(tasks = [], date = studyPlanDateKey()) {
  const list = date ? todayPlanTasks(tasks, date) : (Array.isArray(tasks) ? tasks : []);
  const counts = { total: list.length, pending: 0, done: 0, partial: 0, skipped: 0 };
  for (const task of list) {
    const status = STUDY_PLAN_STATUSES.includes(task?.status) ? task.status : "pending";
    counts[status] += 1;
  }
  return counts;
}

export function updatePlanTaskStatus(tasks = [], id, status, nowIso = new Date().toISOString()) {
  if (!STUDY_PLAN_STATUSES.includes(status)) return { tasks: sortPlanTasks(tasks), task: null };
  let changedTask = null;
  const next = (Array.isArray(tasks) ? tasks : []).map((raw, index) => {
    const task = sanitizePlanTask(raw, index);
    if (!task || task.id !== id) return task;
    const updated = { ...task, status };
    if (status === "pending") {
      delete updated.checkinAt;
      delete updated.feedback;
    } else {
      updated.checkinAt = compactText(nowIso, 40);
    }
    changedTask = updated;
    return updated;
  }).filter(Boolean);
  return { tasks: sortPlanTasks(next), task: changedTask };
}

export function movePlanTask(tasks = [], id, date) {
  const safeDate = validPlanDateKey(date);
  if (!safeDate) return { tasks: sortPlanTasks(tasks), task: null, changed: false };
  let moved = null;
  const next = (Array.isArray(tasks) ? tasks : []).map((raw, index) => {
    const task = sanitizePlanTask(raw, index);
    if (!task || task.id !== id) return task;
    moved = { ...task, date: safeDate };
    return moved;
  }).filter(Boolean);
  return { tasks: sortPlanTasks(next), task: moved, changed: Boolean(moved) };
}

export function deletePlanTask(tasks = [], id) {
  const list = (Array.isArray(tasks) ? tasks : []).map((task, index) => sanitizePlanTask(task, index)).filter(Boolean);
  const next = list.filter((task) => task.id !== id);
  return { tasks: sortPlanTasks(next), changed: next.length !== list.length };
}

/** 灵活排期：进度快了把下一项待办提前到指定日期；进度慢了把当天待办整体顺延到次日。 */
export function flexPlanSchedule(tasks = [], date, mode = "slow") {
  const safeDate = validPlanDateKey(date) || studyPlanDateKey();
  const list = (Array.isArray(tasks) ? tasks : []).map((task, index) => sanitizePlanTask(task, index)).filter(Boolean);
  if (mode === "fast") {
    const next = sortPlanTasks(list.filter((task) => task.status === "pending" && task.date > safeDate))[0];
    if (!next) {
      return { tasks: sortPlanTasks(list), moved: [], changed: false, message: "后面还没有可提前的待办任务" };
    }
    const updated = list.map((task) => (task.id === next.id ? { ...task, date: safeDate } : task));
    return {
      tasks: sortPlanTasks(updated),
      moved: [{ ...next, date: safeDate }],
      changed: true,
      message: `已把「${next.title}」提前到 ${safeDate}`,
    };
  }
  const pending = list.filter((task) => task.date === safeDate && task.status === "pending");
  if (pending.length === 0) {
    return { tasks: sortPlanTasks(list), moved: [], changed: false, message: "这一天没有需要顺延的待办任务" };
  }
  const tomorrow = addPlanDays(safeDate, 1);
  const updated = list.map((task) => (task.date === safeDate && task.status === "pending" ? { ...task, date: tomorrow } : task));
  return {
    tasks: sortPlanTasks(updated),
    moved: pending.map((task) => ({ ...task, date: tomorrow })),
    changed: true,
    message: `已将 ${pending.length} 项待办顺延到 ${tomorrow}，完成记录不变`,
  };
}

/* ---------- 番茄钟 ---------- */

export function defaultStudyTimer(overrides = {}) {
  const now = Number(overrides.now) || Date.now();
  const focusMinutes = clampNumber(overrides.focusMinutes, 1, 240, STUDY_TIMER_DEFAULT_FOCUS_MINUTES);
  const breakMinutes = clampNumber(overrides.breakMinutes, 1, 120, STUDY_TIMER_DEFAULT_BREAK_MINUTES);
  const mode = overrides.mode === "break" ? "break" : "focus";
  const minutes = mode === "focus" ? focusMinutes : breakMinutes;
  return {
    v: 1,
    mode,
    running: false,
    durationMs: Math.round(minutes * 60000),
    remainingMs: Math.round(minutes * 60000),
    endsAt: null,
    focusMinutes: Math.round(focusMinutes),
    breakMinutes: Math.round(breakMinutes),
    taskId: compactText(overrides.taskId, 64) || null,
    startedAt: null,
    updatedAt: now,
  };
}

export function sanitizeStudyTimer(raw) {
  const source = isObj(raw) ? raw : {};
  const defaults = defaultStudyTimer();
  const rawFocusMinutes = Number(source.focusMinutes);
  const rawBreakMinutes = Number(source.breakMinutes);
  const focusMinutes = rawFocusMinutes > 0
    ? clampNumber(rawFocusMinutes, 1, 240, defaults.focusMinutes)
    : defaults.focusMinutes;
  const breakMinutes = rawBreakMinutes > 0
    ? clampNumber(rawBreakMinutes, 1, 120, defaults.breakMinutes)
    : defaults.breakMinutes;
  const mode = source.mode === "break" ? "break" : "focus";
  const phaseDuration = Math.round((mode === "focus" ? focusMinutes : breakMinutes) * 60000);
  let durationMs = Number(source.durationMs);
  if (!Number.isFinite(durationMs) || durationMs < 60000 || durationMs > 240 * 60000) durationMs = phaseDuration;
  const running = source.running === true && Number.isFinite(Number(source.endsAt)) && Number(source.endsAt) > 0;
  const endsAt = running ? Number(source.endsAt) : null;
  let remainingMs = Number(source.remainingMs);
  if (!Number.isFinite(remainingMs) || remainingMs < 0) remainingMs = durationMs;
  if (!running) remainingMs = Math.max(0, Math.min(durationMs, remainingMs));
  return {
    v: 1,
    mode,
    running,
    durationMs: Math.round(durationMs),
    remainingMs: Math.round(remainingMs),
    endsAt,
    focusMinutes: Math.round(focusMinutes),
    breakMinutes: Math.round(breakMinutes),
    taskId: compactText(source.taskId, 64) || null,
    startedAt: Number.isFinite(Number(source.startedAt)) && Number(source.startedAt) > 0 ? Number(source.startedAt) : null,
    updatedAt: Number.isFinite(Number(source.updatedAt)) ? Number(source.updatedAt) : Date.now(),
  };
}

export function studyTimerRemainingMs(raw, now = Date.now()) {
  const timer = isObj(raw) && raw.v ? raw : sanitizeStudyTimer(raw);
  if (!timer) return 0;
  if (timer.running && Number.isFinite(Number(timer.endsAt))) {
    return Math.max(0, Number(timer.endsAt) - Number(now));
  }
  const duration = Number(timer.durationMs) || 0;
  const remaining = Number(timer.remainingMs);
  return Math.max(0, Number.isFinite(remaining) ? Math.min(duration || remaining, remaining) : duration);
}

export function studyTimerProgress(raw, now = Date.now()) {
  const timer = sanitizeStudyTimer(raw);
  const duration = Math.max(1, timer.durationMs);
  return Math.max(0, Math.min(1, (duration - studyTimerRemainingMs(timer, now)) / duration));
}

export function formatStudyTimerClock(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil(Number(remainingMs || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

/**
 * 按墙钟推进番茄钟：运行中的计时到点后自动切到下一阶段（暂停等待用户开始），
 * 并返回完成的阶段信息供调用方记录专注时长、提醒用户。
 */
export function advanceStudyTimer(raw, now = Date.now()) {
  const timer = sanitizeStudyTimer(raw);
  const ts = Number(now) || Date.now();
  if (!timer.running || !timer.endsAt || ts < timer.endsAt) {
    return { timer, completed: null };
  }
  const endedAtMs = timer.endsAt;
  const completed = {
    id: `study-${timer.mode}-${endedAtMs}`,
    phase: timer.mode,
    minutes: Math.max(1, Math.round(timer.durationMs / 60000)),
    taskId: timer.taskId || null,
    endedAt: new Date(endedAtMs).toISOString(),
    endAtMs: endedAtMs,
  };
  const nextMode = timer.mode === "focus" ? "break" : "focus";
  const nextMinutes = nextMode === "focus" ? timer.focusMinutes : timer.breakMinutes;
  const nextDurationMs = Math.round(nextMinutes * 60000);
  return {
    timer: {
      ...timer,
      mode: nextMode,
      running: false,
      durationMs: nextDurationMs,
      remainingMs: nextDurationMs,
      endsAt: null,
      startedAt: null,
      updatedAt: ts,
    },
    completed,
  };
}

export function startStudyTimer(raw, now = Date.now()) {
  const ts = Number(now) || Date.now();
  const advanced = advanceStudyTimer(raw, ts).timer;
  if (advanced.running) return advanced;
  const remaining = studyTimerRemainingMs(advanced, ts) || advanced.durationMs;
  return sanitizeStudyTimer({
    ...advanced,
    running: true,
    endsAt: ts + Math.max(1000, remaining),
    remainingMs: remaining,
    startedAt: advanced.startedAt || ts,
    updatedAt: ts,
  });
}

export function pauseStudyTimer(raw, now = Date.now()) {
  const ts = Number(now) || Date.now();
  const timer = advanceStudyTimer(raw, ts).timer;
  if (!timer.running) return timer;
  const remaining = studyTimerRemainingMs(timer, ts);
  return sanitizeStudyTimer({
    ...timer,
    running: false,
    endsAt: null,
    remainingMs: remaining,
    updatedAt: ts,
  });
}

export function resetStudyTimer(raw, now = Date.now()) {
  const ts = Number(now) || Date.now();
  const timer = sanitizeStudyTimer(raw);
  const minutes = timer.mode === "focus" ? timer.focusMinutes : timer.breakMinutes;
  const durationMs = Math.round(minutes * 60000);
  return sanitizeStudyTimer({
    ...timer,
    running: false,
    durationMs,
    remainingMs: durationMs,
    endsAt: null,
    startedAt: null,
    updatedAt: ts,
  });
}

export function configureStudyTimer(raw, { minutes, mode, taskId, start = false, now = Date.now() } = {}) {
  const ts = Number(now) || Date.now();
  const timer = sanitizeStudyTimer(raw);
  const nextMode = mode === "break" || mode === "focus" ? mode : timer.mode;
  const fallbackMinutes = nextMode === "focus" ? timer.focusMinutes : timer.breakMinutes;
  const safeMinutes = Math.round(clampNumber(minutes, 1, 240, fallbackMinutes));
  const next = sanitizeStudyTimer({
    ...timer,
    mode: nextMode,
    focusMinutes: nextMode === "focus" ? safeMinutes : timer.focusMinutes,
    breakMinutes: nextMode === "break" ? Math.min(120, safeMinutes) : timer.breakMinutes,
    durationMs: Math.round(Math.min(nextMode === "break" ? 120 : 240, safeMinutes) * 60000),
    remainingMs: Math.round(Math.min(nextMode === "break" ? 120 : 240, safeMinutes) * 60000),
    running: false,
    endsAt: null,
    startedAt: null,
    ...(taskId !== undefined ? { taskId: compactText(taskId, 64) || null } : {}),
    updatedAt: ts,
  });
  return start ? startStudyTimer(next, ts) : next;
}

export function switchStudyTimerMode(raw, mode, now = Date.now()) {
  return configureStudyTimer(raw, { mode, now });
}

export function setStudyTimerTask(raw, taskId) {
  const timer = sanitizeStudyTimer(raw);
  return { ...timer, taskId: compactText(taskId, 64) || null, updatedAt: Date.now() };
}

/* ---------- 专注记录 ---------- */

export function sanitizeFocusSessions(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((entry) => {
      if (!isObj(entry)) return null;
      const minutes = Math.max(1, Math.min(240, Math.round(Number(entry.minutes) || 0)));
      if (!minutes) return null;
      const date = validPlanDateKey(entry.date) || studyPlanDateKey(entry.endedAt);
      if (!date) return null;
      return {
        id: compactText(entry.id, 64) || `focus_${compactText(entry.endedAt, 32)}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        taskId: compactText(entry.taskId, 64) || null,
        minutes,
        endedAt: compactText(entry.endedAt, 40) || new Date().toISOString(),
      };
    })
    .filter(Boolean)
    .slice(0, 200);
}

export function focusMinutesForDate(sessions, date = studyPlanDateKey()) {
  return (Array.isArray(sessions) ? sessions : [])
    .filter((entry) => entry?.date === date)
    .reduce((sum, entry) => sum + Math.max(0, Number(entry.minutes) || 0), 0);
}

/* ---------- 对话指令解析 ---------- */

function extractTaskTitleMatch(text, tasks, { today, includeDone = true } = {}) {
  const source = String(text || "");
  const list = sortPlanTasks(tasks)
    .filter((task) => includeDone || task.status === "pending")
    .map((task, index) => ({ task, index, todayFirst: task.date === today ? 0 : 1, statusRank: task.status === "pending" ? 0 : 1 }))
    .sort((a, b) => a.todayFirst - b.todayFirst || a.statusRank - b.statusRank || a.index - b.index)
    .map((item) => item.task);
  for (const task of list) {
    if (source.includes(task.title)) return task;
  }
  let best = null;
  let bestLength = 0;
  for (const task of list) {
    const segments = [task.title, ...task.title.split(/[：:，,。；;、/（）()【】\[\]\s-]+/)]
      .map((segment) => segment.trim())
      .filter((segment) => segment.length >= 2 && !/^(今天|明天|今天完成|学习|任务|计划|复习|上午|下午|晚上|打卡)$/.test(segment));
    for (const segment of segments) {
      if (source.includes(segment) && segment.length > bestLength) {
        best = task;
        bestLength = segment.length;
      }
    }
  }
  return best;
}

function parseRelativeDatePhrase(rawText, fallbackToday) {
  const text = String(rawText || "").trim();
  if (!text) return null;
  if (/后天/.test(text)) return addPlanDays(fallbackToday, 2);
  if (/明天/.test(text)) return addPlanDays(fallbackToday, 1);
  if (/今天|今日/.test(text)) return fallbackToday;
  const full = text.match(/(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/);
  if (full) return validPlanDateKey(`${full[1]}-${pad2(Number(full[2]))}-${pad2(Number(full[3]))}`);
  const md = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
  if (md) {
    let year = Number(fallbackToday.slice(0, 4));
    let date = validPlanDateKey(`${year}-${pad2(Number(md[1]))}-${pad2(Number(md[2]))}`);
    if (date && addPlanDays(date, 180) < fallbackToday) {
      year += 1;
      date = validPlanDateKey(`${year}-${pad2(Number(md[1]))}-${pad2(Number(md[2]))}`);
    }
    return date;
  }
  const weekday = text.match(/(下周|这周|本周)?\s*(?:周|星期)([一二三四五六日天])/);
  if (weekday) {
    const target = WEEKDAY_MAP[weekday[2]];
    const start = new Date(`${fallbackToday}T12:00:00Z`);
    const diff = (target - start.getUTCDay() + 7) % 7;
    const extra = weekday[1] === "下周" ? 7 : 0;
    return addPlanDays(fallbackToday, diff + extra);
  }
  return null;
}

export function parseStudyCommandDate(rawText, today = studyPlanDateKey()) {
  return parseRelativeDatePhrase(rawText, today);
}

function parseCommandDuration(rawText) {
  const text = normalizePlanDigits(rawText);
  const minutes = parseStudyDurationMinutes(text);
  if (minutes != null) return minutes;
  const half = /半小时|半个小时/.test(text);
  if (half) return 30;
  return null;
}

function planListLines(tasks) {
  return tasks.map((task) => {
    const time = task.time ? `${task.time}` : "自由时间";
    return `· ${time} ${task.title}（${task.duration} 分钟 · ${STUDY_PLAN_STATUS_LABELS[task.status] || "待执行"}）`;
  });
}

function hasQuestionOnly(raw) {
  const action = /(设定|设置|设一个|设个|定个|开始|开启|启动|暂停|停止|取消|关闭|继续|恢复|重置|清除|完成|做完|搞定|跳过|顺延|提前|进度|慢了|快了|添加|新增|删除|删掉|改到|移到|挪到|查看|看看|看看今天|还有多久|还剩|多久结束|状态|有哪些|有什么|要做什么|需要完成|要完成|学什么|今天.*(任务|计划|安排)|今日.*(任务|计划|安排))/.test(raw);
  if (!action) return true;
  const askHow = /^(怎么|如何|怎样|为什么|啥是|什么是)|(怎么|如何|怎样)(设置|设定|用|弄|开启|设置一个|调)|(是什么|什么意思|什么原理|有什么用|有什么用吗)/.test(raw);
  if (askHow && !/(帮我|给我|请|现在|立刻|直接|已经|要)/.test(raw)) return true;
  return false;
}

/**
 * 学习搭子对话框里的功能指令：番茄钟计时/暂停/继续/重置、今日计划查看、任务完成/部分/跳过/恢复、
 * 任务改期/删除/新增，以及进度快了/慢了时的灵活顺延。
 * 不是明确功能指令时返回 null，交还给 AI 陪学对话。
 */
export function interpretStudyChatCommand({ text, state = {}, today = studyPlanDateKey(), now = Date.now(), persona = "gentle" } = {}) {
  const raw = String(text || "").replace(/@\S+\s*/g, " ").replace(/\s+/g, " ").trim();
  if (!raw) return null;
  if (hasQuestionOnly(raw)) return null;
  const safeToday = validPlanDateKey(today) || studyPlanDateKey();
  const planState = sanitizeStudyPlan(state?.study_plan, safeToday);
  const tasks = planState.tasks;
  const timerExists = isObj(state?.study_timer);
  const timerBase = timerExists ? sanitizeStudyTimer(state.study_timer) : defaultStudyTimer({ now });
  const advanced = advanceStudyTimer(timerBase, now).timer;
  const storedTasksPatch = (nextTasks, extra = {}) => ({
    study_plan: {
      ...(isObj(state?.study_plan) ? state.study_plan : {}),
      tasks: sortPlanTasks(nextTasks).slice(0, STUDY_PLAN_MAX_TASKS),
      settings: planState.settings,
      updated_at: new Date(now).toISOString(),
    },
    ...extra,
  });
  const taskById = (id) => tasks.find((task) => task.id === id) || null;
  const timerTask = advanced.taskId ? taskById(advanced.taskId) : null;
  const timerWord = /(番茄钟|番茄|计时|倒计时|专注|timer)/i.test(raw);
  const modeLabel = (mode) => (mode === "break" ? "休息" : "专注");

  /* ----- 番茄钟指令 ----- */

  if (timerWord && /(还剩|还有多久|还有多少|多久结束|几点结束|什么时候结束|状态|怎么样)/.test(raw) && !/(设定|设置|设一个|设个|开始|暂停|停止|取消|继续|恢复|重置)/.test(raw)) {
    const remaining = studyTimerRemainingMs(advanced, now);
    if (advanced.running) {
      return {
        kind: "timer_status",
        reply: `番茄钟正在${modeLabel(advanced.mode)}计时，还剩 ${formatStudyTimerClock(remaining)}${timerTask ? `，关联「${timerTask.title}」` : ""}。到时间会提醒你。`,
        patch: null,
        title: "番茄钟状态",
        blocks: [{ type: "list", title: "番茄钟", items: [`${modeLabel(advanced.mode)}中`, `剩余 ${formatStudyTimerClock(remaining)}`, timerTask ? `关联任务：${timerTask.title}` : "未关联任务"] }],
        choices: [{ label: "暂停番茄钟", prompt: "暂停番茄钟" }, { label: "重置番茄钟", prompt: "重置番茄钟" }],
      };
    }
    if (remaining > 0 && remaining < advanced.durationMs) {
      return {
        kind: "timer_status",
        reply: `番茄钟现在暂停中，还剩 ${formatStudyTimerClock(remaining)}${timerTask ? `，关联「${timerTask.title}」` : ""}。说“继续番茄钟”就可以接着计时。`,
        patch: null,
        title: "番茄钟状态",
        blocks: [],
        choices: [{ label: "继续番茄钟", prompt: "继续番茄钟" }],
      };
    }
    return {
      kind: "timer_status",
      reply: `番茄钟还没开始，现在是 ${advanced.focusMinutes} 分钟专注。可以告诉我“设定一个 30 分钟的番茄钟”，我会马上开始计时并在到点时提醒你。`,
      patch: null,
      title: "番茄钟状态",
      blocks: [],
      choices: [{ label: "25 分钟番茄钟", prompt: "帮我设定一个25分钟的番茄钟" }, { label: "30 分钟番茄钟", prompt: "帮我设定一个30分钟的番茄钟" }],
    };
  }

  if (timerWord && /(暂停|停一下)/.test(raw) && !/(怎么|如何)/.test(raw)) {
    if (!advanced.running) {
      return {
        kind: "timer_pause",
        reply: "番茄钟现在没有在计时。需要的话，说“帮我设定一个 30 分钟的番茄钟”就可以开始。",
        patch: null,
        title: "番茄钟",
        blocks: [],
        choices: [{ label: "设定 25 分钟番茄钟", prompt: "帮我设定一个25分钟的番茄钟" }],
      };
    }
    const paused = pauseStudyTimer(advanced, now);
    return {
      kind: "timer_pause",
      reply: `已暂停${modeLabel(advanced.mode)}计时，还剩 ${formatStudyTimerClock(studyTimerRemainingMs(paused, now))}。想继续时说“继续番茄钟”就好。`,
      patch: { study_timer: paused },
      title: "番茄钟已暂停",
      blocks: [{ type: "list", title: "番茄钟", items: [`${modeLabel(paused.mode)}暂停`, `剩余 ${formatStudyTimerClock(studyTimerRemainingMs(paused, now))}`] }],
      choices: [{ label: "继续番茄钟", prompt: "继续番茄钟" }],
    };
  }

  if ((/(继续|恢复|接着)/.test(raw) && timerWord) || /^继续计时/.test(raw)) {
    const resumed = startStudyTimer(advanced, now);
    const remaining = studyTimerRemainingMs(resumed, now);
    return {
      kind: "timer_resume",
      reply: `好，番茄钟继续${modeLabel(resumed.mode)}计时，还剩 ${formatStudyTimerClock(remaining)}。到时间会提醒你。`,
      patch: { study_timer: resumed },
      title: "番茄钟已继续",
      blocks: [{ type: "list", title: "番茄钟", items: [`${modeLabel(resumed.mode)}中`, `剩余 ${formatStudyTimerClock(remaining)}`] }],
      choices: [{ label: "暂停番茄钟", prompt: "暂停番茄钟" }],
    };
  }

  if (timerWord && /(取消|关闭|停止|重置|清除|结束)/.test(raw)) {
    const reset = resetStudyTimer(advanced, now);
    const remaining = studyTimerRemainingMs(reset, now);
    return {
      kind: "timer_reset",
      reply: `好，番茄钟已停止并重置，现在是 ${modeLabel(reset.mode)} ${reset.durationMs / 60000} 分钟，准备好了随时开始。`,
      patch: { study_timer: reset },
      title: "番茄钟已重置",
      blocks: [{ type: "list", title: "番茄钟", items: ["已停止并重置", `当前：${modeLabel(reset.mode)} ${reset.durationMs / 60000} 分钟`] }],
      choices: [{ label: "开始 25 分钟专注", prompt: "帮我设定一个25分钟的番茄钟" }],
    };
  }

  {
    const minutes = parseCommandDuration(raw);
    const isBreak = /(休息|放松|歇一会|break)/i.test(raw) && (minutes != null || /(计时|倒计时|番茄钟|休息一下)/.test(raw));
    const setVerb = /(设定|设置|设一个|设个|定个|开启|开始|启动|来个|来一个|计时|倒计时|专注)/.test(raw);
    const timerIntent = (timerWord || isBreak) && (minutes != null || setVerb);
    if (timerIntent && minutes == null && /^(开始|启动|开启)\s*(番茄钟|专注|计时)?$/.test(raw) && advanced.running) {
      const remaining = studyTimerRemainingMs(advanced, now);
      return {
        kind: "timer_status",
        reply: `番茄钟已经在${modeLabel(advanced.mode)}计时了，还剩 ${formatStudyTimerClock(remaining)}。`,
        patch: null,
        title: "番茄钟状态",
        blocks: [],
        choices: [],
      };
    }
    if (timerIntent) {
      const resumePaused = minutes == null
        && advanced.mode !== "break"
        && !advanced.running
        && advanced.remainingMs > 0
        && advanced.remainingMs < advanced.durationMs
        && timerExists;
      if (resumePaused) {
        const resumed = startStudyTimer(advanced, now);
        const remaining = studyTimerRemainingMs(resumed, now);
        return {
          kind: "timer_resume",
          reply: `好，番茄钟继续专注计时，还剩 ${formatStudyTimerClock(remaining)}。到时间会提醒你。`,
          patch: { study_timer: resumed },
          title: "番茄钟已继续",
          blocks: [],
          choices: [{ label: "暂停番茄钟", prompt: "暂停番茄钟" }],
        };
      }
      const mode = isBreak ? "break" : "focus";
      const targetMinutes = minutes || (mode === "break" ? advanced.breakMinutes : advanced.focusMinutes);
      if (targetMinutes < 1 || targetMinutes > 240) {
        return {
          kind: "timer_invalid",
          reply: "番茄钟时长可以先设在 1 到 240 分钟之间，比如 25 分钟或 30 分钟。",
          patch: null,
          title: "番茄钟时长",
          blocks: [],
          choices: [],
        };
      }
      const matchedTask = mode === "focus" ? extractTaskTitleMatch(raw, tasks, { today: safeToday, includeDone: false }) : null;
      const shouldStart = !/(先不开始|只设定|不要开始|别开始|先别开始)/.test(raw);
      let next = configureStudyTimer(advanced, {
        minutes: targetMinutes,
        mode,
        taskId: matchedTask ? matchedTask.id : (mode === "break" ? null : (timerTask ? timerTask.id : null)),
        start: false,
        now,
      });
      if (shouldStart) next = startStudyTimer(next, now);
      const linkedTitle = next.taskId ? taskById(next.taskId)?.title : "";
      const reply = shouldStart
        ? `好，已设好 ${targetMinutes} 分钟${mode === "break" ? "休息" : "专注"}番茄钟${linkedTitle ? `，关联任务「${linkedTitle}」` : ""}，现在开始计时。到时间会提醒你。`
        : `已设好 ${targetMinutes} 分钟${mode === "break" ? "休息" : "专注"}番茄钟${linkedTitle ? `，关联任务「${linkedTitle}」` : ""}，点开始或跟我说“开始番茄钟”就计时。`;
      return {
        kind: shouldStart ? "timer_start" : "timer_set",
        reply,
        patch: { study_timer: next },
        title: shouldStart ? `${modeLabel(mode)}番茄钟已开始` : "番茄钟已设定",
        timerMode: mode,
        timerMinutes: targetMinutes,
        timerTaskId: next.taskId,
        blocks: [{
          type: "list",
          title: "番茄钟",
          items: [
            `${modeLabel(mode)} ${targetMinutes} 分钟`,
            shouldStart ? "正在计时，到点提醒" : "等待开始",
            ...(linkedTitle ? [`关联任务：${linkedTitle}`] : []),
          ],
        }],
        choices: shouldStart
          ? [{ label: "暂停番茄钟", prompt: "暂停番茄钟" }, { label: "查看今日任务", prompt: "今天有哪些学习任务？" }]
          : [{ label: "开始番茄钟", prompt: "开始番茄钟" }],
      };
    }
  }

  /* ----- 学习计划指令 ----- */

  if (/(进度(快|超前|提前)|提前.{0,6}(后面的?|接下来的?|明天的?)?(任务|安排|计划)|往前赶|赶一下进度)/.test(raw) && !/(怎么|如何)/.test(raw)) {
    const result = flexPlanSchedule(tasks, safeToday, "fast");
    return {
      kind: "plan_fast",
      reply: result.message,
      patch: result.changed ? storedTasksPatch(result.tasks) : null,
      title: "学习计划调整",
      blocks: result.changed ? [{ type: "list", title: "已提前", items: result.moved.map((task) => `${task.date} ${task.time || "自由时间"} ${task.title}`) }] : [],
      choices: result.changed ? [{ label: "看看今日任务", prompt: "今天有哪些学习任务？" }] : [],
    };
  }

  if (/(进度(慢|赶不上|来不及|落后)|顺延|往后(推|挪|延)|今天.{0,8}(做不完|学不完|来不及)|把今天.{0,10}(任务|安排|计划).{0,8}(明天|顺延|往后|推|改到明天|挪到明天))/.test(raw) && !/(怎么|如何)/.test(raw)) {
    const result = flexPlanSchedule(tasks, safeToday, "slow");
    return {
      kind: "plan_slow",
      reply: result.message,
      patch: result.changed ? storedTasksPatch(result.tasks) : null,
      title: "学习计划调整",
      blocks: result.changed ? [{ type: "list", title: "已顺延", items: result.moved.map((task) => `${task.date} ${task.time || "自由时间"} ${task.title}`) }] : [],
      choices: result.changed ? [{ label: "看看今日任务", prompt: "今天有哪些学习任务？" }] : [],
    };
  }

  if (/(今天|今日).{0,8}(任务|计划|安排).{0,8}(都|全部|全).{0,4}(完成|做完|搞定)|把今天.{0,6}(任务|计划|安排).{0,6}(都|全部)?(完成|做完|搞定)/.test(raw)) {
    const todayTasks = todayPlanTasks(tasks, safeToday).filter((task) => task.status === "pending");
    if (todayTasks.length === 0) {
      return {
        kind: "plan_complete_all",
        reply: "今天没有待完成的学习任务，可以轻松一点，或者提前看看后面的安排。",
        patch: null,
        title: "今日学习任务",
        blocks: [],
        choices: [],
      };
    }
    const ids = new Set(todayTasks.map((task) => task.id));
    const next = tasks.map((task) => (ids.has(task.id) ? { ...task, status: "done", checkinAt: new Date(now).toISOString() } : task));
    return {
      kind: "plan_complete_all",
      reply: `今天 ${todayTasks.length} 项学习任务都标记完成了：${todayTasks.map((task) => `「${task.title}」`).join("、")}。做得不少，先收下这份进展。`,
      patch: storedTasksPatch(next),
      title: "今日任务已完成",
      completedTasks: todayTasks,
      blocks: [{ type: "list", title: "已完成", items: todayTasks.map((task) => task.title) }],
      choices: [{ label: "开始番茄钟复盘", prompt: "帮我设定一个25分钟的番茄钟" }],
    };
  }

  if (/(今天|今日).{0,10}(学习任务|学习计划|任务有哪些|有什么任务|要做什么|需要完成什么|要完成什么|学什么|安排)|(看看|查看).{0,4}(今日|今天).{0,4}(计划|任务|安排)|今日计划|今天要完成什么|我今天要做什么/.test(raw)) {
    const todayTasks = todayPlanTasks(tasks, safeToday);
    if (todayTasks.length === 0) {
      const nextTasks = sortPlanTasks(tasks.filter((task) => task.status === "pending" && task.date > safeToday)).slice(0, 3);
      return {
        kind: "plan_today",
        reply: nextTasks.length > 0
          ? `今天没有安排学习任务。接下来的待办有：${nextTasks.map((task) => `${task.date} ${task.title}`).join("；")}。如果想调整，可以说“进度快了”把后面的任务提前。`
          : "今天还没有学习任务。可以打开「学习计划」上传文档、PDF 或照片快速生成，也可以直接跟我说“添加任务：……”排一项。",
        patch: null,
        title: "今日学习任务",
        blocks: nextTasks.length > 0 ? [{ type: "list", title: "接下来的待办", items: nextTasks.map((task) => `${task.date} ${task.time || "自由时间"} ${task.title}`) }] : [],
        choices: [{ label: "导入学习计划", prompt: "我想上传学习计划", openModule: "学习计划" }],
      };
    }
    const progress = planTaskProgress(tasks, safeToday);
    const lines = planListLines(todayTasks);
    const nextPending = todayTasks.find((task) => task.status === "pending");
    return {
      kind: "plan_today",
      reply: [
        `今天的学习任务有 ${progress.total} 项，已完成 ${progress.done} 项${progress.partial ? `、部分完成 ${progress.partial} 项` : ""}${progress.skipped ? `、跳过 ${progress.skipped} 项` : ""}：`,
        ...lines,
        nextPending ? `接下来可以先做「${nextPending.title}」（${nextPending.time || "自由时间"}，${nextPending.duration} 分钟）。` : "今天的任务都处理完了，可以休息，或者把后面的待办提前。",
      ].join("\n"),
      patch: null,
      title: `今日学习任务 · ${progress.done}/${progress.total}`,
      blocks: [
        { type: "list", title: "今日安排", items: todayTasks.map((task) => `${task.time || "自由时间"} ${task.title}（${task.duration} 分钟 · ${STUDY_PLAN_STATUS_LABELS[task.status]}）`) },
      ],
      choices: nextPending
        ? [{ label: `开始 ${Math.min(60, nextPending.duration || 25)} 分钟番茄钟`, prompt: `帮我设定一个${Math.min(60, nextPending.duration || 25)}分钟的番茄钟，做「${nextPending.title}」` }]
        : [{ label: "进度慢了，顺延", prompt: "进度慢了，把今天的任务顺延" }],
    };
  }

  // 任务改期：把「数学复习」改到明天
  const moveMatch = raw.match(/(?:把|将)?\s*(.+?)\s*(?:改到|移到|挪到|调到|推迟到|安排到|放到)\s*(.+)$/);
  if (moveMatch) {
    const targetTask = extractTaskTitleMatch(moveMatch[1], tasks, { today: safeToday, includeDone: true })
      || extractTaskTitleMatch(raw, tasks, { today: safeToday, includeDone: true });
    const targetDate = parseRelativeDatePhrase(moveMatch[2], safeToday);
    if (targetTask && targetDate) {
      const moved = movePlanTask(tasks, targetTask.id, targetDate);
      if (moved.changed) {
        return {
          kind: "plan_move",
          reply: `已把「${targetTask.title}」改到 ${targetDate}。其他安排和完成记录都保留着。`,
          patch: storedTasksPatch(moved.tasks),
          title: "任务已改期",
          blocks: [{ type: "list", title: "已调整", items: [`${targetTask.title} · ${targetTask.date} → ${targetDate}`] }],
          choices: [{ label: "看看今日任务", prompt: "今天有哪些学习任务？" }],
        };
      }
    }
  }

  if (/(删除|删掉|去掉|移除)/.test(raw) && /(任务|计划)/.test(raw)) {
    const targetTask = extractTaskTitleMatch(raw, tasks, { today: safeToday, includeDone: true });
    if (targetTask) {
      const removed = deletePlanTask(tasks, targetTask.id);
      if (removed.changed) {
        return {
          kind: "plan_delete",
          reply: `已删除学习任务「${targetTask.title}」。`,
          patch: storedTasksPatch(removed.tasks),
          title: "任务已删除",
          blocks: [],
          choices: [{ label: "查看今日任务", prompt: "今天有哪些学习任务？" }],
        };
      }
    }
  }

  // 任务状态：完成 / 部分 / 跳过 / 恢复
  {
    const statusVerb = /(恢复|重新开始|放回待办|撤销完成|退回待办)/.test(raw)
      ? "pending"
      : /(做了一部分|部分完成|只做了一半|完成了一半|部分)/.test(raw)
        ? "partial"
        : /(跳过|先不做|不做这个|放弃|略过)/.test(raw)
          ? "skipped"
          : /(完成|做完|搞定|学完|结束|打卡)/.test(raw) && !/(没|未|不|别|还没).{0,2}(完成|做完|搞定|学完)/.test(raw)
            ? "done"
            : null;
    if (statusVerb) {
      const targetTask = extractTaskTitleMatch(raw, tasks, { today: safeToday, includeDone: statusVerb === "pending" });
      if (targetTask) {
        if (statusVerb === "pending" && targetTask.status === "pending") return null;
        const updated = updatePlanTaskStatus(tasks, targetTask.id, statusVerb, new Date(now).toISOString());
        if (updated.task) {
          const task = updated.task;
          const feedback = statusVerb === "done"
            ? (persona === "strict" ? "已标记完成。可以留一个结果证据，再决定下一步。" : "完成了，这份进展是真的，先好好收下。")
            : statusVerb === "partial"
              ? "做了一部分也算向前。剩下的可以重新排到更合适的时间。"
              : statusVerb === "skipped"
                ? "先跳过也可以，不算欠账；需要时再重新安排。"
                : "已恢复为待办，想继续时从最小的一步开始。";
          const verbLabel = { pending: "恢复为待办", done: "标记完成", partial: "标记为做了一部分", skipped: "标记跳过" }[statusVerb];
          return {
            kind: "plan_status",
            reply: `已把「${task.title}」${verbLabel}。${feedback}`,
            patch: storedTasksPatch(updated.tasks),
            title: "任务状态已更新",
            taskStatus: statusVerb,
            completedTask: statusVerb === "done" ? task : null,
            blocks: [{ type: "list", title: "任务", items: [`${task.title} · ${STUDY_PLAN_STATUS_LABELS[statusVerb]}`, task.date + (task.time ? ` ${task.time}` : "")] }],
            choices: statusVerb === "done"
              ? [{ label: `用番茄钟做下一项`, prompt: "帮我设定一个25分钟的番茄钟" }]
              : [],
          };
        }
      }
    }
  }

  // 新增任务：添加任务：明天 9:00 数学复习 30分钟
  if (/(添加|新增|加一个|加个|安排)(一个|个|一条|条)?\s*(学习)?(任务|计划)|^添加任务/.test(raw)) {
    const content = raw
      .replace(/^(请|帮我|麻烦)?\s*(添加|新增|加一个|加个|安排)(一个|个|一条|条)?\s*(学习)?(任务|计划)?[：:，,\s]*/, "")
      .trim();
    if (!content) {
      return {
        kind: "plan_add_need_text",
        reply: "想添加什么学习任务？可以带上日期和时长，比如“添加任务：明天 19:00 数学复习 30分钟”。",
        patch: null,
        title: "添加学习任务",
        blocks: [],
        choices: [],
      };
    }
    const parsed = parsePlanTextWithMeta(content, safeToday, 1, {
      dayStart: planState.settings.day_start,
      defaultDuration: planState.settings.default_duration,
    });
    if (parsed.drafts.length > 0) {
      const merged = mergePlanTasks(tasks, parsed.drafts, { source: "chat", max: STUDY_PLAN_MAX_TASKS });
      const added = merged.tasks.filter((task) => !tasks.some((old) => old.id === task.id));
      if (merged.added > 0) {
        return {
          kind: "plan_add",
          reply: `已添加 ${merged.added} 项学习任务：${added.map((task) => `${task.date} ${task.time || "自由时间"}「${task.title}」（${task.duration} 分钟）`).join("；")}。`,
          patch: storedTasksPatch(merged.tasks),
          title: "已添加学习任务",
          blocks: [{ type: "list", title: "新任务", items: added.map((task) => `${task.date} ${task.time || "自由时间"} ${task.title} · ${task.duration} 分钟`) }],
          choices: [{ label: "看看今日任务", prompt: "今天有哪些学习任务？" }],
        };
      }
      return {
        kind: "plan_add",
        reply: "这项任务已经在学习计划里了，不用重复添加。",
        patch: null,
        title: "学习计划",
        blocks: [],
        choices: [],
      };
    }
  }

  return null;
}

/* ---------- 给聊天/主对话的上下文摘要 ---------- */

export function studyPlanContextSummary(state = {}, today = studyPlanDateKey(), now = Date.now()) {
  const plan = sanitizeStudyPlan(state?.study_plan, today);
  const todayTasks = todayPlanTasks(plan.tasks, today);
  const progress = planTaskProgress(plan.tasks, today);
  const parts = [];
  if (plan.tasks.length > 0) {
    if (todayTasks.length > 0) {
      parts.push(`今日学习计划（${progress.done}/${progress.total} 已完成）：${todayTasks.slice(0, 8).map((task) => `${task.time || "自由时间"} ${task.title}（${task.duration} 分钟，${STUDY_PLAN_STATUS_LABELS[task.status]}）`).join("；")}`);
    } else {
      parts.push("今日学习计划：今天没有安排任务");
    }
    const upcoming = sortPlanTasks(plan.tasks.filter((task) => task.status === "pending" && task.date > today)).slice(0, 4);
    if (upcoming.length > 0) {
      parts.push(`接下来待办：${upcoming.map((task) => `${task.date} ${task.time || "自由时间"} ${task.title}`).join("；")}`);
    }
  }
  const sessions = sanitizeFocusSessions(state?.study_focus_sessions);
  const todayFocus = focusMinutesForDate(sessions, today);
  if (todayFocus > 0) parts.push(`今日已专注 ${todayFocus} 分钟`);
  if (isObj(state?.study_timer)) {
    const timer = sanitizeStudyTimer(state.study_timer);
    const advanced = advanceStudyTimer(timer, now).timer;
    const remaining = studyTimerRemainingMs(advanced, now);
    if (advanced.running) {
      const task = advanced.taskId ? plan.tasks.find((item) => item.id === advanced.taskId) : null;
      parts.push(`番茄钟：${advanced.mode === "break" ? "休息" : "专注"}计时中，剩余 ${formatStudyTimerClock(remaining)}${task ? `，关联任务「${task.title}」` : ""}`);
    } else if (remaining > 0 && remaining < advanced.durationMs) {
      parts.push(`番茄钟已暂停，${advanced.mode === "break" ? "休息" : "专注"}剩余 ${formatStudyTimerClock(remaining)}`);
    }
  }
  return parts.join("；").slice(0, 900);
}
