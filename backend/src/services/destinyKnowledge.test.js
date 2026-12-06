import test from "node:test";
import assert from "node:assert/strict";
import { DESTINY_KNOWLEDGE, destinyKnowledgePrompt, looksLikeDestinyBuddy, searchDestinyKnowledge } from "./destinyKnowledge.js";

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
