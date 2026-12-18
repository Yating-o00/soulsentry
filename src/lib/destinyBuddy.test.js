import test from "node:test";
import assert from "node:assert/strict";
import { isDestinyBuddy, normalizeBirthForm } from "./destinyBuddy.js";

test("识别命理搭子，不把普通星座娱乐误判成排盘", () => {
  assert.equal(isDestinyBuddy({ name: "命理搭子", slogan: "紫微八字与奇门问事", abilities: ["排盘", "流年"] }), true);
  assert.equal(isDestinyBuddy({ name: "星座运势", slogan: "每天看一点星座" }), false);
  assert.equal(isDestinyBuddy({ name: "摄影搭子", abilities: ["构图"] }), false);
});

test("出生信息会按表单清洗，默认公历和女", () => {
  const form = normalizeBirthForm({ gender: "male", calendar: "lunar", date: "1990-05-17", time: "8:30", name: "阿明" });
  assert.equal(form.calendar, "lunar");
  assert.equal(form.gender, "male");
  assert.equal(form.date, "1990-05-17");
  assert.equal(form.time, "8:30");
  assert.equal(form.name, "阿明");
  const fallback = normalizeBirthForm(null);
  assert.equal(fallback.calendar, "solar");
  assert.equal(fallback.gender, "female");
  assert.equal(fallback.date, "");
});
