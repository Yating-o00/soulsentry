import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { createHash } from "node:crypto";
import "express-async-errors";

const backend = fileURLToPath(new URL("../../", import.meta.url));
let directory, prisma, sign, admin, former, user, server, base;
const monitorId = suffix => "ai_monitor_" + createHash("sha256").update(suffix).digest("hex");
const monitorRow = (userId, suffix, payload = {}) => prisma.notification.create({ data: {
  id: monitorId(suffix), userId, title: "异常提醒 · @ Kimi", body: "模型尝试统计，请进入管理员空间核对。", channel: "ai_monitor", status: "SENT",
  payload: { type: "ai_monitor", link: "/AdminStats?view=ai", ...payload },
} });
before(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "admin-alert-notifications-api-"));
  const file = path.join(directory, "business.sqlite");
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: `file:${file}`, JWT_SECRET: "notification-api-test-secret-only" });
  const schema = execFileSync(process.execPath, [path.join(backend, "node_modules/prisma/build/index.js"), "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"], { cwd: backend, encoding: "utf8" });
  const sqlite = new DatabaseSync(file); sqlite.exec(schema); sqlite.close();
  ({ prisma } = await import("../lib/prisma.js")); ({ signAccessToken: sign } = await import("../lib/jwt.js"));
  const { notificationsRouter } = await import("./notifications.js");
  admin = await prisma.user.create({ data: { id: "admin", email: "admin@example.invalid", role: "ADMIN" } });
  former = await prisma.user.create({ data: { id: "former", email: "former@example.invalid", role: "ADMIN" } });
  user = await prisma.user.create({ data: { id: "user", email: "user@example.invalid", role: "USER" } });
  const app = express(); app.use(express.json()); app.use("/api/notifications", notificationsRouter);
  server = app.listen(0, "127.0.0.1"); await new Promise((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
  base = `http://127.0.0.1:${server.address().port}/api/notifications`;
});
after(async () => { server?.closeAllConnections(); if (server) await new Promise(resolve => server.close(resolve)); await prisma?.$disconnect(); if (directory) rmSync(directory, { recursive: true, force: true }); });
const request = (suffix, { identity = admin, token, method = "GET", body } = {}) => fetch(base + suffix, { method,
  headers: { ...(identity || token ? { Authorization: `Bearer ${token || sign(identity)}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

test("current ADMIN can read internal notifications without arbitrary system metadata", async () => {
  await monitorRow(admin.id, "admin", { id: "PRIVATE_OVERRIDE", incidentId: "PRIVATE_INCIDENT", key: "PRIVATE_KEY", sample: { private: "PRIVATE_SAMPLE" },
    link: "https://private.invalid", recipient_id: "PRIVATE_RECIPIENT", title: "PRIVATE_TITLE", sender_id: "PRIVATE_SENDER" });
  const response = await request("/?type=ai_monitor");
  assert.equal(response.status, 200);
  const rows = await response.json(); assert.equal(rows.length, 1);
  assert.equal(rows[0].id, monitorId("admin")); assert.equal(rows[0].recipient_id, admin.id);
  assert.equal(rows[0].link, "/AdminStats?view=ai"); assert.equal(rows[0].sender_id, null);
  assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_|private\.invalid/);
});

test("ordinary and former admins cannot list, mention-count, mutate or delete internal notifications", async () => {
  const token = sign(former);
  for (const identity of [user, former]) await monitorRow(identity.id, identity.id);
  await prisma.user.update({ where: { id: former.id }, data: { role: "USER" } });
  for (const identity of [user, former]) {
    const options = { identity, ...(identity === former ? { token } : {}) };
    const rows = await (await request("/", options)).json(); assert.equal(rows.length, 0);
    assert.deepEqual(await (await request("/mention-unread", options)).json(), { count: 0, has_unread: false });
    assert.equal((await request(`/${monitorId(identity.id)}`, { ...options, method: "PATCH", body: { is_read: true } })).status, 404);
    assert.equal((await request(`/${monitorId(identity.id)}`, { ...options, method: "PATCH", body: { is_read: "bad" } })).status, 404);
    assert.equal((await request(`/${monitorId(identity.id)}`, { ...options, method: "DELETE" })).status, 404);
  }
  assert.equal((await request("/", { identity: null })).status, 401);
});

test("client POST and PATCH cannot forge nested monitoring types or reserved channels even as ADMIN", async () => {
  const regular = await prisma.notification.create({ data: { userId: admin.id, title: "normal", body: "normal", channel: "in_app", status: "SENT", payload: { type: "system" } } });
  const attempts = [ { channel: "ai_monitor" }, { type: "ai_monitor" }, { payload: { type: "ai_monitor" } },
    { payload: { nested: [{ channel: "ai_monitor" }] } }, { payload: { ai_monitor: { incidentId: "forged" } } }, { extra: { nested: "AI_MONITOR" } } ];
  for (const identity of [admin, user]) for (const body of attempts) {
    assert.equal((await request("/", { identity, method: "POST", body: { title: "fake", content: "fake", ...body } })).status, 400);
  }
  for (const body of attempts) assert.equal((await request(`/${regular.id}`, { method: "PATCH", body })).status, 400);
  assert.equal((await prisma.notification.findUnique({ where: { id: regular.id } })).channel, "in_app");
});

test("internal channel and content stay immutable while ADMIN can mark read and delete", async () => {
  for (const body of [{ channel: "in_app" }, { payload: { type: "system" } }, { type: "system" }, { title: "fake", is_read: true }]) {
    assert.equal((await request(`/${monitorId("admin")}`, { method: "PATCH", body })).status, 400);
  }
  const updated = await request(`/${monitorId("admin")}`, { method: "PATCH", body: { is_read: true } });
  assert.equal(updated.status, 200); assert.equal((await updated.json()).is_read, true);
  assert.equal((await prisma.notification.findUnique({ where: { id: monitorId("admin") } })).channel, "ai_monitor");
  assert.equal((await request(`/${monitorId("admin")}`, { method: "DELETE" })).status, 204);
});

test("ordinary in-app notifications retain existing create, filter, read and delete behavior", async () => {
  const created = await request("/", { identity: user, method: "POST", body: { title: "@ 普通提醒", content: "正常消息", type: "mention", payload: { safe_custom: "kept" } } });
  assert.equal(created.status, 201); const row = await created.json(); assert.equal(row.safe_custom, "kept");
  assert.deepEqual(await (await request("/mention-unread", { identity: user })).json(), { count: 1, has_unread: true });
  const updated = await request(`/${row.id}`, { identity: user, method: "PATCH", body: { is_read: true } }); assert.equal(updated.status, 200);
  const read = await (await request("/?is_read=true&type=mention", { identity: user })).json(); assert.equal(read[0].id, row.id);
  assert.equal((await request(`/${row.id}`, { identity: user, method: "DELETE" })).status, 204);
});

test("legacy untrusted payload fields cannot override the physical notification origin channel", async () => {
  await prisma.notification.create({ data: { id: "pre-upgrade-client-row", userId: admin.id, title: "old client title", body: "old arbitrary body", channel: "ai_monitor", status: "SENT", payload: { type: "ai_monitor", id: "ai_monitor_" + "f".repeat(64), channel: "ai_monitor", system_origin: "ai_monitor" } } });
  await prisma.notification.create({ data: { id: monitorId("genuine-origin"), userId: admin.id, title: "real alert", body: "safe aggregate", channel: "ai_monitor", status: "SENT" } });
  await prisma.notification.create({ data: { id: "legacy-forged-origin", userId: admin.id, title: "looks like an alert", body: "ordinary body", channel: "in_app", status: "SENT", payload: { type: "system", channel: "ai_monitor" } } });
  const rows = await (await request("/")).json();
  assert.equal(rows.find(row => row.id === "legacy-forged-origin").channel, "in_app");
  const old = rows.find(row => row.id === "pre-upgrade-client-row");
  assert.equal(old.channel, "in_app");
  assert.equal(old.system_origin, null);
  assert.equal(rows.find(row => row.id === monitorId("genuine-origin")).channel, "ai_monitor");
  assert.equal(rows.find(row => row.id === monitorId("genuine-origin")).system_origin, "ai_monitor");
});
