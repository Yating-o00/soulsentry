import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { RULE_KEYS, REASONS } from './rules.js';

const keys = new Set(RULE_KEYS);
const reasons = new Set(REASONS);
const deliveryReasons = new Set(['delivery_failed', 'alert_delivery_failed', 'no_admin_recipients', 'admin_recipient_limit', 'invalid_alert_event', 'transport_unavailable', 'provider_error', 'network_error', 'send_timeout', 'invalid_recipient']);
const signals = new Set(['firing', 'clear', 'unknown']);
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value) ? value : null;
const iso = value => new Date(value).toISOString();
const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? iso(Date.parse(value)) : null;
const error = code => Object.assign(new Error(code), { code });
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const applicationId = 0x53414131;

function sample(value) {
  if (!value || !integer(value.numerator, 0, 1e12) || !integer(value.denominator, 0, 1e12) || value.numerator > value.denominator) return null;
  return { numerator: value.numerator, denominator: value.denominator, rate: value.denominator ? value.numerator / value.denominator : null };
}
function parse(value, fallback = null) {
  try { return JSON.parse(value); } catch { return fallback; }
}
function metadata(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM alert_meta WHERE key=?').get(key);
  return row ? parse(row.value, fallback) : fallback;
}
function setMetadata(db, key, value) {
  db.prepare('INSERT INTO alert_meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value));
}
function publicRule(row) {
  return {
    key: row.key, signal: signals.has(row.signal) ? row.signal : 'unknown',
    failures: integer(row.failures, 0, 1000) ? row.failures : 0,
    recoveries: integer(row.recoveries, 0, 1000) ? row.recoveries : 0,
    incidentId: uuid(row.incident_id), openedAt: date(row.opened_at),
    lastEventAt: date(row.last_event_at), lastObservedAt: Number.isFinite(row.last_observed_ms) ? date(iso(row.last_observed_ms)) : null,
    sample: sample(parse(row.sample_json)), reason: reasons.has(row.reason) ? row.reason : null,
  };
}
function publicEvent(row) {
  return {
    id: uuid(row.id), incidentId: uuid(row.incident_id), key: row.key,
    phase: row.phase, at: date(row.at), sample: sample(parse(row.sample_json)),
    reason: reasons.has(row.reason) ? row.reason : null,
    attempts: row.attempts, nextAttemptAt: date(row.next_attempt_at),
    lastError: deliveryReasons.has(row.last_error) ? row.last_error : null,
  };
}
function emptyStatus(state, issue = null) {
  return { state, issue, heartbeatAt: null, lastEvalAt: null, lastDeliveryAt: null, lastError: null,
    counts: { pending: 0, failed: 0, delivered: 0 }, rules: [] };
}
function readStatus(db, now, staleAfterMs) {
  const counts = { pending: 0, failed: 0, delivered: 0 };
  for (const row of db.prepare('SELECT status,COUNT(*) AS count FROM alert_outbox GROUP BY status').all()) {
    if (Object.hasOwn(counts, row.status)) counts[row.status] = row.count;
  }
  const heartbeatAt = date(metadata(db, 'heartbeatAt'));
  const lastError = db.prepare("SELECT last_error FROM alert_outbox WHERE status!='delivered' AND last_error IS NOT NULL ORDER BY seq DESC LIMIT 1").get()?.last_error;
  const issue = metadata(db, 'issue') === 'capacity' ? 'capacity' : counts.failed ? 'delivery_failed' : lastError ? 'delivery_retrying' : null;
  return {
    state: !heartbeatAt ? 'unknown' : now - Date.parse(heartbeatAt) > staleAfterMs ? 'stale' : issue ? 'error' : 'healthy',
    issue, heartbeatAt, lastEvalAt: date(metadata(db, 'lastEvalAt')), lastDeliveryAt: date(metadata(db, 'lastDeliveryAt')),
    lastError: deliveryReasons.has(lastError) ? lastError : null,
    counts, rules: db.prepare('SELECT * FROM alert_rules ORDER BY key').all().filter(row => keys.has(row.key)).map(publicRule),
  };
}
function policyValues(policy = {}) {
  const values = { consecutiveFailures: policy.consecutiveFailures ?? 2, consecutiveRecoveries: policy.consecutiveRecoveries ?? 2,
    cooldownMs: policy.cooldownMs ?? 1800000, pollMs: policy.pollMs ?? 1 };
  if (!integer(values.consecutiveFailures, 1, 1000) || !integer(values.consecutiveRecoveries, 1, 1000)
    || !integer(values.cooldownMs, 1, 30 * 86400000) || !integer(values.pollMs, 1, 86400000)) throw error('ALERT_POLICY_INVALID');
  return values;
}

export function createAlertState(file, { now = () => Date.now(), maxEvents = 2000, retentionDays = 30 } = {}) {
  if (!path.isAbsolute(file || '') || !integer(maxEvents, 1, 20000) || !integer(retentionDays, 1, 90)) throw error('ALERT_STATE_CONFIG_INVALID');
  let db;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o750 });
    const handle = fs.openSync(file, fs.constants.O_CREAT | fs.constants.O_RDWR | fs.constants.O_NOFOLLOW, 0o640);
    fs.closeSync(handle);
    db = new DatabaseSync(file);
    // Refuse an unrelated database rather than add alert tables to business data.
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
    if (tables.some(row => !['alert_meta', 'alert_rules', 'alert_outbox'].includes(row.name))) throw error('ALERT_STATE_UNAVAILABLE');
    const priorId = db.prepare('PRAGMA application_id').get().application_id;
    if (priorId && priorId !== applicationId) throw error('ALERT_STATE_UNAVAILABLE');
    fs.chmodSync(file, 0o640);
    db.exec(`PRAGMA application_id=${applicationId}; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
      PRAGMA busy_timeout=100; PRAGMA journal_size_limit=1048576; PRAGMA max_page_count=8192;
      CREATE TABLE IF NOT EXISTS alert_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS alert_rules(key TEXT PRIMARY KEY,signal TEXT NOT NULL DEFAULT 'unknown',failures INTEGER NOT NULL DEFAULT 0,
        recoveries INTEGER NOT NULL DEFAULT 0,incident_id TEXT,opened_at TEXT,last_event_at TEXT,last_observed_ms INTEGER,sample_json TEXT,reason TEXT);
      CREATE TABLE IF NOT EXISTS alert_outbox(seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL,incident_id TEXT NOT NULL,
        key TEXT NOT NULL,phase TEXT NOT NULL,at TEXT NOT NULL,sample_json TEXT,reason TEXT,status TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at TEXT NOT NULL,delivered_at TEXT,last_error TEXT);
      CREATE INDEX IF NOT EXISTS alert_outbox_due ON alert_outbox(status,next_attempt_at,seq);
      CREATE INDEX IF NOT EXISTS alert_outbox_incident ON alert_outbox(incident_id,status,seq);`);
    for (const key of RULE_KEYS) db.prepare('INSERT OR IGNORE INTO alert_rules(key) VALUES (?)').run(key);
    setMetadata(db, 'maxEvents', maxEvents);
    setMetadata(db, 'retentionDays', retentionDays);
  } catch {
    try { db?.close(); } catch { /* Never expose a private filename or SQLite error. */ }
    throw error('ALERT_STATE_UNAVAILABLE');
  }
  let closed = false;
  const clock = () => {
    const value = now();
    if (!Number.isSafeInteger(value) || value < 0 || value > 8640000000000000) throw error('ALERT_TIME_INVALID');
    return value;
  };
  function transaction(work) {
    if (closed) throw error('ALERT_STATE_UNAVAILABLE');
    try {
      db.exec('BEGIN IMMEDIATE');
      try { const value = work(); db.exec('COMMIT'); return value; }
      catch (cause) { try { db.exec('ROLLBACK'); } catch { /* SQLite may have rolled back a full transaction already. */ } throw cause; }
    } catch (cause) {
      if (cause?.code === 'ALERT_OUTBOX_FULL') throw cause;
      throw error('ALERT_STATE_UNAVAILABLE');
    }
  }
  function prune(time) {
    db.prepare("DELETE FROM alert_outbox WHERE status='delivered' AND delivered_at<?").run(iso(time - retentionDays * 86400000));
  }
  function status() {
    try { if (closed) return emptyStatus('error', 'state_unavailable'); return readStatus(db, clock(), 90000); }
    catch { return emptyStatus('error', 'state_unavailable'); }
  }
  function observe(observations, policy = {}) {
    const limits = policyValues(policy), time = clock(), at = iso(time);
    if (!Array.isArray(observations) || observations.length > RULE_KEYS.length) throw error('ALERT_OBSERVATIONS_INVALID');
    const seen = new Set();
    const safe = observations.map(value => {
      if (!value || !keys.has(value.key) || seen.has(value.key)) throw error('ALERT_OBSERVATIONS_INVALID');
      seen.add(value.key);
      return { key: value.key, signal: signals.has(value.signal) ? value.signal : 'unknown', sample: sample(value.sample), reason: reasons.has(value.reason) ? value.reason : null };
    });
    let events;
    try {
      events = transaction(() => {
        prune(time);
        const created = [];
        let count = db.prepare('SELECT COUNT(*) AS count FROM alert_outbox').get().count;
        for (const value of safe) {
          const row = db.prepare('SELECT * FROM alert_rules WHERE key=?').get(value.key);
          // Persisted poll slots make process restarts/repeated evaluations idempotent.
          if (row.last_observed_ms !== null && Math.floor(time / limits.pollMs) <= Math.floor(row.last_observed_ms / limits.pollMs)) continue;
          const interrupted = policy.pollMs !== undefined && row.last_observed_ms !== null && time - row.last_observed_ms > 2 * limits.pollMs;
          let failures = value.signal === 'firing' ? Math.min((interrupted ? 0 : row.failures) + 1, limits.consecutiveFailures) : 0;
          let recoveries = value.signal === 'clear' ? Math.min((interrupted ? 0 : row.recoveries) + 1, limits.consecutiveRecoveries) : 0;
          let incident = row.incident_id, opened = row.opened_at, lastEvent = row.last_event_at, phase = null;
          if (value.signal === 'firing' && failures >= limits.consecutiveFailures) {
            if (!incident) { incident = randomUUID(); opened = at; phase = 'firing'; }
            else if (!lastEvent || time - Date.parse(lastEvent) >= limits.cooldownMs) phase = 'reminder';
          } else if (value.signal === 'clear' && incident && recoveries >= limits.consecutiveRecoveries) phase = 'resolved';
          if (phase) {
            // Retention is a maximum history target. Reclaim delivered history
            // before blocking, while preserving every pending or failed event.
            if (count >= maxEvents) count -= db.prepare("DELETE FROM alert_outbox WHERE seq IN (SELECT seq FROM alert_outbox WHERE status='delivered' ORDER BY seq LIMIT ?)").run(count - maxEvents + 1).changes;
            if (count >= maxEvents) throw error('ALERT_OUTBOX_FULL');
            const id = randomUUID(), sampleJson = JSON.stringify(value.sample);
            db.prepare('INSERT INTO alert_outbox(id,incident_id,key,phase,at,sample_json,reason,next_attempt_at) VALUES (?,?,?,?,?,?,?,?)')
              .run(id, incident, value.key, phase, at, sampleJson, value.reason, at);
            created.push(publicEvent(db.prepare('SELECT * FROM alert_outbox WHERE id=?').get(id))); count++; lastEvent = at;
            if (phase === 'resolved') { incident = null; opened = null; }
          }
          db.prepare('UPDATE alert_rules SET signal=?,failures=?,recoveries=?,incident_id=?,opened_at=?,last_event_at=?,last_observed_ms=?,sample_json=?,reason=? WHERE key=?')
            .run(value.signal, failures, recoveries, incident, opened, lastEvent, time, JSON.stringify(value.sample), value.reason, value.key);
        }
        setMetadata(db, 'heartbeatAt', at); setMetadata(db, 'lastEvalAt', at); setMetadata(db, 'issue', null);
        return created;
      });
    } catch (cause) {
      if (cause.code === 'ALERT_OUTBOX_FULL') {
        // Keep the worker's independent heartbeat visible without advancing a rule
        // or losing a notification when the durable outbox cannot accept it.
        transaction(() => { setMetadata(db, 'heartbeatAt', at); setMetadata(db, 'issue', 'capacity'); });
      }
      throw cause;
    }
    return { events, status: status() };
  }
  function pending({ limit = 20 } = {}) {
    if (!integer(limit, 1, 100)) throw error('ALERT_PENDING_LIMIT_INVALID');
    try {
      return db.prepare(`SELECT o.* FROM alert_outbox o WHERE o.status='pending' AND o.next_attempt_at<=?
        AND NOT EXISTS (SELECT 1 FROM alert_outbox prior WHERE prior.incident_id=o.incident_id AND prior.status='pending' AND prior.seq<o.seq)
        ORDER BY o.seq LIMIT ?`).all(iso(clock()), limit).map(publicEvent);
    } catch { throw error('ALERT_STATE_UNAVAILABLE'); }
  }
  function delivered(id) {
    if (!uuid(id)) return false;
    const time = clock();
    return transaction(() => {
      const updated = db.prepare("UPDATE alert_outbox SET status='delivered',delivered_at=?,last_error=NULL WHERE id=? AND status='pending'").run(iso(time), id).changes > 0;
      if (updated) setMetadata(db, 'lastDeliveryAt', iso(time));
      prune(time);
      return updated;
    });
  }
  function failed(id, reason = 'delivery_failed') {
    if (!uuid(id)) return false;
    const time = clock(), at = iso(time);
    const safeReason = deliveryReasons.has(reason) ? reason : 'delivery_failed';
    return transaction(() => {
      const row = db.prepare("SELECT * FROM alert_outbox WHERE id=? AND status='pending' AND next_attempt_at<=?").get(id, at);
      if (!row) return false;
      const attempts = Math.min(8, row.attempts + 1), delay = Math.min(1800000, 30000 * 2 ** (attempts - 1));
      db.prepare('UPDATE alert_outbox SET attempts=?,status=?,next_attempt_at=?,last_error=? WHERE id=?')
        .run(attempts, attempts === 8 ? 'failed' : 'pending', iso(time + delay), safeReason, id);
      return true;
    });
  }
  return { observe, pending, delivered, failed, status, close() { if (!closed) { closed = true; db.close(); } } };
}

export function createAlertStateReader(file, { now = () => Date.now(), staleAfterMs = 90000 } = {}) {
  let db, signature;
  function close() { try { db?.close(); } catch { /* No private details leave the reader. */ } db = null; signature = null; }
  return {
    status() {
      if (!file) return emptyStatus('disabled');
      try {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.isSymbolicLink()) return emptyStatus('error', 'state_unavailable');
        const current = `${stat.dev}:${stat.ino}`;
        if (!db || current !== signature) {
          close(); db = new DatabaseSync(file, { readOnly: true });
          db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=100;'); signature = current;
        }
        return readStatus(db, now(), staleAfterMs);
      } catch (cause) {
        close(); return emptyStatus(cause?.code === 'ENOENT' ? 'unknown' : 'error', cause?.code === 'ENOENT' ? null : 'state_unavailable');
      }
    }, close,
  };
}
