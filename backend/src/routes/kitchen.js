// 厨房搭子：常见菜系菜谱、实时跟做调整、食材配比，以及用户心得/创意发明/商家后厨分享。
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { KITCHEN_CUISINES, KITCHEN_RECIPES, searchKitchenRecipes } from "../../../shared/kitchenRecipes.js";
import { runKitchenCoach } from "../services/kitchenCoach.js";

export const kitchenRouter = Router();
kitchenRouter.use(requireAuth);

export const KITCHEN_KIND_SOURCE = {
  insight: "kitchen_insight",
  invention: "kitchen_invention",
  merchant: "kitchen_merchant",
};
const KITCHEN_SOURCE_TO_KIND = Object.fromEntries(
  Object.entries(KITCHEN_KIND_SOURCE).map(([kind, source]) => [source, kind])
);
const KITCHEN_SOURCES = Object.values(KITCHEN_KIND_SOURCE);

const coachSchema = z.object({
  mode: z.enum(["step", "ratio", "recipe", "condition"]).optional().default("step"),
  recipe_id: z.string().trim().max(60).optional().default(""),
  recipe: z.record(z.any()).optional().nullable(),
  available_ingredients: z.array(z.string().trim().max(30)).max(40).optional().default([]),
  servings: z.number().min(1).max(12).optional().nullable(),
  step_index: z.number().int().min(0).max(30).optional().default(0),
  user_message: z.string().trim().max(800).optional().default(""),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]).optional(),
    content: z.string().max(400).optional(),
  })).max(10).optional().default([]),
});

const mediaSchema = z.object({
  url: z.string().trim().max(500),
  type: z.string().trim().max(80).optional().default(""),
  name: z.string().trim().max(160).optional().default(""),
  kind: z.enum(["image", "video"]).optional().default("image"),
});

const merchantSchema = z.object({
  name: z.string().trim().max(80).optional().default(""),
  location: z.string().trim().max(100).optional().default(""),
  story: z.string().trim().max(1200).optional().default(""),
  signature_dishes: z.array(z.string().trim().max(60)).max(10).optional().default([]),
  contact: z.string().trim().max(80).optional().default(""),
});

const postSchema = z.object({
  kind: z.enum(["insight", "invention", "merchant"]),
  title: z.string().trim().max(80).optional().default(""),
  dish_name: z.string().trim().max(60).optional().default(""),
  cuisine: z.string().trim().max(20).optional().default(""),
  content: z.string().trim().max(3000).optional().default(""),
  media: z.array(mediaSchema).max(6).optional().default([]),
  ingredients: z.array(z.string().trim().max(120)).max(20).optional().default([]),
  steps: z.array(z.string().trim().max(400)).max(20).optional().default([]),
  merchant: merchantSchema.optional().nullable(),
});

function isSafeMediaUrl(url) {
  const value = String(url || "").trim();
  return value.startsWith("/uploads/") || /^https?:\/\//i.test(value);
}

function sanitizeMedia(list) {
  return (Array.isArray(list) ? list : [])
    .filter((item) => item && isSafeMediaUrl(item.url))
    .slice(0, 6)
    .map((item) => {
      const type = String(item.type || "").slice(0, 80);
      const kind = item.kind === "video" || /^video\//i.test(type) ? "video" : "image";
      return {
        url: String(item.url).trim().slice(0, 500),
        type,
        name: String(item.name || "").slice(0, 160) || (kind === "video" ? "后厨视频" : "图片"),
        kind,
      };
    });
}

function serializePost(note, userId = "") {
  const meta = note.metadata && typeof note.metadata === "object" ? note.metadata : {};
  const likes = Array.isArray(meta.likes) ? meta.likes : [];
  const learns = Array.isArray(meta.learns) ? meta.learns : [];
  const kind = KITCHEN_SOURCE_TO_KIND[note.sourceType] || meta.kitchen_kind || "insight";
  return {
    id: note.id,
    kind,
    title: note.title || meta.dish_name || (kind === "merchant" ? "商家后厨" : "厨房分享"),
    content: String(meta.text || note.content || "").slice(0, 3000),
    dish_name: String(meta.dish_name || "").slice(0, 60),
    cuisine: String(meta.cuisine || "").slice(0, 20),
    media: sanitizeMedia(meta.media),
    ingredients: (Array.isArray(meta.ingredients) ? meta.ingredients : []).map((item) => String(item || "").slice(0, 120)).filter(Boolean).slice(0, 20),
    steps: (Array.isArray(meta.steps) ? meta.steps : []).map((item) => String(item || "").slice(0, 400)).filter(Boolean).slice(0, 20),
    merchant: meta.merchant && typeof meta.merchant === "object" ? {
      name: String(meta.merchant.name || "").slice(0, 80),
      location: String(meta.merchant.location || "").slice(0, 100),
      story: String(meta.merchant.story || "").slice(0, 1200),
      signature_dishes: (Array.isArray(meta.merchant.signature_dishes) ? meta.merchant.signature_dishes : []).map((item) => String(item || "").slice(0, 60)).filter(Boolean).slice(0, 10),
      contact: String(meta.merchant.contact || "").slice(0, 80),
    } : null,
    likes_count: likes.length,
    learns_count: learns.length,
    liked: Boolean(userId) && likes.includes(userId),
    learned: Boolean(userId) && learns.includes(userId),
    is_mine: Boolean(userId) && note.userId === userId,
    author_name: String(note.user?.displayName || meta.author_name || "厨友").slice(0, 30),
    created_at: note.createdAt,
    updated_at: note.updatedAt,
  };
}

kitchenRouter.get("/recipes", (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const cuisine = String(req.query.cuisine || "all").trim().slice(0, 20);
  return res.json({
    cuisines: KITCHEN_CUISINES,
    recipes: q || (cuisine && cuisine !== "all") ? searchKitchenRecipes(q, cuisine) : KITCHEN_RECIPES,
  });
});

kitchenRouter.post("/coach", async (req, res) => {
  const parsed = coachSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "输入格式不正确", details: parsed.error.flatten() });
  }
  try {
    const input = parsed.data;
    const result = await runKitchenCoach({
      mode: input.mode,
      recipe: input.recipe,
      recipeId: input.recipe_id,
      availableIngredients: input.available_ingredients,
      servings: input.servings,
      stepIndex: input.step_index,
      userMessage: input.user_message,
      history: input.history,
    });
    return res.json(result);
  } catch (error) {
    console.error("[kitchen/coach] 失败:", error?.message || error);
    return res.status(500).json({ error: "COACH_FAILED", message: "厨房搭子暂时没接上，请稍后再试" });
  }
});

kitchenRouter.get("/community", async (req, res) => {
  const kind = String(req.query.kind || "").trim();
  const sourceTypes = KITCHEN_SOURCE_TO_KIND[kind] ? [KITCHEN_KIND_SOURCE[kind]] : KITCHEN_SOURCES;
  const limit = Math.min(120, Math.max(1, Number(req.query.limit) || 60));
  try {
    const notes = await prisma.note.findMany({
      where: {
        sourceType: { in: sourceTypes },
        deletedAt: null,
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { user: { select: { displayName: true } } },
    });
    return res.json({ posts: notes.map((note) => serializePost(note, req.user.id)) });
  } catch (error) {
    console.error("[kitchen/community] 读取失败:", error?.message || error);
    return res.status(500).json({ error: "LOAD_FAILED", message: "厨房分享暂时没加载出来" });
  }
});

kitchenRouter.post("/community", async (req, res) => {
  const parsed = postSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "内容格式不正确", details: parsed.error.flatten() });
  }
  const post = parsed.data;
  const media = sanitizeMedia(post.media);
  const text = String(post.content || post.merchant?.story || "").trim();
  if (!text && media.length === 0) {
    return res.status(400).json({ error: "EMPTY_POST", message: "写一点内容，或上传一张图片/视频" });
  }
  if (post.kind === "merchant" && !String(post.merchant?.name || post.title || "").trim()) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "请填写商家名称" });
  }
  try {
    const title = String(
      post.title
      || post.dish_name
      || post.merchant?.name
      || (post.kind === "invention" ? "创意发明" : post.kind === "merchant" ? "商家后厨" : "实操心得")
    ).trim().slice(0, 80);
    const metadata = {
      kitchen_kind: post.kind,
      dish_name: String(post.dish_name || "").slice(0, 60),
      cuisine: String(post.cuisine || "").slice(0, 20),
      text: text.slice(0, 3000),
      media,
      ingredients: (post.ingredients || []).map((item) => String(item || "").trim().slice(0, 120)).filter(Boolean).slice(0, 20),
      steps: (post.steps || []).map((item) => String(item || "").trim().slice(0, 400)).filter(Boolean).slice(0, 20),
      merchant: post.kind === "merchant" ? {
        name: String(post.merchant?.name || post.title || "").slice(0, 80),
        location: String(post.merchant?.location || "").slice(0, 100),
        story: String(post.merchant?.story || post.content || "").slice(0, 1200),
        signature_dishes: (post.merchant?.signature_dishes || []).map((item) => String(item || "").trim().slice(0, 60)).filter(Boolean).slice(0, 10),
        contact: String(post.merchant?.contact || "").slice(0, 80),
      } : null,
      likes: [],
      learns: [],
      author_name: String(req.user.displayName || "厨友").slice(0, 30),
    };
    const note = await prisma.note.create({
      data: {
        userId: req.user.id,
        title,
        content: text.slice(0, 3000) || title,
        plainText: text.slice(0, 3000) || title,
        status: "ACTIVE",
        sourceType: KITCHEN_KIND_SOURCE[post.kind],
        metadata,
        tags: [post.kind === "insight" ? "实操心得" : post.kind === "invention" ? "创意发明" : "商家后厨", post.cuisine].filter(Boolean),
      },
      include: { user: { select: { displayName: true } } },
    });
    return res.status(201).json({ post: serializePost(note, req.user.id) });
  } catch (error) {
    console.error("[kitchen/community] 发布失败:", error?.message || error);
    return res.status(500).json({ error: "CREATE_FAILED", message: "发布失败，请稍后再试" });
  }
});

kitchenRouter.post("/community/:id/:action", async (req, res) => {
  const action = String(req.params.action || "");
  if (!["like", "learn"].includes(action)) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "不支持的操作" });
  }
  try {
    const note = await prisma.note.findFirst({
      where: { id: req.params.id, sourceType: { in: KITCHEN_SOURCES }, deletedAt: null },
      include: { user: { select: { displayName: true } } },
    });
    if (!note) return res.status(404).json({ error: "NOT_FOUND", message: "这条分享不存在或已删除" });
    const metadata = note.metadata && typeof note.metadata === "object" ? { ...note.metadata } : {};
    const field = action === "like" ? "likes" : "learns";
    const list = Array.isArray(metadata[field]) ? [...metadata[field]] : [];
    const index = list.indexOf(req.user.id);
    if (index >= 0) list.splice(index, 1);
    else list.push(req.user.id);
    metadata[field] = list.slice(0, 5000);
    const updated = await prisma.note.update({
      where: { id: note.id },
      data: { metadata },
      include: { user: { select: { displayName: true } } },
    });
    return res.json({ post: serializePost(updated, req.user.id) });
  } catch (error) {
    console.error("[kitchen/community] 互动失败:", error?.message || error);
    return res.status(500).json({ error: "ACTION_FAILED", message: "操作失败，请稍后再试" });
  }
});

kitchenRouter.delete("/community/:id", async (req, res) => {
  try {
    const note = await prisma.note.findFirst({
      where: { id: req.params.id, userId: req.user.id, sourceType: { in: KITCHEN_SOURCES }, deletedAt: null },
    });
    if (!note) return res.status(404).json({ error: "NOT_FOUND", message: "只能删除自己发布的内容" });
    await prisma.note.update({ where: { id: note.id }, data: { deletedAt: new Date(), status: "DELETED" } });
    return res.json({ ok: true });
  } catch (error) {
    console.error("[kitchen/community] 删除失败:", error?.message || error);
    return res.status(500).json({ error: "DELETE_FAILED", message: "删除失败，请稍后再试" });
  }
});
