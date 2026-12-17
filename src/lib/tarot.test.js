import test from "node:test";
import assert from "node:assert/strict";
import { majorArcana, spreadMeta, spreadPositions, shuffleDeck } from "./tarot.js";
import { buildLocalTarotInterpretation, tarotCardForId } from "./tarot.js";
import { isTarotBuddy } from "./tarotBuddy.js";
import { resolveBuddyModules } from "./buddyModules.js";
import { isDestinyBuddy } from "./destinyBuddy.js";

test("塔罗牌库包含 22 张大阿尔克那与 5 种牌阵", () => {
  assert.equal(majorArcana.length, 22);
  assert.equal(new Set(majorArcana.map((card) => card.id)).size, 22);
  assert.equal(spreadMeta.length, 5);
  assert.equal(spreadPositions.triple.length, 3);
  assert.equal(spreadPositions.choice.length, 5);
  const order = shuffleDeck();
  assert.equal(order.length, 22);
  assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: 22 }, (_, index) => index));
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
  assert.equal(modules.filter((module) => module.type === "tarot").length, 1);
  assert.ok(modules.some((module) => module.type === "chat") || modules.some((module) => module.id === "今天"));
  assert.equal(resolveBuddyModules({ custom: true, name: "摄影搭子", sections: ["今天", "协同"] }, null).some((module) => module.type === "tarot"), false);
});
