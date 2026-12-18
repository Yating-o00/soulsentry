import test from "node:test";
import assert from "node:assert/strict";
import { buildDestinyChart, buildQimenOnly, clockParts, summarizeChartForPrompt, timeIndexFromClock } from "./destinyChart.js";

test("时辰序号覆盖早子、晚子和常规时辰", () => {
  assert.equal(timeIndexFromClock("00:30"), 0);
  assert.equal(timeIndexFromClock("23:30"), 12);
  assert.equal(timeIndexFromClock("08:30"), 4);
  assert.equal(timeIndexFromClock("12:10"), 6);
  assert.deepEqual(clockParts("08:30"), { hour: 8, minute: 30, text: "08:30" });
});

test("确定性排盘返回紫微十二宫、八字四柱、运限与奇门", () => {
  const chart = buildDestinyChart({
    birth: { name: "测试", gender: "female", calendar: "solar", date: "1990-05-17", time: "08:30" },
    targetDate: "2026-12-06",
    targetTime: "10:00",
  });
  assert.equal(chart.ziwei.palaces.length, 12);
  assert.equal(chart.ziwei.five_elements_class.length > 0, true);
  assert.equal(chart.bazi.pillars.day.gan_zhi.length, 2);
  assert.ok(chart.bazi.da_yun.length > 0);
  assert.equal(chart.horoscope.yearly.heavenlyStem.length > 0, true);
  assert.equal(chart.qimen.ju > 0, true);
  assert.equal(chart.qimen.palaces.length, 9);
  const summary = summarizeChartForPrompt(chart);
  assert.match(summary, /紫微/);
  assert.match(summary, /八字/);
  assert.match(summary, /奇门/);
});

test("农历出生也能排出同样的四柱", () => {
  const solar = buildDestinyChart({
    birth: { gender: "male", calendar: "solar", date: "1990-05-17", time: "08:30" },
    targetDate: "2026-12-06",
    targetTime: "10:00",
  });
  const lunar = buildDestinyChart({
    birth: { gender: "male", calendar: "lunar", date: "1990-04-23", time: "08:30" },
    targetDate: "2026-12-06",
    targetTime: "10:00",
  });
  assert.equal(solar.bazi.pillars.day.gan_zhi, lunar.bazi.pillars.day.gan_zhi);
  assert.equal(solar.ziwei.chinese_date, lunar.ziwei.chinese_date);
});

test("没有出生信息时只取问事时刻的奇门盘", () => {
  const qimen = buildQimenOnly("2026-12-06", "10:00");
  assert.equal(qimen.palaces.length, 9);
  assert.equal(typeof qimen.zhi_fu, "string");
});
