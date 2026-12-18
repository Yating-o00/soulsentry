import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

test('recurring gaps retain their latest actual occurrence after healthy batches without exposing raw input', t => {
  const f = fixture(t);
  f.writer.ingestBatch(['[chatAi] {PRIVATE_MALFORMED', '[chatAi] {PRIVATE_MALFORMED']);
  assert.equal(f.reader.status().gaps.filter(g => g.code === 'malformed_event').length, 1);
  f.advance(10 * 60000); f.writer.ingestBatch([]);
  f.writer.ingestBatch(['[chatAi] {PRIVATE_LATER_MALFORMED']);
  assert.deepEqual(f.reader.status().gaps.filter(g => g.code === 'malformed_event').map(g => g.detectedAt),
    [new Date(time).toISOString(), new Date(time + 10 * 60000).toISOString()]);
  f.writer.gap('oversize_event', { raw: 'PRIVATE_RAW' });
  f.advance(10 * 60000); f.writer.ingestBatch([]); f.writer.gap('oversize_event');
  assert.equal(f.reader.status().gaps.filter(g => g.code === 'oversize_event').at(-1).detectedAt, new Date(time + 20 * 60000).toISOString());
  for (let i = 0; i < 110; i++) { f.advance(1); f.writer.gap('oversize_event'); }
  const status = f.reader.status();
  assert.equal(status.gaps.length, 100);
  assert.equal(status.gaps.at(-1).detectedAt, new Date(time + 20 * 60000 + 110).toISOString());
  assert.doesNotMatch(JSON.stringify(status), /PRIVATE_/);
});

test('logical byte accounting is atomic for inserts, replay and pruning; legacy bootstrap scans only once', t => {
  const f = fixture(t);
  const inspector = new DatabaseSync(f.file);
  t.after(() => inspector.close());
  const counter = () => JSON.parse(inspector.prepare("SELECT value FROM monitor_meta WHERE key='logicalBytes'").get().value);
  const actual = () => inspector.prepare('SELECT record_json FROM monitor_events').all().reduce((sum, row) => sum + Buffer.byteLength(row.record_json), 0);
  assert.equal(counter(), 0);
  f.writer.ingestBatch([journal(event('first'))]);
  assert.equal(counter(), actual()); const first = counter();
  f.writer.ingestBatch([journal(event('first'), 'replay')]);
  assert.equal(counter(), first);
  assert.throws(() => f.writer.ingestBatch([journal(event('rollback'))], { beforeCommit: () => { throw new Error('rollback'); } }));
  assert.equal(counter(), first);
  inspector.exec("DELETE FROM monitor_meta WHERE key='logicalBytes'; PRAGMA application_id=0; PRAGMA user_version=0;");
  let fullScans = 0;
  const original = DatabaseSync.prototype.prepare;
  t.mock.method(DatabaseSync.prototype, 'prepare', function (sql) {
    if (/SUM\(.+record_json/i.test(sql) && /FROM monitor_events\s*$/i.test(sql)) fullScans++;
    return original.call(this, sql);
  });
  const adopted = createMonitorWriter(f.file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => time });
  assert.equal(fullScans, 1); assert.equal(counter(), first);
  for (let i = 0; i < 5; i++) { adopted.ingestBatch([]); adopted.prune(); }
  adopted.close();
  const reopened = createMonitorWriter(f.file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => time });
  reopened.ingestBatch([journal(event('second'))]); reopened.close();
  assert.equal(fullScans, 1);
  assert.equal(counter(), actual());
  assert.notEqual(inspector.prepare('PRAGMA application_id').get().application_id, 0);
  assert.equal(inspector.prepare('PRAGMA user_version').get().user_version, 1);
  f.advance(8 * 86400000);
  assert.equal(f.writer.prune(), 2); assert.equal(counter(), 0); assert.equal(actual(), 0);
  assert.equal(fullScans, 1);
});

test('unrelated SQLite databases are rejected without permission, bytes, journal or schema changes', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-protected-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'business.sqlite');
  const business = new DatabaseSync(file);
  business.exec("PRAGMA journal_mode=DELETE; PRAGMA user_version=19; CREATE TABLE users(id TEXT PRIMARY KEY,secret TEXT); INSERT INTO users VALUES ('one','PRIVATE_BUSINESS');");
  business.close(); fs.chmodSync(file, 0o600);
  const before = fs.readFileSync(file);
  const files = fs.readdirSync(directory);
  assert.throws(() => createMonitorWriter(file, { retentionDays: 7, maxBytes: 1024 * 1024 }), /recognized metadata database/);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.deepEqual(fs.readdirSync(directory), files);
  const inspect = new DatabaseSync(file, { readOnly: true });
  assert.equal(inspect.prepare('PRAGMA journal_mode').get().journal_mode, 'delete');
  assert.equal(inspect.prepare('PRAGMA user_version').get().user_version, 19);
  assert.deepEqual(inspect.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name), ['users']); inspect.close();
  const symlink = path.join(directory, 'link.sqlite'); fs.symlinkSync(file, symlink);
  assert.throws(() => createMonitorWriter(symlink, { retentionDays: 7, maxBytes: 1024 * 1024 }));
  assert.deepEqual(fs.readFileSync(file), before);
});

test('backlog is persisted atomically, legacy absence stays unknown, and a confirmed tail can become healthy', t => {
  const f = fixture(t);
  assert.equal(f.reader.status().backlog, null);
  f.writer.ingestBatch([], { backlog: true });
  assert.equal(f.reader.status().state, 'catching_up'); assert.equal(f.reader.status().backlog, true);
  assert.throws(() => f.writer.ingestBatch([], { backlog: false, beforeCommit: () => { throw new Error('rollback tail'); } }));
  assert.equal(f.reader.status().backlog, true);
  f.writer.heartbeat({ state: 'error', issue: 'source_error' }); assert.equal(f.reader.status().state, 'error');
  f.writer.ingestBatch([], { backlog: false }); assert.equal(f.reader.status().state, 'healthy');
  const inspect = new DatabaseSync(f.file); inspect.exec("DELETE FROM monitor_meta WHERE key='backlog'"); inspect.close();
  f.writer.heartbeat(); assert.equal(f.reader.status().state, 'unknown'); assert.equal(f.reader.status().backlog, null);
  f.writer.ingestBatch([], { backlog: false }); assert.equal(f.reader.status().state, 'healthy');
  f.writer.ingestBatch([], { backlog: true }); f.advance(31000); assert.equal(f.reader.status().state, 'stale');
});

test('retention updates only requests with expired events and preserves unrelated request rows', t => {
  const f = fixture(t);
  f.writer.ingestBatch([journal(event('expired'))]);
  f.advance(2 * 86400000); f.writer.ingestBatch([journal(event('kept'))]);
  const inspect = new DatabaseSync(f.file);
  inspect.exec("CREATE TRIGGER untouched_request BEFORE UPDATE ON monitor_requests WHEN OLD.request_id='kept' BEGIN SELECT RAISE(ABORT,'unrelated_request_updated'); END;");
  t.after(() => inspect.close());
  f.advance(6 * 86400000);
  assert.equal(f.writer.prune(), 1);
  assert.equal(f.reader.queryRequestId('expired').records.length, 0);
  assert.equal(f.reader.queryRequestId('kept').records.length, 1);
});

test('window reads keep one snapshot when another connection commits events after selecting request counts', t => {
  const f = fixture(t);
  f.writer.ingestBatch([journal(event('racing')), journal(event('racing', { event: 'request_completed', businessSuccess: true, source: 'cached' }), 'complete')]);
  const prepare = DatabaseSync.prototype.prepare;
  let concurrentCommit = false;
  t.mock.method(DatabaseSync.prototype, 'prepare', function (sql) {
    const statement = prepare.call(this, sql);
    if (/SELECT deployment_id,request_id,event_count,truncated FROM monitor_requests WHERE started_at/.test(sql)) {
      const all = statement.all.bind(statement);
      statement.all = (...args) => {
        const rows = all(...args);
        if (!concurrentCommit) {
          concurrentCommit = true;
          f.writer.ingestBatch([journal(event('racing', { elapsedMs: 42 }), 'concurrent')], { backlog: true });
        }
        return rows;
      };
    }
    return statement;
  });
  const snapshot = f.reader.queryWindow({ ...f.window, maxEvents: 2 });
  assert.equal(concurrentCommit, true);
  assert.equal(snapshot.records.length, 2); assert.equal(snapshot.truncated, false);
  assert.equal(snapshot.collection.backlog, false);
  assert.equal(f.reader.status().backlog, true);
  assert.equal(f.reader.queryRequestId('racing').records.length, 3);
});

test('request ID reads cannot exceed their event bound when another connection inserts after key selection', t => {
  const f = fixture(t);
  f.writer.ingestBatch([journal(event('racing-id')), journal(event('racing-id', { event: 'request_completed', businessSuccess: true, source: 'cached' }), 'complete')]);
  const prepare = DatabaseSync.prototype.prepare;
  let committed = false;
  t.mock.method(DatabaseSync.prototype, 'prepare', function (sql) {
    const statement = prepare.call(this, sql);
    if (/SELECT deployment_id,request_id,event_count,truncated FROM monitor_requests WHERE request_id=/.test(sql)) {
      const all = statement.all.bind(statement);
      statement.all = (...args) => {
        const rows = all(...args);
        if (!committed) { committed = true; f.writer.ingestBatch([journal(event('racing-id', { elapsedMs: 123 }), 'new')], { backlog: true }); }
        return rows;
      };
    }
    return statement;
  });
  const snapshot = f.reader.queryRequestId('racing-id', { maxEvents: 2 });
  assert.equal(committed, true);
  assert.equal(snapshot.records.length, 2); assert.equal(snapshot.truncated, false);
  assert.equal(snapshot.collection.backlog, false);
  assert.equal(f.reader.status().backlog, true);
});

test('detail truncation and collection status share the same snapshot as its retained events', t => {
  const f = fixture(t);
  f.writer.ingestBatch([journal(event('racing-detail')), journal(event('racing-detail', { event: 'request_completed', businessSuccess: true, source: 'cached' }), 'complete')]);
  const prepare = DatabaseSync.prototype.prepare;
  let committed = false;
  t.mock.method(DatabaseSync.prototype, 'prepare', function (sql) {
    const statement = prepare.call(this, sql);
    if (/SELECT record_json FROM monitor_events WHERE deployment_id=.+LIMIT/.test(sql)) {
      const all = statement.all.bind(statement);
      statement.all = (...args) => {
        const rows = all(...args);
        if (!committed) {
          committed = true;
          f.writer.ingestBatch(Array.from({ length: 500 }, (_, i) => journal(event('racing-detail', { elapsedMs: i }), `race-${i}`)), { backlog: true });
          f.writer.ingestBatch(Array.from({ length: 11 }, (_, i) => journal(event('racing-detail', { elapsedMs: 500 + i }), `race-${500 + i}`)), { backlog: true });
        }
        return rows;
      };
    }
    return statement;
  });
  const before = f.reader.getChain('prod-a', 'racing-detail');
  assert.equal(committed, true);
  assert.equal(before.chain.events.length, 2); assert.equal(before.chain.complete, true);
  assert.equal(before.truncated, false); assert.equal(before.collection.backlog, false);
  const after = f.reader.getChain('prod-a', 'racing-detail');
  assert.equal(after.truncated, true); assert.equal(after.collection.backlog, true);
});

test('first initialization rolls ownership, schema and metadata back together and can reopen after interruption', async t => {
  for (const interruption of ['after_first_table', 'before_createdAt']) await t.test(interruption, sub => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-init-crash-'));
    sub.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const file = path.join(directory, 'metadata.sqlite');
    if (interruption === 'after_first_table') {
      const exec = DatabaseSync.prototype.exec;
      sub.mock.method(DatabaseSync.prototype, 'exec', function (sql) {
        if (sql.includes('CREATE TABLE IF NOT EXISTS monitor_meta')) {
          exec.call(this, 'CREATE TABLE monitor_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
          throw new Error('simulated first-table interruption');
        }
        return exec.call(this, sql);
      });
    } else {
      const prepare = DatabaseSync.prototype.prepare;
      sub.mock.method(DatabaseSync.prototype, 'prepare', function (sql) {
        const statement = prepare.call(this, sql);
        if (sql.startsWith('INSERT INTO monitor_meta')) {
          const run = statement.run.bind(statement);
          statement.run = (...args) => {
            if (args[0] === 'createdAt') throw new Error('simulated createdAt interruption');
            return run(...args);
          };
        }
        return statement;
      });
    }
    assert.throws(() => createMonitorWriter(file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => time }), /simulated/);
    sub.mock.restoreAll();
    // WAL conversion happens after the first atomic commit, so interruption
    // cannot strand a nonempty unowned WAL database on the new-file path.
    assert.equal(fs.statSync(file).size, 0);
    const writer = createMonitorWriter(file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => time });
    writer.ingestBatch([journal(event('after-restart'))]); writer.close();
    const reader = createMonitorReader(file, { now: () => time });
    assert.equal(reader.status().createdAt, new Date(time).toISOString());
    assert.equal(reader.queryRequestId('after-restart').records.length, 1); reader.close();
  });
});

test('known empty DDL prefixes from interrupted old initialization recover without adopting populated partial databases', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-legacy-init-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const statements = [
    'CREATE TABLE monitor_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL)',
    'CREATE TABLE monitor_events(event_key TEXT PRIMARY KEY,deployment_id TEXT NOT NULL,request_id TEXT NOT NULL,timestamp TEXT,received_at TEXT NOT NULL,record_json TEXT NOT NULL)',
    'CREATE TABLE monitor_requests(deployment_id TEXT NOT NULL,request_id TEXT NOT NULL,started_at TEXT,event_count INTEGER NOT NULL DEFAULT 0,truncated INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(deployment_id,request_id))',
  ];
  for (const count of [1, 2, 3]) {
    const file = path.join(directory, `partial-${count}.sqlite`);
    const partial = new DatabaseSync(file); partial.exec('PRAGMA journal_mode=WAL');
    for (const sql of statements.slice(0, count)) partial.exec(sql);
    if (count === 3) partial.exec('PRAGMA application_id=1397575473; PRAGMA user_version=1');
    partial.close();
    const writer = createMonitorWriter(file, { retentionDays: 7, maxBytes: 1024 * 1024, now: () => time });
    writer.ingestBatch([]); writer.close();
    const reader = createMonitorReader(file, { now: () => time });
    assert.equal(reader.status().createdAt, new Date(time).toISOString());
    assert.equal(reader.status().state, 'healthy'); reader.close();
  }
  const populatedFile = path.join(directory, 'populated.sqlite');
  const populated = new DatabaseSync(populatedFile); populated.exec(statements[0]);
  populated.prepare('INSERT INTO monitor_meta VALUES (?,?)').run('business_value', 'PRIVATE_BUSINESS_VALUE'); populated.close();
  fs.chmodSync(populatedFile, 0o600); const before = fs.readFileSync(populatedFile);
  assert.throws(() => createMonitorWriter(populatedFile, { retentionDays: 7, maxBytes: 1024 * 1024 }), /recognized metadata database/);
  assert.deepEqual(fs.readFileSync(populatedFile), before); assert.equal(fs.statSync(populatedFile).mode & 0o777, 0o600);
});

test('explicit cursor clearing commits with batch data and backlog, preserves replacements, and rolls back as one unit', t => {
  const f = fixture(t);
  f.writer.ingestBatch([journal(event('before-clear'), 'old-cursor')], { backlog: true });
  assert.throws(() => f.writer.ingestBatch([JSON.stringify(event('rollback-clear'))], {
    clearCursor: true, backlog: false, beforeCommit: () => { throw new Error('rollback clear'); },
  }));
  assert.equal(f.writer.checkpoint().cursor, 'old-cursor');
  assert.equal(f.reader.status().backlog, true);
  assert.equal(f.reader.queryRequestId('rollback-clear').records.length, 0);
  f.writer.ingestBatch([], { backlog: false }); assert.equal(f.writer.checkpoint().cursor, 'old-cursor');
  f.writer.ingestBatch([], { clearCursor: true, backlog: false });
  assert.equal(f.writer.checkpoint().cursor, null); assert.equal(f.reader.status().backlog, false);
  f.writer.ingestBatch([journal(event('replacement'), 'entry-cursor')], { clearCursor: true, cursor: 'footer-cursor' });
  assert.equal(f.writer.checkpoint().cursor, 'footer-cursor');
  assert.equal(f.reader.queryRequestId('replacement').records.length, 1);
});
