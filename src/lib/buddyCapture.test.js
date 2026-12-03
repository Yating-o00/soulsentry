import test from "node:test";
import assert from "node:assert/strict";
import { buildReadingPatch } from "./buddyCapturePatch.js";

test("读书书单会去重后排进书架想读", () => {
  const result = buildReadingPatch(
    {
      current_book: "人类简史",
      shelf_want: ["活着"],
      shelf_done: [{ title: "百年孤独" }],
    },
    { want_books: ["《置身事内》", "原则", "置身事内"] },
    "2026-12-03"
  );
  assert.deepEqual(result.patch.shelf_want, ["活着", "置身事内", "原则"]);
  assert.match(result.details.join(" "), /已加入想读/);
});

test("模型把书单写成字符串时也能拆分入架", () => {
  const result = buildReadingPatch(
    { shelf_want: [] },
    { want_books: "《置身事内》《原则》" },
    "2026-12-03"
  );
  assert.deepEqual(result.patch.shelf_want, ["置身事内", "原则"]);
});

test("书单里的书都已在书架时不改动画架", () => {
  const result = buildReadingPatch(
    { current_book: "人类简史", shelf_want: ["活着"] },
    { want_books: ["人类简史", "活着"] },
    "2026-12-03"
  );
  assert.equal(result.patch.shelf_want, undefined);
});
