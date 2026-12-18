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

const ACTION_SET = new Set(["extract", "care", "consult", "medication", "report"]);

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
  return {
    title: cleanText(raw?.title, 40) || "轻问诊建议",
    urgency,
    summary: cleanText(raw?.summary, 400),
    assessment: cleanMultiline(raw?.assessment, 900),
    possible_directions: cleanList(raw?.possible_directions, 6, 160),
    home_care: cleanList(raw?.home_care, 8, 160),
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
      .slice(0, 10)
      .map((item) => ({
        item: cleanText(item?.item, 40),
        value: cleanText(item?.value, 60),
        meaning: cleanMultiline(item?.meaning, 300),
        urgency: cleanText(item?.urgency, 20),
      }))
      .filter((item) => item.item || item.value),
    normal_findings: cleanList(raw?.normal_findings, 8, 160),
    what_it_means: cleanMultiline(raw?.what_it_means, 900),
    next_steps: cleanList(raw?.next_steps, 8, 160),
    questions_for_doctor: cleanList(raw?.questions_for_doctor, 8, 160),
    follow_up: cleanText(raw?.follow_up, 200),
    references: sanitizeFamilyHealthReferences(raw?.references),
    disclaimer: cleanText(raw?.disclaimer, 400) || FAMILY_HEALTH_DISCLAIMER,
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
  return { action: "consult", ...sanitizeConsult(data) };
}

const CRITICAL_SYMPTOM_RE = /(胸痛|胸口压榨|呼吸困难|喘不上气|意识不清|昏迷|晕厥|抽搐|惊厥|大出血|吐血|咯血|便血|剧烈头痛|口角歪斜|说话不清|一侧无力|严重过敏|喉头水肿)/;
const SELF_HARM_RE = /(自杀|自伤|轻生|不想活|结束生命)/;

/**
 * 模型之外的确定性安全网：用户描述里已经出现危急信号时，不让「yellow/green」结论流出去。
 */
export function applyFamilyHealthSafety(result, { action, request } = {}) {
  if (!result || typeof result !== "object") return result;
  if (action === "consult") {
    const text = String(request || "");
    if (SELF_HARM_RE.test(text)) {
      result.urgency = "red";
      result.summary = `你提到的情况需要立即获得真人支持，不要独处。${result.summary || ""}`.slice(0, 500);
      result.red_flags = [
        "有明确的自伤/自杀计划或行为时，立即联系当地急救（120）和心理危机干预热线，并确保身边有人陪伴",
        ...(Array.isArray(result.red_flags) ? result.red_flags : []),
      ].slice(0, 8);
    } else if (CRITICAL_SYMPTOM_RE.test(text)) {
      result.urgency = "red";
      result.summary = `你描述的情况包含需要立即处理的危险信号，请立即拨打 120 或去急诊。${result.summary || ""}`.slice(0, 500);
      const flags = Array.isArray(result.red_flags) ? result.red_flags : [];
      for (const item of ["胸痛持续不缓解、呼吸困难、意识不清、抽搐或大出血", "症状突然加重或无法判断时，立即拨打 120"]) {
        if (!flags.includes(item)) flags.unshift(item);
      }
      result.red_flags = flags.slice(0, 8);
    }
  }
  if (!result.disclaimer) result.disclaimer = FAMILY_HEALTH_DISCLAIMER;
  return result;
}

/** 供提示词使用的权威来源清单。 */
export function familyHealthSourcesPrompt() {
  return FAMILY_HEALTH_SOURCES.map((source) => `- ${source.title}（${source.org}）：${source.url}`).join("\n");
}

/** 把家庭成员、最近指标、在服药物和最近报告压成聊天上下文。 */
export function summarizeFamilyHealthState(profile) {
  const health = profile?.state?.family_doctor;
  if (!health || typeof health !== "object") return "";
  const members = Array.isArray(health.members) ? health.members.filter(Boolean) : [];
  const records = Array.isArray(health.records) ? health.records.filter(Boolean) : [];
  const medications = Array.isArray(health.medications) ? health.medications.filter(Boolean) : [];
  const reports = Array.isArray(health.reports) ? health.reports.filter(Boolean) : [];
  const pieces = [];
  if (members.length > 0) {
    pieces.push(`家庭成员 ${members.length} 人：${members.slice(0, 5).map((member) => cleanText(member.name || member.relation, 12)).filter(Boolean).join("、")}`);
  }
  const activeId = cleanText(health.active_member_id, 40);
  const active = members.find((member) => member.id === activeId) || members[0] || null;
  if (active) {
    const conditions = cleanText(active.conditions, 60);
    const allergies = cleanText(active.allergies, 60);
    pieces.push(`当前关注：${cleanText(active.name || active.relation, 12) || "家庭成员"}${conditions ? `（${conditions}）` : ""}${allergies ? `，过敏：${allergies}` : ""}`);
  }
  const memberRecords = records
    .filter((record) => !active || !record.member_id || record.member_id === active.id)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const latest = memberRecords[0];
  if (latest) {
    const metrics = (Array.isArray(latest.metrics) ? latest.metrics : [])
      .slice(0, 3)
      .map((metric) => `${cleanText(metric.label || metric.type, 12)} ${cleanText(metric.value, 20)}${cleanText(metric.unit, 8)}`)
      .filter(Boolean)
      .join("、");
    if (metrics) pieces.push(`最近记录 ${cleanText(latest.date, 10)}：${metrics}`);
  }
  const activeMeds = medications
    .filter((med) => (!active || !med.member_id || med.member_id === active.id) && med.status !== "stopped")
    .slice(0, 5)
    .map((med) => cleanText(med.name, 16))
    .filter(Boolean);
  if (activeMeds.length > 0) pieces.push(`在服药物：${activeMeds.join("、")}`);
  const latestReport = reports
    .filter((report) => !active || !report.member_id || report.member_id === active.id)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))[0];
  if (latestReport) {
    pieces.push(`最近报告：${cleanText(latestReport.title, 20)}${latestReport.risk_level ? `（${latestReport.risk_level === "high" ? "高风险" : latestReport.risk_level === "low" ? "低风险" : "需关注"}）` : ""}`);
  }
  return pieces.join("；");
}
