import test from "node:test";
import assert from "node:assert/strict";
import {
  isFamilyDoctorBuddy,
  latestRecordForMember,
  memberAgeLabel,
  metricSeries,
  normalizeHealthRecords,
  normalizeMedications,
  normalizeReports,
  normalizeTcmResult,
  recordsForMember,
} from "./familyDoctor.js";

test("识别家庭医生搭子，不把普通健身搭子误判成家庭医生", () => {
  assert.equal(isFamilyDoctorBuddy({ name: "家庭医生搭子", slogan: "全家人的健康管家", abilities: ["健康档案", "用药提醒"] }), true);
  assert.equal(isFamilyDoctorBuddy({ name: "健身搭子", slogan: "增肌减脂", abilities: ["训练计划"] }), false);
});

test("家庭成员年龄标签支持月龄和岁", () => {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - 30);
  assert.match(memberAgeLabel(date.toISOString().slice(0, 10)), /30 岁/);
  assert.equal(memberAgeLabel("invalid"), "");
});

test("健康记录会按成员过滤并按日期排序", () => {
  const records = normalizeHealthRecords([
    { id: "r2", member_id: "m1", date: "2026-12-04", metrics: [{ type: "blood_pressure", label: "血压", value: "135/85", unit: "mmHg" }] },
    { id: "r1", member_id: "m1", date: "2026-11-01", metrics: [{ type: "weight", label: "体重", value: 70, unit: "kg" }] },
    { id: "r3", member_id: "m2", date: "2026-12-01", metrics: [{ type: "heart_rate", label: "心率", value: "72", unit: "次/分" }] },
  ]);
  assert.equal(records.length, 3);
  assert.equal(records[0].id, "r1");
  assert.equal(recordsForMember(records, "m1").length, 2);
  assert.equal(latestRecordForMember(records, "m1").id, "r2");
});

test("指标趋势只取可解析的数值", () => {
  const series = metricSeries([
    { member_id: "m1", date: "2026-12-01", metrics: [{ type: "weight", label: "体重", value: "70.2", unit: "kg" }] },
    { member_id: "m1", date: "2026-12-02", metrics: [{ type: "weight", label: "体重", value: "", unit: "kg" }] },
    { member_id: "m1", date: "2026-12-03", metrics: [{ type: "weight", label: "体重", value: "69.8", unit: "kg" }] },
  ], "m1", "weight");
  assert.equal(series.length, 2);
  assert.equal(series[1].value, 69.8);
});

test("用药与报告数据会清洗并保留关键字段", () => {
  const meds = normalizeMedications([
    { id: "med1", member_id: "m1", name: " 氨氯地平 ", dose: "5mg", frequency: "每日一次", times: ["08:00"], status: "active" },
    { id: "", name: "无 id" },
  ]);
  assert.equal(meds.length, 1);
  assert.equal(meds[0].name, "氨氯地平");
  assert.deepEqual(meds[0].times, ["08:00"]);

  const reports = normalizeReports([
    { id: "rp1", member_id: "m1", date: "2026-12-01", title: "年度体检", risk_level: "medium", abnormal_findings: [{ item: "血脂", value: "偏高" }] },
    { id: "", title: "无 id" },
  ]);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].title, "年度体检");
  assert.equal(reports[0].abnormal_findings[0].item, "血脂");
});

test("报告归档会保留参考范围、行动方案和中医调理结果", () => {
  const reports = normalizeReports([{
    id: "rp2",
    member_id: "m1",
    date: "2026-12-02",
    title: "血脂报告",
    risk_level: "medium",
    abnormal_findings: [{
      item: "低密度脂蛋白",
      value: "4.2 mmol/L",
      reference_range: "< 3.4 mmol/L",
      direction: "偏高",
      meaning: "偏高",
      possible_causes: ["高脂饮食"],
      suggested_action: "调整饮食后复查",
      urgency: "复查",
    }],
    action_plan: [{ step: "复查血脂", timing: "3 个月内", department: "全科", detail: "空腹抽血" }],
    lifestyle_advice: ["少吃油炸"],
    normal_findings: ["肝功能正常"],
    red_flags: ["胸痛"],
  }]);
  assert.equal(reports[0].abnormal_findings[0].reference_range, "< 3.4 mmol/L");
  assert.equal(reports[0].abnormal_findings[0].possible_causes[0], "高脂饮食");
  assert.equal(reports[0].action_plan[0].timing, "3 个月内");
  assert.equal(reports[0].lifestyle_advice[0], "少吃油炸");

  const tcm = normalizeTcmResult({
    title: "乏力调理",
    constitution: { type: "气虚质", basis: "容易疲劳", direction: "益气健脾" },
    principles: ["规律作息"],
    acupoints: [{ name: "足三里", location: "外膝眼下三寸", method: "按揉", caution: "避开破损皮肤" }],
    wellness_tips: ["饮食有节"],
  });
  assert.equal(tcm.constitution.type, "气虚质");
  assert.equal(tcm.acupoints[0].name, "足三里");
  assert.equal(tcm.wellness_tips[0], "饮食有节");
});
