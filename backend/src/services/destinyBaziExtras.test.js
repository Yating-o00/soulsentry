import test from "node:test";
import assert from "node:assert/strict";
import { Solar } from "lunar-javascript";
import { BAZI_SHENSHA_CATALOG, buildBaziShensha, buildChengGu, buildDaYunDetails, naYinOf } from "./destinyBaziExtras.js";

test("四柱神煞按柱输出，包含常见贵人与空亡依据", () => {
  const shensha = buildBaziShensha({
    pillars: {
      year: { gan_zhi: "庚午", stem: "庚", branch: "午" },
      month: { gan_zhi: "辛巳", stem: "辛", branch: "巳" },
      day: { gan_zhi: "庚辰", stem: "庚", branch: "辰" },
      hour: { gan_zhi: "辛巳", stem: "辛", branch: "巳" },
    },
    dayStem: "庚",
    yearBranch: "午",
    dayBranch: "辰",
    xunKongByPillar: { year: "戌亥", month: "戌亥", day: "戌亥", hour: "戌亥" },
  });
  assert.ok(shensha.count >= 10);
  assert.ok(shensha.items.some((item) => item.name.includes("贵人")));
  assert.deepEqual(Object.keys(shensha.by_pillar), ["year", "month", "day", "hour"]);
  assert.ok(shensha.items.every((item) => item.pillar_label && item.basis));
  assert.equal(new Set(BAZI_SHENSHA_CATALOG).size, 50);
  assert.equal(shensha.catalog_size, 50);
  assert.match(shensha.note, /50 种/);
});

test("扩展神煞覆盖天官、德合、财库、八专九丑、孤鸾、四废与岁支神煞", () => {
  const shensha = buildBaziShensha({
    pillars: {
      year: { gan_zhi: "甲寅", stem: "甲", branch: "寅" },
      month: { gan_zhi: "壬寅", stem: "壬", branch: "寅" },
      day: { gan_zhi: "丁丑", stem: "丁", branch: "丑" },
      hour: { gan_zhi: "辛酉", stem: "辛", branch: "酉" },
    },
    dayStem: "丁",
    yearBranch: "寅",
    dayBranch: "丑",
    xunKongByPillar: {},
  });
  const names = new Set(shensha.items.map((item) => item.name));
  assert.ok(names.has("日坐财库"));
  assert.ok(names.has("天官贵人"));
  assert.ok(names.has("天德合"));
  assert.ok(names.has("月德合"));

  const yearStars = buildBaziShensha({
    pillars: {
      year: { gan_zhi: "甲寅", stem: "甲", branch: "寅" },
      month: { gan_zhi: "壬辰", stem: "壬", branch: "辰" },
      day: { gan_zhi: "甲子", stem: "甲", branch: "子" },
      hour: { gan_zhi: "甲申", stem: "甲", branch: "申" },
    },
    dayStem: "甲",
    yearBranch: "寅",
    dayBranch: "子",
    xunKongByPillar: {},
  });
  const yearNames = new Set(yearStars.items.map((item) => item.name));
  assert.ok(yearNames.has("岁破"));
  assert.ok(yearNames.has("丧门"));
  assert.ok(yearNames.has("吊客"));

  const daySpecial = buildBaziShensha({
    pillars: {
      year: { gan_zhi: "甲子", stem: "甲", branch: "子" },
      month: { gan_zhi: "庚申", stem: "庚", branch: "申" },
      day: { gan_zhi: "甲寅", stem: "甲", branch: "寅" },
      hour: { gan_zhi: "甲子", stem: "甲", branch: "子" },
    },
    dayStem: "甲",
    yearBranch: "子",
    dayBranch: "寅",
    xunKongByPillar: {},
  });
  const specialNames = new Set(daySpecial.items.map((item) => item.name));
  assert.ok(specialNames.has("八专日"));
  assert.ok(specialNames.has("孤鸾煞"));
  assert.ok(specialNames.has("四废日"));

  const nine = buildBaziShensha({
    pillars: {
      year: { gan_zhi: "乙丑", stem: "乙", branch: "丑" },
      month: { gan_zhi: "己卯", stem: "己", branch: "卯" },
      day: { gan_zhi: "壬午", stem: "壬", branch: "午" },
      hour: { gan_zhi: "庚子", stem: "庚", branch: "子" },
    },
    dayStem: "壬",
    yearBranch: "丑",
    dayBranch: "午",
    xunKongByPillar: {},
  });
  const nineNames = new Set(nine.items.map((item) => item.name));
  assert.ok(nineNames.has("九丑日"));
});

test("纳音、称骨与大运流年可以排出", () => {
  assert.equal(naYinOf("甲子"), "海中金");
  const lunar = Solar.fromYmdHms(1990, 5, 15, 10, 30, 0).getLunar();
  const chengGu = buildChengGu(lunar);
  assert.ok(chengGu.total > 0);
  assert.ok(chengGu.total_text.includes("两"));
  assert.equal(chengGu.parts.length, 4);
  const daYun = buildDaYunDetails(lunar, "male", lunar.getEightChar().getDayGan());
  assert.ok(daYun.length > 0);
  assert.ok(daYun[0].gan_zhi);
  assert.ok(daYun[0].liu_nian.length >= 8);
  assert.ok(daYun[0].liu_nian.every((item) => item.gan_zhi && item.ten_god));
});
