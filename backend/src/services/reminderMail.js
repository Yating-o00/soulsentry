import nodemailer from "nodemailer";
import { smtpMailConfig } from "./feedbackMail.js";

// 约定提醒邮件：与反馈邮件共用 SMTP 配置（SMTP_HOST/PORT/USER/PASS、FEEDBACK_FROM）。
// 未配置 SMTP 时返回 not_configured，由派发层回落到应用内通知，绝不谎称已发送。

let transportFactory = null;

export function setReminderMailTransportFactory(factory) {
  transportFactory = factory;
}

export function resetReminderMailTransportFactory() {
  transportFactory = null;
}

export function reminderMailConfig() {
  return smtpMailConfig();
}

export function isReminderMailConfigured(config = reminderMailConfig()) {
  return Boolean(config.host && config.from && (!config.user || config.pass));
}

export function isEmailAddress(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDue(dueAt) {
  if (!dueAt) return "";
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", { hour12: false, timeZone: "Asia/Shanghai" });
}

export function buildReminderMail({ title, body, taskTitle, dueAt, taskUrl, siteUrl = "https://www.xinzhan-soulsentry.cn" }) {
  const subject = `心栈提醒 · ${String(title || taskTitle || "你的约定").slice(0, 80)}`;
  const dueLine = formatDue(dueAt);
  const link = taskUrl ? `${siteUrl.replace(/\/$/, "")}${taskUrl}` : siteUrl;
  const text = [
    String(title || taskTitle || "约定提醒"),
    "",
    String(body || ""),
    taskTitle ? `约定：${taskTitle}` : "",
    dueLine ? `提醒时间：${dueLine}` : "",
    "",
    `在应用中查看：${link}`,
    "此邮件由心栈 SoulSentry 按你的约定提醒设置自动发送。"
  ].filter((line) => line !== "").join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f7f6f3;padding:24px;color:#1c1917;">
      <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:24px;border:1px solid #e7e5e4;">
        <div style="font-size:12px;letter-spacing:0.18em;color:#a8a29e;margin-bottom:12px;">心栈 · 约定提醒</div>
        <h2 style="margin:0 0 10px;font-size:18px;">${escapeHtml(title || taskTitle || "约定提醒")}</h2>
        <p style="margin:0 0 16px;line-height:1.8;font-size:14px;color:#44403c;">${escapeHtml(body || "")}</p>
        ${taskTitle ? `<p style="margin:0 0 6px;font-size:13px;color:#57534e;">约定：${escapeHtml(taskTitle)}</p>` : ""}
        ${dueLine ? `<p style="margin:0 0 16px;font-size:13px;color:#57534e;">提醒时间：${escapeHtml(dueLine)}</p>` : ""}
        <a href="${escapeHtml(link)}" style="display:inline-block;background:#384877;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px;font-size:13px;">在应用中查看</a>
        <p style="margin-top:20px;color:#a8a29e;font-size:11px;">此邮件由心栈 SoulSentry 按你的约定提醒设置自动发送。</p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

export async function sendReminderMail({ to, title, body, taskTitle, dueAt, taskUrl, siteUrl }) {
  const recipient = String(to || "").trim();
  if (!isEmailAddress(recipient)) {
    return { sent: false, reason: "invalid_recipient" };
  }

  const config = reminderMailConfig();
  if (!isReminderMailConfigured(config)) {
    return { sent: false, reason: "not_configured" };
  }

  const message = buildReminderMail({ title, body, taskTitle, dueAt, taskUrl, siteUrl });
  const transport = transportFactory
    ? transportFactory(config)
    : nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        ...(config.user ? { auth: { user: config.user, pass: config.pass } } : {}),
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 25000
      });

  try {
    const info = await transport.sendMail({
      from: config.from,
      to: recipient,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
    return { sent: true, messageId: info?.messageId || null };
  } catch (error) {
    console.warn("[reminderMail] SMTP 发送失败:", error?.message || error);
    return { sent: false, reason: "send_failed" };
  }
}
