// 搭子之间的「接力」：一颗搭子产出的内容，经用户确认后交给另一颗搭子继续跟进。
// 只经过用户显式确认的单条交接，不读取源搭子的聊天、档案或资料，保持领域隔离。
import crypto from "node:crypto";

export const MAX_HANDOFF_ITEMS = 12;
const MAX_INBOX = 20;
const MAX_SHELF_WANT = 100;

// 内置搭子各自负责的东西：既用于让模型知道「该交给谁」，也用于前端选择目标时的说明。
export const HANDOFF_BUILTINS = {
  study: { name: "学习搭子", hint: "学习计划、题目、复习资料" },
  reading: { name: "读书搭子", hint: "书单、阅读进度、读书笔记" },
  travel: { name: "旅游搭子", hint: "行程、行前清单、目的地" },
  morning: { name: "早起搭子", hint: "作息安排、早起计划" },
  running: { name: "跑步搭子", hint: "训练计划、跑步数据、身体状态" },
};

function cleanText(value, max = 80) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanMultiline(value, max = 1200) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/\r/g, "")
    .trim()
    .slice(0, max);
}

/** 目标搭子把接力内容变成可执行方案后的结构化清洗。 */
export function sanitizeHandoffPlan(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const planType = ["week_menu", "study_plan", "reading_plan", "travel_plan", "training_plan", "general"].includes(data.plan_type)
    ? data.plan_type
    : "general";
  return {
    reply: cleanText(data.reply, 300),
    title: cleanText(data.title, 60) || "接力方案",
    summary: cleanText(data.summary, 400),
    plan_type: planType,
    sections: (Array.isArray(data.sections) ? data.sections : [])
      .slice(0, 10)
      .map((section) => ({
        title: cleanText(section?.title, 30),
        content: cleanMultiline(section?.content, 700),
        items: (Array.isArray(section?.items) ? section.items : [])
          .map((item) => cleanText(item, 160))
          .filter(Boolean)
          .slice(0, 8),
      }))
      .filter((section) => section.title && (section.content || section.items.length > 0)),
    checklist: (Array.isArray(data.checklist) ? data.checklist : [])
      .map((item) => cleanText(item, 120))
      .filter(Boolean)
      .slice(0, 20),
    notes: (Array.isArray(data.notes) ? data.notes : [])
      .map((item) => cleanText(item, 160))
      .filter(Boolean)
      .slice(0, 8),
  };
}

function cleanBookTitle(value) {
  return cleanText(value, 60).replace(/^《|》$/g, "").replace(/^["'「『]|["'」』]$/g, "").trim();
}

export function listHandoffTargets(extra, excludeId) {
  const profiles = extra?.buddy_profiles && typeof extra.buddy_profiles === "object" ? extra.buddy_profiles : {};
  const customs = extra?.custom_buddies && typeof extra.custom_buddies === "object" ? extra.custom_buddies : {};
  const targets = [];
  const seen = new Set();
  for (const [id, meta] of Object.entries(HANDOFF_BUILTINS)) {
    if (id === excludeId) continue;
    const profile = profiles[id];
    if (!profile || profile.status !== "active") continue;
    targets.push({ id, name: cleanText(profile.buddy_name, 20) || meta.name, hint: meta.hint });
    seen.add(id);
  }
  for (const [id, buddy] of Object.entries(customs)) {
    if (id === excludeId || seen.has(id)) continue;
    const profile = profiles[id];
    if (!profile || profile.status !== "active" || !buddy || typeof buddy !== "object") continue;
    const hint = cleanText(
      (Array.isArray(buddy.abilities) ? buddy.abilities[0] : "") || buddy.slogan || "自定义能力",
      24
    );
    targets.push({ id, name: cleanText(buddy.name || profile.buddy_name, 20) || "自定义搭子", hint });
  }
  return targets.slice(0, 8);
}

/** 读书目标只收书名；其他搭子保留条目 + 可选说明。 */
export function sanitizeHandoffItems(items, targetId) {
  const list = Array.isArray(items) ? items : [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : { title: raw };
    const rawTitle = cleanText(value.title, 60);
    // 读书目标在去重前就剥掉书名号，避免《x》和 x 被当成两本书
    const title = targetId === "reading" ? cleanBookTitle(rawTitle) : rawTitle;
    if (!title) continue;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const note = cleanText(value.note, 100);
    out.push({
      title,
      ...(note ? { note } : {}),
    });
    if (out.length >= MAX_HANDOFF_ITEMS) break;
  }
  return out.filter((item) => item.title);
}

/** 从一段搭子回复里提取可交接的条目：读书抽书名，其他搭子按行/分句抽重点。 */
export function extractHandoffItems(text, targetId) {
  const source = String(text || "").replace(/```[\s\S]*?```/g, " ").slice(0, 8000);
  if (!source.trim()) return [];
  if (targetId === "reading") {
    const books = [];
    const seen = new Set();
    const push = (raw) => {
      const title = cleanBookTitle(raw);
      if (title.length < 1) return;
      const key = title.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      books.push({ title });
    };
    for (const match of source.matchAll(/《([^》\n]{1,50})》/g)) push(match[1]);
    // 没有书名号时只认「书名：…」这类明确标记，避免把普通句子当书名；
    // 先截到句子结束，防止把「；其他先不看」之类的叮嘱也当书名。
    for (const match of source.matchAll(/(?:书名|书单|阅读书目|推荐书目)\s*[:：]\s*([^\n]{1,120})/g)) {
      const line = match[1].split(/[。；;]/)[0];
      for (const part of line.split(/[、,，/]/)) push(part);
    }
    return books.slice(0, MAX_HANDOFF_ITEMS);
  }

  const lines = source
    .split(/\n+/)
    .map((line) => line.replace(/^#{1,6}\s*/, "").replace(/^\s*(?:[-*•·]|\d+[.、)]|[一二三四五六七八九十]+[、.])\s*/, "").trim())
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
    if (items.length >= MAX_HANDOFF_ITEMS) break;
  }
  return items;
}

/**
 * 模型提出的接力建议要过一遍白名单：目标必须是用户已认领的搭子，
 * 条目必须非空，避免模型编造一颗不存在的搭子或空交接。
 */
export function sanitizeHandoffSuggestion(raw, targets = []) {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch (_error) {
      return null;
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const allowed = Array.isArray(targets) ? targets : [];
  const toId = cleanText(value.to_buddy_id || value.to_buddy || value.buddy_id, 64);
  const target = allowed.find((item) => item.id === toId);
  if (!target) return null;
  const items = sanitizeHandoffItems(value.items, toId);
  if (items.length === 0) return null;
  return {
    to_buddy_id: target.id,
    to_buddy_name: target.name,
    title: cleanText(value.title, 30) || `交给${target.name}`,
    summary: cleanText(value.summary, 80),
    items: items.slice(0, 8),
  };
}

export function buildHandoffRecord({
  fromBuddyId,
  fromBuddyName,
  toBuddyId,
  toBuddyName,
  title,
  summary,
  items,
  sourceText = "",
}) {
  const cleanItems = sanitizeHandoffItems(items, toBuddyId);
  return {
    id: `ho_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
    from_buddy_id: fromBuddyId,
    from_buddy_name: cleanText(fromBuddyName, 20) || "搭子",
    to_buddy_id: toBuddyId,
    to_buddy_name: cleanText(toBuddyName, 20) || "搭子",
    title: cleanText(title, 30) || `来自${cleanText(fromBuddyName, 20) || "搭子"}的接力`,
    summary: cleanText(summary, 120),
    items: cleanItems,
    // 目标搭子要基于完整内容生成可执行方案，不能只看到 200 字摘要；
    // 状态体积由 applyHandoffToState 控制（只保留最近几条的全文）。
    source_text: cleanMultiline(sourceText, 8000),
    source_preview: cleanText(sourceText, 200),
    status: "unread",
    at: new Date().toISOString(),
  };
}

/**
 * 把交接写进目标搭子的板块状态：
 * - 所有搭子都收到一条 inbox 接力卡；
 * - 读书搭子额外把书排进「想读」队列（去重，避开在读和读完）；
 * - 其他搭子保持各自的领域数据不被猜测性改写。
 */
export function applyHandoffToState(state, record, targetId) {
  const base = state && typeof state === "object" && !Array.isArray(state) ? state : {};
  const inbox = Array.isArray(base.inbox) ? base.inbox.filter((item) => item && typeof item === "object") : [];
  const nextInbox = [record, ...inbox].slice(0, MAX_INBOX).map((item, index) => {
    if (index < 3) return item;
    // 旧接力只保留摘要，避免 20 条 × 全文撑爆搭子状态（状态接口上限 6 万字）。
    return {
      ...item,
      source_text: undefined,
      ...(item.result ? { result: { ...item.result, sections: [], checklist: [], notes: [] } } : {}),
    };
  });
  const next = {
    ...base,
    inbox: nextInbox,
  };
  const applied = { reading_books: 0 };

  if (targetId === "reading") {
    const currentBook = cleanBookTitle(base.current_book);
    const want = (Array.isArray(base.shelf_want) ? base.shelf_want : [])
      .map((title) => cleanBookTitle(title))
      .filter(Boolean);
    const done = new Set(
      (Array.isArray(base.shelf_done) ? base.shelf_done : [])
        .map((item) => cleanBookTitle(item?.title))
        .filter(Boolean)
        .map((title) => title.toLowerCase())
    );
    const reading = Array.isArray(base.shelf_reading)
      ? base.shelf_reading.map((title) => cleanBookTitle(title)).filter(Boolean)
      : [
          ...(currentBook ? [currentBook] : []),
          ...Object.keys(base.reading_progress && typeof base.reading_progress === "object" ? base.reading_progress : {})
            .map((title) => cleanBookTitle(title))
            .filter(Boolean),
        ];
    const existing = new Set(
      [...want, ...reading, ...(currentBook ? [currentBook] : [])].map((title) => title.toLowerCase())
    );
    const added = [];
    for (const item of record.items) {
      const title = cleanBookTitle(item.title);
      if (!title) continue;
      const key = title.toLowerCase();
      if (existing.has(key) || done.has(key)) continue;
      existing.add(key);
      added.push(title);
    }
    if (added.length > 0) {
      next.shelf_want = [...want, ...added].slice(-MAX_SHELF_WANT);
      applied.reading_books = added.length;
    }
  }

  return { state: next, applied };
}
