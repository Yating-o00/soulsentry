// 上线日志：读取部署编排写入的 manifest/events 记录，补充 Git 提交内容，供管理员看板展示。
// 只读 shared/deployments 与 release 目录，不读取 deploy.log、环境变量或数据库。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const MAX_COMMITS = 20;
const MAX_COMMIT_BODY = 500;
const MAX_DEPLOYMENTS = 100;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function dateValue(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function parseLegacyStamp(stamp) {
  const match = String(stamp || "").match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}+08:00`;
}

function parseModernStamp(stamp) {
  const match = String(stamp || "").match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`;
}

/** 从 release 目录名解析提交与部署时间；旧脚本与新编排两种命名都支持。 */
export function parseReleaseName(name) {
  const base = path.basename(String(name || ""));
  const legacy = base.match(/^release-([0-9a-f]{7,40})-(\d{8}-\d{6})$/i);
  if (legacy) {
    return {
      commitSha: legacy[1],
      deployedAt: parseLegacyStamp(legacy[2]),
      legacy: true,
    };
  }
  const modern = base.match(/^release-prod-(\d{8}T\d{6}Z)-([0-9a-f]{7,40})-/i);
  if (modern) {
    return {
      commitSha: modern[2],
      deployedAt: parseModernStamp(modern[1]),
      legacy: false,
    };
  }
  return null;
}

export function readDeploymentManifests(recordsDir) {
  if (!recordsDir || !fs.existsSync(recordsDir)) return [];
  return fs
    .readdirSync(recordsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const manifest = readJson(path.join(recordsDir, entry.name, "manifest.json"));
      if (!manifest || typeof manifest !== "object") return null;
      return { ...manifest, record_dir: entry.name };
    })
    .filter(Boolean);
}

/** 统计成功/失败/平均耗时/失败阶段等；耗时只取有 startedAt 与 finishedAt 的记录。 */
export function summarizeDeployments(manifests) {
  const deployments = manifests
    .map((manifest) => {
      const started = dateValue(manifest.startedAt);
      const finished = dateValue(manifest.finishedAt);
      const durationSec =
        started != null && finished != null ? round1(Math.max(0, (finished - started) / 1000)) : null;
      return { ...manifest, started_ms: started, duration_sec: durationSec };
    })
    .sort((a, b) => (b.started_ms ?? 0) - (a.started_ms ?? 0));

  const completed = deployments.filter((item) => item.duration_sec != null);
  const successful = completed.filter((item) => item.status === "success");
  const failed = deployments.filter((item) => item.status === "failed");
  const interrupted = deployments.filter((item) => item.status === "interrupted");
  const running = deployments.filter((item) => item.status === "running");
  const settled = successful.length + failed.length + interrupted.length;
  const now = Date.now();

  const failurePhases = {};
  for (const item of failed) {
    const phase = String(item.failurePhase || "unknown").slice(0, 40);
    failurePhases[phase] = (failurePhases[phase] || 0) + 1;
  }

  const successDurations = successful.map((item) => item.duration_sec);
  const allDurations = completed.map((item) => item.duration_sec);
  const latestSuccess = successful[0] || null;
  const latestFailure = failed[0] || null;

  return {
    deployments,
    stats: {
      total: deployments.length,
      success: successful.length,
      failed: failed.length,
      interrupted: interrupted.length,
      running: running.length,
      problems: failed.length + interrupted.length,
      success_rate: settled > 0 ? round1((successful.length / settled) * 100) : null,
      avg_duration_sec: successDurations.length > 0 ? round1(mean(successDurations)) : null,
      median_duration_sec: successDurations.length > 0 ? round1(median(successDurations)) : null,
      avg_all_duration_sec: allDurations.length > 0 ? round1(mean(allDurations)) : null,
      last_success_at: latestSuccess?.finishedAt || latestSuccess?.startedAt || null,
      last_failure_at: latestFailure?.finishedAt || latestFailure?.startedAt || null,
      recent_7d: deployments.filter((item) => item.started_ms && now - item.started_ms <= 7 * 86400000).length,
      recent_30d: deployments.filter((item) => item.started_ms && now - item.started_ms <= 30 * 86400000).length,
      failure_phases: Object.entries(failurePhases)
        .map(([phase, count]) => ({ phase, count }))
        .sort((a, b) => b.count - a.count),
    },
  };
}

function runGit(repoDir, args) {
  // 服务以 root 运行、仓库通常属于部署账号；显式声明 safe.directory，
  // 避免 Git 因 dubious ownership 拒绝读取，导致所有提交内容为空。
  return execFileSync("git", ["-c", `safe.directory=${repoDir}`, "-C", repoDir, ...args], {
    encoding: "utf8",
    timeout: 6000,
    maxBuffer: 2 * 1024 * 1024,
  }).trim();
}

function parseCommitRecord(raw) {
  const [sha, subject, author, at, ...bodyParts] = String(raw || "").split("\x1f");
  if (!sha || !/^[0-9a-f]{40}$/i.test(sha)) return null;
  const body = bodyParts.join("\x1f").trim().slice(0, MAX_COMMIT_BODY);
  return {
    sha,
    short_sha: sha.slice(0, 7),
    subject: String(subject || "").trim().slice(0, 200),
    body,
    author: String(author || "").trim().slice(0, 80),
    at: dateValue(at) != null ? new Date(at).toISOString() : null,
  };
}

export function resolveCommit(repoDir, sha) {
  if (!repoDir || !/^[0-9a-f]{7,40}$/i.test(String(sha || ""))) return null;
  let full;
  try {
    full = runGit(repoDir, ["rev-parse", "--verify", `${sha}^{commit}`]).split(/\s+/)[0];
  } catch {
    return null;
  }
  try {
    const raw = runGit(repoDir, ["show", "-s", "--format=%H%x1f%s%x1f%an%x1f%aI%x1f%b", full]);
    return parseCommitRecord(raw) || { sha: full, short_sha: full.slice(0, 7), subject: "(提交信息不可用)", body: "", author: "", at: null };
  } catch {
    return { sha: full, short_sha: full.slice(0, 7), subject: "(提交信息不可用)", body: "", author: "", at: null };
  }
}

function countCommits(repoDir, fromSha, toSha) {
  if (!repoDir || !fromSha || !toSha || String(fromSha) === String(toSha)) return null;
  try {
    return Number(runGit(repoDir, ["rev-list", "--count", `${fromSha}..${toSha}`])) || 0;
  } catch {
    return null;
  }
}

/**
 * 取两次发布之间的提交；没有前置版本时至少展示本次部署的提交。
 * tail=true 时取范围内最新的提交（历史版本跨度大时优先展示发布前最近的改动），
 * 否则按时间正序返回，适合提交量小的新编排记录。
 */
export function collectCommits(repoDir, fromSha, toSha, { tail = false } = {}) {
  if (!repoDir || !toSha) return [];
  const current = resolveCommit(repoDir, toSha);
  if (!current) return [];
  if (!fromSha) return [current];
  if (String(fromSha).toLowerCase() === String(toSha).toLowerCase()) return [];
  try {
    const raw = runGit(repoDir, [
      "log",
      ...(tail ? [] : ["--reverse"]),
      "--format=%H%x1f%s%x1f%an%x1f%aI%x1f%b%x1e",
      `${fromSha}..${toSha}`,
    ]);
    return raw
      .split("\x1e")
      .map((item) => parseCommitRecord(item.trim()))
      .filter(Boolean)
      .slice(0, MAX_COMMITS);
  } catch {
    return [current];
  }
}

function previousCommitSha(manifest) {
  const identity = manifest.previousIdentity?.commitSha;
  if (/^[0-9a-f]{7,40}$/i.test(String(identity || ""))) return identity;
  const parsed = parseReleaseName(manifest.previousRelease);
  return parsed?.commitSha || null;
}

/** 旧部署脚本留下的 release 目录：没有 manifest，只展示版本、提交与时间。 */
export function readLegacyReleases(releasesDir, knownReleaseNames, currentRelease, repoDir) {
  if (!releasesDir || !fs.existsSync(releasesDir)) return [];
  const known = new Set(knownReleaseNames);
  const list = [];
  for (const entry of fs.readdirSync(releasesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith("release-") || known.has(entry.name)) continue;
    const parsed = parseReleaseName(entry.name);
    let deployedAt = parsed?.deployedAt || null;
    if (!deployedAt) {
      try {
        deployedAt = fs.statSync(path.join(releasesDir, entry.name)).mtime.toISOString();
      } catch {
        deployedAt = null;
      }
    }
    list.push({
      name: entry.name,
      legacy: parsed?.legacy !== false,
      commit_sha: parsed?.commitSha || null,
      short_sha: parsed?.commitSha ? parsed.commitSha.slice(0, 7) : null,
      deployed_at: deployedAt,
      is_current: currentRelease ? entry.name === currentRelease : false,
      commit: parsed?.commitSha ? resolveCommit(repoDir, parsed.commitSha) : null,
    });
  }
  return list
    .sort((a, b) => (dateValue(b.deployed_at) ?? 0) - (dateValue(a.deployed_at) ?? 0))
    .slice(0, 10);
}

export function buildDeploymentOverview({
  recordsDir,
  releasesDir,
  currentLink,
  repoDir,
  limit = 50,
} = {}) {
  const { deployments, stats } = summarizeDeployments(readDeploymentManifests(recordsDir));
  let currentRelease = null;
  try {
    currentRelease = path.basename(fs.realpathSync(currentLink));
  } catch {
    currentRelease = null;
  }
  const max = Math.min(Math.max(Number(limit) || 50, 1), MAX_DEPLOYMENTS);
  const trackedEntries = deployments.map((manifest) => {
    const toSha = manifest.commitSha || null;
    const fromSha = previousCommitSha(manifest);
    const commits = collectCommits(repoDir, fromSha, toSha);
    const totalCommits = countCommits(repoDir, fromSha, toSha);
    return {
      id: manifest.deploymentId || manifest.record_dir,
      legacy: false,
      commit_sha: toSha,
      short_sha: toSha ? toSha.slice(0, 7) : null,
      previous_commit_sha: fromSha,
      status: manifest.status || "unknown",
      phase: manifest.phase || null,
      rollback_status: manifest.rollbackStatus || null,
      needs_verification: manifest.needsVerification === true,
      started_at: manifest.startedAt || null,
      finished_at: manifest.finishedAt || null,
      duration_sec: manifest.duration_sec,
      actor: manifest.actor || null,
      artifact_sha256: manifest.artifactSha256 || null,
      release: manifest.targetRelease ? path.basename(manifest.targetRelease) : null,
      previous_release: manifest.previousRelease ? path.basename(manifest.previousRelease) : null,
      is_current: Boolean(currentRelease && manifest.targetRelease && path.basename(manifest.targetRelease) === currentRelease),
      health: manifest.health && typeof manifest.health === "object" ? manifest.health : {},
      failure_phase: manifest.failurePhase || null,
      failure_reason: manifest.failureReason ? String(manifest.failureReason).slice(0, 300) : null,
      rollback_steps:
        manifest.rollbackSteps && typeof manifest.rollbackSteps === "object"
          ? Object.fromEntries(
              Object.entries(manifest.rollbackSteps).map(([key, value]) => [key, value?.status || "unknown"])
            )
          : null,
      resolution: manifest.resolution ? String(manifest.resolution).slice(0, 300) : null,
      commits,
      commit_count: totalCommits ?? commits.length,
      has_more_commits: totalCommits != null ? totalCommits > commits.length : false,
      redeploy: Boolean(fromSha && toSha && String(fromSha).toLowerCase() === String(toSha).toLowerCase()),
    };
  });

  const knownReleaseNames = deployments
    .map((manifest) => (manifest.targetRelease ? path.basename(manifest.targetRelease) : null))
    .filter(Boolean);

  // 旧 deploy.sh 没有 manifest：从 release 目录恢复版本与提交内容，按时间链补齐每次发布的更新范围。
  const legacyRaw = readLegacyReleases(releasesDir, knownReleaseNames, currentRelease, repoDir);
  const legacyAsc = [...legacyRaw].sort(
    (a, b) => (dateValue(a.deployed_at) ?? 0) - (dateValue(b.deployed_at) ?? 0)
  );
  const legacyEntries = legacyAsc.map((item, index) => {
    const previous = index > 0 ? legacyAsc[index - 1] : null;
    const fromSha = previous?.commit_sha || null;
    const toSha = item.commit_sha || null;
    const commits = collectCommits(repoDir, fromSha, toSha, { tail: true });
    const totalCommits = countCommits(repoDir, fromSha, toSha);
    return {
      id: `legacy-${item.name}`,
      legacy: true,
      commit_sha: toSha,
      short_sha: item.short_sha,
      previous_commit_sha: fromSha,
      status: "legacy",
      phase: null,
      rollback_status: null,
      needs_verification: false,
      started_at: item.deployed_at,
      finished_at: null,
      duration_sec: null,
      actor: null,
      artifact_sha256: null,
      release: item.name,
      previous_release: previous?.name || null,
      is_current: item.is_current,
      health: {},
      failure_phase: null,
      failure_reason: null,
      rollback_steps: null,
      resolution: null,
      commits,
      commit_count: totalCommits ?? commits.length,
      has_more_commits: totalCommits != null ? totalCommits > commits.length : false,
      redeploy: false,
      legacy_note: "旧部署脚本未记录耗时、健康与故障",
    };
  });

  const allDeployments = [...trackedEntries, ...legacyEntries].sort(
    (a, b) => (dateValue(b.started_at) ?? 0) - (dateValue(a.started_at) ?? 0)
  );
  const allStarted = allDeployments.map((item) => dateValue(item.started_at)).filter((value) => value != null);
  const now = Date.now();

  return {
    generated_at: new Date().toISOString(),
    repo_available: Boolean(repoDir),
    current_release: currentRelease,
    stats: {
      ...stats,
      // 发布总数包含能从磁盘恢复的历史版本；成功率/耗时/故障仍只统计新编排有 manifest 的记录。
      total: trackedEntries.length + legacyEntries.length,
      tracked_total: trackedEntries.length,
      legacy_total: legacyEntries.length,
      recent_7d: allStarted.filter((value) => now - value <= 7 * 86400000).length,
      recent_30d: allStarted.filter((value) => now - value <= 30 * 86400000).length,
    },
    deployments: allDeployments.slice(0, max),
    legacy_releases: legacyRaw,
  };
}
