import test from "node:test";
import assert from "node:assert/strict";
import { resolveBuddyModules } from "./buddyModules.js";

const parentingBuddy = {
  custom: true,
  name: "育儿搭子",
  slogan: "陪孩子一起长大",
  sections: ["今天", "协同", "资料", "画像"],
  modules: [],
};

test("育儿搭子默认带上成长曲线和成长档案", () => {
  const modules = resolveBuddyModules(parentingBuddy, null);
  assert.ok(modules.some((module) => module.type === "parenting_growth"));
  assert.ok(modules.some((module) => module.type === "parenting_archive"));
});

test("原来的健康观察清单会升级成成长档案", () => {
  const buddy = {
    ...parentingBuddy,
    modules: [{ id: "cap_health", label: "健康观察清单", type: "checklist", icon: "list-checks" }],
  };
  const modules = resolveBuddyModules(buddy, null);
  const archive = modules.find((module) => module.id === "cap_health");
  assert.equal(archive.type, "parenting_archive");
  assert.equal(archive.label, "成长档案");
  assert.equal(modules.filter((module) => module.type === "parenting_archive").length, 1);
});

test("已保存布局缺少育儿模块时会自动补齐", () => {
  const modules = resolveBuddyModules(parentingBuddy, {
    layout: {
      modules: [{ id: "pro_custom_notes", label: "笔记", type: "notes" }],
    },
  });
  assert.ok(modules.some((module) => module.type === "parenting_growth"));
  assert.ok(modules.some((module) => module.type === "parenting_archive"));
});
