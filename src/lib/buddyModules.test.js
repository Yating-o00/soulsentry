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

test("家庭健康搭子把功能固定放到目录栏", () => {
  const modules = resolveBuddyModules(familyDoctorBuddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "健康档案", "轻护理", "轻问诊", "用药管理", "报告评估", "中医问诊"]);
  assert.deepEqual(modules.map((module) => module.type), [
    "chat", "family_health_records", "family_health_care", "family_health_consult",
    "family_health_medication", "family_health_report", "family_health_tcm",
  ]);
  assert.ok(modules.every((module) => module.locked));
  assert.equal(modules.some((module) => module.type === "family_doctor"), false);
});

test("旧的健康档案或家庭医生模块会升级成完整家庭健康目录", () => {
  const buddy = {
    ...familyDoctorBuddy,
    modules: [{ id: "cap_health_archive", label: "健康档案", type: "checklist", icon: "list-checks" }],
  };
  const modules = resolveBuddyModules(buddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "健康档案", "轻护理", "轻问诊", "用药管理", "报告评估", "中医问诊"]);
  const saved = resolveBuddyModules(familyDoctorBuddy, {
    layout: { modules: [{ id: "family_doctor", label: "家庭医生", type: "family_doctor" }, { id: "协同" }] },
  });
  assert.equal(saved.length, 7);
  assert.equal(saved[6].label, "中医问诊");
});

const destinyBuddy = {
  custom: true,
  name: "命理搭子",
  slogan: "紫微八字奇门，陪你把问题看明白",
  abilities: ["紫微排盘", "八字十神", "奇门问事"],
  sections: ["今天", "协同", "资料", "画像"],
  modules: [],
};

test("万象与解梦不再作为命理顶层模块，而是并入问事", () => {
  const modules = resolveBuddyModules(destinyBuddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "命盘", "问事", "协同", "问答中心", "记录"]);
  assert.deepEqual(modules.filter((module) => module.type === "destiny").map((module) => module.view), ["auspicious", "chart", "ask", "knowledge", "history"]);
  assert.ok(modules.every((module) => !["destiny_change", "destiny_dream", "change", "dream"].includes(module.id)));
});

test("旧版命理布局无法识别时回到六项默认", () => {
  const buddy = {
    ...destinyBuddy,
    modules: [{ id: "cap_destiny", label: "排盘", type: "checklist", icon: "list-checks" }],
  };
  const modules = resolveBuddyModules(buddy, {
    layout: { modules: [{ id: "今天" }, { id: "资料" }, { id: "画像" }] },
  });
  assert.deepEqual(modules.map((module) => module.label), ["今日", "命盘", "问事", "协同", "问答中心", "记录"]);
});

test("旧布局里残留的万象/解梦顶层模块会被丢弃", () => {
  const modules = resolveBuddyModules(destinyBuddy, {
    layout: {
      modules: [
        { id: "destiny_chart" },
        { id: "destiny_ask" },
        { id: "collab" },
        { id: "destiny_change" },
        { id: "destiny_dream" },
      ],
    },
  });
  assert.deepEqual(modules.map((module) => module.id), ["destiny_chart", "destiny_ask", "collab"]);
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

test("已有家庭医生/体检报告板块时也会升级成固定家庭健康目录", () => {
  const modules = resolveBuddyModules({
    custom: true,
    name: "健康搭子",
    slogan: "帮家人看体检",
    sections: ["今天", "协同", "体检报告"],
  }, null);
  assert.deepEqual(modules.map((module) => module.label), ["今日", "健康档案", "轻护理", "轻问诊", "用药管理", "报告评估", "中医问诊"]);
});


test("内置心理搭子已下线，不再出现在搭子货架", () => {
  assert.equal(getBuddy("psychology"), null);
});


test("自建心理搭子会自动补上心理测试、自我照见与倾诉回应", () => {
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
    ["今日", "心理测试", "自我照见", "倾诉与回应"]
  );
});

test("心理搭子的协同固定最后，倾诉与回应紧跟自我照见", () => {
  const buddy = {
    id: "custom_psych_order",
    custom: true,
    name: "心理搭子",
    slogan: "陪我整理情绪",
    abilities: ["心理测试", "倾诉与回应"],
    sections: ["今天", "心理测试", "自我照见", "倾诉与回应", "资料", "画像", "协同"],
    modules: [],
  };
  const defaults = resolveBuddyModules(buddy, null);
  assert.equal(defaults[defaults.length - 1].label, "协同");
  assert.equal(
    defaults.findIndex((module) => module.label === "倾诉与回应"),
    defaults.findIndex((module) => module.label === "自我照见") + 1
  );

  const saved = resolveBuddyModules(buddy, {
    layout: {
      modules: [
        { id: "协同" },
        { id: "今天" },
        { id: "倾诉与回应" },
        { id: "资料" },
        { id: "心理测试" },
        { id: "自我照见" },
      ],
    },
  });
  assert.equal(saved[saved.length - 1].label, "协同");
  assert.equal(
    saved.findIndex((module) => module.label === "倾诉与回应"),
    saved.findIndex((module) => module.label === "自我照见") + 1
  );
});

test("教陪搭子暂不进入内置搭子货架", () => {
  assert.equal(getBuddy("tutor"), null);
});

const tutorBuddy = {
  id: "tutor",
  custom: true,
  name: "教陪搭子",
  slogan: "提升主动性与时间观念，陪孩子把作业做完",
  abilities: ["作业检查", "计时打卡", "课后互动"],
  sections: ["今日", "作业", "答疑", "互动", "积分"],
  modules: [],
};

test("教陪搭子去掉今日，作业排在目标后面，积分显示为成长", () => {
  const modules = resolveBuddyModules(tutorBuddy, null);
  assert.deepEqual(modules.map((module) => module.label), ["目标", "作业", "思辨", "社团", "答疑", "互动", "成长"]);
  assert.deepEqual(modules.filter((module) => module.type.startsWith("tutor_")).map((module) => module.type), [
    "tutor_goal", "tutor_homework", "tutor_mind", "tutor_clubs", "tutor_qa", "tutor_growth", "tutor_points",
  ]);
  assert.ok(modules.every((module) => module.type !== "tutor_today"));
});

test("已保存的教陪布局会补上缺失的新模块，并保留原有顺序", () => {
  const modules = resolveBuddyModules(tutorBuddy, { layout: { modules: [{ id: "今日" }, { id: "积分" }, { id: "作业" }, { id: "答疑" }] } });
  const labels = modules.map((module) => module.label);
  assert.ok(labels.includes("目标"));
  assert.ok(labels.includes("思辨"));
  assert.ok(labels.includes("社团"));
  assert.ok(labels.includes("成长"));
  assert.ok(!labels.includes("今日"));
  assert.ok(labels.indexOf("作业") < labels.indexOf("答疑"));
});

test("厨房搭子使用固定目录：今日、菜谱、每周菜单、实时跟做、食材配比、心得广场、创意发明、商家后厨", () => {
  const buddy = {
    custom: true,
    name: "厨房搭子",
    slogan: "教你做菜，按现有食材给菜谱",
    abilities: ["一周菜谱", "分步骤教做菜"],
  };
  const modules = resolveBuddyModules(buddy, { layout: { modules: [{ id: "今天" }, { id: "协同" }] } });
  assert.deepEqual(modules.map((module) => module.label), ["今日", "菜谱", "每周菜单", "实时跟做", "食材配比", "心得广场", "创意发明", "商家后厨"]);
  assert.deepEqual(modules.map((module) => module.type), [
    "chat", "kitchen_recipes", "kitchen_weekly", "kitchen_cook", "kitchen_ratio", "kitchen_insights", "kitchen_inventions", "kitchen_merchants",
  ]);
  assert.ok(modules.every((module) => module.locked));
});
