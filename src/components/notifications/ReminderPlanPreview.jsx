import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent } from "@/components/ui/card";
import { Sparkles } from "lucide-react";

// 把「约定基础设置 + 约定时刻 + 免打扰 + 分类规则」翻译成用户能看懂的提醒计划：
// 设定基础约定时就能看到届时会怎样被提醒，而不是保存后才发现落在免打扰里。

const REPEAT_LABELS = { daily: "每天", weekly: "每周", monthly: "每月", custom: "自定义周期" };
const CHANNEL_LABELS = { in_app: "应用内", browser: "浏览器推送", email: "邮件" };

function parseTimeToMinutes(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function minutesInWindow(minutes, start, end) {
  if (minutes == null || start == null || end == null || start === end) return false;
  return start < end
    ? minutes >= start && minutes < end
    : minutes >= start || minutes < end;
}

function findMatchingRule(rules, task) {
  const candidates = (Array.isArray(rules) ? rules : [])
    .map((rule, index) => {
      if (!rule || !rule.is_enabled) return null;
      const category = rule.condition_category || "all";
      const priority = rule.condition_priority || "all";
      const categoryHit = category === "all" || category === task?.category;
      const priorityHit = priority === "all" || priority === task?.priority;
      if (!categoryHit || !priorityHit) return null;
      const score = (category !== "all" ? 2 : 0) + (priority !== "all" ? 1 : 0);
      return { rule, index, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return candidates[0]?.rule || null;
}

function formatAdvanceLabel(minutes) {
  const value = Number(minutes);
  if (!Number.isFinite(value) || value <= 0) return "";
  if (value < 60) return `${value} 分钟`;
  const hours = value / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} 小时`;
}

export default function ReminderPlanPreview({
  task,
  channels,
  advanceReminders,
  persistentReminder,
  notificationInterval
}) {
  const { data: currentUser } = useQuery({
    queryKey: ["currentUser"],
    queryFn: () => base44.auth.me()
  });

  const { data: rules = [] } = useQuery({
    queryKey: ["notificationRules"],
    queryFn: () => base44.entities.NotificationRule.list(),
    initialData: []
  });

  // 从未配置过渠道的旧约定，实际派发默认是应用内 + 浏览器，预览也必须保持一致
  const activeChannels = Array.isArray(channels)
    ? channels
    : Array.isArray(task?.notification_channels)
      ? task.notification_channels
      : ["in_app", "browser"];

  const reminderAt = task?.reminder_time ? new Date(task.reminder_time) : null;
  const hasReminder = Boolean(reminderAt && !Number.isNaN(reminderAt.getTime()));
  const repeatRule = task?.repeat_rule;
  const isRecurring = Boolean(repeatRule && repeatRule !== "none");
  const reminderPast = hasReminder && reminderAt.getTime() < Date.now();
  const pad = (n) => String(n).padStart(2, "0");
  const timeLabel = hasReminder ? `${pad(reminderAt.getHours())}:${pad(reminderAt.getMinutes())}` : "";
  const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayDiff = hasReminder
    ? Math.round((dayStart(reminderAt).getTime() - dayStart(new Date()).getTime()) / 86400000)
    : null;
  const dayPrefix = hasReminder
    ? dayDiff === 0
      ? "今天"
      : dayDiff === 1
        ? "明天"
        : dayDiff === 2
          ? "后天"
          : dayDiff === -1
            ? "昨天"
            : dayDiff === -2
              ? "前天"
              : `周${"日一二三四五六"[reminderAt.getDay()]} ${reminderAt.getMonth() + 1}月${reminderAt.getDate()}日`
    : "";

  const selectedChannels = activeChannels.filter((channel) => CHANNEL_LABELS[channel]);
  const channelText = selectedChannels.length
    ? `提醒渠道：${selectedChannels.map((channel) => CHANNEL_LABELS[channel]).join("、")}`
    : "未选择提醒渠道：保存后这条约定不会主动提醒。";

  const advance = [...(advanceReminders || [])]
    .filter((minutes) => Number(minutes) > 0)
    .sort((a, b) => b - a);
  const extraNotes = [];
  if (advance.length > 0) {
    extraNotes.push(`提前 ${advance.map(formatAdvanceLabel).join("、")} 各提醒一次`);
  }
  if (persistentReminder) {
    extraNotes.push(`到期未完成时每 ${notificationInterval || 15} 分钟持续提醒`);
  }
  const emailNote = selectedChannels.includes("email")
    ? task?.email_reminder?.enabled === false
      ? ""
      : task?.email_reminder?.enabled
        ? (task.email_reminder.advance_hours?.length
          ? `邮件会提前 ${task.email_reminder.advance_hours.map(formatAdvanceLabel).join("、")} 发送`
          : "邮件会在到期时发送")
        : "邮件会发送到你的账户邮箱"
    : "";

  const dndEnabled = currentUser?.dnd_settings?.enabled || currentUser?.preferences?.quiet_hours_enabled === true;
  const dndStart = currentUser?.dnd_settings?.start_time || currentUser?.preferences?.quiet_hours_start || "22:00";
  const dndEnd = currentUser?.dnd_settings?.end_time || currentUser?.preferences?.quiet_hours_end || "08:00";
  const reminderMinutes = hasReminder ? reminderAt.getHours() * 60 + reminderAt.getMinutes() : null;
  const reminderInDnd = dndEnabled && minutesInWindow(
    reminderMinutes,
    parseTimeToMinutes(dndStart),
    parseTimeToMinutes(dndEnd)
  );

  const matchedRule = findMatchingRule(rules, task);
  const mutedByRule = Boolean(matchedRule?.action_mute);
  const emailDisabled = selectedChannels.includes("email") && task?.email_reminder?.enabled === false;

  let previewPrimary;
  if (!hasReminder) {
    previewPrimary = "还没有设置提醒时间：设置后系统会在约定到点前，按这里的渠道和提前量提醒你。";
  } else if (isRecurring) {
    previewPrimary = `按「${REPEAT_LABELS[repeatRule] || repeatRule}」在 ${timeLabel} 提醒你。`;
  } else if (reminderPast) {
    previewPrimary = `设定的提醒时间（${dayPrefix} ${timeLabel}）已经过去；一次性约定不会补发这次提醒，建议改到未来时间。`;
  } else {
    previewPrimary = `将在${dayPrefix} ${timeLabel} 提醒你。`;
  }

  return (
    <Card className="border-0 shadow-lg bg-gradient-to-br from-indigo-50 via-white to-blue-50">
      <CardContent className="pt-6 space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-500" />
          <h4 className="font-semibold text-slate-800">这条约定会怎样提醒你</h4>
        </div>
        <p className="text-sm text-slate-700">{previewPrimary}</p>
        <div className="space-y-1 text-xs text-slate-500">
          <p>{channelText}{emailNote ? `；${emailNote}` : ""}</p>
          {extraNotes.length > 0 && <p>{extraNotes.join("；")}。</p>}
          {reminderInDnd && (
            <p className="text-amber-600">
              提醒时间落在免打扰时段（{dndStart}-{dndEnd}）：届时只进通知中心，不弹窗、不响铃。
            </p>
          )}
          {mutedByRule && (
            <p className="text-amber-600">
              当前分类/优先级命中「{matchedRule.title}」静音规则：届时同样只进通知中心。
            </p>
          )}
          {emailDisabled && (
            <p className="text-amber-600">
              邮件提醒已在「邮件提醒」标签里关闭：即使勾选了邮件渠道，也不会发送。
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
