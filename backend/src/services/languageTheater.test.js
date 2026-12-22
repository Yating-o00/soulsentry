import test from "node:test";
import assert from "node:assert/strict";
import {
  buildRehearsalFallbackScene,
  describeTheaterSceneIssues,
  evaluateTheaterAnswer,
  fallbackTheaterScenes,
  isLanguagePracticeBuddyMeta,
  sanitizeTheaterScene,
  validateTheaterScene,
} from "./languageTheater.js";

test("口语/语言搭子的判定覆盖首页语言类型、能力键与双语功能模块", () => {
  assert.equal(isLanguagePracticeBuddyMeta({ name: "英语口语搭子", home: { kind: "language" } }), true);
  assert.equal(isLanguagePracticeBuddyMeta({ name: "日语陪练", capabilities: [{ key: "language_practice" }] }), true);
  assert.equal(
    isLanguagePracticeBuddyMeta({ name: "日常对话助手", modules: [{ mode: "language", label: "口语练习" }] }),
    true
  );
  assert.equal(isLanguagePracticeBuddyMeta({ name: "摄影搭子", slogan: "每周拍一个主题", home: { kind: "practice" } }), false);
});

test("精选兜底场景按水平和语言提供完整双语剧本", () => {
  for (const level of ["beginner", "intermediate", "advanced"]) {
    const scenes = fallbackTheaterScenes("en-US", level);
    assert.equal(scenes.length, 3);
    for (const scene of scenes) {
      assert.equal(validateTheaterScene(scene), true);
      assert.equal(scene.language, "en-US");
      assert.equal(scene.level, level);
      assert.equal(scene.characters.length, 2);
      const userBeats = scene.beats.filter((beat) => beat.type === "user");
      assert.ok(userBeats.length >= 2);
      assert.ok(scene.beats.some((beat) => beat.type === "exchange"));
      for (const beat of userBeats) {
        assert.ok(beat.prompt_text && beat.prompt_translation);
        assert.ok(beat.reference_answers.length >= 2);
        for (const ref of beat.reference_answers) {
          assert.ok(ref.text && ref.translation);
        }
      }
    }
  }
  for (const language of ["zh-CN", "ja-JP", "ko-KR", "fr-FR", "es-ES"]) {
    const scenes = fallbackTheaterScenes(language, "beginner");
    assert.ok(scenes.length >= 1);
    assert.equal(validateTheaterScene(scenes[0]), true);
    assert.equal(scenes[0].language, language);
  }
});

test("不完整或缺少忠实译文的场景会被判为无效", () => {
  const scene = sanitizeTheaterScene(fallbackTheaterScenes("en-US", "beginner")[0], { language: "en-US", level: "beginner" });
  assert.equal(validateTheaterScene(scene), true);

  const broken = {
    ...scene,
    beats: scene.beats.map((beat) => (beat.type === "exchange" ? { ...beat, lines: [] } : beat)),
  };
  assert.equal(validateTheaterScene(broken), false);

  const noTranslation = {
    ...scene,
    beats: scene.beats.map((beat) => {
      if (beat.type !== "user") return beat;
      return {
        ...beat,
        reference_answers: beat.reference_answers.map((ref) => ({ ...ref, translation: "" })),
      };
    }),
  };
  assert.equal(validateTheaterScene(noTranslation), false);

  const singleUser = {
    ...scene,
    beats: scene.beats.filter((beat) => beat.id !== "b4"),
  };
  assert.equal(validateTheaterScene(singleUser), false);
});

test("场景清洗会修正背景类型、统一角色引用并去掉空字节", () => {
  const cleaned = sanitizeTheaterScene({
    title: "  街角问路  ",
    location: "老城区街角",
    background: "unknown-place",
    props: ["路牌", { name: "路灯" }, "路牌"],
    characters: [
      { id: "a", name: "Emma", role: "本地居民", gender: "female", look: "local" },
      { id: "b", name: "Jack", role: "朋友", gender: "male", look: "friend" },
    ],
    beats: [
      {
        id: "b1",
        type: "exchange",
        lines: [
          { speaker: "Emma", text: "Excuse me, are you lost?", translation: "打扰一下，你迷路了吗？", tone: "curious" },
          { speaker: "b", text: "The station is near here.", translation: "车站在附近。", tone: "unknown" },
        ],
      },
      {
        id: "b2",
        type: "user",
        speaker: "a",
        prompt_text: "Where are you going?",
        prompt_translation: "你要去哪里？",
        meaning: "说出目的地并问路",
        reference_answers: [
          { text: "I'm looking for the station.", translation: "我在找车站。", style: "标准" },
          { text: "How do I get to the station?", translation: "去车站怎么走？", style: "自然" },
        ],
        hint: "Where is...?",
      },
      {
        id: "b3",
        type: "user",
        speaker: "b",
        prompt_text: "Do you see the bank?",
        prompt_translation: "你看到银行了吗？",
        meaning: "确认方向并道谢",
        reference_answers: [
          { text: "Yes, go straight and turn left. Thank you!", translation: "看到了，直走然后左转。谢谢！", style: "标准" },
          { text: "Straight and left at the bank, thanks.", translation: "直走，在银行左转，谢谢。", style: "自然" },
        ],
      },
    ],
  }, { language: "en-US", level: "beginner" });
  assert.equal(cleaned.title, "街角问路");
  assert.equal(cleaned.background, "street");
  assert.deepEqual(cleaned.props, ["路牌", "路灯"]);
  assert.equal(cleaned.beats[0].lines[0].speaker, "a");
  assert.equal(cleaned.beats[0].lines[1].tone, "neutral");
  assert.equal(validateTheaterScene(cleaned), true);
});

test("语义判分：参考答案原句直接通过，空白回答直接拒绝，不依赖网络", async () => {
  const scene = fallbackTheaterScenes("en-US", "beginner")[0];
  const beat = scene.beats.find((item) => item.type === "user");
  const exact = await evaluateTheaterAnswer({
    language: "en-US",
    level: "beginner",
    scene,
    beat,
    answer: beat.reference_answers[0].text,
    attempts: 1,
  });
  assert.equal(exact.correct, true);
  assert.equal(exact.meaning_ok, true);
  assert.ok(exact.feedback_zh.length > 0);

  const empty = await evaluateTheaterAnswer({
    language: "en-US",
    level: "beginner",
    scene,
    beat,
    answer: "   ",
    attempts: 1,
  });
  assert.equal(empty.correct, false);
  assert.equal(empty.source, "local");
});


test("同传实操记录可兜底编排成可演出的口语剧场场景", () => {
  const brief = {
    title: "咖啡店点单",
    description: "用户刚刚在真实生活中完成了「咖啡店点单」这段真实沟通。真实沟通过的内容：我想要一杯少冰的拿铁 → Could I get a latte with less ice?。",
    user_role: "这段真实沟通中的一方",
    goal: "在类似真实场景中自然、专业地完成这次沟通",
    custom_content: "我想要一杯少冰的拿铁；可以刷卡吗？",
    must_use: "Could I get a latte with less ice, swapped to oat milk?；Can I pay by card?",
    level: "intermediate",
    language: "en-US",
  };
  const rehearsal = {
    entries: [
      {
        source_text: "我想要一杯少冰的拿铁",
        translation: "Could I get a latte with less ice?",
        direction: "to_target",
        language: "en-US",
        native_expressions: [
          { text: "Could I get a latte with less ice, swapped to oat milk?", translation: "可以给我一杯少冰拿铁，换燕麦奶吗？", style: "自然" },
          { text: "I'd like a latte, light ice, please.", translation: "我想要一杯拿铁，少冰。", style: "礼貌" },
        ],
        reply_suggestions: [
          { text: "Sure, anything else?", translation: "好的，还需要别的吗？" },
        ],
      },
      {
        source_text: "可以刷卡吗？",
        translation: "Can I pay by card?",
        direction: "to_target",
        language: "en-US",
        native_expressions: [],
        reply_suggestions: [],
      },
    ],
  };
  const scene = buildRehearsalFallbackScene({ language: "en-US", level: "intermediate", brief, rehearsal });
  assert.ok(scene);
  assert.equal(validateTheaterScene(scene), true);
  assert.deepEqual(describeTheaterSceneIssues(scene), []);
  assert.equal(scene.beats.length, 5);
  assert.deepEqual(scene.beats.map((beat) => beat.type), ["exchange", "user", "exchange", "user", "exchange"]);
  assert.match(scene.title, /咖啡店点单/);
  const allText = JSON.stringify(scene);
  assert.match(allText, /Could I get a latte with less ice/);
  assert.match(allText, /Could I get a latte with less ice, swapped to oat milk\?/);
  assert.match(allText, /Can I pay by card\?/);
  const userBeat = scene.beats.find((beat) => beat.type === "user");
  assert.ok(userBeat.reference_answers.length >= 2);
  assert.ok(userBeat.reference_answers.every((ref) => ref.text && ref.translation));
});

test("场景结构问题会被明确指出，便于重试与兜底", () => {
  const scene = sanitizeTheaterScene({
    title: "只有两回合",
    characters: [{ id: "a", name: "Mia" }, { id: "b", name: "Ben" }],
    beats: [
      { id: "b1", type: "exchange", lines: [{ speaker: "a", text: "Hi there.", translation: "你好。" }, { speaker: "b", text: "Hello.", translation: "你好。" }] },
      { id: "b2", type: "user", speaker: "a", prompt_text: "What would you like?", prompt_translation: "你想要什么？", meaning: "说出需求", reference_answers: [{ text: "A latte.", translation: "一杯拿铁。" }] },
    ],
  }, { language: "en-US", level: "beginner" });
  const issues = describeTheaterSceneIssues(scene);
  assert.ok(issues.some((item) => /beats/.test(item) || /user 回合只有/.test(item)));
  assert.ok(issues.some((item) => /reference_answers/.test(item)));
});

test("selected translation reaches the model prompt and both scene paths without unselected turns", async () => {
  const { buildTranslationTheaterBrief, selectTranslationRehearsal } = await import("../../../shared/languageTranslate.js");
  const { generateCustomTheaterScene } = await import("./languageTheater.js");
  const history = [
    { id: "order", session_id: "session", source_text: "请给我一碗面", translation: "A bowl of noodles, please.", direction: "to_target" },
    { id: "address", session_id: "session", source_text: "黄鹂街十号", translation: "10 Oriole Street", direction: "to_target" },
    { id: "other", session_id: "other", source_text: "请稍等", translation: "Just a moment", direction: "to_target" },
  ];
  const selection = entry_ids => selectTranslationRehearsal(history, { session_id: "session", scope: "selection", entry_ids });
  assert.equal(selection([]), null);
  assert.equal(selection(["order", "other"]), null);
  assert.equal(selection(["deleted"]), null);
  assert.equal(selection(), null);
  assert.equal(selectTranslationRehearsal(history, { session_id: "session" }), null);
  assert.equal(selectTranslationRehearsal(history, { session_id: "session", scope: "whole_session" }).length, 2);
  const entries = selection(["order"]);
  const brief = buildTranslationTheaterBrief({ entries, sessionTitle: "真实场景演练" });
  const rehearsal = { entries };
  const fixture = buildRehearsalFallbackScene({ brief, rehearsal });
  for (const fail of [false, true]) {
    let prompt;
    const result = await generateCustomTheaterScene({
      brief, rehearsal, invoke: async args => {
        prompt = args.prompt;
        if (fail) throw new Error("synthetic timeout");
        return { scenes: [fixture] };
      },
    });
    assert.match(prompt, /一碗面/);
    assert.doesNotMatch(prompt, /黄鹂街|Oriole Street/);
    assert.equal(result.source, fail ? "fallback" : "ai");
    assert.doesNotMatch(JSON.stringify(result.scene), /黄鹂街|Oriole Street/);
  }
});
