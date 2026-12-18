import test from "node:test";
import assert from "node:assert/strict";
import {
  compactTheaterSession,
  detectTheaterLanguage,
  localEvaluateTheaterAnswer,
  normalizeTheaterLevel,
  normalizeTheaterVerdict,
  resolveTheaterLevel,
  sanitizeCustomSceneBrief,
  theaterBeatContext,
  theaterSceneContext,
  theaterTextSimilarity,
  theaterUserBeatOrdinal,
  theaterUserBeats,
} from "./languageTheater.js";

const coffeeBeat = {
  prompt_text: "What would you like to drink today?",
  prompt_translation: "今天想喝点什么？",
  meaning: "告诉店员你想喝的饮品",
  accepted_meanings: ["点一杯咖啡或拿铁", "礼貌说出想喝的饮品"],
  key_points: ["说出饮品名称", "礼貌回应店员"],
  reference_answers: [
    { text: "I'd like a coffee, please.", translation: "我想要一杯咖啡，谢谢。", style: "标准" },
    { text: "Can I get a latte?", translation: "可以给我一杯拿铁吗？", style: "自然" },
    { text: "A tea, please.", translation: "请给我一杯茶。", style: "口语" },
  ],
  avoid_meanings: ["只打招呼不点饮品"],
  hint: "可以用 I'd like... / Can I get... 开头。",
  hint_translation: "Start with I'd like... or Can I get...",
};

test("口语水平能从自由文本归类到入门 / 进阶 / 高阶", () => {
  assert.equal(normalizeTheaterLevel("A1-A2"), "beginner");
  assert.equal(normalizeTheaterLevel("刚入门"), "beginner");
  assert.equal(normalizeTheaterLevel("A2-B1"), "intermediate");
  assert.equal(normalizeTheaterLevel("能简单交流"), "intermediate");
  assert.equal(normalizeTheaterLevel("比较流利"), "advanced");
  assert.equal(normalizeTheaterLevel("中高级"), "intermediate");
  assert.equal(
    resolveTheaterLevel({ name: "英语口语搭子", home: { kind: "language", level: "B1-B2" } }, null),
    "intermediate"
  );
  assert.equal(
    resolveTheaterLevel({ name: "英语口语搭子", home: { kind: "language" } }, { answers: { level: "比较流利" } }),
    "advanced"
  );
});

test("目标语言优先识别外语线索，不被中文界面文案误判成中文", () => {
  assert.equal(detectTheaterLanguage({ name: "英语口语搭子", home: { kind: "language", subtitle: "每天练口语" } }), "en-US");
  assert.equal(detectTheaterLanguage({ name: "日语陪练搭子", abilities: ["日常会话"] }), "ja-JP");
  assert.equal(detectTheaterLanguage({ name: "对外汉语口语搭子", slogan: "中文陪练" }), "zh-CN");
  assert.equal(
    detectTheaterLanguage({ name: "对话搭子", modules: [{ label: "口语练习", mode: "language", instructions: "Use French" }] }),
    "fr-FR"
  );
});

test("本地语义判分接受非标准但意思正确的回答，拒绝跑题与错语言", () => {
  const standard = localEvaluateTheaterAnswer({ answer: "I'd like a coffee please", beat: coffeeBeat, language: "en-US" });
  assert.equal(standard.correct, true);
  assert.equal(standard.meaning_ok, true);

  const nonStandard = localEvaluateTheaterAnswer({ answer: "could i get a latte", beat: coffeeBeat, language: "en-US" });
  assert.equal(nonStandard.correct, true);
  assert.equal(nonStandard.meaning_ok, true);

  const chinese = localEvaluateTheaterAnswer({ answer: "我想要一杯咖啡", beat: coffeeBeat, language: "en-US" });
  assert.equal(chinese.correct, false);
  assert.equal(chinese.meaning_ok, true);
  assert.equal(chinese.wrong_language, true);

  const offTopic = localEvaluateTheaterAnswer({ answer: "I want to buy a train ticket", beat: coffeeBeat, language: "en-US" });
  assert.equal(offTopic.correct, false);
  assert.equal(offTopic.meaning_ok, false);
  assert.ok(offTopic.meaning_gap.includes("饮品"));

  const empty = localEvaluateTheaterAnswer({ answer: "   ", beat: coffeeBeat, language: "en-US" });
  assert.equal(empty.correct, false);
  assert.equal(empty.confidence >= 0.8, true);
});

test("文本相似度对同义短句与不同表达给出区分度", () => {
  assert.equal(theaterTextSimilarity("Can I get a latte?", "can i get a latte"), 1);
  assert.ok(theaterTextSimilarity("I'd like a latte please", "Can I get a latte?") > 0.45);
  assert.ok(theaterTextSimilarity("I'd like a latte please", "Where is the museum?") < 0.3);
});

test("AI 判分结果会被清洗成前端可用的完整结构", () => {
  const verdict = normalizeTheaterVerdict({
    correct: true,
    meaning_ok: true,
    confidence: 1.8,
    matched_points: ["表达了想喝的饮品", 12],
    feedback_zh: "意思对上了。",
    correction: "I'd like a latte, please.",
    translation: "我想要一杯拿铁，谢谢。",
    source: "ai",
  });
  assert.equal(verdict.correct, true);
  assert.equal(verdict.confidence, 1);
  assert.deepEqual(verdict.matched_points, ["表达了想喝的饮品", "12"]);
  assert.equal(verdict.source, "ai");
  assert.equal(verdict.next_hint, "");

  const fallback = localEvaluateTheaterAnswer({ answer: "hello", beat: coffeeBeat, language: "en-US" });
  const wrong = normalizeTheaterVerdict({ correct: false, wrong_language: true }, fallback);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.wrong_language, true);
  assert.ok(wrong.feedback_zh.length > 0);
});

test("场景上下文与当前会话压缩只保留判分和续演所需字段", () => {
  const scene = {
    id: "s1",
    title: "咖啡馆点单",
    location: "街角咖啡店",
    time: "早上九点",
    atmosphere: "温暖",
    goal: "完成点单",
    user_role: "顾客",
    custom_content: "抹茶拿铁",
    characters: [
      { id: "a", name: "Mia", role: "咖啡师", personality: "热情", gender: "female" },
      { id: "b", name: "Ben", role: "常客", personality: "幽默", gender: "male" },
    ],
    beats: [
      { id: "b1", type: "exchange", lines: [{ speaker: "a", text: "Hi!", translation: "你好！" }] },
      { id: "b2", type: "user", prompt_text: coffeeBeat.prompt_text, prompt_translation: coffeeBeat.prompt_translation, meaning: coffeeBeat.meaning, reference_answers: coffeeBeat.reference_answers },
      { id: "b3", type: "user", prompt_text: "Small or large?", prompt_translation: "小杯还是大杯？", meaning: "回答杯型", reference_answers: coffeeBeat.reference_answers },
    ],
  };
  assert.equal(theaterUserBeats(scene).length, 2);
  assert.equal(theaterUserBeatOrdinal(scene, 2), 2);
  const context = theaterSceneContext(scene);
  assert.equal(context.title, "咖啡馆点单");
  assert.equal(context.characters.length, 2);
  assert.equal(context.beats, undefined);
  const beatContext = theaterBeatContext(coffeeBeat);
  assert.equal(beatContext.reference_answers.length, 3);
  assert.equal(beatContext.prompt_translation, "今天想喝点什么？");

  const session = compactTheaterSession({
    id: "session-1",
    scene,
    level: "beginner",
    language: "en-US",
    beatIndex: 2,
    attempts: { b2: 2 },
    firstTry: 1,
    answered: 1,
    startedAt: "2026-12-18T10:00:00.000Z",
    transcript: Array.from({ length: 20 }, (_, index) => ({
      role: "user",
      text: `第${index}句回答`,
      feedback: "很长的反馈不应写进档案",
      at: new Date().toISOString(),
    })),
    custom: false,
  });
  assert.equal(session.transcript.length, 12);
  assert.equal(session.transcript[0].text, "第8句回答");
  assert.equal(session.transcript[0].feedback, undefined);
  assert.equal(session.beatIndex, 2);
  assert.equal(compactTheaterSession({}), null);

  const brief = sanitizeCustomSceneBrief({
    title: " 药妆店买药 ",
    description: "在东京药妆店帮朋友买感冒药，想问店员有没有不含酒精的，并确认价格。",
    custom_content: "无酒精儿童感冒药，预算 1500 日元",
    level: "unknown",
    language: "ja",
    created_at: "2026-12-18T10:00:00.000Z",
  });
  assert.equal(brief.title, "药妆店买药");
  assert.equal(brief.level, "beginner");
  assert.equal(brief.language, "ja-JP");
  assert.ok(brief.id.startsWith("custom_"));
});
