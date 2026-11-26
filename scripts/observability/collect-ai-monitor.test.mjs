import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createMonitorWriter, createMonitorReader } from '../../backend/src/lib/aiMonitor/store.js';
import { collectorConfig, BoundedLines, collectLoop, collectOnce, journalBatch } from './collect-ai-monitor.mjs';
import { readMonitorView } from '../../backend/src/lib/aiMonitorReadView.js';
import { evaluateAlertRules, RECOMMENDED_POLICY } from '../../backend/src/lib/aiAlerts/rules.js';

const time = Date.parse('2026-11-25T12:00:00Z');
const line = (cursor, requestId = 'req-a') => JSON.stringify({ __CURSOR: cursor, MESSAGE: '[chatAi] ' + JSON.stringify({ schemaVersion: 3, event: 'request_started', requestId, deploymentId: 'prod-a', commitSha: 'a'.repeat(40), kind: 'http', route: '/api/chat/', timestamp: new Date(time).toISOString() }) });
function journalSource(handler) {
  return (_command, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.kill = () => {};
    process.nextTick(() => {
      const result = handler(args);
      if (result.stdout) child.stdout.write(result.stdout);
      if (result.stderr) child.stderr.write(result.stderr);
      child.emit('close', result.code ?? 0);
    });
    return child;
  };
}
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-collector-'));
  const file = path.join(dir, 'metadata.sqlite');
  const config = { retentionDays: 7, maxBytes: 1024 * 1024, service: 'soulsentry-backend', file };
  let clock = time;
  const writer = createMonitorWriter(file, { ...config, now: () => clock });
  const reader = createMonitorReader(file, { now: () => clock });
  t.after(() => { writer.close(); reader.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return { writer, reader, config, setNow: value => { clock = value; } };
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
  await collectOnce(f.writer, f.config, { now: () => time, read: async args => { assert.equal(args.cursor, null); return { lines: [line('c1')], backlog: false }; } });
  await collectOnce(f.writer, f.config, { now: () => time, read: async args => { assert.equal(args.cursor, 'c1'); return { lines: [line('c1')], backlog: false }; } });
  const idle = await collectOnce(f.writer, f.config, { now: () => time, read: async () => ({ lines: [], backlog: false }) });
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
    return { lines: [line('c1'), line('c2', 'req-b')], backlog: false };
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
      assert.ok(args.includes('--system'));
      assert.ok(args.includes('--all'));
      const child = new EventEmitter();
      child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.kill = () => {};
      process.nextTick(() => {
        if (args.includes('--cursor')) {
          assert.ok(args.includes('--output-fields=_BOOT_ID'));
          assert.ok(args.includes('--lines=+1'));
          child.stdout.write(JSON.stringify({ __CURSOR: 'cursor', _BOOT_ID: 'boot' }) + '\n');
        } else {
          assert.ok(args.includes('--show-cursor'));
          assert.ok(args.includes('--lines=+2'));
          assert.ok(args.includes('--after-cursor'));
          child.stdout.write([line('one'), line('two'), '-- cursor: two'].join('\n') + '\n');
        }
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
    assert.equal(cursor, 'oversized-two'); return { lines: [line('next')], cursor: 'next', backlog: false };
  }, now: () => time });
  assert.equal(f.reader.queryRequestId('req-a').records.length, 1);
  assert.doesNotMatch(JSON.stringify(f.reader.status()), /oversized-two/);
});

test('retention is applied before a new batch consumes capacity after idle', async t => {
  const f = fixture(t);
  const order = [];
  const writer = { checkpoint: () => ({}), prune: () => { order.push('prune'); }, ingestBatch: () => { order.push('ingest'); return {}; } };
  await collectOnce(writer, f.config, { now: () => time, read: async () => ({ lines: [], backlog: false }) });
  assert.deepEqual(order, ['prune', 'ingest']);
});

test('multi-batch journal catch-up drains immediately and keeps partial-window alerts unknown until the tail', async t => {
  const f = fixture(t);
  const records = Array.from({ length: 20 }, (_, i) => {
    const row = JSON.parse(line(`event-${i}`, `request-${Math.floor(i / 2)}`));
    const record = JSON.parse(row.MESSAGE.slice('[chatAi] '.length));
    record.timestamp = new Date(time + 360_000 + i).toISOString();
    if (i % 2) Object.assign(record, { event: 'request_completed', source: 'cached', businessSuccess: true });
    row.MESSAGE = '[chatAi] ' + JSON.stringify(record);
    return JSON.stringify(row);
  });
  const evaluationTime = time + 600_000;
  const window = { since: new Date(time + 300_000).toISOString(), until: new Date(evaluationTime).toISOString() };
  f.setNow(evaluationTime);
  let batch = 0, stopped = false;
  const waits = [], observations = [];
  const writer = { ...f.writer, ingestBatch(entries, options) {
    const result = f.writer.ingestBatch(entries, options);
    const view = readMonitorView(f.reader, 'overview', { ...window, route: 'all', provider: 'all', result: 'all' }, evaluationTime);
    observations.push(evaluateAlertRules({ ...view, application: { health: 'ok' } }, RECOMMENDED_POLICY, evaluationTime));
    return result;
  } };
  const result = await collectLoop(writer, f.config, { now: () => evaluationTime, shouldStop: () => stopped,
    read: async ({ cursor }) => {
      if (batch) assert.equal(cursor, `event-${batch * 10 - 1}`);
      const current = batch++;
      return { lines: records.slice(current * 10, current * 10 + 10), backlog: current < 2 };
    },
    wait: async delay => { waits.push(delay); stopped = true; },
  });
  assert.equal(batch, 3);
  assert.deepEqual(waits, [5000]);
  assert.equal(result.state, 'healthy');
  assert.equal(f.reader.status().backlog, false);
  for (const group of observations.slice(0, 2)) {
    assert.equal(group.find(item => item.key === 'collection_unavailable').reason, 'collection_backlog');
    assert.equal(group.find(item => item.key === 'business_failure').signal, 'unknown');
  }
  const final = observations.at(-1).find(item => item.key === 'business_failure');
  assert.equal(final.signal, 'clear');
  assert.equal(final.sample.denominator, 10);
});

test('once and termination leave an unfinished backlog visible, and source errors never clear it', async t => {
  const f = fixture(t);
  let reads = 0;
  const result = await collectLoop(f.writer, f.config, { once: true, now: () => time,
    read: async () => { reads++; return { lines: [line('behind')], backlog: true }; },
    wait: () => assert.fail('once must not wait'),
  });
  assert.equal(reads, 1);
  assert.equal(result.state, 'catching_up');
  assert.equal(f.reader.status().state, 'catching_up');
  assert.equal(f.reader.status().backlog, true);
  await collectOnce(f.writer, f.config, { read: async () => { throw new Error('source failed'); } });
  assert.equal(f.reader.status().state, 'error');
  assert.equal(f.reader.status().backlog, true);
  let stopped = false;
  await collectLoop(f.writer, f.config, { shouldStop: () => stopped, now: () => time,
    read: async () => { stopped = true; reads++; return { lines: [], backlog: true }; },
    wait: () => assert.fail('termination must be checked between catch-up batches'),
  });
  assert.equal(reads, 2);
});

test('a malformed source batch cannot advertise reaching the journal tail', async t => {
  const f = fixture(t);
  const result = await collectOnce(f.writer, f.config, { read: async () => ({ lines: [line('unconfirmed-tail')] }), now: () => time });
  assert.equal(result.state, 'error');
  assert.equal(f.writer.checkpoint().cursor, null);
  assert.equal(f.reader.status().state, 'error');
});

test('journal initial time boundary uses portable epoch syntax and rejects timezone-free input before spawning', async () => {
  const spawnImpl = journalSource(args => {
    assert.ok(args.includes('--system'));
    assert.equal(args[args.indexOf('--since') + 1], `@${time / 1000}`);
    return { stdout: line('time-boundary') + '\n' };
  });
  const result = await journalBatch({ service: 'soulsentry-backend', since: '2026-11-25T20:00:00+08:00', spawnImpl });
  assert.equal(result.backlog, false);
  await assert.rejects(journalBatch({ service: 'soulsentry-backend', since: '2026-11-25T12:00:00',
    spawnImpl: () => assert.fail('invalid boundary must not spawn a process') }), /journal_since/);
});

test('a vacuumed cursor that seeks successfully to another entry records a gap and replays the first survivor', async t => {
  const f = fixture(t);
  f.writer.ingestBatch([line('saved')], { backlog: true });
  const calls = [];
  const spawnImpl = journalSource(args => {
    calls.push(args);
    assert.ok(args.includes('--system'));
    if (args.includes('--cursor')) return { stdout: JSON.stringify({ __CURSOR: 'first-survivor', _BOOT_ID: 'boot' }) + '\n' };
    assert.equal(args.includes('--after-cursor'), false, 'an unverified seek must never advance past its survivor');
    assert.ok(args.includes('--since'));
    return { stdout: line('first-survivor', 'survived-request') + '\n-- cursor: first-survivor\n' };
  });
  const result = await collectOnce(f.writer, f.config, { now: () => time, read: options => journalBatch({ ...options, spawnImpl }) });
  assert.equal(calls.length, 2);
  assert.equal(result.inserted, 1);
  assert.equal(f.writer.checkpoint().cursor, 'first-survivor');
  assert.equal(f.reader.queryRequestId('survived-request').records.length, 1);
  assert.ok(f.reader.status().gaps.some(gap => gap.code === 'cursor_expired'));
});

test('empty cursor anchors expire even with exit zero, while oversized original messages do not affect metadata verification', async () => {
  await assert.rejects(journalBatch({ service: 'soulsentry-backend', cursor: 'saved', spawnImpl: journalSource(args => {
    assert.ok(args.includes('--cursor')); return { stdout: '' };
  }) }), /cursor_expired/);
  const huge = { __CURSOR: 'saved', _BOOT_ID: 'boot', MESSAGE: 'PRIVATE'.repeat(20_000) };
  let calls = 0;
  const result = await journalBatch({ service: 'soulsentry-backend', cursor: 'saved', spawnImpl: journalSource(args => {
    calls++;
    if (args.includes('--cursor')) {
      assert.ok(args.includes('--output-fields=_BOOT_ID'));
      assert.equal(args.some(arg => arg.includes('MESSAGE')), false);
      return { stdout: JSON.stringify({ __CURSOR: huge.__CURSOR, _BOOT_ID: huge._BOOT_ID }) + '\n' };
    }
    assert.ok(args.includes('--after-cursor'));
    return { stdout: line('after-large-anchor') + '\n' };
  }) });
  assert.equal(calls, 3);
  assert.equal(result.lines.length, 1);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
});

test('vacuuming between cursor precheck and successful batch read discards that batch and replays survivors', async t => {
  const f = fixture(t);
  f.writer.ingestBatch([line('saved')], { backlog: true });
  let anchors = 0;
  const phases = [];
  const spawnImpl = journalSource(args => {
    if (args.includes('--cursor')) {
      phases.push('anchor'); anchors++;
      return { stdout: JSON.stringify({ __CURSOR: anchors === 1 ? 'saved' : 'first-survivor', _BOOT_ID: 'boot' }) + '\n' };
    }
    if (args.includes('--after-cursor')) {
      phases.push('batch');
      return { stdout: line('second-survivor', 'second-request') + '\n-- cursor: second-survivor\n' };
    }
    phases.push('replay');
    assert.ok(args.includes('--since'));
    return { stdout: [line('first-survivor', 'first-request'), line('second-survivor', 'second-request'), '-- cursor: second-survivor'].join('\n') + '\n' };
  });
  const result = await collectOnce(f.writer, f.config, { now: () => time, read: options => journalBatch({ ...options, spawnImpl }) });
  assert.deepEqual(phases, ['anchor', 'batch', 'anchor', 'replay']);
  assert.equal(result.inserted, 2);
  assert.equal(result.duplicates, 0, 'the unverified batch must not commit');
  assert.equal(f.reader.queryRequestId('first-request').records.length, 1);
  assert.equal(f.reader.queryRequestId('second-request').records.length, 1);
  assert.equal(f.writer.checkpoint().cursor, 'second-survivor');
  assert.ok(f.reader.status().gaps.some(gap => gap.code === 'cursor_expired'));
});

test('a successful empty replay clears its expired cursor once so later idle polls do not replay or record fresh gaps', async t => {
  const f = fixture(t);
  f.writer.ingestBatch([line('expired')], { backlog: true });
  let anchors = 0, sourceReads = 0;
  const spawnImpl = journalSource(args => {
    if (args.includes('--cursor')) { anchors++; return { stdout: '' }; }
    if (args.includes('-u')) {
      sourceReads++;
      assert.equal(args.includes('--after-cursor'), false);
      return { stdout: '' };
    }
    return { stdout: JSON.stringify({ __CURSOR: 'system-proof', _BOOT_ID: 'boot' }) + '\n' };
  });
  const read = options => journalBatch({ ...options, spawnImpl });
  const recovered = await collectOnce(f.writer, f.config, { now: () => time, read });
  assert.equal(recovered.state, 'healthy');
  assert.equal(f.writer.checkpoint().cursor, null);
  const gaps = f.reader.status().gaps.filter(gap => gap.code === 'cursor_expired');
  assert.equal(gaps.length, 1);
  f.setNow(time + 5000);
  const idle = await collectOnce(f.writer, f.config, { now: () => time + 5000, read });
  assert.equal(idle.state, 'healthy');
  assert.equal(anchors, 1);
  assert.equal(sourceReads, 2);
  assert.equal(f.writer.checkpoint().cursor, null);
  assert.deepEqual(f.reader.status().gaps.filter(gap => gap.code === 'cursor_expired'), gaps);
});

test('a failed replay keeps the checkpoint so transient source failures cannot silently discard an anchor', async t => {
  const f = fixture(t);
  f.writer.ingestBatch([line('saved')]);
  const result = await collectOnce(f.writer, f.config, { now: () => time, read: async ({ cursor }) => {
    throw new Error(cursor ? 'cursor_expired' : 'journal_unavailable');
  } });
  assert.equal(result.state, 'error');
  assert.equal(f.writer.checkpoint().cursor, 'saved');
});

test('an empty unit needs a current readable system-journal entry to distinguish idle from silent lack of access', async t => {
  const f = fixture(t);
  for (const accessible of [false, true]) {
    let calls = 0;
    const spawnImpl = journalSource(args => {
      calls++;
      assert.ok(args.includes('--system'));
      if (args.includes('-u')) return { stdout: '' };
      assert.ok(args.includes('--lines=1'));
      assert.ok(args.includes('--output-fields=_BOOT_ID'));
      assert.equal(args.some(arg => arg.includes('MESSAGE')), false);
      return { stdout: accessible ? JSON.stringify({ __CURSOR: 'system-proof', _BOOT_ID: 'boot' }) + '\n' : '' };
    });
    const result = await collectOnce(f.writer, f.config, { now: () => time, read: options => journalBatch({ ...options, spawnImpl }) });
    assert.equal(calls, 2);
    assert.equal(result.state, accessible ? 'healthy' : 'error');
    assert.equal(f.reader.status().state, accessible ? 'healthy' : 'error');
  }
  await assert.rejects(journalBatch({ service: f.config.service, since: new Date(time).toISOString(),
    spawnImpl: journalSource(() => ({ stdout: '-- No entries --\n' })) }), /journal_unavailable/);
});
