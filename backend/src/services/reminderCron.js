import { schedule } from "node-cron";
import {
  sendDueReminders,
  sendAdvanceReminders,
  sendPersistentReminders,
  sendEndTimeFollowUps,
  sendForgetReminders,
  sendSnoozeComebacks,
  sendRecurringCheckbacks,
  sendOverdueDecayReminders
} from "./reminderSender.js";
import { configureWebPush } from "../lib/webPush.js";

let started = false;

export function startReminderCron() {
  if (started) return;
  started = true;

  configureWebPush();

  // 每分钟检查一次到期的约定提醒
  schedule("* * * * *", async () => {
    try {
      const result = await sendDueReminders();
      if (result.sent > 0 || result.total > 0) {
        console.log("[reminderCron] reminders:", result);
      }
    } catch (err) {
      console.error("[reminderCron] failed:", err);
    }
  });

  // 每分钟检查一次用户基础设置里的提前提醒（含通知规则与邮件提前量）
  schedule("* * * * *", async () => {
    try {
      const result = await sendAdvanceReminders();
      if (result.sent > 0 || result.inAppFallback > 0) {
        console.log("[reminderCron] advance reminders:", result);
      }
    } catch (err) {
      console.error("[reminderCron] advance reminder failed:", err);
    }
  });

  // 每分钟检查持续提醒（过期未完成 + 用户勾选 persistent_reminder）
  schedule("* * * * *", async () => {
    try {
      const result = await sendPersistentReminders();
      if (result.sent > 0) {
        console.log("[reminderCron] persistent reminders:", result);
      }
    } catch (err) {
      console.error("[reminderCron] persistent reminder failed:", err);
    }
  });

  // 每分钟检查一次约定 end_time 跟进
  schedule("* * * * *", async () => {
    try {
      const result = await sendEndTimeFollowUps();
      if (result.sent > 0 || result.total > 0) {
        console.log("[reminderCron] follow-ups:", result);
      }
    } catch (err) {
      console.error("[reminderCron] follow-up failed:", err);
    }
  });

  // 每 10 分钟检查一次遗忘对抗提醒（过期/创建满一周未完成的约定）
  schedule("*/10 * * * *", async () => {
    try {
      const result = await sendForgetReminders();
      if (result.sent > 0 || result.total > 0) {
        console.log("[reminderCron] forget reminders:", result);
      }
    } catch (err) {
      console.error("[reminderCron] forget reminder failed:", err);
    }
  });

  // 每分钟检查短延后到点唤回（5分钟→15分钟→晚间回顾，深夜静默）
  schedule("* * * * *", async () => {
    try {
      const result = await sendSnoozeComebacks();
      if (result.sent > 0) {
        console.log("[reminderCron] snooze comebacks:", result);
      }
    } catch (err) {
      console.error("[reminderCron] snooze comeback failed:", err);
    }
  });

  // 每分钟检查重复约定的打卡核对唤回（提醒送达后 +5/+20 分钟未勾选各补一次，深夜静默）
  schedule("* * * * *", async () => {
    try {
      const result = await sendRecurringCheckbacks();
      if (result.sent > 0 || result.inAppFallback > 0) {
        console.log("[reminderCron] recurring checkbacks:", result);
      }
    } catch (err) {
      console.error("[reminderCron] recurring checkback failed:", err);
    }
  });

  // 每 10 分钟检查逾期衰减治理（1-2天温柔提醒/3-7天重确认/8-14天静默/15-30天周回顾/>30天决策询问）
  schedule("*/10 * * * *", async () => {
    try {
      const result = await sendOverdueDecayReminders();
      if (result.sent > 0) {
        console.log("[reminderCron] overdue decay:", result);
      }
    } catch (err) {
      console.error("[reminderCron] overdue decay failed:", err);
    }
  });

  console.log("[reminderCron] scheduled: every minute (reminders + advance + persistent + follow-ups + snooze comebacks) + every 10 minutes (forget + overdue decay)");
}
