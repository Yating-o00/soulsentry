import test from "node:test";
import assert from "node:assert/strict";
import { Solar } from "lunar-javascript";
import { buildBaziShensha, buildChengGu, buildDaYunDetails, naYinOf } from "./destinyBaziExtras.js";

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
