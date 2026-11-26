import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAlertState, createAlertStateReader } from './state.js';

const start = Date.parse('2026-11-26T12:00:00Z');
const observation = (signal, values = {}) => ({ key: 'model_kimi', signal,
  sample: { numerator: 4, denominator: 10, rate: 0.4 }, reason: signal === 'clear' ? 'model_recovered' : 'model_error_rate', ...values });
function fixture(t, options = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-alert-state-'));
  const file = path.join(directory, 'state.sqlite');
  let time = start, state = createAlertState(file, { now: () => time, ...options });
  const readers = [];
  t.after(() => { for (const reader of readers) reader.close(); state.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  return {
    file, directory, get state() { return state; }, get time() { return time; },
    advance(ms = 30000) { time += ms; },
    restart() { state.close(); state = createAlertState(file, { now: () => time, ...options }); return state; },
    reader() { const reader = createAlertStateReader(file, { now: () => time }); readers.push(reader); return reader; },
    observe(signal, values, policy) { return state.observe([observation(signal, values)], policy); },
  };
}

test('confirmed transitions, duplicate polls and cooldown survive restart without a second incident', t => {
  const f = fixture(t), policy = { pollMs: 30000 };
  assert.equal(f.observe('clear', {}, policy).events.length, 0);
  f.advance(); assert.equal(f.observe('firing', {}, policy).events.length, 0);
  f.advance(1000); f.restart();
  assert.equal(f.observe('firing', {}, policy).events.length, 0);
  assert.equal(f.state.status().rules.find(r => r.key === 'model_kimi').failures, 1);
  f.advance(29000);
  const first = f.observe('firing', {}, policy).events[0];
  assert.equal(first.phase, 'firing');
  assert.equal(first.attempts, 0);
  f.restart();
  assert.equal(f.state.pending()[0].id, first.id);
  assert.equal(f.observe('firing', {}, policy).events.length, 0);
  f.advance(1799999); assert.equal(f.observe('firing', {}, policy).events.length, 0);
  f.advance(30001);
  const reminder = f.observe('firing', {}, policy).events[0];
  assert.equal(reminder.phase, 'reminder');
  assert.equal(reminder.incidentId, first.incidentId);
  assert.notEqual(reminder.id, first.id);
});

test('unknown breaks consecutive evidence and never resolves an incident; confirmed recovery creates a new later incident', t => {
  const f = fixture(t);
  f.observe('firing'); f.advance(); f.observe('unknown'); f.advance();
  assert.equal(f.observe('firing').events.length, 0);
  f.advance(); const first = f.observe('firing').events[0];
  f.advance(); assert.equal(f.observe('clear').events.length, 0);
  f.advance(); assert.equal(f.observe('firing').events.length, 0); // A single clear was a flap.
  f.advance(); f.observe('clear'); f.advance(); f.observe('unknown');
  assert.equal(f.state.status().rules.find(r => r.key === 'model_kimi').incidentId, first.incidentId);
  f.advance(); assert.equal(f.observe('clear').events.length, 0);
  f.advance(); const recovery = f.observe('clear').events[0];
  assert.equal(recovery.phase, 'resolved'); assert.equal(recovery.incidentId, first.incidentId);
  assert.equal(f.state.status().rules.find(r => r.key === 'model_kimi').incidentId, null);
  f.advance(); f.observe('firing'); f.advance();
  assert.notEqual(f.observe('firing').events[0].incidentId, first.incidentId);
});

test('pending respects incident order, acknowledgements are idempotent and retries do not regenerate event IDs', t => {
  const f = fixture(t);
  f.observe('firing'); f.advance(); const firing = f.observe('firing').events[0];
  f.advance(); f.observe('clear'); f.advance(); const resolved = f.observe('clear').events[0];
  assert.deepEqual(f.state.pending().map(job => job.id), [firing.id]);
  assert.equal(f.state.failed(firing.id, 'no_admin_recipients'), true);
  assert.equal(f.state.failed(firing.id, 'no_admin_recipients'), false);
  assert.equal(f.state.pending().length, 0);
  f.advance(30000); f.restart();
  const retry = f.state.pending()[0];
  assert.equal(retry.id, firing.id); assert.equal(retry.attempts, 1);
  assert.equal(retry.lastError, 'no_admin_recipients');
  assert.equal(f.state.delivered(retry.id), true);
  assert.equal(f.state.delivered(retry.id), false);
  assert.equal(f.state.failed(retry.id), false);
  assert.deepEqual(f.state.pending().map(job => job.id), [resolved.id]);
  assert.equal(f.state.status().lastDeliveryAt, new Date(f.time).toISOString());
});

test('delivery failures back off at bounded intervals and become permanently observable after eight attempts', t => {
  const f = fixture(t);
  f.observe('firing'); f.advance(); const event = f.observe('firing').events[0];
  for (let n = 1; n <= 8; n++) {
    assert.equal(f.state.pending()[0].id, event.id);
    assert.equal(f.state.failed(event.id, 'PRIVATE_ERROR sk-secret https://private.example'), true);
    const status = f.state.status();
    assert.equal(status.lastError, 'delivery_failed');
    assert.doesNotMatch(JSON.stringify(status), /PRIVATE_ERROR|sk-secret|private\.example/);
    if (n < 8) {
      const delay = Math.min(1800000, 30000 * 2 ** (n - 1));
      f.advance(delay - 1); assert.equal(f.state.pending().length, 0);
      f.advance(1); f.restart();
      assert.equal(f.state.pending()[0].attempts, n);
    }
  }
  assert.equal(f.state.pending().length, 0);
  assert.equal(f.state.status().counts.failed, 1);
  assert.equal(f.state.status().issue, 'delivery_failed');
  f.advance(31 * 86400000); f.observe('unknown');
  assert.equal(f.state.pending().length, 0);
  assert.equal(f.state.status().counts.failed, 1); // Retention never deletes undelivered work.
});

test('full outbox rolls back all rule transitions and new events, but retains an independent heartbeat', t => {
  const f = fixture(t, { maxEvents: 1 });
  const two = [observation('firing'), observation('firing', { key: 'model_deepseek' })];
  f.state.observe(two); f.advance();
  assert.throws(() => f.state.observe(two), { code: 'ALERT_OUTBOX_FULL' });
  const status = f.state.status();
  assert.equal(status.issue, 'capacity');
  assert.equal(status.heartbeatAt, new Date(f.time).toISOString());
  assert.equal(status.lastEvalAt, new Date(start).toISOString());
  assert.equal(status.counts.pending, 0);
  assert.equal(status.rules.filter(r => r.incidentId).length, 0);
  assert.equal(status.rules.find(r => r.key === 'model_kimi').failures, 1);
  // A retry of the same slot is still eligible because the full transaction rolled back.
  const first = f.observe('firing').events[0];
  assert.ok(first);
  f.advance(); f.observe('clear');
  f.advance(); assert.throws(() => f.observe('clear'), { code: 'ALERT_OUTBOX_FULL' });
  assert.equal(f.state.status().rules.find(r => r.key === 'model_kimi').recoveries, 1);
  assert.equal(f.state.status().rules.find(r => r.key === 'model_kimi').incidentId, first.incidentId);
});

test('delivered history is reclaimed at capacity while pending and failed entries remain durable', t => {
  const f = fixture(t, { maxEvents: 1 });
  f.observe('firing'); f.advance(); const firing = f.observe('firing').events[0];
  f.state.delivered(firing.id);
  f.advance(); f.observe('clear'); f.advance();
  const resolved = f.observe('clear').events[0];
  assert.equal(resolved.phase, 'resolved');
  assert.equal(resolved.incidentId, firing.incidentId);
  assert.equal(f.state.status().counts.delivered, 0);
  assert.equal(f.state.status().counts.pending, 1);
  assert.equal(f.state.pending()[0].id, resolved.id);
});

test('long evaluation gaps break consecutive evidence across restart for both failure and recovery', t => {
  const f = fixture(t), policy = { pollMs: 30000 };
  f.observe('firing', {}, policy); f.advance(90000); f.restart();
  assert.equal(f.observe('firing', {}, policy).events.length, 0);
  f.advance(); const firing = f.observe('firing', {}, policy).events[0];
  assert.equal(firing.phase, 'firing');
  f.advance(); f.observe('clear', {}, policy); f.advance(90000); f.restart();
  assert.equal(f.observe('clear', {}, policy).events.length, 0);
  f.advance(); assert.equal(f.observe('clear', {}, policy).events[0].phase, 'resolved');
});

test('retention prunes only delivered events; pending and permanently failed work is never discarded', t => {
  const f = fixture(t, { maxEvents: 3, retentionDays: 1 });
  const two = [observation('firing'), observation('firing', { key: 'model_deepseek' })];
  f.state.observe(two); f.advance(); const events = f.state.observe(two).events;
  f.state.delivered(events[0].id);
  f.advance(2 * 86400000);
  f.observe('unknown');
  assert.equal(f.state.status().counts.delivered, 0);
  assert.equal(f.state.status().counts.pending, 1);
  assert.equal(f.state.pending()[0].id, events[1].id);
  assert.equal(f.state.status().issue, null);
});

test('state and event data are bounded whitelists and a reader observes idle/stale independently of rule signal', t => {
  const f = fixture(t), reader = f.reader();
  assert.equal(reader.status().state, 'unknown');
  f.observe('firing', { reason: 'sk-PRIVATE_KEY', sample: { numerator: 1, denominator: 2, rate: 999, raw: 'PRIVATE_SAMPLE' }, prompt: 'PRIVATE_PROMPT', actor: 'PRIVATE_ACTOR' });
  f.advance(); const event = f.observe('firing', { reason: 'PRIVATE_REASON', sample: { numerator: -1, denominator: 10 }, rawError: 'PRIVATE_ERROR' }).events[0];
  assert.equal(event.reason, null); assert.equal(event.sample, null);
  assert.equal(f.state.status().rules.find(r => r.key === 'model_kimi').reason, null);
  assert.equal(reader.status().state, 'healthy');
  assert.equal(fs.statSync(f.file).mode & 0o777, 0o640);
  const persisted = [f.file, f.file + '-wal'].filter(file => fs.existsSync(file)).map(file => fs.readFileSync(file).toString()).join('');
  assert.doesNotMatch(persisted, /PRIVATE_|sk-/);
  assert.doesNotMatch(JSON.stringify(reader.status()), /sqlite|\/tmp|PRIVATE_/);
  f.advance(90001); assert.equal(reader.status().state, 'stale');
  f.observe('unknown'); assert.equal(reader.status().state, 'healthy');
  assert.ok(reader.status().rules.find(r => r.key === 'model_kimi').incidentId);
});

test('invalid observations and unsafe paths cannot grow state or mutate an unrelated database', t => {
  const f = fixture(t);
  assert.throws(() => f.state.observe([observation('firing', { key: 'attacker-rule' })]), { code: 'ALERT_OBSERVATIONS_INVALID' });
  assert.throws(() => f.state.observe([observation('firing'), observation('clear')]), { code: 'ALERT_OBSERVATIONS_INVALID' });
  assert.throws(() => f.observe('firing', {}, { pollMs: 0 }), { code: 'ALERT_POLICY_INVALID' });
  assert.throws(() => f.state.pending({ limit: 10001 }), { code: 'ALERT_PENDING_LIMIT_INVALID' });
  assert.equal(f.state.status().lastEvalAt, null);
  const unrelated = path.join(f.directory, 'business.sqlite');
  const business = new DatabaseSync(unrelated); business.exec('CREATE TABLE users(id TEXT)'); business.close();
  fs.chmodSync(unrelated, 0o600);
  assert.throws(() => createAlertState(unrelated), { code: 'ALERT_STATE_UNAVAILABLE' });
  assert.equal(fs.statSync(unrelated).mode & 0o777, 0o600);
  const check = new DatabaseSync(unrelated, { readOnly: true });
  assert.deepEqual(check.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name), ['users']); check.close();
  const link = path.join(f.directory, 'link.sqlite'); fs.symlinkSync(unrelated, link);
  assert.throws(() => createAlertState(link), { code: 'ALERT_STATE_UNAVAILABLE' });
});

test('readers never create missing files and recover safely after index replacement', t => {
  const f = fixture(t);
  const disabled = createAlertStateReader(); assert.equal(disabled.status().state, 'disabled'); disabled.close();
  const absentFile = path.join(f.directory, 'absent.sqlite');
  const absent = createAlertStateReader(absentFile); assert.equal(absent.status().state, 'unknown'); absent.close();
  assert.equal(fs.existsSync(absentFile), false);
  const corruptFile = path.join(f.directory, 'corrupt.sqlite'); fs.writeFileSync(corruptFile, 'PRIVATE_SECRET');
  const corrupt = createAlertStateReader(corruptFile); assert.equal(corrupt.status().state, 'error');
  assert.doesNotMatch(JSON.stringify(corrupt.status()), /PRIVATE_SECRET|corrupt\.sqlite/); corrupt.close();
  f.observe('firing'); const reader = f.reader(); assert.equal(reader.status().state, 'healthy');
  // Operators close both writer and readers before replacing WAL databases.
  reader.close(); f.state.close();
  const replacement = path.join(f.directory, 'replacement.sqlite');
  const second = createAlertState(replacement, { now: () => f.time });
  second.observe([observation('clear', { key: 'application_unavailable', reason: 'application_healthy' })]); second.close();
  fs.renameSync(replacement, f.file);
  assert.equal(reader.status().rules.find(r => r.key === 'application_unavailable').signal, 'clear');
  assert.equal(reader.status().rules.find(r => r.key === 'model_kimi').signal, 'unknown');
});
