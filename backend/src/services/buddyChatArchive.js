// 读书搭子的完整对话存档：
// 主聊天只保留最近 40 条在搭子状态里，状态接口又有体积上限；
// 这里把「在读」的每一轮对话落进 BuddyMaterial 的隐藏行，按书分组、按行存 JSON，
// 不新增表结构，也不会混进资料列表或资料检索。
import { prisma } from "../lib/prisma.js";
import { CHAT_ARCHIVE_FILE_TYPE, CHAT_ARCHIVE_PREFIX } from "./materialScopes.js";

const MAX_ROW_CHARS = 180000;
const MAX_APPEND_MESSAGES = 60;

function cleanMultiline(value, max = 3000) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

export function chatArchiveBookKey(book) {
  return encodeURIComponent(String(book || "未命名").trim().slice(0, 80) || "未命名");
}

function archiveName(bookKey, part) {
  return `${CHAT_ARCHIVE_PREFIX}${bookKey}::${part}`;
}

function normalizeMessage(message, book) {
  const role = message?.role === "user" ? "user" : "buddy";
  const content = cleanMultiline(message?.content, 3000);
  if (!content) return null;
  const at = String(message?.at || new Date().toISOString()).slice(0, 40);
  return { role, content, at, book: String(book || "").slice(0, 80) };
}

function messageKey(message) {
  return `${message.at}|${message.role}|${message.content.slice(0, 160)}`;
}

function parseRowMessages(text) {
  const messages = [];
  for (const line of String(text || "").split("\n")) {
    const source = line.trim();
    if (!source) continue;
    try {
      const value = JSON.parse(source);
      if (value && (value.role === "user" || value.role === "buddy") && value.content) {
        messages.push({
          role: value.role,
          content: String(value.content).slice(0, 3000),
          at: String(value.at || "").slice(0, 40),
          book: String(value.book || "").slice(0, 80),
        });
      }
    } catch (_error) {
      // 单行损坏不影响整段存档
    }
  }
  return messages;
}

function bookRows(rows, bookKey) {
  const prefix = `${CHAT_ARCHIVE_PREFIX}${bookKey}::`;
  return rows.filter((row) => String(row.name || "").startsWith(prefix));
}

/** 追加一轮或多轮对话；按 at+role+content 去重，重复调用不会产生重复气泡。 */
export async function appendReadingChatArchive({ userId, buddyId, book, messages } = {}) {
  if (!userId || !buddyId) return { added: 0, total: 0 };
  const list = (Array.isArray(messages) ? messages : [])
    .slice(0, MAX_APPEND_MESSAGES)
    .map((message) => normalizeMessage(message, book))
    .filter(Boolean);
  if (list.length === 0) return { added: 0, total: 0 };

  const bookKey = chatArchiveBookKey(book);
  const rows = await prisma.buddyMaterial.findMany({
    where: { userId, buddyId, fileType: CHAT_ARCHIVE_FILE_TYPE },
    orderBy: { createdAt: "desc" },
  });
  const currentRows = bookRows(rows, bookKey);
  const seen = new Set();
  for (const row of currentRows) {
    for (const message of parseRowMessages(row.text)) seen.add(messageKey(message));
  }
  const fresh = list.filter((message) => !seen.has(messageKey(message)));
  if (fresh.length === 0) return { added: 0, total: seen.size };

  const lines = fresh.map((message) => JSON.stringify(message)).join("\n");
  const latest = currentRows[0] || null;
  const currentText = String(latest?.text || "");
  if (!latest || currentText.length + lines.length + 1 > MAX_ROW_CHARS) {
    await prisma.buddyMaterial.create({
      data: {
        userId,
        buddyId,
        name: archiveName(bookKey, currentRows.length + 1),
        fileUrl: null,
        fileType: CHAT_ARCHIVE_FILE_TYPE,
        text: lines,
      },
    });
  } else {
    await prisma.buddyMaterial.update({
      where: { id: latest.id },
      data: { text: `${currentText}\n${lines}` },
    });
  }
  return { added: fresh.length, total: seen.size + fresh.length };
}

/** 读取一本书的全部对话，按时间正序返回。 */
export async function loadReadingChatArchive({ userId, buddyId, book } = {}) {
  if (!userId || !buddyId) return { messages: [], total: 0 };
  const bookKey = chatArchiveBookKey(book);
  const rows = await prisma.buddyMaterial.findMany({
    where: { userId, buddyId, fileType: CHAT_ARCHIVE_FILE_TYPE },
    orderBy: { createdAt: "asc" },
  });
  const seen = new Set();
  const messages = [];
  for (const row of bookRows(rows, bookKey)) {
    for (const message of parseRowMessages(row.text)) {
      const key = messageKey(message);
      if (seen.has(key)) continue;
      seen.add(key);
      messages.push(message);
    }
  }
  messages.sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
  return { messages, total: messages.length };
}
