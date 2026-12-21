import test from "node:test";
import assert from "node:assert/strict";
import { moduleCatalogFor, resolveBuddyModules } from "./buddyModules.js";
import { getBuddy } from "./buddies.js";

test("学习搭子信息栏固定为学习场景、番茄钟、解题、协同、今日", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, null);
  assert.deepEqual(modules.map((item) => item.label), ["学习场景", "番茄钟", "解题", "协同", "今日"]);
  assert.deepEqual(
    modules.map((item) => item.type),
    ["study_scene", "study_timer", "solve", "collab", "chat"]
  );
  assert.ok(modules.every((item) => item.locked));
  assert.equal(modules.some((item) => item.type === "study_plan" || item.label === "学习计划"), false);
  assert.equal(modules.some((item) => item.label === "周报" || item.label === "画像"), false);
  assert.equal(moduleCatalogFor(buddy).some((item) => item.type === "study_plan"), false);
});

test("学习搭子旧布局与收起记录不会改变固定信息栏", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, {
    layout: {
      modules: [
        { id: "今日" },
        { id: "协同" },
        { id: "解题" },
        { id: "学习计划" },
        { id: "学习场景", label: "学习场景", type: "study_scene" },
      ],
      archived: [{ id: "学习场景", label: "学习场景", type: "study_scene" }],
    },
  });
  assert.deepEqual(modules.map((item) => item.label), ["学习场景", "番茄钟", "解题", "协同", "今日"]);
});

test("其他内置搭子不会出现学习计划或番茄钟模块", () => {
  const modules = resolveBuddyModules(getBuddy("reading"), null);
  assert.equal(modules.some((item) => ["study_plan", "study_timer"].includes(item.type)), false);
});

test("学习搭子默认带有学习场景且排在第一位", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, null);
  const labels = modules.map((item) => item.label);
  assert.equal(modules[0].type, "study_scene");
  assert.equal(labels[0], "学习场景");
});

test("学习搭子今日模块仍对应陪学对话", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, {
    layout: { modules: [{ id: "学习场景" }, { id: "今日" }] },
  });
  assert.equal(modules[modules.length - 1].type, "chat");
  assert.equal(modules[modules.length - 1].label, "今日");
});

test("其他内置搭子不会出现学习场景", () => {
  assert.equal(resolveBuddyModules(getBuddy("reading"), null).some((item) => item.type === "study_scene"), false);
});
