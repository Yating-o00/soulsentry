import test from "node:test";
import assert from "node:assert/strict";
import {
  POMODORO_FOCUS_MS,
  POMODORO_LONG_BREAK_MS,
  POMODORO_SHORT_BREAK_MS,
  createPomodoro,
  formatPomodoroClock,
  normalizePomodoro,
  pausePomodoro,
  pomodoroFocusMs,
  pomodoroPhaseElapsedMs,
  pomodoroRemainingMs,
  resumePomodoro,
  resetPomodoro,
  skipPomodoro,
} from "./pomodoro.js";

const T0 = 1_800_000_000_000;

test("番茄钟按墙钟时间计时：后台回来剩余时间仍准确", () => {
  const state = createPomodoro("hw_1", T0);
  assert.equal(pomodoroRemainingMs(state, T0), POMODORO_FOCUS_MS);
  const later = T0 + 10 * 60 * 1000;
  assert.equal(pomodoroRemainingMs(state, later), 15 * 60 * 1000);
  assert.equal(pomodoroPhaseElapsedMs(state, later), 10 * 60 * 1000);
  assert.equal(pomodoroFocusMs(state, later), 10 * 60 * 1000);
  assert.equal(formatPomodoroClock(pomodoroRemainingMs(state, T0)), "25:00");
  assert.equal(formatPomodoroClock(pomodoroRemainingMs(state, later)), "15:00");
});

test("专注到点自动进入短休息，休息结束停在下一轮专注等待开始", () => {
  const focus = createPomodoro("hw_1", T0);
  const breakStart = normalizePomodoro(focus, T0 + POMODORO_FOCUS_MS + 1000);
  assert.equal(breakStart.mode, "short_break");
  assert.equal(breakStart.running, true);
  assert.equal(breakStart.completedFocusSessions, 1);
  assert.equal(breakStart.bankedFocusMs, POMODORO_FOCUS_MS);
  assert.equal(pomodoroRemainingMs(breakStart, T0 + POMODORO_FOCUS_MS + 1000), POMODORO_SHORT_BREAK_MS - 1000);

  const nextFocus = normalizePomodoro(breakStart, T0 + POMODORO_FOCUS_MS + POMODORO_SHORT_BREAK_MS + 5000);
  assert.equal(nextFocus.mode, "focus");
  assert.equal(nextFocus.running, false);
  assert.equal(nextFocus.remainingMs, POMODORO_FOCUS_MS);
  assert.equal(nextFocus.completedFocusSessions, 1);
  // 已经停住，不会在用户不在时继续偷偷开始下一个番茄
  assert.equal(normalizePomodoro(nextFocus, T0 + 999_999_999), nextFocus);
});

test("离开很久回来：专注和休息都结束，状态直接落到可开始的新专注", () => {
  const focus = createPomodoro("hw_1", T0);
  const later = T0 + POMODORO_FOCUS_MS + POMODORO_SHORT_BREAK_MS + 60_000;
  const state = normalizePomodoro(focus, later);
  assert.equal(state.mode, "focus");
  assert.equal(state.running, false);
  assert.equal(state.completedFocusSessions, 1);
  assert.equal(pomodoroFocusMs(state, later), POMODORO_FOCUS_MS);
});

test("每完成 4 个专注进入 15 分钟长休息", () => {
  let state = createPomodoro("hw_1", T0);
  let now = T0;
  for (let index = 0; index < 3; index += 1) {
    now += POMODORO_FOCUS_MS;
    state = normalizePomodoro(state, now);
    assert.equal(state.mode, "short_break");
    state = skipPomodoro(state, now);
    assert.equal(state.mode, "focus");
    assert.equal(state.running, false);
    state = resumePomodoro(state, now);
  }
  now += POMODORO_FOCUS_MS;
  state = normalizePomodoro(state, now);
  assert.equal(state.mode, "long_break");
  assert.equal(state.durationMs, POMODORO_LONG_BREAK_MS);
  assert.equal(state.completedFocusSessions, 4);
  assert.equal(state.cycleFocusCount, 0);
});

test("暂停后时间推移不消耗剩余时间，继续后从暂停处接着走", () => {
  const started = createPomodoro("hw_1", T0);
  const paused = pausePomodoro(started, T0 + 5 * 60 * 1000);
  assert.equal(paused.running, false);
  assert.equal(paused.remainingMs, 20 * 60 * 1000);
  // 暂停一小时回来，计时不走、不会自动进入休息
  assert.equal(pomodoroRemainingMs(paused, T0 + 65 * 60 * 1000), 20 * 60 * 1000);
  assert.equal(normalizePomodoro(paused, T0 + 65 * 60 * 1000).mode, "focus");
  assert.equal(pomodoroFocusMs(paused, T0 + 65 * 60 * 1000), 5 * 60 * 1000);

  const resumedAt = T0 + 65 * 60 * 1000;
  const resumed = resumePomodoro(paused, resumedAt);
  assert.equal(resumed.running, true);
  assert.equal(pomodoroRemainingMs(resumed, resumedAt), 20 * 60 * 1000);
  assert.equal(pomodoroRemainingMs(resumed, resumedAt + 60_000), 19 * 60 * 1000);
});

test("跳过专注保留已经专注的时间，重置清空当前番茄", () => {
  const started = createPomodoro("hw_1", T0);
  const skipped = skipPomodoro(started, T0 + 4 * 60 * 1000);
  assert.equal(skipped.mode, "short_break");
  assert.equal(skipped.completedFocusSessions, 0);
  assert.equal(pomodoroFocusMs(skipped, T0 + 4 * 60 * 1000), 4 * 60 * 1000);

  const reset = resetPomodoro(started, T0 + 4 * 60 * 1000);
  assert.equal(reset.mode, "focus");
  assert.equal(reset.running, false);
  assert.equal(reset.remainingMs, POMODORO_FOCUS_MS);
  assert.equal(pomodoroFocusMs(reset, T0 + 4 * 60 * 1000), 0);
});
