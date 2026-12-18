import test from "node:test";
import assert from "node:assert/strict";
import { isTutorBuddy } from "./tutorBuddy.js";

test("识别教陪/陪学/作业辅导搭子，不误判普通搭子", () => {
  assert.equal(isTutorBuddy({ id: "tutor", name: "教陪搭子" }), true);
  assert.equal(isTutorBuddy({ name: "小学作业辅导搭子", slogan: "陪孩子按时完成作业" }), true);
  assert.equal(isTutorBuddy({ name: "陪学搭子", abilities: ["作业检查", "时间观念"] }), true);
  assert.equal(isTutorBuddy({ name: "小琢" }), true);
  assert.equal(isTutorBuddy({ name: "摄影搭子", slogan: "每周拍一个主题" }), false);
  assert.equal(isTutorBuddy({ name: "家庭医生", slogan: "全家健康档案" }), false);
  assert.equal(isTutorBuddy(null), false);
});
