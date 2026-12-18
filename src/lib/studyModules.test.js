import test from "node:test";
import assert from "node:assert/strict";
import { moduleCatalogFor, resolveBuddyModules } from "./buddyModules.js";
import { getBuddy } from "./buddies.js";

test("学习搭子默认隐藏学习计划模块，保留番茄钟", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, null);
  assert.equal(modules.some((item) => item.type === "study_plan" || item.label === "学习计划"), false);
  assert.ok(modules.some((item) => item.type === "study_timer"));
  assert.deepEqual(modules.map((item) => item.label).slice(0, 3), ["今日", "番茄钟", "协同"]);
  assert.equal(moduleCatalogFor(buddy).some((item) => item.type === "study_plan"), false);
});

test("学习搭子旧布局里的学习计划入口会被隐藏，并自动补上番茄钟", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, {
    layout: {
      modules: [
        { id: "今日" },
        { id: "协同" },
        { id: "解题" },
        { id: "学习计划" },
        { id: "study_plan", label: "学习计划", type: "study_plan", icon: "calendar-days" },
      ],
      archived: [{ id: "学习计划", label: "学习计划", type: "study_plan" }],
    },
  });
  assert.equal(modules.some((item) => item.type === "study_plan" || item.label === "学习计划"), false);
  assert.ok(modules.some((item) => item.type === "study_timer"));
  assert.equal(modules.filter((item) => item.type === "study_timer").length, 1);
});

test("其他内置搭子不会出现学习计划或番茄钟模块", () => {
  const modules = resolveBuddyModules(getBuddy("reading"), null);
  assert.equal(modules.some((item) => ["study_plan", "study_timer"].includes(item.type)), false);
});
