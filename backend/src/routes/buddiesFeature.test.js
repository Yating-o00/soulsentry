import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeFeatureArtifact } from "./buddies.js";

test("智能功能结果保留案例详情、来源、可点击按钮和步骤完成状态", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "劳动合同违法解除案例",
    cards: [
      {
        title: "张某诉某公司案",
        body: "公司违法解除，被判支付赔偿金。",
        detail: "案号：（2025）京01民终123号；法院：北京市第一中级人民法院；裁判要旨：……",
        source: "中国裁判文书网",
        source_url: "https://wenshu.court.gov.cn/example",
      },
    ],
    steps: [
      { title: "核对案号", detail: "确认案号与法院", done: true },
      { title: "整理事实", detail: "按时间线整理" },
    ],
    actions: [
      { label: "展开案例", prompt: "展开第一个案例的裁判要旨和事实" },
    ],
    tips: ["仅做资料整理，不替代律师意见"],
  });
  assert.equal(artifact.cards[0].detail.includes("裁判要旨"), true);
  assert.equal(artifact.cards[0].source, "中国裁判文书网");
  assert.equal(artifact.cards[0].source_url, "https://wenshu.court.gov.cn/example");
  assert.equal(artifact.steps[0].done, true);
  assert.equal(artifact.steps[1].done, false);
  assert.equal(artifact.actions[0].label, "展开案例");
});

test("不安全的来源链接会被丢弃", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "案例",
    cards: [{ title: "案例一", detail: "详情", source_url: "javascript:alert(1)" }],
  });
  assert.equal(artifact.cards[0].source_url, null);
});
