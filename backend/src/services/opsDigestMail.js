// 运营反馈摘要邮件：把筛选出的重要反馈发给核心团队。
// 与用户反馈邮件共用 SMTP 配置；未配置 SMTP 时只保存摘要并创建站内通知，不谎称邮件已发。
import nodemailer from "nodemailer";
import { feedbackMailConfig, isFeedbackMailConfigured } from "./feedbackMail.js";

export function opsDigestMailConfig() {
  const base = feedbackMailConfig();
  const to = String(process.env.OPS_TEAM_TO || base.to || "").trim();
  return { ...base, to };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildOpsDigestMail(digest, { config = opsDigestMailConfig() } = {}) {
  const items = Array.isArray(digest?.items) ? digest.items : [];
  const subject = `[心栈运营] 重要反馈摘要 · ${items.length} 条 · ${digest?.title || ""}`.slice(0, 140);
  const text = [
    `运营 Agent 反馈摘要：${digest?.title || ""}`,
    "----------------------------------------",
    ...items.flatMap((item, index) => [
      `${index + 1}. [${item.priority || "P2"} · ${item.category || "other"}] ${item.summary || ""}`,
      item.action ? `   建议：${item.action}` : "",
      item.content ? `   原文：${String(item.content).slice(0, 600)}` : "",
      item.source ? `   来源：${item.source}${item.platform ? ` · ${item.platform}` : ""}${item.contact ? ` · 联系：${item.contact}` : ""}` : "",
      "",
    ]),
  ].filter((line) => line !== undefined).join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;max-width:700px;margin:0 auto;padding:24px;color:#292524;background:#faf9f7;border-radius:16px;">
      <div style="display:inline-block;padding:4px 10px;border-radius:999px;background:#384877;color:#fff;font-size:12px;">心栈运营 Agent</div>
      <h2 style="margin:14px 0 4px;font-size:20px;">${escapeHtml(digest?.title || "重要反馈摘要")}</h2>
      <p style="margin:0 0 16px;color:#78716c;font-size:12px;">由反馈分析 Agent 筛选，共 ${items.length} 条重要反馈。</p>
      ${items
        .map(
          (item, index) => `
        <div style="background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:14px 16px;margin-top:10px;">
          <div style="font-size:12px;color:#384877;font-weight:600;">${index + 1}. [${escapeHtml(item.priority || "P2")} · ${escapeHtml(item.category || "other")}] ${escapeHtml(item.summary || "")}</div>
          ${item.action ? `<p style="margin:6px 0 0;font-size:13px;color:#44403c;">建议：${escapeHtml(item.action)}</p>` : ""}
          ${item.content ? `<p style="margin:6px 0 0;font-size:12px;line-height:1.7;color:#57534e;white-space:pre-wrap;">${escapeHtml(String(item.content).slice(0, 800))}</p>` : ""}
          <p style="margin:6px 0 0;font-size:11px;color:#a8a29e;">${escapeHtml([item.source, item.platform, item.contact ? `联系：${item.contact}` : ""].filter(Boolean).join(" · "))}</p>
        </div>`
        )
        .join("")}
      <p style="margin-top:16px;color:#a8a29e;font-size:11px;">此邮件由心栈 SoulSentry 运营 Agent 自动发送；反馈原文仅用于内部产品改进。</p>
    </div>
  `;
  return {
    from: config.from,
    to: config.to,
    subject,
    text,
    html,
  };
}

export async function sendOpsDigestMail(digest, { transportFactory = null } = {}) {
  const config = opsDigestMailConfig();
  if (!isFeedbackMailConfigured(config)) {
    return { sent: false, reason: "not_configured" };
  }
  const message = buildOpsDigestMail(digest, { config });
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
    console.error("[opsDigestMail] SMTP 发送失败:", error?.message || error);
    return { sent: false, reason: "send_failed" };
  }
}
