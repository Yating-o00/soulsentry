// 管理员上线日志：只读部署编排记录，返回每次发布的提交内容、耗时、健康与故障。
// 不返回 deploy.log、环境变量或完整运行路径。
import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { requireAuth } from "../middleware/auth.js";
import { buildDeploymentOverview } from "../services/deploymentLog.js";
import { hasDeploymentLogAccess } from "../services/deploymentAccess.js";

export const adminDeploymentsRouter = Router();

adminDeploymentsRouter.use(requireAuth, (req, res, next) => {
  // 上线日志权限独立于数据看板：管理员或管理员单独添加的协作成员可查看。
  if (!hasDeploymentLogAccess(req.user)) {
    return res.status(403).json({ error: "FORBIDDEN", message: "需要管理员或上线日志协作权限" });
  }
  next();
});

const APP_ROOT = process.env.APP_ROOT || "/opt/soulsentry";
const SHARED_DIR = process.env.SHARED_DIR || path.join(APP_ROOT, "shared");
const RECORDS_DIR = process.env.DEPLOY_RECORDS_DIR || path.join(SHARED_DIR, "deployments");
const RELEASES_DIR = process.env.RELEASES_DIR || path.join(APP_ROOT, "releases");
const CURRENT_LINK = process.env.CURRENT_LINK || path.join(APP_ROOT, "current");

function resolveRepoDir() {
  const candidates = [
    process.env.DEPLOY_REPO_DIR,
    path.join(APP_ROOT, "china-app"),
    path.resolve(process.cwd(), ".."),
    path.resolve(process.cwd(), "../.."),
    process.cwd(),
  ].filter(Boolean);
  for (const dir of candidates) {
    try {
      if (fs.statSync(path.join(dir, ".git")).isDirectory()) return dir;
    } catch {
      // 继续尝试下一个候选目录
    }
  }
  return null;
}

let cache = { at: 0, data: null };

// GET /api/admin/deployments?limit=50&refresh=1
adminDeploymentsRouter.get("/", (req, res) => {
  const refresh = req.query.refresh === "1";
  if (!refresh && cache.data && Date.now() - cache.at < 15000) {
    return res.json(cache.data);
  }
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const data = buildDeploymentOverview({
      recordsDir: RECORDS_DIR,
      releasesDir: RELEASES_DIR,
      currentLink: CURRENT_LINK,
      repoDir: resolveRepoDir(),
      limit,
    });
    cache = { at: Date.now(), data };
    return res.json(data);
  } catch (error) {
    console.error("[adminDeployments] overview failed:", error?.message || error);
    return res.status(500).json({ error: "INTERNAL_ERROR", message: "上线日志读取失败，请稍后重试" });
  }
});
