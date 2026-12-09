import React, { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { differenceInMinutes, isPast, parseISO, isSameDay, isWithinInterval, startOfDay, endOfDay, set, getHours, getMinutes, format, isBefore } from "date-fns";
import { toast } from "sonner";
import ReminderActionCard from "@/components/notifications/ReminderActionCard";
import { isTaskGentlyDismissed } from "@/lib/reminderActions";

// 跨页面/跨 mount 持久化的"已通知"状态（避免移动端切换路由时重复弹窗）
// key 形如 notified-<taskId>-<type>-<YYYY-MM-DD>，过期自动清理
const NOTIFIED_STORAGE_KEY = 'ss_notified_keys_v1';
const NOTIFIED_TTL_MS = 36 * 60 * 60 * 1000; // 36 小时后自动失效

const loadNotifiedMap = () => {
  try {
    const raw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return {};
    const map = JSON.parse(raw);
    const now = Date.now();
    let dirty = false;
    Object.keys(map).forEach(k => {
      if (!map[k] || now - map[k] > NOTIFIED_TTL_MS) { delete map[k]; dirty = true; }
    });
    if (dirty) localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(map));
    return map;
  } catch { return {}; }
};

const isNotified = (key) => {
  const map = loadNotifiedMap();
  return !!map[key];
};

const markNotified = (key) => {
  try {
    const map = loadNotifiedMap();
    map[key] = Date.now();
    localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(map));
  } catch { /* 存储不可用时静默 */ }
};

const NOTIFICATION_SOUNDS = {
  default: "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
  gentle: "https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3",
  urgent: "https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3",
  chime: "https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3",
  bells: "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
  none: null
};

// 渠道口径与后端 notificationPolicy 保持一致：
// 任务「基础设置」优先；任务未设置时用命中的通知规则；都没有则应用内 + 浏览器。
// 与后端 notificationPolicy 同口径：更具体的分类/优先级规则优先
const findMatchingRule = (rules, task) => {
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
};

const resolveTaskChannels = (task, matchingRule) => {
  const hasTaskChannels = Array.isArray(task?.notification_channels);
  const taskChannels = hasTaskChannels ? task.notification_channels : [];
  const ruleChannels = Array.isArray(matchingRule?.action_channels) ? matchingRule.action_channels : [];
  // 显式空数组表示用户把所有渠道都关掉了，不再回落到规则/默认
  const channels = hasTaskChannels
    ? taskChannels
    : ruleChannels.length > 0
      ? ruleChannels
      : ["in_app", "browser"];
  return {
    inApp: channels.includes("in_app"),
    browser: channels.includes("browser")
  };
};

export default function NotificationManager() {
  // 检查浏览器是否支持 Notification API（iOS Safari 旧版本不支持）
  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  
  const [permission, setPermission] = useState(function() {
    if (notificationSupported) {
      try {
        return Notification.permission;
      } catch (e) {
        return 'denied';
      }
    }
    return 'denied';
  });
  const checkedTasks = useRef(new Set());
  const audioRef = useRef(null);
  const queryClient = useQueryClient();
  const persistentIntervals = useRef({});
  // 有后台推送订阅时，提前提醒/持续提醒由服务端 cron 负责，避免同一时刻弹两条
  const [hasLocalPushSubscription, setHasLocalPushSubscription] = useState(false);

  // 全部加 retry: 1 + 静默错误，避免预览沙箱偶发 Network Error 抛 unhandled rejection
  const swallow = (fn) => async () => {
    try { return await fn(); } catch (e) { console.warn('[NotificationManager] query failed:', e?.message); return []; }
  };
  const { data: rawTasks } = useQuery({
    queryKey: ['tasks'],
    queryFn: swallow(() => base44.entities.Task.list()),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const tasks = Array.isArray(rawTasks) ? rawTasks : [];

  const { data: rawRecentBehaviors } = useQuery({
    queryKey: ['recentBehaviors'],
    queryFn: swallow(() => base44.entities.UserBehavior.list('-created_date', 20)),
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
  const recentBehaviors = Array.isArray(rawRecentBehaviors) ? rawRecentBehaviors : [];

  const { data: rules = [] } = useQuery({
    queryKey: ['notificationRules'],
    queryFn: swallow(() => base44.entities.NotificationRule.list()),
    initialData: [],
    retry: 1,
  });

  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      try { return await base44.auth.me(); } catch (e) { console.warn('[NotificationManager] auth.me failed:', e?.message); return null; }
    },
    retry: 1,
  });

  // 本地订阅 + 服务端已保存订阅 = 后台推送可用；否则保留页面内提醒，宁可重复也不漏
  const serverPushReady = hasLocalPushSubscription
    && Boolean(currentUser?.preferences?.push_subscription);

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Task.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });

  const logBehaviorMutation = useMutation({
    mutationFn: (data) => base44.entities.UserBehavior.create(data),
  });

  useEffect(function() {
    if (notificationSupported && permission === "default") {
      try {
        Notification.requestPermission().then(setPermission);
      } catch (e) {
        console.log("Notification request failed:", e);
      }
    }
  }, [permission, notificationSupported]);

  // 检测是否有 Push 订阅：本地有订阅且服务端也保存了订阅，才认为服务端能接管提醒
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
        const registration = await navigator.serviceWorker.ready;
        const subscription = registration?.pushManager
          ? await registration.pushManager.getSubscription()
          : null;
        if (!cancelled) setHasLocalPushSubscription(Boolean(subscription));
      } catch {
        if (!cancelled) setHasLocalPushSubscription(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const playSound = (soundType) => {
    const soundUrl = NOTIFICATION_SOUNDS[soundType];
    if (!soundUrl || soundType === "none") return;

    if (audioRef.current) {
      audioRef.current.pause();
    }

    audioRef.current = new Audio(soundUrl);
    audioRef.current.play().catch(err => console.log("Sound play failed:", err));
  };

  var sendNotification = function(task, isAdvanceReminder) {
    if (typeof isAdvanceReminder === 'undefined') isAdvanceReminder = false;

    // 免打扰：不弹窗、不响铃（也包含引导页设置的夜间免打扰）
    const dnd = currentUser?.dnd_settings;
    const dndEnabled = dnd?.enabled || currentUser?.preferences?.quiet_hours_enabled === true;
    if (dndEnabled) {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      const startTimeStr = (dnd?.start_time || currentUser?.preferences?.quiet_hours_start) && typeof (dnd?.start_time || currentUser?.preferences?.quiet_hours_start) === 'string'
        ? (dnd?.start_time || currentUser?.preferences?.quiet_hours_start)
        : "22:00";
      const endTimeStr = (dnd?.end_time || currentUser?.preferences?.quiet_hours_end) && typeof (dnd?.end_time || currentUser?.preferences?.quiet_hours_end) === 'string'
        ? (dnd?.end_time || currentUser?.preferences?.quiet_hours_end)
        : "08:00";
      const startParts = startTimeStr.includes(':') ? startTimeStr.split(':') : ['22', '00'];
      const endParts = endTimeStr.includes(':') ? endTimeStr.split(':') : ['08', '00'];
      const [startH, startM] = startParts.length >= 2 ? startParts.map(Number) : [22, 0];
      const [endH, endM] = endParts.length >= 2 ? endParts.map(Number) : [8, 0];
      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;

      let isDND = false;
      if (startMinutes < endMinutes) {
        isDND = currentMinutes >= startMinutes && currentMinutes < endMinutes;
      } else {
        isDND = currentMinutes >= startMinutes || currentMinutes < endMinutes;
      }

      if (isDND) {
        console.log("Notification muted by DND mode");
        return;
      }
    }

    // 命中的分类/优先级规则：静音、渠道、音效与后端口径一致
    const matchingRule = findMatchingRule(rules, task);

    if (matchingRule && matchingRule.action_mute) {
      console.log(`Notification muted by rule: ${matchingRule.title}`);
      return;
    }

    const channelMode = resolveTaskChannels(task, matchingRule);
    const canBrowser = channelMode.browser && notificationSupported && permission === "granted";
    if (!canBrowser && !channelMode.inApp) return;

    const soundToPlay = matchingRule?.action_sound || task.notification_sound || "default";

    // 处理高级提醒策略的消息
    let title = isAdvanceReminder
      ? `📋 即将到来：${task.title}`
      : `⏰ 提醒：${task.title}`;
    let body = task.description || "现在是完成这个约定的时间";
    let messageType = "default";

    // 如果传入了具体的消息配置 (用于复杂策略)
    if (typeof isAdvanceReminder === 'object' && isAdvanceReminder.custom_message) {
        title = isAdvanceReminder.title || title;
        body = isAdvanceReminder.custom_message;
        messageType = isAdvanceReminder.message_type;

        if (messageType === 'urgent') title = `🚨 紧急提醒：${task.title}`;
        if (messageType === 'encouraging') title = `✨ 加油：${task.title}`;
        if (messageType === 'summary') title = `📊 状态摘要：${task.title}`;
    }

    // 浏览器系统通知只在用户勾选了「浏览器通知」时出现
    var notification;
    if (canBrowser) {
      const vibrationPattern = [200, 100, 200];
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(vibrationPattern);
        } catch (e) {
          console.log("Vibration failed:", e);
        }
      }

      try {
        notification = new Notification(title, {
          body: body,
          icon: "/favicon.ico",
          tag: task.id,
          requireInteraction: task.persistent_reminder,
          silent: soundToPlay === "none",
          vibrate: vibrationPattern,
        });

        if (soundToPlay !== "none") playSound(soundToPlay);

        notification.onclick = function() {
          window.focus();
          notification.close();

          logBehaviorMutation.mutate({
            event_type: "notification_interacted",
            task_id: task.id,
            hour_of_day: new Date().getHours(),
            day_of_week: new Date().getDay(),
            category: task.category,
            response_time_seconds: 0,
          });
        };
      } catch (e) {
        console.log("Notification creation failed:", e);
      }
    }

    // 应用内提醒卡片只在勾选了「应用内」时出现
    if (channelMode.inApp) {
      // 显示可交互的提醒小组件：立即处理（打卡履约）/ 延后（15·30·60 分钟）/ 轻轻放下（本周期静默）
      toast.custom((t) => (
        <ReminderActionCard
          task={task}
          body={body}
          onClose={() => toast.dismiss(t)}
          onAction={(type, minutes) => {
            if (type === "snoozed") {
              logBehaviorMutation.mutate({
                event_type: "task_snoozed",
                task_id: task.id,
                hour_of_day: new Date().getHours(),
                day_of_week: new Date().getDay(),
                category: task.category,
                metadata: { snooze_minutes: minutes }
              });
              checkedTasks.current.delete(task.id);
            } else if (type === "completed") {
              logBehaviorMutation.mutate({
                event_type: "task_completed",
                task_id: task.id,
                hour_of_day: new Date().getHours(),
                day_of_week: new Date().getDay(),
                category: task.category,
              });
              if (persistentIntervals.current[task.id]) {
                clearInterval(persistentIntervals.current[task.id]);
                delete persistentIntervals.current[task.id];
              }
            } else if (type === "dismissed") {
              logBehaviorMutation.mutate({
                event_type: "task_gently_dismissed",
                task_id: task.id,
                hour_of_day: new Date().getHours(),
                day_of_week: new Date().getDay(),
                category: task.category,
              });
              checkedTasks.current.delete(task.id);
            }
            toast.dismiss(t);
          }}
        />
      ), {
        duration: task.persistent_reminder ? Infinity : 10000,
        unstyled: true,
        classNames: { toast: '!bg-transparent !border-0 !shadow-none !p-0' },
      });
    }

    // 仅针对非重复/非每日提醒的约定更新数据库状态
    // 如果是 isAdvanceReminder（提前提醒）或者是每日循环提醒（通过参数判断），则不更新 reminder_sent
    if (!isAdvanceReminder && !task.is_daily_recurring_instance) {
      updateTaskMutation.mutate({
        id: task.id,
        data: { reminder_sent: true }
      });
    }
  };

  const setupPersistentReminder = (task) => {
    if (persistentIntervals.current[task.id]) return;
    // 浏览器渠道 + 已有 Push 订阅：服务端 sendPersistentReminders 会按间隔续推，
    // 这里不再重复弹一条；仅应用内渠道仍由页面内提醒卡片承担
    const taskChannels = Array.isArray(task.notification_channels) ? task.notification_channels : ["browser"];
    if (serverPushReady && taskChannels.includes("browser")) return;

    const interval = task.notification_interval || 15;
    persistentIntervals.current[task.id] = setInterval(() => {
      if (task.status === "completed" || task.status === "cancelled") {
        clearInterval(persistentIntervals.current[task.id]);
        delete persistentIntervals.current[task.id];
        return;
      }
      sendNotification(task, false);
    }, interval * 60 * 1000);
  };

  useEffect(() => {
    const now = new Date();

    // 节流：本次 effect 最多弹 1 条到点 toast，避免多任务到点时连环弹窗
    // 历史逾期任务在下方 isFreshlyDue 分支外会自动写 reminder_sent，不会涌入
    let dueBudget = 1;

    // 按 reminder_time 升序处理，让最早到点的任务优先获得名额
    const sortedTasks = [...tasks].sort((a, b) => {
      const ta = a?.reminder_time ? new Date(a.reminder_time).getTime() : Infinity;
      const tb = b?.reminder_time ? new Date(b.reminder_time).getTime() : Infinity;
      return ta - tb;
    });

    sortedTasks.forEach(task => {
      if (task.status === "completed" || task.status === "cancelled") {
        if (persistentIntervals.current[task.id]) {
          clearInterval(persistentIntervals.current[task.id]);
          delete persistentIntervals.current[task.id];
        }
        return;
      }

      // 轻轻放下生效中：本周期不再弹出任何到点/跟进提醒（后端 cron 同步静默）
      if (isTaskGentlyDismissed(task)) {
        if (persistentIntervals.current[task.id]) {
          clearInterval(persistentIntervals.current[task.id]);
          delete persistentIntervals.current[task.id];
        }
        return;
      }

      // Skip tasks without reminder_time
      if (!task.reminder_time) {
        return;
      }

      const start = parseISO(task.reminder_time);
      // Determine if task is multi-day (has end_time on a different day)
      const end = task.end_time ? parseISO(task.end_time) : start;
      const isMultiDay = !isSameDay(start, end);
      
      // Initialize reminderTime. For multi-day, we might update this to today's instance.
      let reminderTime = task.snooze_until ? parseISO(task.snooze_until) : start;

      if (task.snooze_until) {
          // Snoozed logic (override normal schedule)
          const snoozeKey = `${task.id}-snooze-${task.snooze_until}`;
          if (isPast(reminderTime) && !checkedTasks.current.has(snoozeKey) && !isNotified(snoozeKey)) {
             sendNotification(task, false);
             checkedTasks.current.add(snoozeKey);
             markNotified(snoozeKey);
          }
      } else if (isMultiDay) {
          // Multi-day logic: Remind daily at the specific time
          // Check if today is within the range [start date, end date]
          const rangeStart = startOfDay(start);
          const rangeEnd = endOfDay(end);

          if (isWithinInterval(now, { start: rangeStart, end: rangeEnd })) {
             // Construct target time for today using start time's clock
             const targetTime = set(now, { 
                 hours: getHours(start), 
                 minutes: getMinutes(start), 
                 seconds: 0, 
                 milliseconds: 0 
             });
             
             // Update reminderTime for downstream logic (advance reminders etc)
             reminderTime = targetTime;

             // Check conditions:
             // 1. Past the target time for today
             // 2. Not past the global end time (if specific end time exists)
             // 3. Not before the global start time
             if (isPast(targetTime) && (!task.end_time || isBefore(now, end)) && !isBefore(now, start)) {
                 const uniqueKey = `${task.id}-daily-${format(now, 'yyyy-MM-dd')}`;

                 if (!isNotified(uniqueKey) && !checkedTasks.current.has(uniqueKey)) {
                     // Tag task object temporarily to prevent DB update in sendNotification
                     const taskWithFlag = { ...task, is_daily_recurring_instance: true };
                     sendNotification(taskWithFlag, false);

                     checkedTasks.current.add(uniqueKey);
                     markNotified(uniqueKey);
                 }
             }
          }
      } else {
          // Single day logic — 用持久化 key 防止跨页面重复提醒
          // 关键修复：只对"刚到点 10 分钟内"的任务弹通知，避免打开 App 时把所有
          // 逾期未推送的任务一次性砸出来（用户报告的 6~7 条 11:21 通知在 19:30 集中弹出）
          const minutesSinceDue = differenceInMinutes(now, reminderTime);
          const isFreshlyDue = minutesSinceDue >= 0 && minutesSinceDue <= 10;
          const singleKey = `${task.id}-single-${format(reminderTime, 'yyyy-MM-dd-HH-mm')}`;
          if (isFreshlyDue && !task.reminder_sent && !checkedTasks.current.has(singleKey) && !isNotified(singleKey) && dueBudget > 0) {
            sendNotification(task, false);
            checkedTasks.current.add(singleKey);
            markNotified(singleKey);
            dueBudget -= 1;

            // 如果是持续提醒，设置定时器
            if (task.persistent_reminder) {
              setupPersistentReminder(task);
            }
          } else if (isPast(reminderTime) && !task.reminder_sent && minutesSinceDue > 10) {
            // 已严重逾期：写库 reminder_sent，避免每次打开 App 时把历史逾期任务集中弹出。
            // 历史逾期交给约定列表/守护卡片查看，不再在打开产品时用提醒卡打断用户。
            markNotified(singleKey);
            checkedTasks.current.add(singleKey);
            updateTaskMutation.mutate({ id: task.id, data: { reminder_sent: true } });
          }
      }

      // Find matching rules for advance reminders
      const matchingRule = findMatchingRule(rules, task);

      const ruleAdvanceReminders = matchingRule?.action_advance_minutes || [];
      const allAdvanceReminders = [...new Set([...(task.advance_reminders || []), ...ruleAdvanceReminders])];

      // 检查提前提醒 (标准 + 高级策略)
      const strategySteps = task.reminder_strategy?.steps || [];
      
      // 合并标准提前提醒和策略步骤
      const standardAdvance = allAdvanceReminders.map(m => ({ offset_minutes: m, type: 'standard' }));
      const allCheckPoints = [...standardAdvance, ...strategySteps];

      if (allCheckPoints.length > 0) {
        allCheckPoints.forEach(point => {
          const minutes = point.offset_minutes;
          const advanceTime = new Date(reminderTime.getTime() - minutes * 60000);
          const checkKey = `${task.id}-advance-${minutes}-${point.type || 'strategy'}`;
          
          if (isPast(advanceTime) && !checkedTasks.current.has(checkKey) && !isNotified(checkKey)) {
            const minutesUntil = differenceInMinutes(reminderTime, now);
            // 允许稍微过期的检查（比如最近1分钟内），避免错过
            if (minutesUntil <= minutes && minutesUntil > minutes - 5) {

              // 服务端已按同一基础设置调度提前提醒（含自定义策略节点）：
              // 有 Push 订阅时由服务端推送；或服务端已记录该提前点已发，均不重复弹。
              const sentKeys = Array.isArray(task.advance_sent_keys) ? task.advance_sent_keys : [];
              const serverType = point.type === 'standard' ? 'advance' : 'strategy';
              const serverKey = `${reminderTime.toISOString()}|${serverType}|${minutes}`;
              const taskHasBrowserChannel = !Array.isArray(task.notification_channels)
                || task.notification_channels.includes("browser");
              const serverWillPush = serverPushReady && taskHasBrowserChannel && !task.snooze_until && !isMultiDay;
              if (sentKeys.includes(serverKey) || serverWillPush) {
                checkedTasks.current.add(checkKey);
                markNotified(checkKey);
                return;
              }

              if (point.type === 'standard') {
                  sendNotification(task, true);
              } else {
                  // 高级策略提醒
                  sendNotification(task, {
                      custom_message: point.custom_message || `还有 ${minutes} 分钟截止`,
                      message_type: point.message_type,
                      title: `⏳ ${task.title} 倒计时`
                  });
              }
              checkedTasks.current.add(checkKey);
              markNotified(checkKey);
            }
          }
        });
      }

      // 约定 end_time 跟进：像助手一样询问是否完成/需要延长，而不是死板闹钟
      if (task.end_time && !task.end_reminder_sent) {
        const endTime = parseISO(task.end_time);
        const minutesSinceEnd = differenceInMinutes(now, endTime);
        const isFreshlyEnd = minutesSinceEnd >= 0 && minutesSinceEnd <= 10;
        const followUpKey = `${task.id}-followup-${format(endTime, 'yyyy-MM-dd-HH-mm')}`;
        if (isFreshlyEnd && !checkedTasks.current.has(followUpKey) && !isNotified(followUpKey)) {
          sendNotification(task, {
            custom_message: "约定的预计时间到了，完成了吗？需要延长或调整吗？",
            message_type: "encouraging",
            title: `🤝 约定跟进：${task.title}`
          });
          checkedTasks.current.add(followUpKey);
          markNotified(followUpKey);
        }
      }

      // 不再在打开产品时对历史逾期约定做主动弹窗打扰。
      // 到点/当日重复提醒仍按下面的正常提醒逻辑处理；逾期约定交给约定列表和守护卡片，
      // 不在这里用「已逾期 XXX 小时」的模态卡打断用户当前正在做的事。

      // Dynamic Adjustment: 简单的动态调整逻辑
      // 如果约定设置了 dynamic_adjustment，并且现在距离提醒时间还有一段距离
      if (task.reminder_strategy?.dynamic_adjustment && !isPast(reminderTime)) {
          const minutesUntil = differenceInMinutes(reminderTime, now);
          // 比如在提醒前 2 小时检查
          if (minutesUntil > 115 && minutesUntil < 125) {
             const dynamicKey = `${task.id}-dynamic-check`;
             if (!checkedTasks.current.has(dynamicKey)) {
                 // 这里可以调用LLM判断，但为了性能，我们做简单的启发式
                 // 如果用户在当前时间段通常不活跃（基于recentBehaviors），则建议推迟
                 // 简化：如果最近1小时没有行为，发送一个询问
                 const lastBehavior = recentBehaviors[0];
                 const lastBehaviorTime = lastBehavior ? new Date(lastBehavior.created_date) : null;
                 const isInactive = !lastBehaviorTime || differenceInMinutes(now, lastBehaviorTime) > 60;

                 if (isInactive) {
                    // 用户不活跃，可能不在电脑旁，发送一个 gentle 提醒建议调整
                    // 注意：这里实际发送通知可能打扰，最好是静默的或者是App内的Toast
                    // 我们这里模拟发送一个引导性通知
                    /* 
                    sendNotification(task, {
                        custom_message: "检测到您当前可能不在线，是否需要将此约定提醒推迟到更晚？",
                        message_type: "encouraging",
                        title: "🤖 智能调整建议"
                    });
                    */
                    // 暂时注释掉以免太烦人，仅作为架构预留
                 }
                 checkedTasks.current.add(dynamicKey);
             }
          }
      }
    });

    // 清理已完成约定的检查记录
    const currentTaskIds = new Set(tasks.map(t => t.id));
    checkedTasks.current.forEach(id => {
      if (!id || typeof id !== 'string' || !id.includes('-')) return;
      const parts = id.split('-');
      const taskId = (parts && parts.length > 0 && parts[0]) ? parts[0] : '';
      if (taskId && !currentTaskIds.has(taskId)) {
        checkedTasks.current.delete(id);
      }
    });
  }, [tasks, permission, serverPushReady]);

  // 组件卸载时清理所有定时器
  useEffect(() => {
    return () => {
      Object.values(persistentIntervals.current).forEach(clearInterval);
    };
  }, []);

  // 不支持通知的浏览器或权限被拒绝时不显示任何内容
  if (!notificationSupported) {
    return null;
  }

  // 权限被拒绝时不弹红色引导卡片（避免在约定页常驻碍眼）；通知调度的 effects 仍照常工作
  return null;
}