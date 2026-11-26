import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMonitorReader, createMonitorWriter } from './store.js';

const time = Date.parse('2026-11-25T12:00:00Z');
const event = (requestId, values = {}) => ({ schemaVersion: 3, timestamp: new Date(time).toISOString(), deploymentId: 'prod-a', commitSha: 'a'.repeat(40), kind: 'http', route: '/api/chat/', requestId, tag: 'chatAi', event: 'request_started', ...values });
const journal = (record, cursor = 's=abc;i=123', extra = {}) => JSON.stringify({ __CURSOR: cursor, _BOOT_ID: 'boot-a', MESSAGE: '[chatAi] ' + JSON.stringify(record), ...extra });
function fixture(t, options = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-store-'));
  const file = path.join(directory, 'metadata.sqlite');
  let now = time;
  const writer = createMonitorWriter(file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => now, ...options });
  const reader = createMonitorReader(file, { now: () => now });
  t.after(() => { reader.close(); writer.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  return { writer, reader, file, directory, advance: ms => { now += ms; }, window: { since: new Date(time - 1000).toISOString(), until: new Date(time + 60000).toISOString() } };
}

test('only whitelisted metadata persists; duplicate replay and checkpoint are atomic across restart', t => {
  const f = fixture(t);
  const record = event('request-a', { prompt: 'PRIVATE_PROMPT', reply: 'PRIVATE_REPLY', apiKey: 'sk-secret', error: { text: 'PRIVATE_ERROR' } });
  assert.equal(f.writer.ingestBatch([journal(record)]).inserted, 1);
  assert.equal(f.writer.ingestBatch([journal(record, 's=abc;i=124')]).duplicates, 1);
  assert.equal(f.writer.checkpoint().cursor, 's=abc;i=124');
  assert.equal(f.reader.queryWindow(f.window).records.length, 1);
  assert.doesNotMatch(JSON.stringify(f.reader.queryWindow(f.window)), /PRIVATE_|sk-secret|s=abc/);
  assert.equal(fs.statSync(f.file).mode & 0o777, 0o640);
  const content = fs.readFileSync(f.file).toString();
  assert.doesNotMatch(content, /PRIVATE_|sk-secret/);
  const next = journal(event('request-b'), 's=abc;i=125');
  assert.throws(() => f.writer.ingestBatch([next], { cursor: 'private-footer-cursor', beforeCommit: () => { throw new Error('simulated crash before COMMIT'); } }));
  assert.equal(f.writer.checkpoint().cursor, 's=abc;i=124');
  assert.equal(f.reader.getChain('prod-a', 'request-b'), null);
  f.writer.ingestBatch([next]);
  assert.ok(f.reader.getChain('prod-a', 'request-b'));
  const restarted = createMonitorWriter(f.file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => time });
  assert.equal(restarted.checkpoint().cursor, 's=abc;i=125');
  assert.equal(restarted.ingestBatch([next]).duplicates, 1);
  assert.ok(f.reader.status().gaps.some(g => g.code === 'collector_restart'));
  restarted.close();
});

test('idle collector remains healthy without events; stopped source gets stale; source errors stay distinct', t => {
  const f = fixture(t);
  assert.equal(f.reader.status().state, 'unknown');
  f.writer.ingestBatch([]);
  assert.equal(f.reader.status().state, 'healthy');
  assert.equal(f.reader.status().lastEventAt, null);
  f.advance(31000);
  assert.equal(f.reader.status().state, 'stale');
  f.writer.heartbeat({ state: 'error', issue: 'source_error' });
  assert.equal(f.reader.status().state, 'error');
  f.writer.heartbeat();
  assert.equal(f.reader.status().state, 'healthy');
  assert.ok(f.reader.status().gaps.some(g => g.code === 'source_error'));
});

test('window selects request start then preserves late attempts outside window and cross-deployment identity', t => {
  const f = fixture(t);
  f.writer.ingestBatch([
    journal(event('same')),
    journal(event('same', { timestamp: new Date(time + 120000).toISOString(), event: 'request_completed', businessSuccess: true, source: 'ai' }), 'c2'),
    journal(event('same', { deploymentId: 'prod-b' }), 'c3'),
    journal(event('undated', { timestamp: null, deploymentId: null }), 'c4'),
  ]);
  const result = f.reader.queryWindow(f.window);
  assert.equal(result.records.length, 3);
  assert.equal(result.diagnostics.unplacedRequestCount, 1);
  assert.equal(f.reader.queryRequestId('same').records.length, 3);
  assert.equal(f.reader.queryRequestId('undated').records.length, 1);
  assert.equal(f.reader.getChain('prod-b', 'same').chain.attempts.length, 0);
  assert.equal(f.reader.queryWindow({ ...f.window, maxChains: 1 }).truncated, true);
  assert.throws(() => f.reader.queryWindow({ since: '2026-01-01Z', until: '2026-12-31Z' }));
});

test('retention gaps and per-request limits are explicit; reader cannot mistake truncated chains for complete', t => {
  const f = fixture(t);
  for (let n = 0; n < 513; n += 100) {
    f.writer.ingestBatch(Array.from({ length: Math.min(100, 513 - n) }, (_, i) => journal(event('long', { event: 'request_completed', elapsedMs: n + i }), `c${n + i}`)));
  }
  const chain = f.reader.getChain('prod-a', 'long');
  assert.equal(chain.truncated, true);
  assert.equal(chain.chain.complete, false);
  assert.ok(chain.chain.gaps.includes('index_truncated'));
  const window = f.reader.queryWindow(f.window);
  assert.equal(window.truncated, true);
  assert.deepEqual(window.truncatedRequestKeys, [{ deploymentId: 'prod-a', requestId: 'long' }]);
  f.advance(8 * 86400000);
  assert.equal(f.writer.prune(), 512);
  assert.equal(f.reader.queryRequestId('long').records.length, 0);
  assert.ok(f.reader.status().gaps.some(g => g.code === 'retention'));
});

test('malformed/oversize input, capacity drops and boot changes never leak raw input or disappear silently', t => {
  const f = fixture(t, { maxBytes: 1024 * 1024 });
  f.writer.ingestBatch(['[chatAi] {bad PRIVATE_SECRET', 'x'.repeat(70000), journal(event('small'))]);
  assert.equal(f.reader.status().state, 'healthy');
  assert.ok(f.reader.status().gaps.some(g => g.code === 'malformed_event'));
  assert.ok(f.reader.status().gaps.some(g => g.code === 'oversize_event'));
  // A real sanitized field is used to reach the limit, not a raw prompt.
  const many = Array.from({ length: 100 }, (_, i) => journal(event(`capacity-${i}`, { attemptIds: Array.from({ length: 100 }, (_, j) => `attempt-${i}-${j}-${'a'.repeat(80)}`) }), `cap-${i}`, { _BOOT_ID: 'boot-b' }));
  const result = f.writer.ingestBatch(many);
  assert.ok(result.dropped > 0);
  assert.equal(f.reader.status().issue, 'capacity');
  f.writer.heartbeat();
  assert.equal(f.reader.status().issue, 'capacity');
  f.writer.ingestBatch([journal(event('small', { elapsedMs: 1, attemptIds: many.map((_, i) => `attempt-${i}-${'a'.repeat(80)}`) }), 'dropped-child')]);
  assert.equal(f.reader.getChain('prod-a', 'small').truncated, true);
  assert.ok(f.reader.status().gaps.some(g => g.code === 'boot_changed'));
  assert.equal(f.writer.checkpoint().cursor, 'dropped-child');
  assert.doesNotMatch(JSON.stringify(f.reader.status()), /PRIVATE_SECRET|cap-99/);
});

test('unconfigured and absent readers do not create a database', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-missing-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'missing.db');
  const disabled = createMonitorReader();
  assert.equal(disabled.status().state, 'disabled'); disabled.close();
  const absent = createMonitorReader(file);
  assert.equal(absent.status().state, 'unknown'); absent.close();
  assert.equal(fs.existsSync(file), false);
  assert.throws(() => createMonitorWriter(file, {}));
});
