// 论文工作稿存在 BuddyMaterial 的隐藏行里：用固定 fileType 识别，
// 资料列表、资料检索和上下文注入都要把它排除，避免工作稿被当成参考原文。
export const PAPER_DRAFT_FILE_TYPE = "application/x-paper-draft";
export const PAPER_DRAFT_PREFIX = "paper-draft::";

export function isPaperDraftRow(row) {
  return row?.fileType === PAPER_DRAFT_FILE_TYPE
    || String(row?.name || "").startsWith(PAPER_DRAFT_PREFIX);
}

export function paperDraftName(materialId) {
  return `${PAPER_DRAFT_PREFIX}${materialId}`;
}

/** Prisma where 片段：排除工作稿，同时保留 fileType 为 NULL 的正常资料。 */
export function excludePaperDrafts() {
  return {
    OR: [
      { fileType: null },
      { fileType: { not: PAPER_DRAFT_FILE_TYPE } },
    ],
  };
}
