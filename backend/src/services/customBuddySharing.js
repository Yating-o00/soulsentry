import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { sanitizeCustomBuddy } from "./customBuddies.js";

// 自定义搭子的「协同共享」：搭子本身仍归创建者所有，
// 接受协同邀请的人会得到一份可独立认领/使用的共享副本，不接触创建者的聊天、状态和资料。
const MAX_CUSTOM_BUDDIES = 20;

function extraOf(pref) {
  const metadata = pref?.metadata;
  return metadata && typeof metadata === "object" && metadata._extraFields && typeof metadata._extraFields === "object"
    ? metadata._extraFields
    : {};
}

function actorName(user) {
  return user?.displayName || user?.email?.split("@")[0] || user?.phone || "伙伴";
}

/** 协同约定绑定的是用户自设计搭子时，返回来源信息。 */
export function customBuddySourceFromTask(task) {
  const buddyId = task?.metadata?._extraFields?.buddy_id;
  if (typeof buddyId !== "string" || !buddyId.startsWith("custom_")) return null;
  return {
    ownerId: task.userId,
    buddyId,
    taskId: task.id,
    buddyName: String(task.metadata?._extraFields?.buddy_name || "自定义搭子").slice(0, 30),
  };
}

async function loadSourceBuddy(task) {
  const source = customBuddySourceFromTask(task);
  if (!source) return null;
  const pref = await prisma.userPreference.findUnique({ where: { userId: source.ownerId } });
  const custom = extraOf(pref).custom_buddies;
  const buddy = custom && typeof custom === "object" ? custom[source.buddyId] : null;
  if (!buddy || typeof buddy !== "object") return null;
  return { source, buddy, ownerPref: pref, ownerName: actorName(task.user) };
}

/**
 * 邀请落地页的共享搭子预览：只返回足够判断是否接受的信息，
 * 不返回配置全文、专属资料或创建者的任何个人数据。
 */
export async function loadCustomBuddySharePreview(task, { inviterId = "" } = {}) {
  const loaded = await loadSourceBuddy(task);
  if (!loaded) return null;
  // 只有搭子所有者发起的邀请才承诺共享；普通成员发出的邀请不越权传播。
  if (inviterId && inviterId !== loaded.source.ownerId) return null;
  const { source, buddy, ownerName } = loaded;
  const sanitized = sanitizeCustomBuddy(buddy, {
    description: buddy.description || buddy.forWhom || "",
  });
  // 公开预览只返回搭子本身的展示配置：不包含创建者的聊天、档案、资料或状态。
  const preview = {
    ...sanitized,
    id: `preview_${source.buddyId}`,
    custom: true,
    preview: true,
    shared_from: undefined,
  };
  delete preview.shared_from;
  return {
    buddy_id: source.buddyId,
    name: String(buddy.name || source.buddyName).slice(0, 20),
    slogan: String(buddy.slogan || "").slice(0, 80),
    for_whom: String(buddy.forWhom || "").slice(0, 120),
    abilities: (Array.isArray(buddy.abilities) ? buddy.abilities : [])
      .map((item) => String(item || "").slice(0, 60))
      .filter(Boolean)
      .slice(0, 3),
    home_title: String(buddy.home?.title || "").slice(0, 30),
    owner_name: ownerName,
    preview,
  };
}

/**
 * 把任务所属的自定义搭子复制给受邀用户。
 * 返回状态用于落地页/直接邀请反馈；任何失败都不影响用户加入协同。
 */
export async function shareCustomBuddyWithUser({ task, recipientUserId, sharedByUserId }) {
  const loaded = await loadSourceBuddy(task);
  if (!loaded) return null;
  const { source, buddy, ownerName } = loaded;
  if (!recipientUserId || recipientUserId === source.ownerId) return null;
  // 协同成员可以邀请其他人加入讨论，但只有搭子所有者能共享搭子本身。
  if (sharedByUserId && sharedByUserId !== source.ownerId) {
    return { status: "not_authorized", name: String(buddy.name || source.buddyName) };
  }

  const recipientPref = await prisma.userPreference.findUnique({ where: { userId: recipientUserId } });
  const recipientExtra = extraOf(recipientPref);
  const existing = recipientExtra.custom_buddies && typeof recipientExtra.custom_buddies === "object"
    ? { ...recipientExtra.custom_buddies }
    : {};

  // 重复接受同一颗共享搭子时不重复创建；返回已有副本。
  const alreadyShared = Object.entries(existing).find(([, item]) => (
    item
    && typeof item === "object"
    && item.shared_from
    && item.shared_from.owner_id === source.ownerId
    && item.shared_from.buddy_id === source.buddyId
  ));
  if (alreadyShared) {
    return {
      status: "already_shared",
      buddy_id: alreadyShared[0],
      name: String(alreadyShared[1].name || buddy.name || source.buddyName),
      owner_name: ownerName,
    };
  }

  if (Object.keys(existing).length >= MAX_CUSTOM_BUDDIES) {
    return { status: "limit", name: String(buddy.name || source.buddyName), owner_name: ownerName };
  }

  const id = `custom_${crypto.randomBytes(4).toString("hex")}`;
  const config = sanitizeCustomBuddy(buddy, {
    description: buddy.description || buddy.forWhom || "",
  });
  config.id = id;
  config.createdAt = new Date().toISOString();
  config.updatedAt = config.createdAt;
  config.shared_from = {
    owner_id: source.ownerId,
    owner_name: ownerName,
    buddy_id: source.buddyId,
    task_id: source.taskId,
    shared_at: config.createdAt,
  };

  const metadata = recipientPref?.metadata && typeof recipientPref.metadata === "object"
    ? { ...recipientPref.metadata }
    : {};
  const nextMetadata = {
    ...metadata,
    _extraFields: {
      ...(metadata._extraFields && typeof metadata._extraFields === "object" ? metadata._extraFields : {}),
      custom_buddies: { ...existing, [id]: config },
    },
  };

  if (recipientPref) {
    await prisma.userPreference.update({
      where: { id: recipientPref.id },
      data: { metadata: nextMetadata },
    });
  } else {
    await prisma.userPreference.create({
      data: { userId: recipientUserId, metadata: nextMetadata },
    });
  }

  return {
    status: "shared",
    buddy_id: id,
    name: String(config.name || buddy.name || source.buddyName),
    owner_name: ownerName,
  };
}
