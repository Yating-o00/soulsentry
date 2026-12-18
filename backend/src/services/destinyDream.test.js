import test from "node:test";
import assert from "node:assert/strict";
import { analyzeDream, summarizeDreamForPrompt } from "./destinyDream.js";

test("从梦境文本识别水、蛇、牙齿脱落等常见象征", () => {
  const analysis = analyzeDream({
    dream: "梦见下大雨，河水变浑，然后被一条蛇追，牙齿也掉了，很害怕，最后惊醒。",
    recurring: true
  });
  const labels = analysis.symbols.map((symbol) => symbol.label);
  assert.ok(labels.includes("水"));
  assert.ok(labels.includes("蛇"));
  assert.ok(labels.includes("牙齿脱落"));
  assert.equal(analysis.emotion.key, "fear");
  assert.equal(analysis.tone.key, "distress");
  assert.ok(analysis.safety_notes.some((note) => note.includes("反复")));
});

test("梦到死亡与血时明确说明是象征，不是现实预兆", () => {
  const analysis = analyzeDream({ dream: "梦见亲人去世，还在葬礼上看到血。" });
  assert.ok(analysis.symbols.some((symbol) => symbol.key === "death"));
  assert.ok(analysis.symbols.some((symbol) => symbol.key === "blood"));
  assert.ok(analysis.safety_notes.some((note) => note.includes("死亡")));
  assert.ok(analysis.safety_notes.some((note) => note.includes("血")));
  assert.ok(!/会死|必将|一定会/.test(analysis.traditional_summary));
});

test("没有命中常见象征时仍给出情绪与自省线索", () => {
  const analysis = analyzeDream({ dream: "梦见一个说不上来的画面，醒来有点困惑。", mood: "困惑" });
  assert.equal(analysis.symbols.length, 0);
  assert.equal(analysis.emotion.key, "confusion");
  assert.ok(analysis.reflection_questions.length >= 3);
  assert.ok(analysis.traditional_summary.includes("没有识别到"));
});

test("用户自评情绪在文本没有命中时作为补充", () => {
  const analysis = analyzeDream({ dream: "一片空白，只有一种说不出的感觉。", mood: "焦虑" });
  assert.equal(analysis.emotion.key, "anxiety");
  assert.equal(analysis.emotion.from_mood, true);
});

test("梦境摘要包含情绪、氛围、象征与是否反复，供解读 Agent 使用", () => {
  const analysis = analyzeDream({ dream: "梦见在海里游泳，水很清。", mood: "平静" });
  const summary = summarizeDreamForPrompt(analysis);
  assert.match(summary, /海/);
  assert.match(summary, /水/);
  assert.match(summary, /情绪/);
  assert.match(summary, /是否反复/);
});
