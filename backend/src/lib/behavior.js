import { prisma } from "./prisma.js";
import { chinaDate, chinaDayRange, chinaParts } from "./chinaTime.js";

/**
 * 行为埋点：写入 UserBehavior，供 admin 数据看板（留存/活跃/功能使用）消费。
 * 永不抛出——埋点失败绝不影响主流程。
 */
export async function logBehavior(userId, eventType, data = {}) {
  if (!userId) return;
  try {
    const now = chinaParts(new Date());
    await prisma.userBehavior.create({
      data: {
        userId,
        eventType,
        taskId: data.taskId || null,
        category: data.category || null,
        hourOfDay: Number(now.hour),
        dayOfWeek: now.weekdayDow,
        metadata: data.metadata || undefined,
      },
    });
  } catch (e) {
    console.warn(`[behavior] ${eventType} failed:`, e?.message || e);
  }
}

// 北京时区当日日期串（统一委托 chinaTime，避免各处各写一套 +8 小时）
export function beijingToday(offsetDays = 0) {
  return chinaDate(new Date(), offsetDays);
}

// 北京日期串 -> UTC 时间范围 [start, end)
export function beijingDayRange(dateStr) {
  return chinaDayRange(dateStr);
}
