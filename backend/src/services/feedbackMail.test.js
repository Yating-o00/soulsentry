import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import {
  buildFeedbackMail,
  feedbackMailConfig,
  isFeedbackMailConfigured,
  sendFeedbackMail,
  resetFeedbackMailTransportFactory,
  setFeedbackMailTransportFactory,
} from "./feedbackMail.js";

const MAIL_ENV_KEYS = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "FEEDBACK_FROM", "FEEDBACK_TO"];

function clearMailEnv() {
  for (const key of MAIL_ENV_KEYS) delete process.env[key];
}

function setMailEnv(values) {
  clearMailEnv();
  Object.assign(process.env, values);
  return clearMailEnv;
}

test("未配置 SMTP 时不发信，也不会假装成功", async () => {
  const restore = setMailEnv({});
  try {
    const result = await sendFeedbackMail({
      feedback: { id: "fb-1", type: "bug", content: "页面闪退", contactInfo: "user@example.com" },
    });
    assert.deepEqual(result, { sent: false, reason: "not_configured" });
  } finally {
    restore();
  }
});

test("反馈邮件默认发到产品邮箱，并包含用户、联系方式和来源页面", () => {
  const restore = setMailEnv({});
  try {
    const mail = buildFeedbackMail(
      {
        id: "fb-2",
        type: "bug",
        content: "点击后闪退 <script>alert(1)</script>",
        contactInfo: "user@example.com",
        createdAt: "2026-11-29T00:00:00.000Z",
      },
      { user: { id: "u-1", displayName: "测试用户", email: "user@example.com" }, page: "/tasks?from=share" }
    );
    assert.equal(mail.to, "dengyating0330@gmail.com");
    assert.match(mail.subject, /Bug/);
    assert.match(mail.text, /点击后闪退/);
    assert.match(mail.text, /测试用户/);
    assert.match(mail.text, /\/tasks\?from=share/);
    assert.match(mail.html, /&lt;script&gt;/);
    assert.equal(mail.replyTo, "user@example.com");
  } finally {
    restore();
  }
});

test("Gmail 账号只配授权码时自动使用 smtp.gmail.com", () => {
  const restore = setMailEnv({ SMTP_USER: "dengyating0330@gmail.com", SMTP_PASS: "app-password" });
  try {
    const config = feedbackMailConfig();
    assert.equal(config.host, "smtp.gmail.com");
    assert.equal(config.port, 587);
    assert.equal(config.secure, false);
    assert.equal(isFeedbackMailConfigured(config), true);
    assert.equal(config.to, "dengyating0330@gmail.com");
  } finally {
    restore();
  }
});

test("缺 SMTP_PASS 视为未配置，避免用空密码尝试登录", () => {
  const restore = setMailEnv({ SMTP_HOST: "smtp.example.com", SMTP_USER: "bot@example.com", SMTP_PASS: "" });
  try {
    assert.equal(isFeedbackMailConfigured(feedbackMailConfig()), false);
  } finally {
    restore();
  }
});

test("配置完整时通过 SMTP transport 把反馈发到产品邮箱", async () => {
  const restore = setMailEnv({
    SMTP_HOST: "smtp.example.com",
    SMTP_PORT: "587",
    SMTP_USER: "bot@example.com",
    SMTP_PASS: "secret",
    FEEDBACK_TO: "dengyating0330@gmail.com",
  });
  let captured = null;
  setFeedbackMailTransportFactory((config) => ({
    async sendMail(mail) {
      captured = { config, mail };
      return { messageId: "test-message-id" };
    },
  }));
  try {
    const result = await sendFeedbackMail({
      feedback: {
        id: "fb-3",
        type: "feature",
        content: "希望支持导出周报",
        contactInfo: "13800000000",
        createdAt: "2026-11-29T01:00:00.000Z",
      },
      user: { id: "u-2", displayName: "小栈", email: "stack@example.com" },
    });
    assert.deepEqual(result, { sent: true, messageId: "test-message-id" });
    assert.equal(captured.mail.to, "dengyating0330@gmail.com");
    assert.match(captured.mail.subject, /功能建议/);
    assert.match(captured.mail.text, /希望支持导出周报/);
    assert.equal(captured.mail.replyTo, undefined);
    assert.equal(captured.config.user, "bot@example.com");
  } finally {
    resetFeedbackMailTransportFactory();
    restore();
  }
});

test("真实 nodemailer 能通过本地 SMTP 服务器发信", async () => {
  const received = [];
  const server = net.createServer((socket) => {
    let dataMode = false;
    let buffer = "";
    socket.write("220 feedback-test ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      let index;
      while ((index = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (dataMode) {
          if (line === ".") {
            dataMode = false;
            socket.write("250 OK\r\n");
          } else {
            received.push(line);
          }
          continue;
        }
        const command = line.toUpperCase();
        if (command.startsWith("EHLO") || command.startsWith("HELO")) socket.write("250-test\r\n250 OK\r\n");
        else if (command.startsWith("MAIL FROM") || command.startsWith("RCPT TO")) socket.write("250 OK\r\n");
        else if (command.startsWith("DATA")) {
          dataMode = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (command.startsWith("QUIT")) {
          socket.write("221 Bye\r\n");
          socket.end();
        } else socket.write("250 OK\r\n");
      }
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const restore = setMailEnv({
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(port),
    SMTP_SECURE: "false",
    FEEDBACK_TO: "dengyating0330@gmail.com",
  });
  try {
    const result = await sendFeedbackMail({
      feedback: { id: "fb-e2e", type: "other", content: "真实 SMTP 通道验证", contactInfo: "test@example.com" },
    });
    assert.equal(result.sent, true);
    const raw = received.join("\n");
    assert.match(raw, /To: dengyating0330@gmail\.com/);
    assert.match(raw, /Subject:/);
  } finally {
    restore();
    resetFeedbackMailTransportFactory();
    server.close();
  }
});
