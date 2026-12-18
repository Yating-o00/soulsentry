// 上线日志的独立访问权限：
// - ADMIN 始终拥有数据看板和上线日志权限；
// - 普通用户可被管理员单独授予「上线日志协作」权限，不改变用户角色，也不会获得数据看板权限。
// 权限保存在 UserPreference.metadata._extraFields.permissions，避免新增数据库表或角色枚举。

import { prisma } from "../lib/prisma.js";

export const DEPLOYMENT_LOG_PERMISSION = "deployment_log";

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function readExtraFields(preferences) {
  const metadata = asObject(preferences?.metadata);
  return asObject(metadata._extraFields);
}

export function readDeploymentLogPermission(preferences) {
  const permissions = asObject(readExtraFields(preferences).permissions);
  return permissions[DEPLOYMENT_LOG_PERMISSION] === true;
}

export function hasDeploymentLogAccess(user) {
  if (String(user?.role || "").toUpperCase() === "ADMIN") return true;
  return readDeploymentLogPermission(user?.preferences);
}

export function isDeploymentLogCollaborator(user) {
  return String(user?.role || "").toUpperCase() !== "ADMIN"
    && readDeploymentLogPermission(user?.preferences);
}

/** 写入/撤销上线日志协作权限；保留 preferences 里的其他 metadata。 */
export async function setDeploymentLogAccess(userId, enabled) {
  const pref = await prisma.userPreference.findUnique({ where: { userId } });
  const base = asObject(pref?.metadata);
  const extra = asObject(base._extraFields);
  const permissions = { ...asObject(extra.permissions) };
  if (enabled) permissions[DEPLOYMENT_LOG_PERMISSION] = true;
  else delete permissions[DEPLOYMENT_LOG_PERMISSION];
  const metadata = { ...base, _extraFields: { ...extra, permissions } };
  if (pref) {
    return prisma.userPreference.update({ where: { id: pref.id }, data: { metadata } });
  }
  return prisma.userPreference.create({ data: { userId, metadata } });
}

export function serializeDeploymentLogMember(user) {
  return {
    id: user.id,
    email: user.email || null,
    phone: user.phone || null,
    display_name: user.displayName || user.email || user.phone || "成员",
    role: String(user.role || "USER").toLowerCase(),
    created_date: user.createdAt,
  };
}

/** 当前的协作成员（不含管理员；管理员默认拥有权限）。 */
export async function listDeploymentLogCollaborators() {
  const prefs = await prisma.userPreference.findMany({
    include: {
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          displayName: true,
          role: true,
          createdAt: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  return prefs
    .filter((pref) => pref.user && isDeploymentLogCollaborator({ role: pref.user.role, preferences: pref }))
    .map((pref) => serializeDeploymentLogMember(pref.user));
}
