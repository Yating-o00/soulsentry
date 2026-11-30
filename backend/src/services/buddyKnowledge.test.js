import test from "node:test";
import assert from "node:assert/strict";
import { chunkText, rankMaterialChunks, tokenizeQuery } from "./buddyKnowledge.js";

test("长资料会切成带重叠的片段，不丢结尾", () => {
  const text = "甲".repeat(500) + "关键结论" + "乙".repeat(500);
  const chunks = chunkText(text, { size: 300, overlap: 40 });
  assert.ok(chunks.length >= 3);
  assert.ok(chunks.some((chunk) => chunk.includes("关键结论")));
  assert.ok(chunks.every((chunk) => chunk.length <= 300));
});

test("中文问题会拆成可检索的片段，英文按词保留", () => {
  const tokens = tokenizeQuery("劳动合同的经济补偿怎么计算？看看 labor contract 案例");
  assert.ok(tokens.includes("劳动"));
  assert.ok(tokens.includes("合同"));
  assert.ok(tokens.includes("经济"));
  assert.ok(tokens.includes("补偿"));
  assert.ok(tokens.includes("labor"));
  assert.ok(!tokens.includes("怎么"));
});

test("相关问题优先命中对应资料，并返回来源名称", () => {
  const materials = [
    {
      name: "劳动合同法笔记",
      text: "用人单位违法解除劳动合同，应当支付经济补偿。经济补偿按工作年限计算，每满一年支付一个月工资。",
      createdAt: "2026-11-01T00:00:00.000Z",
    },
    {
      name: "旅行清单",
      text: "出发前准备身份证、充电宝和防晒霜。",
      createdAt: "2026-11-20T00:00:00.000Z",
    },
  ];
  const result = rankMaterialChunks(materials, "违法解除劳动合同的经济补偿怎么算", { limit: 4 });
  assert.equal(result.chunks[0].name, "劳动合同法笔记");
  assert.ok(result.sources.includes("劳动合同法笔记"));
  assert.ok(result.chunks[0].text.includes("经济补偿"));
});

test("问题没有关键词命中时退回最新资料，而不是空手回答", () => {
  const materials = [
    { name: "旧资料", text: "这是一份很久以前的笔记。", createdAt: "2026-01-01T00:00:00.000Z" },
    { name: "新资料", text: "这是一份最近整理的材料。", createdAt: "2026-11-20T00:00:00.000Z" },
  ];
  const result = rankMaterialChunks(materials, "完全无关的体育新闻", { limit: 2 });
  assert.equal(result.chunks.length, 2);
  assert.ok(result.chunks.some((chunk) => chunk.name === "新资料"));
});

test("同一份资料不会占满所有上下文", () => {
  const text = Array.from({ length: 20 }, (_, index) => `第 ${index + 1} 段，劳动合同与经济补偿。`).join("");
  const materials = [
    { name: "劳动合同法", text, createdAt: "2026-11-01T00:00:00.000Z" },
    { name: "案例汇编", text: "劳动合同违法解除的案例：经济补偿按月工资计算。", createdAt: "2026-11-02T00:00:00.000Z" },
  ];
  const result = rankMaterialChunks(materials, "劳动合同 经济补偿 案例", { limit: 5 });
  const fromLaw = result.chunks.filter((chunk) => chunk.name === "劳动合同法").length;
  assert.ok(fromLaw <= 2);
  assert.ok(result.chunks.some((chunk) => chunk.name === "案例汇编"));
});
