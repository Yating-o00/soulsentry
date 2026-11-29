import { BUDDIES, BUDDY_TINTS } from "./buddies";
import { getCustomBuddies } from "./customBuddies";

export const HANDOFF_MAX_ITEMS = 12;

const BUILTIN_HINTS = {
  study: "学习计划、题目、复习资料",
  reading: "书单、阅读进度、读书笔记",
  travel: "行程、行前清单、目的地",
  morning: "作息安排、早起计划",
  running: "训练计划、跑步数据、身体状态",
};

function cleanText(value, max = 80) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanBookTitle(value) {
  return cleanText(value, 60)
    .replace(/^《|》$/g, "")
    .replace(/^["'「『]|["'」』]$/g, "")
    .trim();
}

/** 当前用户已认领、且不是当前搭子的其他搭子：作为接力目标。 */
export function listHandoffTargets(mine, fromBuddyId) {
  const profiles = mine?.buddies && typeof mine.buddies === "object" ? mine.buddies : {};
  const all = [
    ...BUDDIES.map((buddy) => ({ ...buddy, custom: false })),
    ...getCustomBuddies(mine),
  ];
  const seen = new Set();
  return all
    .filter((buddy) => {
      if (!buddy?.id || buddy.id === fromBuddyId || seen.has(buddy.id)) return false;
      if (profiles[buddy.id]?.status !== "active") return false;
      seen.add(buddy.id);
      return true;
    })
    .map((buddy) => ({
      id: buddy.id,
      name: cleanText(profiles[buddy.id]?.buddy_name || buddy.name, 20) || "搭子",
      hint: buddy.custom
        ? cleanText((Array.isArray(buddy.abilities) ? buddy.abilities[0] : "") || buddy.slogan || "自定义能力", 24)
        : BUILTIN_HINTS[buddy.id] || "它的专业领域",
      tint: buddy.tint || BUDDY_TINTS[buddy.id] || BUDDY_TINTS.study,
    }))
    .slice(0, 8);
}

/**
 * 从一段搭子回复里提取可以交接的条目：
 * - 读书搭子收书名（书名号优先，其次「书单：…」）；
 * - 其他搭子按行/分句抽重点。
 * 与后端 buddyHandoff.js 的提取规则保持一致，用户看到的预览就是真正会存下的内容。
 */
export function extractHandoffItems(text, targetId) {
  const source = String(text || "").replace(/```[\s\S]*?```/g, " ").slice(0, 8000);
  if (!source.trim()) return [];
  if (targetId === "reading") {
    const books = [];
    const seen = new Set();
    const push = (raw) => {
      const title = cleanBookTitle(raw);
      if (!title) return;
      const key = title.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      books.push({ title });
    };
    for (const match of source.matchAll(/《([^》\n]{1,50})》/g)) push(match[1]);
    for (const match of source.matchAll(/(?:书名|书单|阅读书目|推荐书目)\s*[:：]\s*([^\n]{1,120})/g)) {
      const line = match[1].split(/[。；;]/)[0];
      for (const part of line.split(/[、,，/]/)) push(part);
    }
    return books.slice(0, HANDOFF_MAX_ITEMS);
  }

  const lines = source
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/^#{1,6}\s*/, "")
        .replace(/^\s*(?:[-*•·]|\d+[.、)]|[一二三四五六七八九十]+[、.])\s*/, "")
        .trim()
    )
    .filter(Boolean);
  const pieces = lines.flatMap((line) => {
    if (line.length <= 80) return [line];
    return line.split(/[。；;]/).map((part) => part.trim()).filter(Boolean);
  });
  const seen = new Set();
  const items = [];
  for (const piece of pieces) {
    const title = cleanText(piece, 60);
    if (title.length < 2) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ title });
    if (items.length >= HANDOFF_MAX_ITEMS) break;
  }
  return items;
}
