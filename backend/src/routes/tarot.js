// 塔罗专业解读接口：服务端校验牌阵结构，再由专业塔罗解读 Agent 生成结构化解读。
import { Router } from "express";
import { z } from "zod";
import { aiRequestContext } from "../lib/aiContext.js";
import { requireAuth } from "../middleware/auth.js";
import { spreadMeta, spreadPositions } from "../../../shared/tarotDeck.js";
import { runTarotInterpret } from "../services/tarotReading.js";

export const tarotRouter = Router();
tarotRouter.use(requireAuth);

const tarotInterpretSchema = z.object({
  question: z.string().trim().max(500).optional().default(""),
  theme: z.string().trim().max(30).optional().default(""),
  spread: z.string().trim().min(1).max(30),
  cards: z.array(z.object({
    cardId: z.number().int().min(0).max(77),
    reversed: z.boolean().optional().default(false),
  })).min(1).max(10),
});

tarotRouter.get("/meta", (_req, res) => {
  return res.json({
    spreads: spreadMeta,
    positions: spreadPositions,
  });
});

tarotRouter.post("/interpret", aiRequestContext, async (req, res) => {
  const parsed = tarotInterpretSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "抽牌数据不完整，请重新洗牌后再试", details: parsed.error.flatten() });
  }
  if (!spreadPositions[parsed.data.spread]) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "没有找到这个牌阵" });
  }
  const expected = spreadMeta.find((item) => item.id === parsed.data.spread)?.count || 1;
  if (parsed.data.cards.length !== expected) {
    return res.status(400).json({ error: "INVALID_INPUT", message: `这个牌阵需要 ${expected} 张牌` });
  }
  try {
    const result = await runTarotInterpret(parsed.data);
    return res.json(result);
  } catch (error) {
    console.error("[tarot/interpret] 失败:", error?.message || error);
    return res.status(500).json({ error: "INTERPRET_FAILED", message: "这次解读没有完成，请稍后再试" });
  }
});
