import test from "node:test";
import assert from "node:assert/strict";
import { castMeihua, summarizeMeihuaForPrompt } from "./destinyMeihua.js";

test("梅花易数按时间起出本卦、互卦、变卦与体用", () => {
  const cast = castMeihua({ question: "这个合作现在推进还是再等等？", date: "2026-12-08", time: "10:30" });
  assert.equal(cast.date, "2026-12-08");
  assert.equal(cast.time, "10:30");
  assert.ok(cast.original.name);
  assert.ok(cast.mutual.name);
  assert.ok(cast.changed.name);
  assert.ok(cast.moving_line.number >= 1 && cast.moving_line.number <= 6);
  assert.ok(cast.body_use.body.element);
  assert.ok(cast.body_use.use.element);
  assert.ok(cast.body_use.relation);
  assert.ok(cast.sources.length >= 2);
  assert.match(cast.disclaimer, /传统文化/);
  assert.ok(summarizeMeihuaForPrompt(cast).includes(cast.original.name));
});

test("同一时刻同一问题起卦结果稳定", () => {
  const a = castMeihua({ question: "同一件事", date: "2026-12-08", time: "10:30" });
  const b = castMeihua({ question: "同一件事", date: "2026-12-08", time: "10:30" });
  assert.equal(a.original.name, b.original.name);
  assert.equal(a.moving_line.number, b.moving_line.number);
  assert.equal(a.changed.name, b.changed.name);
});
