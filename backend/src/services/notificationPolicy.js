import { prisma } from "../lib/prisma.js";

// 约定「基础设置」的情境化派发策略：
// - 渠道：应用内 / 浏览器推送 / 邮件（任务级优先，其次用户通知规则，最后默认应用内+浏览器）
// - 音效、持续提醒、提前提醒、邮件提前量来自任务 metadata._extraFields
// - 用户免打扰（dnd_settings 或引导页 quiet_hours_enabled）优先于一切弹窗类渠道，
//   免打扰期间只写应用内通知，不打断、不响铃
// - 用户通知规则按分类 + 优先级匹配，可静音、改音效、限定渠道、追加提前提醒

const DEFAULT_CHANNELS = ["in_app", "browser"];
const VALID_CHANNELS = new Set([...DEFAULT_CHANNELS, "email"]);
const RULE_CACHE_TTL_MS = 60 * 1000;
const RULE_CACHE_LIMIT = 500;

const ruleCache = new Map();

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) return value.split(",");
  return [];
}

export function getTaskExtraFields(task) {
  const metadata = task?.metadata;
  if (isPlainObject(metadata) && isPlainObject(metadata._extraFields)) {
    return metadata._extraFields;
  }
  return {};
}

export function getPreferenceExtraFields(preferences) {
  const metadata = preferences?.metadata;
  if (isPlainObject(metadata) && isPlainObject(metadata._extraFields)) {
    return metadata._extraFields;
  }
  return {};
}

/** "HH:MM" → 当天分钟数；非法值返回 null */
export function parseClockMinutes(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

export function normalizeChannels(value) {
  const unique = new Set();
  for (const raw of toArray(value)) {
    const channel = String(raw || "").trim();
    if (VALID_CHANNELS.has(channel)) unique.add(channel);
  }
  return [...unique];
}

function normalizeMinutes(value) {
  return [...new Set(
    toArray(value)
      .map((item) => Number(item))
      .filter((item) => Number.isFinite(item) && item > 0)
      .map((item) => Math.round(item))
  )].sort((a, b) => b - a);
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function normalizeSound(value) {
  const sound = String(value || "").trim();
  return ["default", "gentle", "urgent", "chime", "bells", "none"].includes(sound) ? sound : "default";
}

/**
 * 免打扰是否生效。时间窗支持跨天（22:00-08:00）。
 * 来源优先级：dnd_settings → 引导页 quiet_hours_enabled / quiet_hours_start/end → UserPreference 列。
 * start === end 视为未设置（避免误判成全天静音）。
 */
export function resolveDndWindow(preferences, now = new Date()) {
  const extra = getPreferenceExtraFields(preferences);
  const dnd = isPlainObject(extra.dnd_settings) ? extra.dnd_settings : null;
  const quietHoursEnabled = extra.quiet_hours_enabled === true;
  const enabled = dnd?.enabled === true || quietHoursEnabled;
  if (!enabled) return { active: false, start: null, end: null };

  const startText = dnd?.start_time || extra.quiet_hours_start || preferences?.quietHoursStart || "22:00";
  const endText = dnd?.end_time || extra.quiet_hours_end || preferences?.quietHoursEnd || "08:00";
  const start = parseClockMinutes(startText) ?? 22 * 60;
  const end = parseClockMinutes(endText) ?? 8 * 60;
  if (start === end) return { active: false, start: startText, end: endText };

  const current = now.getHours() * 60 + now.getMinutes();
  const active = start < end
    ? current >= start && current < end
    : current >= start || current < end;
  return { active, start: String(startText), end: String(endText) };
}

/**
 * 分类/优先级规则匹配：更具体的规则优先（分类+优先级 > 仅分类/仅优先级 > 全部），
 * 同具体度时保留接口返回顺序（新规则在前）。
 */
export function matchNotificationRule(rules, task) {
  const category = String(task?.category || "");
  const priority = String(task?.priority || "");

  const candidates = toArray(rules)
    .map((rule, index) => {
      if (!rule) return null;
      const enabled = rule.isEnabled ?? rule.is_enabled;
      if (enabled === false) return null;
      const ruleCategory = rule.conditionCategory ?? rule.condition_category ?? "all";
      const rulePriority = rule.conditionPriority ?? rule.condition_priority ?? "all";
      const categoryHit = ruleCategory === "all" || ruleCategory === category;
      const priorityHit = rulePriority === "all" || rulePriority === priority;
      if (!categoryHit || !priorityHit) return null;
      const score = (ruleCategory !== "all" ? 2 : 0) + (rulePriority !== "all" ? 1 : 0);
      return { rule, index, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  return candidates[0]?.rule || null;
}

function getRuleExtraFields(rule) {
  return isPlainObject(rule?.metadata?._extraFields) ? rule.metadata._extraFields : {};
}

function getRuleField(rule, camelKey, snakeKey, extraKey) {
  if (rule?.[camelKey] !== undefined && rule?.[camelKey] !== null) return rule[camelKey];
  if (rule?.[snakeKey] !== undefined && rule?.[snakeKey] !== null) return rule[snakeKey];
  if (extraKey) {
    const extra = getRuleExtraFields(rule);
    if (extra?.[extraKey] !== undefined && extra?.[extraKey] !== null) return extra[extraKey];
  }
  return undefined;
}

function getRuleChannels(rule) {
  return normalizeChannels(getRuleField(rule, "actionChannels", "action_channels", "action_channels"));
}

function getRuleAdvanceMinutes(rule) {
  return normalizeMinutes(getRuleField(rule, "actionAdvanceMinutes", "action_advance_minutes", "action_advance_minutes"));
}

/**
 * 汇总一条约定在某个时刻的完整通知策略。
 * 返回值是纯数据，方便发送层与单测复用。
 */
export function resolveNotificationPolicy({ task, preferences, rules = [], now = new Date(), userEmail = null }) {
  const extra = getTaskExtraFields(task);
  const rule = matchNotificationRule(rules, task);

  // 任务级基础设置更具体：显式配置（即使是空数组=用户全部关掉）优先于用户规则；
  // 只有任务从未配置过渠道时，才回落到规则/默认。
  const hasTaskChannels = Array.isArray(extra.notification_channels);
  const taskChannels = normalizeChannels(extra.notification_channels);
  const ruleChannels = getRuleChannels(rule);
  const channels = hasTaskChannels
    ? taskChannels
    : ruleChannels.length
      ? ruleChannels
      : [...DEFAULT_CHANNELS];

  const muted = getRuleField(rule, "actionMute", "action_mute") === true;
  const sound = normalizeSound(
    getRuleField(rule, "actionSound", "action_sound") || extra.notification_sound
  );
  const emailSettings = isPlainObject(extra.email_reminder) ? extra.email_reminder : null;
  // 邮件标签页显式关闭时，即使渠道勾了 email 也不再发信（避免残留的提前量继续发送）
  const emailReminderDisabled = emailSettings?.enabled === false;
  const emailRecipient = String(emailSettings?.recipient_email || userEmail || "").trim() || null;
  const advanceEmailHours = emailSettings?.enabled === true
    ? normalizeMinutes(emailSettings?.advance_hours)
    : [];
  const advanceMinutes = normalizeMinutes([
    ...toArray(extra.advance_reminders),
    ...getRuleAdvanceMinutes(rule)
  ]);
  const strategySteps = Array.isArray(task?.reminderStrategy?.steps)
    ? task.reminderStrategy.steps
        .map((step) => ({
          offset_minutes: Number(step?.offset_minutes),
          custom_message: typeof step?.custom_message === "string" ? step.custom_message : "",
          message_type: typeof step?.message_type === "string" ? step.message_type : "default"
        }))
        .filter((step) => Number.isFinite(step.offset_minutes) && step.offset_minutes > 0)
    : [];

  const dnd = resolveDndWindow(preferences, now);
  const emailChannel = channels.includes("email")
    && !emailReminderDisabled
    && preferences?.emailNotifications !== false;

  return {
    rule,
    muted,
    dnd,
    channels,
    sound,
    silent: sound === "none",
    persistent: extra.persistent_reminder === true,
    interval: clampNumber(extra.notification_interval, 5, 60, 15),
    advanceMinutes,
    strategySteps,
    advanceEmailHours,
    emailRecipient,
    inApp: channels.includes("in_app"),
    push: channels.includes("browser"),
    email: emailChannel,
    // 如果用户配置了「邮件提前 N 小时」，邮件只在那些提前点发送，避免到期时再补一封
    emailDue: emailChannel && advanceEmailHours.length === 0
  };
}

/** 提前提醒的稳定去重键：前端 NotificationManager 使用同一格式 */
export function advanceKey(anchorISO, type, minutes) {
  return `${anchorISO}|${type}|${minutes}`;
}

/**
 * 计算此刻应触发的提前提醒点。
 * windowMs 允许 cron 抖动/重启后的一点补发窗口，避免刚好错过这一分钟。
 */
export function buildAdvancePoints({ task, policy, now = new Date(), windowMs = 2 * 60 * 1000 }) {
  const reminderRaw = task?.reminderTime ?? task?.reminder_time;
  if (!reminderRaw) return [];
  const dueTime = new Date(reminderRaw);
  if (Number.isNaN(dueTime.getTime())) return [];

  const anchorISO = dueTime.toISOString();
  const nowMs = now.getTime();
  const seen = new Set();
  const points = [];

  const pushPoint = (minutes, type, extra = {}) => {
    const offset = Math.round(Number(minutes));
    if (!Number.isFinite(offset) || offset <= 0) return;
    const key = advanceKey(anchorISO, type, offset);
    if (seen.has(key)) return;
    const fireAtMs = dueTime.getTime() - offset * 60 * 1000;
    if (nowMs < fireAtMs || nowMs > fireAtMs + windowMs) return;
    seen.add(key);
    points.push({
      key,
      minutes: offset,
      type,
      fireAt: new Date(fireAtMs).toISOString(),
      ...extra
    });
  };

  for (const minutes of policy?.advanceMinutes || []) {
    pushPoint(minutes, "advance");
  }
  for (const step of policy?.strategySteps || []) {
    pushPoint(step.offset_minutes, "strategy", {
      customMessage: step.custom_message,
      messageType: step.message_type
    });
  }
  for (const hours of policy?.advanceEmailHours || []) {
    pushPoint(hours * 60, "email");
  }

  return points;
}

export async function loadNotificationRules(userId) {
  if (!userId) return [];
  const cached = ruleCache.get(userId);
  if (cached && Date.now() - cached.at < RULE_CACHE_TTL_MS) return cached.rules;

  let rules = [];
  try {
    rules = await prisma.notificationRule.findMany({
      where: { userId, isEnabled: true },
      orderBy: { createdAt: "desc" },
      take: 50
    });
  } catch (error) {
    console.warn("[notificationPolicy] load rules failed:", error?.message || error);
  }

  if (ruleCache.size >= RULE_CACHE_LIMIT) ruleCache.clear();
  ruleCache.set(userId, { at: Date.now(), rules });
  return rules;
}

export function invalidateNotificationRuleCache(userId) {
  if (userId) ruleCache.delete(userId);
  else ruleCache.clear();
}
