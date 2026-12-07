import test from "node:test";
import assert from "node:assert/strict";
import { PSYCHOLOGY_READING, listPsychologyReading } from "./psychologyReading.js";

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
