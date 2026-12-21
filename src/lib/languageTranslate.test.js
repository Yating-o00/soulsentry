import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_TRANSLATE_HISTORY,
  buildTranslationTheaterBrief,
  entriesForSession,
  inferTranslateDirection,
  inferTranslateSessionTitle,
  sanitizeTranslateHistory,
  sanitizeTranslateResult,
  translateTargetText,
} from "./languageTranslate.js";
import { sanitizeCustomSceneBrief } from "./languageTheater.js";

test("翻译结果清洗保证方向、场景概括、译文与 native 表达完整", () => {
  const result = sanitizeTranslateResult({
    direction: "to_target",
    scene_title: "咖啡店点单",
    source_text: "我想要一杯少冰的拿铁，可以换燕麦奶吗？",
    translation: "Could I get a latte with less ice and oat milk?",
    native_expressions: [
      { text: "Could I get a latte with less ice and oat milk?", translation: "重复主译文应去重", style: "地道" },
      { text: "Could I get that latte with light ice, swapped to oat milk?", translation: "可以给我那杯拿铁少冰，换成燕麦奶吗？", style: "自然", note: "点单时更口语" },
      { text: "I'd like a latte, light ice, with oat milk, please.", translation: "我想要一杯拿铁，少冰，加燕麦奶。", style: "礼貌", note: "适合正式一点" },
      { text: "Oat latte, easy on the ice.", translation: "燕麦拿铁，少冰。", style: "简洁" },
      { text: "extra", translation: "超出数量", style: "额外" },
    ],
    tips: ["swap to 用来换奶类更自然", "less ice 比 little ice 更常用", "", "第四条"],
    reply_suggestions: [
      { text: "Sure, oat milk is an extra 50 cents.", translation: "可以，燕麦奶加 5 毛。", note: "听清是否加价" },
      { text: "No problem. Anything else?", translation: "没问题，还需要别的吗？" },
      { text: "x", translation: "y" },
      { text: "z", translation: "w" },
    ],
  }, { text: "我想要一杯少冰的拿铁，可以换燕麦奶吗？", language: "en-US" });
  assert.equal(result.direction, "to_target");
  assert.equal(result.language, "en-US");
  assert.equal(result.scene_title, "咖啡店点单");
  assert.ok(result.translation.includes("latte"));
  assert.equal(result.native_expressions.length, 3);
  assert.ok(result.native_expressions.every((item) => item.text !== result.translation));
  assert.ok(result.native_expressions.every((item) => item.text && item.translation && item.style));
  assert.equal(result.tips.length, 3);
  assert.equal(result.reply_suggestions.length, 3);
  assert.equal(translateTargetText(result), result.translation);

  const reverse = sanitizeTranslateResult({
    source_text: "Could I get this to go?",
    translation: "可以帮我打包带走吗？",
    native_expressions: [{ text: "Can I get this to go?", translation: "可以打包吗？", style: "地道" }],
    reply_suggestions: [{ text: "Sure, no problem.", translation: "好的，没问题。" }],
  }, { language: "en-US" });
  assert.equal(reverse.direction, "to_native");
  assert.equal(reverse.translation, "可以帮我打包带走吗？");
  assert.equal(translateTargetText(reverse), "Could I get this to go?");
});

test("翻译方向兜底能识别中文、英文与日文", () => {
  assert.equal(inferTranslateDirection("请问洗手间在哪里？", "en-US"), "to_target");
  assert.equal(inferTranslateDirection("Where is the restroom?", "en-US"), "to_native");
  assert.equal(inferTranslateDirection("トイレはどこですか？", "ja-JP"), "to_native");
  assert.equal(inferTranslateDirection("駅はどこですか？", "ja-JP"), "to_native");
  assert.equal(inferTranslateDirection("我想要一杯咖啡", "ja-JP"), "to_target");
});

test("同传记录按会话清洗、去重并限制最多保留条数", () => {
  const entries = [];
  for (let index = 0; index < 15; index += 1) {
    entries.push({
      id: `e${index}`,
      session_id: "s1",
      created_at: "2026-12-21T10:00:00.000Z",
      source_text: `第 ${index} 句：我想要一杯拿铁`,
      translation: `I'd like a latte, please. ${index}`,
      direction: "to_target",
      language: "en-US",
      scene_title: "咖啡店点单",
      native_expressions: [{ text: `A latte, please. ${index}`, translation: "一杯拿铁，谢谢。", style: "简洁" }],
      tips: ["点单时加 please 更礼貌"],
      reply_suggestions: [{ text: "Sure, anything else?", translation: "好的，还需要别的吗？" }],
    });
  }
  entries.splice(2, 0, { id: "broken", session_id: "s1", source_text: "没有译文" });
  entries.push({
    id: "other-session",
    session_id: "s2",
    source_text: "这会话不同",
    translation: "Different session",
    direction: "to_target",
    language: "en-US",
  });
  const history = sanitizeTranslateHistory(entries);
  assert.equal(history.length, MAX_TRANSLATE_HISTORY);
  assert.equal(history[0].id, "e0");
  assert.equal(history.every((entry) => entry.translation), true);
  assert.equal(entriesForSession(history, "s1").length, MAX_TRANSLATE_HISTORY);
  const mixed = sanitizeTranslateHistory([entries[entries.length - 1], history[0]]);
  assert.equal(entriesForSession(mixed, "s2").length, 1);
  assert.equal(entriesForSession(mixed, "s1").length, 1);
  assert.equal(entriesForSession(history, "unknown").length, 0);
  const unique = sanitizeTranslateHistory([history[0], history[0]]);
  assert.equal(unique.length, 1);
  assert.equal(inferTranslateSessionTitle(entriesForSession(history, "s1"), "fallback"), "咖啡店点单");
  assert.equal(inferTranslateSessionTitle([], "真实场景沟通"), "真实场景沟通");
});

test("整段同传沟通可整理为口语剧场场景，不依赖预先定义的场景", () => {
  const entries = [
    {
      id: "tr_1",
      session_id: "s1",
      created_at: "2026-12-21T10:00:00.000Z",
      scene_title: "咖啡店点单",
      source_text: "我想要一杯少冰的拿铁，可以换燕麦奶吗？",
      translation: "Could I get a latte with less ice and oat milk?",
      direction: "to_target",
      language: "en-US",
      native_expressions: [
        { text: "Could I get a latte with light ice, swapped to oat milk?", translation: "可以给我少冰拿铁，换燕麦奶吗？", style: "自然", note: "点单常用" },
        { text: "I'd like a latte, light ice, with oat milk, please.", translation: "我想要一杯少冰燕麦奶拿铁。", style: "礼貌" },
      ],
      tips: ["swap to 更自然"],
      reply_suggestions: [{ text: "Sure, oat milk is extra.", translation: "可以，燕麦奶要加钱。" }],
    },
    {
      id: "tr_2",
      session_id: "s1",
      created_at: "2026-12-21T10:00:10.000Z",
      source_text: "可以刷卡吗？",
      translation: "Can I pay by card?",
      direction: "to_target",
      language: "en-US",
      native_expressions: [],
      tips: [],
      reply_suggestions: [],
    },
  ];
  const brief = buildTranslationTheaterBrief({
    sessionTitle: "咖啡店点单",
    notes: "在街角咖啡店，想换燕麦奶",
    entries,
    language: "en-US",
    level: "intermediate",
    id: "rehearse_test",
    now: "2026-12-21T00:00:00.000Z",
  });
  assert.equal(brief.id, "rehearse_test");
  assert.equal(brief.title, "咖啡店点单");
  assert.equal(brief.level, "intermediate");
  assert.equal(brief.language, "en-US");
  assert.equal(brief.user_role, "这段真实沟通中的一方");
  assert.match(brief.description, /咖啡店点单/);
  assert.match(brief.description, /在街角咖啡店/);
  assert.match(brief.description, /真实沟通/);
  assert.match(brief.must_use, /Could I get a latte with light ice/);
  assert.match(brief.must_use, /Can I pay by card\?/);
  assert.ok(brief.must_use.length <= 200);
  assert.ok(brief.description.length <= 400);
  assert.ok(brief.custom_content.includes("可以刷卡吗"));
  // 输出与口语剧场自定义场景 brief 的容量限制一致
  assert.deepEqual(sanitizeCustomSceneBrief(brief), brief);
});

test("未指定标题时用同传记录里的场景概括作为剧场标题", () => {
  const entries = [
    {
      id: "tr_air",
      session_id: "s2",
      source_text: "请问三号登机口怎么走？",
      translation: "How do I get to Gate 3?",
      direction: "to_target",
      language: "en-US",
      scene_title: "机场问路",
      native_expressions: [{ text: "Which way is Gate 3?", translation: "三号登机口往哪边走？" }],
    },
  ];
  const brief = buildTranslationTheaterBrief({ entries, language: "en-US", level: "beginner", id: "brief_air" });
  assert.equal(brief.title, "机场问路");
  assert.match(brief.description, /机场问路/);
  assert.match(brief.must_use, /Which way is Gate 3/);
});
