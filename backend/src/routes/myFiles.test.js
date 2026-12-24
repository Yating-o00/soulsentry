import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Duplex } from "node:stream";
import { after, before, mock, test } from "node:test";
import { fileURLToPath } from "node:url";

const backend = fileURLToPath(new URL("../../", import.meta.url));
const base = "/api/my-files";
let app, db, owner, peer, token, dir, fixtureTables;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "my-files-"));
  const database = join(dir, "private.db");
  const init = new DatabaseSync(database);
  const schema = execFileSync(process.execPath, [
    "node_modules/prisma/build/index.js", "migrate", "diff",
    "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script",
  ], { cwd: backend, encoding: "utf8" });
  init.exec(schema);
  // Deliberately omit every unrelated table. Any attempted lookup fails.
  init.exec("PRAGMA foreign_keys = OFF");
  for (const { name } of init.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()) {
    if (!["User", "PrivateFile", "AssistantRequest"].includes(name)) {
      init.exec('DROP TABLE "' + name.replaceAll('"', '""') + '"');
    }
  }
  fixtureTables = init.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
  init.close();
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "file:" + database, JWT_SECRET: "synthetic-auth-fixture-only" });
  mock.method(Socket.prototype, "connect", () => assert.fail("Network disabled"));
  mock.method(globalThis, "fetch", () => assert.fail("Model and network calls disabled"));
  ({ app } = await import("../app.js"));
  ({ prisma: db } = await import("../lib/prisma.js"));
  ({ signAccessToken: token } = await import("../lib/jwt.js"));
  owner = await db.user.create({ data: { id: "files-owner" } });
  peer = await db.user.create({ data: { id: "files-peer" } });
});

after(async () => {
  await db?.$disconnect();
  mock.restoreAll();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

async function request(method, path = "", { actor = owner, body, type = "application/json", discardResponse = false } = {}) {
  const chunks = [];
  const transport = new Duplex({ read() {}, write(chunk, _encoding, done) { chunks.push(Buffer.from(chunk)); done(); } });
  const req = new IncomingMessage(transport);
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body === undefined ? "" : JSON.stringify(body));
  Object.assign(req, { url: base + path, method, httpVersion: "1.1", httpVersionMajor: 1, httpVersionMinor: 1,
    headers: { ...(actor ? { authorization: "Bearer " + token(actor) } : {}), host: "localhost",
      "content-type": type, "content-length": String(bytes.length) } });
  const res = new ServerResponse(req);
  res.assignSocket(transport);
  const done = once(res, "finish");
  app(req, res);
  if (bytes.length) req.push(bytes);
  req.complete = true;
  req.push(null);
  await done;
  const wire = Buffer.concat(chunks);
  const payload = wire.subarray(wire.indexOf("\r\n\r\n") + 4);
  const responseType = res.getHeader("content-type") ?? "";
  assert.equal(res.getHeader("cache-control"), "private, no-store");
  if (discardResponse) return { status: res.statusCode };
  return {
    status: res.statusCode, headers: res.getHeaders(),
    body: payload.length && responseType.includes("application/json") ? JSON.parse(payload) : payload,
  };
}

const pathFor = id => "/" + encodeURIComponent(id);
const labels = { name: " 我的新文件 ", category: " 自定义类别 " };
const createText = (content = "私有文本") => request("POST", "", { body: { ...labels, content, request_id: randomUUID() } });

function multipart(originalName, bytes, requestId) {
  const boundary = "synthetic-file-boundary";
  const prefix = [
    `--${boundary}\r\nContent-Disposition: form-data; name="name"\r\n\r\n上传文档\r\n`,
    `--${boundary}\r\nContent-Disposition: form-data; name="category"\r\n\r\n个人文档\r\n`,
    ...[requestId].flat().filter(value => value !== undefined).map(value =>
      `--${boundary}\r\nContent-Disposition: form-data; name="request_id"\r\n\r\n${value}\r\n`),
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${originalName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
  ].join("");
  return { type: "multipart/form-data; boundary=" + boundary,
    body: Buffer.concat([Buffer.from(prefix), bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]) };
}

test("requires authentication and lists an empty private directory without other tables", async () => {
  assert.deepEqual(fixtureTables, ["AssistantRequest", "PrivateFile", "User"]);
  assert.equal((await request("GET", "", { actor: null })).status, 401);
  assert.equal((await request("POST", "", { actor: null, body: labels })).status, 401);
  assert.deepEqual((await request("GET")).body, { files: [] });
});

test("writes private text, rejects cross-account access and stale versions, and removes the file", async () => {
  const created = await createText("独立文档正文");
  assert.equal(created.status, 201);
  const file = created.body.file;
  assert.equal(file.name, "我的新文件");
  assert.equal(file.category, "自定义类别");
  assert.equal(file.version, 1);
  const path = pathFor(file.id);
  await db.$disconnect();
  assert.equal((await request("GET", path)).body.content, "独立文档正文");
  assert.equal((await request("GET", path + "/download")).body.toString(), "独立文档正文");
  assert.equal((await request("GET", path, { actor: peer })).status, 404);
  assert.equal((await request("GET", path + "/download", { actor: peer })).status, 404);
  assert.equal((await request("PATCH", path, { actor: peer, body: { ...labels, version: 1 } })).status, 404);
  assert.equal((await request("DELETE", path, { actor: peer, body: { version: 1 } })).status, 404);
  const edits = await Promise.all(["新的甲", "新的乙"].map(name =>
    request("PATCH", path, { body: { name, category: "学习工作", content: name, version: 1 } })));
  assert.deepEqual(edits.map(reply => reply.status).sort(), [200, 409]);
  const saved = edits.find(reply => reply.status === 200).body.file;
  assert.equal(saved.version, 2);
  assert.equal((await request("GET", path)).body.content, saved.name);
  assert.equal((await request("DELETE", path, { body: { version: 1 } })).status, 409);
  assert.equal((await request("DELETE", path, { body: { version: 2 } })).status, 204);
  assert.equal((await request("GET", path)).status, 404);
});

test("stores original upload bytes privately, validates upload limits, and deletes uploaded bytes", async () => {
  const bytes = Buffer.from("合成上传正文\n");
  const result = await request("POST", "", multipart("合成文档.txt", bytes, randomUUID()));
  assert.equal(result.status, 201);
  const file = result.body.file;
  assert.equal(file.originalName, "合成文档.txt");
  assert.equal(file.size, bytes.length);
  const path = pathFor(file.id);
  assert.deepEqual((await request("GET", path)).body, { file });
  await db.$disconnect();
  const download = await request("GET", path + "/download");
  assert.equal(download.status, 200);
  assert.match(download.headers["content-disposition"], /^attachment/);
  assert.deepEqual(download.body, bytes);
  assert.equal((await request("GET", path + "/download", { actor: peer })).status, 404);
  assert.equal((await request("PATCH", path, { body: { ...labels, version: 1, content: "替换" } })).status, 400);
  assert.equal((await request("POST", "", multipart("script.html", bytes, randomUUID()))).status, 415);
  assert.equal((await request("POST", "", multipart("large.txt", Buffer.alloc(10 * 1024 * 1024 + 1), randomUUID()))).status, 413);
  assert.equal((await request("DELETE", path, { body: { version: 1 } })).status, 204);
  assert.equal((await request("GET", path + "/download")).status, 404);
});

test("hides other kinds, annotations, and files of another account", async () => {
  for (const [id, kind] of [
    ["inventory:default", "inventory"], ["material:hidden", "material"], ["health:clinic", "health"],
    ["note:private", "note"], ["artifact:private", "artifact"], ["text:hidden-alias", "material"],
  ]) {
    await db.privateFile.create({ data: { userId: owner.id, id, kind, ...labels, content: "private marker" } });
    const path = pathFor(id);
    assert.equal((await request("GET", path)).status, 404);
    assert.equal((await request("GET", path + "/download")).status, 404);
    assert.equal((await request("PATCH", path, { body: { ...labels, version: 1 } })).status, 404);
    assert.equal((await request("DELETE", path, { body: { version: 1 } })).status, 404);
  }
  const foreign = await request("POST", "", { actor: peer, body: { ...labels, content: "foreign", request_id: randomUUID() } });
  assert.equal(foreign.status, 201);
  assert.deepEqual((await request("GET")).body, { files: [] });
  assert.equal((await request("GET", pathFor(foreign.body.file.id))).status, 404);
});

test("replaying a committed text creation returns the same file", async () => {
  const initialCount = await db.privateFile.count({ where: { userId: owner.id } });
  const body = { ...labels, content: "响应丢失时仍然存在的文档", request_id: "77000000-0000-4000-8000-000000000001" };
  const first = await Promise.all([
    request("POST", "", { body, discardResponse: true }),
    request("POST", "", { body }),
  ]);
  assert.ok(first.some(response => response.status === 201));
  assert.ok(first.every(response => [201, 409].includes(response.status)));
  const committed = await db.privateFile.findFirstOrThrow({ where: { userId: owner.id, content: body.content } });
  await db.$disconnect();
  const second = await request("POST", "", { body });
  assert.equal(second.status, 201);
  assert.equal(second.body.file.id, committed.id);
  const conflict = await request("POST", "", { body: { ...body, content: "已修改" } });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error, "REQUEST_ID_REUSED");
  const other = await request("POST", "", { actor: peer, body });
  assert.equal(other.status, 201);
  assert.notEqual(other.body.file.id, committed.id);
  const next = await request("POST", "", { body: { ...body, request_id: "77000000-0000-4000-8000-000000000002" } });
  assert.equal(next.status, 201);
  assert.notEqual(next.body.file.id, committed.id);
  const path = pathFor(committed.id);
  assert.equal((await request("DELETE", path, { body: { version: 1 } })).status, 204);
  assert.equal((await request("POST", "", { body })).status, 404);
  assert.equal(await db.privateFile.count({ where: { userId: owner.id } }), initialCount + 1);
});

test("concurrent upload retries store one file and reject changed bytes or creation kind", async () => {
  const before = await db.assistantRequest.count({ where: { userId: owner.id } });
  const key = "77000000-0000-4000-8000-000000000003";
  const bytes = Buffer.from("合成的二进制内容");
  const uploadBody = multipart("同名文件.txt", bytes, key);
  const send = () => request("POST", "", uploadBody);
  const [lost, ...replies] = await Promise.all([
    request("POST", "", { ...uploadBody, discardResponse: true }), send(), send(),
  ]);
  assert.ok([201, 409].includes(lost.status));
  assert.ok(lost.status === 201 || replies.some(response => response.status === 201));
  const committed = await db.privateFile.findFirstOrThrow({ where: { userId: owner.id, kind: "upload" } });
  for (const reply of replies.filter(reply => reply.status !== 201)) {
    assert.equal(reply.status, 409);
    assert.equal(reply.body.error, "REQUEST_IN_PROGRESS");
  }
  await db.$disconnect();
  const reply = await send();
  assert.equal(reply.status, 201);
  const fileId = reply.body.file.id;
  assert.equal(fileId, committed.id);
  assert.ok(replies.filter(item => item.status === 201).every(item => item.body.file.id === fileId));
  assert.equal(await db.privateFile.count({ where: { userId: owner.id, kind: "upload" } }), 1);
  assert.deepEqual((await request("GET", pathFor(fileId) + "/download")).body, bytes);
  const changed = await request("POST", "", multipart("同名文件.txt", Buffer.from("不同字节"), key));
  assert.equal(changed.status, 409);
  assert.equal(changed.body.error, "REQUEST_ID_REUSED");
  const changedKind = await request("POST", "", { body: { ...labels, content: "", request_id: key } });
  assert.equal(changedKind.status, 409);
  assert.equal(changedKind.body.error, "REQUEST_ID_REUSED");
  const receipts = await db.assistantRequest.findMany({ where: { userId: owner.id }, orderBy: { id: "asc" } });
  assert.equal(receipts.length, before + 1);
  for (const receipt of receipts) {
    assert.match(receipt.payloadHash, /^[a-f0-9]{64}$/);
    assert.equal(receipt.response, null);
    assert.deepEqual(Object.keys(receipt.outcome), ["fileId"]);
  }
});

test("creating files rejects missing, malformed and repeated request IDs before writing", async () => {
  const key = randomUUID();
  const body = { ...labels, content: "内容可包含 \"request_id\": 值" };
  const json = JSON.stringify({ ...body, request_id: key });
  const withSecondKey = property => Buffer.from(json.slice(0, -1) + ',' + property + ':' + JSON.stringify(key) + '}');
  const cases = [
    { body }, { body: { ...body, request_id: 'invalid' } }, { body: { ...body, request_id: [key] } },
    { body: withSecondKey('"request_id"') }, { body: withSecondKey('"request_\\u0069d"') },
    multipart("proof.txt", Buffer.from("data")), multipart("proof.txt", Buffer.from("data"), ""),
    multipart("proof.txt", Buffer.from("data"), [key, key]),
    multipart("proof.txt", Buffer.from("data"), [key, randomUUID()]),
  ];
  const before = [await db.privateFile.count(), await db.assistantRequest.count()];
  for (const input of cases) {
    const response = await request("POST", "", input);
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.equal(response.body.error, "INVALID_REQUEST_ID");
    assert.match(response.body.message, /请求编号/);
    assert.deepEqual([await db.privateFile.count(), await db.assistantRequest.count()], before);
  }
  const accepted = await request("POST", "", { body: { ...body, request_id: key } });
  assert.equal(accepted.status, 201);
  assert.equal((await request("GET", pathFor(accepted.body.file.id))).body.content, body.content);
});
