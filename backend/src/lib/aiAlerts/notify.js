import { createHash } from "node:crypto";
import { REASONS } from "./rules.js";

const CHANNEL = "ai_monitor";
const LINK = "/AdminStats?view=ai";
const TITLES = {
  model_kimi: "Kimi 模型尝试异常",
  model_deepseek: "DeepSeek 模型尝试异常",
  business_failure: "AI 业务失败比例异常",
  collection_unavailable: "AI 运行记录采集异常",
  application_unavailable: "应用健康检查异常",
};
const PHASES = { firing: "异常提醒", reminder: "异常仍在持续", resolved: "已恢复" };
const safeId = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value);
const safeError = code => Object.assign(new Error(code), { code });

function safeEvent(event) {
  if (!event || !safeId(event.id) || !safeId(event.incidentId) || !Object.hasOwn(TITLES, event.key)
    || !Object.hasOwn(PHASES, event.phase) || !REASONS.includes(event.reason)
    || typeof event.at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(event.at)
    || !Number.isFinite(Date.parse(event.at)) || new Date(event.at).toISOString().slice(0, 19) !== event.at.slice(0, 19)) throw safeError("invalid_alert_event");
  const sample = event.sample ?? null;
  if (sample !== null && (!Number.isSafeInteger(sample.numerator) || !Number.isSafeInteger(sample.denominator)
    || sample.numerator < 0 || sample.denominator < sample.numerator
    || (sample.denominator === 0 ? sample.rate !== null : !Number.isFinite(sample.rate) || sample.rate < 0 || sample.rate > 1
      || Math.abs(sample.rate - sample.numerator / sample.denominator) > 0.000001))) throw safeError("invalid_alert_event");
  return { id: event.id, key: event.key, phase: event.phase, at: new Date(event.at).toISOString(), reason: event.reason,
    sample: sample === null ? null : { numerator: sample.numerator, denominator: sample.denominator, rate: sample.rate } };
}

// Only in-app rows are written. No push, WeChat, email, prompts or per-request
// metadata participates in delivery. Recipient identities never enter alert state.
export async function deliverAdminAlert(prisma, event) {
  const value = safeEvent(event);
  const title = `${PHASES[value.phase]} · ${TITLES[value.key]}`;
  const sampleText = value.sample === null ? "当前没有可确认的比率样本。"
    : `受影响 / 已知样本：${value.sample.numerator} / ${value.sample.denominator}${value.sample.rate === null ? "（比率未知）" : `（${(value.sample.rate * 100).toFixed(1)}%）`}。`;
  const body = `${sampleText}观测时间：${value.at}。请在管理员空间核对采集状态、模型尝试与最终业务结果；通知不包含对话正文。`;
  try {
    return await prisma.$transaction(async transaction => {
      const recipients = await transaction.user.findMany({ where: { role: "ADMIN" }, select: { id: true }, orderBy: { id: "asc" }, take: 101 });
      if (!recipients.length) throw safeError("no_admin_recipients");
      if (recipients.length > 100) throw safeError("admin_recipient_limit");
      for (const recipient of recipients) {
        const id = `ai_monitor_${createHash("sha256").update(JSON.stringify([value.id, recipient.id])).digest("hex")}`;
        await transaction.notification.upsert({ where: { id }, update: {}, create: {
          id, userId: recipient.id, title, body, channel: CHANNEL, status: "SENT",
          payload: { type: CHANNEL, link: LINK },
        } });
      }
      return { recipients: recipients.length };
    });
  } catch (error) {
    if (["no_admin_recipients", "admin_recipient_limit"].includes(error?.code)) throw safeError(error.code);
    throw safeError("alert_delivery_failed");
  }
}
