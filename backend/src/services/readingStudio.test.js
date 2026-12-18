import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBookProfilePrompt,
  buildExcerptPrompt,
  buildNoteReviewPrompt,
  buildThoughtPrompt,
  generateBookProfile,
} from "./readingStudio.js";

const state = {
  current_book: "人类简史",
  shelf_reading: ["人类简史", "置身事内"],
  reading_progress: { 人类简史: 120 },
  reading_totals: { 人类简史: 400 },
  notes: [
    { book: "人类简史", kind: "thought", text: "想象秩序这个概念让我想到公司的故事" },
    { book: "人类简史", kind: "excerpt", quote: "想象的秩序塑造了我们的欲望", comments: [{ role: "user", text: "消费也像在参与故事" }] },
  ],
};

test("摘抄回应提示词带入书、摘抄与读者档案，并要求四层回应", () => {
  const prompt = buildExcerptPrompt({
    state,
    answers: { genre: "社科历史", mins: "30 分钟" },
    book: "人类简史",
    quote: "想象的秩序塑造了我们的欲望",
    page: "52",
    thought: "这让我想到品牌故事",
  });
  assert.match(prompt, /《人类简史》/);
  assert.match(prompt, /第 52 页/);
  assert.match(prompt, /想象的秩序塑造了我们的欲望/);
  assert.match(prompt, /站在书的角度/);
  assert.match(prompt, /更高维度/);
  assert.match(prompt, /personal_link/);
  assert.match(prompt, /阅读偏好：社科历史/);
  assert.match(prompt, /最新评论「消费也像在参与故事」/);
  assert.match(prompt, /品牌故事/);
  assert.match(prompt, /绝不编造原文、页码或作者原话/);
});

test("笔记回顾提示词包含原笔记、历史评论，并要求给出新角度", () => {
  const prompt = buildNoteReviewPrompt({
    state,
    answers: {},
    note: {
      book: "人类简史",
      kind: "excerpt",
      quote: "想象的秩序塑造了我们的欲望",
      page: "52",
      reply: "当时留下的回应",
      comments: [
        { role: "user", text: "第一次评论：消费是在买身份" },
        { role: "buddy", text: "搭子回应：这个连接很有意思" },
        { role: "user", text: "再评论：其实也是在寻找归属" },
      ],
    },
  });
  assert.match(prompt, /想象的秩序塑造了我们的欲望/);
  assert.match(prompt, /第一次评论：消费是在买身份/);
  assert.match(prompt, /再评论：其实也是在寻找归属/);
  assert.match(prompt, /新的角度/);
  assert.match(prompt, /不要空泛夸奖/);
  assert.match(prompt, /只输出严格 JSON/);
});

test("书籍详情提示词要求基于可靠常识、不确定时如实说明", () => {
  const prompt = buildBookProfilePrompt({ state, answers: {}, book: "人类简史" });
  assert.match(prompt, /《人类简史》/);
  assert.match(prompt, /想象的秩序塑造了我们的欲望/);
  assert.match(prompt, /不确定的作者/);
  assert.match(prompt, /known/);
  assert.match(prompt, /不要编造具体章节、页码或原文引文/);
});

test("生成书籍详情时空书名直接报错，不进入模型调用", async () => {
  await assert.rejects(
    () => generateBookProfile({ book: "   ", state, answers: {} }),
    (error) => error.status === 400
  );
});

test("写想法回应提示词要求结合书与读者给出五层深度反馈", () => {
  const prompt = buildThoughtPrompt({
    state,
    answers: { genre: "社科历史" },
    book: "人类简史",
    thought: "语言让陌生人之间可以协作，但前提是相信同一个故事。",
  });
  assert.match(prompt, /《人类简史》/);
  assert.match(prompt, /语言让陌生人之间可以协作/);
  assert.match(prompt, /想法的回声/);
  assert.match(prompt, /书会怎样回应/);
  assert.match(prompt, /再往高处想/);
  assert.match(prompt, /personal_link/);
  assert.match(prompt, /阅读偏好：社科历史/);
  assert.match(prompt, /绝不编造原文、页码、情节或作者原话/);
});
