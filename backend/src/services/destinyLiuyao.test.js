import test from "node:test";
import assert from "node:assert/strict";
import { castLiuyao, summarizeLiuyaoForPrompt } from "./destinyLiuyao.js";

test("六次铜钱值装成本卦与变卦，并给出卦辞和动爻", () => {
  const cast = castLiuyao({ question: "这件事该不该推进", lines: [7, 8, 9, 7, 6, 8], date: "2026-12-06", time: "15:30" });
  assert.equal(cast.original.name, "丰");
  assert.equal(cast.original.binary, "101100");
  assert.equal(cast.changed?.name, "随");
  assert.deepEqual(cast.moving_lines.map((line) => line.position_name), ["九三", "六五"]);
  assert.ok(cast.original.text.includes("亨"));
  assert.ok(cast.original.lines.every((line) => line.text && line.position_name));
  assert.ok(cast.sources.some((source) => source.chapter.includes("丰卦·卦辞") && source.quote === cast.original.text));
  assert.ok(cast.sources.some((source) => source.chapter.includes("九三")));
  assert.equal(cast.original.shi_line >= 1 && cast.original.shi_line <= 6, true);
});

test("静卦没有变卦和动爻，仍然保留完整六爻经文", () => {
  const cast = castLiuyao({ lines: [7, 7, 7, 7, 7, 7], date: "2026-12-06", time: "12:00" });
  assert.equal(cast.original.name, "乾");
  assert.equal(cast.changed, null);
  assert.equal(cast.moving_lines.length, 0);
  assert.equal(cast.original.lines.length, 6);
  assert.match(summarizeLiuyaoForPrompt(cast), /本卦：乾/);
});

test("非法铜钱值会被拒绝", () => {
  assert.throws(() => castLiuyao({ lines: [1, 2, 3, 4, 5, 6] }), /6、7、8、9/);
});
