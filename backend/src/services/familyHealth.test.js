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

test("轻问诊固定输出紧急程度、个体史提醒、用药方案、危险信号和就医路径", () => {
  const result = sanitizeFamilyHealth({
    title: "胸痛问诊",
    urgency: "red",
    summary: "胸痛伴呼吸困难需要立即就医",
    assessment: "不能排除心血管急症",
    history_considerations: ["爸爸有高血压病史，本次胸痛需优先排除心血管急症", "对青霉素过敏，就诊时主动告知医生"],
    red_flags: ["胸痛持续超过 15 分钟", "呼吸困难"],
    medication_plan: [{
      name: "硝酸甘油",
      category: "需医生评估",
      purpose: "胸痛",
      usage: "不要自行含服，等待急救人员评估",
      contraindications: ["低血压"],
      interactions: ["与降压药可能叠加低血压"],
      monitoring: ["血压、意识状态"],
      duration_limit: "急救人员到达前不要自行反复用药",
      note: "需医生评估",
    }],
    care_pathway: [{ level: "急诊", department: "心血管内科/急诊科", when: "立即", notes: "拨打 120" }],
    references: [{ url: "https://www.nhs.uk/conditions/" }],
  }, "consult");
  assert.equal(result.action, "consult");
  assert.equal(result.urgency, "red");
  assert.equal(result.red_flags.length, 2);
  assert.equal(result.care_pathway[0].department, "心血管内科/急诊科");
  assert.equal(result.history_considerations.length, 2);
  assert.equal(result.medication_plan.length, 1);
  assert.equal(result.medication_plan[0].name, "硝酸甘油");
  assert.equal(result.medication_plan[0].category, "需医生评估");
  assert.equal(result.medication_plan[0].contraindications[0], "低血压");
  assert.ok(result.disclaimer.includes("120"));
});

test("轻问诊用药方案会清洗为安全的非处方/需医生评估结构", () => {
  const result = sanitizeFamilyHealth({
    title: "发热咳嗽问诊",
    urgency: "yellow",
    summary: "先物理降温并观察，若持续高热或气促尽早就医",
    assessment: "可能与上呼吸道感染有关，需要观察",
    history_considerations: ["孩子 6 岁，用药剂量需按体重/年龄并咨询医生或药师", "在服阿莫西林需与医生核对，不自行停用"],
    medication_plan: [
      {
        name: "对乙酰氨基酚",
        category: "非处方药",
        purpose: "退热、缓解咽痛",
        usage: "按说明书或医生/药师按体重指导使用",
        contraindications: ["对本品过敏", "严重肝功能异常"],
        interactions: ["避免与其他含对乙酰氨基酚的复方感冒药重复使用"],
        monitoring: ["体温、精神状态", "出汗与补水"],
        duration_limit: "退热不超过 3 天仍不缓解需就医",
        note: "以说明书为准",
      },
      {
        name: "抗生素",
        category: "需医生评估",
        purpose: "是否合并细菌感染需医生检查判断",
        usage: "不自行购买或使用",
        contraindications: ["青霉素过敏需提前告知"],
        interactions: [],
        monitoring: [],
        duration_limit: "",
        note: "需医生评估后决定",
      },
      { name: "", purpose: "空条目会被丢弃" },
    ],
  }, "consult");
  assert.equal(result.medication_plan.length, 2);
  assert.equal(result.medication_plan[0].name, "对乙酰氨基酚");
  assert.equal(result.medication_plan[0].monitoring.length, 2);
  assert.equal(result.medication_plan[0].duration_limit.includes("3 天"), true);
  assert.equal(result.medication_plan[1].category, "需医生评估");
  assert.equal(result.history_considerations[0].includes("6 岁"), true);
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

test("报告评估支持逐项原值、参考范围、具体行动方案与生活方式建议", () => {
  const result = sanitizeFamilyHealth({
    title: "年度体检报告",
    report_type: "体检",
    risk_level: "medium",
    summary: "低密度脂蛋白偏高，需要结合饮食和运动管理",
    abnormal_findings: [{
      item: "低密度脂蛋白胆固醇",
      value: "4.2 mmol/L",
      reference_range: "< 3.4 mmol/L",
      direction: "偏高",
      meaning: "俗称坏胆固醇偏高，长期升高会增加动脉粥样硬化风险",
      possible_causes: ["高脂饮食", "缺乏运动"],
      suggested_action: "先调整饮食和运动，3 个月后复查血脂",
      urgency: "复查",
    }],
    normal_findings: ["肝功能正常"],
    what_it_means: "整体风险需要结合血压血糖一起看",
    action_plan: [{ step: "复查血脂四项", timing: "3 个月内", department: "心血管内科/全科", detail: "空腹 8 小时抽血" }],
    lifestyle_advice: ["减少油炸食品和动物内脏"],
    next_steps: ["三个月后复查血脂"],
    questions_for_doctor: ["是否需要用药"],
    follow_up: "3 个月后复查",
    red_flags: ["胸痛或胸闷持续不缓解"],
    references: [{ url: "https://www.who.int/zh" }],
  }, "report");
  assert.equal(result.abnormal_findings[0].reference_range, "< 3.4 mmol/L");
  assert.equal(result.abnormal_findings[0].direction, "偏高");
  assert.equal(result.abnormal_findings[0].possible_causes.length, 2);
  assert.equal(result.action_plan[0].timing, "3 个月内");
  assert.equal(result.lifestyle_advice[0], "减少油炸食品和动物内脏");
  assert.equal(result.red_flags[0], "胸痛或胸闷持续不缓解");
});

test("中医问诊固定输出体质、辨证、食疗、穴位与养生常识", () => {
  const result = sanitizeFamilyHealth({
    title: "乏力与手脚冰凉调理",
    summary: "偏向气虚兼阳虚倾向，先从温养脾胃与规律作息开始",
    constitution: {
      type: "阳虚质",
      basis: "怕冷、手脚凉、精神不足，基于文字描述判断",
      direction: "温阳益气，避免生冷",
    },
    differentiation: "基于描述分析，未面诊与脉诊，不构成诊断",
    principles: ["温养脾胃", "规律作息"],
    diet: ["早餐可喝小米山药粥", "少喝冰饮"],
    acupoints: [{ name: "足三里", location: "外膝眼下三寸", method: "按揉 2-3 分钟", caution: "皮肤破损处避开" }],
    lifestyle: ["尽量 23 点前入睡"],
    seasonal_wellness: ["冬季注意腰腹和脚部保暖"],
    wellness_tips: ["饮食有节、起居有常、情志调畅"],
    cautions: ["孕妇和慢病用药者先咨询医生"],
    red_flags: ["胸痛、呼吸困难立即拨打 120"],
    references: [{ url: "http://www.natcm.gov.cn/" }],
  }, "tcm");
  assert.equal(result.action, "tcm");
  assert.equal(result.constitution.type, "阳虚质");
  assert.ok(result.diet.length >= 2);
  assert.equal(result.acupoints[0].name, "足三里");
  assert.ok(result.wellness_tips.length >= 1);
  assert.ok(result.seasonal_wellness.length >= 1);
  assert.ok(result.disclaimer.includes("中医师"));
  assert.equal(result.references[0].url, "http://www.natcm.gov.cn/");
});

test("中医问诊遇到危急症状时优先提醒 120 与急诊", () => {
  const result = applyFamilyHealthSafety(
    { summary: "可以先喝点姜茶", red_flags: [] },
    { action: "tcm", request: "老人突然胸痛、呼吸困难" }
  );
  assert.match(result.summary, /120|急诊/);
  assert.ok(result.red_flags.some((item) => item.includes("120")));
});

test("聊天上下文覆盖各栏：轻护理、轻问诊、用药指导与中医问诊", () => {
  const text = summarizeFamilyHealthState({
    state: {
      family_doctor: {
        active_member_id: "m1",
        members: [{ id: "m1", name: "妈妈", conditions: "高血压" }],
        records: [{ member_id: "m1", date: "2026-12-04", metrics: [{ label: "血压", value: "135/85", unit: "mmHg" }] }],
        care: { m1: { title: "妈妈的一周饮食与运动护理", summary: "少盐、规律散步", sections: [{ title: "饮食护理" }, { title: "运动护理" }] } },
        consults: { m1: { title: "头晕轻问诊", urgency: "yellow", summary: "建议近期门诊测量血压", assessment: "需要排除血压波动" } },
        med_guides: { m1: { title: "降压药指导", medications: [{ name: "氨氯地平" }] } },
        tcm: { m1: { title: "失眠调理", constitution: { type: "气郁质" }, summary: "疏肝解郁", principles: ["疏肝理气"] } },
      },
    },
  });
  assert.match(text, /轻护理方案：妈妈的一周饮食与运动护理/);
  assert.match(text, /最近轻问诊：头晕轻问诊/);
  assert.match(text, /最近用药指导：降压药指导/);
  assert.match(text, /最近中医问诊：失眠调理/);
  assert.match(text, /气郁质/);
});
