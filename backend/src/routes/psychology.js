// 心理搭子：心理测试、心理阅读、倾诉与回应（含匿名心事墙）。
import { Router } from "express";
import { z } from "zod";
import { aiRequestContext } from "../lib/aiContext.js";
import { requireAuth } from "../middleware/auth.js";
import { chinaDate } from "../lib/chinaTime.js";
import { rejectIfRisky } from "../services/contentSecurity.js";
import {
  getPsychologyTest,
  listPsychologyTests,
  scorePsychologyTest,
} from "../services/psychologyTests.js";
import { listPsychologyReading, recommendPsychologyReading } from "../services/psychologyReading.js";
import { answerPsychologyReading } from "../services/psychologyReadingAnswer.js";
import {
  generatePsychologyTest,
  normalizeGeneratedPsychologyTest,
  scoreGeneratedPsychologyTest,
} from "../services/psychologyTestGenerator.js";
import {
  getOfficialPsychologyTest,
  listOfficialPsychologyTests,
  runOfficialTestInterpret,
  scoreOfficialPsychologyTest,
} from "../services/psychologyOfficialTests.js";
import { runPsychologyReflectionFeedback } from "../services/psychologyReflectionFeedback.js";
import { runPsychologySceneDialogue } from "../services/psychologySceneDialogue.js";
import {
  crisisResponse,
  detectPsychologyRisk,
  runPsychologyListening,
  runPsychologyPractice,
} from "../services/psychologyListening.js";
import {
  createPsychologyWallPost,
  createPsychologyWallReply,
  deletePsychologyWallPost,
  listPsychologyWall,
} from "../services/psychologyWall.js";

export const psychologyRouter = Router();
psychologyRouter.use(requireAuth);

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const testScoreSchema = z.object({
  answers: z.record(z.union([
    z.number().int().min(1).max(5),
    z.array(z.string().trim().min(1).max(40)),
  ])),
});
const listeningSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  emotion: z.string().trim().max(20).optional().default(""),
  intensity: z.number().int().min(1).max(5).optional().default(3),
});
const generatedTestScoreSchema = z.object({
  test: z.record(z.any()),
  answers: z.record(z.union([
    z.number().int().min(1).max(5),
    z.array(z.string().trim().min(1).max(40)),
  ])),
});
const officialTestSchema = z.object({
  answers: z.record(z.union([z.number(), z.string()])),
  note: z.string().trim().max(800).optional().default(""),
});
const reflectionSchema = z.object({
  session: z.record(z.any()),
});
const sceneHistorySchema = z.object({
  role: z.enum(["user", "companion"]),
  text: z.string().trim().min(1).max(1200),
});
const sceneDialogueSchema = z.object({
  sceneId: z.string().trim().max(40).optional().default("night_window"),
  mode: z.enum(["reflect", "listen"]).optional().default("reflect"),
  text: z.string().trim().min(1).max(1500),
  emotion: z.string().trim().max(20).optional().default(""),
  intensity: z.number().int().min(1).max(5).optional().default(3),
  history: z.array(sceneHistorySchema).max(16).optional().default([]),
  reflection: z.record(z.any()).optional().default({}),
  turn: z.number().int().min(0).max(100).optional().default(0),
});
const practiceSchema = z.object({
  case_text: z.string().trim().min(1).max(1200),
  response: z.string().trim().min(1).max(1200),
});
const wallPostSchema = z.object({
  text: z.string().trim().min(1).max(800),
  emotion: z.string().trim().max(20).optional().default(""),
});
const wallReplySchema = z.object({
  text: z.string().trim().min(1).max(600),
});

psychologyRouter.get("/tests", async (_req, res) => {
  return res.json({ tests: listPsychologyTests() });
});

psychologyRouter.get("/official-tests", async (_req, res) => {
  return res.json({ groups: listOfficialPsychologyTests() });
});

psychologyRouter.get("/official-tests/:id", async (req, res) => {
  const test = getOfficialPsychologyTest(req.params.id);
  if (!test) return res.status(404).json({ error: "NOT_FOUND", message: "测试不存在" });
  return res.json({ test });
});

psychologyRouter.post("/official-tests/:id/score", async (req, res) => {
  const parsed = officialTestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "答案格式不正确", details: parsed.error.flatten() });
  }
  try {
    return res.json({ result: scoreOfficialPsychologyTest(req.params.id, parsed.data.answers) });
  } catch (error) {
    return res.status(400).json({ error: "SCORE_FAILED", message: error?.message || "测试没有完成" });
  }
});

psychologyRouter.post("/official-tests/:id/interpret", aiRequestContext, async (req, res) => {
  const parsed = officialTestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "答案或补充内容格式不正确" });
  }
  const test = getOfficialPsychologyTest(req.params.id);
  if (!test) return res.status(404).json({ error: "NOT_FOUND", message: "测试不存在" });
  if (parsed.data.note && detectPsychologyRisk(parsed.data.note) !== "high"
    && await rejectIfRisky(res, parsed.data.note, req.user.id)) return;
  try {
    const result = scoreOfficialPsychologyTest(req.params.id, parsed.data.answers);
    const interpretation = await runOfficialTestInterpret({ test, result, note: parsed.data.note });
    return res.json({ result, interpretation });
  } catch (error) {
    console.error("[psychology/official-tests/interpret] 失败:", error?.message || error);
    return res.status(500).json({ error: "INTERPRET_FAILED", message: "个性化解读暂时没有准备好，请稍后再试" });
  }
});

psychologyRouter.post("/tests/generate", aiRequestContext, async (req, res) => {
  const parsed = z.object({ topic: z.string().trim().min(2).max(120) }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "先说说你想测什么" });
  if (detectPsychologyRisk(parsed.data.topic) === "high") {
    return res.status(400).json({
      error: "CRISIS_SUPPORT",
      message: "先照顾此刻的安全，心理测试不适合现在做。",
      crisis: crisisResponse(),
    });
  }
  if (await rejectIfRisky(res, parsed.data.topic, req.user.id)) return;
  try {
    const data = await generatePsychologyTest(parsed.data);
    return res.json(data);
  } catch (error) {
    console.error("[psychology/tests/generate] 失败:", error?.message || error);
    return res.status(500).json({ error: "GENERATE_FAILED", message: "这次没有出成题，请稍后再试" });
  }
});

psychologyRouter.post("/tests/generated/score", async (req, res) => {
  const parsed = generatedTestScoreSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "答案格式不正确", details: parsed.error.flatten() });
  }
  try {
    const test = normalizeGeneratedPsychologyTest(parsed.data.test, parsed.data.test?.topic || "");
    return res.json({ result: scoreGeneratedPsychologyTest(test, parsed.data.answers) });
  } catch (error) {
    return res.status(400).json({ error: "SCORE_FAILED", message: error?.message || "测试没有完成" });
  }
});

psychologyRouter.get("/tests/:id", async (req, res) => {
  const test = getPsychologyTest(req.params.id);
  if (!test) return res.status(404).json({ error: "NOT_FOUND", message: "测试不存在" });
  return res.json({ test });
});

psychologyRouter.post("/tests/:id/score", async (req, res) => {
  const parsed = testScoreSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "答案格式不正确", details: parsed.error.flatten() });
  }
  try {
    return res.json({ result: scorePsychologyTest(req.params.id, parsed.data.answers) });
  } catch (error) {
    return res.status(400).json({ error: "SCORE_FAILED", message: error?.message || "测试没有完成" });
  }
});

psychologyRouter.get("/reading", async (req, res) => {
  const parsed = z.object({
    category: z.string().trim().max(20).optional(),
    type: z.string().trim().max(20).optional(),
    q: z.string().trim().max(80).optional(),
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "筛选条件不正确" });
  return res.json({
    entries: listPsychologyReading({ category: parsed.data.category, type: parsed.data.type, query: parsed.data.q }),
  });
});

psychologyRouter.post("/reading/ask", aiRequestContext, async (req, res) => {
  const parsed = z.object({ question: z.string().trim().min(1).max(300) }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "先写下你想问的问题" });
  // 高危机表达直接进入安全支持，避免被普通内容审核拦截后只返回一句错误。
  if (detectPsychologyRisk(parsed.data.question) !== "high"
    && await rejectIfRisky(res, parsed.data.question, req.user.id)) return;
  try {
    return res.json({ answer: await answerPsychologyReading(parsed.data) });
  } catch (error) {
    console.error("[psychology/reading/ask] 失败:", error?.message || error);
    return res.status(500).json({ error: "READING_ANSWER_FAILED", message: "回答暂时没有准备好，请稍后再试" });
  }
});

psychologyRouter.post("/reading/recommend", async (req, res) => {
  const parsed = z.object({ need: z.string().trim().min(1).max(200) }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "先说说你想解决什么" });
  try {
    return res.json({ recommendation: recommendPsychologyReading(parsed.data) });
  } catch (error) {
    return res.status(400).json({ error: "RECOMMEND_FAILED", message: error?.message || "暂时没有找到合适的推荐" });
  }
});

psychologyRouter.get("/reading/daily", async (req, res) => {
  const category = String(req.query.category || "");
  const entries = listPsychologyReading({ category });
  const seed = chinaDate();
  let hash = 2166136261;
  for (const char of `${seed}:${category}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const entry = entries[Math.abs(hash) % Math.max(1, entries.length)] || null;
  return res.json({ entry });
});

psychologyRouter.post("/listen", aiRequestContext, async (req, res) => {
  const parsed = listeningSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "先写下你想说的话", details: parsed.error.flatten() });
  const risk = detectPsychologyRisk(parsed.data.text);
  if (risk === "high") return res.json({ response: crisisResponse() });
  try {
    const response = await runPsychologyListening(parsed.data);
    return res.json({ response });
  } catch (error) {
    console.error("[psychology/listen] 失败:", error?.message || error);
    return res.status(500).json({ error: "LISTEN_FAILED", message: "回应暂时没有准备好，请稍后再试" });
  }
});

psychologyRouter.post("/scene/dialogue", aiRequestContext, async (req, res) => {
  const parsed = sceneDialogueSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先写下你想说的话", details: parsed.error.flatten() });
  }
  try {
    const response = await runPsychologySceneDialogue(parsed.data);
    return res.json({ response });
  } catch (error) {
    console.error("[psychology/scene/dialogue] 失败:", error?.message || error);
    return res.status(500).json({ error: "SCENE_DIALOGUE_FAILED", message: "虚拟人暂时没有回应上来，请稍后再试" });
  }
});

psychologyRouter.post("/reflection/feedback", aiRequestContext, async (req, res) => {
  const parsed = reflectionSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "照见内容格式不正确" });
  try {
    return res.json({ feedback: await runPsychologyReflectionFeedback({ session: parsed.data.session }) });
  } catch (error) {
    console.error("[psychology/reflection/feedback] 失败:", error?.message || error);
    return res.status(500).json({ error: "REFLECTION_FAILED", message: "反馈暂时没有准备好，请稍后再试" });
  }
});

psychologyRouter.post("/practice", aiRequestContext, async (req, res) => {
  const parsed = practiceSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "先阅读案例并写下你的回应", details: parsed.error.flatten() });
  try {
    const feedback = await runPsychologyPractice({
      caseText: parsed.data.case_text,
      response: parsed.data.response,
    });
    return res.json({ feedback });
  } catch (error) {
    console.error("[psychology/practice] 失败:", error?.message || error);
    return res.status(500).json({ error: "PRACTICE_FAILED", message: "反馈暂时没有准备好，请稍后再试" });
  }
});

psychologyRouter.get("/wall", async (req, res) => {
  try {
    return res.json({ posts: await listPsychologyWall({ limit: req.query.limit }) });
  } catch (error) {
    console.error("[psychology/wall] 读取失败:", error?.message || error);
    return res.status(500).json({ error: "WALL_FAILED", message: "心事墙暂时没有打开" });
  }
});

psychologyRouter.post("/wall/posts", async (req, res) => {
  const parsed = wallPostSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "写下你想说的话" });
  const { text, emotion } = parsed.data;
  const risk = detectPsychologyRisk(text);
  if (risk === "high") return res.status(400).json({ error: "CRISIS_SUPPORT", crisis: crisisResponse() });
  if (await rejectIfRisky(res, text, req.user.id)) return;
  try {
    const post = await createPsychologyWallPost({ userId: req.user.id, body: text, emotion });
    return res.status(201).json({ post });
  } catch (error) {
    console.error("[psychology/wall] 发布失败:", error?.message || error);
    return res.status(500).json({ error: "WALL_FAILED", message: "心事没有发出去，请稍后再试" });
  }
});

psychologyRouter.post("/wall/posts/:id/replies", async (req, res) => {
  const parsed = wallReplySchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "写下你的回应" });
  const risk = detectPsychologyRisk(parsed.data.text);
  if (risk === "high") return res.status(400).json({ error: "CRISIS_SUPPORT", crisis: crisisResponse() });
  if (await rejectIfRisky(res, parsed.data.text, req.user.id)) return;
  try {
    const reply = await createPsychologyWallReply({
      userId: req.user.id,
      postId: req.params.id,
      body: parsed.data.text,
    });
    if (!reply) return res.status(404).json({ error: "NOT_FOUND", message: "这条心事不存在" });
    return res.status(201).json({ reply });
  } catch (error) {
    console.error("[psychology/wall] 回应失败:", error?.message || error);
    return res.status(500).json({ error: "WALL_FAILED", message: "回应没有发出去，请稍后再试" });
  }
});

psychologyRouter.delete("/wall/posts/:id", async (req, res) => {
  try {
    const deleted = await deletePsychologyWallPost({ userId: req.user.id, postId: req.params.id });
    if (!deleted) return res.status(404).json({ error: "NOT_FOUND", message: "这条心事不存在" });
    return res.json({ ok: true });
  } catch (error) {
    console.error("[psychology/wall] 删除失败:", error?.message || error);
    return res.status(500).json({ error: "WALL_FAILED", message: "删除没有完成" });
  }
});

export { dateSchema as psychologyDateSchema };
