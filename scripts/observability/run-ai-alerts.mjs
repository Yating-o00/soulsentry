#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { alertConfig, validateAlertPolicy } from '../../backend/src/lib/aiAlerts/config.js';
import { evaluateAlertRules } from '../../backend/src/lib/aiAlerts/rules.js';
import { createMonitorGateway } from '../../backend/src/lib/aiMonitorGateway.js';
import { parseMonitorQuery } from '../../backend/src/lib/aiMonitorQuery.js';

// Fixed loopback health target: policy files cannot select a host or an URL.
export async function probeAlertApplication(port, { fetchImpl = fetch, now = () => Date.now() } = {}) {
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
    // Bound the response even if a broken local handler returns an HTML stream.
    const reader = response.body?.getReader(); let body = '', bytes = 0;
    if (!reader) throw new Error('HEALTH_UNAVAILABLE');
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 16_384) throw new Error('HEALTH_UNAVAILABLE');
        body += new TextDecoder().decode(value, { stream: true });
      }
    } finally { await reader.cancel().catch(() => {}); }
    const result = JSON.parse(body);
    return { health: response.ok && result.ok === true ? 'ok' : 'unavailable', checkedAt: new Date(now()).toISOString() };
  } catch { return { health: 'unavailable', checkedAt: new Date(now()).toISOString() }; }
}

export async function runAlertCycle({ gateway, state, policy, probe, deliver, now = () => Date.now() }) {
  const time = now();
  const options = parseMonitorQuery({ since: new Date(time - policy.windowMs).toISOString(), until: new Date(time).toISOString() }, time);
  // An index read failure must not disable the independent application probe.
  const [indexed, checked] = await Promise.allSettled([gateway.view('overview', options, time), probe()]);
  const snapshot = indexed.status === 'fulfilled' ? indexed.value : { collection: { state: 'error' }, truncated: true };
  snapshot.window = options;
  snapshot.application = checked.status === 'fulfilled' ? checked.value : { health: 'unknown' };
  let evaluationError;
  // A collector heartbeat may advance while the asynchronous read/probe runs.
  // Compare freshness with completion time, keeping the requested window fixed.
  try { state.observe(evaluateAlertRules(snapshot, policy, now()), policy); }
  catch (error) { evaluationError = error; }
  for (const job of state.pending({ limit: 20 })) {
    try { await deliver(job); state.delivered(job.id); }
    catch (error) { state.failed(job.id, error?.code === 'no_admin_recipients' ? 'no_admin_recipients' : 'delivery_failed'); }
  }
  // A full outbox still needs to drain previously committed jobs.
  if (evaluationError) throw new Error('ALERT_EVALUATION_FAILED');
  return state.status();
}

export async function main(args = process.argv.slice(2), env = process.env) {
  if (args.includes('--help')) {
    console.log('Independent AI alert evaluator. Defaults disabled. AI_ALERTS_ENABLED=1 requires AI_MONITOR_DB_PATH and separate AI_ALERTS_STATE_PATH; DATABASE_URL is used only for current ADMIN in-app notifications. Optional --once. No email, SMS or external push.');
    return;
  }
  const config = alertConfig(env);
  if (!config) { console.log('AI alerts disabled.'); return; }
  if (args.some(arg => arg !== '--once') || args.length > 1) throw new Error('INVALID_ALERT_OPTION');
  const policy = validateAlertPolicy(config.policyFile ? JSON.parse(readFileSync(config.policyFile, 'utf8')) : {});
  // No SQLite/Prisma initialization, state creation or notification writes when disabled.
  const [{ createAlertState }, { deliverAdminAlert }, { prisma }] = await Promise.all([
    import('../../backend/src/lib/aiAlerts/state.js'), import('../../backend/src/lib/aiAlerts/notify.js'), import('../../backend/src/lib/prisma.js'),
  ]);
  const gateway = createMonitorGateway(config.indexFile);
  const state = createAlertState(config.stateFile);
  let stopped = false, wake;
  const stop = () => { stopped = true; wake?.(); };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
  try {
    do {
      try {
        await runAlertCycle({ gateway, state, policy, probe: () => probeAlertApplication(config.port), deliver: event => deliverAdminAlert(prisma, event) });
      } catch {
        console.error('AI alert evaluation failed; check private state/index configuration.');
        if (args.includes('--once')) throw new Error('ALERT_EVALUATION_FAILED');
      }
      if (args.includes('--once') || stopped) break;
      await new Promise(resolve => { const timer = setTimeout(resolve, policy.pollMs); wake = () => { clearTimeout(timer); resolve(); }; });
      wake = null;
    } while (!stopped);
  } finally {
    process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop);
    gateway.dispose(); state.close(); await prisma.$disconnect();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(() => { console.error('AI alerts failed; check private configuration.'); process.exitCode = 1; });
