// 教陪搭子共享状态：作业、计时、检查、积分与互动记录都保存在搭子状态里。
import { useBuddyState } from "./shared";

export const TUTOR_GRADES = ["一年级", "二年级", "三年级", "四年级", "五年级", "六年级"];
export const TUTOR_SUBJECTS = ["语文", "数学", "英语", "科学", "道法", "其他"];
export const TUTOR_TYPES = ["课后作业", "订正", "阅读", "背诵", "预习", "实践"];
export const POINT_RULES = {
  complete: 10,
  onTimeBonus: 5,
  checkGood: 8,
  checkImprove: 4,
  dailyAll: 5,
  interaction: 3,
  askTextCost: 5,
  askPhotoCost: 8,
  checkCost: 2,
};

export function tutorTodayKey() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

export function newTutorState() {
  return {
    grade: "",
    assignments: [],
    checks: [],
    interactions: [],
    points: 30,
    ledger: [{ id: "welcome", delta: 30, reason: "教陪搭子见面礼", at: new Date().toISOString() }],
    streak: { last_date: "", count: 0 },
  };
}

export function useTutorState(buddyId) {
  const { state, patch } = useBuddyState(buddyId);
  const raw = state?.tutor && typeof state.tutor === "object" ? state.tutor : {};
  const tutor = {
    ...newTutorState(),
    ...raw,
    assignments: Array.isArray(raw.assignments) ? raw.assignments : [],
    checks: Array.isArray(raw.checks) ? raw.checks : [],
    interactions: Array.isArray(raw.interactions) ? raw.interactions : [],
    ledger: Array.isArray(raw.ledger) ? raw.ledger : [],
    streak: raw.streak && typeof raw.streak === "object" ? raw.streak : { last_date: "", count: 0 },
  };
  const update = (next) => patch({ tutor: next });
  return { tutor, update, patch };
}

export function addPoints(tutor, delta, reason) {
  const safeDelta = Math.round(Number(delta) || 0);
  return {
    ...tutor,
    points: Math.max(0, Math.round(Number(tutor.points) || 0) + safeDelta),
    ledger: [{ id: `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, delta: safeDelta, reason, at: new Date().toISOString() }, ...(tutor.ledger || [])].slice(0, 80),
  };
}

export function pointsThisWeek(tutor) {
  const now = Date.now();
  const weekStart = now - ((now + 8 * 3600000) % (7 * 86400000));
  return (tutor.ledger || []).filter((item) => Date.parse(item.at || "") >= weekStart && Number(item.delta) > 0).reduce((sum, item) => sum + Number(item.delta), 0);
}

export function completedToday(tutor) {
  const today = tutorTodayKey();
  return (tutor.assignments || []).filter((item) => item.date === today && item.status === "done").length;
}

export function todayAssignments(tutor) {
  const today = tutorTodayKey();
  return (tutor.assignments || []).filter((item) => item.date === today).sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
}

export function localEstimate({ grade, subject, type, quantity, difficulty }) {
  const level = TUTOR_GRADES.indexOf(grade) + 1 || 3;
  const base = { 语文: 22, 数学: 22, 英语: 18, 科学: 15, 道法: 12, 其他: 15 }[subject] || 15;
  const typeFactor = { 课后作业: 1, 订正: 0.7, 阅读: 0.9, 背诵: 0.8, 实践: 1.2, 预习: 0.6 }[type] || 1;
  const qty = Math.max(1, Math.min(30, Number(quantity) || 1));
  const diff = Math.max(1, Math.min(3, Number(difficulty) || 2));
  const minutes = Math.round(base * typeFactor * (1 + (level - 1) * 0.14) * (1 + Math.min(2.2, (qty - 1) * 0.35)) * (0.85 + diff * 0.2));
  return Math.max(8, Math.min(70, minutes));
}

export function streakLabel(tutor) {
  const today = tutorTodayKey();
  const yesterday = new Date(Date.now() + 8 * 3600000 - 86400000).toISOString().slice(0, 10);
  const last = tutor.streak?.last_date;
  const count = Number(tutor.streak?.count) || 0;
  if (last === today) return `${count} 天`;
  if (last === yesterday) return `${count} 天（今天还没打卡）`;
  return "从今天开始";
}

export function markStreak(tutor) {
  const today = tutorTodayKey();
  if (tutor.streak?.last_date === today) return tutor;
  const yesterday = new Date(Date.now() + 8 * 3600000 - 86400000).toISOString().slice(0, 10);
  const count = tutor.streak?.last_date === yesterday ? (Number(tutor.streak.count) || 0) + 1 : 1;
  return { ...tutor, streak: { last_date: today, count } };
}

export function formatTutorTime(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0));
  return value >= 60 ? `${Math.floor(value / 60)} 小时 ${value % 60} 分` : `${value} 分钟`;
}
