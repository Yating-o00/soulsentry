import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeDestinyContext,
  sanitizeDestinyKnowledgeAnswer,
  sanitizeDestinyReading,
  sanitizeDestinyVisual,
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
    plain_summary: "这次分析想提醒你别把注意力全放在担心结果上，先看眼前能做的一步。",
    summary: "这更像一种容易执着的倾向，不是坏事。",
    confidence: "medium",
    sections: [{ title: "盘面依据", content: "命宫化忌，需要结合三方四正。" }, { title: "可以怎么做", items: ["先观察一周"] }],
    sources: [
      { source: entries[0]?.source, chapter: entries[0]?.chapter },
      { source: "《不存在的书》", chapter: "编造篇" },
    ],
  }, entries);
  assert.equal(reading.sections.length, 2);
  assert.match(reading.plain_summary, /先看眼前能做的一步/);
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

test("问答中心会把答案收成动态图解、关联追问与关联条目", () => {
  const entries = searchDestinyKnowledge("京房八宫纳甲", { limit: 4 });
  const answer = sanitizeDestinyKnowledgeAnswer({
    plain_summary: "简单说，京房先用八宫把卦排好，再用纳甲把每个爻配上干支和五行。",
    answer: "京房以八宫统六十四卦，再用纳甲把干支五行配入六爻。",
    key_points: ["八宫定结构", "纳甲配干支", "世应飞伏看主客与隐显"],
    visual: {
      type: "cycle",
      title: "八宫纳甲关系环",
      caption: "从八宫到纳甲的推演路径",
      nodes: [
        { id: "a", label: "八宫", detail: "八个宫系统摄六十四卦", tone: "indigo" },
        { id: "b", label: "纳甲", detail: "天干地支配入六爻", tone: "amber" },
        { id: "c", label: "世应飞伏", detail: "看主客与隐显", tone: "emerald" },
      ],
      links: [{ from: "a", to: "b", label: "配爻" }, { from: "b", to: "c", label: "生克" }, { from: "c", to: "a", label: "归宫" }],
    },
    related_questions: ["世应怎么定？", "飞伏和六亲有什么关系？"],
    sources: [{ source: "《京氏易传》", chapter: "八宫卦次" }, { source: "《不存在的书》", chapter: "编造" }],
  }, entries, "京房八宫纳甲");
  assert.match(answer.plain_summary, /八宫把卦排好/);
  assert.equal(answer.visual.type, "cycle");
  assert.equal(answer.visual.nodes.length, 3);
  assert.equal(answer.visual.links.length, 3);
  assert.equal(answer.related_questions.length, 2);
  assert.ok(answer.related_entries.length > 0);
  assert.ok(answer.sources.every((source) => source.source !== "《不存在的书》"));
  assert.match(answer.disclaimer, /传统文化/);
});

test("模型没有给图解时自动根据检索条目生成关联图或步骤图", () => {
  const entries = searchDestinyKnowledge("京房和管辂的区别", { limit: 4 });
  const cycle = sanitizeDestinyVisual(null, entries, "京房和管辂的区别");
  assert.ok(cycle);
  assert.ok(["cycle", "compare"].includes(cycle.type));
  assert.ok((cycle.nodes?.length || 0) + (cycle.sides?.length || 0) > 0);

  const one = sanitizeDestinyVisual(null, [entries[0]], "京氏易");
  assert.equal(one.type, "flow");
  assert.ok(one.steps.length >= 2);

  const normalized = sanitizeDestinyVisual({
    type: "flow",
    title: "占验流程",
    steps: ["先明所问", { label: "起卦立象", detail: "结合卦爻与当下问题" }],
  }, entries);
  assert.equal(normalized.type, "flow");
  assert.equal(normalized.steps[1].label, "起卦立象");
});
