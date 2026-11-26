import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createMonitorWriter, createMonitorReader } from '../../backend/src/lib/aiMonitor/store.js';
import { collectorConfig, BoundedLines, collectOnce, journalBatch } from './collect-ai-monitor.mjs';

const time = Date.parse('2026-11-25T12:00:00Z');
const line = (cursor, requestId = 'req-a') => JSON.stringify({ __CURSOR: cursor, MESSAGE: '[chatAi] ' + JSON.stringify({ schemaVersion: 3, event: 'request_started', requestId, deploymentId: 'prod-a', commitSha: 'a'.repeat(40), kind: 'http', route: '/api/chat/', timestamp: new Date(time).toISOString() }) });
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-collector-'));
  const file = path.join(dir, 'metadata.sqlite');
  const config = { retentionDays: 7, maxBytes: 1024 * 1024, service: 'soulsentry-backend', file };
  const writer = createMonitorWriter(file, { ...config, now: () => time });
  const reader = createMonitorReader(file, { now: () => time });
  t.after(() => { writer.close(); reader.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { writer, reader, config };
}

test('collector requires explicit operator configuration and does not enable itself', () => {
  assert.equal(collectorConfig({}), null);
  assert.throws(() => collectorConfig({ AI_MONITOR_ENABLED: '1', AI_MONITOR_DB_PATH: '/tmp/test' }));
  assert.throws(() => collectorConfig({ AI_MONITOR_ENABLED: '1', AI_MONITOR_DB_PATH: '/tmp/test', AI_MONITOR_RETENTION_DAYS: '7', AI_MONITOR_MAX_BYTES: '1048576', AI_MONITOR_SERVICE: '--all' }));
});

test('bounded stream framing drops long input without losing subsequent lines', () => {
  const lines = []; let dropped = 0;
  const frame = new BoundedLines({ maxBytes: 10, onLine: x => lines.push(x), onOversize: () => dropped++ });
  frame.write('hello\n123456'); frame.write('789012345\nok\nend'); frame.end();
  assert.deepEqual(lines, ['hello', 'ok', 'end']); assert.equal(dropped, 1);
});

test('incremental cursor resumes, replay deduplicates, empty polling retains healthy heartbeat', async t => {
  const f = fixture(t);
  await collectOnce(f.writer, f.config, { now: () => time, read: async args => { assert.equal(args.cursor, null); return { lines: [line('c1')] }; } });
  await collectOnce(f.writer, f.config, { now: () => time, read: async args => { assert.equal(args.cursor, 'c1'); return { lines: [line('c1')] }; } });
  const idle = await collectOnce(f.writer, f.config, { now: () => time, read: async () => ({ lines: [] }) });
  assert.equal(idle.state, 'healthy');
  assert.equal(f.reader.queryRequestId('req-a').records.length, 1);
  assert.equal(f.reader.status().state, 'healthy');
});

test('expired cursor rebuild reads retained history with explicit gap and no duplicated events', async t => {
  const f = fixture(t); f.writer.ingestBatch([line('c1')]);
  let calls = 0;
  const result = await collectOnce(f.writer, f.config, { now: () => time, read: async args => {
    calls++;
    if (args.cursor) throw new Error('cursor_expired');
    assert.ok(args.since.endsWith('Z'));
    return { lines: [line('c1'), line('c2', 'req-b')] };
  } });
  assert.equal(calls, 2); assert.equal(result.inserted, 1); assert.equal(result.duplicates, 1);
  assert.ok(f.reader.status().gaps.some(g => g.code === 'cursor_expired'));
  assert.equal(f.writer.checkpoint().cursor, 'c2');
});

test('source failure preserves prior snapshot and cursor while reporting independent collector failure', async t => {
  const f = fixture(t); f.writer.ingestBatch([line('c1')]);
  const result = await collectOnce(f.writer, f.config, { read: async () => { throw new Error('PRIVATE_SOURCE_ERROR'); } });
  assert.equal(result.state, 'error');
  assert.equal(f.writer.checkpoint().cursor, 'c1');
  assert.equal(f.reader.queryRequestId('req-a').records.length, 1);
  assert.equal(f.reader.status().state, 'error');
  assert.doesNotMatch(JSON.stringify(f.reader.status()), /PRIVATE_SOURCE_ERROR/);
});


test('journal source requests oldest bounded prefix with large fields and checks permission diagnostics', async () => {
  function spawnFake(errorText = '') {
    return (_command, args) => {
      assert.ok(args.includes('--all'));
      assert.ok(args.includes('--show-cursor'));
      assert.ok(args.includes('--lines=+2'));
      assert.ok(args.includes('--after-cursor'));
      const child = new EventEmitter();
      child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.kill = () => {};
      process.nextTick(() => {
        child.stdout.write([line('one'), line('two'), '-- cursor: two'].join('\n') + '\n');
        child.stderr.write(errorText);
        child.emit('close', 0);
      });
      return child;
    };
  }
  const result = await journalBatch({ service: 'soulsentry-backend', cursor: 'cursor', limit: 2, spawnImpl: spawnFake() });
  assert.equal(result.lines.length, 2); assert.equal(result.backlog, true);
  assert.equal(result.cursor, 'two');
  await assert.rejects(journalBatch({ service: 'soulsentry-backend', cursor: 'cursor', limit: 2, spawnImpl: spawnFake('Hint: You are currently not seeing messages from other users and the system.') }), /journal_unavailable/);
});

test('a fully oversized bounded prefix advances only its committed footer cursor', async t => {
  const f = fixture(t);
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.kill = () => {};
    process.nextTick(() => {
      child.stdout.write('x'.repeat(70000) + '\n' + 'y'.repeat(70000) + '\n-- cursor: oversized-two\n');
      child.emit('close', 0);
    });
    return child;
  };
  const batch = await journalBatch({ service: f.config.service, since: new Date(time).toISOString(), limit: 2, spawnImpl });
  assert.deepEqual(batch.lines, []);
  assert.equal(batch.overflow, true);
  assert.equal(batch.cursor, 'oversized-two');
  await collectOnce(f.writer, f.config, { read: async () => batch, now: () => time });
  assert.equal(f.writer.checkpoint().cursor, 'oversized-two');
  assert.ok(f.reader.status().gaps.some(g => g.code === 'oversize_event'));
  await collectOnce(f.writer, f.config, { read: async ({ cursor }) => {
    assert.equal(cursor, 'oversized-two'); return { lines: [line('next')], cursor: 'next' };
  }, now: () => time });
  assert.equal(f.reader.queryRequestId('req-a').records.length, 1);
  assert.doesNotMatch(JSON.stringify(f.reader.status()), /oversized-two/);
});

test('retention is applied before a new batch consumes capacity after idle', async t => {
  const f = fixture(t);
  const order = [];
  const writer = { checkpoint: () => ({}), prune: () => { order.push('prune'); }, ingestBatch: () => { order.push('ingest'); return {}; } };
  await collectOnce(writer, f.config, { now: () => time, read: async () => ({ lines: [] }) });
  assert.deepEqual(order, ['prune', 'ingest']);
});
