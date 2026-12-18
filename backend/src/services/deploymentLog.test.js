import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  buildDeploymentOverview,
  collectCommits,
  parseReleaseName,
  readLegacyReleases,
  resolveCommit,
  summarizeDeployments,
} from "./deploymentLog.js";

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deployment-log-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeManifest(recordsDir, id, manifest) {
  const dir = path.join(recordsDir, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify({ schemaVersion: 1, deploymentId: id, ...manifest }, null, 2)
  );
}

function isoOffset(hoursAgo, seconds = 0) {
  return new Date(Date.now() - hoursAgo * 3600000 + seconds * 1000).toISOString();
}

function makeRepo(t) {
  const repo = path.join(tempDir(t), "repo");
  fs.mkdirSync(repo, { recursive: true });
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  fs.writeFileSync(path.join(repo, "app.txt"), "one");
  git("add", ".");
  git("commit", "-qm", "feat: first release");
  const first = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(repo, "app.txt"), "two");
  git("add", ".");
  git("commit", "-qm", "fix: second release");
  const second = git("rev-parse", "HEAD");
  return { repo, first, second };
}

test("解析旧脚本与新编排的 release 目录名", () => {
  assert.deepEqual(parseReleaseName("release-109fc0f2-20261129-144910"), {
    commitSha: "109fc0f2",
    deployedAt: "2026-11-29T14:49:10+08:00",
    legacy: true,
  });
  assert.deepEqual(parseReleaseName("release-prod-20261129T080748Z-b5bd587-248e9466"), {
    commitSha: "b5bd587",
    deployedAt: "2026-11-29T08:07:48Z",
    legacy: false,
  });
  assert.equal(parseReleaseName("not-a-release"), null);
});

test("汇总部署次数、成功率、平均耗时与失败阶段", () => {
  const manifests = [
    {
      deploymentId: "d-success-1",
      status: "success",
      startedAt: isoOffset(1),
      finishedAt: isoOffset(1, 30),
    },
    {
      deploymentId: "d-failed",
      status: "failed",
      startedAt: isoOffset(2),
      finishedAt: isoOffset(2, 10),
      failurePhase: "verify",
    },
    {
      deploymentId: "d-interrupted",
      status: "interrupted",
      startedAt: isoOffset(3),
      finishedAt: isoOffset(3, 5),
    },
    {
      deploymentId: "d-running",
      status: "running",
      startedAt: isoOffset(4),
      finishedAt: null,
    },
    {
      deploymentId: "d-success-2",
      status: "success",
      startedAt: isoOffset(26),
      finishedAt: isoOffset(26, 60),
    },
  ];
  const { stats } = summarizeDeployments(manifests);
  assert.equal(stats.total, 5);
  assert.equal(stats.success, 2);
  assert.equal(stats.failed, 1);
  assert.equal(stats.interrupted, 1);
  assert.equal(stats.running, 1);
  assert.equal(stats.problems, 2);
  assert.equal(stats.success_rate, 50);
  assert.equal(stats.avg_duration_sec, 45);
  assert.equal(stats.median_duration_sec, 45);
  assert.equal(stats.avg_all_duration_sec, 26.3);
  assert.equal(stats.recent_7d, 5);
  assert.equal(stats.recent_30d, 5);
  assert.deepEqual(stats.failure_phases, [{ phase: "verify", count: 1 }]);
});

test("旧 release 目录会作为历史版本展示，已知的编排记录不会重复出现", (t) => {
  const releasesDir = tempDir(t);
  fs.mkdirSync(path.join(releasesDir, "release-109fc0f2-20261129-144910"));
  fs.mkdirSync(path.join(releasesDir, "release-fffffff-20261001-120000"));
  fs.mkdirSync(path.join(releasesDir, "release-prod-20261129T080748Z-b5bd587-248e9466"));
  const legacy = readLegacyReleases(
    releasesDir,
    new Set(["release-prod-20261129T080748Z-b5bd587-248e9466"]),
    "release-prod-20261129T080748Z-b5bd587-248e9466",
    null
  );
  assert.deepEqual(legacy.map((item) => item.name), [
    "release-109fc0f2-20261129-144910",
    "release-fffffff-20261001-120000",
  ]);
  assert.equal(legacy[0].short_sha, "109fc0f");
  assert.equal(legacy[0].legacy, true);
  assert.equal(legacy[0].commit, null);
});

test("能从 Git 仓库提取两次发布之间的提交", (t) => {
  const { repo, first, second } = makeRepo(t);
  const commits = collectCommits(repo, first, second);
  assert.equal(commits.length, 1);
  assert.equal(commits[0].sha, second);
  assert.equal(commits[0].subject, "fix: second release");
  assert.equal(resolveCommit(repo, first).subject, "feat: first release");
  assert.deepEqual(collectCommits(repo, second, second), []);
});

test("tail 模式优先返回范围内最新的提交", (t) => {
  const { repo, first } = makeRepo(t);
  fs.writeFileSync(path.join(repo, "app.txt"), "three");
  execFileSync("git", ["-C", repo, "add", "."], { encoding: "utf8" });
  execFileSync("git", ["-C", repo, "commit", "-qm", "fix: third release"], { encoding: "utf8" });
  const third = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();

  assert.deepEqual(
    collectCommits(repo, first, third).map((commit) => commit.subject),
    ["fix: second release", "fix: third release"]
  );
  assert.deepEqual(
    collectCommits(repo, first, third, { tail: true }).map((commit) => commit.subject),
    ["fix: third release", "fix: second release"]
  );
});

test("上线日志只返回 release 名、提交内容和统计，不泄露完整路径或日志", (t) => {
  const root = tempDir(t);
  const { repo, first, second } = makeRepo(t);
  const recordsDir = path.join(root, "shared", "deployments");
  const releasesDir = path.join(root, "releases");
  const currentTarget = path.join(releasesDir, "release-prod-20261129T080748Z-b5bd587-248e9466");
  const legacyName = `release-${first.slice(0, 7)}-20261109-120000`;
  fs.mkdirSync(currentTarget, { recursive: true });
  fs.mkdirSync(path.join(releasesDir, legacyName), { recursive: true });
  const currentLink = path.join(root, "current");
  fs.symlinkSync(currentTarget, currentLink, "dir");

  writeManifest(recordsDir, "prod-20261129T071533Z-bff5876-47e452c3", {
    commitSha: first,
    status: "success",
    startedAt: isoOffset(2),
    finishedAt: isoOffset(2, 30),
    previousRelease: "/opt/soulsentry/releases/release-109fc0f2-20261129-144910",
    targetRelease: "/opt/soulsentry/releases/release-prod-20261129T071533Z-bff5876-47e452c3",
    health: { local: true, public: true, version: true, frontend: true },
  });
  writeManifest(recordsDir, "prod-20261129T080748Z-b5bd587-248e9466", {
    commitSha: second,
    status: "success",
    startedAt: isoOffset(1),
    finishedAt: isoOffset(1, 20),
    previousIdentity: { commitSha: first },
    previousRelease: "/opt/soulsentry/releases/release-109fc0f2-20261129-144910",
    targetRelease: currentTarget,
    health: { local: true, public: true, version: true, frontend: true },
  });

  const data = buildDeploymentOverview({
    recordsDir,
    releasesDir,
    currentLink,
    repoDir: repo,
    limit: 10,
  });

  assert.equal(data.stats.total, 3);
  assert.equal(data.stats.tracked_total, 2);
  assert.equal(data.stats.legacy_total, 1);
  assert.equal(data.stats.success, 2);
  assert.equal(data.current_release, "release-prod-20261129T080748Z-b5bd587-248e9466");
  assert.equal(data.deployments[0].is_current, true);
  assert.equal(data.deployments[0].release, "release-prod-20261129T080748Z-b5bd587-248e9466");
  assert.equal(data.deployments[0].short_sha, second.slice(0, 7));
  assert.equal(data.deployments[0].commits[0].subject, "fix: second release");
  assert.equal(data.deployments[0].commit_count, 1);
  const legacyDeployment = data.deployments.find((item) => item.legacy);
  assert.equal(legacyDeployment.status, "legacy");
  assert.equal(legacyDeployment.release, legacyName);
  assert.equal(legacyDeployment.commits[0].subject, "feat: first release");
  assert.deepEqual(
    data.legacy_releases.map((item) => item.name),
    [legacyName]
  );
  const serialized = JSON.stringify(data);
  assert.equal(serialized.includes(recordsDir), false);
  assert.equal(serialized.includes("deploy.log"), false);
  assert.equal(serialized.includes("SMTP_PASS"), false);
});
