import test from "node:test";
import assert from "node:assert/strict";
import {
  CAPABILITY_REGISTRY,
  buildCapabilityModules,
  buildCapabilityPrompt,
  buildCapabilityQuickActions,
  describeCapabilityDelivery,
  hasCapability,
  normalizeCapabilities,
} from "./buddyCapabilities.js";

test("能力注册表里的每项能力都有真实入口", () => {
  for (const [key, meta] of Object.entries(CAPABILITY_REGISTRY)) {
    assert.ok(meta.label, `${key} 缺 label`);
    assert.ok(meta.description, `${key} 缺 description`);
    assert.ok(meta.entry, `${key} 缺 entry`);
    assert.ok(Array.isArray(meta.keywords), `${key} 缺 keywords`);
  }
});

test("基础能力始终存在，并从文案推导记账与打卡", () => {
  const capabilities = normalizeCapabilities([], {
    text: "帮我识别手写账单，每天记账并打卡",
  });
  const keys = capabilities.map((item) => item.key);
  assert.ok(keys.includes("chat"));
  assert.ok(keys.includes("materials"));
  assert.ok(keys.includes("ledger_import"));
  assert.ok(keys.includes("checkin"));
});

test("已有明确能力时不再按关键词追加，尊重用户调整", () => {
  const capabilities = normalizeCapabilities([{ key: "web_research" }], {
    text: "每天记账打卡，手写账单也要识别",
  });
  const keys = capabilities.map((item) => item.key).sort();
  assert.deepEqual(keys, ["chat", "materials", "web_research"]);
});

test("未知能力被忽略，已知能力的配置保留", () => {
  const capabilities = normalizeCapabilities([
    { key: "do_everything", label: "全能" },
    { key: "tracker", label: "支出", config: { metric: "支出", unit: "元", aggregate: "sum" } },
  ]);
  assert.ok(!capabilities.some((item) => item.key === "do_everything"));
  const tracker = capabilities.find((item) => item.key === "tracker");
  assert.equal(tracker.config.metric, "支出");
  assert.equal(tracker.config.unit, "元");
  assert.equal(tracker.config.aggregate, "sum");
});

test("清单没有显式条目时用计划兜底，但不把占位符露给用户", () => {
  const capabilities = normalizeCapabilities([{ key: "checklist" }], {
    context: { planLines: ["按「{time}」的节奏来", "先完成「{goal}」的第一步"] },
  });
  const modules = buildCapabilityModules(capabilities, { name: "学习搭子" });
  const checklist = modules.find((item) => item.id === "cap_checklist");
  assert.equal(checklist.items.length, 2);
  assert.ok(checklist.items.every((item) => !item.includes("{")));
  assert.match(checklist.items[0], /待定/);
});

test("清单/追踪/笔记/联网/方案能力会生成真实模块", () => {
  const capabilities = normalizeCapabilities([
    { key: "checklist", config: { items: ["备份照片", "关闭水阀"] } },
    { key: "tracker", config: { metric: "支出", unit: "元" } },
    { key: "notes" },
    { key: "web_research", config: { instructions: "查当地维修报价" } },
    { key: "guide_generation", config: { instructions: "生成搬家步骤" } },
  ]);
  const modules = buildCapabilityModules(capabilities, { name: "搬家搭子" });
  assert.deepEqual(
    modules.map((item) => item.id).sort(),
    ["cap_checklist", "cap_guide", "cap_notes", "cap_research", "cap_tracker"]
  );
  const checklist = modules.find((item) => item.id === "cap_checklist");
  assert.deepEqual(checklist.items, ["备份照片", "关闭水阀"]);
  const research = modules.find((item) => item.id === "cap_research");
  assert.equal(research.type, "assistant");
  assert.equal(research.web_research, true);
  const guide = modules.find((item) => item.id === "cap_guide");
  assert.equal(guide.web_research, false);
  assert.match(guide.instructions, /生成搬家步骤/);
});

test("账单、打卡、拍照和提醒能力都有一键入口", () => {
  const capabilities = normalizeCapabilities([
    { key: "ledger_import" },
    { key: "checkin", config: { title: "每日记账" } },
    { key: "image_input" },
    { key: "reminder" },
  ]);
  const actions = buildCapabilityQuickActions(capabilities);
  const labels = actions.map((item) => item.label);
  assert.ok(labels.includes("识别账单"));
  assert.ok(labels.includes("今日打卡"));
  assert.ok(labels.includes("拍照识别"));
  assert.ok(labels.includes("设个提醒"));
  // 账单/拍照入口点开后直接选图，而不是只发一句「我发一张照片」
  assert.equal(actions.find((item) => item.label === "识别账单").attach, true);
  assert.equal(actions.find((item) => item.label === "拍照识别").attach, true);
  assert.equal(actions.find((item) => item.label === "今日打卡").attach, undefined);
  const checkin = capabilities.find((item) => item.key === "checkin");
  assert.equal(checkin.config.title, "每日记账");
});

test("每条能力/动作都能对应到能力入口或专业对话", () => {
  const capabilities = normalizeCapabilities([{ key: "ledger_import" }, { key: "checkin" }]);
  const delivery = describeCapabilityDelivery(
    ["识别手写记账单并生成账单", "先听你说完，再一起拆解"],
    ["每天提醒我记账"],
    capabilities
  );
  const ledger = delivery.find((item) => item.text.includes("识别手写"));
  assert.equal(ledger.delivery, "capability");
  assert.ok(ledger.capabilities.includes("ledger_import"));
  const smallTalk = delivery.find((item) => item.text.includes("先听你说完"));
  assert.equal(smallTalk.delivery, "chat");
  assert.deepEqual(smallTalk.capabilities, ["chat"]);
  const reminder = delivery.find((item) => item.text.includes("每天提醒"));
  assert.equal(reminder.delivery, "capability");
  assert.ok(reminder.capabilities.includes("checkin"));
});

test("设计提示词列出完整能力清单并禁止清单外承诺", () => {
  const prompt = buildCapabilityPrompt();
  for (const key of Object.keys(CAPABILITY_REGISTRY)) {
    assert.match(prompt, new RegExp(key));
  }
  assert.match(prompt, /不能承诺清单之外的功能/);
  assert.match(prompt, /capabilities 必须从上面的 key 中选 2-5 个/);
});

test("hasCapability 同时接受字符串和对象形态", () => {
  assert.equal(hasCapability({ capabilities: ["checkin"] }, "checkin"), true);
  assert.equal(hasCapability({ capabilities: [{ key: "ledger_import" }] }, "ledger_import"), true);
  assert.equal(hasCapability({ capabilities: [{ key: "ledger_import" }] }, "checkin"), false);
  assert.equal(hasCapability({}, "checkin"), false);
});
