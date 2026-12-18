// 今日页与命理搭子共用的确定性术数接口：
// 甲子日历 / 每日一签 / 六爻金钱卦 / 简化四柱 / 流年 / 合盘 / 择日 / 钦天对话。
import { Router } from "express";
import { z } from "zod";
import { aiRequestContext } from "../lib/aiContext.js";
import { requireAuth } from "../middleware/auth.js";
import { buildDailyAlmanac, buildAuspiciousDates } from "../services/destinyAlmanac.js";
import { buildSimplifiedBazi, buildAnnualReport, buildCompatibility } from "../services/destinyBaziSimplified.js";
import { drawDailyLot } from "../services/destinyLot.js";
import { castLiuyao } from "../services/destinyLiuyao.js";
import { runLiuyaoInterpret } from "../services/destinyLiuyaoAgent.js";
import { runQintian } from "../services/destinyQintian.js";
import { castMaqianke } from "../services/destinyMaqianke.js";
import { castMeihua } from "../services/destinyMeihua.js";
import { castDaliuren } from "../services/destinyDaliuren.js";
import { runDaliurenInterpret, runMeihuaInterpret } from "../services/destinyDivinationAgents.js";
import { getGanzhiEntry, getGanzhiGraph, listGanzhiImagery } from "../services/destinyGanzhiImagery.js";

export const destinyRouter = Router();
destinyRouter.use(requireAuth);

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeSchema = z.string().regex(/^\d{1,2}:\d{2}$/);
const birthSchema = z.object({
  name: z.string().trim().max(20).optional().default(""),
  gender: z.enum(["male", "female"]),
  calendar: z.enum(["solar", "lunar"]).optional().default("solar"),
  date: dateSchema,
  time: timeSchema.optional().default("12:00"),
});
const optionalBirthSchema = birthSchema.optional().nullable();
const linesSchema = z.array(z.number().int().min(6).max(9)).length(6);
const divinationSchema = z.object({
  question: z.string().trim().max(800).optional().default(""),
  date: dateSchema.optional(),
  time: timeSchema.optional(),
});
const ganzhiQuerySchema = z.object({
  q: z.string().trim().max(40).optional().default(""),
});
const ganzhiGraphSchema = z.object({
  center: z.string().trim().max(8).optional().default(""),
});

// GET /api/destiny/almanac?date=2026-12-06
destinyRouter.get("/almanac", async (req, res) => {
  const parsed = dateSchema.optional().safeParse(req.query.date);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "日期格式应为 YYYY-MM-DD" });
  try {
    return res.json({ almanac: buildDailyAlmanac(parsed.data) });
  } catch (error) {
    console.error("[destiny/almanac] 失败:", error?.message || error);
    return res.status(500).json({ error: "ALMANAC_FAILED", message: "黄历暂时没有排出来，请换一天试试" });
  }
});

// GET /api/destiny/lot?date=2026-12-06 —— 同一天同一用户确定性落一支签
destinyRouter.get("/lot", async (req, res) => {
  const parsed = dateSchema.optional().safeParse(req.query.date);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "日期格式应为 YYYY-MM-DD" });
  try {
    return res.json(drawDailyLot({ userId: req.user.id, date: parsed.data }));
  } catch (error) {
    console.error("[destiny/lot] 失败:", error?.message || error);
    return res.status(500).json({ error: "LOT_FAILED", message: "今天的签暂时没有落下来，请稍后再试" });
  }
});

// POST /api/destiny/liuyao/cast —— 铜钱六掷成卦（不调用 AI）
const liuyaoCastSchema = z.object({
  question: z.string().trim().max(800).optional().default(""),
  lines: linesSchema.optional(),
  date: dateSchema.optional(),
  time: timeSchema.optional(),
});
destinyRouter.post("/liuyao/cast", async (req, res) => {
  const parsed = liuyaoCastSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "摇卦数据不完整", details: parsed.error.flatten() });
  try {
    return res.json({ cast: castLiuyao(parsed.data) });
  } catch (error) {
    console.error("[destiny/liuyao/cast] 失败:", error?.message || error);
    return res.status(500).json({ error: "CAST_FAILED", message: "这次卦没有装成，请重新摇卦" });
  }
});

// POST /api/destiny/liuyao/interpret —— 用同一组铜钱值重装卦，再生成白话解读
const liuyaoInterpretSchema = z.object({
  question: z.string().trim().max(800).optional().default(""),
  lines: linesSchema,
  date: dateSchema.optional(),
  time: timeSchema.optional(),
});
destinyRouter.post("/liuyao/interpret", aiRequestContext, async (req, res) => {
  const parsed = liuyaoInterpretSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "请先完成六次摇卦", details: parsed.error.flatten() });
  try {
    const cast = castLiuyao(parsed.data);
    const reading = await runLiuyaoInterpret({ cast, question: parsed.data.question });
    return res.json({ cast, reading });
  } catch (error) {
    console.error("[destiny/liuyao/interpret] 失败:", error?.message || error);
    return res.status(500).json({ error: "INTERPRET_FAILED", message: "解读暂时没有完成，请稍后再试" });
  }
});

// GET /api/destiny/maqianke?date=2026-12-08&time=10:30 —— 马前课（小六壬）轻量提示
destinyRouter.get("/maqianke", async (req, res) => {
  const parsed = z.object({ date: dateSchema.optional(), time: timeSchema.optional() }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "日期或时间格式不正确" });
  try {
    return res.json({ maqianke: castMaqianke(parsed.data) });
  } catch (error) {
    console.error("[destiny/maqianke] 失败:", error?.message || error);
    return res.status(500).json({ error: "MAQIANKE_FAILED", message: "马前课暂时没有落下来，请稍后再试" });
  }
});

// POST /api/destiny/meihua/cast —— 梅花易数时间起卦（不调用 AI）
destinyRouter.post("/meihua/cast", async (req, res) => {
  const parsed = divinationSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "起卦信息不完整" });
  try {
    return res.json({ cast: castMeihua(parsed.data) });
  } catch (error) {
    console.error("[destiny/meihua/cast] 失败:", error?.message || error);
    return res.status(500).json({ error: "CAST_FAILED", message: "这次卦没有起成，请稍后再试" });
  }
});

// POST /api/destiny/meihua/interpret —— 同一时刻重新起卦，再由解读 Agent 白话解释
destinyRouter.post("/meihua/interpret", aiRequestContext, async (req, res) => {
  const parsed = divinationSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "起卦信息不完整" });
  try {
    const cast = castMeihua(parsed.data);
    const reading = await runMeihuaInterpret({ cast, question: parsed.data.question });
    return res.json({ cast, reading });
  } catch (error) {
    console.error("[destiny/meihua/interpret] 失败:", error?.message || error);
    return res.status(500).json({ error: "INTERPRET_FAILED", message: "解读暂时没有完成，请稍后再试" });
  }
});

// POST /api/destiny/daliuren/cast —— 大六壬简化专业排盘（不调用 AI）
destinyRouter.post("/daliuren/cast", async (req, res) => {
  const parsed = divinationSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "起课信息不完整" });
  try {
    return res.json({ chart: castDaliuren(parsed.data) });
  } catch (error) {
    console.error("[destiny/daliuren/cast] 失败:", error?.message || error);
    return res.status(500).json({ error: "CAST_FAILED", message: "这次课没有起成，请稍后再试" });
  }
});

// POST /api/destiny/daliuren/interpret —— 大六壬简化专业盘 + 解读 Agent
destinyRouter.post("/daliuren/interpret", aiRequestContext, async (req, res) => {
  const parsed = divinationSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "起课信息不完整" });
  try {
    const chart = castDaliuren(parsed.data);
    const reading = await runDaliurenInterpret({ chart, question: parsed.data.question });
    return res.json({ chart, reading });
  } catch (error) {
    console.error("[destiny/daliuren/interpret] 失败:", error?.message || error);
    return res.status(500).json({ error: "INTERPRET_FAILED", message: "解读暂时没有完成，请稍后再试" });
  }
});

// GET /api/destiny/ganzhi?q=甲 —— 干支易象词典
destinyRouter.get("/ganzhi", async (req, res) => {
  const parsed = ganzhiQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "请输入要查的干支" });
  try {
    const exact = parsed.data.q ? getGanzhiEntry(parsed.data.q) : null;
    return res.json({ ...listGanzhiImagery({ query: parsed.data.q }), entry: exact });
  } catch (error) {
    console.error("[destiny/ganzhi] 失败:", error?.message || error);
    return res.status(500).json({ error: "GANZHI_FAILED", message: "干支词典暂时没有打开，请稍后再试" });
  }
});

// GET /api/destiny/ganzhi/graph?center=子 —— 干支关系图谱
destinyRouter.get("/ganzhi/graph", async (req, res) => {
  const parsed = ganzhiGraphSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "干支格式不正确" });
  try {
    return res.json({ graph: getGanzhiGraph({ center: parsed.data.center }) });
  } catch (error) {
    console.error("[destiny/ganzhi/graph] 失败:", error?.message || error);
    return res.status(500).json({ error: "GRAPH_FAILED", message: "关系图谱暂时没有打开，请稍后再试" });
  }
});

// POST /api/destiny/bazi —— 简化四柱、五行强弱、日主性格
destinyRouter.post("/bazi", async (req, res) => {
  const parsed = birthSchema.safeParse(req.body?.birth || req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "出生信息格式不正确", details: parsed.error.flatten() });
  try {
    return res.json({ bazi: buildSimplifiedBazi({ birth: parsed.data }) });
  } catch (error) {
    console.error("[destiny/bazi] 失败:", error?.message || error);
    return res.status(400).json({ error: "BAZI_FAILED", message: error?.message || "四柱暂时排不出来，请检查出生日期" });
  }
});

// POST /api/destiny/annual —— 流年报告
destinyRouter.post("/annual", async (req, res) => {
  const parsed = z.object({ birth: birthSchema, year: z.number().int().min(1900).max(2100).optional() }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "出生信息或年份不正确", details: parsed.error.flatten() });
  try {
    return res.json({ report: buildAnnualReport({ birth: parsed.data.birth, year: parsed.data.year || 2026 }) });
  } catch (error) {
    console.error("[destiny/annual] 失败:", error?.message || error);
    return res.status(400).json({ error: "ANNUAL_FAILED", message: error?.message || "流年报告暂时生成不了" });
  }
});

// POST /api/destiny/compat —— 双人合盘
destinyRouter.post("/compat", async (req, res) => {
  const parsed = z.object({ birth_a: birthSchema, birth_b: birthSchema }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "需要两个人的出生信息", details: parsed.error.flatten() });
  try {
    return res.json({ compatibility: buildCompatibility({ birthA: parsed.data.birth_a, birthB: parsed.data.birth_b }) });
  } catch (error) {
    console.error("[destiny/compat] 失败:", error?.message || error);
    return res.status(400).json({ error: "COMPAT_FAILED", message: error?.message || "合盘暂时生成不了" });
  }
});

// GET /api/destiny/auspicious?event=搬家&start=2026-12-06&days=45
destinyRouter.get("/auspicious", async (req, res) => {
  const parsed = z.object({
    event: z.string().trim().max(30).optional(),
    keyword: z.string().trim().max(30).optional(),
    start: dateSchema.optional(),
    days: z.coerce.number().int().min(1).max(90).optional(),
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "择日参数不正确", details: parsed.error.flatten() });
  try {
    return res.json({ auspicious: buildAuspiciousDates({ event: parsed.data.event, keyword: parsed.data.keyword, startDate: parsed.data.start, days: parsed.data.days }) });
  } catch (error) {
    console.error("[destiny/auspicious] 失败:", error?.message || error);
    return res.status(500).json({ error: "AUSPICIOUS_FAILED", message: "择日暂时没有算出来，请稍后再试" });
  }
});

// POST /api/destiny/auspicious —— 可带出生信息，叠加与日支/年支的关系
destinyRouter.post("/auspicious", async (req, res) => {
  const parsed = z.object({
    event: z.string().trim().max(30).optional(),
    keyword: z.string().trim().max(30).optional(),
    start_date: dateSchema.optional(),
    days: z.number().int().min(1).max(90).optional(),
    birth: optionalBirthSchema,
  }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "择日参数不正确", details: parsed.error.flatten() });
  try {
    return res.json({ auspicious: buildAuspiciousDates({ event: parsed.data.event, keyword: parsed.data.keyword, startDate: parsed.data.start_date, days: parsed.data.days, birth: parsed.data.birth }) });
  } catch (error) {
    console.error("[destiny/auspicious] 失败:", error?.message || error);
    return res.status(500).json({ error: "AUSPICIOUS_FAILED", message: "择日暂时没有算出来，请稍后再试" });
  }
});

// POST /api/destiny/qintian —— 今日页的钦天对话：四个意图
const qintianSchema = z.object({
  intent: z.string().trim().max(20).optional().default("ask"),
  question: z.string().trim().max(800).optional().default(""),
  birth: optionalBirthSchema,
  partner_birth: optionalBirthSchema,
  event: z.string().trim().max(30).optional(),
  keyword: z.string().trim().max(30).optional(),
  start_date: dateSchema.optional(),
  days: z.number().int().min(1).max(90).optional(),
  year: z.number().int().min(1900).max(2100).optional(),
  target_date: dateSchema.optional(),
  target_time: timeSchema.optional(),
});
destinyRouter.post("/qintian", aiRequestContext, async (req, res) => {
  const parsed = qintianSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "对话参数不正确", details: parsed.error.flatten() });
  try {
    const result = await runQintian({
      intent: parsed.data.intent,
      question: parsed.data.question,
      birth: parsed.data.birth,
      partnerBirth: parsed.data.partner_birth,
      event: parsed.data.event,
      keyword: parsed.data.keyword,
      startDate: parsed.data.start_date,
      days: parsed.data.days,
      year: parsed.data.year,
      targetDate: parsed.data.target_date,
      targetTime: parsed.data.target_time,
    });
    return res.json(result);
  } catch (error) {
    console.error("[destiny/qintian] 失败:", error?.message || error);
    return res.status(500).json({ error: "QINTIAN_FAILED", message: "钦天对话暂时没有回应，请稍后再试" });
  }
});
