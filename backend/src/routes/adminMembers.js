// 看板成员管理：管理员可以把已注册用户加入/移出管理员，让对方共享数据看板与上线日志。
// 只提升到 ADMIN，不创建账号；防止自移除与最后一个管理员被移除。
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const adminMembersRouter = Router();

adminMembersRouter.use(requireAuth, (req, res, next) => {
  if (req.user.role !== "ADMIN") {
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
};

function serializeMember(user) {
  return {
    id: user.id,
    email: user.email || null,
    phone: user.phone || null,
    display_name: user.displayName || user.email || user.phone || "成员",
    role: String(user.role || "USER").toLowerCase(),
    created_date: user.createdAt,
  };
}

function httpError(status, message, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

// GET /api/admin/members?q=邮箱/手机号/姓名
// 无 q 时只返回管理员；有 q 时额外搜索普通用户，用于加入看板。
adminMembersRouter.get("/", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
    select: MEMBER_SELECT,
  });
  let results = [];
  if (q) {
    results = await prisma.user.findMany({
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
  }
  return res.json({
    admins: admins.map(serializeMember),
    results: results.map(serializeMember),
    current_user_id: req.user.id,
  });
});

const addMemberSchema = z.object({
  user_id: z.string().trim().min(1).max(64),
});

// POST /api/admin/members —— 将已注册用户提升为 ADMIN
adminMembersRouter.post("/", async (req, res) => {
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
  if (user.role === "ADMIN") {
    return res.json({ member: serializeMember(user), already_admin: true });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role: "ADMIN" },
    select: MEMBER_SELECT,
  });
  console.log(`[adminMembers] ${req.user.id} promoted ${user.id} to ADMIN`);
  return res.status(201).json({ member: serializeMember(updated), already_admin: false });
});

// DELETE /api/admin/members/:id —— 将管理员降回普通用户
adminMembersRouter.delete("/:id", async (req, res) => {
  const targetId = req.params.id;
  if (targetId === req.user.id) {
    return res.status(400).json({ error: "SELF_REMOVE", message: "不能移除自己；请让另一位管理员操作" });
  }
  try {
    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: targetId }, select: MEMBER_SELECT });
      if (!target || target.role !== "ADMIN") {
        throw httpError(404, "该成员不是看板管理员", "NOT_FOUND");
      }
      const adminCount = await tx.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        throw httpError(400, "至少保留一名看板管理员", "LAST_ADMIN");
      }
      await tx.user.update({ where: { id: targetId }, data: { role: "USER" } });
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.code || "INVALID", message: error.message });
    }
    throw error;
  }
  console.log(`[adminMembers] ${req.user.id} demoted ${targetId} to USER`);
  return res.json({ ok: true, user_id: targetId });
});
