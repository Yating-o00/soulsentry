import test from "node:test";
import assert from "node:assert/strict";
import { resolveBuddyModules } from "./buddyModules.js";
import { getBuddy } from "./buddies.js";

test("学习搭子默认包含今日、学习计划与番茄钟模块", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, null);
  assert.deepEqual(modules.map((item) => item.label).slice(0, 4), ["今日", "学习计划", "番茄钟", "协同"]);
  assert.equal(modules[1].type, "study_plan");
  assert.equal(modules[2].type, "study_timer");
});

test("学习搭子旧布局会自动补上学习计划与番茄钟模块", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, {
    layout: { modules: [{ id: "今日" }, { id: "协同" }, { id: "解题" }] },
  });
  assert.ok(modules.some((item) => item.type === "study_plan"));
  assert.ok(modules.some((item) => item.type === "study_timer"));
  assert.equal(modules.filter((item) => item.type === "study_plan").length, 1);
});

test("其他内置搭子不会出现学习计划或番茄钟模块", () => {
  const modules = resolveBuddyModules(getBuddy("reading"), null);
  assert.equal(modules.some((item) => ["study_plan", "study_timer"].includes(item.type)), false);
});
