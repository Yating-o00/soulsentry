// 上线日志协作成员：
// 仅管理员可管理；被添加的普通用户只获得上线日志权限，不会变成管理员，也无法访问数据看板。
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  hasDeploymentLogAccess,
  listDeploymentLogCollaborators,
  serializeDeploymentLogMember,
  setDeploymentLogAccess,
} from "../services/deploymentAccess.js";

export const deploymentMembersRouter = Router();

deploymentMembersRouter.use(requireAuth, (req, res, next) => {
  if (String(req.user.role || "").toUpperCase() !== "ADMIN") {
    return res.status(403).json({ error: "FORBIDDEN", message: "需要管理员权限" });
  }
  next();
});

const MEMBER_SELECT = {
  id: true,
  email: true,
  phone: true,
  displayName: true,
  role: true,
  createdAt: true,
  preferences: true,
};

// GET /api/admin/deployment-members?q=邮箱/手机号/姓名
// 返回当前上线日志协作成员，并按关键词搜索可加入的普通用户。
deploymentMembersRouter.get("/", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const members = await listDeploymentLogCollaborators();
  let results = [];
  if (q) {
    const users = await prisma.user.findMany({
      where: {
        role: "USER",
        OR: [
          { email: { contains: q } },
          { phone: { contains: q } },
          { displayName: { contains: q } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: MEMBER_SELECT,
    });
    results = users
      .filter((user) => !hasDeploymentLogAccess(user))
      .map(serializeDeploymentLogMember);
  }
  return res.json({
    members,
    results,
    current_user_id: req.user.id,
  });
});

const addMemberSchema = z.object({
  user_id: z.string().trim().min(1).max(64),
});

// POST /api/admin/deployment-members —— 授予普通用户上线日志协作权限
deploymentMembersRouter.post("/", async (req, res) => {
  const parsed = addMemberSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const user = await prisma.user.findUnique({
    where: { id: parsed.data.user_id },
    select: MEMBER_SELECT,
  });
  if (!user) {
    return res.status(404).json({ error: "NOT_FOUND", message: "该用户不存在，请先让对方注册账号" });
  }
  if (String(user.role || "").toUpperCase() === "ADMIN") {
    return res.json({ member: serializeDeploymentLogMember(user), already_admin: true });
  }
  if (hasDeploymentLogAccess(user)) {
    return res.json({ member: serializeDeploymentLogMember(user), already_member: true });
  }
  await setDeploymentLogAccess(user.id, true);
  console.log(`[deploymentMembers] ${req.user.id} granted deployment log access to ${user.id}`);
  return res.status(201).json({ member: serializeDeploymentLogMember(user), already_member: false });
});

// DELETE /api/admin/deployment-members/:id —— 撤销普通用户的上线日志协作权限
deploymentMembersRouter.delete("/:id", async (req, res) => {
  const targetId = req.params.id;
  const user = await prisma.user.findUnique({
    where: { id: targetId },
    select: MEMBER_SELECT,
  });
  if (!user) {
    return res.status(404).json({ error: "NOT_FOUND", message: "该用户不存在" });
  }
  if (String(user.role || "").toUpperCase() === "ADMIN") {
    return res.status(400).json({ error: "ADMIN_ACCOUNT", message: "管理员默认拥有上线日志权限，请在管理员成员里管理" });
  }
  if (!hasDeploymentLogAccess(user)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "该用户不是上线日志协作成员" });
  }
  await setDeploymentLogAccess(user.id, false);
  console.log(`[deploymentMembers] ${req.user.id} revoked deployment log access from ${user.id}`);
  return res.json({ ok: true, user_id: user.id });
});
