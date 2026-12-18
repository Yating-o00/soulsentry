import test from "node:test";
import assert from "node:assert/strict";
import { Solar } from "lunar-javascript";
import { buildSimplifiedBazi, buildAnnualReport, buildCompatibility } from "./destinyBaziSimplified.js";

const birth = { name: "测试", gender: "female", calendar: "solar", date: "1990-05-17", time: "08:30" };

test("四柱与 lunar-javascript 的年月日时柱一致（含立春换年）", () => {
  const cases = [
    birth,
    { ...birth, date: "2000-01-01", time: "00:30" },
    { ...birth, date: "1984-02-02", time: "22:30" },
    { ...birth, date: "1984-02-05", time: "08:00" },
    { ...birth, date: "2026-12-06", time: "23:30" },
  ];
  for (const item of cases) {
    const bazi = buildSimplifiedBazi({ birth: item });
    const [year, month, day] = item.date.split("-").map(Number);
    const [hour, minute] = item.time.split(":").map(Number);
    const lunar = Solar.fromYmdHms(year, month, day, hour, minute, 0).getLunar();
    assert.equal(bazi.year_pillar, lunar.getYearInGanZhiExact(), `${item.date} 年柱`);
    assert.equal(bazi.month_pillar, lunar.getMonthInGanZhiExact(), `${item.date} 月柱`);
    assert.equal(bazi.day_pillar, lunar.getDayInGanZhiExact(), `${item.date} 日柱`);
    assert.equal(bazi.hour_pillar, lunar.getTimeInGanZhi(), `${item.date} 时柱`);
  }
});

test("立春与十二节边界会换年柱/月柱", () => {
  const before = buildSimplifiedBazi({ birth: { ...birth, date: "2026-02-04", time: "04:00" } });
  const after = buildSimplifiedBazi({ birth: { ...birth, date: "2026-02-04", time: "04:05" } });
  assert.equal(before.year_pillar, "乙巳");
  assert.equal(before.month_pillar, "己丑");
  assert.equal(after.year_pillar, "丙午");
  assert.equal(after.month_pillar, "庚寅");
  const beforeJan = buildSimplifiedBazi({ birth: { ...birth, date: "2026-01-05", time: "16:20" } });
  const afterJan = buildSimplifiedBazi({ birth: { ...birth, date: "2026-01-05", time: "16:30" } });
  assert.equal(beforeJan.month_pillar, "戊子");
  assert.equal(afterJan.month_pillar, "己丑");
});

test("农历出生会先换算成公历，再得到相同四柱", () => {
  const solar = buildSimplifiedBazi({ birth: { ...birth, date: "1990-05-17", time: "08:30" } });
  const lunar = buildSimplifiedBazi({ birth: { ...birth, calendar: "lunar", date: "1990-04-23", time: "08:30" } });
  assert.equal(`${lunar.year_pillar}${lunar.month_pillar}${lunar.day_pillar}${lunar.hour_pillar}`, `${solar.year_pillar}${solar.month_pillar}${solar.day_pillar}${solar.hour_pillar}`);
});

test("2000-01-01 按戊午日校准，五行百分比合计接近 100", () => {
  const bazi = buildSimplifiedBazi({ birth: { ...birth, date: "2000-01-01", time: "12:00" } });
  assert.equal(bazi.day_pillar, "戊午");
  const total = bazi.five_elements.reduce((sum, item) => sum + item.pct, 0);
  assert.ok(total >= 99 && total <= 101);
  assert.ok(bazi.day_master_personality.length > 20);
  assert.match(bazi.day_master_strength.label, /偏强|偏弱|中和/);
});

test("丙午流年报告包含十神、地支关系与行动建议", () => {
  const report = buildAnnualReport({ birth, year: 2026 });
  assert.equal(report.year_gan_zhi, "丙午");
  assert.ok(report.ten_god);
  assert.ok(report.sections.length >= 3);
  assert.ok(report.advice.length >= 2);
  assert.match(report.summary, /传统文化/);
});

test("双人合盘输出结构化分数与相处建议，不做关系判决", () => {
  const result = buildCompatibility({ birthA: birth, birthB: { ...birth, name: "另一位", date: "1992-08-03" } });
  assert.ok(result.score >= 20 && result.score <= 96);
  assert.equal(result.people.length, 2);
  assert.ok(result.sections.length >= 3);
  assert.match(result.disclaimer, /不构成/);
});
