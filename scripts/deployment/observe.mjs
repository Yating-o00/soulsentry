#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { safeIdentity } from '../observability/current-state.mjs';
import { appendEvent, atomicJson, deploymentFinished, now, readJson } from './records.mjs';
import { syncGithub } from './github.mjs';

const productionId = /^prod-\d{8}T\d{6}Z-[a-zA-Z0-9-]{7,80}$/;

async function jsonAt(fetchImpl, url) {
  try {
    const response = await fetchImpl(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export async function observeDeployment({ records, publicHealth, backendPort, env = process.env, fetchImpl = fetch }) {
  if (!/^\d{1,5}$/.test(String(backendPort)) || Number(backendPort) < 1 || Number(backendPort) > 65535) throw new Error('Expected a loopback backend port');
  const local = new URL(`http://127.0.0.1:${backendPort}`);
  const publicUrl = new URL(publicHealth);
  if (publicUrl.protocol !== 'https:' || publicUrl.username || publicUrl.password) throw new Error('Expected a public HTTPS health URL');
  const publicBase = new URL(publicUrl.origin);
  const [localHealth, health, localBackend, publicBackend, frontend] = await Promise.all([
    jsonAt(fetchImpl, new URL('/api/health', local)), jsonAt(fetchImpl, publicUrl),
    jsonAt(fetchImpl, new URL('/api/version', local)), jsonAt(fetchImpl, new URL('/api/version', publicBase)),
    jsonAt(fetchImpl, new URL('/release-identity.json', publicBase)),
  ]);
  const identity = safeIdentity(localBackend);
  const hasIdentity = productionId.test(identity.deploymentId || '') && Boolean(identity.commitSha && identity.builtAt);
  const matches = (candidate) => {
    const version = safeIdentity(candidate);
    return hasIdentity && Object.keys(identity).every(key => identity[key] === version[key]);
  };
  const checks = {
    local: localHealth?.ok === true, public: health?.ok === true,
    version: matches(publicBackend), frontend: matches(frontend),
  };
  const observedAt = now();
  fs.mkdirSync(records, { recursive: true, mode: 0o700 });
  const coverage = { observedAt, state: 'unverified', health: checks,
    githubConfigured: Boolean(env.DEPLOY_GITHUB_REPOSITORY && env.DEPLOY_GITHUB_TOKEN) };
  if (Object.values(checks).every(Boolean)) {
    const dir = path.join(records, identity.deploymentId);
    const file = path.join(dir, 'manifest.json');
    let created = false;
    try {
      fs.mkdirSync(dir, { mode: 0o700 });
      created = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    if (created) {
      atomicJson(file, {
        schemaVersion: 1, ...identity, recordSource: 'observed', observedAt,
        startedAt: null, finishedAt: null, status: 'observed', phase: 'runtime_verification',
        health: checks, rollbackStatus: 'unknown', githubSync: env.DEPLOY_GITHUB_REPOSITORY ? 'pending' : 'disabled',
      });
      appendEvent(dir, { phase: 'runtime_verification', status: 'observed' });
      coverage.state = 'observed';
    } else {
      try {
        const existing = readJson(file);
        coverage.state = existing.commitSha === identity.commitSha ? 'recorded' : 'record_conflict';
      } catch {
        coverage.state = 'record_unavailable';
      }
    }
    coverage.deploymentId = identity.deploymentId;
    coverage.commitSha = identity.commitSha;
  }
  atomicJson(path.join(records, 'coverage.json'), coverage);
  return coverage;
}

export async function retryDeploymentSyncs(records, { env = process.env, fetchImpl = fetch } = {}) {
  if (!env.DEPLOY_GITHUB_REPOSITORY || !env.DEPLOY_GITHUB_TOKEN) return { attempted: 0, synced: 0 };
  const candidates = fs.readdirSync(records, { withFileTypes: true }).flatMap(entry => {
    if (!entry.isDirectory() || !productionId.test(entry.name)) return [];
    const dir = path.join(records, entry.name);
    try {
      const m = readJson(path.join(dir, 'manifest.json'));
      if (deploymentFinished(m) && m.githubSync !== 'synced' && /^[a-f0-9]{40}$/.test(m.commitSha || '')) {
        return [{ dir, lastAttempt: Date.parse(m.githubLastAttemptAt) || 0 }];
      }
    } catch { /* Leave unreadable records available for inspection. */ }
    return [];
  }).sort((a, b) => a.lastAttempt - b.lastAttempt).slice(0, 3);
  const results = await Promise.allSettled(candidates.map(({ dir }) => syncGithub(dir, { env, fetchImpl })));
  return { attempted: candidates.length, synced: results.filter(result => result.status === 'fulfilled' && result.value).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const shared = process.env.SHARED_DIR || path.join(process.env.APP_ROOT || '/opt/soulsentry', 'shared');
  const records = path.join(shared, 'deployments');
  const coverage = await observeDeployment({ records, publicHealth: process.env.PUBLIC_HEALTH_URL || 'https://www.xinzhan-soulsentry.cn/api/health',
    backendPort: process.env.BACKEND_PORT || '3000' });
  if (process.argv.includes('--retry-github')) coverage.github = await retryDeploymentSyncs(records);
  console.log(JSON.stringify(coverage));
}
