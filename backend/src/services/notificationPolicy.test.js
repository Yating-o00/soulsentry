import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceKey,
  buildAdvancePoints,
  matchNotificationRule,
  normalizeChannels,
  resolveDndWindow,
  resolveNotificationPolicy
} from "./notificationPolicy.js";

function taskWith(extra = {}, overrides = {}) {
  return {
    id: "task-1",
    title: "晚上跑步",
    category: "health",
    priority: "high",
    reminderTime: new Date(2026, 0, 10, 20, 0),
    metadata: { _extraFields: extra },
    ...overrides
  };
}

function prefsWith(extra = {}, overrides = {}) {
  return {
    emailNotifications: true,
    metadata: { _extraFields: extra },
    ...overrides
  };
}

test("渠道只保留 in_app / browser / email 并去重", () => {
  assert.deepEqual(normalizeChannels(["in_app", "browser", "in_app", "sms", ""]), ["in_app", "browser"]);
  assert.deepEqual(normalizeChannels("email,browser"), ["email", "browser"]);
  assert.deepEqual(normalizeChannels(null), []);
});

test("免打扰支持跨天窗口，也支持引导页的 quiet_hours_enabled", () => {
  const dnd = prefsWith({ dnd_settings: { enabled: true, start_time: "22:00", end_time: "08:00" } });
  assert.equal(resolveDndWindow(dnd, new Date(2026, 0, 1, 23, 30)).active, true);
  assert.equal(resolveDndWindow(dnd, new Date(2026, 0, 1, 7, 59)).active, true);
  assert.equal(resolveDndWindow(dnd, new Date(2026, 0, 1, 8, 0)).active, false);
  assert.equal(resolveDndWindow(dnd, new Date(2026, 0, 1, 12, 0)).active, false);

  const quiet = prefsWith({ quiet_hours_enabled: true, quiet_hours_start: "13:00", quiet_hours_end: "14:00" });
  assert.equal(resolveDndWindow(quiet, new Date(2026, 0, 1, 13, 20)).active, true);
  assert.equal(resolveDndWindow(quiet, new Date(2026, 0, 1, 14, 20)).active, false);

  // start === end 视为未设置，避免误判成全天静音
  const invalid = prefsWith({ dnd_settings: { enabled: true, start_time: "22:00", end_time: "22:00" } });
  assert.equal(resolveDndWindow(invalid, new Date(2026, 0, 1, 22, 30)).active, false);
});

test("只命中启用的分类/优先级规则，且更具体的规则优先", () => {
  const rules = [
    { isEnabled: false, conditionCategory: "health", conditionPriority: "all", title: "停用" },
    { isEnabled: true, conditionCategory: "all", conditionPriority: "all", title: "通用" },
    { isEnabled: true, conditionCategory: "work", conditionPriority: "all", title: "工作" },
    { isEnabled: true, conditionCategory: "health", conditionPriority: "high", title: "健康高优" },
    { isEnabled: true, conditionCategory: "health", conditionPriority: "all", title: "健康" }
  ];
  assert.equal(matchNotificationRule(rules, taskWith()).title, "健康高优");
  assert.equal(matchNotificationRule(rules, taskWith({}, { priority: "medium" })).title, "健康");
  assert.equal(matchNotificationRule(rules, taskWith({}, { category: "study" })).title, "通用");
  assert.equal(matchNotificationRule([], taskWith()), null);
});

test("任务级基础设置优先于用户规则，规则可追加提前提醒", () => {
  const task = taskWith({
    notification_channels: ["in_app", "email"],
    notification_sound: "gentle",
    advance_reminders: [5],
    persistent_reminder: true,
    notification_interval: 99
  });
  const rule = {
    id: "rule-1",
    isEnabled: true,
    title: "健康规则",
    conditionCategory: "health",
    conditionPriority: "all",
    actionSound: "urgent",
    actionChannels: ["browser"],
    actionAdvanceMinutes: [30, 15]
  };
  const policy = resolveNotificationPolicy({
    task,
    preferences: prefsWith(),
    rules: [rule],
    now: new Date(2026, 0, 1, 12, 0)
  });

  assert.deepEqual(policy.channels, ["in_app", "email"]);
  // 规则音效仍然覆盖任务音效（与前端历史口径一致）
  assert.equal(policy.sound, "urgent");
  assert.deepEqual(policy.advanceMinutes, [30, 15, 5]);
  assert.equal(policy.persistent, true);
  assert.equal(policy.interval, 60); // 限制在 5-60
  assert.equal(policy.inApp, true);
  assert.equal(policy.push, false);
  assert.equal(policy.email, true);
});

test("任务未配置渠道时使用规则渠道，两者都没有时默认应用内+浏览器", () => {
  const task = taskWith({});
  const rule = {
    isEnabled: true,
    title: "学习规则",
    conditionCategory: "all",
    conditionPriority: "all",
    actionChannels: ["email"]
  };
  const withRule = resolveNotificationPolicy({
    task,
    preferences: prefsWith(),
    rules: [rule],
    now: new Date(2026, 0, 1, 12, 0)
  });
  assert.deepEqual(withRule.channels, ["email"]);

  const withoutRule = resolveNotificationPolicy({
    task,
    preferences: prefsWith(),
    rules: [],
    now: new Date(2026, 0, 1, 12, 0)
  });
  assert.deepEqual(withoutRule.channels, ["in_app", "browser"]);
});

test("用户显式关掉全部渠道时不再回落到规则或默认", () => {
  const task = taskWith({ notification_channels: [] });
  const rule = {
    isEnabled: true,
    conditionCategory: "all",
    conditionPriority: "all",
    actionChannels: ["browser"]
  };
  const policy = resolveNotificationPolicy({
    task,
    preferences: prefsWith(),
    rules: [rule],
    now: new Date(2026, 0, 1, 12, 0)
  });
  assert.deepEqual(policy.channels, []);
  assert.equal(policy.inApp, false);
  assert.equal(policy.push, false);
  assert.equal(policy.email, false);
});

test("静音规则、静音音效与免打扰被正确标注", () => {
  const task = taskWith({ notification_sound: "none" });
  const rules = [{
    isEnabled: true,
    conditionCategory: "health",
    conditionPriority: "all",
    actionMute: true
  }];
  const policy = resolveNotificationPolicy({
    task,
    preferences: prefsWith({ dnd_settings: { enabled: true, start_time: "22:00", end_time: "08:00" } }),
    rules,
    now: new Date(2026, 0, 1, 23, 0)
  });
  assert.equal(policy.muted, true);
  assert.equal(policy.dnd.active, true);
  assert.equal(policy.silent, true);
  assert.equal(policy.sound, "none");
});

test("配置了邮件提前量时，到期不再补发邮件", () => {
  const task = taskWith({
    notification_channels: ["email"],
    email_reminder: { enabled: true, recipient_email: "me@example.com", advance_hours: [24, 2] }
  });
  const policy = resolveNotificationPolicy({
    task,
    preferences: prefsWith(),
    rules: [],
    now: new Date(2026, 0, 1, 12, 0),
    userEmail: "account@example.com"
  });
  assert.equal(policy.emailRecipient, "me@example.com");
  assert.deepEqual(policy.advanceEmailHours, [24, 2]);
  assert.equal(policy.emailDue, false);
});

test("提前提醒按提醒时刻计算，忽略窗口外的点并生成稳定去重键", () => {
  const now = new Date(2026, 0, 1, 19, 45);
  const task = taskWith(
    {
      notification_channels: ["in_app", "browser"],
      advance_reminders: [15, 30]
    },
    { reminderTime: new Date(2026, 0, 1, 20, 0) }
  );
  const policy = resolveNotificationPolicy({ task, preferences: prefsWith(), rules: [], now });
  const points = buildAdvancePoints({ task, policy, now });

  assert.ok(points.some((point) => point.type === "advance" && point.minutes === 15));
  assert.ok(!points.some((point) => point.type === "advance" && point.minutes === 30));

  const dueISO = new Date(2026, 0, 1, 20, 0).toISOString();
  const fifteen = points.find((point) => point.type === "advance" && point.minutes === 15);
  assert.equal(fifteen.key, advanceKey(dueISO, "advance", 15));
});

test("邮件提前量生成只走邮件渠道的提前点", () => {
  const now = new Date(2026, 0, 1, 19, 0);
  const task = taskWith(
    {
      notification_channels: ["in_app", "browser", "email"],
      email_reminder: { enabled: true, recipient_email: "me@example.com", advance_hours: [1] }
    },
    { reminderTime: new Date(2026, 0, 1, 20, 0) }
  );
  const policy = resolveNotificationPolicy({ task, preferences: prefsWith(), rules: [], now });
  const points = buildAdvancePoints({ task, policy, now });
  const emailPoint = points.find((point) => point.type === "email");
  assert.ok(emailPoint);
  assert.equal(emailPoint.minutes, 60);
  assert.equal(emailPoint.key, advanceKey(new Date(2026, 0, 1, 20, 0).toISOString(), "email", 60));
});

test("提前提醒窗口外（晚 3 分钟）不补发", () => {
  const due = new Date(2026, 0, 1, 20, 0);
  const task = taskWith({ advance_reminders: [15] }, { reminderTime: due });
  const policy = resolveNotificationPolicy({
    task,
    preferences: prefsWith(),
    rules: [],
    now: new Date(2026, 0, 1, 19, 48)
  });
  const points = buildAdvancePoints({
    task,
    policy,
    now: new Date(2026, 0, 1, 19, 48),
    windowMs: 2 * 60 * 1000
  });
  assert.equal(points.length, 0);
});

test("提醒策略里的自定义节点也进入服务端提前调度", () => {
  const now = new Date(2026, 0, 1, 19, 30);
  const task = taskWith({}, {
    reminderTime: new Date(2026, 0, 1, 20, 0),
    reminderStrategy: {
      steps: [
        { offset_minutes: 30, custom_message: "准备开始", message_type: "encouraging" },
        { offset_minutes: 10, custom_message: "马上开始", message_type: "urgent" }
      ]
    }
  });
  const policy = resolveNotificationPolicy({ task, preferences: prefsWith(), rules: [], now });
  const points = buildAdvancePoints({ task, policy, now });
  const step = points.find((point) => point.type === "strategy" && point.minutes === 30);
  assert.ok(step);
  assert.equal(step.customMessage, "准备开始");
  assert.equal(step.messageType, "encouraging");
  assert.ok(!points.some((point) => point.type === "strategy" && point.minutes === 10));
});
