// 论文工作稿存在 BuddyMaterial 的隐藏行里：用固定 fileType 识别，
// 资料列表、资料检索和上下文注入都要把它排除，避免工作稿被当成参考原文。
export {
  PAPER_DRAFT_FILE_TYPE,
  PAPER_DRAFT_PREFIX,
  isPaperDraftRow,
} from "./materialScopes.js";
import { PAPER_DRAFT_PREFIX, excludeHiddenMaterials } from "./materialScopes.js";

export function paperDraftName(materialId) {
  return `${PAPER_DRAFT_PREFIX}${materialId}`;
}

/** Prisma where 片段：排除工作稿和对话存档，同时保留 fileType 为 NULL 的正常资料。 */
export function excludePaperDrafts() {
  return excludeHiddenMaterials();
}
