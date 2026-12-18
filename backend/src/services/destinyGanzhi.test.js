import test from "node:test";
import assert from "node:assert/strict";
import { branchRelation, ganZhiFromIndex, ganZhiIndex, tenGod } from "./destinyGanzhi.js";

test("六十甲子索引与干支互转", () => {
  assert.equal(ganZhiIndex("戊午"), 54);
  assert.equal(ganZhiFromIndex(54), "戊午");
  assert.equal(ganZhiFromIndex(0), "甲子");
  assert.equal(ganZhiIndex("甲子"), 0);
  assert.equal(ganZhiIndex("无效"), -1);
});

test("十神按日主五行与阴阳判定", () => {
  assert.equal(tenGod("壬", "丙"), "偏财");
  assert.equal(tenGod("壬", "甲"), "食神");
  assert.equal(tenGod("壬", "庚"), "偏印");
  assert.equal(tenGod("壬", "戊"), "七杀");
  assert.equal(tenGod("壬", "壬"), "比肩");
});

test("地支关系覆盖六合、三合、冲、害、刑", () => {
  assert.equal(branchRelation("子", "丑").type, "六合");
  assert.equal(branchRelation("寅", "午").type, "三合");
  assert.equal(branchRelation("子", "午").type, "相冲");
  assert.equal(branchRelation("丑", "午").type, "相害");
  assert.equal(branchRelation("子", "卯").type, "相刑");
});
