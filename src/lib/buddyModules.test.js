import test from "node:test";
import assert from "node:assert/strict";
import { resolveBuddyModules } from "./buddyModules.js";
import { getBuddy } from "./buddies.js";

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

const familyDoctorBuddy = {
  custom: true,
  name: "家庭医生搭子",
  slogan: "全家人的健康管家",
  abilities: ["健康档案", "轻问诊", "用药管理"],
  sections: ["今天", "协同", "资料", "画像"],
  modules: [],
};

test("家庭医生搭子固定带一个家庭医生入口", () => {
  const modules = resolveBuddyModules(familyDoctorBuddy, null);
  const family = modules.filter((module) => module.type === "family_doctor");
  assert.equal(family.length, 1);
  assert.equal(family[0].locked, true);
  assert.equal(family[0].label, "家庭医生");
});

test("已有的健康档案清单会升级成家庭医生入口", () => {
  const buddy = {
    ...familyDoctorBuddy,
    modules: [{ id: "cap_health_archive", label: "健康档案", type: "checklist", icon: "list-checks" }],
  };
  const modules = resolveBuddyModules(buddy, null);
  const archive = modules.find((module) => module.id === "cap_health_archive");
  assert.equal(archive.type, "family_doctor");
  assert.equal(modules.filter((module) => module.type === "family_doctor").length, 1);
});

const destinyBuddy = {
  custom: true,
  name: "命理搭子",
  slogan: "紫微八字奇门，陪你把问题看明白",
  abilities: ["紫微排盘", "八字十神", "奇门问事"],
  sections: ["今天", "协同", "资料", "画像"],
  modules: [],
};

test("命理搭子目录默认排序为今日、命盘、问事、协同、知识库、记录", () => {
  const modules = resolveBuddyModules(destinyBuddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "命盘", "问事", "协同", "知识库", "记录"]);
  assert.deepEqual(modules.filter((module) => module.type === "destiny").map((module) => module.view), ["auspicious", "chart", "ask", "knowledge", "history"]);
  assert.equal(modules.find((module) => module.label === "协同")?.type, "collab");
  const locked = modules.filter((module) => module.locked).map((module) => module.label);
  assert.deepEqual(locked, ["命盘", "协同"]);
  assert.deepEqual(modules.filter((module) => !module.locked).map((module) => module.label), ["今日", "问事", "知识库", "记录"]);
});

test("旧版命理布局无法识别时回到六项默认", () => {
  const buddy = {
    ...destinyBuddy,
    modules: [{ id: "cap_destiny", label: "排盘", type: "checklist", icon: "list-checks" }],
  };
  const modules = resolveBuddyModules(buddy, {
    layout: { modules: [{ id: "今天" }, { id: "资料" }, { id: "画像" }] },
  });
  assert.deepEqual(modules.map((module) => module.label), ["今日", "命盘", "问事", "协同", "知识库", "记录"]);
});

test("命理搭子可以保存自己的页面模块顺序和增删", () => {
  const modules = resolveBuddyModules(destinyBuddy, {
    layout: {
      modules: [
        { id: "destiny_chart" },
        { id: "collab" },
        { id: "destiny_auspicious" },
        { id: "my_notes", label: "事项", type: "notes", icon: "sticky-note", hint: "自己加的" },
      ],
    },
  });
  assert.deepEqual(modules.map((module) => module.label), ["命盘", "协同", "今日", "事项"]);
  assert.ok(modules.every((module) => module.id !== "destiny_ask"));
});

test("普通搭子不会被塞入家庭医生或命理入口", () => {
  const modules = resolveBuddyModules({ custom: true, name: "摄影搭子", slogan: "每周拍一个主题", sections: ["今天", "协同"] }, null);
  assert.equal(modules.some((module) => module.type === "family_doctor"), false);
  assert.equal(modules.some((module) => module.type === "destiny"), false);
});

test("已有家庭医生/体检报告板块时也会升级成统一入口", () => {
  const modules = resolveBuddyModules({
    custom: true,
    name: "健康搭子",
    slogan: "帮家人看体检",
    sections: ["今天", "协同", "体检报告"],
  }, null);
  assert.equal(modules.filter((module) => module.type === "family_doctor").length, 1);
});


test("心理搭子带心理测试、心理阅读与倾诉回应三个模块", () => {
  const buddy = getBuddy("psychology");
  assert.ok(buddy);
  const modules = resolveBuddyModules(buddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "协同", "心理测试", "阅读与照见", "倾诉与回应"]);
  assert.deepEqual(
    modules.filter((module) => module.type.startsWith("psych_")).map((module) => module.type),
    ["psych_today", "psych_test", "psych_reading", "psych_listen"]
  );
});


test("自建心理搭子会自动补上心理测试、心理阅读与倾诉回应", () => {
  const buddy = {
    id: "custom_psych",
    custom: true,
    name: "心理搭子",
    slogan: "陪我整理情绪",
    abilities: ["心理测试", "倾诉与回应"],
    sections: ["今天", "协同", "资料", "画像"],
    modules: [],
  };
  const modules = resolveBuddyModules(buddy, null);
  assert.deepEqual(
    modules.filter((module) => module.type.startsWith("psych_")).map((module) => module.label),
    ["今日", "心理测试", "阅读与照见", "倾诉与回应"]
  );
});

test("教陪搭子使用作业、答疑、互动与积分模块，不混入育儿成长模块", () => {
  const buddy = getBuddy("tutor");
  const modules = resolveBuddyModules(buddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "作业", "答疑", "互动", "积分", "协同"]);
  assert.equal(modules.some((module) => module.type === "parenting_growth"), false);
  assert.equal(modules.find((module) => module.label === "作业")?.type, "tutor_homework");
});
