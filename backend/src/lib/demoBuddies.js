// 把 Demo 专属的专业搭子幂等写进共用演示账号的 Store。
// 只补缺失的搭子，不覆盖已有设计和认领关系，也不动档案、约定、心签、点数；
// 已认领的搭子会继续保持「陪伴中」，访客不需要每次重新认领。
import { prisma } from "./prisma.js";
import { DEMO_BUDDIES } from "./demoBuddyConfigs.js";

const normalizeName = (value) => String(value || "").replace(/\s+/g, "").trim();

export async function ensureDemoBuddies(userId) {
  if (!userId) return { added: 0 };
  try {
    const pref = await prisma.userPreference.findUnique({ where: { userId } });
    const metadata = pref?.metadata && typeof pref.metadata === "object" ? { ...pref.metadata } : {};
    const extra = metadata._extraFields && typeof metadata._extraFields === "object"
      ? { ...metadata._extraFields }
      : {};
    const customBuddies = extra.custom_buddies && typeof extra.custom_buddies === "object"
      ? { ...extra.custom_buddies }
      : {};
    const existingNames = new Set(
      Object.values(customBuddies).map((item) => normalizeName(item?.name)).filter(Boolean)
    );

    const now = new Date().toISOString();
    let added = 0;
    for (const buddy of DEMO_BUDDIES) {
      if (customBuddies[buddy.id] || existingNames.has(buddy.name)) continue;
      customBuddies[buddy.id] = { ...buddy, createdAt: now };
      existingNames.add(buddy.name);
      added += 1;
    }
    // 已有搭子和认领数据一律保持原样；只在确实缺货架条目时写入。
    if (added === 0) return { added: 0 };

    const nextMetadata = { ...metadata, _extraFields: { ...extra, custom_buddies: customBuddies } };
    if (pref) {
      await prisma.userPreference.update({ where: { userId }, data: { metadata: nextMetadata } });
    } else {
      await prisma.userPreference.create({ data: { userId, metadata: nextMetadata } });
    }
    console.log(`[demoBuddies] added ${added} missing buddies to demo shelf`);
    return { added };
  } catch (error) {
    // 不阻塞服务启动：Demo 货架补不上时记录错误即可
    console.error("[demoBuddies] failed to seed demo buddies:", error?.message || error);
    return { added: 0 };
  }
}
