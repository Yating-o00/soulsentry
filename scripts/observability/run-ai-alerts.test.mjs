import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alertConfig, validateAlertPolicy } from '../../backend/src/lib/aiAlerts/config.js';
import { runAlertCycle, probeAlertApplication } from './run-ai-alerts.mjs';

test('disabled alerts neither initialize SQLite nor access a business database', () => {
  const result = spawnSync(process.execPath, ['scripts/observability/run-ai-alerts.mjs'], {
    env: { ...process.env, AI_ALERTS_ENABLED: '0', DATABASE_URL: '', AI_ALERTS_STATE_PATH: '/not/writable/state.sqlite' }, encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /disabled/);
  assert.doesNotMatch(result.stderr, /SQLite|Prisma|not\/writable/);
});
test('alert enablement validates private distinct paths and bounded numerical policy', () => {
  const env = { AI_ALERTS_ENABLED: '1', AI_MONITOR_DB_PATH: '/private/index.sqlite', AI_ALERTS_STATE_PATH: '/private/alerts.sqlite', DATABASE_URL: 'file:/private/business.sqlite' };
  assert.equal(alertConfig(env).port, 3001);
  for (const values of [{ AI_ALERTS_STATE_PATH: env.AI_MONITOR_DB_PATH }, { DATABASE_URL: 'file:relative.sqlite' }, { AI_ALERTS_HEALTH_PORT: 'https://external.invalid' }, { AI_ALERTS_POLICY_PATH: './policy.json' }]) assert.throws(() => alertConfig({ ...env, ...values }), /INVALID_ALERT_CONFIG/);
  assert.equal(validateAlertPolicy().modelErrorRate, 0.5);
  for (const policy of [{ modelErrorRate: 0 }, { modelMinSamples: 0 }, { pollMs: 1 }, { url: 'private' }, { windowMs: NaN }, { cooldownMs: Infinity }, []]) assert.throws(() => validateAlertPolicy(policy), /INVALID_ALERT_POLICY/);
});
test('application probe uses fixed loopback, rejects redirects, invalid and oversized replies', async () => {
  let seen;
  const ok = await probeAlertApplication(3041, { fetchImpl: async (...args) => { seen = args; return new Response('{"ok":true}'); } });
  assert.equal(ok.health, 'ok'); assert.equal(seen[0], 'http://127.0.0.1:3041/api/health'); assert.equal(seen[1].redirect, 'error');
  for (const response of [new Response('{"ok":false}'), new Response('not json'), new Response('x'.repeat(20_000)), new Response('{"ok":true}', { status: 503 })]) {
    assert.equal((await probeAlertApplication(3041, { fetchImpl: async () => response })).health, 'unavailable');
  }
  assert.equal((await probeAlertApplication(3041, { fetchImpl: async () => { throw new Error('PRIVATE_SENTINEL'); } })).health, 'unavailable');
});
test('independent cycles evaluate source failure and application health without any page or ADMIN token', async () => {
  let observations;
  const done = [], failed = [], delivered = [];
  const jobs = [{ id: 'first' }, { id: 'second' }];
  const state = { observe(value) { observations = value; }, pending: () => jobs, delivered: id => done.push(id), failed: id => failed.push(id), status: () => ({ state: 'healthy' }) };
  const result = await runAlertCycle({ gateway: { view: async () => { throw new Error('PRIVATE_SENTINEL'); } }, state,
    policy: validateAlertPolicy(), probe: async () => ({ health: 'ok' }), deliver: async event => { delivered.push(event.id); if (event.id === 'first') throw new Error('PRIVATE_DB_SECRET'); } });
  assert.equal(result.state, 'healthy');
  assert.equal(observations.find(r => r.key === 'collection_unavailable').signal, 'firing');
  assert.equal(observations.find(r => r.key === 'application_unavailable').signal, 'clear');
  assert.equal(observations.find(r => r.key === 'model_kimi').signal, 'unknown');
  assert.deepEqual(failed, ['first']); assert.deepEqual(done, ['second']); assert.deepEqual(delivered, ['first', 'second']);
  assert.doesNotMatch(JSON.stringify(observations), /PRIVATE_/);
});
test('an evaluation capacity failure still drains the already committed outbox', async () => {
  const delivered = [];
  await assert.rejects(runAlertCycle({ gateway: { view: async () => ({}) }, policy: validateAlertPolicy(), probe: async () => ({ health: 'ok' }),
    state: { observe() { throw new Error('ALERT_OUTBOX_FULL'); }, pending: () => [{ id: 'old-job' }], delivered: id => delivered.push(id), failed() { throw new Error('unexpected'); } }, deliver: async () => {} }), /ALERT_EVALUATION_FAILED/);
  assert.deepEqual(delivered, ['old-job']);
});
test('a heartbeat arriving during an asynchronous read is fresh at evaluation completion', async () => {
  const start = Date.now(); let time = start, observations;
  await runAlertCycle({ gateway: { async view() {
    time += 20;
    return { window: {}, truncated: false, coverage: {}, collection: { state: 'healthy', backlog: false, lastHeartbeatAt: new Date(time).toISOString(), gaps: [] }, totals: {} };
  } }, state: { observe(value) { observations = value; }, pending: () => [], status: () => ({}) },
    policy: validateAlertPolicy(), probe: async () => ({ health: 'ok' }), deliver: async () => {}, now: () => time });
  assert.equal(observations.find(rule => rule.key === 'collection_unavailable').signal, 'clear');
});

test('real index -> durable evaluation -> current ADMIN notification works without a page and survives restart', async () => {
  const [{ DatabaseSync }, { PrismaClient }, { createMonitorWriter }, { createMonitorGateway }, { createAlertState }, { deliverAdminAlert }] = await Promise.all([
    import('node:sqlite'), import('../../backend/node_modules/@prisma/client/default.js'),
    import('../../backend/src/lib/aiMonitor/store.js'), import('../../backend/src/lib/aiMonitorGateway.js'),
    import('../../backend/src/lib/aiAlerts/state.js'), import('../../backend/src/lib/aiAlerts/notify.js'),
  ]);
  const directory = mkdtempSync(path.join(tmpdir(), 'alert-cycle-integration-'));
  const backend = fileURLToPath(new URL('../../backend/', import.meta.url));
  const business = path.join(directory, 'business.sqlite');
  const schema = execFileSync(process.execPath, [path.join(backend, 'node_modules/prisma/build/index.js'), 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { cwd: backend, env: { ...process.env, DATABASE_URL: 'file:' + business }, encoding: 'utf8' });
  const database = new DatabaseSync(business); database.exec(schema); database.close();
  const prisma = new PrismaClient({ datasourceUrl: 'file:' + business });
  let clock = Date.now() - 600_000;
  const writer = createMonitorWriter(path.join(directory, 'index.sqlite'), { retentionDays: 7, maxBytes: 4 * 1024 * 1024, now: () => clock });
  clock += 600_000;
  const events = [];
  for (let i = 0; i < 10; i++) {
    const base = { schemaVersion: 3, deploymentId: 'local-alert-test', commitSha: 'a'.repeat(40), requestId: `request-${i}`, kind: 'http', route: '/api/companion/messages', timestamp: new Date(clock - 10_000).toISOString() };
    events.push({ ...base, tag: 'chatAi', event: 'request_started' },
      { ...base, tag: 'aiAttempt', event: 'started', attemptId: `attempt-${i}`, callId: `call-${i}`, provider: 'kimi', model: 'kimi-chat', outcome: 'pending' },
      { ...base, timestamp: new Date(clock - 9000).toISOString(), tag: 'aiAttempt', event: 'completed', attemptId: `attempt-${i}`, callId: `call-${i}`, provider: 'kimi', model: 'kimi-chat', outcome: 'error', reason: 'timeout', elapsedMs: 1000 },
      { ...base, timestamp: new Date(clock - 8000).toISOString(), tag: 'chatAi', event: 'request_completed', businessSuccess: false, source: 'fallback', outcome: 'failure', elapsedMs: 2000, attemptIds: [`attempt-${i}`] });
  }
  writer.ingestBatch(events.map((event, i) => JSON.stringify({ __CURSOR: `local-cursor-${i}`, MESSAGE: `[${event.tag}] ${JSON.stringify(event)}` })));
  writer.heartbeat();
  const stateFile = path.join(directory, 'state.sqlite');
  let state = createAlertState(stateFile, { now: () => clock });
  const gateway = createMonitorGateway(path.join(directory, 'index.sqlite'), { alertFile: stateFile });
  const policy = validateAlertPolicy();
  const cycle = () => runAlertCycle({ gateway, state, policy, probe: async () => ({ health: 'ok' }), deliver: event => deliverAdminAlert(prisma, event), now: () => clock });
  try {
    await prisma.user.createMany({ data: [{ id: 'test-admin', role: 'ADMIN' }, { id: 'test-user', role: 'USER' }] });
    await cycle(); assert.equal(await prisma.notification.count(), 0);
    clock += policy.pollMs;
    await cycle();
    let rows = await prisma.notification.findMany();
    assert.equal(rows.length, 2); assert.ok(rows.every(row => row.userId === 'test-admin' && row.channel === 'ai_monitor'));
    state.close(); state = createAlertState(stateFile, { now: () => clock });
    await cycle(); assert.equal(await prisma.notification.count(), 2);
    assert.equal(state.status().counts.delivered, 2);
    const status = await gateway.view('status', {}, clock);
    assert.equal(status.alerts.counts.delivered, 2);
    assert.ok(status.alerts.rules.find(rule => rule.key === 'model_kimi').incidentId);
    assert.doesNotMatch(JSON.stringify(status.alerts), /test-admin|test-user|local-cursor/);
  } finally { gateway.dispose(); state.close(); writer.close(); await prisma.$disconnect(); rmSync(directory, { recursive: true, force: true }); }
});
