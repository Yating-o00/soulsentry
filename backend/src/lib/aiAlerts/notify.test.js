import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { PrismaClient } from "@prisma/client";
import { deliverAdminAlert } from "./notify.js";

const backend = fileURLToPath(new URL("../../../", import.meta.url));
let directory, prisma;
const event = (overrides = {}) => ({ id: "delivery-1", incidentId: "incident-1", key: "model_kimi", phase: "firing",
  at: "2026-11-26T01:00:00Z", sample: { numerator: 3, denominator: 10, rate: .3 }, reason: "model_error_rate", ...overrides });
const account = (id, role = "ADMIN") => prisma.user.create({ data: { id, email: `${id}@example.invalid`, role } });

before(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "admin-alert-delivery-"));
  const file = path.join(directory, "business.sqlite");
  const schema = execFileSync(process.execPath, [path.join(backend, "node_modules/prisma/build/index.js"), "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
    { cwd: backend, env: { ...process.env, DATABASE_URL: `file:${file}` }, encoding: "utf8" });
  const sqlite = new DatabaseSync(file); sqlite.exec(schema); sqlite.close();
  prisma = new PrismaClient({ datasourceUrl: `file:${file}` });
});
beforeEach(async () => { await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS reject_alert_delivery'); await prisma.notification.deleteMany(); await prisma.user.deleteMany(); });
after(async () => { await prisma?.$disconnect(); if (directory) rmSync(directory, { recursive: true, force: true }); });

test("delivery selects current database ADMIN recipients and retry preserves the read state", async () => {
  await account("admin-a"); await account("admin-b"); await account("ordinary-user", "USER");
  await account("former-admin");
  await prisma.user.update({ where: { id: "former-admin" }, data: { role: "USER" } });
  assert.deepEqual(await deliverAdminAlert(prisma, event()), { recipients: 2 });
  let rows = await prisma.notification.findMany({ orderBy: { userId: "asc" } });
  assert.deepEqual(rows.map(row => row.userId), ["admin-a", "admin-b"]);
  assert.ok(rows.every(row => row.channel === "ai_monitor" && row.status === "SENT"));
  await prisma.notification.update({ where: { id: rows[0].id }, data: { status: "READ" } });
  const firstId = rows[0].id;
  await deliverAdminAlert(prisma, event());
  rows = await prisma.notification.findMany({ orderBy: { userId: "asc" } });
  assert.equal(rows.length, 2); assert.equal(rows[0].id, firstId); assert.equal(rows[0].status, "READ");
  assert.deepEqual(rows[0].payload, { type: "ai_monitor", link: "/AdminStats?view=ai" });
});

test("a failure halfway through delivery rolls back all recipients and a retry delivers once", async () => {
  await account("admin-a"); await account("admin-b");
  await prisma.$executeRawUnsafe(`CREATE TRIGGER reject_alert_delivery BEFORE INSERT ON Notification WHEN NEW.userId = 'admin-b' BEGIN SELECT RAISE(ABORT, 'fixture delivery failure'); END`);
  await assert.rejects(deliverAdminAlert(prisma, event()), { code: "alert_delivery_failed", message: "alert_delivery_failed" });
  assert.equal(await prisma.notification.count(), 0);
  await prisma.$executeRawUnsafe('DROP TRIGGER reject_alert_delivery');
  await deliverAdminAlert(prisma, event()); await deliverAdminAlert(prisma, event());
  assert.equal(await prisma.notification.count(), 2);
});

test("no admins and recipient cap are retryable failures without partial writes", async () => {
  await account("ordinary-user", "USER");
  await assert.rejects(deliverAdminAlert(prisma, event()), { message: "no_admin_recipients", code: "no_admin_recipients" });
  await prisma.user.createMany({ data: Array.from({ length: 101 }, (_, index) => ({ id: `admin-${index}`, email: `admin-${index}@example.invalid`, role: "ADMIN" })) });
  await assert.rejects(deliverAdminAlert(prisma, event()), { message: "admin_recipient_limit" });
  assert.equal(await prisma.notification.count(), 0);
});

test("fixed templates keep arbitrary event metadata and identities out of notification payloads", async () => {
  await account("admin-a");
  const input = event({ prompt: "PRIVATE_PROMPT", message: "PRIVATE_REPLY", requestId: "PRIVATE_REQUEST", recipients: ["PRIVATE_RECIPIENT"], apiKey: "sk-private" });
  for (const [index, key] of ["model_kimi", "model_deepseek", "business_failure", "collection_unavailable", "application_unavailable"].entries()) {
    await deliverAdminAlert(prisma, { ...input, id: `safe-${index}`, key, phase: index % 2 ? "resolved" : "reminder", sample: null });
  }
  const rows = await prisma.notification.findMany();
  assert.equal(rows.length, 5);
  assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_|sk-private|incident-1|delivery-1|model_error_rate/);
  assert.ok(rows.every(row => row.payload.type === "ai_monitor"));
});

test("malformed delivery events fail safely before any recipient query or write", async () => {
  const invalid = [null, event({ key: "PRIVATE_KEY" }), event({ phase: "private-phase" }), event({ at: "not-a-date" }), event({ at: "2026-02-30T00:00:00Z" }), event({ reason: "sk-private" }),
    event({ id: "private/id" }), event({ incidentId: "" }), event({ sample: { numerator: 3, denominator: 2, rate: 1.5 } }),
    event({ sample: { numerator: 1, denominator: 2, rate: .7 } }), event({ sample: { numerator: 0, denominator: 0, rate: 0 } })];
  for (const input of invalid) {
    await assert.rejects(deliverAdminAlert({ $transaction() { throw new Error("recipient query must not happen"); } }, input), { message: "invalid_alert_event" });
  }
});
