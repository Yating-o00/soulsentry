import test from "node:test";
import assert from "node:assert/strict";
import { estimateTutorHomework, runTutorHeart, tutorHeartFallback, tutorHeartSafety } from "./tutorAgent.js";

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

test("心灵树洞识别自伤风险并直接给出安全支持，不调用 AI", async () => {
  assert.equal(tutorHeartSafety("今天很开心").level, "normal");
  assert.equal(tutorHeartSafety("我不想活了").level, "crisis");
  const response = await runTutorHeart({ grade: "三年级", message: "我不想活了" });
  assert.equal(response.source, "safety");
  assert.equal(response.safety.level, "crisis");
  assert.match(response.reply, /12356/);
  assert.match(response.follow_up, /信任的大人/);
});

test("心灵树洞兜底回应对家人、朋友和低落情绪给出具体回应", () => {
  const family = tutorHeartFallback("今天妈妈把苹果削好了皮给我", { level: "normal" });
  assert.equal(family.source, "fallback");
  assert.match(family.reply, /妈妈/);
  assert.ok(family.follow_up);

  const lonely = tutorHeartFallback("今天有点难过，没人陪我", { level: "normal" });
  assert.match(lonely.reply, /情绪/);
  assert.equal(lonely.safety.level, "normal");

  const empty = tutorHeartFallback("", { level: "normal" });
  assert.ok(empty.reply.length > 0);
  assert.ok(empty.disclaimer);
});
