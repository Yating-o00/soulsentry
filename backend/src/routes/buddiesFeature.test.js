import test from "node:test";
import assert from "node:assert/strict";
import { buildFeatureDegradedPayload, sanitizeFeatureArtifact } from "./buddies.js";

test("智能功能结果保留案例详情、来源、可点击按钮和步骤完成状态", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "劳动合同违法解除案例",
    layout: "list",
    cards: [
      {
        title: "张某诉某公司案",
        kind: "案例",
        status: "现行有效",
        body: "公司违法解除，被判支付赔偿金。",
        detail: "案号：（2025）京01民终123号；法院：北京市第一中级人民法院；裁判要旨：……",
        source: "中国裁判文书网",
        source_url: "https://wenshu.court.gov.cn/example",
      },
    ],
    steps: [
      {
        title: "核对案号",
        detail: "确认案号与法院",
        done: true,
        action: { label: "核验来源", type: "verify", prompt: "核验这两个案例的来源链接是否可打开" },
      },
      {
        title: "整理事实",
        detail: "按时间线整理",
        action: { label: "查看原文", type: "open_source", url: "https://wenshu.court.gov.cn/example" },
      },
    ],
    actions: [
      { label: "展开案例", prompt: "展开第一个案例的裁判要旨和事实" },
    ],
    tips: ["仅做资料整理，不替代律师意见"],
  });
  assert.equal(artifact.layout, "list");
  assert.equal(artifact.cards[0].kind, "案例");
  assert.equal(artifact.cards[0].status, "现行有效");
  assert.equal(artifact.cards[0].detail.includes("裁判要旨"), true);
  assert.equal(artifact.cards[0].source, "中国裁判文书网");
  assert.equal(artifact.cards[0].source_url, "https://wenshu.court.gov.cn/example");
  assert.equal(artifact.steps[0].done, true);
  assert.equal(artifact.steps[1].done, false);
  assert.equal(artifact.steps[0].action.type, "verify");
  assert.equal(artifact.steps[0].action.label, "核验来源");
  assert.equal(artifact.steps[1].action.type, "open_source");
  assert.equal(artifact.steps[1].action.url, "https://wenshu.court.gov.cn/example");
  assert.equal(artifact.actions[0].label, "展开案例");
});

test("功能生成超时时保留用户的具体问题，不再回「你先告诉我最想解决哪一步」", () => {
  const payload = buildFeatureDegradedPayload({
    feature: { label: "案例检索", instructions: "检索案例、对接法条和同类案例" },
    lastUserText: "请展开指导案例105号的案号、法院、裁判要旨与关联法条",
    webReferences: [
      { title: "中国裁判文书网", url: "https://wenshu.court.gov.cn/example" },
    ],
  });
  assert.ok(!payload.reply.includes("你先告诉我最想先解决哪一步"));
  assert.equal(payload.degraded, true);
  assert.equal(payload.artifact.layout, "list");
  assert.equal(payload.artifact.cards[0].source_url, "https://wenshu.court.gov.cn/example");
  assert.ok(payload.artifact.actions.some((action) => action.label === "继续展开"));
  assert.ok(payload.artifact.actions.some((action) => action.label === "查同类案例"));
  assert.ok(payload.artifact.followups.includes("核对法条是否失效"));
});

test("功能生成超时且没有来源时，也给出可继续操作的重试结果", () => {
  const payload = buildFeatureDegradedPayload({
    feature: { label: "案例检索" },
    lastUserText: "帮我查指导案例105号",
  });
  assert.equal(payload.artifact.cards.length, 1);
  assert.match(payload.artifact.cards[0].detail, /案号|法条/);
  assert.ok(payload.artifact.actions.some((action) => action.label === "继续展开"));
  assert.ok(!payload.reply.includes("完整展开——你先告诉我"));
});

test("法条没有明确效力状态时默认标记为待核实", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "法条",
    cards: [{ title: "劳动合同法第四十七条", kind: "法条", detail: "经济补偿按工作年限计算。" }],
  });
  assert.equal(artifact.cards[0].status, "待核实");
});

test("不安全的来源链接会被丢弃", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "案例",
    cards: [{ title: "案例一", detail: "详情", source_url: "javascript:alert(1)" }],
  });
  assert.equal(artifact.cards[0].source_url, null);
});
