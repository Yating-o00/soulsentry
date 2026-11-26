import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { createMonitorWriter, createMonitorReader } from "../lib/aiMonitor/store.js";

const backend = fileURLToPath(new URL("../../", import.meta.url));
const now = Date.parse("2026-11-25T12:00:00Z");
let directory, prisma, sign, admin, user, createRouter, writer, server, base, clock = now;
const sha = "a".repeat(40);
const entry = (requestId, event, values = {}) => ({
  tag: "chatAi", schemaVersion: 3, deploymentId: "prod-monitor", commitSha: sha,
  timestamp: new Date(now - 60_000 + (event === "request_completed" ? 2000 : 0)).toISOString(),
  kind: "http", route: "/api/companion/messages", requestId, event, attemptIds: [], ...values,
});

before(async () => {
  directory = mkdtempSync(path.join(tmpdir(), "admin-ai-monitor-api-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "file:" + path.join(directory, "business.db"), JWT_SECRET: "monitor-api-test-secret-only" });
  const schema = execFileSync(process.execPath, [path.join(backend, "node_modules/prisma/build/index.js"), "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"], { cwd: backend, encoding: "utf8" });
  const sqlite = new DatabaseSync(path.join(directory, "business.db")); sqlite.exec(schema); sqlite.close();
  ({ prisma } = await import("../lib/prisma.js"));
  ({ signAccessToken: sign } = await import("../lib/jwt.js"));
  ({ createAdminAiMonitorRouter: createRouter } = await import("./adminAiMonitor.js"));
  admin = await prisma.user.create({ data: { email: "monitor-admin@example.invalid", role: "ADMIN" } });
  user = await prisma.user.create({ data: { email: "monitor-user@example.invalid", role: "USER" } });
  const file = path.join(directory, "metadata.db");
  writer = createMonitorWriter(file, { retentionDays: 7, maxBytes: 4 * 1024 * 1024, now: () => clock });
  const rows = [
    entry("cached", "request_started"), entry("cached", "request_completed", { source: "cached", businessSuccess: true, outcome: "success", elapsedMs: 20, privatePrompt: "NEVER_STORE_PRIVATE_PROMPT" }),
    entry("system", "request_started"), entry("system", "request_completed", { source: "system", businessSuccess: null, outcome: "unknown", elapsedMs: 10 }),
    entry("template", "request_started"), entry("template", "request_completed", { source: "fallback", analysisSource: "ai", businessSuccess: true, outcome: "success", elapsedMs: 500 }),
    entry("pending", "request_started"),
    entry("shared-id", "request_started", { deploymentId: "prod-old", timestamp: "2026-11-24T12:00:00Z" }),
    entry("shared-id", "request_completed", { deploymentId: "prod-old", timestamp: "2026-11-24T12:00:01Z", source: "system", businessSuccess: null }),
    entry("shared-id", "request_started"), entry("shared-id", "request_completed", { source: "system", businessSuccess: null }),
  ];
  writer.ingestBatch(rows.map((row, i) => JSON.stringify({ __CURSOR: `cursor-${i}`, MESSAGE: `[chatAi] ${JSON.stringify(row)}` })));
  writer.heartbeat();
  const app = express();
  app.use("/api/admin/ai-monitor", createRouter({ readerFactory: () => createMonitorReader(file, { now: () => clock }),
    applicationHealth: async () => ({ health: "ok", checkedAt: new Date(clock).toISOString(), release: { deploymentId: "prod-monitor", commitSha: sha, builtAt: null } }),
    frontendIdentity: () => ({ deploymentId: "prod-monitor", commitSha: sha, builtAt: null }), now: () => clock }));
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}/api/admin/ai-monitor`;
});
after(async () => {
  server?.closeAllConnections();
  if (server) await new Promise(resolve => server.close(resolve));
  writer?.close(); await prisma?.$disconnect();
  if (directory) rmSync(directory, { recursive: true, force: true });
});
const request = (suffix, identity = admin) => fetch(base + suffix, { headers: identity ? { Authorization: `Bearer ${sign(identity)}` } : {} });

async function isolatedMonitor(t, options = {}) {
  const app = express();
  app.use("/api/admin/ai-monitor", createRouter({ readerFactory: () => null,
    applicationHealth: async () => ({ health: "ok" }), frontendIdentity: () => null, now: () => now, ...options }));
  const local = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => { local.once("listening", resolve); local.once("error", reject); });
  t.after(async () => { local.closeAllConnections(); await new Promise(resolve => local.close(resolve)); });
  const url = `http://127.0.0.1:${local.address().port}/api/admin/ai-monitor`;
  return (suffix, token = sign(admin)) => fetch(url + suffix, { headers: { Authorization: `Bearer ${token}` } });
}

test("all monitoring APIs require authentication and the current database ADMIN role", async () => {
  for (const endpoint of ["/overview", "/requests", "/status", "/requests/prod-monitor/cached"]) {
    assert.equal((await request(endpoint, null)).status, 401);
    // A signed ADMIN claim does not override the current product role.
    assert.equal((await request(endpoint, { ...user, role: "ADMIN" })).status, 403);
  }
});

test("admin overview preserves confirmed denominators, templates, system receipts and incomplete samples", async () => {
  const response = await request("/overview");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.totals.userRequests, 5);
  assert.equal(body.totals.completeUserRequests, 4);
  assert.equal(body.totals.businessSuccess.numerator, 2);
  assert.equal(body.totals.businessSuccess.denominator, 2);
  assert.equal(body.totals.incompleteUserRequests, 1);
  assert.equal(body.totals.modelAttempts, 0);
  assert.equal(body.collection.state, "healthy");
  assert.equal(body.application.health, "ok");
  assert.doesNotMatch(JSON.stringify(body), /NEVER_STORE|cursor-|business\.db|metadata\.db|example\.invalid/);
});

test("request filtering and paging keep request chains and metadata-only detail", async () => {
  const response = await request("/requests?result=template&pageSize=1&page=1");
  const body = await response.json();
  assert.equal(body.total, 1);
  assert.equal(body.items[0].requestId, "template");
  assert.equal(body.items[0].businessSuccess, true);
  const detail = await request("/requests/prod-monitor/template");
  const data = await detail.json();
  assert.equal(data.chain.events.length, 2);
  assert.equal(data.chain.final.analysisSource, "ai");
  assert.equal(data.chain.final.source, "fallback");
  assert.equal((await request("/requests/prod-monitor/does-not-exist")).status, 404);
});

test("exact request ID searches all retained versions instead of silently losing older or undated events", async () => {
  const response = await request("/requests?requestId=shared-id");
  const body = await response.json();
  assert.equal(body.total, 2);
  assert.deepEqual(new Set(body.items.map(x => x.deploymentId)), new Set(["prod-old", "prod-monitor"]));
});

test("API rejects ambiguous, oversized and injected queries before querying the index", async () => {
  for (const query of ["window=7d", "pageSize=99999", "provider=kimi&provider=deepseek", "requestId=..%2Fsecret", "raw=true", "since=2026-11-25T00:00:00&until=2026-11-25T12:00:00Z"]) {
    assert.equal((await request("/requests?" + query)).status, 400, query);
  }
  assert.equal((await request("/status?file=..%2Fprivate")).status, 400);
});

test("idle collector heartbeat stays healthy; stopped collector becomes stale without declaring the application down", async () => {
  clock += 45_000;
  const response = await request("/status");
  const body = await response.json();
  assert.equal(body.collection.state, "stale");
  assert.equal(body.application.health, "ok");
  writer.heartbeat();
  const fresh = await (await request("/status")).json();
  assert.equal(fresh.collection.state, "healthy");
  assert.notEqual(fresh.collection.lastHeartbeatAt, fresh.collection.lastEventAt);
});

test("legacy requests without deployment identity remain inspectable and do not claim an old frontend", async () => {
  const row = entry("missing-deployment", "request_started", { deploymentId: null, timestamp: "2026-11-24T00:00:00Z", frontendVersion: { deploymentId: "known-frontend", commitSha: sha } });
  writer.ingestBatch([JSON.stringify({ __CURSOR: "cursor-legacy", MESSAGE: `[chatAi] ${JSON.stringify(row)}` })]);
  const list = await (await request("/requests?requestId=missing-deployment")).json();
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].deploymentId, null);
  assert.equal(list.items[0].oldFrontend, null);
  const response = await request("/requests/~/missing-deployment");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).chain.requestId, "missing-deployment");
});

test("a noisy administrator is rate limited without blocking another administrator or the next window", async t => {
  let time = now;
  const get = await isolatedMonitor(t, { now: () => time });
  const second = await prisma.user.create({ data: { email: "monitor-second-admin@example.invalid", role: "ADMIN" } });
  for (let i = 0; i < 40; i++) {
    const response = await get("/status");
    assert.equal(response.status, 200);
    await response.json();
  }
  const blocked = await get("/status");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "10");
  assert.equal((await blocked.json()).error, "MONITOR_RATE_LIMIT");
  const independent = await get("/status", sign(second));
  assert.equal(independent.status, 200); await independent.json();
  time += 10_001;
  const recovered = await get("/status");
  assert.equal(recovered.status, 200); await recovered.json();
});

test("held index queries have a bounded concurrent budget and release capacity after completion", { timeout: 5000 }, async t => {
  let release, ready, entered = 0, closed = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const admitted = new Promise(resolve => { ready = resolve; });
  t.after(() => release());
  const get = await isolatedMonitor(t, { readerFactory: () => ({
    async view() { if (++entered === 4) ready(); await gate; return { collection: { state: "healthy" } }; },
    close() { closed++; },
  }) });
  const waiting = Array.from({ length: 4 }, () => get("/status"));
  try {
    await admitted;
    const blocked = await get("/status");
    assert.equal(blocked.status, 503);
    assert.equal((await blocked.json()).error, "MONITOR_BUSY");
    assert.equal(entered, 4);
  } finally { release(); }
  for (const response of await Promise.all(waiting)) {
    assert.equal(response.status, 200); await response.json();
  }
  const next = await get("/status");
  assert.equal(next.status, 200); await next.json();
  assert.equal(closed, 5);
});

test("index errors return safe failures while status still checks the independent application", async t => {
  let closed = 0;
  const privateError = () => new Error("/opt/private/metadata.sqlite sk-private-monitor-secret");
  const get = await isolatedMonitor(t, { readerFactory: () => ({
    async view() { throw privateError(); }, close() { closed++; throw privateError(); },
  }) });
  for (const endpoint of ["/overview", "/requests", "/status", "/requests/prod-monitor/cached"]) {
    const response = await get(endpoint);
    assert.equal(response.status, endpoint === "/status" ? 200 : 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    if (endpoint === "/status") {
      assert.equal(body.collection.state, "error");
      assert.equal(body.application.health, "ok");
      assert.equal(body.alerts.channel, "in_app");
    } else assert.equal(body.error, "MONITOR_UNAVAILABLE");
    assert.doesNotMatch(JSON.stringify(body), /private|sqlite|sk-|stack|ENOENT/);
  }
  assert.equal(closed, 4);
});

test("disabled and absent indexes remain distinct from healthy collection and never imply zero-percent success", async t => {
  const prior = process.env.AI_MONITOR_DB_PATH;
  delete process.env.AI_MONITOR_DB_PATH;
  t.after(() => { if (prior === undefined) delete process.env.AI_MONITOR_DB_PATH; else process.env.AI_MONITOR_DB_PATH = prior; });
  const disabled = await isolatedMonitor(t);
  const missingFile = path.join(directory, "never-created-monitor.db");
  const missing = await isolatedMonitor(t, { readerFactory: () => createMonitorReader(missingFile) });
  for (const [get, state] of [[disabled, "disabled"], [missing, "unknown"]]) {
    const response = await get("/overview");
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.collection.state, state);
    assert.equal(body.application.health, "ok");
    assert.equal(body.totals.userRequests, 0);
    assert.equal(body.totals.businessSuccess.denominator, 0);
    assert.equal(body.totals.businessSuccess.rate, null);
    const status = await (await get("/status")).json();
    assert.equal(status.collection.state, state);
    assert.equal(status.application.health, "ok");
  }
  assert.equal(existsSync(missingFile), false);
});

test("revoking an administrator role immediately blocks an already issued token before reading metadata", async t => {
  const account = await prisma.user.create({ data: { email: "monitor-revoked-admin@example.invalid", role: "ADMIN" } });
  const token = sign(account);
  let reads = 0;
  const get = await isolatedMonitor(t, { readerFactory: () => ({ async view() { reads++; return { collection: { state: "healthy" } }; }, close() {} }) });
  const allowed = await get("/status", token);
  assert.equal(allowed.status, 200); await allowed.json();
  await prisma.user.update({ where: { id: account.id }, data: { role: "USER" } });
  for (const endpoint of ["/overview", "/requests", "/status", "/requests/prod-monitor/cached"]) {
    const response = await get(endpoint, token);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "FORBIDDEN");
  }
  assert.equal(reads, 1);
});
