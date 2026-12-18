import test from "node:test";
import assert from "node:assert/strict";
import {
  FAMILY_HEALTH_SOURCES,
  applyFamilyHealthSafety,
  looksLikeFamilyDoctorBuddy,
  sanitizeFamilyHealth,
  sanitizeFamilyHealthReferences,
  summarizeFamilyHealthState,
} from "./familyHealth.js";

test("聊天能识别家庭医生搭子并启用医疗安全边界", () => {
  assert.equal(looksLikeFamilyDoctorBuddy({ name: "家庭医生搭子", abilities: ["健康档案", "用药管理"] }), true);
  assert.equal(looksLikeFamilyDoctorBuddy({ name: "摄影搭子", abilities: ["每周拍一个主题"] }), false);
});

test("胸痛、呼吸困难等危急症状会把轻问诊强制升级为立即就医", () => {
  const result = applyFamilyHealthSafety(
    { urgency: "green", summary: "可能是胃部不适", red_flags: [] },
    { action: "consult", request: "爸爸胸痛、呼吸困难，出冷汗" }
  );
  assert.equal(result.urgency, "red");
  assert.match(result.summary, /120|急诊/);
  assert.ok(result.red_flags.some((item) => item.includes("120")));
});

test("自伤风险会升级为危机支持而不是普通问诊", () => {
  const result = applyFamilyHealthSafety(
    { urgency: "yellow", summary: "情绪低落", red_flags: [] },
    { action: "consult", request: "孩子说不想活了" }
  );
  assert.equal(result.urgency, "red");
  assert.ok(result.red_flags.some((item) => item.includes("陪伴")));
  assert.ok(result.disclaimer.includes("120"));
});

test("家庭医生来源只保留权威机构链接，未知链接和重复链接被丢弃", () => {
  const references = sanitizeFamilyHealthReferences([
    { title: "编造的用药说明", url: "https://example.com/medicine" },
    { title: "国家药监局", url: "https://www.nmpa.gov.cn/" },
    { title: "重复", url: "https://www.nmpa.gov.cn/" },
  ]);
  assert.equal(references.some((item) => item.url.includes("example.com")), false);
  assert.equal(references[0].url, "https://www.nmpa.gov.cn/");
  assert.ok(references.length >= 1);
  assert.ok(FAMILY_HEALTH_SOURCES.length >= 8);
});

test("健康数据录入会清洗成员病史、指标和时间", () => {
  const result = sanitizeFamilyHealth({
    member: {
      name: " 爸爸 ",
      relation: "父亲",
      gender: "male",
      allergies: "青霉素",
      conditions: "高血压",
      medical_history: "  2019 年确诊高血压，规律服药。 ",
    },
    records: [
      {
        date: "2026-12-04",
        source: "device",
        note: "晨起测量",
        metrics: [
          { type: "blood_pressure", label: "血压", value: "135/85", unit: "mmHg" },
          { label: "心率", value: 78, unit: "次/分" },
        ],
      },
      { date: "invalid", metrics: [] },
    ],
    summary: "血压略高",
    alerts: ["舒张压偏高"],
    followups: ["连续测量三天"],
  }, "extract");
  assert.equal(result.action, "extract");
  assert.equal(result.member.name, "爸爸");
  assert.equal(result.member.medical_history, "2019 年确诊高血压，规律服药。");
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].metrics.length, 2);
  assert.equal(result.records[0].metrics[0].value, "135/85");
  assert.equal(result.records[0].metrics[1].value, "78");
});

test("轻问诊固定输出紧急程度、危险信号和就医路径", () => {
  const result = sanitizeFamilyHealth({
    title: "胸痛问诊",
    urgency: "red",
    summary: "胸痛伴呼吸困难需要立即就医",
    assessment: "不能排除心血管急症",
    red_flags: ["胸痛持续超过 15 分钟", "呼吸困难"],
    care_pathway: [{ level: "急诊", department: "心血管内科/急诊科", when: "立即", notes: "拨打 120" }],
    references: [{ url: "https://www.nhs.uk/conditions/" }],
  }, "consult");
  assert.equal(result.action, "consult");
  assert.equal(result.urgency, "red");
  assert.equal(result.red_flags.length, 2);
  assert.equal(result.care_pathway[0].department, "心血管内科/急诊科");
  assert.ok(result.disclaimer.includes("120"));
});

test("用药指导必须保留功效、禁忌和相互作用", () => {
  const result = sanitizeFamilyHealth({
    title: "降压药指导",
    medications: [{
      name: "氨氯地平",
      purpose: "控制血压",
      efficacy: "钙通道阻滞剂，通过扩张血管降低血压。",
      dosage: "按医嘱每日一次",
      contraindications: ["严重低血压", "对本品过敏"],
      interactions: ["与他汀合用时需关注肌肉症状"],
      monitoring: ["监测血压和踝部水肿"],
      preparation: "长期处方药，提前 7 天续方",
      authority_note: "以说明书和医生处方为准",
    }],
    general_advice: ["固定时间服药"],
    references: [{ url: "https://www.nmpa.gov.cn/" }],
  }, "medication");
  assert.equal(result.action, "medication");
  assert.equal(result.medications[0].name, "氨氯地平");
  assert.equal(result.medications[0].contraindications.length, 2);
  assert.equal(result.medications[0].interactions.length, 1);
  assert.ok(result.disclaimer.includes("处方"));
});

test("报告解读保留异常项、风险等级和复查建议", () => {
  const result = sanitizeFamilyHealth({
    title: "年度体检报告",
    report_type: "体检",
    risk_level: "medium",
    summary: "血脂偏高，其余正常",
    abnormal_findings: [{ item: "低密度脂蛋白", value: "4.2 mmol/L", meaning: "偏高", urgency: "择期复查" }],
    normal_findings: ["肝肾功能正常"],
    what_it_means: "需要结合饮食和运动管理",
    next_steps: ["三个月后复查血脂"],
    questions_for_doctor: ["是否需要他汀治疗"],
    follow_up: "三个月后复查",
    references: [{ url: "https://www.who.int/zh" }],
  }, "report");
  assert.equal(result.action, "report");
  assert.equal(result.risk_level, "medium");
  assert.equal(result.abnormal_findings[0].item, "低密度脂蛋白");
  assert.equal(result.next_steps.length, 1);
});

test("聊天上下文能接住家庭成员、最近指标、在服药物和报告", () => {
  const text = summarizeFamilyHealthState({
    state: {
      family_doctor: {
        active_member_id: "m1",
        members: [
          { id: "m1", name: "爸爸", conditions: "高血压", allergies: "青霉素" },
          { id: "m2", name: "妈妈" },
        ],
        records: [
          { member_id: "m1", date: "2026-12-04", metrics: [{ label: "血压", value: "135/85", unit: "mmHg" }] },
        ],
        medications: [{ member_id: "m1", name: "氨氯地平", status: "active" }],
        reports: [{ member_id: "m1", title: "年度体检", risk_level: "medium" }],
      },
    },
  });
  assert.match(text, /家庭成员 2 人/);
  assert.match(text, /爸爸/);
  assert.match(text, /血压 135\/85/);
  assert.match(text, /氨氯地平/);
  assert.match(text, /年度体检/);
});
