import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { observeDeployment, retryDeploymentSyncs } from './observe.mjs';
import { atomicJson, readJson, reconcile } from './records.mjs';

const identity = { deploymentId: 'prod-20261128T120000Z-abcdef0-test', commitSha: 'a'.repeat(40), builtAt: '2026-11-28T12:00:00.000Z' };
const github = { DEPLOY_GITHUB_REPOSITORY: 'owner/repo', DEPLOY_GITHUB_TOKEN: 'test-token' };

function fixture(t) {
  const records = fs.mkdtempSync(path.join(os.tmpdir(), 'deployment-observer-'));
  t.after(() => fs.rmSync(records, { recursive: true, force: true }));
  const dir = path.join(records, identity.deploymentId);
  const manifest = path.join(dir, 'manifest.json');
  const run = ({ publicBackend = identity, frontend = identity, health = true, env = {} } = {}) => observeDeployment({
    records, backendPort: '3000', publicHealth: 'https://fixture.invalid/api/health', env,
    fetchImpl: async (url) => Response.json(url.pathname === '/api/health' ? { ok: health }
      : url.pathname === '/release-identity.json' ? frontend
        : url.hostname === '127.0.0.1' ? identity : publicBackend),
  });
  return { records, dir, manifest, run };
}

test('a healthy release deployed outside the wrapper is observed once, with the deployment times left unknown', async t => {
  const { records, dir, manifest, run } = fixture(t);
  const result = await run();
  assert.equal(result.state, 'observed');
  assert.equal(result.githubConfigured, false);
  assert.equal(result.deploymentId, identity.deploymentId);
  const record = readJson(manifest);
  assert.equal(record.recordSource, 'observed');
  assert.equal(record.status, 'observed');
  assert.equal(record.startedAt, null);
  assert.equal(record.finishedAt, null);
  assert.equal(record.observedAt, result.observedAt);
  assert.equal((await run()).state, 'recorded');
  assert.equal(fs.readFileSync(path.join(dir, 'events.jsonl'), 'utf8').trim().split('\n').length, 1);
  assert.deepEqual(reconcile(records), []);
});

test('a legacy endpoint, mixed rollout or unhealthy process produces a coverage gap without a deployment record', async t => {
  const { records, dir, run } = fixture(t);
  for (const options of [{ publicBackend: null }, { frontend: { ...identity, commitSha: 'b'.repeat(40) } }, { health: false }]) {
    const coverage = await run(options);
    assert.equal(coverage.state, 'unverified');
    assert.equal(fs.existsSync(dir), false);
    assert.deepEqual(readJson(path.join(records, 'coverage.json')), coverage);
    assert.equal(coverage.deploymentId, undefined);
  }
});

test('the canonical deployment record wins even if it is still running', async t => {
  const { dir, manifest, run } = fixture(t);
  fs.mkdirSync(dir);
  const running = { ...identity, status: 'running', phase: 'verify' };
  atomicJson(manifest, running);
  assert.equal((await run()).state, 'recorded');
  assert.deepEqual(readJson(manifest), running);
  atomicJson(manifest, { ...running, commitSha: 'b'.repeat(40) });
  assert.equal((await run()).state, 'record_conflict');
});

test('a later sync configuration retries existing records and publishes a metadata-only observed summary', async t => {
  const { records, manifest, run } = fixture(t);
  await run();
  assert.equal(readJson(manifest).githubSync, 'disabled');
  assert.equal((await run({ env: github })).githubConfigured, true);
  assert.deepEqual(await retryDeploymentSyncs(records, { env: {} }), { attempted: 0, synced: 0 });
  assert.deepEqual(await retryDeploymentSyncs(records, {
    env: github, fetchImpl: async () => new Response('', { status: 503 }),
  }), { attempted: 1, synced: 0 });
  assert.equal(readJson(manifest).githubSync, 'pending');
  assert.ok(readJson(manifest).githubLastAttemptAt);
  const posts = [];
  assert.deepEqual(await retryDeploymentSyncs(records, {
    env: github, fetchImpl: async (url, options) => {
      if (options.method === 'GET') return Response.json([]);
      posts.push(JSON.parse(options.body));
      return Response.json({ id: 21 });
    },
  }), { attempted: 1, synced: 1 });
  assert.equal(posts[0].payload.recordSource, 'observed');
  assert.equal(posts[0].payload.status, 'observed');
  assert.equal(posts[0].payload.startedAt, null);
  assert.equal(posts[1].state, 'success');
  assert.match(posts[1].description, /observed/);
  assert.doesNotMatch(JSON.stringify(posts), /test-token|fixture.invalid|deployment-observer-/);
  assert.equal(readJson(manifest).githubSync, 'synced');
});
