import test from "node:test";
import assert from "node:assert/strict";
import { PSYCHOLOGY_READING, listPsychologyReading, recommendPsychologyReading } from "./psychologyReading.js";

test("心理阅读覆盖书籍、慰藉话语和生活案例", () => {
  assert.ok(PSYCHOLOGY_READING.length >= 18);
  for (const type of ["book", "comfort", "case"]) {
    assert.ok(PSYCHOLOGY_READING.some((item) => item.type === type));
  }
  for (const category of ["情感", "技能", "社交", "成长", "自我觉察"]) {
    assert.ok(PSYCHOLOGY_READING.some((item) => item.category === category));
  }
});

test("按分类、类型与关键词筛选", () => {
  const books = listPsychologyReading({ type: "book" });
  assert.ok(books.length > 0 && books.every((item) => item.type === "book" && item.type_label === "专业书籍"));
  const cases = listPsychologyReading({ category: "社交", type: "case" });
  assert.ok(cases.length > 0 && cases.every((item) => item.category === "社交"));
  const keyword = listPsychologyReading({ query: "非暴力沟通" });
  assert.ok(keyword.some((item) => item.title.includes("非暴力沟通")));
});


test("按用户需求推荐书、案例和正向文案", () => {
  const result = recommendPsychologyReading({ need: "我想知道亲密关系怎么相处，总因为一点小事冷战" });
  assert.equal(result.need.includes("亲密关系"), true);
  assert.ok(result.entries.length >= 3);
  const types = new Set(result.entries.map((entry) => entry.type));
  assert.equal(types.has("book"), true);
  assert.equal(types.has("case"), true);
  assert.equal(types.has("comfort"), true);
  assert.ok(result.entries.every((entry) => entry.reason));
  assert.ok(result.entries.every((entry) => entry.type_label));
  assert.equal(result.plan.length, 3);
});

test("没有命中固定关键词时也能给出书、案例和正向文案", () => {
  const result = recommendPsychologyReading({ need: "想更了解自己" });
  const types = new Set(result.entries.map((entry) => entry.type));
  assert.equal(types.has("book"), true);
  assert.equal(types.has("case"), true);
  assert.equal(types.has("comfort"), true);
  assert.ok(result.entries.every((entry) => entry.reason));
  assert.ok(result.entries.every((entry) => entry.type_label));
});
