import test from "node:test";
import assert from "node:assert/strict";
import { ageLabel, buildGrowthSeries, isParentingBuddy, normalizeGrowthRecords } from "./parentingBuddy.js";

test("识别育儿搭子，但不会把普通学习搭子误判成育儿", () => {
  assert.equal(isParentingBuddy({ name: "育儿搭子", slogan: "陪孩子一起长大", abilities: ["生长曲线", "辅食"] }), true);
  assert.equal(isParentingBuddy({ name: "学习搭子", slogan: "考研和四六级", abilities: ["错题本"] }), false);
});

test("按出生日期给出孩子年龄标签", () => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 2);
  const birth = date.toISOString().slice(0, 10);
  assert.match(ageLabel(birth), /2 岁/);
});

test("身高体重记录会清洗、排序并生成趋势线", () => {
  const records = normalizeGrowthRecords([
    { date: "2026-12-01", height_cm: "101.4", weight_kg: "16.2" },
    { date: "invalid", height_cm: 100 },
    { date: "2026-11-01", weight_kg: 15.6 },
    { date: "2026-12-01", height_cm: 101.4, weight_kg: 16.2 },
  ]);
  assert.equal(records.length, 3);
  assert.equal(records[0].date, "2026-11-01");
  const series = buildGrowthSeries(records, "weight_kg");
  assert.equal(series.points.length, 3);
  assert.equal(series.latest.value, 16.2);
  assert.match(series.path, /^M/);
});

test("只记录一次也能看到成长曲线上的点", () => {
  const series = buildGrowthSeries([{ date: "2026-12-04", height_cm: 101.2 }], "height_cm");
  assert.equal(series.single, true);
  assert.equal(series.latest.value, 101.2);
  assert.equal(series.points.length, 1);
});
