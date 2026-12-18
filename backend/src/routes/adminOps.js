// 运营 Agent 团队接口：管理端需要 ADMIN；公开端只做带追踪参数的落地跳转与转化事件记录。
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { env } from "../config/env.js";
import {
  analyzeBuddiesWithAgent,
  analyzeFeedbackWithAgent,
  collectOpsIntel,
  createOpsCampaign,
  createOpsLead,
  deleteOpsCampaign,
  deleteOpsLead,
  extractLeadFeedback,
  findOpsCampaignByCode,
  generateCopiesWithAgent,
  generateLeadReply,
  generatePlanWithAgent,
  getOpsSnapshot,
  pushFeedbackDigest,
  trackOpsPublicEvent,
  updateOpsCampaign,
  updateOpsLead,
} from "../services/opsTeam.js";
import { startOpsAutopilotCycle, updateOpsAutopilotSettings } from "../services/opsAutopilot.js";

export const adminOpsRouter = Router();
export const opsPublicRouter = Router();

adminOpsRouter.use(requireAuth, (req, res, next) => {
  if (req.user.role !== "ADMIN") {
    return res.status(403).json({ error: "FORBIDDEN", message: "需要管理员权限" });
  }
  next();
});

function route(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      const status = Number(error?.status) || 500;
      if (status >= 500) console.error("[adminOps] error:", error?.message || error);
      return res.status(status).json({
        error: error?.code || (status === 500 ? "INTERNAL_ERROR" : "INVALID_INPUT"),
        message: error?.message || "运营操作暂时没有完成，请稍后再试",
      });
    }
  };
}

const idText = (max = 80) => z.string().trim().min(1).max(max);
const optionalText = (max = 300) => z.string().trim().max(max).optional();
const nonnegative = z.preprocess((value) => (value === "" || value === null || value === undefined ? 0 : Number(value)), z.number().finite().min(0).max(1e12));

adminOpsRouter.get("/", route(async (req, res) => {
  const snapshot = await getOpsSnapshot(req.user.id);
  return res.json(snapshot);
}));

const autopilotSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  intervalMinutes: z.number().int().min(5).max(720).optional(),
});

adminOpsRouter.post("/autopilot", route(async (req, res) => {
  const parsed = autopilotSettingsSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "自治运行设置格式不正确" });
  const autopilot = await updateOpsAutopilotSettings({
    userId: req.user.id,
    enabled: parsed.data.enabled,
    intervalMinutes: parsed.data.intervalMinutes,
  });
  return res.json({ autopilot });
}));

adminOpsRouter.post("/autopilot/run", route(async (req, res) => {
  const result = startOpsAutopilotCycle({ userId: req.user.id, trigger: "manual" });
  return res.status(202).json(result);
}));

const analyzeSchema = z.object({
  buddyId: z.string().trim().max(64).optional().default(""),
  all: z.boolean().optional().default(false),
});

adminOpsRouter.post("/analyze-buddies", route(async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "参数格式不正确" });
  const result = await analyzeBuddiesWithAgent({
    userId: req.user.id,
    buddyId: parsed.data.buddyId,
    all: parsed.data.all,
  });
  return res.json(result);
}));

const copySchema = z.object({
  buddyId: idText(64),
  platform: idText(40),
  objective: optionalText(40),
  angle: optionalText(120),
  audience: optionalText(120),
  count: z.number().int().min(1).max(4).optional().default(3),
});

adminOpsRouter.post("/copy", route(async (req, res) => {
  const parsed = copySchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "请补充搭子和平台" });
  const result = await generateCopiesWithAgent({
    userId: req.user.id,
    buddyId: parsed.data.buddyId,
    platform: parsed.data.platform,
    objective: parsed.data.objective || "拉新",
    angle: parsed.data.angle || "",
    audience: parsed.data.audience || "",
    count: parsed.data.count,
  });
  return res.json(result);
}));

const planSchema = z.object({
  buddyId: idText(64),
  focusPlatform: optionalText(40),
  budget: optionalText(80),
});

adminOpsRouter.post("/plan", route(async (req, res) => {
  const parsed = planSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "请选择搭子" });
  const result = await generatePlanWithAgent({
    userId: req.user.id,
    buddyId: parsed.data.buddyId,
    focusPlatform: parsed.data.focusPlatform || "",
    budget: parsed.data.budget || "",
  });
  return res.json(result);
}));

const intelSchema = z.object({
  buddyId: idText(64),
  mode: z.enum(["search", "import"]),
  query: optionalText(300),
  title: optionalText(120),
  source: optionalText(120),
  rawText: z.string().max(20000).optional().default(""),
});

adminOpsRouter.post("/intel", route(async (req, res) => {
  const parsed = intelSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "请补充搭子和情报内容" });
  const result = await collectOpsIntel({
    userId: req.user.id,
    buddyId: parsed.data.buddyId,
    mode: parsed.data.mode,
    query: parsed.data.query || "",
    title: parsed.data.title || "",
    source: parsed.data.source || "",
    rawText: parsed.data.rawText || "",
  });
  return res.json(result);
}));

const metricsSchema = z.object({
  impressions: nonnegative.optional(),
  clicks: nonnegative.optional(),
  leads: nonnegative.optional(),
  conversations: nonnegative.optional(),
  conversions: nonnegative.optional(),
  cost: nonnegative.optional(),
}).partial();

const campaignSchema = z.object({
  buddyId: idText(64),
  platform: idText(40),
  name: optionalText(100),
  objective: optionalText(60),
  copyId: optionalText(64),
  copyText: z.string().max(6000).optional(),
  targetSegment: optionalText(200),
  angle: optionalText(120),
  status: z.enum(["draft", "scheduled", "live", "paused", "done"]).optional(),
  scheduledAt: optionalText(40),
  notes: z.string().max(3000).optional(),
  metrics: metricsSchema.optional(),
});

const campaignUpdateSchema = z.object({
  buddyId: idText(64).optional(),
  platform: idText(40).optional(),
  name: optionalText(100),
  objective: optionalText(60),
  copyId: optionalText(64),
  copyText: z.string().max(6000).optional(),
  targetSegment: optionalText(200),
  angle: optionalText(120),
  status: z.enum(["draft", "scheduled", "live", "paused", "done"]).optional(),
  scheduledAt: optionalText(40),
  notes: z.string().max(3000).optional(),
  metrics: metricsSchema.optional(),
});

adminOpsRouter.post("/campaigns", route(async (req, res) => {
  const parsed = campaignSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "请填写搭子和投放平台" });
  const campaign = await createOpsCampaign(req.user.id, {
    ...parsed.data,
    name: parsed.data.name || "",
    objective: parsed.data.objective || "",
    copyId: parsed.data.copyId || "",
    copyText: parsed.data.copyText || "",
    targetSegment: parsed.data.targetSegment || "",
    angle: parsed.data.angle || "",
    scheduledAt: parsed.data.scheduledAt || "",
    notes: parsed.data.notes || "",
  });
  return res.status(201).json({ campaign });
}));

adminOpsRouter.patch("/campaigns/:id", route(async (req, res) => {
  const parsed = campaignUpdateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "投放参数格式不正确" });
  const campaign = await updateOpsCampaign(req.user.id, req.params.id, parsed.data);
  return res.json({ campaign });
}));

adminOpsRouter.delete("/campaigns/:id", route(async (req, res) => {
  await deleteOpsCampaign(req.user.id, req.params.id);
  return res.json({ ok: true });
}));

const leadFields = {
  name: optionalText(60),
  handle: optionalText(100),
  platform: optionalText(40),
  buddyId: optionalText(64),
  source: optionalText(120),
  stage: z.enum(["new", "contacted", "replied", "qualified", "converted", "declined"]).optional(),
  optIn: z.boolean().optional(),
  notes: z.string().max(3000).optional(),
  message: z.object({
    role: z.enum(["lead", "us"]),
    text: z.string().trim().min(1).max(2000),
  }).optional(),
};
const leadSchema = z.object(leadFields);
const leadUpdateSchema = z.object(leadFields);

adminOpsRouter.post("/leads", route(async (req, res) => {
  const parsed = leadSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "线索信息格式不正确" });
  const lead = await createOpsLead(req.user.id, {
    ...parsed.data,
    name: parsed.data.name || "",
    handle: parsed.data.handle || "",
    platform: parsed.data.platform || "",
    buddyId: parsed.data.buddyId || "",
    source: parsed.data.source || "",
    notes: parsed.data.notes || "",
  });
  return res.status(201).json({ lead });
}));

adminOpsRouter.patch("/leads/:id", route(async (req, res) => {
  const parsed = leadUpdateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "线索信息格式不正确" });
  const lead = await updateOpsLead(req.user.id, req.params.id, parsed.data);
  return res.json({ lead });
}));

adminOpsRouter.delete("/leads/:id", route(async (req, res) => {
  await deleteOpsLead(req.user.id, req.params.id);
  return res.json({ ok: true });
}));

const replySchema = z.object({
  instruction: optionalText(300),
});

adminOpsRouter.post("/leads/:id/reply", route(async (req, res) => {
  const parsed = replySchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "参数格式不正确" });
  const result = await generateLeadReply({
    userId: req.user.id,
    leadId: req.params.id,
    instruction: parsed.data.instruction || "",
  });
  return res.json(result);
}));

adminOpsRouter.post("/leads/:id/feedback", route(async (req, res) => {
  const result = await extractLeadFeedback({ userId: req.user.id, leadId: req.params.id });
  return res.json(result);
}));

adminOpsRouter.post("/feedback/analyze", route(async (req, res) => {
  const force = req.body?.force !== false;
  const result = await analyzeFeedbackWithAgent({ userId: req.user.id, force });
  return res.json(result);
}));

const digestSchema = z.object({
  keys: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
});

adminOpsRouter.post("/feedback/digest", route(async (req, res) => {
  const parsed = digestSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "参数格式不正确" });
  const result = await pushFeedbackDigest({ userId: req.user.id, keys: parsed.data.keys || null });
  return res.json(result);
}));

// ---------------- 公开追踪（无需登录） ----------------

function frontendBaseUrl(req) {
  const origins = String(env.CORS_ORIGIN || "").split(",").map((item) => item.trim()).filter(Boolean);
  const preferred = origins.find((item) => item.startsWith("https://www."))
    || origins.find((item) => item.startsWith("https://"))
    || origins[0];
  return (preferred || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
}

// GET /api/ops/r/:code —— 追踪短链：记录点击并跳到搭子 Store
opsPublicRouter.get("/r/:code", route(async (req, res) => {
  const code = String(req.params.code || "").trim().slice(0, 32);
  const base = frontendBaseUrl(req);
  let campaign = null;
  if (/^[a-z0-9]{4,32}$/i.test(code)) {
    try {
      campaign = await findOpsCampaignByCode(code);
      if (campaign) await trackOpsPublicEvent(code, "click");
    } catch (error) {
      console.warn("[opsPublic] 追踪点击失败:", error?.message || error);
    }
  }
  if (!campaign) return res.redirect(302, `${base}/buddystore`);
  const target = new URL(`${base}/buddystore`);
  target.searchParams.set("buddy", campaign.buddyId || "");
  target.searchParams.set("ref", code);
  target.searchParams.set("utm_source", campaign.platform || "ops");
  target.searchParams.set("utm_medium", "ops");
  target.searchParams.set("utm_campaign", code);
  return res.redirect(302, target.toString());
}));

const publicEventSchema = z.object({
  code: z.string().trim().min(4).max(32).regex(/^[a-z0-9]+$/i),
  event: z.enum(["visit", "claim"]),
});

// POST /api/ops/event —— 记录追踪链接带来的落地访问/认领转化（不存个人身份信息）
opsPublicRouter.post("/event", route(async (req, res) => {
  const parsed = publicEventSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "事件格式不正确" });
  const campaign = await trackOpsPublicEvent(parsed.data.code, parsed.data.event);
  return res.json({ ok: Boolean(campaign) });
}));
