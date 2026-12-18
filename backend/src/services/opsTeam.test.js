import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFallbackCopies,
  buildFallbackPlan,
  classifyFeedbackFallback,
  computeOpsAnalytics,
  listBuddyInsights,
  mergeFeedbackItems,
  newId,
  normalizeWorkspace,
  sanitizeAnalysis,
  trimWorkspace,
} from "./opsTeam.js";
import { OPS_BUDDY_CATALOG, OPS_PLATFORMS, getOpsBuddy } from "./opsCatalog.js";
import { buildOpsDigestMail } from "./opsDigestMail.js";

test("搭子目录覆盖核心产品线，基础洞察字段完整", () => {
  const ids = OPS_BUDDY_CATALOG.map((item) => item.id);
  for (const required of ["study", "tutor", "psychology", "family_health", "parenting", "travel", "reading", "morning", "running", "destiny", "custom"]) {
    assert.ok(ids.includes(required), `缺少 ${required}`);
  }
  for (const buddy of OPS_BUDDY_CATALOG) {
    assert.ok(buddy.name);
    assert.ok(buddy.features.length >= 3);
    assert.ok(buddy.coreUsers.length >= 2);
    assert.ok(buddy.baseline.hooks.length >= 2);
    assert.ok(buddy.baseline.channels.length >= 2);
    assert.ok(buddy.baseline.compliance.length > 5);
  }
  assert.ok(OPS_PLATFORMS.some((item) => item.name === "小红书"));
  assert.equal(getOpsBuddy("tutor").name, "教陪搭子");
});

test("工作区归一化与裁剪：保留结构、限制数组长度", () => {
  const normalized = normalizeWorkspace({
    campaigns: [{ id: "a" }],
    leads: [{ id: "l", messages: Array.from({ length: 50 }, (_, index) => ({ id: String(index) })) }],
    extraFeedback: [{ id: "f1", createdAt: "2026-01-01T00:00:00.000Z" }, { id: "f2", createdAt: "2026-01-02T00:00:00.000Z" }],
  });
  assert.equal(normalized.campaigns.length, 1);
  assert.equal(normalized.leads[0].messages.length, 40);
  const trimmed = trimWorkspace(normalized);
  assert.equal(trimmed.extraFeedback[0].id, "f2");
});

test("投放数据统计：人工指标与追踪指标合并、计算漏斗和渠道汇总", () => {
  const analytics = computeOpsAnalytics({
    campaigns: [
      {
        id: "c1",
        buddyId: "tutor",
        buddyName: "教陪搭子",
        platform: "小红书",
        name: "陪写作业不吼娃",
        objective: "拉新",
        status: "live",
        metrics: { impressions: 10000, clicks: 100, leads: 20, conversations: 15, conversions: 5, cost: 200 },
        tracking: { clicks: 200, visits: 120, claims: 30 },
      },
      {
        id: "c2",
        buddyId: "study",
        buddyName: "学习搭子",
        platform: "知乎",
        name: "一个人学习",
        objective: "拉新",
        status: "live",
        metrics: { impressions: 5000, clicks: 50, leads: 10, conversations: 6, conversions: 2, cost: 100 },
        tracking: { clicks: 0, visits: 0, claims: 0 },
      },
    ],
    trackingEvents: [
      { event: "click", at: new Date().toISOString(), date: new Date().toISOString().slice(0, 10) },
      { event: "visit", at: new Date().toISOString(), date: new Date().toISOString().slice(0, 10) },
    ],
  });
  assert.equal(analytics.totals.impressions, 15000);
  assert.equal(analytics.totals.clicks, 350);
  assert.equal(analytics.totals.tracked_clicks, 200);
  assert.equal(analytics.totals.visits, 120);
  assert.equal(analytics.totals.claims, 30);
  assert.equal(analytics.totals.leads, 30);
  assert.equal(analytics.totals.conversions, 7);
  assert.equal(analytics.totals.ctr, 2.3);
  assert.equal(analytics.totals.claim_rate, 25);
  assert.equal(analytics.by_platform[0].label, "小红书");
  assert.equal(analytics.by_buddy.length, 2);
  assert.equal(analytics.trend.length, 14);
  const first = analytics.campaigns.find((item) => item.id === "c1");
  assert.equal(first.computed.clicks, 300);
  assert.equal(first.computed.cost_per_lead, 10);
});

test("基础投放方案与兜底文案可直接使用且包含合规边界", () => {
  const buddy = getOpsBuddy("tutor");
  const copies = buildFallbackCopies({ buddy, platform: "小红书", objective: "拉新", angle: "陪写作业不吼娃", audience: "小学家长" });
  assert.equal(copies.length, 3);
  for (const copy of copies) {
    assert.ok(copy.title);
    assert.ok(copy.body.length > 30);
    assert.ok(copy.tags.length > 0);
    assert.ok(copy.compliance_note);
  }
  const plan = buildFallbackPlan({ buddy, focusPlatform: "小红书", budget: "2000 元" });
  assert.ok(plan.platforms.length >= 2);
  assert.ok(plan.contentPillars.length >= 2);
  assert.ok(plan.kpis.length >= 2);
  assert.ok(plan.complianceNotes.join("").includes("不自动群发"));
});

test("策略分析清洗：缺失字段回退到基础洞察，AI 输出标记为 agent", () => {
  const buddy = getOpsBuddy("psychology");
  const analysis = sanitizeAnalysis({
    summary: "先接住情绪，再陪用户理清下一步。",
    coreUser: "容易内耗、想自我觉察的人",
    painPoints: ["反复内耗"],
    hooks: ["你不是想太多"],
  }, buddy, "2026-12-15T00:00:00.000Z");
  assert.equal(analysis.source, "agent");
  assert.equal(analysis.valueProps.length, buddy.baseline.valueProps.length);
  assert.equal(analysis.compliance, buddy.baseline.compliance);
  assert.equal(analysis.generatedAt, "2026-12-15T00:00:00.000Z");

  const insights = listBuddyInsights({ buddyAnalyses: { psychology: analysis } });
  const item = insights.find((entry) => entry.id === "psychology");
  assert.equal(item.analysis_source, "agent");
  assert.equal(item.analysis.summary, "先接住情绪，再陪用户理清下一步。");
});

test("反馈规则筛选：安全/资金/故障优先，普通表扬不标为重要", () => {
  const crisis = classifyFeedbackFallback({ content: "我不想活了，感觉没有意义" });
  assert.equal(crisis.priority, "P0");
  assert.equal(crisis.category, "risk");
  assert.equal(crisis.important, true);

  const payment = classifyFeedbackFallback({ content: "我被重复扣费了，退款一直没到账" });
  assert.equal(payment.priority, "P0");
  assert.equal(payment.important, true);

  const bug = classifyFeedbackFallback({ content: "拍照批改一直报错，加载不出来", buddyId: "tutor" });
  assert.equal(bug.category, "bug");
  assert.equal(bug.priority, "P1");
  assert.equal(bug.important, true);
  assert.equal(bug.buddyId, "tutor");

  const feature = classifyFeedbackFallback({ content: "希望番茄钟可以自定义时长" });
  assert.equal(feature.category, "feature");
  assert.equal(feature.priority, "P2");
  assert.equal(feature.important, true);

  const praise = classifyFeedbackFallback({ content: "很好用，感谢，解决了我的拖延" });
  assert.equal(praise.category, "praise");
  assert.equal(praise.important, false);
});

test("反馈合并与摘要邮件：用户反馈和运营反馈统一排序", () => {
  const merged = mergeFeedbackItems({
    feedbackAnalysis: { "user:u1": { important: true, priority: "P1" } },
    extraFeedback: [{ id: "o1", content: "希望增加订阅提醒", platform: "小红书", createdAt: "2026-12-15T02:00:00.000Z" }],
  }, [
    { id: "u1", content: "拍照批改报错", contact: "user@example.com", createdAt: "2026-12-15T01:00:00.000Z" },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].key, "ops:o1");
  assert.equal(merged[0].analysis, null);
  assert.equal(merged[1].analysis.priority, "P1");

  const mail = buildOpsDigestMail({
    title: "2026-12-15 重要反馈摘要",
    items: [{ priority: "P0", category: "bug", summary: "支付失败", action: "立即排查", content: "用户无法支付", source: "产品内用户反馈", contact: "a@b.com" }],
  }, { config: { from: "ops@example.com", to: "team@example.com" } });
  assert.equal(mail.to, "team@example.com");
  assert.match(mail.subject, /重要反馈摘要/);
  assert.match(mail.text, /支付失败/);
  assert.ok(mail.html.includes("a@b.com"));
  assert.ok(newId("x").startsWith("x_"));
});
