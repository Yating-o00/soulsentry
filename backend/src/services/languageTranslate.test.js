import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTranslatePrompt,
  buildTranslateSystemPrompt,
  interpretRealtimeText,
  sanitizeTranslateResult,
  translateTargetText,
} from "./languageTranslate.js";

test("同声传译提示词不预设场景，带入目标语言、水平和真实沟通记录", () => {
  const prompt = buildTranslatePrompt({
    text: "我想要一杯少冰的拿铁，可以换燕麦奶吗？",
    language: "en-US",
    level: "intermediate",
    history: [
      {
        source_text: "可以刷卡吗？",
        translation: "Can I pay by card?",
        direction: "to_target",
        language: "en-US",
      },
    ],
  });
  assert.match(prompt, /英语（English）/);
  assert.match(prompt, /进阶/);
  assert.match(prompt, /少冰的拿铁/);
  assert.match(prompt, /Can I pay by card\?/);
  assert.match(prompt, /"scene_title"/);
  assert.match(prompt, /"native_expressions"/);
  assert.match(prompt, /"reply_suggestions"/);
  assert.match(prompt, /"direction"/);
  assert.match(prompt, /to_target\|to_native/);
  assert.match(prompt, /native/);
  assert.match(prompt, /地道/);
  assert.doesNotMatch(prompt, /当前场景：/);
});

test("系统提示词强调不预设场景的同声传译、native 表达与只输出 JSON", () => {
  const systemPrompt = buildTranslateSystemPrompt({ language: "ja-JP" });
  assert.match(systemPrompt, /同声传译/);
  assert.match(systemPrompt, /没有预先设定场景/);
  assert.match(systemPrompt, /native/);
  assert.match(systemPrompt, /日语/);
  assert.match(systemPrompt, /严格 JSON/);
});

test("空文本直接校验失败，不触达模型", async () => {
  await assert.rejects(
    () => interpretRealtimeText({ text: "   ", language: "en-US" }),
    (error) => error.status === 400
  );
});

test("同传结果清洗与目标语言句子提取在服务层同样可用", () => {
  const result = sanitizeTranslateResult({
    scene_title: "街头问路",
    source_text: "Where is the station?",
    translation: "车站在哪里？",
    direction: "to_native",
    native_expressions: [
      { text: "Could you tell me where the station is?", translation: "能告诉我车站在哪里吗？", style: "礼貌" },
    ],
    tips: ["加 could you 更礼貌"],
    reply_suggestions: [
      { text: "It's just around the corner.", translation: "就在拐角处。", note: "继续问方向" },
    ],
  }, { text: "Where is the station?", language: "en-US" });
  assert.equal(result.direction, "to_native");
  assert.equal(result.scene_title, "街头问路");
  assert.equal(result.native_expressions.length, 1);
  assert.equal(translateTargetText(result), "Where is the station?");
  assert.equal(result.reply_suggestions[0].translation, "就在拐角处。");
});
