import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import express from "express";
import "express-async-errors";

const backend = fileURLToPath(new URL("../../", import.meta.url));

test("rehearsal rejects incomplete, stale and unauthorized selections before provider dispatch", async t => {
  const dir = await mkdtemp(join(tmpdir(), "rehearsal-scope-"));
  const database = join(dir, "test.db");
  process.env.DATABASE_URL = "file:" + database;
  process.env.JWT_SECRET = "isolated-rehearsal-scope";
  const ddl = execFileSync("node_modules/.bin/prisma", ["migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"], { cwd: backend });
  execFileSync("sqlite3", [database], { input: ddl });
  const { prisma } = await import("../lib/prisma.js");
  const { buddiesRouter } = await import("./buddies.js");
  const { signAccessToken } = await import("../lib/jwt.js");
  const owner = await prisma.user.create({ data: {} });
  const other = await prisma.user.create({ data: {} });
  const buddyId = "practice";
  const history = [
    { id: "chosen", session_id: "current", source_text: "请给我一杯茶", translation: "Tea, please." },
    { id: "other-session", session_id: "another", source_text: "保密地点", translation: "Private location." },
  ];
  const metadata = { _extraFields: {
    custom_buddies: { [buddyId]: { id: buddyId, name: "口语搭子", capabilities: [{ key: "language_practice" }] } },
    buddy_profiles: { [buddyId]: { status: "active", state: { language_translate: { history, completed_session: { id: "current" } } } } },
  } };
  await prisma.userPreference.create({ data: { userId: owner.id, metadata } });
  const app = express();
  app.use(express.json());
  app.use("/api/buddies", buddiesRouter);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const originalFetch = globalThis.fetch;
  let providerCalls = 0;
  t.mock.method(globalThis, "fetch", (url, ...options) => {
    if (String(url).startsWith(origin + "/")) return originalFetch(url, ...options);
    providerCalls++;
    throw new Error("External request forbidden by the fixture");
  });
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await prisma.$disconnect();
    await rm(dir, { recursive: true, force: true });
  });
  const call = (body, actor = owner) => fetch(origin + "/api/buddies/" + buddyId + "/theater/custom", {
    method: "POST", headers: { Authorization: "Bearer " + signAccessToken(actor), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  for (const body of [
    { translation_source: { session_id: "current" } },
    { translation_source: { scope: "selection", session_id: "current" } },
    { translation_source: { scope: "selection", session_id: "current", entry_ids: [] } },
    { description: "这是一段旧端发送的真实翻译", rehearsal: { entries: [] } },
  ]) {
    const result = await call(body);
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error, "TRANSLATION_SELECTION_REQUIRED");
  }
  for (const [session_id, entry_ids] of [["current", ["deleted"]], ["current", ["other-session"]], ["another", ["other-session"]]]) {
    const result = await call({ translation_source: { scope: "selection", session_id, entry_ids } });
    assert.equal(result.status, 409);
    assert.equal((await result.json()).error, "TRANSLATION_SELECTION_CHANGED");
  }
  assert.equal((await call({ translation_source: { scope: "whole_session", session_id: "current" } }, other)).status, 404);
  assert.equal(providerCalls, 0);
  const result = await prisma.userPreference.findUnique({ where: { userId: owner.id } });
  assert.deepEqual(result.metadata, metadata);
});
