import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const notificationsRouter = Router();

const createNotificationSchema = z.object({
  recipient_id: z.string().optional(),
  type: z.string().optional(),
  title: z.string().min(1).max(120),
  content: z.string().min(1).max(5000),
  is_read: z.boolean().optional(),
  link: z.string().optional(),
  sender_id: z.string().optional(),
  related_entity_id: z.string().optional(),
  channel: z.string().optional(),
  payload: z.any().optional()
}).passthrough();

const updateNotificationSchema = createNotificationSchema.partial();

const KNOWN_NOTIFICATION_FIELDS = new Set([
  "recipient_id",
  "type",
  "title",
  "content",
  "is_read",
  "link",
  "sender_id",
  "related_entity_id",
  "channel",
  "payload"
]);
const ADMIN_MONITOR_CHANNEL = "ai_monitor";
const ADMIN_MONITOR_LINK = "/AdminStats?view=ai";
// Public notification creation has always generated cuid IDs. The internal
// namespace plus the reserved channel distinguishes pre-upgrade client rows.
const isSystemMonitor = notification => notification.channel === ADMIN_MONITOR_CHANNEL && /^ai_monitor_[a-f0-9]{64}$/.test(notification.id);

notificationsRouter.use(requireAuth);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

// The channel is the immutable internal marker. Also reject nested aliases so
// passthrough payloads cannot impersonate an internal monitoring notification.
function hasReservedMonitorMetadata(value) {
  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (typeof current === "string" && current.trim().toLowerCase() === ADMIN_MONITOR_CHANNEL) return true;
    if (!current || typeof current !== "object") continue;
    for (const [key, child] of Object.entries(current)) {
      if (["ai_monitor", "aimonitor"].includes(key.toLowerCase())) return true;
      pending.push(child);
    }
  }
  return false;
}

function visibleToCurrentUser(req) {
  return { userId: req.user.id, ...(req.user.role === "ADMIN" ? {} : { channel: { not: ADMIN_MONITOR_CHANNEL } }) };
}

function getNotificationPayload(payload = {}) {
  const extraFields = Object.fromEntries(
    Object.entries(payload).filter(([key, value]) => !KNOWN_NOTIFICATION_FIELDS.has(key) && value !== undefined)
  );

  return {
    ...(isPlainObject(payload.payload) ? payload.payload : {}),
    ...extraFields,
    type: payload.type || payload.payload?.type || "system",
    link: payload.link ?? payload.payload?.link,
    sender_id: payload.sender_id ?? payload.payload?.sender_id,
    related_entity_id: payload.related_entity_id ?? payload.payload?.related_entity_id
  };
}

function serializeNotification(notification) {
  const payload = isPlainObject(notification.payload) ? notification.payload : {};

  if (isSystemMonitor(notification)) return {
    id: notification.id, recipient_id: notification.userId, type: ADMIN_MONITOR_CHANNEL,
    title: notification.title, content: notification.body, is_read: notification.status === "READ",
    status: notification.status.toLowerCase(), channel: ADMIN_MONITOR_CHANNEL, link: ADMIN_MONITOR_LINK,
    sender_id: null, related_entity_id: null, created_date: notification.createdAt, updated_date: notification.updatedAt,
    system_origin: ADMIN_MONITOR_CHANNEL,
  };

  return {
    recipient_id: notification.userId,
    type: payload.type || "system",
    title: notification.title,
    content: notification.body,
    is_read: notification.status === "READ",
    status: notification.status.toLowerCase(),
    link: payload.link || null,
    sender_id: payload.sender_id || null,
    related_entity_id: payload.related_entity_id || null,
    ...payload,
    // The physical channel is the trusted origin marker; legacy arbitrary JSON
    // must never impersonate an internal monitoring notification.
    id: notification.id,
    channel: notification.channel === ADMIN_MONITOR_CHANNEL ? "in_app" : notification.channel,
    system_origin: null,
    created_date: notification.createdAt,
    updated_date: notification.updatedAt
  };
}

notificationsRouter.get("/", async (req, res) => {
  const limit = Math.min(Number(req.query.limit || req.query.take || 100), 300);
  const order = String(req.query.sort || "-created_date").startsWith("-") ? "desc" : "asc";

  let notifications = await prisma.notification.findMany({
    where: visibleToCurrentUser(req),
    orderBy: { createdAt: order },
    take: Number.isFinite(limit) ? limit : 100
  });

  if (req.query.is_read !== undefined) {
    const isRead = ["true", "1"].includes(String(req.query.is_read).toLowerCase());
    notifications = notifications.filter((item) => (item.status === "READ") === isRead);
  }

  if (req.query.type) {
    notifications = notifications.filter((item) => {
      const payloadType = item.channel === ADMIN_MONITOR_CHANNEL ? ADMIN_MONITOR_CHANNEL : isPlainObject(item.payload) ? item.payload.type : null;
      return payloadType === String(req.query.type);
    });
  }

  return res.json(notifications.map(serializeNotification));
});

// GET /api/notifications/mention-unread — 侧栏红点：当前用户是否有未读的 @ 提醒
// 覆盖 Agent @ 通知，以及后续可能出现的其他 mention 类型 / 标题含 @ 的通知
notificationsRouter.get("/mention-unread", async (req, res) => {
  const unread = await prisma.notification.findMany({
    where: { ...visibleToCurrentUser(req), status: { notIn: ["READ", "FAILED"] } },
    select: { title: true, payload: true }
  });
  const count = unread.filter((item) => {
    const payload = isPlainObject(item.payload) ? item.payload : {};
    const type = String(payload.type || "");
    return type === "collab_agent_mention" || type === "mention" || String(item.title || "").includes("@");
  }).length;
  return res.json({ count, has_unread: count > 0 });
});

notificationsRouter.post("/", async (req, res) => {
  if (hasReservedMonitorMetadata(req.body)) return res.status(400).json({ error: "RESERVED_NOTIFICATION", message: "不能创建系统监控通知" });
  const payload = createNotificationSchema.safeParse(req.body);
  if (!payload.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: payload.error.flatten() });
  }

  const notification = await prisma.notification.create({
    data: {
      userId: payload.data.recipient_id || req.user.id,
      title: payload.data.title,
      body: payload.data.content,
      channel: payload.data.channel || "in_app",
      status: payload.data.is_read ? "READ" : "SENT",
      payload: getNotificationPayload(payload.data)
    }
  });

  return res.status(201).json(serializeNotification(notification));
});

notificationsRouter.patch("/:id", async (req, res) => {
  const existing = await prisma.notification.findFirst({
    where: {
      id: req.params.id,
      ...visibleToCurrentUser(req)
    }
  });

  if (!existing) {
    return res.status(404).json({ error: "NOT_FOUND", message: "通知不存在" });
  }

  const payload = updateNotificationSchema.safeParse(req.body);
  if (!payload.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: payload.error.flatten() });
  }

  if (hasReservedMonitorMetadata(req.body)) return res.status(400).json({ error: "RESERVED_NOTIFICATION", message: "不能修改系统监控标记" });
  if (existing.channel === ADMIN_MONITOR_CHANNEL) {
    if (Object.keys(req.body).some(key => key !== "is_read") || typeof req.body.is_read !== "boolean") {
      return res.status(400).json({ error: "RESERVED_NOTIFICATION", message: "系统监控通知仅允许标记已读状态" });
    }
    const notification = await prisma.notification.update({ where: { id: existing.id }, data: { status: req.body.is_read ? "READ" : "SENT" } });
    return res.json(serializeNotification(notification));
  }

  const existingPayload = isPlainObject(existing.payload) ? existing.payload : {};
  const nextPayload = {
    ...existingPayload,
    ...getNotificationPayload({
      ...payload.data,
      payload: {
        ...existingPayload,
        ...(isPlainObject(payload.data.payload) ? payload.data.payload : {})
      }
    })
  };

  const notification = await prisma.notification.update({
    where: { id: existing.id },
    data: {
      title: payload.data.title,
      body: payload.data.content,
      channel: payload.data.channel,
      status: payload.data.is_read === undefined ? undefined : (payload.data.is_read ? "READ" : "SENT"),
      payload: nextPayload
    }
  });

  return res.json(serializeNotification(notification));
});

notificationsRouter.delete("/:id", async (req, res) => {
  const existing = await prisma.notification.findFirst({
    where: {
      id: req.params.id,
      ...visibleToCurrentUser(req)
    }
  });

  if (!existing) {
    return res.status(404).json({ error: "NOT_FOUND", message: "通知不存在" });
  }

  await prisma.notification.delete({ where: { id: existing.id } });
  return res.status(204).send();
});
