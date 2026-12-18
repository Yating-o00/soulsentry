import path from 'node:path';
import { RECOMMENDED_POLICY } from './rules.js';

const ranges = {
  windowMs: [60_000, 3_600_000], pollMs: [10_000, 60_000],
  modelMinSamples: [1, 100_000], modelErrorRate: [0.01, 1],
  businessMinSamples: [1, 100_000], businessFailureRate: [0.01, 1],
  collectionStaleMs: [30_000, 600_000], consecutiveFailures: [1, 20],
  consecutiveRecoveries: [1, 20], cooldownMs: [60_000, 86_400_000],
};
export function validateAlertPolicy(input = {}) {
  if (!input || Array.isArray(input) || typeof input !== 'object' || Object.keys(input).some(k => !Object.hasOwn(ranges, k))) throw new Error('INVALID_ALERT_POLICY');
  const result = { ...RECOMMENDED_POLICY, ...input };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const value = result[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max
      || (!key.endsWith('Rate') && !Number.isInteger(value))) throw new Error('INVALID_ALERT_POLICY');
  }
  if (result.pollMs > result.windowMs || result.cooldownMs < result.pollMs) throw new Error('INVALID_ALERT_POLICY');
  return Object.freeze(result);
}
export function alertConfig(env = process.env) {
  if (env.AI_ALERTS_ENABLED !== '1') return null;
  const indexFile = env.AI_MONITOR_DB_PATH;
  const stateFile = env.AI_ALERTS_STATE_PATH;
  const businessFile = typeof env.DATABASE_URL === 'string' && env.DATABASE_URL.startsWith('file:') ? env.DATABASE_URL.slice(5) : null;
  const port = Number(env.AI_ALERTS_HEALTH_PORT || 3001);
  if (!indexFile || !stateFile || !path.isAbsolute(indexFile) || !path.isAbsolute(stateFile)
    || !businessFile || !path.isAbsolute(businessFile) || businessFile.includes('?')
    || new Set([indexFile, stateFile, businessFile].map(file => path.resolve(file))).size !== 3 || !Number.isInteger(port) || port < 1 || port > 65535
    || (env.AI_ALERTS_POLICY_PATH && !path.isAbsolute(env.AI_ALERTS_POLICY_PATH))) throw new Error('INVALID_ALERT_CONFIG');
  return { indexFile, stateFile, port, policyFile: env.AI_ALERTS_POLICY_PATH || null };
}
