#!/usr/bin/env node
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createMonitorWriter } from '../../backend/src/lib/aiMonitor/store.js';

const batchLimit = 500;
export function collectorConfig(env = process.env) {
  if (env.AI_MONITOR_ENABLED !== '1') return null;
  const retentionDays = Number(env.AI_MONITOR_RETENTION_DAYS);
  const maxBytes = Number(env.AI_MONITOR_MAX_BYTES);
  const service = env.AI_MONITOR_SERVICE || 'soulsentry-backend';
  if (!env.AI_MONITOR_DB_PATH || !Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 90
    || !Number.isInteger(maxBytes) || maxBytes < 1024 * 1024 || maxBytes > 1024 ** 3 || !/^[A-Za-z0-9][\w.-]{0,127}$/.test(service)) throw new Error('Explicit valid monitor path, retention, capacity and service configuration are required');
  return { file: env.AI_MONITOR_DB_PATH, retentionDays, maxBytes, service };
}

// Stream framing is bounded even when journal emits an unexpectedly large line.
export class BoundedLines {
  constructor({ onLine, onOversize, maxBytes = 65536 }) { this.onLine = onLine; this.onOversize = onOversize; this.maxBytes = maxBytes; this.pending = ''; this.discarding = false; }
  write(chunk) {
    const pieces = String(chunk).split('\n');
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i], complete = i < pieces.length - 1;
      if (!this.discarding) {
        if (Buffer.byteLength(this.pending) + Buffer.byteLength(piece) > this.maxBytes) { this.pending = ''; this.discarding = true; this.onOversize(); }
        else this.pending += piece;
      }
      if (complete) {
        if (!this.discarding && this.pending) this.onLine(this.pending);
        this.pending = ''; this.discarding = false;
      }
    }
  }
  end() { if (!this.discarding && this.pending) this.onLine(this.pending); this.pending = ''; }
}

const journalCursor = value => typeof value === 'string' && /^[\w:;=./+-]{1,4096}$/.test(value);
const deniedJournal = text => /not seeing messages from other users|insufficient permissions|permission denied/i.test(text);
function journalMetadata({ service, cursor, timeoutMs, spawnImpl }) {
  return new Promise((resolve, reject) => {
    const args = ['--system', '--no-pager', '-o', 'json', '--all', '--output-fields=_BOOT_ID'];
    if (cursor) args.push('-u', service, '--cursor', cursor, '--lines=+1');
    else args.push('--lines=1');
    const child = spawnImpl('journalctl', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let found = null, count = 0, invalid = false, stderr = '', settled = false;
    const frame = new BoundedLines({
      onLine: line => {
        count++;
        try { const value = JSON.parse(line); if (journalCursor(value.__CURSOR)) found = value.__CURSOR; else invalid = true; }
        catch { invalid = true; }
      },
      onOversize: () => { invalid = true; },
    });
    child.stdout.setEncoding('utf8'); child.stdout.on('data', chunk => frame.write(chunk));
    child.stderr.setEncoding('utf8'); child.stderr.on('data', chunk => { if (stderr.length < 4096) stderr += chunk.slice(0, 4096 - stderr.length); });
    const timer = setTimeout(() => { child.kill('SIGTERM'); finish(new Error('journal_timeout')); }, timeoutMs);
    function finish(error) {
      if (settled) return;
      settled = true; clearTimeout(timer);
      if (error) reject(error); else resolve(found);
    }
    child.once('error', () => finish(new Error('journal_unavailable')));
    child.once('close', code => {
      frame.end();
      if (deniedJournal(stderr)) finish(new Error('journal_unavailable'));
      else if (code !== 0 || invalid || count !== 1 || !found || (cursor && found !== cursor)) finish(new Error(cursor ? 'cursor_expired' : 'journal_unavailable'));
      else finish();
    });
  });
}

function journalSince(value) {
  if (typeof value !== 'string' || value.length > 40 || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('journal_since');
  // Epoch syntax works across supported systemd versions; ISO T/Z parsing does
  // not. Keep time validation separate from argument construction.
  return `@${Date.parse(value) / 1000}`;
}

export async function journalBatch({ service, cursor, since, limit = batchLimit, timeoutMs = 12000, spawnImpl = spawn }) {
  if (!Number.isInteger(limit) || limit < 1 || limit > batchLimit) throw new Error('journal_batch_limit');
  if (cursor) {
    if (!journalCursor(cursor)) throw new Error('cursor_expired');
    // --after-cursor may succeed after vacuuming while seeking to a nearby
    // survivor. Verify the saved anchor itself before trusting incremental read.
    await journalMetadata({ service, cursor, timeoutMs, spawnImpl });
  }
  const portableSince = cursor ? null : journalSince(since);
  const batch = await new Promise((resolve, reject) => {
    const args = ['--system', '-u', service, '--no-pager', '-o', 'json', '--all', '--show-cursor', '--output-fields=MESSAGE,_BOOT_ID', `--lines=+${limit}`];
    if (cursor) args.push('--after-cursor', cursor);
    else args.push('--since', portableSince);
    const child = spawnImpl('journalctl', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const lines = []; let stderr = '', overflow = false, invalid = false, observed = 0, settled = false, batchCursor = null;
    const frame = new BoundedLines({
      onLine: line => {
        const footer = line.match(/^-- cursor: ([\w:;=./+-]{1,4096})$/);
        if (footer) { batchCursor = footer[1]; return; }
        try { if (!journalCursor(JSON.parse(line).__CURSOR)) { invalid = true; return; } }
        catch { invalid = true; return; }
        observed++; if (lines.length < limit) lines.push(line);
      },
      onOversize: () => { overflow = true; observed++; },
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => frame.write(chunk));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { if (stderr.length < 4096) stderr += chunk.slice(0, 4096 - stderr.length); });
    const timeout = setTimeout(() => { child.kill('SIGTERM'); finish(new Error('journal_timeout')); }, timeoutMs);
    function finish(error, result) {
      if (settled) return;
      settled = true; clearTimeout(timeout);
      if (error) reject(error); else resolve(result);
    }
    child.once('error', () => finish(new Error('journal_unavailable')));
    child.once('close', code => {
      frame.end();
      if (deniedJournal(stderr) || invalid || (overflow && !batchCursor)) finish(new Error('journal_unavailable'));
      else if (code === 0) finish(null, { lines, overflow, cursor: batchCursor, backlog: observed >= limit });
      else finish(new Error(cursor && /cursor|seek|not found|invalid/i.test(stderr) ? 'cursor_expired' : 'journal_unavailable'));
    });
  });
  // Quiet JSON output can hide partial-access hints. An idle unit counts as
  // healthy only with positive proof that a system journal entry is readable.
  if (!batch.lines.length && !batch.overflow) await journalMetadata({ timeoutMs, spawnImpl });
  // Vacuuming between the precheck and --after-cursor can invalidate that seek
  // without making journalctl fail. Discard the batch and replay on this race.
  if (cursor) await journalMetadata({ service, cursor, timeoutMs, spawnImpl });
  return batch;
}

export async function collectOnce(writer, config, { read = journalBatch, now = () => Date.now() } = {}) {
  const checkpoint = writer.checkpoint();
  const since = new Date(now() - config.retentionDays * 86400000).toISOString();
  let batch, recoveredCursor = false;
  try {
    batch = await read({ service: config.service, cursor: checkpoint.cursor, since });
  } catch (error) {
    if (error.message !== 'cursor_expired') { writer.heartbeat({ state: 'error', issue: 'source_error' }); return { state: 'error' }; }
    writer.gap('cursor_expired', { since: checkpoint.lastHeartbeatAt, until: new Date(now()).toISOString() });
    try { batch = await read({ service: config.service, cursor: null, since }); }
    catch { writer.heartbeat({ state: 'error', issue: 'source_error' }); return { state: 'error' }; }
    recoveredCursor = true;
  }
  if (typeof batch?.backlog !== 'boolean') {
    writer.heartbeat({ state: 'error', issue: 'source_error' });
    return { state: 'error' };
  }
  if (batch.overflow) writer.gap('oversize_event');
  writer.prune();
  const clearCursor = recoveredCursor && batch.lines.length === 0 && !journalCursor(batch.cursor);
  const result = writer.ingestBatch(batch.lines, { cursor: batch.cursor, backlog: batch.backlog, clearCursor });
  return { ...result, state: batch.backlog ? 'catching_up' : 'healthy', backlog: batch.backlog };
}

export async function collectLoop(writer, config, { once = false, shouldStop = () => false,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)), ...options } = {}) {
  let result;
  while (!shouldStop()) {
    result = await collectOnce(writer, config, options);
    if (once || shouldStop()) return result;
    // A bounded prefix is not evidence of reaching the journal tail. Drain it
    // without the idle polling delay and check termination after every batch.
    if (result.backlog !== true) await wait(5000);
  }
  return result;
}

async function ingestFile(writer, file) {
  const stream = file ? fs.createReadStream(file) : process.stdin;
  stream.setEncoding('utf8');
  let entries = [];
  const flush = () => { if (entries.length) { writer.prune(); writer.ingestBatch(entries, { backlog: true }); entries = []; } };
  const frame = new BoundedLines({ onLine: line => { entries.push(line); if (entries.length === batchLimit) flush(); }, onOversize: () => writer.gap('oversize_event') });
  for await (const chunk of stream) frame.write(chunk);
  frame.end(); flush(); writer.ingestBatch([], { backlog: false }); writer.prune();
}

export async function main(args = process.argv.slice(2), env = process.env) {
  if (args.includes('--help')) {
    console.log('AI_MONITOR_ENABLED=1 AI_MONITOR_DB_PATH=/private/monitor.sqlite AI_MONITOR_RETENTION_DAYS=<1..90> AI_MONITOR_MAX_BYTES=<capacity> node scripts/observability/collect-ai-monitor.mjs [--once | --file PATH | --stdin]\nIndependent metadata collector; never invoke from a page request. No configuration means disabled.');
    return;
  }
  const config = collectorConfig(env);
  if (!config) { console.log('AI monitor collector disabled; explicit operator configuration required.'); return; }
  const allowed = new Set(['--once', '--file', '--stdin']);
  for (let i = 0; i < args.length; i++) { if (!allowed.has(args[i])) throw new Error('Invalid collector option'); if (args[i] === '--file' && !args[++i]) throw new Error('Missing input file'); }
  if (args.includes('--file') && args.includes('--stdin')) throw new Error('Choose one input source');
  const writer = createMonitorWriter(config.file, config);
  let stopped = false;
  process.once('SIGINT', () => { stopped = true; });
  process.once('SIGTERM', () => { stopped = true; });
  try {
    if (args.includes('--file') || args.includes('--stdin')) { await ingestFile(writer, args.includes('--file') ? args[args.indexOf('--file') + 1] : null); return; }
    return await collectLoop(writer, config, { once: args.includes('--once'), shouldStop: () => stopped });
  } finally { writer.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(() => { console.error('AI monitor collection failed; check private configuration and journal access.'); process.exitCode = 1; });
