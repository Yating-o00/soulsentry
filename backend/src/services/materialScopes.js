// BuddyMaterial 里的隐藏行：论文工作稿、读书对话存档等不应当成普通资料。
export const PAPER_DRAFT_FILE_TYPE = "application/x-paper-draft";
export const PAPER_DRAFT_PREFIX = "paper-draft::";
export const CHAT_ARCHIVE_FILE_TYPE = "application/x-buddy-chat-archive";
export const CHAT_ARCHIVE_PREFIX = "reading-chat::";

export function isPaperDraftRow(row) {
  return row?.fileType === PAPER_DRAFT_FILE_TYPE
    || String(row?.name || "").startsWith(PAPER_DRAFT_PREFIX);
}

export function isChatArchiveRow(row) {
  return row?.fileType === CHAT_ARCHIVE_FILE_TYPE
    || String(row?.name || "").startsWith(CHAT_ARCHIVE_PREFIX);
}

export function isHiddenMaterialRow(row) {
  return isPaperDraftRow(row) || isChatArchiveRow(row);
}

/** Prisma where 片段：排除所有隐藏行，同时保留 fileType 为 NULL 的正常资料。 */
export function excludeHiddenMaterials() {
  return {
    OR: [
      { fileType: null },
      { fileType: { notIn: [PAPER_DRAFT_FILE_TYPE, CHAT_ARCHIVE_FILE_TYPE] } },
    ],
  };
}
