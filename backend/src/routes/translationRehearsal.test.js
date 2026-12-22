import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { practiceContentVersion, capturePracticeSelection } from "../../../src/components/buddy/panels/translationPracticeSelection.js";
import { entriesForSession } from "../../../shared/languageTranslate.js";
import express from "express";
import "express-async-errors";

const backend = fileURLToPath(new URL("../../", import.meta.url));

test("rehearsal rejects incomplete, stale and unauthorized selections before provider dispatch", async t => {
  const dir = await mkdtemp(join(tmpdir(), "rehearsal-scope-"));
  const database = join(dir, "test.db");
  process.env.DATABASE_URL = "file:" + database;
  process.env.JWT_SECRET = "isolated-rehearsal-scope";
  process.env.DEEPSEEK_API_KEY = "synthetic-local-fixture";
  process.env.DEEPSEEK_BASE_URL = "https://provider.invalid/v1";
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
    { id: "unselected", session_id: "current", source_text: "周二开门", translation: "Open Tuesday." },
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
  let duringProvider;
  t.mock.method(globalThis, "fetch", async (url, ...options) => {
    if (String(url).startsWith(origin + "/")) return originalFetch(url, ...options);
    assert.equal(String(url), "https://provider.invalid/v1/chat/completions");
    providerCalls++;
    if (duringProvider) await duringProvider();
    return Response.json({ choices: [{ message: { content: '{"scenes":[]}' } }] });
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

  const snapshot = { key: "current", sessionId: "current", entries: entriesForSession(history, "current") };
  const versioned = async (scope, ids) => {
    const selection = capturePracticeSelection(snapshot, scope, ids);
    return { ...selection.source, content_version: await practiceContentVersion(selection) };
  };
  const selected = await versioned("selection", ["chosen"]);
  const whole = await versioned("whole_session");
  const store = async entries => {
    const next = structuredClone(metadata);
    next._extraFields.buddy_profiles[buddyId].state.language_translate.history = entries;
    await prisma.userPreference.update({ where: { userId: owner.id }, data: { metadata: next } });
  };
  const dispatch = (translation_source, actor) => call({ translation_source }, actor);
  const expectStale = async source => {
    const response = await dispatch(source);
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error, "TRANSLATION_SELECTION_CHANGED");
  };

  // Browser still holds the original snapshot when the server reads the edit.
  const revised = { ...history[0], translation: "Black tea, please." };
  await store([revised, ...history.slice(1)]);
  await expectStale(selected);
  await expectStale(whole);
  const added = { ...history[0], id: "appended", translation: "A cup, please." };
  await store([added, ...history]);
  await expectStale(whole);
  await store([history[1], history[0], history[2]]);
  await expectStale(whole);
  assert.equal((await dispatch({ ...selected, content_version: null })).status, 400);
  assert.equal((await dispatch(selected, other)).status, 404);
  assert.equal(providerCalls, 0);

  await store([history[0], { ...history[1], translation: "Open Wednesday." }, history[2]]);
  assert.equal((await dispatch(selected)).status, 200);
  assert.equal(providerCalls, 1);
  await store(history);
  assert.equal((await dispatch(whole)).status, 200);
  assert.equal(providerCalls, 2);
  const { content_version, ...legacy } = selected;
  assert.equal((await dispatch(legacy)).status, 200);
  assert.equal(providerCalls, 3);

  // The existing post-generation recheck also covers versioned requests.
  duringProvider = () => store([revised, ...history.slice(1)]);
  await expectStale(selected);
  assert.equal(providerCalls, 4);
});
