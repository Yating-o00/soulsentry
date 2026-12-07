import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAT_ARCHIVE_FILE_TYPE,
  PAPER_DRAFT_FILE_TYPE,
  PSYCHOLOGY_WALL_POST_FILE_TYPE,
  PSYCHOLOGY_WALL_REPLY_FILE_TYPE,
  excludeHiddenMaterials,
  isChatArchiveRow,
  isHiddenMaterialRow,
  isPaperDraftRow,
} from "./materialScopes.js";

test("资料列表会同时排除论文工作稿和读书对话存档", () => {
  assert.equal(isChatArchiveRow({ fileType: CHAT_ARCHIVE_FILE_TYPE }), true);
  assert.equal(isChatArchiveRow({ name: "reading-chat::x::1" }), true);
  assert.equal(isPaperDraftRow({ fileType: PAPER_DRAFT_FILE_TYPE }), true);
  assert.equal(isHiddenMaterialRow({ fileType: CHAT_ARCHIVE_FILE_TYPE }), true);
  assert.equal(isHiddenMaterialRow({ fileType: PSYCHOLOGY_WALL_POST_FILE_TYPE }), true);
  assert.equal(isHiddenMaterialRow({ fileType: PSYCHOLOGY_WALL_REPLY_FILE_TYPE }), true);
  assert.equal(isHiddenMaterialRow({ fileType: null }), false);
  const where = excludeHiddenMaterials();
  assert.equal(where.OR[0].fileType, null);
  assert.deepEqual(where.OR[1].fileType.notIn, [PAPER_DRAFT_FILE_TYPE, CHAT_ARCHIVE_FILE_TYPE, PSYCHOLOGY_WALL_POST_FILE_TYPE, PSYCHOLOGY_WALL_REPLY_FILE_TYPE]);
});
