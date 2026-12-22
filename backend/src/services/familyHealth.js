// 家庭医生搭子的健康管理：
// - 把截图/语音/手动录入的健康数据整理成结构化记录；
// - 轻护理、轻问诊、用药指导、报告解读都只做健康管理与就医决策参考，
//   不做诊断、不改处方；危急情况明确引导拨打 120；
// - 来源只保留权威机构白名单，拒绝模型编造的链接。

const FAMILY_DOCTOR_CONTEXT_RE = /(家庭医生|全科医生|健康管家|家庭健康|健康管理|慢病|用药管理|体检报告|化验单|健康档案|family doctor|health coach)/i;

/** 聊天场景也识别家庭医生搭子，给它加上不诊断、不改处方、危急引导 120 的安全边界。 */
export function looksLikeFamilyDoctorBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.description,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint, module?.instructions]) : []),
  ].filter(Boolean).join(" ");
  return FAMILY_DOCTOR_CONTEXT_RE.test(corpus);
}

export const FAMILY_HEALTH_SOURCES = [
  { title: "世界卫生组织（WHO）", url: "https://www.who.int/zh", org: "世界卫生组织" },
  { title: "国家卫生健康委员会", url: "http://www.nhc.gov.cn/", org: "国家卫生健康委" },
  { title: "国家中医药管理局", url: "http://www.natcm.gov.cn/", org: "国家中医药管理局" },
  { title: "国家药品监督管理局", url: "https://www.nmpa.gov.cn/", org: "国家药监局" },
  { title: "中国疾病预防控制中心", url: "https://www.chinacdc.cn/", org: "中国疾控中心" },
  { title: "中国营养学会", url: "http://dg.cnsoc.org/", org: "中国营养学会" },
  { title: "中国红十字会应急救护", url: "https://www.redcross.org.cn/", org: "中国红十字会" },
  { title: "NHS Health A-Z", url: "https://www.nhs.uk/conditions/", org: "英国国家医疗服务体系" },
  { title: "Mayo Clinic", url: "https://www.mayoclinic.org/diseases-conditions", org: "Mayo Clinic" },
  { title: "MSD Manuals", url: "https://www.msdmanuals.com/", org: "默沙东诊疗手册" },
  { title: "CDC", url: "https://www.cdc.gov/", org: "美国疾控中心" },
];

const SOURCE_BY_URL = new Map(FAMILY_HEALTH_SOURCES.map((source) => [source.url, source]));

export const FAMILY_HEALTH_DISCLAIMER = "以上内容用于健康管理和就医决策参考，不构成诊断或处方。药物请遵医嘱或说明书使用，不要自行加减或停用处方药；出现胸痛、呼吸困难、意识不清、大出血等危急情况，请立即拨打 120。";
export const TCM_DISCLAIMER = "以上中医内容用于日常调养与养生参考，不构成诊断、处方或治疗承诺，不能替代中医师面诊和必要的现代医学检查。不要自行购买或服用来源不明的中药材、偏方，也不要自行停用或调整处方西药；孕妇、儿童、慢病患者及在服处方药者请先咨询医生；出现胸痛、呼吸困难、意识不清、大出血等危急情况，请立即拨打 120。";

const ACTION_SET = new Set(["extract", "care", "consult", "medication", "report", "tcm"]);

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1200) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cleanDate(value) {
  const text = cleanText(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

export function sanitizeFamilyHealthReferences(raw) {
  const seen = new Set();
  const picked = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const url = cleanText(item?.url, 300);
    const source = SOURCE_BY_URL.get(url);
    if (!source || seen.has(url)) continue;
    seen.add(url);
    picked.push({ ...source });
    if (picked.length >= 4) break;
  }
  if (picked.length === 0) {
    picked.push({ ...FAMILY_HEALTH_SOURCES[1] }, { ...FAMILY_HEALTH_SOURCES[0] });
  }
  return picked;
}

function sanitizeMetrics(raw) {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, 10)
    .map((metric) => ({
      type: cleanText(metric?.type, 24) || "other",
      label: cleanText(metric?.label, 20) || "指标",
      value: cleanText(metric?.value, 40),
      unit: cleanText(metric?.unit, 16),
      note: cleanText(metric?.note, 80),
    }))
    .filter((metric) => metric.value);
}

function sanitizeCare(raw) {
  const sections = (Array.isArray(raw?.sections) ? raw.sections : [])
    .slice(0, 8)
    .map((section) => ({
      title: cleanText(section?.title, 24),
      content: cleanMultiline(section?.content, 900),
      items: cleanList(section?.items, 8, 160),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  return {
    title: cleanText(raw?.title, 40) || "轻护理方案",
    summary: cleanText(raw?.summary, 400),
    sections,
    red_flags: cleanList(raw?.red_flags, 8, 160),
    references: sanitizeFamilyHealthReferences(raw?.references),
    disclaimer: cleanText(raw?.disclaimer, 400) || FAMILY_HEALTH_DISCLAIMER,
  };
}

function sanitizeConsult(raw) {
  const urgency = ["green", "yellow", "red"].includes(raw?.urgency) ? raw.urgency : "yellow";
  const carePathway = (Array.isArray(raw?.care_pathway) ? raw.care_pathway : [])
    .slice(0, 5)
    .map((item) => ({
      level: cleanText(item?.level, 20),
      department: cleanText(item?.department, 40),
      when: cleanText(item?.when, 120),
      notes: cleanText(item?.notes, 160),
    }))
    .filter((item) => item.department || item.when);
  const medicationPlan = (Array.isArray(raw?.medication_plan) ? raw.medication_plan : [])
    .slice(0, 5)
    .map((item) => ({
      name: cleanText(item?.name, 40),
      category: cleanText(item?.category, 24) || "非处方药",
      purpose: cleanText(item?.purpose, 140),
      usage: cleanText(item?.usage, 260),
      contraindications: cleanList(item?.contraindications, 6, 140),
      interactions: cleanList(item?.interactions, 6, 140),
      monitoring: cleanList(item?.monitoring, 5, 140),
      duration_limit: cleanText(item?.duration_limit, 160),
      note: cleanText(item?.note, 200),
    }))
    .filter((item) => item.name);
  return {
    title: cleanText(raw?.title, 40) || "轻问诊建议",
    urgency,
    summary: cleanText(raw?.summary, 400),
    assessment: cleanMultiline(raw?.assessment, 900),
    possible_directions: cleanList(raw?.possible_directions, 6, 160),
    history_considerations: cleanList(raw?.history_considerations, 6, 180),
    home_care: cleanList(raw?.home_care, 8, 180),
    medication_plan: medicationPlan,
    red_flags: cleanList(raw?.red_flags, 8, 160),
    care_pathway: carePathway,
    questions_for_doctor: cleanList(raw?.questions_for_doctor, 6, 160),
    references: sanitizeFamilyHealthReferences(raw?.references),
    disclaimer: cleanText(raw?.disclaimer, 400) || FAMILY_HEALTH_DISCLAIMER,
  };
}

function sanitizeMedication(raw) {
  const medications = (Array.isArray(raw?.medications) ? raw.medications : [])
    .slice(0, 6)
    .map((item) => ({
      name: cleanText(item?.name, 40),
      purpose: cleanText(item?.purpose, 120),
      efficacy: cleanMultiline(item?.efficacy, 500),
      dosage: cleanText(item?.dosage, 200),
      contraindications: cleanList(item?.contraindications, 8, 160),
      interactions: cleanList(item?.interactions, 8, 160),
      monitoring: cleanList(item?.monitoring, 6, 160),
      preparation: cleanText(item?.preparation, 200),
      authority_note: cleanText(item?.authority_note, 200),
    }))
    .filter((item) => item.name);
  return {
    title: cleanText(raw?.title, 40) || "用药指导",
    medications,
    general_advice: cleanList(raw?.general_advice, 8, 160),
    red_flags: cleanList(raw?.red_flags, 8, 160),
    references: sanitizeFamilyHealthReferences(raw?.references),
    disclaimer: cleanText(raw?.disclaimer, 400) || FAMILY_HEALTH_DISCLAIMER,
  };
}

function sanitizeReport(raw) {
  const risk = ["low", "medium", "high"].includes(raw?.risk_level) ? raw.risk_level : "medium";
  return {
    title: cleanText(raw?.title, 60) || "报告解读",
    report_type: cleanText(raw?.report_type, 30),
    risk_level: risk,
    summary: cleanText(raw?.summary, 500),
    abnormal_findings: (Array.isArray(raw?.abnormal_findings) ? raw.abnormal_findings : [])
      .slice(0, 12)
      .map((item) => ({
        item: cleanText(item?.item, 40),
        value: cleanText(item?.value, 60),
        reference_range: cleanText(item?.reference_range, 60),
        direction: cleanText(item?.direction, 20),
        meaning: cleanMultiline(item?.meaning, 360),
        possible_causes: cleanList(item?.possible_causes, 4, 120),
        suggested_action: cleanText(item?.suggested_action, 180),
        urgency: cleanText(item?.urgency, 20),
      }))
      .filter((item) => item.item || item.value),
    normal_findings: cleanList(raw?.normal_findings, 10, 160),
    what_it_means: cleanMultiline(raw?.what_it_means, 1200),
    action_plan: (Array.isArray(raw?.action_plan) ? raw.action_plan : [])
      .slice(0, 8)
      .map((step) => ({
        step: cleanText(step?.step, 120),
        timing: cleanText(step?.timing, 60),
        department: cleanText(step?.department, 40),
        detail: cleanText(step?.detail, 220),
      }))
      .filter((step) => step.step || step.detail),
    lifestyle_advice: cleanList(raw?.lifestyle_advice, 8, 180),
    next_steps: cleanList(raw?.next_steps, 8, 180),
    questions_for_doctor: cleanList(raw?.questions_for_doctor, 8, 160),
    follow_up: cleanText(raw?.follow_up, 200),
    red_flags: cleanList(raw?.red_flags, 8, 160),
    references: sanitizeFamilyHealthReferences(raw?.references),
    disclaimer: cleanText(raw?.disclaimer, 400) || FAMILY_HEALTH_DISCLAIMER,
  };
}

function sanitizeTcm(raw) {
  const constitution = raw?.constitution && typeof raw.constitution === "object" ? raw.constitution : {};
  return {
    title: cleanText(raw?.title, 40) || "中医问诊与调理建议",
    summary: cleanText(raw?.summary, 500),
    constitution: {
      type: cleanText(constitution?.type, 24) || "待进一步辨证",
      basis: cleanMultiline(constitution?.basis, 420),
      direction: cleanText(constitution?.direction, 160),
    },
    differentiation: cleanMultiline(raw?.differentiation, 1100),
    principles: cleanList(raw?.principles, 6, 160),
    diet: cleanList(raw?.diet, 8, 180),
    acupoints: (Array.isArray(raw?.acupoints) ? raw.acupoints : [])
      .slice(0, 6)
      .map((point) => ({
        name: cleanText(point?.name, 24),
        location: cleanText(point?.location, 120),
        method: cleanText(point?.method, 180),
        caution: cleanText(point?.caution, 160),
      }))
      .filter((point) => point.name),
    lifestyle: cleanList(raw?.lifestyle, 8, 180),
    seasonal_wellness: cleanList(raw?.seasonal_wellness, 6, 180),
    wellness_tips: cleanList(raw?.wellness_tips, 6, 180),
    cautions: cleanList(raw?.cautions, 6, 160),
    red_flags: cleanList(raw?.red_flags, 8, 160),
    references: sanitizeFamilyHealthReferences(raw?.references),
    disclaimer: cleanText(raw?.disclaimer, 460) || TCM_DISCLAIMER,
  };
}

function sanitizeExtract(raw) {
  const member = raw?.member && typeof raw.member === "object" ? raw.member : {};
  const records = (Array.isArray(raw?.records) ? raw.records : [])
    .slice(0, 10)
    .map((record) => ({
      date: cleanDate(record?.date),
      source: ["manual", "device", "screenshot", "voice"].includes(record?.source) ? record.source : "manual",
      note: cleanText(record?.note, 200),
      metrics: sanitizeMetrics(record?.metrics),
    }))
    .filter((record) => record.metrics.length > 0 || record.note);
  return {
    member: {
      name: cleanText(member.name, 20),
      relation: cleanText(member.relation, 20),
      birth_date: cleanDate(member.birth_date),
      gender: ["male", "female", "other", ""].includes(member.gender) ? member.gender : "",
      blood_type: cleanText(member.blood_type, 10),
      allergies: cleanText(member.allergies, 300),
      conditions: cleanText(member.conditions, 300),
      medical_history: cleanMultiline(member.medical_history, 1000),
    },
    records,
    summary: cleanText(raw?.summary, 300),
    alerts: cleanList(raw?.alerts, 6, 160),
    followups: cleanList(raw?.followups, 6, 120),
  };
}

export function sanitizeFamilyHealth(raw, action) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const safeAction = ACTION_SET.has(action) ? action : "consult";
  if (safeAction === "extract") return { action: safeAction, ...sanitizeExtract(data) };
  if (safeAction === "care") return { action: safeAction, ...sanitizeCare(data) };
  if (safeAction === "medication") return { action: safeAction, ...sanitizeMedication(data) };
  if (safeAction === "report") return { action: safeAction, ...sanitizeReport(data) };
  if (safeAction === "tcm") return { action: safeAction, ...sanitizeTcm(data) };
  return { action: "consult", ...sanitizeConsult(data) };
}

const CRITICAL_SYMPTOM_RE = /(胸痛|胸口压榨|呼吸困难|喘不上气|意识不清|昏迷|晕厥|抽搐|惊厥|大出血|吐血|咯血|便血|剧烈头痛|口角歪斜|说话不清|一侧无力|严重过敏|喉头水肿)/;
const SELF_HARM_RE = /(自杀|自伤|轻生|不想活|结束生命)/;

/**
 * 模型之外的确定性安全网：用户描述里已经出现危急信号时，不让「yellow/green」结论流出去。
 */
export function applyFamilyHealthSafety(result, { action, request } = {}) {
  if (!result || typeof result !== "object") return result;
  if (action === "consult" || action === "tcm") {
    const text = String(request || "");
    if (action === "tcm" && CRITICAL_SYMPTOM_RE.test(text)) {
      result.summary = `你提到的情况包含需要立即处理的危险信号，请优先拨打 120 或去急诊，不要只靠中医调理。${result.summary || ""}`.slice(0, 500);
      const flags = Array.isArray(result.red_flags) ? result.red_flags : [];
      for (const item of ["胸痛持续不缓解、呼吸困难、意识不清、抽搐或大出血时，立即拨打 120 或去急诊", "危急情况不要等待中医调理或自行用药"]) {
        if (!flags.includes(item)) flags.unshift(item);
      }
      result.red_flags = flags.slice(0, 8);
    } else if (SELF_HARM_RE.test(text)) {
      result.urgency = "red";
      result.summary = `你提到的情况需要立即获得真人支持，不要独处。${result.summary || ""}`.slice(0, 500);
      result.red_flags = [
        "有明确的自伤/自杀计划或行为时，立即联系当地急救（120）和心理危机干预热线，并确保身边有人陪伴",
        ...(Array.isArray(result.red_flags) ? result.red_flags : []),
      ].slice(0, 8);
      result.medication_plan = [];
    } else if (CRITICAL_SYMPTOM_RE.test(text)) {
      result.urgency = "red";
      result.summary = `你描述的情况包含需要立即处理的危险信号，请立即拨打 120 或去急诊。${result.summary || ""}`.slice(0, 500);
      const flags = Array.isArray(result.red_flags) ? result.red_flags : [];
      for (const item of ["胸痛持续不缓解、呼吸困难、意识不清、抽搐或大出血", "症状突然加重或无法判断时，立即拨打 120"]) {
        if (!flags.includes(item)) flags.unshift(item);
      }
      result.red_flags = flags.slice(0, 8);
      result.medication_plan = [];
    }
  }
  if (!result.disclaimer) result.disclaimer = FAMILY_HEALTH_DISCLAIMER;
  return result;
}

/** 供提示词使用的权威来源清单。 */
export function familyHealthSourcesPrompt() {
  return FAMILY_HEALTH_SOURCES.map((source) => `- ${source.title}（${source.org}）：${source.url}`).join("\n");
}

/** 把家庭成员、各栏档案/护理/问诊/用药/报告与中医建议压成聊天上下文，供今日对话调取。 */
export function summarizeFamilyHealthState(profile) {
  const health = profile?.state?.family_doctor;
  if (!health || typeof health !== "object") return "";
  const members = Array.isArray(health.members) ? health.members.filter(Boolean) : [];
  const records = Array.isArray(health.records) ? health.records.filter(Boolean) : [];
  const medications = Array.isArray(health.medications) ? health.medications.filter(Boolean) : [];
  const reports = Array.isArray(health.reports) ? health.reports.filter(Boolean) : [];
  const pieces = [];
  const clean = (value, max) => cleanText(value, max);
  const memberName = (member) => clean(member?.name || member?.relation, 12) || "家庭成员";
  if (members.length > 0) {
    pieces.push(`家庭成员 ${members.length} 人：${members.slice(0, 5).map(memberName).join("、")}`);
  }
  const activeId = clean(health.active_member_id, 40);
  const active = members.find((member) => member.id === activeId) || members[0] || null;
  if (active) {
    const conditions = clean(active.conditions, 80);
    const allergies = clean(active.allergies, 80);
    const history = clean(active.medical_history, 100);
    pieces.push(`当前关注：${memberName(active)}${conditions ? `（慢病/病史：${conditions}）` : ""}${allergies ? `，过敏：${allergies}` : ""}${history ? `，病史补充：${history}` : ""}`);
  }
  const metricsText = (record) => (Array.isArray(record?.metrics) ? record.metrics : [])
    .slice(0, 6)
    .map((metric) => `${clean(metric.label || metric.type, 12)} ${clean(metric.value, 24)}${clean(metric.unit, 8)}`)
    .filter(Boolean)
    .join("、");
  // 每个成员一条精简概览，方便在今日对话里直接问任意一位家人的情况。
  const memberOverview = members.slice(0, 4).map((member) => {
    const latest = records
      .filter((record) => record.member_id === member.id)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0];
    const meds = medications
      .filter((med) => med.member_id === member.id && med.status !== "stopped")
      .slice(0, 3)
      .map((med) => clean(med.name, 16))
      .filter(Boolean);
    const latestReport = reports
      .filter((report) => report.member_id === member.id)
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0];
    if (!latest && meds.length === 0 && !latestReport && member.id !== active?.id) return "";
    return `${memberName(member)}：${latest ? `最近 ${clean(latest.date, 10)} ${metricsText(latest) || clean(latest.note, 30)}` : "暂无指标记录"}${meds.length > 0 ? `；在服药物 ${meds.join("、")}` : ""}${latestReport ? `；最近报告「${clean(latestReport.title, 20)}」${latestReport.risk_level === "high" ? "（高风险）" : latestReport.risk_level === "low" ? "（低风险）" : "（需关注）"}` : ""}`;
  }).filter(Boolean);
  if (memberOverview.length > 0) pieces.push(`成员健康概览：${memberOverview.join("｜")}`);

  const activeRecords = records
    .filter((record) => !active || !record.member_id || record.member_id === active.id)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
    .slice(0, 3);
  if (activeRecords.length > 0) {
    pieces.push(`最近健康记录：${activeRecords.map((record) => {
      const metrics = metricsText(record);
      return `${clean(record.date, 10)} ${metrics}${record.note ? `（${clean(record.note, 24)}）` : ""}`;
    }).join("；")}`);
  }
  const relevantMeds = medications
    .filter((med) => (!active || !med.member_id || med.member_id === active.id) && med.status !== "stopped")
    .slice(0, 6)
    .map((med) => `${clean(med.name, 16)}${med.dose ? ` ${clean(med.dose, 16)}` : ""}${med.frequency ? ` ${clean(med.frequency, 16)}` : ""}${med.purpose ? `（${clean(med.purpose, 24)}）` : ""}`)
    .filter(Boolean);
  if (relevantMeds.length > 0) pieces.push(`在服药物：${relevantMeds.join("；")}`);
  const relevantReports = reports
    .filter((report) => !active || !report.member_id || report.member_id === active.id)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
    .slice(0, 2);
  if (relevantReports.length > 0) {
    pieces.push(`最近报告：${relevantReports.map((report) => {
      const abnormal = (Array.isArray(report.abnormal_findings) ? report.abnormal_findings : [])
        .slice(0, 3)
        .map((item) => `${clean(item.item, 16)}${item.value ? ` ${clean(item.value, 20)}` : ""}`)
        .join("、");
      return `${clean(report.date, 10)}「${clean(report.title, 24)}」${report.risk_level === "high" ? "高风险" : report.risk_level === "low" ? "低风险" : "需关注"}${report.summary ? `：${clean(report.summary, 80)}` : ""}${abnormal ? `；异常项：${abnormal}` : ""}`;
    }).join("；")}`);
  }
  const activeKey = active?.id || "";
  const care = activeKey && health.care && typeof health.care === "object" ? health.care[activeKey] : null;
  if (care) {
    const sectionTitles = (Array.isArray(care.sections) ? care.sections : []).slice(0, 6).map((section) => clean(section?.title, 16)).filter(Boolean);
    pieces.push(`轻护理方案：${clean(care.title, 30)}${care.summary ? `：${clean(care.summary, 100)}` : ""}${sectionTitles.length ? `（${sectionTitles.join("、")}）` : ""}`);
  }
  const consult = activeKey && health.consults && typeof health.consults === "object" ? health.consults[activeKey] : null;
  if (consult) {
    pieces.push(`最近轻问诊：${clean(consult.title, 30)}（${consult.urgency === "red" ? "需立即就医" : consult.urgency === "green" ? "可先观察" : "建议近期就医"}）${consult.summary ? `：${clean(consult.summary, 100)}` : ""}${consult.assessment ? `；评估：${clean(consult.assessment, 120)}` : ""}`);
  }
  const medGuide = activeKey && health.med_guides && typeof health.med_guides === "object" ? health.med_guides[activeKey] : null;
  if (medGuide) {
    const names = (Array.isArray(medGuide.medications) ? medGuide.medications : []).slice(0, 4).map((med) => clean(med?.name, 16)).filter(Boolean);
    pieces.push(`最近用药指导：${clean(medGuide.title, 30)}${names.length ? `（${names.join("、")}）` : ""}`);
  }
  const tcm = activeKey && health.tcm && typeof health.tcm === "object" ? health.tcm[activeKey] : null;
  if (tcm) {
    pieces.push(`最近中医问诊：${clean(tcm.title, 30)}${tcm.constitution?.type ? `；体质倾向：${clean(tcm.constitution.type, 20)}` : ""}${tcm.summary ? `：${clean(tcm.summary, 100)}` : ""}${(Array.isArray(tcm.principles) && tcm.principles.length > 0) ? `；调理原则：${tcm.principles.slice(0, 3).map((item) => clean(item, 30)).join("、")}` : ""}`);
  }
  return pieces.join("；").slice(0, 2600);
}
