// 真实番茄钟：所有剩余时间都由墙钟时间戳推导，不依赖 setInterval 的累加。
// 这样切到后台、刷新页面、切走再回来，计时都不会变慢或丢失。
// 规则：25 分钟专注 → 5 分钟短休息；每完成 4 个专注进入 15 分钟长休息。
export const POMODORO_FOCUS_MS = 25 * 60 * 1000;
export const POMODORO_SHORT_BREAK_MS = 5 * 60 * 1000;
export const POMODORO_LONG_BREAK_MS = 15 * 60 * 1000;
export const POMODORO_LONG_BREAK_EVERY = 4;

const MODES = new Set(["focus", "short_break", "long_break"]);

export function pomodoroPhaseDurationMs(mode) {
  if (mode === "long_break") return POMODORO_LONG_BREAK_MS;
  if (mode === "short_break") return POMODORO_SHORT_BREAK_MS;
  return POMODORO_FOCUS_MS;
}

export function pomodoroModeLabel(mode) {
  if (mode === "long_break") return "长休息";
  if (mode === "short_break") return "短休息";
  return "专注";
}

export function formatPomodoroClock(remainingMs) {
  const totalSeconds = Math.max(0, Math.ceil((Number(remainingMs) || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function numberOr(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isValidState(state) {
  return Boolean(state && typeof state === "object" && state.assignmentId && MODES.has(state.mode));
}

function startPhase(mode, now, running) {
  const durationMs = pomodoroPhaseDurationMs(mode);
  return {
    mode,
    running,
    durationMs,
    endsAt: running ? now + durationMs : null,
    remainingMs: running ? null : durationMs,
  };
}

export function createPomodoro(assignmentId, now = Date.now(), { running = true } = {}) {
  const ts = numberOr(now, Date.now());
  return {
    v: 1,
    assignmentId: String(assignmentId || ""),
    ...startPhase("focus", ts, running),
    bankedFocusMs: 0,
    cycleFocusCount: 0,
    completedFocusSessions: 0,
    startedAt: ts,
    updatedAt: ts,
  };
}

export function pomodoroRemainingMs(state, now = Date.now()) {
  if (!isValidState(state)) return 0;
  if (state.running && state.endsAt != null) {
    return Math.max(0, numberOr(state.endsAt) - numberOr(now, Date.now()));
  }
  return Math.max(0, numberOr(state.remainingMs, numberOr(state.durationMs, pomodoroPhaseDurationMs(state.mode))));
}

export function pomodoroPhaseElapsedMs(state, now = Date.now()) {
  if (!isValidState(state)) return 0;
  const durationMs = Math.max(0, numberOr(state.durationMs, pomodoroPhaseDurationMs(state.mode)));
  const remaining = pomodoroRemainingMs(state, now);
  return Math.max(0, Math.min(durationMs, durationMs - remaining));
}

function completePhase(state, at) {
  const previousMode = state.mode;
  if (previousMode === "focus") {
    const completedFocusSessions = Math.max(0, Math.floor(numberOr(state.completedFocusSessions))) + 1;
    const cycleFocusCount = Math.max(0, Math.floor(numberOr(state.cycleFocusCount))) + 1;
    const longBreak = cycleFocusCount >= POMODORO_LONG_BREAK_EVERY;
    const nextMode = longBreak ? "long_break" : "short_break";
    const phase = startPhase(nextMode, at, true);
    return {
      ...state,
      ...phase,
      bankedFocusMs: Math.max(0, numberOr(state.bankedFocusMs)) + Math.max(0, numberOr(state.durationMs, POMODORO_FOCUS_MS)),
      cycleFocusCount: longBreak ? 0 : cycleFocusCount,
      completedFocusSessions,
      updatedAt: at,
    };
  }
  // 休息结束：回到专注，停在新一轮 25:00，等用户主动开始，不擅自占用下一段时间。
  return {
    ...state,
    ...startPhase("focus", at, false),
    updatedAt: at,
  };
}

/**
 * 按当前墙钟时间推进状态：如果专注/休息在后台已经到点，自动切到下一段。
 * 没有发生阶段切换时返回原对象，方便界面判断是否需要写回持久化。
 */
export function normalizePomodoro(state, now = Date.now()) {
  if (!isValidState(state)) return null;
  const ts = numberOr(now, Date.now());
  let next = state;
  let changed = false;
  let guard = 0;
  while (
    next.running
    && next.endsAt != null
    && ts >= numberOr(next.endsAt)
    && guard < 4
  ) {
    const endedAt = numberOr(next.endsAt);
    next = completePhase(next, endedAt);
    changed = true;
    guard += 1;
  }
  return changed ? next : state;
}

export function pausePomodoro(state, now = Date.now()) {
  const current = normalizePomodoro(state, now);
  if (!current || !current.running) return current;
  const remainingMs = pomodoroRemainingMs(current, now);
  return {
    ...current,
    running: false,
    endsAt: null,
    remainingMs,
    updatedAt: numberOr(now, Date.now()),
  };
}

export function resumePomodoro(state, now = Date.now()) {
  const current = normalizePomodoro(state, now);
  if (!current || current.running) return current;
  const remainingMs = Math.max(1, numberOr(current.remainingMs, pomodoroPhaseDurationMs(current.mode)));
  const ts = numberOr(now, Date.now());
  return {
    ...current,
    running: true,
    endsAt: ts + remainingMs,
    remainingMs: null,
    updatedAt: ts,
  };
}

/** 跳到下一段：专注跳走时保留已经真实专注过的时间并记入作业；休息跳走直接开始下一轮专注。 */
export function skipPomodoro(state, now = Date.now()) {
  const current = normalizePomodoro(state, now);
  if (!current) return null;
  const ts = numberOr(now, Date.now());
  if (current.mode === "focus") {
    const elapsedFocusMs = pomodoroPhaseElapsedMs(current, ts);
    const phase = startPhase("short_break", ts, true);
    return {
      ...current,
      ...phase,
      bankedFocusMs: Math.max(0, numberOr(current.bankedFocusMs)) + elapsedFocusMs,
      updatedAt: ts,
    };
  }
  return {
    ...current,
    ...startPhase("focus", ts, false),
    updatedAt: ts,
  };
}

export function resetPomodoro(state, now = Date.now()) {
  if (!isValidState(state)) return null;
  return createPomodoro(state.assignmentId, now, { running: false });
}

/** 当前作业累计的真实专注时长（毫秒），包含正在专注的这一段。 */
export function pomodoroFocusMs(state, now = Date.now()) {
  const current = normalizePomodoro(state, now);
  if (!current) return 0;
  const banked = Math.max(0, numberOr(current.bankedFocusMs));
  const currentFocus = current.mode === "focus" ? pomodoroPhaseElapsedMs(current, now) : 0;
  return banked + currentFocus;
}

export function pomodoroProgress(state, now = Date.now()) {
  const current = normalizePomodoro(state, now);
  if (!current) return 0;
  const durationMs = Math.max(1, numberOr(current.durationMs, pomodoroPhaseDurationMs(current.mode)));
  const remainingMs = pomodoroRemainingMs(current, now);
  return Math.max(0, Math.min(1, (durationMs - remainingMs) / durationMs));
}
