import { invokeKimiText } from "../lib/kimi.js";

// 提醒文案统一走这里：先尝试用 AI 理解约定内容生成温柔的自然语言提醒，
// 失败则退回暖色兜底文案。文案原则：帮助想起、给一点动力，不催促、不制造焦虑。

const KIND_LABEL = { reminder: "开始提醒", advance: "提前提醒", persistent: "持续提醒", follow_up: "到时跟进", forget: "遗忘唤醒", snooze_comeback: "稍后唤回", recurring_checkback: "打卡唤回", evening_review: "晚间回顾" };

const CATEGORY_LABEL = {
  work: "工作", personal: "个人", health: "健康", study: "学习",
  family: "家庭", shopping: "购物", finance: "财务", other: "其他"
};

// 压力词黑名单：AI 文案里出现这些词说明 tone 跑偏，直接弃用走兜底
const PRESSURE_WORDS = /逾期|超时|必须|赶紧|再不|你还没有|还没完成|已经晚|拖延|来不及了|惩罚|后果/;

// 进程内缓存：同一约定同一类提醒在同一内容版本 + 同一上下文只生成一次，
// 避免每分钟的 cron 重复调用 AI；不落地数据库，避开 reminderSender 的 metadata 写竞争
const copyCache = new Map();
const CACHE_LIMIT = 1000;

function cacheKeyFor(task, kind, context) {
  const updated = task?.updatedAt ? new Date(task.updatedAt).getTime() : 0;
  return `${task?.id}:${kind}:${updated}:${JSON.stringify(context)}`;
}

function trimTitle(s) {
  const t = String(s || "").trim();
  return t.length > 18 ? t.slice(0, 18) : t;
}

function trimBody(s) {
  const t = String(s || "").trim().replace(/\s+/g, " ");
  return t.length > 70 ? t.slice(0, 70) : t;
}

// 暖色兜底：同样基于约定内容、不催促，保证 AI 不可用时体验也不掉线
function weatherSentence(weather) {
  if (!weather) return "";
  if (weather.advice) return `${weather.advice}。`;
  if (weather.is_raining) return "外面在下雨，出门记得带伞，慢慢来。";
  if (weather.is_snowing) return "外面在下雪，路有点滑，不着急。";
  return "";
}

function warmFallback(task, kind, context) {
  const title = String(task?.title || "这件事").trim();
  const short = title.length > 12 ? `${title.slice(0, 12)}…` : title;
  const weather = weatherSentence(context?.weather);

  // 提前提醒：用户主动在基础设置里勾了提前量，语气是「先打个招呼」，不是催
  if (kind === "advance") {
    const minutes = Number(context?.advanceMinutes || 0);
    const ahead = minutes >= 60 ? `${Math.round(minutes / 60)} 小时` : `${minutes} 分钟`;
    const timeMatch = context?.timeText ? String(context.timeText).match(/(\d{1,2}:\d{2})(?::\d{2})?\s*$/) : null;
    const hour = timeMatch ? timeMatch[1] : "";
    return {
      title: `「${short}」快到了`,
      body: `还有${ahead}${hour ? `到 ${hour}` : ""}。先跟你打个招呼，方便的话可以提前准备一下。${weather}`
    };
  }
  // 持续提醒：用户勾了「过期后持续提醒」，仍然保持陪伴口吻，不制造压迫
  if (kind === "persistent") {
    return {
      title: `「${short}」还在等你`,
      body: `这件事还没完成，不急，按你的节奏来；如果暂时做不了，改个时间也完全可以。${weather}`
    };
  }

  // 重复约定的打卡核对：提醒已送达但还没勾选，轻轻问一句，给台阶、不指责
  if (kind === "recurring_checkback") {
    const nextAt = context?.nextOccurrenceText
      ? (context.attempt === 1 ? `，${context.nextOccurrenceText} 它还会照常提醒你` : `；${context.nextOccurrenceText} 它还会照常来`)
      : "";
    return context.attempt === 1
      ? {
          title: `「${short}」做了吗？`,
          body: `不急，顺手勾一下就好；实在没空也没关系${nextAt}。${weather}`
        }
      : {
          title: `「${short}」先放这儿`,
          body: `这次没顾上也没关系，不用挂心${nextAt}。${weather}`
        };
  }
  // 重复约定的唤回：理解用户在忙，给台阶、不给压力，并轻轻预告下一次提醒
  if (kind === "snooze_comeback") {
    const nextAt = context?.nextOccurrenceText ? `，明天 ${context.nextOccurrenceText} 还会提醒你` : "";
    if (context?.evening) {
      return {
        title: `「${short}」今晚先放这儿`,
        body: `今天到这里就好，不用挂心。${context?.nextOccurrenceText ? `${context.nextOccurrenceText} 它会照常来提醒你。` : "它明天会照常来提醒你。"}${weather}`
      };
    }
    return {
      title: `现在方便「${short}」吗？`,
      body: `刚才你在忙，不急。方便的话现在顺手做一下就好；实在没空也没关系${nextAt}。${weather}`
    };
  }
  if (kind === "follow_up") {
    return {
      title: `「${short}」的预计时间到了`,
      body: `它进行得怎么样啦？如果这会儿不太方便，把它移到更合适的时候也完全没关系。${weather}`
    };
  }
  if (kind === "forget") {
    const days = context?.days || 7;
    return {
      title: `还记得「${short}」吗`,
      body: `它已经静静陪了你 ${days} 天。如果它对你还重要，我们把它拆成小小的一步重新开始；要是已经不合适了，轻轻放下也没关系。`
    };
  }
  const desc = task?.description ? String(task.description).trim().slice(0, 36) : "";
  // 重复约定（每天吃药这类日常小约定）：提醒是陪伴不是任务
  if (kind === "reminder" && context?.isRecurring) {
    return {
      title: `到点啦：${short}`,
      body: `这是你们每天的小约定。方便的时候做一下就好，做完记得打个卡；忙的话点「稍后」，它不会打扰你太久。${weather}`
    };
  }
  return {
    title: `「${short}」的时间到了`,
    body: `${desc ? `你之前记下的${title}：${desc}。` : `${title}。`}不急，喝口水，按你自己的节奏来，我在这里陪你。${weather}`
  };
}

export async function buildReminderCopy({ task, kind, context = {} }) {
  const key = cacheKeyFor(task, kind, context);
  const cached = copyCache.get(key);
  if (cached) return { ...cached, source: "cache" };

  let generated = null;
  try {
    const contextLines = [
      context.days ? `这条约定已经被搁置约 ${context.days} 天。` : "",
      context.advanceMinutes ? `这是用户自己设置的「提前提醒」：距离约定还有约 ${context.advanceMinutes} 分钟。请写成提前打个招呼的语气——帮助用户想起并留出准备时间，不要变成催促。` : "",
      context.persistent ? "这是用户勾选「持续提醒」后的又一次轻提醒：约定已经过期但还没完成。请保持陪伴和理解，允许用户改时间或放下，不要施压。" : "",
      context.isRecurring ? "这是一条周期性重复的约定（如每天吃药、每周锻炼），这是其中一次的提醒。请写得像一个老朋友在固定时刻的轻轻招呼：理解用户可能会忙、可能会忘，提醒TA这是你们之间的小约定，方便时做一下、做完打个卡就好，忙也可以点「稍后」；不要让它听起来像必须完成的任务。" : "",
      context.evening ? "这是当天最后一次跟进（晚间回顾）：告诉用户今天到这里就好，不用挂心，下一次提醒会照常来。" : "",
      context.checkback ? "这是一次重复约定的「打卡核对」：本期提醒已送达，但用户还没有勾选完成。请写得像朋友轻轻问一句『做了吗』——不带指责、不翻旧账，明确告诉TA没做也没关系、下一次提醒会照常来，并轻轻请TA方便时顺手勾选。绝不能出现质问或催促的语气。" : "",
      context.snoozedMinutes ? `用户大约 ${context.snoozedMinutes} 分钟前说"稍后提醒"，现在到了TA自己选的时间。请写得体贴：理解TA刚才在忙，现在如果方便就轻轻唤TA一下；不方便也完全没关系，并自然带一句下一次提醒还会照常来（不要催促）。` : "",
      context.nextOccurrenceText ? `这条约定的下一次提醒时间：${context.nextOccurrenceText}。` : "",
      context.location ? `相关地点：${context.location}` : "",
      context.timeText ? `提醒触发时间：${context.timeText}` : "",
      context.weather
        ? `当前天气：${context.weather.text}${context.weather.advice ? `；与这条约定相关的天气建议：${context.weather.advice}` : ""}`
        : ""
    ].filter(Boolean).join("\n");

    generated = await Promise.race([
      invokeKimiText({
        prompt: `你是 SoulSentry，一位温柔、克制、值得信赖的提醒助手。请为下面这条用户自己定下的约定，写一条「${KIND_LABEL[kind] || "提醒"}」文案。

约定标题：${task?.title || "无"}
约定描述：${task?.description || "无"}
分类：${CATEGORY_LABEL[task?.category] || "其他"}
${contextLines}

写之前，请先真正读懂这条约定的内容——它关乎谁、要做什么、对用户意味着什么。文案要求：
1. 文案里要自然体现你理解了这条约定（可以轻轻带出其中的人物、事项或场景），帮助用户一下就想起来它。
2. 口吻像一个了解TA、关心TA的朋友：温柔、从容、有温度；可以点一下这件事对TA的意义，或把下一步说得小而轻，给一点开始的动力。
3. 绝对不要催促、不要制造焦虑：不要用"必须、赶紧、马上、已经逾期、超时、再不……就……、你还没有"这类压迫性表达，不罗列后果。
4. 允许用户按自己的节奏来，可以轻轻带一句"不方便的话可以换个时间"，让TA感到被支持，而不是被监督。
5. 如果提供了天气且与这条约定相关（例如户外事项遇雨、高温），用一句话把温柔的提示或替代建议自然织进文案；与天气无关就不要硬提。
6. title 不超过 16 字，像一句轻轻的话，不要写成"约定提醒："这种标签；body 不超过 60 字，一到两句自然口语。
7. 直接返回 JSON 对象，不要输出 markdown 或解释。`,
        systemPrompt: "你是 SoulSentry 的温柔提醒写手。你写的提醒让人被轻轻唤起，而不是被推动。严格返回 JSON。",
        responseJsonSchema: {
          type: "object",
          properties: {
            title: { type: "string", description: "提醒标题，≤16字，温柔自然" },
            body: { type: "string", description: "提醒正文，≤60字，温柔自然、不催促" }
          },
          required: ["title", "body"]
        },
        temperature: 0.7
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("TIMEOUT")), 10000))
    ]);
  } catch (err) {
    console.error(`[reminderCopy] Kimi copy failed (kind=${kind}, task=${task?.id}):`, err?.message || err);
  }

  let copy = null;
  if (generated?.title && generated?.body) {
    const candidate = { title: trimTitle(generated.title), body: trimBody(generated.body) };
    if (candidate.title && candidate.body && !PRESSURE_WORDS.test(candidate.title + candidate.body)) {
      copy = { ...candidate, source: "ai" };
    } else {
      console.warn(`[reminderCopy] AI 文案未过 tone 校验，走兜底 (task=${task?.id}, kind=${kind})`);
    }
  }
  if (!copy) copy = { ...warmFallback(task, kind, context), source: "fallback" };

  if (copyCache.size >= CACHE_LIMIT) copyCache.clear();
  copyCache.set(key, { title: copy.title, body: copy.body });

  return copy;
}
