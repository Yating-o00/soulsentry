import test from "node:test";
import assert from "node:assert/strict";
import { buildMusicSlides, isMusicTeachingBuddy } from "./musicBuddy.js";

test("能识别音乐教学搭子，但不会把跑步的节奏训练误判成音乐", () => {
  assert.equal(
    isMusicTeachingBuddy({
      name: "音乐教学搭子",
      abilities: ["按乐理拆解知识点", "示范节奏练习"],
      home: { title: "今天的练习" },
    }),
    true
  );
  assert.equal(
    isMusicTeachingBuddy({
      name: "钢琴陪练",
      slogan: "每天练琴 20 分钟",
      home: { scenarios: [{ title: "认识五线谱" }] },
    }),
    true
  );
  assert.equal(
    isMusicTeachingBuddy({
      name: "跑步搭子",
      abilities: ["节奏跑训练", "配速与心率区间"],
      home: { title: "今日课表" },
    }),
    false
  );
});

test("把首页场景、清单和计划排成动画课节", () => {
  const slides = buildMusicSlides({
    scenarios: [
      { title: "认识音符", goal: "认出四分音符和八分音符", prompt: "带我认识四分音符" },
    ],
    checklist: ["跟节拍器拍手 2 分钟", "唱准 do re mi"],
    plan_lines: ["今天练 15 分钟"],
  });
  assert.equal(slides.length, 3);
  assert.equal(slides[0].title, "认识音符");
  assert.equal(slides[0].kind, "scenario");
  assert.equal(slides[1].kind, "check");
  assert.equal(slides[1].checkItem, "跟节拍器拍手 2 分钟");
  assert.equal(slides[2].prompt, "请一步一步带我完成：唱准 do re mi");
});

test("没有首页内容时给出可播放的音乐练习课节", () => {
  const slides = buildMusicSlides({});
  assert.equal(slides.length, 5);
  assert.match(slides[0].title, /热身/);
  assert.ok(slides.every((slide) => slide.prompt));
});
