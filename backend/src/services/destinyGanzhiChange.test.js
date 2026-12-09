import test from "node:test";
import assert from "node:assert/strict";
import {
  castGanzhiChange,
  hashText,
  matchQuestionSignals,
  summarizeGanzhiChangeForPrompt
} from "./destinyGanzhiChange.js";

test("同一问题、同一时刻得到同一推演结果", () => {
  const input = { question: "这件事现在推进还是再等", date: "2026-12-09", time: "12:00" };
  const a = castGanzhiChange(input);
  const b = castGanzhiChange(input);
  assert.deepEqual(
    { subject: a.subject.ganzhi, guest: a.guest.ganzhi, change: a.change.ganzhi, phase: a.phase.key },
    { subject: b.subject.ganzhi, guest: b.guest.ganzhi, change: b.change.ganzhi, phase: b.phase.key }
  );
  assert.equal(hashText(input.question), hashText(input.question));
});

test("主象取日柱、客象取时柱，变象与主客不重复", () => {
  const cast = castGanzhiChange({ question: "最近工作上的变化意味着什么", date: "2026-12-09", time: "09:30" });
  assert.equal(cast.subject.ganzhi, cast.pillars.day);
  assert.equal(cast.guest.ganzhi, cast.pillars.hour);
  assert.notEqual(cast.change.ganzhi, cast.subject.ganzhi);
  assert.notEqual(cast.change.ganzhi, cast.guest.ganzhi);
  assert.match(cast.subject.ganzhi, /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/);
  assert.ok(["support", "advance", "invest", "pressure", "turn", "gather", "steady"].includes(cast.phase.key));
});

test("不同问题在同一时刻会改变变象的选取", () => {
  const base = { date: "2026-12-09", time: "12:00" };
  const a = castGanzhiChange({ ...base, question: "这段关系接下来会怎么变" });
  const b = castGanzhiChange({ ...base, question: "要不要换一份工作" });
  assert.notEqual(hashText(a.question), hashText(b.question));
  assert.notEqual(a.change.ganzhi, b.change.ganzhi);
});

test("问题里出现的干支与象意会被识别为问象", () => {
  const signals = matchQuestionSignals("最近像水一样流动，工作上也遇到了火一样的冲突，想问问丙火和甲木");
  assert.ok(signals.some((item) => item.name === "壬" || item.name === "癸" || item.name === "子"));
  assert.ok(signals.some((item) => item.name === "丙"));
  assert.ok(signals.some((item) => item.name === "甲"));
});

test("盘面摘要包含主客变三象与变化阶段，供解读 Agent 使用", () => {
  const cast = castGanzhiChange({ question: "这件事要不要现在做", date: "2026-12-09", time: "12:00" });
  const summary = summarizeGanzhiChangeForPrompt(cast);
  assert.match(summary, /主象/);
  assert.match(summary, /客象/);
  assert.match(summary, /变象/);
  assert.match(summary, new RegExp(cast.subject.ganzhi));
  assert.match(summary, new RegExp(cast.phase.label));
});
