import test from "node:test";
import assert from "node:assert/strict";
import { buildDailyAlmanac, buildAuspiciousDates, normalizeEvent } from "./destinyAlmanac.js";

test("甲子日历包含农历干支、宜忌、喜神方位与 12 时辰", () => {
  const almanac = buildDailyAlmanac("2026-12-06");
  assert.equal(almanac.date, "2026-12-06");
  assert.equal(almanac.gan_zhi.year, "丙午");
  assert.equal(almanac.gan_zhi.month, "己亥");
  assert.equal(almanac.gan_zhi.day, "甲寅");
  assert.ok(almanac.lunar_date.includes("十月"));
  assert.ok(almanac.yi.length > 0);
  assert.ok(almanac.directions.xi);
  assert.equal(almanac.shichen.length, 12);
  assert.equal(almanac.shichen[0].branch, "子");
  assert.ok(almanac.shichen.every((item) => item.score >= 8 && item.score <= 96));
  assert.equal(almanac.scores.length, 3);
  assert.ok(almanac.colors.primary);
  assert.ok(almanac.late_zi?.range.includes("23:00"));
});

test("黄历包含二十八宿值日星宿、吉凶与宿歌", () => {
  const almanac = buildDailyAlmanac("2026-12-06");
  assert.equal(almanac.xiu.name, "星");
  assert.equal(almanac.xiu.full_name, "星日马");
  assert.equal(almanac.xiu.gong, "南");
  assert.equal(almanac.xiu.shou, "朱雀");
  assert.equal(almanac.xiu.luck, "凶");
  assert.match(almanac.xiu.song, /星宿/);
  assert.match(almanac.summary, /值日星宿星日马/);
});

test("三运评分与穿衣色卡都有可解释来源", () => {
  const almanac = buildDailyAlmanac("2026-12-06");
  assert.deepEqual(almanac.scores.map((item) => item.label), ["事业运", "财运", "感情运"]);
  assert.ok(almanac.scores.every((item) => item.note && item.score >= 15 && item.score <= 97));
  assert.equal(almanac.colors.element, "木");
  assert.match(almanac.colors.note, /日干属木/);
});

test("择日只返回时间范围内、命中事项宜项的日子", () => {
  const result = buildAuspiciousDates({ event: "搬家", startDate: "2026-12-06", days: 20 });
  assert.equal(result.event, "搬家");
  assert.ok(result.matches.length > 0);
  for (const match of result.matches) {
    assert.ok(match.date >= "2026-12-06" && match.date <= "2026-12-26");
    assert.ok(match.reasons.some((reason) => reason.startsWith("宜")));
  }
  assert.ok(result.matches[0].score >= result.matches[1]?.score || result.matches.length === 1);
});

test("择日支持英文别名与出生信息校准", () => {
  assert.equal(normalizeEvent("move"), "搬家");
  assert.equal(normalizeEvent("wedding"), "结婚");
  const result = buildAuspiciousDates({
    event: "结婚",
    startDate: "2026-12-06",
    days: 30,
    birth: { gender: "female", calendar: "solar", date: "1990-05-17", time: "08:30" },
  });
  assert.ok(result.matches.length > 0);
  assert.ok(result.matches.some((match) => match.reasons.some((reason) => reason.includes("日支") || reason.includes("年支"))) || result.matches.length < 8);
});
