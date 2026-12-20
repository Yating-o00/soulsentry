import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCustomBuddyPrompt,
  buildFallbackCustomBuddy,
  getCustomBuddy,
  hydrateCustomBuddy,
  sanitizeCustomBuddy,
} from "./customBuddies.js";

test("自定义搭子默认带「资料」板块，便于上传专属资料", () => {
  const buddy = sanitizeCustomBuddy({ name: "摄影" }, { description: "一个摄影搭子" });
  assert.deepEqual(buddy.sections, ["今天", "协同", "资料", "画像"]);
});

test("AI 不可用时的兜底名称从描述里提取领域词", () => {
  assert.equal(
    buildFallbackCustomBuddy("我想要一个每天提醒我喝水的健康搭子，不催我").name,
    "喝水搭子"
  );
  assert.equal(
    buildFallbackCustomBuddy("我想要一个摄影搭子，每周拍一个主题").name,
    "摄影搭子"
  );
});

test("只读取属于当前账号的自定义搭子配置", () => {
  const extra = {
    custom_buddies: {
      custom_1: { id: "custom_1", name: "摄影搭子" },
    },
  };
  assert.equal(getCustomBuddy(extra, "custom_1")?.name, "摄影搭子");
  assert.equal(getCustomBuddy(extra, "study"), null);
});

test("自定义搭子保留专业能力，厨房兜底也按领域设计", () => {
  const buddy = sanitizeCustomBuddy({
    name: "厨房搭子",
    abilities: ["按健康目标规划一周菜单", "根据现有食材给菜谱", "分步骤教做菜"],
  });
  assert.equal(buddy.abilities.length, 3);

  const kitchen = buildFallbackCustomBuddy("我想要一个厨房搭子，教我用手头食材做菜");
  assert.equal(kitchen.name, "厨房搭子");
  assert.ok(kitchen.abilities.some((item) => item.includes("菜单")));
  assert.ok(kitchen.quickAsks.some((item) => item.includes("冰箱")));
});

test("设计提示词要求领域能力，并吸收上传的参考资料", () => {
  const built = buildCustomBuddyPrompt({
    description: "厨房搭子，帮我规划健康饮食并教我做法",
    materialContext: "【我的菜谱笔记】少油少盐，先备菜再开火",
  });
  assert.match(built.prompt, /"abilities"/);
  assert.match(built.prompt, /真实工作流/);
  assert.match(built.prompt, /我的菜谱笔记/);
  assert.match(built.systemPrompt, /不要套用/);
  assert.match(built.prompt, /"capabilities"/);
  assert.match(built.systemPrompt, /可执行能力清单/);
});

test("记账搭子的能力会落成账单入口、数值模块和每日打卡", () => {
  const buddy = sanitizeCustomBuddy(
    {
      name: "记账搭子",
      abilities: ["识别手写记账单并生成可核对的账单", "每月统计支出变化"],
      actions: ["每天提醒我记账，月底一起复盘"],
      home: {
        quick_actions: [
          { label: "记一笔", prompt: "我想记一笔今天的开销" },
        ],
      },
    },
    { description: "我想要一个能看手写账单、帮我记账的搭子" }
  );
  const keys = buddy.capabilities.map((item) => item.key);
  assert.ok(keys.includes("ledger_import"));
  assert.ok(keys.includes("checkin"));
  assert.ok(keys.includes("tracker"));
  assert.ok(buddy.modules.some((module) => module.type === "tracker"));
  assert.ok(buddy.home.quick_actions.some((action) => action.label === "识别账单"));
  assert.equal(buddy.home.quick_actions.find((action) => action.label === "识别账单").attach, true);
  assert.ok(buddy.home.quick_actions.some((action) => action.label === "今日打卡"));
  // 每条专业能力和陪伴动作都要标明由哪个能力或专业对话承接
  assert.equal(buddy.ability_delivery.length, buddy.abilities.length + buddy.actions.length);
  assert.ok(buddy.ability_delivery.every((item) => item.capabilities.length > 0));
  const ledger = buddy.ability_delivery.find((item) => item.text.includes("识别手写"));
  assert.ok(ledger.capabilities.includes("ledger_import"));
});

test("AI 生成的能力配置会原样落进模块和首页入口", () => {
  const buddy = sanitizeCustomBuddy(
    {
      name: "搬家搭子",
      abilities: ["把搬家流程拆成可勾选的清单", "联网比较搬家公司报价"],
      actions: ["每天提醒我推进搬家进度"],
      capabilities: [
        {
          key: "checklist",
          label: "搬家清单",
          description: "从约车到复原逐项核对",
          config: { items: ["预约电梯", "打包厨房", "确认新家网络"] },
        },
        {
          key: "web_research",
          label: "搬家公司比价",
          description: "联网查本地报价和口碑",
          config: { instructions: "查本地搬家公司的报价、口碑和额外收费项" },
        },
        {
          key: "checkin",
          label: "搬家打卡",
          description: "每天推进一件搬家的事",
          config: { title: "每日搬家进度" },
        },
      ],
      home: { kind: "checklist", title: "今天搬什么" },
    },
    { description: "帮我规划搬家并每天推进" }
  );
  const checklist = buddy.modules.find((module) => module.id === "cap_checklist");
  assert.equal(checklist.label, "搬家清单");
  assert.deepEqual(checklist.items, ["预约电梯", "打包厨房", "确认新家网络"]);
  const research = buddy.modules.find((module) => module.id === "cap_research");
  assert.match(research.instructions, /本地搬家公司/);
  assert.equal(
    buddy.capabilities.find((item) => item.key === "checkin").config.title,
    "每日搬家进度"
  );
  assert.ok(buddy.home.quick_actions.some((action) => action.label === "今日打卡"));
  assert.ok(!buddy.home.quick_actions.some((action) => action.label === "识别账单"));
});

test("旧搭子读取时补上能力入口，重复的账单按钮只保留可直接选图的版本", () => {
  const buddy = hydrateCustomBuddy({
    id: "custom_old",
    name: "记账搭子",
    abilities: ["识别手写记账单并生成账单"],
    actions: ["先听你说完再给建议"],
    home: {
      kind: "practice",
      title: "今天记什么",
      quick_actions: [
        { label: "识别账单", prompt: "帮我看看这张账单" },
      ],
    },
  });
  const ledgerActions = buddy.home.quick_actions.filter((item) => item.label === "识别账单");
  assert.equal(ledgerActions.length, 1);
  assert.equal(ledgerActions[0].attach, true);
  assert.ok(buddy.capabilities.some((item) => item.key === "ledger_import"));
});

test("自定义搭子的能力模块可被页面布局直接接入", () => {
  const buddy = sanitizeCustomBuddy({
    name: "搬家搭子",
    abilities: ["把搬家流程拆成可勾选的清单", "记录每次花销"],
    capabilities: [
      { key: "checklist", config: { items: ["确认搬家公司", "打包厨房"] } },
      { key: "tracker", config: { metric: "花费", unit: "元", aggregate: "sum" } },
    ],
  });
  assert.deepEqual(
    buddy.modules.map((module) => module.id).sort(),
    ["cap_checklist", "cap_tracker"]
  );
  const checklist = buddy.modules.find((module) => module.id === "cap_checklist");
  assert.deepEqual(checklist.items, ["确认搬家公司", "打包厨房"]);
});

test("论文搭子读取时补齐论文修改与文献检索默认功能", () => {
  const buddy = hydrateCustomBuddy({
    id: "custom_paper",
    name: "论文搭子",
    slogan: "陪你把论文写出来",
  });
  const revision = buddy.modules.find((module) => module.id === "paper_revision");
  const search = buddy.modules.find((module) => module.id === "paper_literature_search");
  assert.equal(revision?.mode, "paper");
  assert.equal(revision?.label, "论文修改");
  assert.equal(search?.mode, "guide");
  assert.equal(search?.label, "文献检索");

  const photo = hydrateCustomBuddy({ id: "custom_photo", name: "摄影搭子" });
  assert.equal(photo.modules.some((module) => module.id === "paper_revision"), false);
  assert.equal(photo.modules.some((module) => module.id === "paper_literature_search"), false);
});

test("论文搭子已有的论文修改功能会被保留，不重复补默认模块", () => {
  const buddy = hydrateCustomBuddy({
    id: "custom_paper_existing",
    name: "论文搭子",
    modules: [
      {
        id: "ft_paper",
        label: "修改论文",
        type: "assistant",
        mode: "paper",
        icon: "book-open",
        instructions: "逐句对照文献修改论文",
      },
      {
        id: "ft_search",
        label: "文献检索",
        type: "assistant",
        mode: "guide",
        icon: "book-open",
        instructions: "根据论文句子检索相关学术文献",
      },
    ],
  });
  assert.ok(buddy.modules.some((module) => module.id === "ft_paper"));
  assert.ok(buddy.modules.some((module) => module.id === "ft_search"));
  assert.equal(buddy.modules.some((module) => module.id === "paper_revision"), false);
  assert.equal(buddy.modules.some((module) => module.id === "paper_literature_search"), false);
});
