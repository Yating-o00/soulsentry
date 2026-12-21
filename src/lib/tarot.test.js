import test from "node:test";
import assert from "node:assert/strict";
import { majorArcana, minorArcana, tarotDeck, TAROT_SUITS, spreadMeta, spreadPositions, shuffleDeck, tarotSuitOf, tarotSuitLabel } from "./tarot.js";
import { buildLocalTarotInterpretation, tarotCardForId } from "./tarot.js";
import { isTarotBuddy } from "./tarotBuddy.js";
import { resolveBuddyModules, moduleCatalogFor } from "./buddyModules.js";
import { isDestinyBuddy } from "./destinyBuddy.js";

test("塔罗牌库包含完整 78 张牌与 10 种牌阵", () => {
  assert.equal(majorArcana.length, 22);
  assert.equal(minorArcana.length, 56);
  assert.equal(tarotDeck.length, 78);
  assert.equal(new Set(tarotDeck.map((card) => card.id)).size, 78);
  assert.equal(spreadMeta.length, 10);
  assert.equal(spreadPositions.triple.length, 3);
  assert.equal(spreadPositions.choice.length, 5);
  assert.equal(spreadPositions.horseshoe.length, 7);
  assert.equal(spreadPositions.week.length, 7);
  assert.equal(spreadPositions.chakra.length, 7);
  assert.equal(spreadPositions.career.length, 5);
  assert.equal(spreadPositions.cross.length, 5);
  assert.equal(TAROT_SUITS.length, 5);
  assert.equal(tarotSuitOf(tarotCardForId(0)), "major");
  assert.equal(tarotSuitOf(tarotCardForId(22)), "wands");
  assert.equal(tarotSuitOf(tarotCardForId(77)), "pentacles");
  assert.equal(tarotSuitLabel(tarotCardForId(40)), "圣杯");
  assert.equal(tarotCardForId(22).name, "权杖王牌");
  assert.equal(tarotCardForId(35).name, "权杖国王");
  assert.equal(tarotCardForId(77).name, "星币国王");
  assert.ok(tarotDeck.every((card) => card.name && card.upright.length >= 2 && card.reversed.length >= 2 && card.uprightText && card.reversedText && card.prompt && card.action));
  const order = shuffleDeck();
  assert.equal(order.length, 78);
  assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: 78 }, (_, index) => index));
  assert.equal(tarotCardForId(21).name, "世界");
});

test("塔罗本地兜底解读按牌阵结构生成", () => {
  const reading = buildLocalTarotInterpretation({
    question: "最近工作上我忽略了什么",
    theme: "工作事业",
    spread: "triple",
    cards: [
      { cardId: 0, reversed: false },
      { cardId: 8, reversed: true },
      { cardId: 17, reversed: false },
    ],
  });
  assert.equal(reading.source, "local");
  assert.equal(reading.positions.length, 3);
  assert.equal(reading.positions[0].position, "来处");
  assert.equal(reading.positions[1].card, "力量");
  assert.equal(reading.positions[1].reversed, true);
  assert.ok(reading.summary.includes("最近工作上我忽略了什么"));
  assert.ok(reading.advice.length > 0);
  assert.equal(reading.question_domain, "career");
  assert.ok(reading.positions.every((item) => item.guidance && item.guidance.length > 30));
  assert.ok(reading.positions.every((item) => item.reading.includes("最近工作上我忽略了什么")));
  assert.ok(reading.positions.every((item) => item.guidance.includes("最近工作上我忽略了什么")));
  assert.match(reading.positions[0].reading, /工作处境/);
  assert.notEqual(reading.positions[0].guidance, reading.positions[1].guidance);

  const minorReading = buildLocalTarotInterpretation({
    question: "近期合作怎么推进",
    theme: "工作事业",
    spread: "cross",
    cards: [
      { cardId: 22, reversed: false },
      { cardId: 36, reversed: true },
      { cardId: 50, reversed: false },
      { cardId: 64, reversed: false },
      { cardId: 77, reversed: true },
    ],
  });
  assert.equal(minorReading.positions.length, 5);
  assert.equal(minorReading.positions[0].card, "权杖王牌");
  assert.equal(minorReading.positions[1].card, "圣杯王牌");
  assert.equal(minorReading.positions[4].card, "星币国王");
  assert.equal(minorReading.positions[4].reversed, true);
});

test("塔罗搭子会被识别并自动补上塔罗模块", () => {
  const tarotBuddy = {
    custom: true,
    name: "塔罗搭子",
    slogan: "抽三张牌，看看最近的自己",
    abilities: ["塔罗占卜", "牌阵解读"],
    sections: ["今天", "协同", "画像"],
    modules: [],
  };
  assert.equal(isTarotBuddy(tarotBuddy), true);
  assert.equal(isDestinyBuddy(tarotBuddy), false);
  const modules = resolveBuddyModules(tarotBuddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["塔罗", "塔罗解答", "协同"]);
  assert.deepEqual(modules.map((module) => module.type), ["tarot", "tarot_answer", "collab"]);
  assert.equal(modules[0].locked, true);
  assert.equal(modules.some((module) => module.type === "chat" || module.type === "profile"), false);
  // 保存在旧布局里的其它栏目也不会再出现在塔罗搭子中
  const fromOldLayout = resolveBuddyModules(tarotBuddy, {
    layout: { modules: [{ id: "今天" }, { id: "协同" }, { id: "资料" }, { id: "画像" }, { id: "my_notes", label: "笔记", type: "notes" }] },
  });
  assert.deepEqual(fromOldLayout.map((module) => module.label), ["塔罗", "塔罗解答", "协同"]);
  assert.deepEqual(moduleCatalogFor(tarotBuddy).map((module) => module.label), ["塔罗", "塔罗解答", "协同"]);
  assert.equal(resolveBuddyModules({ custom: true, name: "摄影搭子", sections: ["今天", "协同"] }, null).some((module) => module.type === "tarot"), false);
});
