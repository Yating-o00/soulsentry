// 匿名心事墙：用 BuddyMaterial 的隐藏行存帖子和回应，不新增表结构。
// 对外只返回匿名别名，不返回 userId、邮箱、手机号或其他账号信息。
import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";

export const PSYCHOLOGY_WALL_BUDDY_ID = "__psychology_wall__";
export const PSYCHOLOGY_WALL_POST_TYPE = "application/x-psychology-wall-post";
export const PSYCHOLOGY_WALL_REPLY_TYPE = "application/x-psychology-wall-reply";

const ADJECTIVES = ["安静的", "温柔的", "勇敢的", "慢热的", "明亮的", "清醒的", "柔软的", "坚定的"];
const NOUNS = ["青竹", "小岛", "晚风", "灯塔", "云朵", "溪流", "松果", "星光", "纸船", "山谷"];

function hashInt(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function anonymousAlias(userId) {
  const hash = hashInt(String(userId || "anonymous"));
  return `${ADJECTIVES[hash % ADJECTIVES.length]}${NOUNS[Math.floor(hash / ADJECTIVES.length) % NOUNS.length]}`;
}

function safeParse(text) {
  try {
    const value = JSON.parse(text || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function serializePost(row, replies) {
  const data = safeParse(row.text);
  return {
    id: row.id,
    alias: String(data.alias || row.name || "匿名"),
    body: String(data.body || ""),
    emotion: String(data.emotion || ""),
    created_at: row.createdAt,
    reply_count: replies.length,
    replies,
  };
}

function serializeReply(row) {
  const data = safeParse(row.text);
  return {
    id: row.id,
    alias: String(data.alias || row.name || "匿名"),
    body: String(data.body || ""),
    created_at: row.createdAt,
  };
}

export async function createPsychologyWallPost({ userId, body, emotion }) {
  const alias = anonymousAlias(userId);
  const row = await prisma.buddyMaterial.create({
    data: {
      userId,
      buddyId: PSYCHOLOGY_WALL_BUDDY_ID,
      name: alias.slice(0, 20),
      fileType: PSYCHOLOGY_WALL_POST_TYPE,
      text: JSON.stringify({
        body: String(body || "").slice(0, 800),
        emotion: String(emotion || "").slice(0, 20),
        alias,
        created_at: new Date().toISOString(),
      }),
    },
  });
  return serializePost(row, []);
}

export async function createPsychologyWallReply({ userId, postId, body }) {
  const post = await prisma.buddyMaterial.findFirst({
    where: { id: postId, buddyId: PSYCHOLOGY_WALL_BUDDY_ID, fileType: PSYCHOLOGY_WALL_POST_TYPE },
  });
  if (!post) return null;
  const alias = anonymousAlias(userId);
  const row = await prisma.buddyMaterial.create({
    data: {
      userId,
      buddyId: PSYCHOLOGY_WALL_BUDDY_ID,
      name: alias.slice(0, 20),
      fileType: PSYCHOLOGY_WALL_REPLY_TYPE,
      text: JSON.stringify({
        postId,
        body: String(body || "").slice(0, 600),
        alias,
        created_at: new Date().toISOString(),
      }),
    },
  });
  return serializeReply(row);
}

export async function listPsychologyWall({ limit = 40 } = {}) {
  const posts = await prisma.buddyMaterial.findMany({
    where: { buddyId: PSYCHOLOGY_WALL_BUDDY_ID, fileType: PSYCHOLOGY_WALL_POST_TYPE },
    orderBy: { createdAt: "desc" },
    take: Math.min(60, Math.max(1, Number(limit) || 40)),
  });
  if (posts.length === 0) return [];
  const postIds = new Set(posts.map((row) => row.id));
  const replies = await prisma.buddyMaterial.findMany({
    where: { buddyId: PSYCHOLOGY_WALL_BUDDY_ID, fileType: PSYCHOLOGY_WALL_REPLY_TYPE },
    orderBy: { createdAt: "asc" },
    take: 400,
  });
  const grouped = new Map();
  for (const row of replies) {
    const data = safeParse(row.text);
    if (!postIds.has(data.postId)) continue;
    if (!grouped.has(data.postId)) grouped.set(data.postId, []);
    grouped.get(data.postId).push(serializeReply(row));
  }
  return posts.map((post) => serializePost(post, grouped.get(post.id) || []));
}

export async function deletePsychologyWallPost({ userId, postId }) {
  const post = await prisma.buddyMaterial.findFirst({
    where: { id: postId, userId, buddyId: PSYCHOLOGY_WALL_BUDDY_ID, fileType: PSYCHOLOGY_WALL_POST_TYPE },
  });
  if (!post) return false;
  const replies = await prisma.buddyMaterial.findMany({
    where: { buddyId: PSYCHOLOGY_WALL_BUDDY_ID, fileType: PSYCHOLOGY_WALL_REPLY_TYPE },
  });
  const replyIds = replies
    .filter((row) => safeParse(row.text).postId === postId)
    .map((row) => row.id);
  if (replyIds.length > 0) {
    await prisma.buddyMaterial.deleteMany({ where: { id: { in: replyIds } } });
  }
  await prisma.buddyMaterial.delete({ where: { id: post.id } });
  return true;
}

export function isPsychologyWallRow(row) {
  return row?.fileType === PSYCHOLOGY_WALL_POST_TYPE
    || row?.fileType === PSYCHOLOGY_WALL_REPLY_TYPE
    || row?.buddyId === PSYCHOLOGY_WALL_BUDDY_ID;
}
