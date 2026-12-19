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

test("学习搭子默认带有学习场景，排在协同后面", () => {
  const buddy = getBuddy("study");
  const modules = resolveBuddyModules(buddy, null);
  const labels = modules.map((item) => item.label);
  assert.ok(modules.some((item) => item.type === "study_scene"));
  assert.ok(labels.indexOf("学习场景") > labels.indexOf("协同"));
  assert.ok(labels.indexOf("学习场景") < labels.indexOf("解题"));
});

test("学习搭子旧布局会按顺序补上学习场景与番茄钟，主动收起后不再强制出现", () => {
  const buddy = getBuddy("study");
  const saved = resolveBuddyModules(buddy, {
    layout: { modules: [{ id: "今日" }, { id: "协同" }, { id: "解题" }, { id: "画像" }] },
  });
  assert.deepEqual(saved.map((item) => item.label), ["今日", "番茄钟", "协同", "学习场景", "解题", "画像"]);

  const archived = resolveBuddyModules(buddy, {
    layout: {
      modules: [{ id: "今日" }, { id: "番茄钟" }, { id: "协同" }],
      archived: [{ id: "学习场景", label: "学习场景", type: "study_scene", icon: "armchair" }],
    },
  });
  assert.equal(archived.some((item) => item.type === "study_scene"), false);
});

test("其他内置搭子不会出现学习场景", () => {
  assert.equal(resolveBuddyModules(getBuddy("reading"), null).some((item) => item.type === "study_scene"), false);
});
