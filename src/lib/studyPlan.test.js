import test from "node:test";
import assert from "node:assert/strict";
import {
  STUDY_PLAN_MAX_TASKS,
  advanceStudyTimer,
  configureStudyTimer,
  createPlanTasksFromDrafts,
  defaultStudyTimer,
  flexPlanSchedule,
  formatStudyTimerClock,
  interpretStudyChatCommand,
  mergePlanTasks,
  parsePlanText,
  parsePlanTextWithMeta,
  pauseStudyTimer,
  planTaskProgress,
  resetStudyTimer,
  sanitizeStudyTimer,
  startStudyTimer,
  studyPlanContextSummary,
  studyTimerRemainingMs,
  updatePlanTaskStatus,
} from "./studyPlan.js";

test("学习计划文字解析能识别日期、时间、时长并自动排期", () => {
  const text = `日期 时间 学习内容 时长
12月19日 08:00-09:00 数学：复习第一章
英语阅读 30分钟
2026-12-20 19:30 专业课 1.5小时
背单词 1.5小时`;
  const { drafts, meta } = parsePlanTextWithMeta(text, "2026-12-18", 2, { dayStart: "19:00", defaultDuration: 25 });
  assert.equal(drafts.length, 4);
  assert.equal(drafts[0].title, "数学:复习第一章");
  assert.equal(drafts[0].date, "2026-12-19");
  assert.equal(drafts[0].time, "08:00");
  assert.equal(drafts[0].duration, 60);
  const english = drafts.find((item) => item.title === "英语阅读");
  assert.equal(english.date, "2026-12-18");
  assert.equal(english.time, "19:00");
  assert.equal(english.duration, 30);
  const major = drafts.find((item) => item.title === "专业课");
  assert.equal(major.date, "2026-12-20");
  assert.equal(major.time, "19:30");
  assert.equal(major.duration, 90);
  const words = drafts.find((item) => item.title === "背单词");
  assert.equal(words.duration, 90);
  assert.ok(words.time > "19:00");
  assert.equal(meta.explicit_date_count, 2);
  assert.equal(meta.explicit_time_count, 2);
  assert.equal(parsePlanText("日期 时间 学习内容 时长", "2026-12-18", 2).length, 0);
});

test("同一时间冲突会自动错开，未写日期按每天任务数分配", () => {
  const drafts = parsePlanText("数学复习 30分钟\n英语阅读 30分钟\n背单词 25分钟", "2026-12-18", 2, { dayStart: "19:00", defaultDuration: 25 });
  assert.equal(drafts.length, 3);
  assert.equal(drafts[0].date, "2026-12-18");
  assert.equal(drafts[0].time, "19:00");
  assert.equal(drafts[1].date, "2026-12-18");
  assert.equal(drafts[1].time, "19:40");
  assert.equal(drafts[2].date, "2026-12-19");
  assert.equal(drafts[2].time, "19:00");
});

test("合并学习计划保留旧任务、跳过重复并限制总数", () => {
  const existing = createPlanTasksFromDrafts([
    { title: "数学复习", date: "2026-12-18", time: "19:00", duration: 30 },
  ], { source: "text" });
  const merged = mergePlanTasks(existing, [
    { title: "数学复习", date: "2026-12-18", time: "19:00", duration: 30 },
    { title: "英语阅读", date: "2026-12-19", time: "09:00", duration: 40 },
  ], { source: "upload" });
  assert.equal(merged.added, 1);
  assert.equal(merged.skipped, 1);
  assert.equal(merged.tasks.length, 2);
  assert.equal(merged.tasks[0].title, "数学复习");

  const many = Array.from({ length: STUDY_PLAN_MAX_TASKS + 3 }, (_, index) => ({
    title: `任务${index}`,
    date: "2026-12-20",
    time: "09:00",
    duration: 20,
  }));
  const capped = mergePlanTasks([], many, { source: "upload" });
  assert.equal(capped.tasks.length, STUDY_PLAN_MAX_TASKS);
  assert.equal(capped.truncated, 3);
});

test("任务可以打卡、改期、删除，并支持进度快了提前与进度慢了顺延", () => {
  const tasks = createPlanTasksFromDrafts([
    { title: "数学", date: "2026-12-18", time: "19:00", duration: 30 },
    { title: "英语", date: "2026-12-18", time: "19:40", duration: 30 },
    { title: "专业课", date: "2026-12-19", time: "09:00", duration: 60 },
    { title: "复盘", date: "2026-12-20", time: "20:00", duration: 20 },
  ], { source: "text" });
  const done = updatePlanTaskStatus(tasks, tasks[0].id, "done", "2026-12-18T11:00:00.000Z");
  assert.equal(done.task.status, "done");
  assert.equal(done.task.checkinAt, "2026-12-18T11:00:00.000Z");
  const progress = planTaskProgress(done.tasks, "2026-12-18");
  assert.equal(progress.total, 2);
  assert.equal(progress.done, 1);
  assert.equal(progress.pending, 1);

  const slow = flexPlanSchedule(done.tasks, "2026-12-18", "slow");
  assert.equal(slow.changed, true);
  assert.equal(slow.moved.length, 1);
  assert.equal(slow.moved[0].title, "英语");
  assert.equal(slow.tasks.find((task) => task.title === "数学").date, "2026-12-18");
  assert.equal(slow.tasks.find((task) => task.title === "英语").date, "2026-12-19");

  const fast = flexPlanSchedule(slow.tasks, "2026-12-18", "fast");
  assert.equal(fast.changed, true);
  assert.equal(fast.moved[0].title, "专业课");
  assert.equal(fast.moved[0].date, "2026-12-18");

  const nextFast = flexPlanSchedule(
    [
      { id: "a", title: "今天任务", date: "2026-12-18", time: "09:00", duration: 30, status: "done" },
      { id: "b", title: "明天任务", date: "2026-12-19", time: "10:00", duration: 30, status: "pending" },
    ],
    "2026-12-18",
    "fast"
  );
  assert.equal(nextFast.moved[0].title, "明天任务");
});

test("学习番茄钟支持自定义30分钟计时、暂停恢复与到点自动切换阶段", () => {
  const T0 = 1_700_000_000_000;
  const initial = defaultStudyTimer({ now: T0 });
  assert.equal(initial.mode, "focus");
  assert.equal(initial.focusMinutes, 25);
  assert.equal(initial.running, false);

  const configured = configureStudyTimer(initial, { minutes: 30, mode: "focus", start: true, now: T0 });
  assert.equal(configured.running, true);
  assert.equal(configured.focusMinutes, 30);
  assert.equal(configured.endsAt, T0 + 30 * 60 * 1000);
  assert.equal(formatStudyTimerClock(studyTimerRemainingMs(configured, T0)), "30:00");

  const halfway = T0 + 10 * 60 * 1000;
  const paused = pauseStudyTimer(configured, halfway);
  assert.equal(paused.running, false);
  assert.equal(studyTimerRemainingMs(paused, halfway), 20 * 60 * 1000);
  const resumed = startStudyTimer(paused, halfway + 5 * 60 * 1000);
  assert.equal(resumed.running, true);
  assert.equal(studyTimerRemainingMs(resumed, halfway + 5 * 60 * 1000), 20 * 60 * 1000);

  const advanced = advanceStudyTimer(resumed, halfway + 5 * 60 * 1000 + 20 * 60 * 1000);
  assert.ok(advanced.completed);
  assert.equal(advanced.completed.phase, "focus");
  assert.equal(advanced.completed.minutes, 30);
  assert.equal(advanced.timer.mode, "break");
  assert.equal(advanced.timer.running, false);
  assert.equal(advanced.timer.remainingMs, 5 * 60 * 1000);

  const breakStarted = startStudyTimer(advanced.timer, T0 + 40 * 60 * 1000);
  const breakDone = advanceStudyTimer(breakStarted, T0 + 46 * 60 * 1000);
  assert.equal(breakDone.completed.phase, "break");
  assert.equal(breakDone.timer.mode, "focus");
  assert.equal(breakDone.timer.focusMinutes, 30);
  assert.equal(breakDone.timer.remainingMs, 30 * 60 * 1000);

  const reset = resetStudyTimer(paused, T0);
  assert.equal(reset.running, false);
  assert.equal(reset.remainingMs, 30 * 60 * 1000);
  assert.equal(sanitizeStudyTimer({ mode: "bad", focusMinutes: 0 }).focusMinutes, 25);
});

test("陪学对话框指令可以真正操作番茄钟与学习任务", () => {
  const today = "2026-12-18";
  const tasks = createPlanTasksFromDrafts([
    { title: "数学：复习第一章", date: today, time: "19:00", duration: 30 },
    { title: "英语阅读", date: today, time: "19:40", duration: 30 },
    { title: "专业课", date: "2026-12-19", time: "09:00", duration: 60 },
  ], { source: "text" });
  let state = { study_plan: { tasks } };
  const apply = (command) => {
    if (!command?.patch) return;
    state = {
      ...state,
      ...command.patch,
      study_plan: { ...(state.study_plan || {}), ...(command.patch.study_plan || {}) },
    };
  };

  const start = interpretStudyChatCommand({ text: "帮我设定一个30分钟的番茄钟", state, today, now: 1000 });
  assert.equal(start.kind, "timer_start");
  assert.equal(start.patch.study_timer.running, true);
  assert.equal(start.patch.study_timer.durationMs, 30 * 60 * 1000);
  assert.match(start.reply, /30 分钟/);
  apply(start);

  const pause = interpretStudyChatCommand({ text: "暂停番茄钟", state, today, now: 1000 + 5 * 60 * 1000 });
  assert.equal(pause.kind, "timer_pause");
  assert.equal(pause.patch.study_timer.running, false);
  assert.equal(pause.patch.study_timer.remainingMs, 25 * 60 * 1000);
  apply(pause);

  const resume = interpretStudyChatCommand({ text: "继续番茄钟", state, today, now: 1000 + 6 * 60 * 1000 });
  assert.equal(resume.kind, "timer_resume");
  assert.equal(resume.patch.study_timer.running, true);
  apply(resume);

  const list = interpretStudyChatCommand({ text: "今天有哪些学习任务？", state, today });
  assert.equal(list.kind, "plan_today");
  assert.match(list.reply, /数学：复习第一章/);
  assert.match(list.reply, /英语阅读/);

  const done = interpretStudyChatCommand({ text: "完成数学任务", state, today });
  assert.equal(done.kind, "plan_status");
  assert.equal(done.completedTask.title, "数学：复习第一章");
  apply(done);
  assert.equal(state.study_plan.tasks.find((task) => task.title === "数学：复习第一章").status, "done");

  const slow = interpretStudyChatCommand({ text: "进度慢了，把今天的任务顺延", state, today });
  assert.equal(slow.kind, "plan_slow");
  apply(slow);
  assert.equal(state.study_plan.tasks.find((task) => task.title === "英语阅读").date, "2026-12-19");
  assert.equal(state.study_plan.tasks.find((task) => task.title === "数学：复习第一章").date, today);

  const fast = interpretStudyChatCommand({ text: "进度快了", state, today });
  assert.equal(fast.kind, "plan_fast");
  apply(fast);

  const move = interpretStudyChatCommand({ text: "把英语阅读改到后天", state, today });
  assert.equal(move.kind, "plan_move");
  assert.match(move.reply, /2026-12-20/);

  const add = interpretStudyChatCommand({ text: "添加任务：明天 9:00 政治背诵 30分钟", state, today });
  assert.equal(add.kind, "plan_add");
  assert.match(add.reply, /政治背诵/);

  assert.equal(interpretStudyChatCommand({ text: "我今天有点焦虑，想聊聊", state, today }), null);
  assert.equal(interpretStudyChatCommand({ text: "番茄钟是什么", state, today }), null);

  const summary = studyPlanContextSummary(state, today, 1000 + 7 * 60 * 1000);
  assert.match(summary, /今日学习计划/);
  assert.match(summary, /番茄钟/);
});
