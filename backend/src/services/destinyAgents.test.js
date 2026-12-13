import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeDestinyContext,
  sanitizeDestinyKnowledgeAnswer,
  sanitizeDestinyReading,
} from "./destinyAgents.js";
import { searchDestinyKnowledge } from "./destinyKnowledge.js";

test("情境 Agent 只保留允许的维度，空结果会回退到问题关键词", () => {
  const context = sanitizeDestinyContext({
    question_type: "事业",
    main_concern: "想问今年要不要换工作",
    dimensions: ["十二宫", "流年", "八字十神", "不存在的维度"],
    focus_palaces: ["官禄", "命宫", "客厅"],
    reason: "事业问题需要看官禄与流年",
  }, "今年要不要换工作");
  assert.deepEqual(context.dimensions, ["十二宫", "流年", "八字十神"]);
  assert.deepEqual(context.focus_palaces, ["官禄", "命宫"]);
  assert.equal(context.fallback, false);

  const fallback = sanitizeDestinyContext({ dimensions: [] }, "最近感情很迷茫");
  assert.ok(fallback.dimensions.includes("十二宫"));
  assert.equal(fallback.fallback, true);
});

test("解读 Agent 的出处只能来自知识库检索结果", () => {
  const entries = searchDestinyKnowledge("化忌和命宫", { limit: 3 });
  const reading = sanitizeDestinyReading({
    title: "命宫化忌的通俗解读",
    summary: "这更像一种容易执着的倾向，不是坏事。",
    confidence: "medium",
    sections: [{ title: "盘面依据", content: "命宫化忌，需要结合三方四正。" }, { title: "可以怎么做", items: ["先观察一周"] }],
    sources: [
      { source: entries[0]?.source, chapter: entries[0]?.chapter },
      { source: "《不存在的书》", chapter: "编造篇" },
    ],
  }, entries);
  assert.equal(reading.sections.length, 2);
  assert.ok(reading.sources.length >= 1);
  assert.ok(reading.sources.every((source) => source.source !== "《不存在的书》"));
  assert.ok(reading.disclaimer.includes("传统文化"));
});

test("知识库回答没有条目时给出可用兜底而不是空白", () => {
  const answer = sanitizeDestinyKnowledgeAnswer({}, []);
  assert.ok(answer.answer.length > 0);
  assert.deepEqual(answer.sources, []);
  assert.ok(answer.disclaimer.includes("不构成"));
});

test("问事解读会被收成有条理、不赘述的结构", () => {
  const long = "这是一段很长的重复解释。".repeat(30);
  const reading = sanitizeDestinyReading({
    title: "长标题".repeat(20),
    summary: long,
    sections: Array.from({ length: 8 }, (_, index) => ({
      title: `第${index + 1}节`,
      content: long,
      items: Array.from({ length: 8 }, () => long),
    })),
    actions: Array.from({ length: 8 }, () => long),
  }, []);
  assert.ok(reading.summary.length <= 300);
  assert.ok(reading.sections.length <= 6);
  assert.ok(reading.sections.every((section) => section.content.length <= 800));
  assert.ok(reading.sections.every((section) => section.items.length <= 4));
  assert.ok(reading.sections.every((section) => section.items.every((item) => item.length <= 100)));
  assert.ok(reading.actions.length <= 5);
  assert.ok(reading.actions.every((item) => item.length <= 100));
});
