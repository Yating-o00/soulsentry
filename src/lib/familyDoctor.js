// 家庭医生搭子识别与本地数据整理：
// 只在明确的家庭健康 / 家庭医生语境下启用健康档案、轻护理、轻问诊、用药与报告模块，
// 避免把普通「健康」相关搭子都误判成家庭医生。
import { shanghaiTodayKey } from "./timeCore.js";

const FAMILY_DOCTOR_TERMS = /(家庭医生|全科医生|健康管家|家庭健康|健康管理|慢病|用药|服药|体检报告|化验单|药单|问诊|护理|健康档案|血压|血糖|family doctor|health coach|medical|caregiver)/i;
const FAMILY_DOCTOR_STRONG_TERMS = /(家庭医生|全科医生|医生|健康管家|家庭健康|健康管理|慢病|用药管理|体检报告|化验单|健康档案|family doctor|health coach)/i;

export function isFamilyDoctorBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const home = buddy.home && typeof buddy.home === "object" ? buddy.home : {};
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules : []).flatMap((module) => [
      module?.label,
      module?.hint,
      module?.instructions,
    ]),
    home.title,
    home.subtitle,
    home.focus,
    ...(Array.isArray(home.scenarios) ? home.scenarios.flatMap((item) => [item?.title, item?.goal, item?.prompt]) : []),
    ...(Array.isArray(home.quick_actions) ? home.quick_actions.flatMap((item) => [item?.label, item?.prompt]) : []),
    ...(Array.isArray(home.checklist) ? home.checklist : []),
    ...(Array.isArray(buddy.plan?.lines) ? buddy.plan.lines : []),
  ].filter(Boolean).join(" ");
  if (!FAMILY_DOCTOR_TERMS.test(corpus)) return false;
  return FAMILY_DOCTOR_STRONG_TERMS.test(corpus) || /家庭医生|健康|医生|护理/.test(String(buddy.name || ""));
}

export function memberAgeLabel(birthDate) {
  const text = String(birthDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const birth = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return "";
  const now = new Date();
  let months = (now.getUTCFullYear() - birth.getUTCFullYear()) * 12 + (now.getUTCMonth() - birth.getUTCMonth());
  if (now.getUTCDate() < birth.getUTCDate()) months -= 1;
  if (months < 0) return "";
  if (months < 24) return `${months} 个月`;
  const years = Math.floor(months / 12);
  return `${years} 岁`;
}

export function familyMemberLabel(member) {
  if (!member) return "家庭成员";
  return String(member.name || member.relation || "家庭成员").slice(0, 20);
}

export function normalizeFamilyMembers(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((member) => ({
      id: String(member?.id || "").slice(0, 48),
      name: String(member?.name || "").trim().slice(0, 20),
      relation: String(member?.relation || "").trim().slice(0, 20),
      birth_date: /^\d{4}-\d{2}-\d{2}$/.test(String(member?.birth_date || "")) ? String(member.birth_date) : "",
      gender: ["male", "female", "other"].includes(member?.gender) ? member.gender : "",
      blood_type: String(member?.blood_type || "").trim().slice(0, 10),
      allergies: String(member?.allergies || "").trim().slice(0, 300),
      conditions: String(member?.conditions || "").trim().slice(0, 300),
      medical_history: String(member?.medical_history || "").trim().slice(0, 1000),
      created_at: String(member?.created_at || "").slice(0, 40),
    }))
    .filter((member) => member.id && (member.name || member.relation));
}

export function normalizeMetrics(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((metric) => ({
      type: String(metric?.type || "other").slice(0, 24),
      label: String(metric?.label || "指标").slice(0, 20),
      value: String(metric?.value ?? "").trim().slice(0, 40),
      unit: String(metric?.unit || "").trim().slice(0, 16),
      note: String(metric?.note || "").trim().slice(0, 80),
    }))
    .filter((metric) => metric.value);
}

export function normalizeHealthRecords(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((record) => ({
      id: String(record?.id || "").slice(0, 48),
      member_id: String(record?.member_id || "").slice(0, 48),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(record?.date || "")) ? String(record.date) : "",
      metrics: normalizeMetrics(record?.metrics),
      note: String(record?.note || "").trim().slice(0, 200),
      source: ["manual", "device", "screenshot", "voice"].includes(record?.source) ? record.source : "manual",
      created_at: String(record?.created_at || "").slice(0, 40),
    }))
    .filter((record) => record.date && (record.metrics.length > 0 || record.note))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-300);
}

export function recordsForMember(records, memberId) {
  const list = normalizeHealthRecords(records);
  return memberId ? list.filter((record) => record.member_id === memberId) : list;
}

export function latestRecordForMember(records, memberId) {
  const list = recordsForMember(records, memberId);
  return list.length > 0 ? list[list.length - 1] : null;
}

/** 取某个指标最近 n 次的数值，用于轻量趋势图。 */
export function metricSeries(records, memberId, type) {
  return recordsForMember(records, memberId)
    .map((record) => {
      const metric = record.metrics.find((item) => item.type === type);
      if (!metric) return null;
      const numeric = Number.parseFloat(String(metric.value).replace(/[^\d.]/g, ""));
      if (!Number.isFinite(numeric)) return null;
      return { date: record.date, value: numeric, unit: metric.unit, label: metric.label };
    })
    .filter(Boolean)
    .slice(-12);
}

export function normalizeMedications(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((med) => ({
      id: String(med?.id || "").slice(0, 48),
      member_id: String(med?.member_id || "").slice(0, 48),
      name: String(med?.name || "").trim().slice(0, 40),
      dose: String(med?.dose || "").trim().slice(0, 40),
      frequency: String(med?.frequency || "").trim().slice(0, 40),
      times: (Array.isArray(med?.times) ? med.times : []).map((time) => String(time || "").slice(0, 5)).filter(Boolean).slice(0, 6),
      purpose: String(med?.purpose || "").trim().slice(0, 120),
      status: ["active", "paused", "prn", "stopped"].includes(med?.status) ? med.status : "active",
      start_date: /^\d{4}-\d{2}-\d{2}$/.test(String(med?.start_date || "")) ? String(med.start_date) : "",
      end_date: /^\d{4}-\d{2}-\d{2}$/.test(String(med?.end_date || "")) ? String(med.end_date) : "",
      notes: String(med?.notes || "").trim().slice(0, 200),
      created_at: String(med?.created_at || "").slice(0, 40),
    }))
    .filter((med) => med.id && med.name);
}

export function medicationsForMember(medications, memberId) {
  const list = normalizeMedications(medications);
  return memberId ? list.filter((med) => med.member_id === memberId) : list;
}

export function normalizeReports(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((report) => ({
      id: String(report?.id || "").slice(0, 48),
      member_id: String(report?.member_id || "").slice(0, 48),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(report?.date || "")) ? String(report.date) : "",
      title: String(report?.title || "报告").trim().slice(0, 60),
      report_type: String(report?.report_type || "").slice(0, 30),
      risk_level: ["low", "medium", "high"].includes(report?.risk_level) ? report.risk_level : "medium",
      summary: String(report?.summary || "").slice(0, 500),
      abnormal_findings: Array.isArray(report?.abnormal_findings)
        ? report.abnormal_findings.slice(0, 12).map((item) => ({
            item: String(item?.item || "").slice(0, 40),
            value: String(item?.value || "").slice(0, 60),
            reference_range: String(item?.reference_range || "").slice(0, 60),
            direction: String(item?.direction || "").slice(0, 20),
            meaning: String(item?.meaning || "").slice(0, 360),
            possible_causes: (Array.isArray(item?.possible_causes) ? item.possible_causes : []).map((cause) => String(cause || "").slice(0, 120)).filter(Boolean).slice(0, 4),
            suggested_action: String(item?.suggested_action || "").slice(0, 180),
            urgency: String(item?.urgency || "").slice(0, 20),
          }))
        : [],
      normal_findings: (Array.isArray(report?.normal_findings) ? report.normal_findings : []).map((item) => String(item || "").slice(0, 160)).filter(Boolean).slice(0, 10),
      what_it_means: String(report?.what_it_means || "").slice(0, 1200),
      action_plan: (Array.isArray(report?.action_plan) ? report.action_plan : []).slice(0, 8).map((step) => ({
        step: String(step?.step || "").slice(0, 120),
        timing: String(step?.timing || "").slice(0, 60),
        department: String(step?.department || "").slice(0, 40),
        detail: String(step?.detail || "").slice(0, 220),
      })).filter((step) => step.step || step.detail),
      lifestyle_advice: (Array.isArray(report?.lifestyle_advice) ? report.lifestyle_advice : []).map((item) => String(item || "").slice(0, 180)).filter(Boolean).slice(0, 8),
      next_steps: (Array.isArray(report?.next_steps) ? report.next_steps : []).map((item) => String(item || "").slice(0, 180)).filter(Boolean).slice(0, 8),
      questions_for_doctor: (Array.isArray(report?.questions_for_doctor) ? report.questions_for_doctor : []).map((item) => String(item || "").slice(0, 160)).filter(Boolean).slice(0, 8),
      follow_up: String(report?.follow_up || "").slice(0, 200),
      red_flags: (Array.isArray(report?.red_flags) ? report.red_flags : []).map((item) => String(item || "").slice(0, 160)).filter(Boolean).slice(0, 8),
      references: (Array.isArray(report?.references) ? report.references : []).slice(0, 4).map((ref) => ({
        title: String(ref?.title || "").slice(0, 80),
        url: String(ref?.url || "").slice(0, 300),
        org: String(ref?.org || "").slice(0, 60),
      })).filter((ref) => ref.title && ref.url),
      disclaimer: String(report?.disclaimer || "").slice(0, 400),
      file_url: String(report?.file_url || "").slice(0, 500),
      created_at: String(report?.created_at || "").slice(0, 40),
    }))
    .filter((report) => report.id)
    .sort((a, b) => String(b.date || b.created_at).localeCompare(String(a.date || a.created_at)))
    .slice(0, 60);
}

export function normalizeTcmResult(raw) {
  if (!raw || typeof raw !== "object") return null;
  const constitution = raw.constitution && typeof raw.constitution === "object" ? raw.constitution : {};
  const list = (value, max = 8, len = 180) => (Array.isArray(value) ? value : [])
    .map((item) => String(item || "").slice(0, len))
    .filter(Boolean)
    .slice(0, max);
  return {
    title: String(raw.title || "中医问诊与调理建议").slice(0, 40),
    summary: String(raw.summary || "").slice(0, 500),
    constitution: {
      type: String(constitution.type || "待进一步辨证").slice(0, 24),
      basis: String(constitution.basis || "").slice(0, 420),
      direction: String(constitution.direction || "").slice(0, 160),
    },
    differentiation: String(raw.differentiation || "").slice(0, 1100),
    principles: list(raw.principles, 6, 160),
    diet: list(raw.diet, 8, 180),
    acupoints: (Array.isArray(raw.acupoints) ? raw.acupoints : []).slice(0, 6).map((point) => ({
      name: String(point?.name || "").slice(0, 24),
      location: String(point?.location || "").slice(0, 120),
      method: String(point?.method || "").slice(0, 180),
      caution: String(point?.caution || "").slice(0, 160),
    })).filter((point) => point.name),
    lifestyle: list(raw.lifestyle, 8, 180),
    seasonal_wellness: list(raw.seasonal_wellness, 6, 180),
    wellness_tips: list(raw.wellness_tips, 6, 180),
    cautions: list(raw.cautions, 6, 160),
    red_flags: list(raw.red_flags, 8, 160),
    references: (Array.isArray(raw.references) ? raw.references : []).slice(0, 4).map((ref) => ({
      title: String(ref?.title || "").slice(0, 80),
      url: String(ref?.url || "").slice(0, 300),
      org: String(ref?.org || "").slice(0, 60),
    })).filter((ref) => ref.title && ref.url),
    disclaimer: String(raw.disclaimer || "").slice(0, 460),
    request: String(raw.request || "").slice(0, 600),
    generated_at: String(raw.generated_at || "").slice(0, 40),
  };
}

export function reportsForMember(reports, memberId) {
  const list = normalizeReports(reports);
  return memberId ? list.filter((report) => report.member_id === memberId) : list;
}

export function todayKey() {
  return shanghaiTodayKey(new Date());
}

export function riskMeta(level) {
  if (level === "high") return { label: "高风险", tone: "rose" };
  if (level === "low") return { label: "低风险", tone: "emerald" };
  return { label: "需关注", tone: "amber" };
}

export function urgencyMeta(urgency) {
  if (urgency === "red") return { label: "立即就医", tone: "rose" };
  if (urgency === "green") return { label: "可先观察", tone: "emerald" };
  return { label: "近期就医", tone: "amber" };
}

export function metricGlyph(type) {
  switch (type) {
    case "blood_pressure": return "血压";
    case "blood_glucose": return "血糖";
    case "weight": return "体重";
    case "heart_rate": return "心率";
    case "temperature": return "体温";
    case "spo2": return "血氧";
    default: return "指标";
  }
}
