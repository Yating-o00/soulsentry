// 番茄钟到点提醒：页面内 toast + 提示音 + 手机振动 + 已授权时的系统通知。
import { toast } from "sonner";
import {
  POMODORO_LONG_BREAK_EVERY,
  POMODORO_LONG_BREAK_MS,
  POMODORO_SHORT_BREAK_MS,
} from "./pomodoro.js";

function playPomodoroChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume?.();
    const start = ctx.currentTime;
    [880, 1174.66].forEach((frequency, index) => {
      const at = start + index * 0.18;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.24);
    });
    window.setTimeout(() => {
      try {
        ctx.close?.();
      } catch (_error) {
        // 忽略关闭音频上下文的异常
      }
    }, 900);
  } catch (_error) {
    // 浏览器不允许自动播放时忽略提示音
  }
}

export function notifyPomodoroTransition(previous, next) {
  if (!previous || !next) return;
  const previousSessions = Number(previous.completedFocusSessions) || 0;
  const nextSessions = Number(next.completedFocusSessions) || 0;
  const focusCompleted = nextSessions > previousSessions;
  const restCompleted = !focusCompleted && next.mode === "focus" && !next.running;
  if (!focusCompleted && !restCompleted) return;
  let title = "";
  let body = "";
  if (focusCompleted) {
    if (next.mode === "long_break") {
      title = `完成 ${POMODORO_LONG_BREAK_EVERY} 个番茄，长休息 ${Math.round(POMODORO_LONG_BREAK_MS / 60000)} 分钟`;
      body = "起来走走，喝口水，让眼睛歇一会儿。";
      toast.success(title);
    } else if (next.mode === "focus" && !next.running) {
      title = "番茄和休息都结束了，准备好再开始下一个番茄";
      body = "上一轮的专注和休息已经完整走完。";
      toast.info(title);
    } else {
      title = `番茄完成，休息 ${Math.round(POMODORO_SHORT_BREAK_MS / 60000)} 分钟`;
      body = "离开座位活动一下，休息结束会提醒你。";
      toast.success(title);
    }
  } else {
    title = "休息结束，准备好再开始下一个番茄";
    body = "回到书桌，点一下开始下一轮专注。";
    toast.info(title);
  }
  playPomodoroChime();
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(120);
  } catch (_error) {
    // 忽略不支持振动的设备
  }
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      const notification = new Notification(title, { body, tag: "soulsentry-pomodoro" });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    }
  } catch (_error) {
    // 系统通知失败时仍保留页面内提示
  }
}

/** 学习番茄钟到点提醒：页面内提示 + 提示音 + 振动 + 已授权且在后台时发系统通知。 */
export function notifyStudyTimerAlert({ title, body = "", success = true } = {}) {
  const safeTitle = String(title || "").trim();
  if (!safeTitle) return;
  const safeBody = String(body || "").trim();
  if (success) toast.success(safeTitle, safeBody ? { description: safeBody } : undefined);
  else toast.info(safeTitle, safeBody ? { description: safeBody } : undefined);
  playPomodoroChime();
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(150);
  } catch (_error) {
    // 忽略不支持振动的设备
  }
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      const notification = new Notification(safeTitle, { body: safeBody, tag: "soulsentry-study-timer" });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    }
  } catch (_error) {
    // 系统通知失败时仍保留页面内提示
  }
}
