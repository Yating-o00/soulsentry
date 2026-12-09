import { prisma } from "../lib/prisma.js";
import { sendPushNotification, isWebPushConfigured } from "../lib/webPush.js";
import { sendWechatSubscribeMessage } from "../lib/wechatSubscribeMessage.js";
import { computeNextReminderTime } from "../lib/recurrence.js";
import { buildReminderCopy } from "./reminderCopy.js";
import { getWeatherForCoords, weatherContextForReminder } from "./weatherService.js";
import {
  buildAdvancePoints,
  loadNotificationRules,
  resolveNotificationPolicy
} from "./notificationPolicy.js";
import { isReminderMailConfigured, sendReminderMail } from "./reminderMail.js";
import {
  DAILY_REMINDER_BUDGET,
  getDailyReminderUsage,
  nextDailyReminderUsage,
  nextShortSnoozeMinutes,
  isQuietHours,
  overdueDecayStage,
  getHardOverdue
} from "../lib/timeSemantics.js";

// 北京时区的日期串（提醒预算按自然日计数）
function chinaDateStr(d = new Date()) {
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

// 提醒场景的天气上下文：用用户最近上报的位置（看板请求 /api/weather 时持久化），
// 天气数据有 30 分钟进程内缓存，cron 每分钟跑也不会重复打外部接口
async function getWeatherContextForUser(preferences, task) {
  const loc = preferences?.metadata?.last_location;
  const lat = Number(loc?.latitude);
  const lon = Number(loc?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  try {
    const weather = await getWeatherForCoords(lat, lon);
    return weatherContextForReminder(weather, task);
  } catch (_err) {
    return null;
  }
}

function getUserExtraFields(preferences) {
  if (!preferences?.metadata || typeof preferences.metadata !== "object") return {};
  return preferences.metadata._extraFields || {};
}

function getPushSubscription(preferences) {
  const extra = getUserExtraFields(preferences);
  return extra.push_subscription || null;
}

function shouldSendPush(preferences) {
  if (!preferences) return true;
  if (preferences.pushNotifications === false) return false;
  return true;
}

function getTaskExtraFields(task) {
  if (task?.metadata && typeof task.metadata === "object") {
    return task.metadata._extraFields || {};
  }
  return {};
}

function buildTaskMetadataWithExtra(task, patch) {
  const base = task?.metadata && typeof task.metadata === "object" ? { ...task.metadata } : {};
  const prev = base._extraFields && typeof base._extraFields === "object" ? { ...base._extraFields } : {};
  base._extraFields = { ...prev, ...patch };
  return base;
}

// 提前/持续提醒与到点提醒可能在同一分钟写 metadata：写前重读一次，
// 避免用旧快照覆盖另一条任务链刚写下的 reminder_sent_at / 打卡锚点。
async function patchTaskMetadataLatest(taskId, patch) {
  const latest = await prisma.task.findUnique({
    where: { id: taskId },
    select: { metadata: true }
  });
  if (!latest) return false;
  await prisma.task.update({
    where: { id: taskId },
    data: { metadata: buildTaskMetadataWithExtra({ metadata: latest.metadata }, patch) }
  });
  return true;
}

// 「轻轻放下」生效期间：本周期内一切主动提醒（到点/顺延唤回/打卡核对/温和跟进/遗忘/逾期衰减）一律静默。
// 截止点由 tasks.js PATCH 归一化写入 gentle_dismiss_until（重复约定=下一期锚点，一次性=今天 23:59 北京），
// 到点自然失效，无需清理。
function isGentlyDismissed(extraFields, now = new Date()) {
  const until = extraFields?.gentle_dismiss_until ? new Date(extraFields.gentle_dismiss_until) : null;
  return !!until && !isNaN(until.getTime()) && until.getTime() > now.getTime();
}

async function createInAppNotification(userId, title, body, payload = {}) {
  try {
    await prisma.notification.create({
      data: {
        userId,
        title,
        body,
        channel: "in_app",
        status: "SENT",
        payload: {
          type: "reminder",
          ...payload,
        },
      },
    });
  } catch (e) {
    console.warn("[reminderSender] failed to create in-app notification:", e?.message || e);
  }
}

function getOpenid(preferences) {
  const extra = getUserExtraFields(preferences);
  return extra.openid || null;
}

/**
 * 统一派发入口：按约定「基础设置」+ 用户免打扰 + 分类通知规则决定走哪些渠道。
 * - 任务级 channels 优先；任务没配时用命中的用户规则，再退回 in_app + browser
 * - 渠道 email 只在到期/提前两类提醒发送，避免每日打卡核对也发邮件
 * - 免打扰或规则静音时，只写应用内通知（不弹窗、不响铃），不打断用户
 * - trigger: reminder | advance | persistent | follow_up | forget | snooze | checkback | decay | ...
 * - channelFilter: 某些触发只希望走指定渠道（如仅邮件提前点）
 */
export async function trySendPush({
  userId,
  preferences,
  payload,
  task,
  logPrefix,
  budgetAware = true,
  userEmail = null,
  trigger = "reminder",
  channelFilter = null,
  allowWechat = true,
  allowEmail = true
}) {
  const rules = await loadNotificationRules(userId);
  const policy = resolveNotificationPolicy({ task, preferences, rules, now: new Date(), userEmail });

  const permits = (channel) =>
    policy.channels.includes(channel) && (!channelFilter || channelFilter.includes(channel));
  const inAppEligible = permits("in_app");
  const pushEligible = policy.push && permits("browser");
  const emailEligible = allowEmail
    && policy.email
    && permits("email")
    && policy.emailRecipient
    && ["reminder", "advance"].includes(trigger)
    && (trigger !== "reminder" || policy.emailDue);

  const finalPayload = (() => {
    const next = { ...payload };
    if (policy.silent) next.silent = true;
    else next.silent = false;
    if (policy.sound) next.sound = policy.sound;
    const type = payload?.data?.type;
    if (policy.persistent && (type === "reminder" || type === "persistent_reminder")) {
      next.requireInteraction = true;
    }
    return next;
  })();

  const createInApp = async (reason) => {
    if (!inAppEligible) return false;
    await createInAppNotification(userId, finalPayload.title || payload.title, finalPayload.body || payload.body, {
      ...(payload.data || {}),
      url: payload.url,
      sound: policy.sound,
      channels: policy.channels,
      reason,
      ...(policy.dnd.active ? { dnd_window: `${policy.dnd.start}-${policy.dnd.end}` } : {}),
      ...(policy.rule?.id ? { rule_id: policy.rule.id, rule_title: policy.rule.title } : {})
    });
    return true;
  };

  // 用户规则命中静音：弹窗与声音全免，但保留通知中心记录（规则文案即「不发送弹窗和声音」）
  if (policy.muted) {
    const inAppCreated = await createInApp("muted_by_rule");
    console.log(`[reminderSender] ${logPrefix} user=${userId} muted by rule "${policy.rule?.title || ""}", in-app only`);
    return { ok: false, muted: true, reason: "muted_by_rule", inAppFallback: inAppCreated, inAppOnly: inAppCreated };
  }

  // 免打扰时段：不推送、不响铃，只把提醒留在通知中心，避免深夜打扰
  if (policy.dnd.active) {
    const inAppCreated = await createInApp("dnd");
    console.log(`[reminderSender] ${logPrefix} user=${userId} in DND ${policy.dnd.start}-${policy.dnd.end}, in-app only`);
    return { ok: false, dnd: true, reason: "dnd", inAppFallback: inAppCreated, inAppOnly: inAppCreated };
  }

  if (!inAppEligible && !pushEligible && !emailEligible) {
    return { ok: false, reason: "no_enabled_channel" };
  }

  const subscription = getPushSubscription(preferences);
  const pushEnabled = shouldSendPush(preferences);
  const openid = getOpenid(preferences);

  // 每日主动提醒预算：超限后不再走推送/邮件渠道（仅留应用内通知），避免制造心理压力
  const todayStr = chinaDateStr();
  let budgetBlocked = false;
  if (budgetAware && getDailyReminderUsage(preferences, todayStr) >= DAILY_REMINDER_BUDGET) {
    budgetBlocked = true;
    console.log(`[reminderSender] ${logPrefix} user=${userId} daily budget exhausted (${DAILY_REMINDER_BUDGET}), hold push`);
  }

  // 应用内是通知中心的落点：只要任务渠道包含 in_app，就落一条记录，不依赖推送结果
  const inAppCreated = await createInApp(budgetBlocked ? "daily_budget_exceeded" : "in_app_channel");

  let webPushOk = false;
  let wechatOk = false;
  let emailOk = false;

  // 1. 浏览器 / PWA Web Push
  if (!budgetBlocked && pushEligible && subscription && pushEnabled) {
    try {
      await sendPushNotification(subscription, finalPayload);
      console.log(`[reminderSender] ${logPrefix} user=${userId} push sent to ${subscription.endpoint?.slice(0, 60)}...`);
      webPushOk = true;
    } catch (err) {
      console.warn(`[reminderSender] ${logPrefix} user=${userId} push failed:`, err?.message || err);
      if (err?.statusCode === 410 || err?.statusCode === 404) {
        await prisma.userPreference.update({
          where: { userId },
          data: {
            metadata: {
              ...(preferences?.metadata || {}),
              _extraFields: {
                ...getUserExtraFields(preferences),
                push_subscription: null,
              },
            },
          },
        }).catch(() => {});
      }
    }
  }

  // 2. 微信小程序订阅消息（浏览器渠道的另一种投递方式；提前/持续提醒不占用模板配额）
  if (!budgetBlocked && pushEligible && allowWechat && openid && task) {
    const type = payload.data?.type === "follow_up" ? "follow_up" : "reminder";
    const wechatResult = await sendWechatSubscribeMessage(openid, task, type, finalPayload.body);
    if (wechatResult.ok) {
      console.log(`[reminderSender] ${logPrefix} user=${userId} wechat subscribe sent`);
      wechatOk = true;
    } else if (wechatResult.reason === "user_rejected_or_no_quota") {
      console.log(`[reminderSender] ${logPrefix} user=${userId} wechat subscribe rejected/no quota`);
    } else {
      console.warn(`[reminderSender] ${logPrefix} user=${userId} wechat subscribe failed:`, wechatResult.reason);
    }
  }

  // 3. 邮件渠道（SMTP 未配置时静默跳过，应用内记录仍在）
  if (!budgetBlocked && emailEligible) {
    if (!isReminderMailConfigured()) {
      console.log(`[reminderSender] ${logPrefix} user=${userId} email channel selected but SMTP not configured`);
    } else {
      const mail = await sendReminderMail({
        to: policy.emailRecipient,
        title: finalPayload.title || payload.title,
        body: finalPayload.body || payload.body,
        taskTitle: task?.title,
        dueAt: task?.reminderTime || task?.endTime,
        taskUrl: payload.url
      });
      if (mail.sent) {
        emailOk = true;
        console.log(`[reminderSender] ${logPrefix} user=${userId} email sent`);
      } else if (mail.reason && mail.reason !== "not_configured") {
        console.warn(`[reminderSender] ${logPrefix} user=${userId} email failed:`, mail.reason);
      }
    }
  }

  // 任一外部渠道成功即视为推送成功，并计入当日预算
  if (webPushOk || wechatOk || emailOk) {
    if (budgetAware) {
      try {
        await prisma.userPreference.update({
          where: { userId },
          data: {
            metadata: {
              ...(preferences?.metadata || {}),
              _extraFields: {
                ...getUserExtraFields(preferences),
                daily_reminder_usage: nextDailyReminderUsage(preferences, todayStr),
              },
            },
          },
        });
      } catch (e) {
        console.warn("[reminderSender] failed to record daily budget usage:", e?.message || e);
      }
    }
    return {
      ok: true,
      channel: wechatOk ? "wechat_subscribe" : webPushOk ? "web_push" : "email",
      webPushOk,
      wechatOk,
      emailOk,
      inAppCreated
    };
  }

  const reason = budgetBlocked
    ? "daily_budget_exceeded"
    : !pushEligible && !emailEligible
      ? "channel_not_selected"
      : !subscription && !openid
        ? "no_push_subscription_or_openid"
        : !pushEnabled
          ? "push_disabled_by_user"
          : "all_channels_failed";
  console.log(`[reminderSender] ${logPrefix} user=${userId} fallback to in-app: ${reason}`);
  return { ok: false, reason, inAppFallback: inAppCreated, inAppOnly: inAppCreated, webPushOk, wechatOk, emailOk };
}

export async function sendDueReminders() {
  const now = new Date();
  if (!isWebPushConfigured()) {
    console.log("[reminderSender] web push not configured, skipping push (will still create in-app notifications)");
  }

  // 找提醒时间已到、且未发送过提醒或提醒时间比上次发送时间更新的约定
  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      reminderTime: { not: null, lte: now },
    },
    include: { user: { include: { preferences: true } } },
  });

  const dueTasks = candidates.filter((task) => {
    const extraFields = getTaskExtraFields(task);
    const lastSentAt = extraFields.reminder_sent_at ? new Date(extraFields.reminder_sent_at) : null;
    if (!lastSentAt || isNaN(lastSentAt.getTime())) return true;
    return new Date(task.reminderTime).getTime() > lastSentAt.getTime();
  });

  let sent = 0;
  let skipped = 0;
  let inAppFallback = 0;

  for (const task of dueTasks) {
    const extraFields = getTaskExtraFields(task);
    const recurringRule = ["daily", "weekly", "monthly", "custom"].includes(extraFields.repeat_rule) ? extraFields.repeat_rule : null;
    // 轻轻放下生效中：本周期静默，等截止点过后提醒照常到来
    if (isGentlyDismissed(extraFields, now)) {
      skipped += 1;
      continue;
    }
    // 重复约定的当次提醒锚点：同一期只处理一次（发出或按用户意愿略过），防止顺延/打卡后整点又响
    const anchorISO = task.reminderTime ? new Date(task.reminderTime).toISOString() : null;
    if (recurringRule && anchorISO && extraFields.recurrence_fired_for === anchorISO) {
      skipped += 1;
      continue;
    }
    // 今天已打卡：不再发送本次提醒，但照常推进排期到下一周期
    const beijingToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const recurrenceDoneToday = recurringRule && extraFields.recurrence_last_done === beijingToday;
    // 用户点了"稍后"且还没到点：本次提醒按用户意愿略过（到点由唤回接手），系列照常推进
    const snoozePending = extraFields.snooze_until && new Date(extraFields.snooze_until).getTime() > Date.now();
    const suppressSend = recurrenceDoneToday || (recurringRule && snoozePending);
    const st = extraFields.spatiotemporal;
    const weather = await getWeatherContextForUser(task.user?.preferences, task);
    const copy = suppressSend
      ? null
      : await buildReminderCopy({
          task,
          kind: "reminder",
          context: {
            location: st?.current_place_name || null,
            timeText: task.reminderTime ? new Date(task.reminderTime).toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" }) : null,
            weather,
            isRecurring: !!recurringRule
          }
        });

    let result = { ok: false, inAppFallback: false, skipped: suppressSend };
    if (!suppressSend) {
      const payload = {
        title: copy.title,
        body: copy.body,
        url: `/tasks?taskId=${task.id}`,
        tag: `reminder-${task.id}`,
        requireInteraction: false,
        vibrate: [200, 100, 200],
        data: { taskId: task.id, type: "reminder" },
      };

      result = await trySendPush({
        userId: task.userId,
        preferences: task.user.preferences,
        payload,
        task,
        userEmail: task.user?.email || null,
        trigger: "reminder",
        logPrefix: `start-reminder task=${task.id}`,
      });
    }

    if (result.ok) sent += 1;
    else if (result.inAppFallback) inAppFallback += 1;
    else skipped += 1;

    // 无论发送成功与否，都更新 metadata 里的 reminder_sent_at，避免同一分钟重复尝试
    // 重复约定（每天/每周/每月）：记录本期已处理（recurrence_fired_for）并把 reminderTime/endTime 推进到下一周期
    const delivered = result.ok || result.inAppFallback;
    const nextReminder = recurringRule
      ? computeNextReminderTime(task.reminderTime, recurringRule, extraFields.custom_recurrence, now)
      : null;
    try {
      const data = { metadata: buildTaskMetadataWithExtra(task, {
        reminder_sent_at: now.toISOString(),
        ...(anchorISO && recurringRule ? { recurrence_fired_for: anchorISO } : {}),
        // 持续提醒：以本次到期发送为起点，之后按 notification_interval 由 sendPersistentReminders 续提醒
        ...(extraFields.persistent_reminder === true ? { persistent_last_sent_at: now.toISOString() } : {}),
        // 提醒已送达（推送或应用内）而用户还没打卡：挂上本期打卡核对锚点，
        // 由 sendRecurringCheckbacks 在 +5/+20 分钟轻声补提醒，仍未勾选则等下一期。
        // 免打扰/静音规则期间不挂锚点：此刻的补提醒同样不会弹窗，只会在通知中心堆记录。
        ...(anchorISO && recurringRule && delivered && !recurrenceDoneToday && !["dnd", "muted_by_rule"].includes(result.reason)
          ? { recurrence_checkback_anchor: anchorISO, recurrence_checkback_count: 0 }
          : {})
      }) };
      if (nextReminder) {
        data.reminderTime = nextReminder;
        if (task.endTime) {
          data.endTime = new Date(task.endTime.getTime() + (nextReminder.getTime() - task.reminderTime.getTime()));
        }
        console.log(`[reminderSender] task=${task.id} 重复约定已推进到下一周期 ${nextReminder.toISOString()}`);
      }
      await prisma.task.update({ where: { id: task.id }, data });
    } catch (updateErr) {
      console.warn(`[reminderSender] task=${task.id} failed to update reminder_sent_at:`, updateErr);
    }
  }

  const result = { sent, skipped, inAppFallback, total: dueTasks.length };
  if (dueTasks.length > 0) {
    console.log("[reminderSender] start reminders:", result);
  }
  return result;
}

/**
 * 在约定 end_time 到达时发送一次「温和跟进」：
 * 不把它当作闹钟，而是像助手一样问用户是否完成、是否需要延长。
 */
export async function sendEndTimeFollowUps() {
  const now = new Date();
  if (!isWebPushConfigured()) {
    console.log("[reminderSender] web push not configured, skipping follow-up push (will still create in-app notifications)");
  }

  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      endTime: { not: null, lte: now },
    },
    include: { user: { include: { preferences: true } } },
  });

  let sent = 0;
  let skipped = 0;
  let inAppFallback = 0;

  for (const task of candidates) {
    const extra = getTaskExtraFields(task);
    const lastSentAt = extra.end_reminder_sent_at ? new Date(extra.end_reminder_sent_at) : null;
    // 只对“当前 end_time 比上次跟进时间更新”的任务触发，避免重复
    if (lastSentAt && task.endTime <= lastSentAt) {
      continue;
    }
    // 轻轻放下生效中：本周期不再跟进
    if (isGentlyDismissed(extra, now)) {
      skipped += 1;
      continue;
    }

    // 重复约定今天已打卡：窗口结束的温和跟进不再打扰，只记已处理（否则 endTime 未推进会每轮重复挑选）
    const beijingToday = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    if (["daily", "weekly", "monthly", "custom"].includes(extra.repeat_rule)
      && extra.recurrence_last_done === beijingToday) {
      try {
        await prisma.task.update({
          where: { id: task.id },
          data: { metadata: buildTaskMetadataWithExtra(task, { end_reminder_sent_at: new Date().toISOString() }) }
        });
      } catch (err) {
        console.warn(`[reminderSender] task=${task.id} failed to mark end follow-up handled:`, err);
      }
      skipped += 1;
      continue;
    }

    const copy = await buildReminderCopy({
      task,
      kind: "follow_up",
      context: {
        timeText: task.endTime ? new Date(task.endTime).toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" }) : null
      }
    });

    const payload = {
      title: copy.title,
      body: copy.body,
      url: `/tasks?taskId=${task.id}`,
      tag: `followup-${task.id}`,
      requireInteraction: false,
      vibrate: [150, 80, 150],
      data: { taskId: task.id, type: "follow_up" },
    };

    const result = await trySendPush({
      userId: task.userId,
      preferences: task.user.preferences,
      payload,
      task,
      userEmail: task.user?.email || null,
      trigger: "follow_up",
      logPrefix: `end-followup task=${task.id}`,
    });

    if (result.ok) sent += 1;
    else if (result.inAppFallback) inAppFallback += 1;
    else skipped += 1;

    try {
      await prisma.task.update({
        where: { id: task.id },
        data: {
          metadata: buildTaskMetadataWithExtra(task, { end_reminder_sent_at: now.toISOString() }),
        },
      });
    } catch (updateErr) {
      console.warn(`[reminderSender] task=${task.id} failed to update end_reminder_sent_at:`, updateErr);
    }
  }

  const result = { sent, skipped, inAppFallback, total: candidates.length };
  if (candidates.length > 0) {
    console.log("[reminderSender] end-time follow-ups:", result);
  }
  return result;
}

/**
 * 遗忘对抗提醒：约定过期满一周，或创建满一周仍未完成，自动提醒一次。
 * 依据艾宾浩斯遗忘曲线——一周后记忆留存最低，此时一次提示最能挽回遗忘的约定。
 */
export async function sendForgetReminders() {
  const now = new Date();
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  if (!isWebPushConfigured()) {
    console.log("[reminderSender] web push not configured, skipping forget reminders (will still create in-app notifications)");
  }

  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      OR: [
        { dueAt: { not: null, lte: oneWeekAgo } },
        { createdAt: { lte: oneWeekAgo } }
      ]
    },
    include: { user: { include: { preferences: true } } },
  });

  let sent = 0;
  let skipped = 0;
  let inAppFallback = 0;

  for (const task of candidates) {
    const extra = getTaskExtraFields(task);
    // 每个约定只提醒一次，避免反复打扰
    if (extra.forget_reminder_sent_at) continue;
    // 轻轻放下生效中：本周期静默
    if (isGentlyDismissed(extra, now)) continue;

    const overdueByDue = task.dueAt && task.dueAt <= oneWeekAgo;
    const days = overdueByDue
      ? Math.floor((now.getTime() - task.dueAt.getTime()) / (24 * 60 * 60 * 1000))
      : Math.floor((now.getTime() - task.createdAt.getTime()) / (24 * 60 * 60 * 1000));

    const copy = await buildReminderCopy({ task, kind: "forget", context: { days } });

    const payload = {
      title: copy.title,
      body: copy.body,
      url: `/tasks?taskId=${task.id}`,
      tag: `forget-${task.id}`,
      requireInteraction: false,
      vibrate: [200, 100, 200],
      data: { taskId: task.id, type: "forget_reminder" },
    };

    const result = await trySendPush({
      userId: task.userId,
      preferences: task.user.preferences,
      payload,
      task,
      userEmail: task.user?.email || null,
      trigger: "forget",
      logPrefix: `forget-reminder task=${task.id}`,
    });

    if (result.ok) sent += 1;
    else if (result.inAppFallback) inAppFallback += 1;
    else skipped += 1;

    try {
      await prisma.task.update({
        where: { id: task.id },
        data: {
          metadata: buildTaskMetadataWithExtra(task, { forget_reminder_sent_at: now.toISOString() }),
        },
      });
    } catch (updateErr) {
      console.warn(`[reminderSender] task=${task.id} failed to update forget_reminder_sent_at:`, updateErr);
    }
  }

  const result = { sent, skipped, inAppFallback, total: candidates.length };
  if (candidates.length > 0) {
    console.log("[reminderSender] forget reminders:", result);
  }
  return result;
}

/**
 * 短延后序列再提醒：用户点"5分钟后"，到点后用"现在方便处理吗"轻声唤回。
 * 最多两次短延后（5→15分钟），当天不再处理后转入晚间回顾（21:00 一次），深夜静默。
 * 数据约定（tasks.js PATCH 归一化写入）：
 *   snooze_until 延后到点时刻；short_snooze_count 当日短延次数；
 *   snooze_evening_review=true 表示进入晚间回顾；comeback_sent_at 上次处理到的 snooze 时刻（去重）。
 */
export async function sendSnoozeComebacks() {
  const now = new Date();
  if (isQuietHours(now)) return { sent: 0, total: 0, quiet: true };

  // 候选：近期有提醒时间且未完成的约定（snooze 字段在 metadata Json 里，只能内存过滤）。
  // 重复约定顺延不改写 reminderTime（可能已是明天的排期），所以不按 reminderTime 上限过滤，
  // 依靠内存里的 snooze_until / comeback_sent_at 去重保证正确性。
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 3600 * 1000);
  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      reminderTime: { not: null, gte: twoDaysAgo }
    },
    include: { user: { include: { preferences: true } } },
    take: 300
  });

  let sent = 0;
  let inAppFallback = 0;

  for (const task of candidates) {
    const extra = getTaskExtraFields(task);
    const snoozeUntil = extra.snooze_until ? new Date(extra.snooze_until) : null;
    if (!snoozeUntil || isNaN(snoozeUntil.getTime())) continue;
    if (snoozeUntil.getTime() > now.getTime()) continue;
    // 轻轻放下生效中：顺延唤回一并静默
    if (isGentlyDismissed(extra, now)) continue;
    // 本次 snooze 已处理过（comeback 已发或已转晚间）则跳过
    const comebackAt = extra.comeback_sent_at ? new Date(extra.comeback_sent_at) : null;
    if (comebackAt && !isNaN(comebackAt.getTime()) && comebackAt.getTime() >= snoozeUntil.getTime()) continue;

    const evening = extra.snooze_evening_review === true;
    const shortCount = Number(extra.short_snooze_count || 0);
    // 短延后超过两次（本不应再短延）：直接转晚间回顾，不打扰
    if (!evening && nextShortSnoozeMinutes(shortCount) === null) {
      await prisma.task.update({
        where: { id: task.id },
        data: {
          metadata: buildTaskMetadataWithExtra(task, {
            comeback_sent_at: now.toISOString(),
            snooze_evening_review: true
          })
        }
      }).catch(() => {});
      continue;
    }

    // 重复约定：预告下一次提醒时间，让用户知道"这次没空也没关系，它还会来"
    const recurringRule = ["daily", "weekly", "monthly", "custom"].includes(extra.repeat_rule) ? extra.repeat_rule : null;
    let nextOccurrenceText = null;
    if (recurringRule && task.reminderTime) {
      const next = computeNextReminderTime(task.reminderTime, recurringRule, extra.custom_recurrence, now);
      if (next) nextOccurrenceText = `${String(next.getHours()).padStart(2, "0")}:${String(next.getMinutes()).padStart(2, "0")}`;
    }
    const weather = await getWeatherContextForUser(task.user?.preferences, task);
    const copy = await buildReminderCopy({
      task,
      kind: "snooze_comeback",
      context: {
        evening,
        isRecurring: !!recurringRule,
        nextOccurrenceText,
        weather
      }
    });

    const payload = {
      title: copy.title,
      body: copy.body,
      url: `/tasks?taskId=${task.id}`,
      tag: `comeback-${task.id}`,
      requireInteraction: false,
      vibrate: [120, 80, 120],
      data: { taskId: task.id, type: "snooze_comeback" }
    };

    const result = await trySendPush({
      userId: task.userId,
      preferences: task.user.preferences,
      payload,
      task,
      userEmail: task.user?.email || null,
      trigger: "snooze",
      logPrefix: `snooze-comeback task=${task.id}${evening ? " evening" : ""}`
    });
    if (result.ok) sent += 1;
    else if (result.inAppFallback) inAppFallback += 1;

    // 标记本次 snooze 已处理；晚间回顾处理后清除序列，第二天重新计数
    const patch = { comeback_sent_at: now.toISOString() };
    if (evening) {
      patch.snooze_evening_review = false;
      patch.short_snooze_count = 0;
      patch.snooze_until = null;
    }
    await prisma.task.update({
      where: { id: task.id },
      data: { metadata: buildTaskMetadataWithExtra(task, patch) }
    }).catch((e) => console.warn(`[reminderSender] task=${task.id} comeback mark failed:`, e?.message || e));
  }

  const result = { sent, inAppFallback, total: candidates.length };
  if (sent > 0 || inAppFallback > 0) console.log("[reminderSender] snooze comebacks:", result);
  return result;
}

/**
 * 重复约定打卡核对唤回：本期提醒已送达但用户还没勾选完成时，+5 分钟、+20 分钟各轻声补提醒一次。
 * 设计原则（不制造心理压力）：
 * - 最多两次补提醒，之后本期不再打扰，安静等下一期提醒照常到来；
 * - 用户一打卡（tasks.js 会清掉核对锚点）或点「稍后」（snooze 唤回接管）立刻停止；
 * - 深夜静默（22:00-07:00 不补），与整体提醒预算共用每日上限。
 * 数据约定：
 *   recurrence_checkback_anchor 本期已送达提醒的锚点；recurrence_checkback_count 本期已补提醒次数。
 */
export async function sendRecurringCheckbacks() {
  const now = new Date();
  if (isQuietHours(now)) return { sent: 0, total: 0, quiet: true };

  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      reminderTime: { not: null }
    },
    include: { user: { include: { preferences: true } } },
    take: 300
  });

  const beijingToday = chinaDateStr(now);
  const SLOTS = [5, 20]; // 分钟：本期提醒送达后 +5、+20 各补一次

  let sent = 0;
  let inAppFallback = 0;

  for (const task of candidates) {
    const extra = getTaskExtraFields(task);
    const recurringRule = ["daily", "weekly", "monthly", "custom"].includes(extra.repeat_rule) ? extra.repeat_rule : null;
    if (!recurringRule) continue;

    const anchorISO = extra.recurrence_checkback_anchor;
    if (!anchorISO) continue;

    // 轻轻放下生效中：打卡核对补提醒一并静默（锚点保留，截止点过后自然恢复）
    if (isGentlyDismissed(extra, now)) continue;

    // 今天已打卡：清掉核对状态，本期不再补
    if (extra.recurrence_last_done === beijingToday) {
      await prisma.task.update({
        where: { id: task.id },
        data: { metadata: buildTaskMetadataWithExtra(task, { recurrence_checkback_anchor: null, recurrence_checkback_count: 0 }) }
      }).catch(() => {});
      continue;
    }

    // 本期已过（排期已到下一期）：清掉旧核对状态，交由 sendDueReminders 发新一期并挂新锚点
    if (task.reminderTime && task.reminderTime.getTime() <= now.getTime()) {
      await prisma.task.update({
        where: { id: task.id },
        data: { metadata: buildTaskMetadataWithExtra(task, { recurrence_checkback_anchor: null, recurrence_checkback_count: 0 }) }
      }).catch(() => {});
      continue;
    }

    const anchorDate = new Date(anchorISO);
    if (isNaN(anchorDate.getTime())) continue;
    const elapsedMin = (now.getTime() - anchorDate.getTime()) / 60000;
    const dueSlots = SLOTS.filter((m) => elapsedMin >= m).length;
    let count = Number(extra.recurrence_checkback_count || 0);
    // 补提醒已发满两次：本期收尾，安静等下一期
    if (count >= SLOTS.length || dueSlots <= count) continue;

    const nextOccurrenceText = task.reminderTime
      ? `${String(task.reminderTime.getHours()).padStart(2, "0")}:${String(task.reminderTime.getMinutes()).padStart(2, "0")}`
      : null;
    const weather = await getWeatherContextForUser(task.user?.preferences, task);
    const copy = await buildReminderCopy({
      task,
      kind: "recurring_checkback",
      context: {
        isRecurring: true,
        nextOccurrenceText,
        checkback: true,
        attempt: count + 1,
        weather
      }
    });

    const payload = {
      title: copy.title,
      body: copy.body,
      url: `/tasks?taskId=${task.id}`,
      tag: `checkback-${task.id}`,
      requireInteraction: false,
      vibrate: [120, 80, 120],
      data: { taskId: task.id, type: "recurring_checkback" }
    };

    const result = await trySendPush({
      userId: task.userId,
      preferences: task.user.preferences,
      payload,
      task,
      userEmail: task.user?.email || null,
      trigger: "checkback",
      logPrefix: `recurring-checkback task=${task.id}#${count + 1}`
    });
    if (result.ok) sent += 1;
    else if (result.inAppFallback) inAppFallback += 1;

    // 无论渠道结果如何，本期已补次数 +1（最多两次，防止无推送渠道时每分钟重复）
    count += 1;
    await prisma.task.update({
      where: { id: task.id },
      data: { metadata: buildTaskMetadataWithExtra(task, { recurrence_checkback_count: count, ...(count >= SLOTS.length ? { recurrence_checkback_anchor: null } : {}) }) }
    }).catch((e) => console.warn(`[reminderSender] task=${task.id} checkback mark failed:`, e?.message || e));
  }

  const result = { sent, inAppFallback, total: candidates.length };
  if (sent > 0 || inAppFallback > 0) console.log("[reminderSender] recurring checkbacks:", result);
  return result;
}

/**
 * 逾期衰减治理：逾期不是需要不断加红的状态，而是需要分级处理：
 * - 1-2 天：提醒一次（温柔）
 * - 3-7 天：问一次"拆小/改期/调整目标"
 * - 8-14 天：静默（不主动推）
 * - 15-30 天：每周回顾一次（移出红色压力区）
 * - >30 天：一次"继续/改项目/归档/删除"决策询问（消除心理债务）
 * 去重：decay_sent_stage 记录已处理等级；weekly_review 额外要求间隔 ≥7 天。
 */
export async function sendOverdueDecayReminders() {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      OR: [
        { endTime: { not: null, lte: now } },
        { dueAt: { not: null, lte: now } }
      ],
      updatedAt: { gte: thirtyDaysAgo }
    },
    include: { user: { include: { preferences: true } } },
    take: 300
  });

  let sent = 0;
  let inAppFallback = 0;

  for (const task of candidates) {
    const overdue = getHardOverdue(task, now);
    if (!overdue.overdue) continue;
    const stage = overdueDecayStage(overdue.overdueDays);

    const extra = getTaskExtraFields(task);
    const lastStage = extra.decay_sent_stage || null;
    const lastAt = extra.decay_sent_at ? new Date(extra.decay_sent_at) : null;
    if (lastStage === stage && stage !== "weekly_review") continue;
    if (stage === "weekly_review" && lastAt && now.getTime() - lastAt.getTime() < 7 * 24 * 3600 * 1000) continue;
    // 轻轻放下生效中：逾期衰减提醒也保持静默
    if (isGentlyDismissed(extra, now)) continue;
    // low_freq 不主动推（待复盘，只在周回顾出现）
    if (stage === "low_freq") {
      await prisma.task.update({
        where: { id: task.id },
        data: { metadata: buildTaskMetadataWithExtra(task, { decay_sent_stage: stage, decay_sent_at: now.toISOString() }) }
      }).catch(() => {});
      continue;
    }

    const n = overdue.overdueDays;
    const copy =
      stage === "recent"
        ? { title: `「${task.title}」过期 ${n} 天了`, body: "还需要它吗？需要的话挑个 5-15 分钟的小步骤开始；不需要可以改期或归档。" }
        : stage === "reconfirm"
          ? { title: `「${task.title}」已逾期 ${n} 天`, body: "继续硬扛容易一直拖着。要不要：拆成一个 10 分钟小步骤 / 改到本周晚些时候 / 调整目标？" }
          : stage === "weekly_review"
            ? { title: `本周回顾 · ${task.title}`, body: `这件约定已放 ${n} 天。本周回顾时顺便决定：继续做、改成长期项目，还是先归档。` }
            : { title: `「${task.title}」已经 ${n} 天没有推进`, body: "它可能不再是紧急任务。你想：继续并拆小 / 改成每周收集箱 / 下周再回顾 / 暂时归档 / 删除？" };

    const payload = {
      title: copy.title,
      body: copy.body,
      url: `/tasks?taskId=${task.id}`,
      tag: `decay-${task.id}`,
      requireInteraction: false,
      vibrate: [150, 100, 150],
      data: { taskId: task.id, type: "overdue_decay", stage, overdue_days: n }
    };

    const result = await trySendPush({
      userId: task.userId,
      preferences: task.user.preferences,
      payload,
      task,
      userEmail: task.user?.email || null,
      trigger: "decay",
      logPrefix: `overdue-decay task=${task.id} stage=${stage}`
    });
    if (result.ok) sent += 1;
    else if (result.inAppFallback) inAppFallback += 1;

    await prisma.task.update({
      where: { id: task.id },
      data: { metadata: buildTaskMetadataWithExtra(task, { decay_sent_stage: stage, decay_sent_at: now.toISOString() }) }
    }).catch((e) => console.warn(`[reminderSender] task=${task.id} decay mark failed:`, e?.message || e));
  }

  const result = { sent, inAppFallback, total: candidates.length };
  if (sent > 0 || inAppFallback > 0) console.log("[reminderSender] overdue decay:", result);
  return result;
}

function getAdvanceSentKeys(extra) {
  return Array.isArray(extra?.advance_sent_keys)
    ? extra.advance_sent_keys.filter((key) => typeof key === "string")
    : [];
}

/**
 * 提前提醒（按用户基础设置）：
 * - task.advance_reminders（分钟）与用户通知规则 action_advance_minutes 合并
 * - reminder_strategy.steps 里的自定义节点也在此调度（关闭页面同样能收到）
 * - email_reminder.advance_hours 只走邮件渠道，不额外弹推送
 * 每个「本轮提醒时刻 + 提前量」只发一次，去重键同步序列化给前端，避免双端重复。
 */
export async function sendAdvanceReminders() {
  const now = new Date();
  const horizon = new Date(now.getTime() + 49 * 3600 * 1000);
  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      reminderTime: { gt: now, lte: horizon }
    },
    include: { user: { include: { preferences: true } } },
    take: 500
  });

  let sent = 0;
  let skipped = 0;
  let inAppFallback = 0;

  for (const task of candidates) {
    const extra = getTaskExtraFields(task);
    if (isGentlyDismissed(extra, now)) {
      skipped += 1;
      continue;
    }
    const recurringRule = ["daily", "weekly", "monthly", "custom"].includes(extra.repeat_rule) ? extra.repeat_rule : null;
    const beijingToday = chinaDateStr(now);
    if (recurringRule && extra.recurrence_last_done === beijingToday) continue;
    // 用户已明确「稍后」：本次提醒的提前量不再按原时刻打扰，交给顺延唤回
    const snoozeUntil = extra.snooze_until ? new Date(extra.snooze_until) : null;
    if (snoozeUntil && !isNaN(snoozeUntil.getTime()) && snoozeUntil.getTime() > now.getTime()) continue;

    const rules = await loadNotificationRules(task.userId);
    const policy = resolveNotificationPolicy({
      task,
      preferences: task.user?.preferences,
      rules,
      now,
      userEmail: task.user?.email || null
    });
    const points = buildAdvancePoints({ task, policy, now });
    if (points.length === 0) continue;

    const sentKeys = getAdvanceSentKeys(extra);
    const firedKeys = [];
    let weather;
    const getWeather = async () => {
      if (weather === undefined) {
        weather = await getWeatherContextForUser(task.user?.preferences, task);
      }
      return weather;
    };

    for (const point of points) {
      if (sentKeys.includes(point.key) || firedKeys.includes(point.key)) continue;

      let copy;
      if (point.type === "strategy") {
        const custom = String(point.customMessage || "").trim();
        const ahead = point.minutes >= 60 ? `${Math.round(point.minutes / 60)} 小时` : `${point.minutes} 分钟`;
        copy = {
          title: `⏳ ${task.title} 倒计时`,
          body: custom || `还有 ${ahead}，先跟你打个招呼。`
        };
        if (point.messageType === "urgent") copy.title = `🚨 紧急提醒：${task.title}`;
        else if (point.messageType === "encouraging") copy.title = `✨ 加油：${task.title}`;
        else if (point.messageType === "summary") copy.title = `📊 状态摘要：${task.title}`;
      } else {
        copy = await buildReminderCopy({
          task,
          kind: "advance",
          context: {
            advanceMinutes: point.minutes,
            timeText: task.reminderTime ? new Date(task.reminderTime).toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" }) : null,
            weather: await getWeather(),
            isRecurring: !!recurringRule
          }
        });
      }

      const payload = {
        title: copy.title,
        body: copy.body,
        url: `/tasks?taskId=${task.id}`,
        tag: `advance-${task.id}-${point.type}-${point.minutes}`,
        requireInteraction: false,
        vibrate: [150, 80, 150],
        data: {
          taskId: task.id,
          type: "advance_reminder",
          advance_type: point.type,
          minutes: point.minutes,
          anchor: point.key.split("|")[0]
        }
      };

      const result = await trySendPush({
        userId: task.userId,
        preferences: task.user.preferences,
        payload,
        task,
        userEmail: task.user?.email || null,
        trigger: "advance",
        // 提前提醒是用户主动设置的服务，不占用每日主动提醒预算——
        // 否则几个提前量就会把到点提醒挤成应用内，反而违背用户预期
        budgetAware: false,
        // 配了「邮件提前 N 小时」时，邮件只在那些点发送；普通提前点走应用内/浏览器
        channelFilter: point.type === "email"
          ? ["email"]
          : policy.advanceEmailHours.length > 0
            ? ["in_app", "browser"]
            : null,
        allowWechat: false,
        allowEmail: point.type !== "strategy",
        logPrefix: `advance-reminder task=${task.id} ${point.type} ${point.minutes}m`
      });

      if (result.ok) sent += 1;
      else if (result.inAppFallback) inAppFallback += 1;
      else skipped += 1;
      firedKeys.push(point.key);
    }

    if (firedKeys.length > 0) {
      try {
        const nextKeys = [...new Set([...sentKeys, ...firedKeys])].slice(-60);
        await patchTaskMetadataLatest(task.id, { advance_sent_keys: nextKeys });
      } catch (err) {
        console.warn(`[reminderSender] task=${task.id} failed to mark advance keys:`, err?.message || err);
      }
    }
  }

  const result = { sent, inAppFallback, skipped, total: candidates.length };
  if (sent > 0 || inAppFallback > 0) console.log("[reminderSender] advance reminders:", result);
  return result;
}

/**
 * 持续提醒（按用户基础设置）：
 * - 仅处理「已到期但未完成、勾了 persistent_reminder」的约定；到期后最多续提醒 24 小时，
 *   之后交给逾期衰减治理，避免长期债务被反复骚扰
 * - 间隔取 notification_interval（5-60 分钟），只在有推送/微信通道时执行；
 *   应用内持续提醒仍由页面打开时的 NotificationManager 承担，避免双端重复
 * - 深夜静默、免打扰、每日预算与普通提醒共用
 */
export async function sendPersistentReminders() {
  const now = new Date();
  if (isQuietHours(now)) return { sent: 0, total: 0, quiet: true };

  const since = new Date(now.getTime() - 24 * 3600 * 1000);
  const candidates = await prisma.task.findMany({
    where: {
      deletedAt: null,
      status: { notIn: ["DONE", "ARCHIVED"] },
      reminderTime: { not: null, lte: now, gte: since }
    },
    include: { user: { include: { preferences: true } } },
    take: 300
  });

  let sent = 0;
  let skipped = 0;
  const todayStr = chinaDateStr(now);

  for (const task of candidates) {
    const extra = getTaskExtraFields(task);
    if (extra.persistent_reminder !== true) continue;
    if (isGentlyDismissed(extra, now)) {
      skipped += 1;
      continue;
    }
    const recurringRule = ["daily", "weekly", "monthly", "custom"].includes(extra.repeat_rule) ? extra.repeat_rule : null;
    if (recurringRule && extra.recurrence_last_done === todayStr) continue;
    const snoozeUntil = extra.snooze_until ? new Date(extra.snooze_until) : null;
    if (snoozeUntil && !isNaN(snoozeUntil.getTime()) && snoozeUntil.getTime() > now.getTime()) continue;

    const preferences = task.user?.preferences;
    // 没有推送/微信通道时不做服务端重复：页面打开时由应用内提醒卡片持续提醒
    if (!shouldSendPush(preferences)) continue;
    if (!getPushSubscription(preferences) && !getOpenid(preferences)) continue;
    if (getDailyReminderUsage(preferences, todayStr) >= DAILY_REMINDER_BUDGET) continue;

    const rules = await loadNotificationRules(task.userId);
    const policy = resolveNotificationPolicy({
      task,
      preferences,
      rules,
      now,
      userEmail: task.user?.email || null
    });
    if (!policy.persistent || policy.muted || policy.dnd.active || !policy.push) continue;

    const lastSent = extra.persistent_last_sent_at ? new Date(extra.persistent_last_sent_at) : null;
    const intervalMs = policy.interval * 60 * 1000;
    if (lastSent && !isNaN(lastSent.getTime()) && now.getTime() - lastSent.getTime() < intervalMs) continue;

    const copy = await buildReminderCopy({
      task,
      kind: "persistent",
      context: {
        isRecurring: !!recurringRule,
        timeText: task.reminderTime ? new Date(task.reminderTime).toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" }) : null
      }
    });

    const payload = {
      title: copy.title,
      body: copy.body,
      url: `/tasks?taskId=${task.id}`,
      tag: `persistent-${task.id}`,
      requireInteraction: true,
      vibrate: [200, 100, 200],
      data: { taskId: task.id, type: "persistent_reminder" }
    };

    const result = await trySendPush({
      userId: task.userId,
      preferences,
      payload,
      task,
      userEmail: task.user?.email || null,
      trigger: "persistent",
      channelFilter: ["browser"],
      allowWechat: false,
      allowEmail: false,
      logPrefix: `persistent-reminder task=${task.id}`
    });
    if (result.ok) sent += 1;
    else skipped += 1;

    try {
      await patchTaskMetadataLatest(task.id, { persistent_last_sent_at: now.toISOString() });
    } catch (err) {
      console.warn(`[reminderSender] task=${task.id} failed to mark persistent sent:`, err?.message || err);
    }
  }

  const result = { sent, skipped, total: candidates.length };
  if (sent > 0) console.log("[reminderSender] persistent reminders:", result);
  return result;
}

export async function sendTestPush(userId) {
  if (!isWebPushConfigured()) {
    return { ok: false, error: "web_push_not_configured" };
  }

  const preferences = await prisma.userPreference.findUnique({ where: { userId } });
  const subscription = getPushSubscription(preferences);
  if (!subscription) {
    return { ok: false, error: "no_push_subscription" };
  }
  if (!shouldSendPush(preferences)) {
    return { ok: false, error: "push_disabled_by_user" };
  }

  const payload = {
    title: "SoulSentry 测试通知",
    body: "如果您看到这条消息，说明推送服务已正常工作。",
    url: "/",
    tag: "test-push",
    requireInteraction: false,
    vibrate: [200, 100, 200],
    data: { type: "test" },
  };

  try {
    await sendPushNotification(subscription, payload);
    return { ok: true };
  } catch (err) {
    if (err?.statusCode === 410 || err?.statusCode === 404) {
      await prisma.userPreference.update({
        where: { userId },
        data: {
          metadata: {
            ...(preferences?.metadata || {}),
            _extraFields: {
              ...getUserExtraFields(preferences),
              push_subscription: null,
            },
          },
        },
      }).catch(() => {});
    }
    return { ok: false, error: err?.message || String(err), statusCode: err?.statusCode };
  }
}
