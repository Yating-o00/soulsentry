// 把 Demo 专属的专业搭子幂等写进共用演示账号的 Store。
// Demo 货架始终保持「全部可认领」：每次服务启动清空搭子关系，让访客自行认领；
// 已有同 id / 同名自定义搭子时保留原样，不动约定、心签、点数和用户偏好。
import { prisma } from "./prisma.js";
import { DEMO_BUDDIES } from "./demoBuddyConfigs.js";

const normalizeName = (value) => String(value || "").replace(/\s+/g, "").trim();

export async function ensureDemoBuddies(userId) {
  if (!userId) return { added: 0, reset: 0 };
  try {
    const pref = await prisma.userPreference.findUnique({ where: { userId } });
    const metadata = pref?.metadata && typeof pref.metadata === "object" ? { ...pref.metadata } : {};
    const extra = metadata._extraFields && typeof metadata._extraFields === "object"
      ? { ...metadata._extraFields }
      : {};
    const customBuddies = extra.custom_buddies && typeof extra.custom_buddies === "object"
      ? { ...extra.custom_buddies }
      : {};
    const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object"
      ? extra.buddy_profiles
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
    // 所有搭子回到货架：清空认领关系，保留自定义搭子定义与用户内容。
    const profileCount = Object.keys(profiles).length;
    if (added === 0 && profileCount === 0) return { added: 0, reset: 0 };

    const nextExtra = { ...extra, custom_buddies: customBuddies };
    if (profileCount > 0) nextExtra.buddy_profiles = {};
    const nextMetadata = { ...metadata, _extraFields: nextExtra };
    if (pref) {
      await prisma.userPreference.update({ where: { userId }, data: { metadata: nextMetadata } });
    } else {
      await prisma.userPreference.create({ data: { userId, metadata: nextMetadata } });
    }
    console.log(`[demoBuddies] shelf ready: added ${added} buddies, cleared ${profileCount} claimed profiles`);
    return { added, reset: profileCount };
  } catch (error) {
    // 不阻塞服务启动：Demo 货架补不上时记录错误即可
    console.error("[demoBuddies] failed to seed demo buddies:", error?.message || error);
    return { added: 0, reset: 0 };
  }
}
