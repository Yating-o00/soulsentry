import test from "node:test";
import assert from "node:assert/strict";
import { DESTINY_KNOWLEDGE, DESTINY_SOURCES, destinyKnowledgePrompt, looksLikeDestinyBuddy, relatedDestinyEntries, searchDestinyKnowledge } from "./destinyKnowledge.js";

test("聊天能识别命理搭子并启用传统文化边界", () => {
  assert.equal(looksLikeDestinyBuddy({ name: "命理搭子", abilities: ["紫微排盘", "奇门问事"] }), true);
  assert.equal(looksLikeDestinyBuddy({ name: "摄影搭子", abilities: ["构图"] }), false);
});

test("知识库条目都有可追溯的出处", () => {
  assert.ok(DESTINY_KNOWLEDGE.length >= 20);
  for (const entry of DESTINY_KNOWLEDGE) {
    assert.ok(entry.title);
    assert.ok(entry.source.startsWith("《"));
    assert.ok(entry.chapter);
    assert.ok(entry.meaning.length > 20);
  }
});

test("化忌、十神、奇门方位能检索到对应条目", () => {
  const sihua = searchDestinyKnowledge("化忌落在命宫是什么意思", { limit: 3 });
  assert.ok(sihua.some((entry) => entry.id === "ziwei-sihua"));

  const tenGods = searchDestinyKnowledge("正官和七杀有什么区别", { limit: 3 });
  assert.ok(tenGods.some((entry) => entry.id === "bazi-ten-gods" || entry.id === "bazi-guan-sha"));

  const qimen = searchDestinyKnowledge("奇门方位和开门怎么选", { limit: 3 });
  assert.ok(qimen.some((entry) => entry.category === "奇门遁甲"));
});

test("提示词包含书名、篇目和释义，不伪造不存在的链接", () => {
  const entries = searchDestinyKnowledge("命宫和身宫", { limit: 2 });
  const prompt = destinyKnowledgePrompt(entries);
  assert.match(prompt, /出处：/);
  assert.match(prompt, /释义：/);
  assert.ok(!/https?:\/\//.test(prompt));
});

test("知识库已嵌入京房与管辂的主要著作和象数体系", () => {
  const sources = DESTINY_SOURCES.map((item) => item.name);
  assert.ok(sources.includes("《京氏易传》"));
  assert.ok(sources.includes("《汉书·艺文志》"));
  assert.ok(sources.includes("《三国志·魏书·方技传》"));
  assert.ok(sources.includes("《辂别传》"));
  const jingfang = DESTINY_KNOWLEDGE.filter((entry) => entry.category === "京氏易学");
  assert.ok(jingfang.length >= 5);
  assert.ok(jingfang.some((entry) => entry.meaning.includes("八宫") && entry.meaning.includes("世爻")));
  assert.ok(jingfang.some((entry) => entry.meaning.includes("纳甲")));
  assert.ok(jingfang.some((entry) => entry.meaning.includes("世应") && entry.meaning.includes("飞伏") && entry.meaning.includes("六亲")));
  assert.ok(jingfang.some((entry) => entry.meaning.includes("卦气") && entry.meaning.includes("六日七分")));
  assert.ok(jingfang.some((entry) => entry.source === "《汉书·艺文志》" && entry.meaning.includes("《孟氏京房》") && entry.meaning.includes("《灾异孟氏京房》")));
  const guanlu = DESTINY_KNOWLEDGE.filter((entry) => entry.category === "管辂易学");
  assert.ok(guanlu.length >= 5);
  assert.ok(guanlu.some((entry) => entry.meaning.includes("风角") && entry.meaning.includes("占候")));
  assert.ok(guanlu.some((entry) => entry.meaning.includes("射覆")));
  assert.ok(guanlu.some((entry) => entry.meaning.includes("外应")));
  assert.ok(guanlu.some((entry) => entry.meaning.includes("没有完整易学专著传世") && entry.meaning.includes("《辂别传》")));
});

test("问答检索按关联度把京房、管辂及相关体系排到前面", () => {
  const jingfang = searchDestinyKnowledge("京房八宫纳甲体系", { limit: 4 });
  assert.ok(jingfang.slice(0, 3).some((entry) => entry.category === "京氏易学"));
  assert.ok(jingfang.some((entry) => entry.id === "jingfang-bagong" || entry.id === "jingfang-najia"));

  const guanlu = searchDestinyKnowledge("管辂风角占候射覆", { limit: 5 });
  assert.equal(guanlu[0].category, "管辂易学");
  assert.ok(guanlu.some((entry) => entry.id === "guanlu-shefu"));

  const compare = searchDestinyKnowledge("京房和管辂有什么区别", { limit: 4 });
  assert.equal(compare[0].id, "xiangshu-compare");
  assert.ok(compare.some((entry) => entry.category === "京氏易学"));
  assert.ok(compare.some((entry) => entry.category === "管辂易学"));

  const related = relatedDestinyEntries(searchDestinyKnowledge("世应飞伏", { limit: 2 }), { limit: 3 });
  assert.ok(related.length > 0);
  assert.ok(related.some((entry) => entry.category === "京氏易学"));
});
