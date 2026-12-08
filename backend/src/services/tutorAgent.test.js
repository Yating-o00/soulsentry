import test from "node:test";
import assert from "node:assert/strict";
import { estimateTutorHomework } from "./tutorAgent.js";

test("教陪作业估时会按年级、科目、数量与难度给出时间", () => {
  const plan = estimateTutorHomework({
    grade: "三年级",
    assignments: [
      { id: "a", subject: "数学", title: "练习册", type: "课后作业", quantity: 2, difficulty: 2 },
      { id: "b", subject: "语文", title: "生字", type: "抄写", quantity: 1, difficulty: 1 },
    ],
  });
  assert.equal(plan.items.length, 2);
  assert.ok(plan.items.every((item) => item.estimated_minutes >= 8 && item.estimated_minutes <= 70));
  assert.ok(plan.total_minutes >= 16);
  assert.ok(plan.focus_block_minutes > 0);
  assert.ok(plan.segments >= 1);
  assert.match(plan.suggestion, /分钟/);
});
