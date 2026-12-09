// 反馈邮件：用户提交「反馈与联系」后，把内容同时发到产品邮箱。
// 独立后端不再依赖 Base44 SendEmail，改用标准 SMTP；未配置 SMTP 时只保存反馈，不谎称已发信。
import nodemailer from "nodemailer";

export const DEFAULT_FEEDBACK_TO = "dengyating0330@gmail.com";

const TYPE_LABELS = {
  bug: "问题 / Bug 反馈",
  feature: "功能建议",
  other: "其他留言",
};

function clean(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

/** 共享的 SMTP 连接配置：反馈邮件与约定提醒邮件复用同一套环境变量。 */
export function smtpMailConfig() {
  const user = clean(process.env.SMTP_USER, 200);
  const pass = String(process.env.SMTP_PASS || "");
  const host = clean(process.env.SMTP_HOST, 200) || (user.endsWith("@gmail.com") ? "smtp.gmail.com" : "");
  const port = Number(process.env.SMTP_PORT || 587) || 587;
  const secure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
  return {
    host,
    port,
    secure,
    user,
    pass,
    from: clean(process.env.FEEDBACK_FROM, 300) || user || "no-reply@xinzhan-soulsentry.cn",
  };
}

export function feedbackMailConfig() {
  return {
    ...smtpMailConfig(),
    to: clean(process.env.FEEDBACK_TO, 200) || DEFAULT_FEEDBACK_TO,
  };
}

export function isFeedbackMailConfigured(config = feedbackMailConfig()) {
  return Boolean(config.host && config.from && config.to && (!config.user || config.pass));
}

/** 反馈邮件正文：纯文本 + HTML 双版本，所有用户输入都做转义。 */
export function buildFeedbackMail(feedback, { config = feedbackMailConfig(), user = null, page = "" } = {}) {
  const typeLabel = TYPE_LABELS[feedback?.type] || TYPE_LABELS.other;
  const contact = clean(feedback?.contactInfo, 200);
  const content = String(feedback?.content || "").slice(0, 4000);
  const createdAt = feedback?.createdAt ? new Date(feedback.createdAt).toISOString() : new Date().toISOString();
  const userName = clean(user?.displayName || user?.email || "未登录用户", 120);
  const userEmail = clean(user?.email, 200);
  const userId = clean(user?.id, 80);
  const feedbackId = clean(feedback?.id, 80);
  const currentPage = clean(page, 300);

  const subject = `[心栈反馈] ${typeLabel} · ${contact}`.slice(0, 120);
  const text = [
    `新的用户反馈（${typeLabel}）`,
    "----------------------------------------",
    `用户：${userName}${userEmail && userEmail !== userName ? ` <${userEmail}>` : ""}`,
    userId ? `用户 ID：${userId}` : "",
    `联系方式：${contact}`,
    feedbackId ? `反馈 ID：${feedbackId}` : "",
    `时间：${createdAt}`,
    currentPage ? `来源页面：${currentPage}` : "",
    "",
    "反馈内容：",
    content,
  ]
    .filter((line) => line !== "")
    .join("\n");

  const rows = [
    ["用户", `${userName}${userEmail && userEmail !== userName ? ` &lt;${escapeHtml(userEmail)}&gt;` : ""}`],
    userId ? ["用户 ID", escapeHtml(userId)] : null,
    ["联系方式", escapeHtml(contact)],
    feedbackId ? ["反馈 ID", escapeHtml(feedbackId)] : null,
    ["时间", escapeHtml(createdAt)],
    currentPage ? ["来源页面", escapeHtml(currentPage)] : null,
  ].filter(Boolean);

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#292524;background:#faf9f7;border-radius:16px;">
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#384877;color:#fff;font-size:12px;">心栈反馈</div>
      <h2 style="margin:14px 0 4px;font-size:20px;">${escapeHtml(typeLabel)}</h2>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;line-height:1.7;">
        ${rows
          .map(
            ([label, value]) =>
              `<tr><td style="width:88px;color:#78716c;vertical-align:top;padding:3px 0;">${label}</td><td style="padding:3px 0;">${value}</td></tr>`
          )
          .join("")}
      </table>
      <div style="background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.8;white-space:pre-wrap;">${escapeHtml(content)}</div>
      <p style="margin-top:16px;color:#a8a29e;font-size:11px;">此邮件由心栈 SoulSentry 反馈系统自动发送。</p>
    </div>
  `;

  return {
    from: config.from,
    to: config.to,
    subject,
    text,
    html,
    ...(isEmail(contact) ? { replyTo: contact } : {}),
  };
}

let transportFactory = null;

/** 测试注入：返回一个带 sendMail(message) 的对象。 */
export function setFeedbackMailTransportFactory(factory) {
  transportFactory = factory;
}

export function resetFeedbackMailTransportFactory() {
  transportFactory = null;
}

export async function sendFeedbackMail({ feedback, user = null, page = "" }) {
  const config = feedbackMailConfig();
  if (!isFeedbackMailConfigured(config)) {
    return { sent: false, reason: "not_configured" };
  }
  const message = buildFeedbackMail(feedback, { config, user, page });
  const transport = transportFactory
    ? transportFactory(config)
    : nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        ...(config.user ? { auth: { user: config.user, pass: config.pass } } : {}),
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 25000,
      });
  try {
    const info = await transport.sendMail(message);
    return { sent: true, messageId: info?.messageId || null };
  } catch (error) {
    console.error("[feedbackMail] SMTP 发送失败:", error?.message || error);
    const wrapped = new Error("反馈邮件发送失败，请检查 SMTP 配置");
    wrapped.code = "MAIL_SEND_FAILED";
    throw wrapped;
  }
}
