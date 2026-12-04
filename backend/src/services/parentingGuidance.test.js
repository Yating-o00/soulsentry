import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeParentingArchiveReply,
  sanitizeParentingGuidance,
  sanitizeParentingReferences,
} from "./parentingGuidance.js";

test("育儿来源只保留权威机构链接，未知链接被丢弃", () => {
  const references = sanitizeParentingReferences([
    { title: "编造的链接", url: "https://example.com/fake" },
    { title: "WHO", url: "https://www.who.int/tools/child-growth-standards" },
    { title: "重复", url: "https://www.who.int/tools/child-growth-standards" },
  ]);
  assert.equal(references.some((item) => item.url.includes("example.com")), false);
  assert.equal(references[0].url, "https://www.who.int/tools/child-growth-standards");
  assert.ok(references.length >= 3);
});

test("成长指导会清洗食谱、急救步骤和成长关注点", () => {
  const data = sanitizeParentingGuidance({
    summary: "  孩子最近长得不错  ",
    growth: { status: "身高体重在同龄范围内", highlights: ["作息规律"], watch: ["奶量略少"] },
    weekly_recipes: [
      { day: "周一", breakfast: "鸡蛋羹", lunch: "番茄牛肉面", dinner: "小米粥", snack: "苹果", note: "少盐" },
      { day: "周二", breakfast: "" },
    ],
    nutrition: ["每天保证奶量"],
    first_aid: [{ scenario: "噎住", steps: ["立即用海姆立克法", "拨打 120"], call_emergency: true }],
    references: [{ title: "WHO", url: "https://www.who.int/tools/child-growth-standards" }],
  });
  assert.equal(data.summary, "孩子最近长得不错");
  assert.equal(data.weekly_recipes.length, 1);
  assert.equal(data.first_aid[0].call_emergency, true);
  assert.deepEqual(data.growth.highlights, ["作息规律"]);
});

test("成长档案回应只保留温暖、具体的字段", () => {
  const reply = sanitizeParentingArchiveReply({
    reply: " 他今天自己把积木搭到了第三层，你一直在旁边耐心等他自己试。 ",
    highlight: "自己搭到第三层",
    suggestion: "下次可以问他搭的是什么",
    extra: "不会返回",
  });
  assert.equal(reply.reply, "他今天自己把积木搭到了第三层，你一直在旁边耐心等他自己试。");
  assert.equal(reply.highlight, "自己搭到第三层");
  assert.equal(reply.extra, undefined);
});
