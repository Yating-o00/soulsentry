import test from "node:test";
import assert from "node:assert/strict";
import { BUDDY_STORE_COPY, getBuddyStoreCopy, withBuddyStoreCopy } from "./buddyStoreCopy.js";

const EXPECTED = ["tutor", "psychology", "destiny", "family_health", "parenting"];

test("五颗专业搭子都有 Store 策展文案", () => {
  assert.deepEqual(BUDDY_STORE_COPY.map((item) => item.key), EXPECTED);
  assert.deepEqual(BUDDY_STORE_COPY.map((item) => item.names[0]), ["教陪搭子", "心理搭子", "命理搭子", "家庭健康搭子", "育儿搭子"]);
});

test("Store 文案长度适合货架卡片", () => {
  for (const copy of BUDDY_STORE_COPY) {
    assert.ok(copy.slogan.length <= 20, `${copy.key} slogan 过长`);
    assert.ok(copy.forWhom.length <= 50, `${copy.key} forWhom 过长`);
    assert.ok(copy.abilities.length >= 3 && copy.abilities.length <= 5);
    assert.ok(copy.abilities.every((item) => item.length <= 45), `${copy.key} ability 过长`);
    assert.equal(copy.actions.length, 3);
    assert.ok(copy.actions.every((item) => item.length <= 40), `${copy.key} action 过长`);
    assert.ok(copy.memory.length <= 50, `${copy.key} memory 过长`);
    assert.ok(copy.duration.length <= 40, `${copy.key} duration 过长`);
    assert.ok(copy.story.length <= 60, `${copy.key} story 过长`);
  }
});

test("文案反映当前实际能力，不承诺已下线功能", () => {
  const byName = Object.fromEntries(BUDDY_STORE_COPY.map((item) => [item.names[0], item]));
  assert.match(byName["教陪搭子"].abilities.join(" "), /番茄钟/);
  assert.match(byName["教陪搭子"].abilities.join(" "), /错题集/);
  assert.match(byName["心理搭子"].abilities.join(" "), /量表/);
  assert.match(byName["心理搭子"].abilities.join(" "), /倾诉/);
  assert.match(byName["命理搭子"].abilities.join(" "), /梅花易数/);
  assert.match(byName["命理搭子"].abilities.join(" "), /万象/);
  assert.match(byName["命理搭子"].abilities.join(" "), /解梦/);
  assert.match(byName["家庭健康搭子"].abilities.join(" "), /用药/);
  assert.match(byName["家庭健康搭子"].abilities.join(" "), /报告/);
  assert.match(byName["育儿搭子"].abilities.join(" "), /成长曲线/);
  assert.match(byName["育儿搭子"].abilities.join(" "), /急救|应急/);
  assert.doesNotMatch(byName["育儿搭子"].abilities.join(" "), /头围/);
});

test("只替换货架展示字段，保留用户搭子 id、模块与配色", () => {
  const custom = {
    id: "custom_123",
    name: "教陪搭子",
    custom: true,
    tint: ["#e8f1ee", "#4f7d70", "#356456"],
    modules: [{ id: "作业", type: "tutor_homework" }],
    slogan: "旧文案",
  };
  const next = withBuddyStoreCopy(custom);
  assert.equal(next.id, "custom_123");
  assert.equal(next.custom, true);
  assert.deepEqual(next.tint, custom.tint);
  assert.deepEqual(next.modules, custom.modules);
  assert.notEqual(next.slogan, "旧文案");
  assert.equal(next.slogan, "陪孩子把作业做完，也把世界看懂");
  assert.equal(custom.slogan, "旧文案");
});

test("普通搭子不受 Store 策展文案影响", () => {
  const buddy = { id: "study", name: "学习搭子", slogan: "拆目标、排计划" };
  assert.equal(getBuddyStoreCopy(buddy), null);
  assert.equal(withBuddyStoreCopy(buddy), buddy);
});
