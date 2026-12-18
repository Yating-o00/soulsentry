import test from "node:test";
import assert from "node:assert/strict";
import {
  buildReminderMail,
  isReminderMailConfigured,
  reminderMailConfig,
  resetReminderMailTransportFactory,
  sendReminderMail,
  setReminderMailTransportFactory
} from "./reminderMail.js";

const MAIL_ENV_KEYS = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "FEEDBACK_FROM"];

function clearMailEnv() {
  for (const key of MAIL_ENV_KEYS) delete process.env[key];
}

function setMailEnv(values) {
  clearMailEnv();
  Object.assign(process.env, values);
  return clearMailEnv;
}

test("未配置 SMTP 时提醒邮件不发信", async () => {
  const restore = setMailEnv({});
  try {
    assert.equal(isReminderMailConfigured(reminderMailConfig()), false);
    const result = await sendReminderMail({
      to: "user@example.com",
      title: "该跑步了",
      body: "还有十五分钟"
    });
    assert.deepEqual(result, { sent: false, reason: "not_configured" });
  } finally {
    restore();
  }
});

test("收件人非法时不发信", async () => {
  const restore = setMailEnv({ SMTP_HOST: "smtp.example.com", SMTP_USER: "bot@example.com", SMTP_PASS: "secret" });
  try {
    const result = await sendReminderMail({ to: "not-an-email", title: "提醒", body: "内容" });
    assert.deepEqual(result, { sent: false, reason: "invalid_recipient" });
  } finally {
    restore();
  }
});

test("提醒邮件包含约定、正文、时间与应用链接", () => {
  const mail = buildReminderMail({
    title: "晚上跑步快到了",
    body: "还有 15 分钟，先跟你打个招呼。",
    taskTitle: "晚上跑步 3 公里",
    dueAt: "2026-01-01T12:00:00.000Z",
    taskUrl: "/tasks?taskId=task-1",
    siteUrl: "https://example.com"
  });
  assert.match(mail.subject, /晚上跑步快到了/);
  assert.match(mail.text, /晚上跑步 3 公里/);
  assert.match(mail.text, /https:\/\/example.com\/tasks\?taskId=task-1/);
  assert.match(mail.html, /在应用中查看/);
});

test("配置完整时通过 SMTP transport 发送到约定里的收件邮箱", async () => {
  const restore = setMailEnv({
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "bot@example.com",
    SMTP_PASS: "secret"
  });
  let captured = null;
  setReminderMailTransportFactory((config) => ({
    async sendMail(message) {
      captured = { config, message };
      return { messageId: "reminder-mail-id" };
    }
  }));
  try {
    const result = await sendReminderMail({
      to: "me@example.com",
      title: "该吃药了",
      body: "每天的小约定，方便时做一下。",
      taskTitle: "晚上吃药",
      taskUrl: "/tasks?taskId=task-2"
    });
    assert.deepEqual(result, { sent: true, messageId: "reminder-mail-id" });
    assert.equal(captured.message.to, "me@example.com");
    assert.equal(captured.config.user, "bot@example.com");
    assert.match(captured.message.subject, /该吃药了/);
  } finally {
    resetReminderMailTransportFactory();
    restore();
  }
});
