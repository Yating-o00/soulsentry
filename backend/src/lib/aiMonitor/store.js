import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { sanitizeGap } from './metadata.js';
export { sanitizeGap } from './metadata.js';
import { sanitizeRecord, buildChains } from '../../../../scripts/observability/ai-logs.mjs';

const MAX_BATCH = 500;
const MAX_REQUEST_EVENTS = 512;
const APPLICATION_ID = 0x534d4f31;
const SCHEMA_VERSION = 1;
const TABLE_COLUMNS = {
  monitor_meta: ['key:TEXT', 'value:TEXT'],
  monitor_events: ['event_key:TEXT', 'deployment_id:TEXT', 'request_id:TEXT', 'timestamp:TEXT', 'received_at:TEXT', 'record_json:TEXT'],
  monitor_requests: ['deployment_id:TEXT', 'request_id:TEXT', 'started_at:TEXT', 'event_count:INTEGER', 'truncated:INTEGER'],
};
const iso = ms => new Date(ms).toISOString();
const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
const token = v => typeof v === 'string' && /^[\w:;=./+-]{1,4096}$/.test(v) ? v : null;
const identityKey = v => typeof v === 'string' ? v : '';
const bounded = (v, fallback, max) => Number.isInteger(v) && v > 0 ? Math.min(v, max) : fallback;

// A journal cursor stays private in SQLite and is never part of an HTTP response.
function parseEntry(input) {
  const line = typeof input === 'string' ? input : input?.line;
  if (typeof line !== 'string' || Buffer.byteLength(line) > 65536) return { issue: 'oversize_event' };
  let outer;
  try { outer = JSON.parse(line); } catch { /* Plain journal text is accepted for offline fixtures. */ }
  const cursor = token(input?.cursor || outer?.__CURSOR);
  const bootId = token(input?.bootId || outer?._BOOT_ID);
  if (outer && Object.hasOwn(outer, 'MESSAGE') && typeof outer.MESSAGE !== 'string') return { cursor, bootId, issue: 'malformed_event' };
  const message = typeof outer?.MESSAGE === 'string' ? outer.MESSAGE : line;
  const match = message.match(/\[(chatAi|aiAttempt)\]\s*(\{.*)$/);
  let raw, tag;
  try {
    if (match) { tag = match[1]; raw = JSON.parse(match[2]); }
    else if (outer?.requestId) { raw = outer; tag = outer.tag === 'aiAttempt' || outer.attemptId ? 'aiAttempt' : 'chatAi'; }
    else return { cursor, bootId };
  } catch { return { cursor, bootId, issue: 'malformed_event' }; }
  const record = sanitizeRecord(raw, tag);
  if (!record) return { cursor, bootId, issue: 'malformed_event' };
  // Only the sanitized record participates in de-duplication and persistence.
  const json = JSON.stringify(record);
  if (Buffer.byteLength(json) > 16384) return { cursor, bootId, issue: 'oversize_event' };
  const eventKey = createHash('sha256').update(json).digest('hex');
  return { cursor, bootId, record, json, eventKey };
}

function readMeta(db, key, fallback = null) {
  const value = db.prepare('SELECT value FROM monitor_meta WHERE key = ?').get(key)?.value;
  if (value === undefined) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}
function writeMeta(db, key, value) {
  db.prepare('INSERT INTO monitor_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value));
}
function addGap(db, gap) {
  const gaps = readMeta(db, 'gaps', []);
  const safe = sanitizeGap(gap);
  const last = gaps.at(-1);
  if (last?.code === safe.code && last?.since === safe.since && last?.until === safe.until && last?.detectedAt === safe.detectedAt) return;
  writeMeta(db, 'gaps', [...gaps, safe].slice(-100));
}

function validateExistingDatabase(file) {
  let probe;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error();
    if (stat.size === 0) return;
    // Validate read-only before chmod, WAL conversion or any schema migration.
    probe = new DatabaseSync(file, { readOnly: true });
    const applicationId = Number(probe.prepare('PRAGMA application_id').get().application_id);
    const version = Number(probe.prepare('PRAGMA user_version').get().user_version);
    if (applicationId !== 0 && applicationId !== APPLICATION_ID || version !== 0 && version !== SCHEMA_VERSION) throw new Error();
    const tables = probe.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    if (!tables.length || tables.some(row => !Object.hasOwn(TABLE_COLUMNS, row.name))) throw new Error();
    for (const { name: table } of tables) {
      const expected = TABLE_COLUMNS[table];
      const actual = probe.prepare(`PRAGMA table_info(${table})`).all().map(column => `${column.name}:${column.type}`);
      if (actual.length !== expected.length || actual.some((column, i) => column !== expected[i])) throw new Error();
    }
    const fullSchema = tables.length === Object.keys(TABLE_COLUMNS).length;
    if (fullSchema && date(readMeta(probe, 'createdAt'))) return;
    // Old startup code could commit a prefix of its DDL before createdAt.
    // Recover only that exact empty prefix, never a populated/unrelated DB.
    const names = new Set(tables.map(row => row.name));
    const expectedPrefix = Object.keys(TABLE_COLUMNS).slice(0, tables.length);
    if (expectedPrefix.some(name => !names.has(name))) throw new Error();
    const allowedObjects = new Set([...Object.keys(TABLE_COLUMNS), 'monitor_events_request', 'monitor_events_received', 'monitor_requests_time', 'monitor_requests_id']);
    if (probe.prepare("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all().some(row => !allowedObjects.has(row.name))) throw new Error();
    for (const { name: table } of tables) if (probe.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get()) throw new Error();
  } catch {
    throw new Error('Monitor index is not a recognized metadata database');
  } finally { probe?.close(); }
}

export function createMonitorWriter(file, { retentionDays, maxBytes, now = () => Date.now() } = {}) {
  if (!path.isAbsolute(file || '') || !Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 90
    || !Number.isInteger(maxBytes) || maxBytes < 1024 * 1024 || maxBytes > 1024 ** 3) throw new Error('Explicit monitor path, retention and capacity are required');
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o750 });
  const handle = fs.openSync(file, fs.constants.O_CREAT | fs.constants.O_RDWR | fs.constants.O_NOFOLLOW, 0o640);
  fs.closeSync(handle);
  validateExistingDatabase(file);
  fs.chmodSync(file, 0o640);
  const db = new DatabaseSync(file);
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try { const value = work(); db.exec('COMMIT'); return value; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  try {
    db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=100; PRAGMA foreign_keys=ON;');
    // SQLite enforces a second hard ceiling in addition to the logical byte budget.
    const pageSize = Number(db.prepare('PRAGMA page_size').get().page_size);
    db.exec(`PRAGMA max_page_count=${Math.max(16, Math.floor(maxBytes / pageSize))}`);
    transaction(() => {
      db.exec(`CREATE TABLE IF NOT EXISTS monitor_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS monitor_events(event_key TEXT PRIMARY KEY,deployment_id TEXT NOT NULL,request_id TEXT NOT NULL,timestamp TEXT,received_at TEXT NOT NULL,record_json TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS monitor_events_request ON monitor_events(deployment_id,request_id,timestamp,event_key);
        CREATE INDEX IF NOT EXISTS monitor_events_received ON monitor_events(received_at);
        CREATE TABLE IF NOT EXISTS monitor_requests(deployment_id TEXT NOT NULL,request_id TEXT NOT NULL,started_at TEXT,event_count INTEGER NOT NULL DEFAULT 0,truncated INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(deployment_id,request_id));
        CREATE INDEX IF NOT EXISTS monitor_requests_time ON monitor_requests(started_at);
        CREATE INDEX IF NOT EXISTS monitor_requests_id ON monitor_requests(request_id);`);
      db.exec(`PRAGMA application_id=${APPLICATION_ID}; PRAGMA user_version=${SCHEMA_VERSION};`);
      if (!readMeta(db, 'createdAt')) {
        writeMeta(db, 'createdAt', iso(now()));
        writeMeta(db, 'gaps', [sanitizeGap({ code: 'initial_history_unknown', detectedAt: iso(now()) })]);
      }
      writeMeta(db, 'retentionDays', retentionDays);
      writeMeta(db, 'maxBytes', maxBytes);
      // One scan adopts pre-counter indexes. Idle/batch processing never scans
      // retained JSON to calculate its budget again.
      if (!Number.isSafeInteger(readMeta(db, 'logicalBytes')) || readMeta(db, 'logicalBytes') < 0) {
        const bytes = Number(db.prepare('SELECT COALESCE(SUM(length(CAST(record_json AS BLOB))),0) AS bytes FROM monitor_events').get().bytes);
        writeMeta(db, 'logicalBytes', bytes);
      }
      if (readMeta(db, 'sessionId')) addGap(db, { code: 'collector_restart', detectedAt: iso(now()) });
      writeMeta(db, 'sessionId', randomUUID());
    });
    // Convert only after ownership, schema and createdAt are committed together.
    // A new-file interruption cannot leave an unowned WAL-only database.
    db.exec('PRAGMA journal_mode=WAL; PRAGMA journal_size_limit=1048576;');
  } catch (error) { db.close(); throw error; }
  function heartbeat({ state = 'healthy', issue = null } = {}) {
    transaction(() => {
      writeMeta(db, 'lastHeartbeatAt', iso(now()));
      const next = state === 'healthy' && readMeta(db, 'capacityBlocked') ? 'capacity' : state;
      writeMeta(db, 'state', ['healthy', 'error', 'capacity'].includes(next) ? next : 'error');
      if (issue) addGap(db, { code: issue, detectedAt: iso(now()) });
    });
  }
  function gap(code, fields = {}) {
    transaction(() => addGap(db, { ...fields, code, detectedAt: iso(now()) }));
  }
  function ingestBatch(entries, { beforeCommit, cursor, backlog = false, clearCursor = false } = {}) {
    if (!Array.isArray(entries) || entries.length > MAX_BATCH || typeof backlog !== 'boolean' || typeof clearCursor !== 'boolean') throw new Error('Monitor batch exceeds limit');
    const parsed = entries.map(parseEntry);
    const received = iso(now());
    let inserted = 0, duplicates = 0, dropped = 0, capacityDropped = false;
    transaction(() => {
      let logicalBytes = readMeta(db, 'logicalBytes');
      let budget = logicalBytes * 3;
      if (clearCursor) db.prepare("DELETE FROM monitor_meta WHERE key='cursor'").run();
      for (const entry of parsed) {
        if (entry.issue) { addGap(db, { code: entry.issue, detectedAt: received }); dropped++; }
        if (entry.record) {
          if (db.prepare('SELECT 1 FROM monitor_events WHERE event_key=?').get(entry.eventKey)) duplicates++;
          else {
            const deployment = identityKey(entry.record.deploymentId);
            const request = entry.record.requestId;
            const count = db.prepare('SELECT event_count FROM monitor_requests WHERE deployment_id=? AND request_id=?').get(deployment, request)?.event_count || 0;
            if (count >= MAX_REQUEST_EVENTS) {
              db.prepare('UPDATE monitor_requests SET truncated=1 WHERE deployment_id=? AND request_id=?').run(deployment, request);
              addGap(db, { code: 'request_event_limit', detectedAt: received }); dropped++;
            } else if (budget + Buffer.byteLength(entry.json) * 3 + 131072 > maxBytes) {
              // A dropped child event must invalidate an otherwise complete retained chain.
              // Do not create new request keys when full: those would themselves grow the index.
              db.prepare('UPDATE monitor_requests SET truncated=1 WHERE deployment_id=? AND request_id=?').run(deployment, request);
              addGap(db, { code: 'capacity', detectedAt: received }); dropped++; capacityDropped = true;
            } else {
              db.prepare('INSERT INTO monitor_events VALUES (?,?,?,?,?,?)').run(entry.eventKey, deployment, request, entry.record.timestamp, received, entry.json);
              db.prepare(`INSERT INTO monitor_requests(deployment_id,request_id,started_at,event_count) VALUES (?,?,?,1)
                ON CONFLICT(deployment_id,request_id) DO UPDATE SET event_count=event_count+1,started_at=CASE WHEN excluded.started_at IS NULL THEN started_at WHEN started_at IS NULL THEN excluded.started_at ELSE MIN(started_at,excluded.started_at) END`).run(deployment, request, entry.record.timestamp);
              budget += Buffer.byteLength(entry.json) * 3;
              logicalBytes += Buffer.byteLength(entry.json);
              inserted++;
              if (entry.record.timestamp) writeMeta(db, 'lastEventAt', [readMeta(db, 'lastEventAt'), entry.record.timestamp].filter(Boolean).sort().at(-1));
            }
          }
        }
        const oldBoot = readMeta(db, 'bootId');
        if (entry.bootId && oldBoot && entry.bootId !== oldBoot) addGap(db, { code: 'boot_changed', detectedAt: received });
        if (entry.bootId) writeMeta(db, 'bootId', entry.bootId);
        // Even skipped/unrelated messages advance the cursor only with this transaction.
        if (entry.cursor) writeMeta(db, 'cursor', entry.cursor);
      }
      // journalctl's footer can checkpoint a wholly rejected/oversized prefix.
      // It describes exactly this bounded batch, never an unread lookahead entry.
      if (token(cursor)) writeMeta(db, 'cursor', token(cursor));
      writeMeta(db, 'logicalBytes', logicalBytes);
      writeMeta(db, 'backlog', backlog);
      writeMeta(db, 'lastHeartbeatAt', received);
      if (capacityDropped) writeMeta(db, 'capacityBlocked', true);
      writeMeta(db, 'state', readMeta(db, 'capacityBlocked') ? 'capacity' : 'healthy');
      writeMeta(db, 'lastBatch', { inserted, duplicates, dropped });
      if (beforeCommit) beforeCommit();
    });
    try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* A live reader can defer checkpointing. */ }
    return { inserted, duplicates, dropped };
  }
  function prune() {
    const cutoff = iso(now() - retentionDays * 86400000);
    const expired = transaction(() => {
      const old = db.prepare('SELECT COUNT(*) AS count,COALESCE(SUM(length(CAST(record_json AS BLOB))),0) AS bytes FROM monitor_events WHERE received_at < ?').get(cutoff);
      if (!old.count) return 0;
      const affected = db.prepare('SELECT DISTINCT deployment_id,request_id FROM monitor_events WHERE received_at < ?').all(cutoff);
      db.prepare('DELETE FROM monitor_events WHERE received_at < ?').run(cutoff);
      for (const key of affected) {
        const remaining = db.prepare('SELECT COUNT(*) AS count,MIN(timestamp) AS started_at FROM monitor_events WHERE deployment_id=? AND request_id=?').get(key.deployment_id, key.request_id);
        if (remaining.count) db.prepare('UPDATE monitor_requests SET event_count=?,started_at=? WHERE deployment_id=? AND request_id=?').run(remaining.count, remaining.started_at, key.deployment_id, key.request_id);
        else db.prepare('DELETE FROM monitor_requests WHERE deployment_id=? AND request_id=?').run(key.deployment_id, key.request_id);
      }
      addGap(db, { code: 'retention', until: cutoff, detectedAt: iso(now()) });
      writeMeta(db, 'retainedSince', cutoff);
      writeMeta(db, 'capacityBlocked', false);
      writeMeta(db, 'logicalBytes', Math.max(0, readMeta(db, 'logicalBytes') - Number(old.bytes)));
      return Number(old.count);
    });
    try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* deferred */ }
    return expired;
  }
  return { ingestBatch, heartbeat, gap, prune, checkpoint: () => ({ cursor: readMeta(db, 'cursor'), bootId: readMeta(db, 'bootId'), lastHeartbeatAt: readMeta(db, 'lastHeartbeatAt') }), close: () => db.close() };
}

export function createMonitorReader(file, { now = () => Date.now(), staleAfterMs = 30000 } = {}) {
  let db, inode;
  function connection() {
    if (!file) return null;
    let stat;
    try { stat = fs.statSync(file); } catch { db?.close(); db = null; return null; }
    if (!stat.isFile()) return null;
    const signature = `${stat.dev}:${stat.ino}`;
    if (!db || signature !== inode) {
      db?.close(); db = new DatabaseSync(file, { readOnly: true });
      db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=100;');
      inode = signature;
    }
    return db;
  }
  function readSnapshot(work) {
    const db = connection();
    if (!db) return work(null);
    db.exec('BEGIN');
    try { const value = work(db); db.exec('COMMIT'); return value; }
    catch (error) { try { db.exec('ROLLBACK'); } catch { /* Keep the original read failure. */ } throw error; }
  }
  function statusFor(db) {
    if (!db) return { state: file ? 'unknown' : 'disabled', backlog: null, lastHeartbeatAt: null, lastEventAt: null, updatedAt: null, gaps: [], retentionDays: null, maxBytes: null };
    const heartbeat = date(readMeta(db, 'lastHeartbeatAt'));
    const priorState = readMeta(db, 'state');
    const backlogValue = readMeta(db, 'backlog');
    const backlog = typeof backlogValue === 'boolean' ? backlogValue : null;
    const ageMs = heartbeat ? Math.max(0, now() - Date.parse(heartbeat)) : null;
    return {
      state: !heartbeat ? 'unknown' : ageMs > staleAfterMs ? 'stale' : priorState === 'capacity' || priorState === 'error' ? 'error' : backlog === null ? 'unknown' : backlog ? 'catching_up' : 'healthy',
      backlog,
      issue: ['capacity', 'error'].includes(priorState) ? priorState : null,
      lastHeartbeatAt: date(heartbeat), lastEventAt: date(readMeta(db, 'lastEventAt')), updatedAt: date(heartbeat),
      heartbeatAgeMs: ageMs, retentionDays: readMeta(db, 'retentionDays'), maxBytes: readMeta(db, 'maxBytes'),
      retainedSince: date(readMeta(db, 'retainedSince')), createdAt: date(readMeta(db, 'createdAt')),
      gaps: readMeta(db, 'gaps', []).map(sanitizeGap).slice(-100), journalCompleteness: 'unknown',
    };
  }
  function status() { return readSnapshot(statusFor); }
  function recordsFor(rows) { return rows.map(row => { const value = JSON.parse(row.record_json); return sanitizeRecord(value, value.tag); }).filter(Boolean); }
  function queryWindow({ since, until, maxChains = 5000, maxEvents = 20000 } = {}) {
    return readSnapshot(db => {
      const collection = statusFor(db);
      if (!db) return { records: [], collection, truncated: false };
      if (!date(since) || !date(until) || Date.parse(until) <= Date.parse(since) || Date.parse(until) - Date.parse(since) > 86400000) throw new Error('Monitor window must be explicit and at most 24 hours');
      const chainsLimit = bounded(maxChains, 5000, 5000), eventsLimit = bounded(maxEvents, 20000, 20000);
      const keys = db.prepare('SELECT deployment_id,request_id,event_count,truncated FROM monitor_requests WHERE started_at >= ? AND started_at < ? ORDER BY started_at DESC,deployment_id,request_id LIMIT ?').all(date(since), date(until), chainsLimit + 1);
      let truncated = keys.length > chainsLimit;
      const records = [], truncatedRequestKeys = [];
      for (const key of keys.slice(0, chainsLimit)) {
        if (records.length + key.event_count > eventsLimit) { truncated = true; break; }
        const rows = db.prepare('SELECT record_json FROM monitor_events WHERE deployment_id=? AND request_id=? ORDER BY timestamp,event_key').all(key.deployment_id, key.request_id);
        records.push(...recordsFor(rows));
        if (key.truncated) { truncated = true; truncatedRequestKeys.push({ deploymentId: key.deployment_id || null, requestId: key.request_id }); }
      }
      const unplacedRequestCount = Number(db.prepare('SELECT COUNT(*) AS count FROM monitor_requests WHERE started_at IS NULL').get().count);
      return { records, collection, truncated, truncatedRequestKeys, diagnostics: { unplacedRequestCount } };
    });
  }
  function queryRequestId(requestId, { maxChains = 100, maxEvents = 20000 } = {}) {
    return readSnapshot(db => {
      const collection = statusFor(db);
      if (!db) return { records: [], collection, truncated: false, truncatedRequestKeys: [] };
      const chainLimit = bounded(maxChains, 100, 100), eventLimit = bounded(maxEvents, 20000, 20000);
      const keys = db.prepare('SELECT deployment_id,request_id,event_count,truncated FROM monitor_requests WHERE request_id=? ORDER BY started_at DESC,deployment_id LIMIT ?').all(requestId, chainLimit + 1);
      const records = [], truncatedRequestKeys = [];
      let truncated = keys.length > chainLimit;
      for (const key of keys.slice(0, chainLimit)) {
        if (records.length + key.event_count > eventLimit) { truncated = true; break; }
        const rows = db.prepare('SELECT record_json FROM monitor_events WHERE deployment_id=? AND request_id=? ORDER BY timestamp,event_key').all(key.deployment_id, key.request_id);
        records.push(...recordsFor(rows));
        if (key.truncated) { truncated = true; truncatedRequestKeys.push({ deploymentId: key.deployment_id || null, requestId: key.request_id }); }
      }
      return { records, collection, truncated, truncatedRequestKeys };
    });
  }
  function getChain(deploymentId, requestId, { maxEvents = MAX_REQUEST_EVENTS } = {}) {
    return readSnapshot(db => {
      if (!db) return null;
      const limit = bounded(maxEvents, MAX_REQUEST_EVENTS, MAX_REQUEST_EVENTS);
      const rows = db.prepare('SELECT record_json FROM monitor_events WHERE deployment_id=? AND request_id=? ORDER BY timestamp,event_key LIMIT ?').all(identityKey(deploymentId), requestId, limit + 1);
      if (!rows.length) return null;
      const marker = db.prepare('SELECT truncated FROM monitor_requests WHERE deployment_id=? AND request_id=?').get(identityKey(deploymentId), requestId);
      const truncated = rows.length > limit || marker?.truncated === 1;
      const chain = buildChains(recordsFor(rows.slice(0, limit)))[0];
      if (truncated) { chain.complete = false; chain.gaps = [...new Set([...chain.gaps, 'index_truncated'])]; }
      return { chain, collection: statusFor(db), truncated };
    });
  }
  return { queryWindow, queryRequestId, getChain, status, close: () => { db?.close(); db = null; } };
}
