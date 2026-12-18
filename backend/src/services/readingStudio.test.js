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
  book_profiles: {
    人类简史: {
      author: "尤瓦尔·赫拉利",
      category: "历史",
      summary: "从认知革命、农业革命、人类的融合统一到科学革命，讨论智人如何靠共同相信的故事协作，也反思进步的代价。",
      themes: ["认知革命", "想象秩序", "农业革命"],
      key_ideas: [{ title: "想象秩序", detail: "陌生人能大规模协作，是因为共享同一套虚构故事。" }],
    },
  },
  notes: [
    { book: "人类简史", kind: "thought", text: "想象秩序这个概念让我想到公司的故事" },
    { book: "人类简史", kind: "excerpt", quote: "想象的秩序塑造了我们的欲望", comments: [{ role: "user", text: "消费也像在参与故事" }] },
  ],
};

test("摘抄回应提示词带入书、摘抄、图书馆资料与读者档案，并要求基于真实内容回应", () => {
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
  assert.match(prompt, /作者：尤瓦尔·赫拉利/);
  assert.match(prompt, /想象秩序/);
  assert.match(prompt, /阅读偏好：社科历史/);
  assert.match(prompt, /评论：消费也像在参与故事/);
  assert.match(prompt, /品牌故事/);
  assert.match(prompt, /不要写放到任何书上都能成立的套话/);
  assert.match(prompt, /绝不编造原文引文、页码、情节、人物或作者原话/);
  assert.match(prompt, /只输出严格 JSON：\{"reply"/);
});

test("笔记回顾提示词包含原笔记、历史评论与书的真实资料，并要求给出新角度", () => {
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
  assert.match(prompt, /作者：尤瓦尔·赫拉利/);
  assert.match(prompt, /新的角度/);
  assert.match(prompt, /不要写放到任何书上都能成立的套话/);
  assert.match(prompt, /只输出严格 JSON/);
});

test("书籍详情提示词要求基于真实了解、不确定时如实说明", () => {
  const prompt = buildBookProfilePrompt({ state, answers: {}, book: "人类简史" });
  assert.match(prompt, /《人类简史》/);
  assert.match(prompt, /想象的秩序塑造了我们的欲望/);
  assert.match(prompt, /基于你对这本书的真实了解/);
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

test("写想法回应提示词要求结合书的实际内容、知识储备与读者轨迹", () => {
  const prompt = buildThoughtPrompt({
    state,
    answers: { genre: "社科历史" },
    book: "人类简史",
    thought: "语言让陌生人之间可以协作，但前提是相信同一个故事。",
  });
  assert.match(prompt, /《人类简史》/);
  assert.match(prompt, /语言让陌生人之间可以协作/);
  assert.match(prompt, /作者：尤瓦尔·赫拉利/);
  assert.match(prompt, /核心线索：想象秩序/);
  assert.match(prompt, /读者在《人类简史》留下的其他笔记/);
  assert.match(prompt, /阅读偏好：社科历史/);
  assert.match(prompt, /不要写放到任何书上都能成立的套话/);
  assert.match(prompt, /更广的知识储备/);
  assert.match(prompt, /绝不编造原文引文、页码、情节、人物或作者原话/);
  assert.match(prompt, /只输出严格 JSON：\{"reply"/);
});

test("图书馆没有这本书的资料时，提示词要求坦诚说明不确定而不编造", () => {
  const prompt = buildThoughtPrompt({
    state: { current_book: "一本冷门的书" },
    answers: {},
    book: "一本冷门的书",
    thought: "读到这里我觉得作者的论证有点跳跃。",
  });
  assert.match(prompt, /图书馆里还没有《一本冷门的书》的资料/);
  assert.match(prompt, /如果不确定书名或作者，坦诚说明，绝不编造/);
});
