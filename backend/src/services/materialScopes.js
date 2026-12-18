// BuddyMaterial 里的隐藏行：论文工作稿、读书对话存档等不应当成普通资料。
export const PAPER_DRAFT_FILE_TYPE = "application/x-paper-draft";
export const PAPER_DRAFT_PREFIX = "paper-draft::";
export const CHAT_ARCHIVE_FILE_TYPE = "application/x-buddy-chat-archive";
export const CHAT_ARCHIVE_PREFIX = "reading-chat::";
// 心理搭子的匿名心事墙同样藏在 BuddyMaterial 里，不能混进搭子资料。
export const PSYCHOLOGY_WALL_POST_FILE_TYPE = "application/x-psychology-wall-post";
export const PSYCHOLOGY_WALL_REPLY_FILE_TYPE = "application/x-psychology-wall-reply";

export function isPaperDraftRow(row) {
  return row?.fileType === PAPER_DRAFT_FILE_TYPE
    || String(row?.name || "").startsWith(PAPER_DRAFT_PREFIX);
}

export function isChatArchiveRow(row) {
  return row?.fileType === CHAT_ARCHIVE_FILE_TYPE
    || String(row?.name || "").startsWith(CHAT_ARCHIVE_PREFIX);
}

export function isPsychologyWallRow(row) {
  return row?.fileType === PSYCHOLOGY_WALL_POST_FILE_TYPE
    || row?.fileType === PSYCHOLOGY_WALL_REPLY_FILE_TYPE;
}

export function isHiddenMaterialRow(row) {
  return isPaperDraftRow(row) || isChatArchiveRow(row) || isPsychologyWallRow(row);
}

/** Prisma where 片段：排除所有隐藏行，同时保留 fileType 为 NULL 的正常资料。 */
export function excludeHiddenMaterials() {
  return {
    OR: [
      { fileType: null },
      { fileType: { notIn: [PAPER_DRAFT_FILE_TYPE, CHAT_ARCHIVE_FILE_TYPE, PSYCHOLOGY_WALL_POST_FILE_TYPE, PSYCHOLOGY_WALL_REPLY_FILE_TYPE] } },
    ],
  };
}
