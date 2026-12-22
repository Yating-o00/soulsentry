import test from "node:test";
import assert from "node:assert/strict";
import {
  buddyReplyFor,
  buddyStudyFor,
  buildAutoReview,
  focusOf,
  resolveStudyGoal,
} from "./studyCompanion.js";

test("学习目标优先使用用户后来调整的 study_goal", () => {
  const goal = resolveStudyGoal(
    { study_goal: { title: "雅思 7 分", task: "每天练 20 分钟口语" } },
    { answers: { goal: "学英语", task: "背单词" } }
  );
  assert.equal(goal.title, "雅思 7 分");
  assert.equal(goal.task, "每天练 20 分钟口语");
  assert.equal(goal.category, "考试");
});

test("搭子按人格给出自己的同修记录", () => {
  const goal = { title: "雅思 7 分", task: "练 20 分钟口语", category: "考试" };
  const strict = buddyStudyFor(goal, "strict", "2026-12-12");
  const gentle = buddyStudyFor(goal, "gentle", "2026-12-12");
  assert.match(strict.activity, /练 20 分钟口语/);
  assert.match(strict.learned, /拆成步骤/);
  assert.match(gentle.learned, /不急着做好/);
  assert.ok(strict.question);
});

test("自动复盘同时对照用户真实记录与搭子的复盘", () => {
  const study = buddyStudyFor({ title: "雅思 7 分", task: "练口语", category: "考试" }, "gentle", "2026-12-12");
  const review = buildAutoReview({
    entries: [
      { mode: "一句话", text: "今天练完了口语，但长难句还是卡住" },
      { mode: "照片", text: "" },
    ],
    feedback: { learned: "先拆句子再跟读", tomorrow: "重做一篇长难句" },
    study,
    goal: { task: "练口语" },
  });
  assert.match(review.user.action, /2 条记录/);
  assert.match(review.user.insight, /先拆句子再跟读/);
  assert.match(review.user.direction, /重做一篇长难句/);
  assert.match(review.buddy.insight, /长难句还是卡住/);
  assert.match(review.buddy.direction, /练口语/);
  assert.match(review.gainPrompt, /这个收获是怎么发生的/);
  assert.match(review.nextPrompt, /提前准备什么/);
});

test("用户可以直接填写今天做了什么并进入自动复盘", () => {
  const study = buddyStudyFor({ title: "雅思", task: "练口语", category: "考试" }, "gentle", "2026-12-12");
  const review = buildAutoReview({
    entries: [],
    feedback: { activity: "自己练了两段口语", learned: "先录音再回听", tomorrow: "练第三段" },
    study,
    goal: { task: "练口语" },
  });
  assert.match(review.user.action, /自己练了两段口语/);
  assert.match(review.user.insight, /先录音再回听/);
});

test("没有记录时复盘也不虚构收获", () => {
  const study = buddyStudyFor({ title: "读书", task: "读 10 页", category: "阅读" }, "gentle", "2026-12-12");
  const review = buildAutoReview({ entries: [], feedback: null, study, goal: { task: "读 10 页" } });
  assert.match(review.user.action, /没有打卡记录/);
  assert.match(review.user.insight, /由你确认/);
  assert.match(review.user.direction, /最真实的一条记录/);
});

test("不同打卡方式得到对应的搭子回应", () => {
  const goal = { task: "读 10 页" };
  assert.match(buddyReplyFor({ mode: "语音", goal }), /声音/);
  assert.match(buddyReplyFor({ mode: "照片", goal }), /照片/);
  assert.match(buddyReplyFor({ mode: "讲题", goal }), /讲出来/);
  assert.match(buddyReplyFor({ mode: "一句话", goal, text: "今天读完了" }), /今天读完了/);
});

test("足球、羽毛球、音乐等兴趣目标会被识别成对应领域", () => {
  assert.equal(focusOf({ title: "学羽毛球", task: "每周练 3 次" }), "sports");
  assert.equal(focusOf({ title: "练足球", task: "周末踢球" }), "sports");
  assert.equal(focusOf({ title: "学吉他", task: "每天练 20 分钟" }), "music");
  assert.equal(focusOf({ title: "学钢琴", task: "练一首曲子" }), "music");
  assert.equal(focusOf({ title: "雅思 7 分", task: "每天练口语" }), "exam");
  assert.equal(focusOf({ title: "学做菜", task: "每周学一道菜" }), "skill");
});

test("Personal progress excludes buddy examples and counts each verified event once", () => {
  const goal = { title: "习题", task: "第三题" };
  const study = buddyStudyFor(goal, "gentle", "2026-12-21");
  const example = { id: "demo", source: "buddy", text: "完成第三题", completion: "done" };
  const note = { id: "note", text: "第三题还没做完", buddy: "示范已完成", mode: "一句话" };
  const done = { id: "done", text: "第三题", completion: "done", mode: "计划任务" };
  const review = entries => buildAutoReview({ study, goal, entries });
  assert.equal(review([example]).user.completed, 0);
  assert.match(review([note,example]).user.direction, /重做/);
  assert.equal(review([done,done,example]).user.completed, 1);
  assert.equal(review([done,example]).buddy.action, study.activity);
});
