import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPETENCY_DIMS, TUTOR_BADGES, TUTOR_CLUBS, TUTOR_MIND_ITEMS, competencyTotal,
} from "./tutorV4.js";

test("全球胜任力四维度齐全", () => {
  assert.deepEqual(COMPETENCY_DIMS.map((item) => item.key), ["issue", "view", "interact", "action"]);
  assert.equal(competencyTotal({ issue: 1, view: 2, interact: 3, action: 4 }), 10);
});

test("思辨内容 id 唯一、测验答案合法", () => {
  const ids = TUTOR_MIND_ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of TUTOR_MIND_ITEMS) {
    if (item.kind !== "quiz") continue;
    assert.ok(Array.isArray(item.quiz.options) && item.quiz.options.length >= 2);
    assert.ok(Number.isInteger(item.quiz.answer));
    assert.ok(item.quiz.answer >= 0 && item.quiz.answer < item.quiz.options.length);
    assert.ok(item.quiz.explain);
  }
  assert.ok(TUTOR_MIND_ITEMS.some((item) => item.kind === "hole"));
});

test("五大社团与活动结构完整、id 唯一", () => {
  assert.deepEqual(TUTOR_CLUBS.map((club) => club.id), ["drama", "folk", "sci", "sport", "read"]);
  const actIds = TUTOR_CLUBS.flatMap((club) => club.acts.map((act) => act.id));
  assert.equal(new Set(actIds).size, actIds.length);
  for (const club of TUTOR_CLUBS) {
    assert.ok(club.acts.length >= 1);
    for (const act of club.acts) {
      assert.ok(act.title && act.desc);
      assert.ok(["issue", "view", "interact", "action"].includes(act.dim));
      if (act.quiz) assert.ok(act.quiz.answer >= 0 && act.quiz.answer < act.quiz.options.length);
    }
  }
});

test("勋章规则可读取统计并给出进度", () => {
  const stats = {
    homeworkDone: 2, onTime: 1, goodChecks: 1, streak: 2,
    mindDone: 3, clubJoined: 1, clubActs: 2, interactions: 4, heartEntries: 1,
  };
  const first = TUTOR_BADGES.find((badge) => badge.id === "first_task");
  assert.equal(first.earned(stats), true);
  assert.equal(first.progress(stats), "1/1");
  const streak = TUTOR_BADGES.find((badge) => badge.id === "streak_3");
  assert.equal(streak.earned(stats), false);
  assert.equal(streak.progress(stats), "2/3");
});
