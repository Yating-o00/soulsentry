// 自定义搭子的资料库检索：
// 用户上传的资料不是只读一遍就结束——聊到相关问题时，从整颗搭子的资料里
// 找出最相关的片段，连同来源名称一起交给模型，让搭子越用越像这个领域的专家。
// 不引入向量库：中文按 2-4 字片段、英文按词做轻量词法匹配，足够在单用户资料量级下工作。

import { prisma } from "../lib/prisma.js";
import { isHiddenMaterialRow } from "./materialScopes.js";

const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 120;
const MAX_MATERIALS = 60;
const MAX_CHUNKS_PER_MATERIAL = 2;
const DEFAULT_MAX_CHARS = 7000;

const STOPWORDS = new Set([
  "的", "了", "和", "与", "及", "或", "是", "在", "有", "我", "你", "他", "她", "它",
  "我们", "你们", "他们", "这个", "那个", "这些", "那些", "一个", "一种", "什么",
  "怎么", "怎样", "如何", "可以", "需要", "应该", "以及", "还是", "已经", "因为",
  "所以", "但是", "如果", "然后", "现在", "请", "帮", "帮我", "一下", "一些",
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "is", "are",
]);

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

/** 把长资料切成带重叠的片段，避免关键句被截断。 */
export function chunkText(text, { size = CHUNK_SIZE, overlap = CHUNK_OVERLAP } = {}) {
  const raw = normalizeText(text);
  if (!raw) return [];
  const safeSize = Math.max(200, Math.min(2000, Number(size) || CHUNK_SIZE));
  const safeOverlap = Math.max(0, Math.min(safeSize - 50, Number(overlap) || 0));
  if (raw.length <= safeSize) return [raw];
  const chunks = [];
  const step = safeSize - safeOverlap;
  for (let start = 0; start < raw.length; start += step) {
    const end = Math.min(raw.length, start + safeSize);
    chunks.push(raw.slice(start, end));
    if (end >= raw.length) break;
  }
  return chunks;
}

/** 中文用 2-4 字片段，英文/数字按词，过滤常见虚词。 */
export function tokenizeQuery(query) {
  const text = normalizeText(query).toLowerCase();
  if (!text) return [];
  const tokens = new Set();
  const segments = text.match(/[一-鿿]+|[a-z0-9][a-z0-9._-]*/g) || [];
  for (const segment of segments) {
    if (/^[a-z0-9]/.test(segment)) {
      if (segment.length >= 2 && !STOPWORDS.has(segment)) tokens.add(segment);
      continue;
    }
    if (segment.length <= 4) {
      if (!STOPWORDS.has(segment)) tokens.add(segment);
      continue;
    }
    for (let size = 2; size <= 4; size += 1) {
      for (let index = 0; index + size <= segment.length; index += 1) {
        const token = segment.slice(index, index + size);
        if (!STOPWORDS.has(token)) tokens.add(token);
      }
    }
  }
  return [...tokens].slice(0, 60);
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index >= 0 && count < 8) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/**
 * 按与问题的相关度挑片段；没有命中时退回最新资料，保证搭子至少有可用上下文。
 * @returns {{ chunks: Array<{name:string,text:string,score:number}>, sources: string[] }}
 */
export function rankMaterialChunks(materials = [], query = "", { limit = 6, featureId = null } = {}) {
  const tokens = tokenizeQuery(query);
  const candidates = [];
  for (const material of Array.isArray(materials) ? materials : []) {
    if (!material || !normalizeText(material.text)) continue;
    const name = normalizeText(material.name).slice(0, 120) || "资料";
    const chunks = chunkText(material.text);
    chunks.forEach((chunk, index) => {
      const lower = chunk.toLowerCase();
      const titleHit = tokens.reduce((sum, token) => sum + countOccurrences(name.toLowerCase(), token) * 3, 0);
      const bodyHit = tokens.reduce((sum, token) => sum + countOccurrences(lower, token) * Math.min(3, token.length), 0);
      const featureBonus = featureId && String(material.buddyId || "").endsWith(`::feature::${featureId}`) ? 8 : 0;
      const relevance = titleHit + bodyHit + featureBonus;
      candidates.push({
        materialId: material.id || "",
        name,
        text: chunk,
        index,
        createdAt: material.createdAt ? new Date(material.createdAt).getTime() || 0 : 0,
        relevance,
        score: relevance + (index === 0 ? 1 : 0),
      });
    });
  }
  if (candidates.length === 0) return { chunks: [], sources: [] };

  const ranked = [...candidates].sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
  const selected = [];
  const perMaterial = new Map();
  for (const chunk of ranked) {
    if (selected.length >= limit) break;
    if (tokens.length > 0 && chunk.relevance <= 0) break;
    const used = perMaterial.get(chunk.name) || 0;
    if (used >= MAX_CHUNKS_PER_MATERIAL) continue;
    perMaterial.set(chunk.name, used + 1);
    selected.push(chunk);
  }

  // 问题没有命中任何关键词：按最新资料取片段，而不是空手回答。
  if (selected.length === 0) {
    const latest = [...candidates].sort((a, b) => b.createdAt - a.createdAt);
    const byName = new Map();
    for (const chunk of latest) {
      if (selected.length >= limit) break;
      const used = byName.get(chunk.name) || 0;
      if (used >= 1) continue;
      byName.set(chunk.name, 1);
      selected.push(chunk);
    }
  }

  const sources = [...new Set(selected.map((chunk) => chunk.name))];
  return { chunks: selected, sources };
}

function formatChunks(chunks, maxChars = DEFAULT_MAX_CHARS) {
  const parts = [];
  let total = 0;
  for (const chunk of chunks) {
    const block = `【${chunk.name}】\n${chunk.text}`;
    if (total + block.length > maxChars) {
      const room = Math.max(0, maxChars - total - 16);
      if (room < 80) break;
      parts.push(block.slice(0, room));
      break;
    }
    parts.push(block);
    total += block.length;
  }
  return parts.join("\n\n");
}

/**
 * 读取一颗自定义搭子的资料库（含它在各个智能功能里上传的资料），
 * 根据当前问题挑选最相关的片段。
 */
export async function loadBuddyKnowledge({
  userId,
  buddyId,
  featureId = null,
  query = "",
  maxChars = DEFAULT_MAX_CHARS,
  limit = 6,
} = {}) {
  if (!userId || !buddyId) return { text: "", sources: [], total: 0 };
  const rows = await prisma.buddyMaterial.findMany({
    where: {
      userId,
      OR: [
        { buddyId },
        { buddyId: { startsWith: `${buddyId}::feature::` } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: MAX_MATERIALS,
    select: { id: true, name: true, text: true, buddyId: true, fileType: true, createdAt: true },
  });
  // 论文工作稿是用户在左侧编辑的草稿，不应当成「参考资料」混进对话上下文。
  const usableRows = rows.filter((row) => !isHiddenMaterialRow(row));
  if (usableRows.length === 0) return { text: "", sources: [], total: 0 };
  const materials = usableRows.map((row) => ({
    ...row,
    ownerBuddyId: buddyId,
  }));
  const { chunks, sources } = rankMaterialChunks(materials, query, { limit, featureId });
  return {
    text: formatChunks(chunks, maxChars),
    sources,
    total: usableRows.length,
  };
}

/**
 * 用户明确要「全文 / 原文」时，找出最匹配的一份已上传资料。
 * 只返回资料的定位信息，不把几十万字塞进对话状态；前端按 material_id 读取全文。
 */
export async function findBuddyFullTextSource({
  userId,
  buddyId,
  featureId = null,
  query = "",
} = {}) {
  if (!userId || !buddyId) return null;
  const rows = await prisma.buddyMaterial.findMany({
    where: {
      userId,
      OR: [
        { buddyId },
        { buddyId: { startsWith: `${buddyId}::feature::` } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: MAX_MATERIALS,
    select: { id: true, name: true, text: true, buddyId: true, fileType: true, createdAt: true },
  });
  const materials = rows
    .filter((row) => !isHiddenMaterialRow(row) && normalizeText(row.text).length >= 100)
    .map((row) => ({ ...row, ownerBuddyId: buddyId }));
  if (materials.length === 0) return null;

  const { chunks } = rankMaterialChunks(materials, query, { limit: 8, featureId });
  // rankMaterialChunks 在完全没命中时会按时间给最新资料；这里保留 relevance 供调用方判断。
  const best = [...chunks].sort((a, b) => b.relevance - a.relevance || b.createdAt - a.createdAt)[0]
    || chunks[0]
    || null;
  if (!best) return null;
  const row = materials.find((material) => material.id && material.id === best.materialId)
    || materials.find((material) => normalizeText(material.name).slice(0, 120) === best.name)
    || materials[0];
  const text = String(row?.text || "");
  if (!row?.id || !text.trim()) return null;
  const name = normalizeText(row.name).slice(0, 120) || "已上传资料";
  // 用户点名了这份资料（如「把《XX 报告》原文发我」）时，优先于网页来源。
  const plainName = name.replace(/\.[a-z0-9]{1,8}$/i, "").trim();
  const mentioned = plainName.length >= 4 && String(query || "").includes(plainName);
  return {
    material_id: row.id,
    name,
    chars: text.length,
    relevance: Number(best.relevance) || 0,
    mentioned,
  };
}
