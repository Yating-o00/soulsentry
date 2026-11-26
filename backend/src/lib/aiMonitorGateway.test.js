import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMonitorGateway } from "./aiMonitorGateway.js";
import { createMonitorWriter } from "./aiMonitor/store.js";
import { parseMonitorQuery } from "./aiMonitorQuery.js";

class FakeWorker extends EventEmitter {
  messages = []; terminated = false;
  ref() {} unref() {}
  postMessage(message) { this.messages.push(message); }
  async terminate() { this.terminated = true; }
}

test("read gateway bounds its queue, times out a blocked worker, and reconnects", async () => {
  const workers = [];
  const gateway = createMonitorGateway("unused", { timeoutMs: 30, queueLimit: 1, workerFactory: () => {
    const worker = new FakeWorker(); workers.push(worker); return worker;
  } });
  try {
    const first = gateway.view("status");
    await assert.rejects(gateway.view("status"), /MONITOR_BUSY/);
    await assert.rejects(first, /MONITOR_UNAVAILABLE/);
    assert.equal(workers[0].terminated, true);
    const next = gateway.view("status");
    assert.equal(workers.length, 2);
    workers[1].emit("message", { id: workers[1].messages[0].id, value: { collection: { state: "unknown" } } });
    assert.equal((await next).collection.state, "unknown");
  } finally { gateway.dispose(); }
});

test("worker failure rejects all pending jobs and never returns private worker errors", async () => {
  const worker = new FakeWorker();
  const gateway = createMonitorGateway("unused", { workerFactory: () => worker });
  const jobs = [gateway.view("status"), gateway.view("overview")];
  const checked = jobs.map(job => assert.rejects(job, /^Error: MONITOR_UNAVAILABLE$/));
  worker.emit("error", new Error("private/path/password"));
  await Promise.all(checked);
  assert.equal(worker.terminated, true);
  gateway.dispose();
});

test("real read worker returns retained metadata and survives an unreadable index", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "monitor-read-worker-"));
  const file = path.join(directory, "metadata.db");
  const clock = Date.now();
  const writer = createMonitorWriter(file, { retentionDays: 7, maxBytes: 4 * 1024 * 1024 });
  const event = { tag: "chatAi", schemaVersion: 3, deploymentId: "local-worker", requestId: "local-request", kind: "http", route: "/api/chat/", timestamp: new Date(clock).toISOString() };
  writer.ingestBatch([
    { ...event, event: "request_started", prompt: "PRIVATE_SENTINEL" },
    { ...event, event: "request_completed", source: "cached", businessSuccess: true, elapsedMs: 4 },
  ].map((row, i) => JSON.stringify({ __CURSOR: `private-cursor-${i}`, MESSAGE: `[chatAi] ${JSON.stringify(row)}` })));
  writer.heartbeat();
  const gateway = createMonitorGateway(file);
  const missing = createMonitorGateway(path.join(directory, "missing.db"));
  const corruptFile = path.join(directory, "corrupt.db"); writeFileSync(corruptFile, "not a sqlite database");
  const corrupt = createMonitorGateway(corruptFile);
  try {
    const options = parseMonitorQuery({ since: new Date(clock - 60_000).toISOString(), until: new Date(clock + 1000).toISOString() }, clock);
    const data = await gateway.view("requests", options, clock);
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].result, "cached");
    assert.equal(data.collection.state, "healthy");
    assert.doesNotMatch(JSON.stringify(data), /PRIVATE_SENTINEL|private-cursor/);
    assert.equal((await missing.view("status", {}, clock)).collection.state, "unknown");
    assert.equal((await corrupt.view("status", {}, clock)).collection.state, "error");
    await assert.rejects(corrupt.view("requests", options, clock), /MONITOR_UNAVAILABLE/);
    assert.equal((await gateway.view("status", {}, clock)).collection.state, "healthy");
  } finally {
    gateway.dispose(); missing.dispose(); corrupt.dispose(); writer.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
