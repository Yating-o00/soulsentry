// 主聊天里的搭子对话技能：把搭子空间里的功能变成可直接进行的对话。
// 目前包含心理搭子的「自我照见」对话练习；后续搭子的互动功能可按同一结构扩展。
import { buildReflectionFallback, runPsychologyReflectionFeedback } from "./psychologyReflectionFeedback.js";

export const SELF_REFLECTION_SESSION_KIND = "psychology_self_reflection";

const EMOTION_WORDS = ["平静", "开心", "焦虑", "委屈", "愤怒", "难过", "低落", "疲惫", "孤独", "害怕", "担心", "羞耻", "内疚", "无力", "烦躁", "说不清"];
const CANCEL_RE = /^(?:算了|先停一下|暂停|退出|取消|不做了|不想做了|先不做了|结束|先不聊了)[吧了。！!，,\s]*$|^(?:算了|好吧)[，,\s]*(?:先)?不做了?[吧。！!\s]*$|(?:暂停|退出|结束|取消)(?:这次)?(?:自我)?照见/;

function emptyReflectionData() {
  return {
    event: { fact: "", interpretation: "", emotion: "", intensity: 5, action: "", impact: "" },
    distinction: { cameraFact: "", exception: "", preciseStatement: "" },
    perspectives: { self: "", situation: "", relationship: "", selected: "" },
    experiment: { action: "", prediction: "", timeframe: "一周内" },
    review: { actual: "", supported: "", unsupported: "", newBelief: "", responsibility: "" },
  };
}

function cloneData(data) {
  const base = emptyReflectionData();
  const source = data && typeof data === "object" ? data : {};
  return {
    event: { ...base.event, ...(source.event || {}) },
    distinction: { ...base.distinction, ...(source.distinction || {}) },
    perspectives: { ...base.perspectives, ...(source.perspectives || {}) },
    experiment: { ...base.experiment, ...(source.experiment || {}) },
    review: { ...base.review, ...(source.review || {}) },
  };
}

function detectEmotion(text) {
  const value = String(text || "");
  return EMOTION_WORDS.find((word) => value.includes(word)) || "";
}

export function isSelfReflectionStart(text) {
  const value = String(text || "").trim();
  if (!value || !/(自我照见|照见练习|认知更新练习)/.test(value)) return false;
  if (/(是什么|什么意思|怎么理解|介绍|说明|有什么用|原理)/.test(value) && !/(开始|进行|做|来|练习)/.test(value)) return false;
  return true;
}

export function isSelfReflectionCancel(text) {
  return CANCEL_RE.test(String(text || "").trim());
}

export function startSelfReflectionSession({ buddyId = "" } = {}) {
  const now = new Date().toISOString();
  return {
    kind: SELF_REFLECTION_SESSION_KIND,
    id: `reflect_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    buddy_id: buddyId,
    step: "fact",
    startedAt: now,
    updatedAt: now,
    data: emptyReflectionData(),
  };
}

export function selfReflectionStartReply() {
  return "好，我们来做一次简短的自我照见，大概三分钟。\n\n先从一个具体的小场景开始：最近发生了什么？只说你看到、听到的事实就好。";
}

function buildRecord(session) {
  const data = cloneData(session?.data);
  const now = new Date().toISOString();
  return {
    id: session?.id || `reflect_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    title: (data.event.fact || "").trim().slice(0, 24) || "一次照见",
    createdAt: session?.startedAt || now,
    updatedAt: now,
    status: "completed",
    step: 2,
    maxStep: 2,
    source: "companion_chat",
    event: { ...data.event, intensity: Number(data.event.intensity) || 5 },
    distinction: data.distinction,
    perspectives: data.perspectives,
    experiment: data.experiment,
    review: data.review,
  };
}

async function generateFeedback(record) {
  const fallback = { risk: "none", ...buildReflectionFallback(record) };
  let timer = null;
  try {
    const result = await Promise.race([
      runPsychologyReflectionFeedback({ session: record }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("FEEDBACK_TIMEOUT")), 22000);
      }),
    ]);
    return result && typeof result === "object" ? result : fallback;
  } catch (_error) {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function composeFeedbackReply(feedback) {
  if (feedback?.risk === "high") {
    const lines = [
      feedback.title || "先确保你此刻的安全",
      feedback.reflection || feedback.answer || "",
      ...(Array.isArray(feedback.actions) ? feedback.actions.slice(0, 3) : []),
    ].filter(Boolean);
    return lines.join("\n\n");
  }
  const lines = [];
  const affirmation = String(feedback?.affirmation || feedback?.title || "").trim();
  if (affirmation) lines.push(affirmation);
  const reframes = Array.isArray(feedback?.reframes) ? feedback.reframes.slice(0, 2) : [];
  for (const item of reframes) {
    if (!item?.reframe) continue;
    lines.push(`${item.lens ? `${item.lens}：` : ""}${item.reframe}`);
  }
  const next = feedback?.responsibility?.next || (Array.isArray(feedback?.steps) ? feedback.steps[0] : "");
  if (next) lines.push(`下一步：${next}`);
  if (lines.length === 0) lines.push("谢谢你认真把这件事说完。");
  lines.push("这次照见已经保存到「自我照见」记录里。");
  return lines.join("\n\n");
}

/**
 * 推进一次对话式自我照见。
 * @returns {Promise<{ session: object|null, reply: string, record?: object|null, feedback?: object|null, receipt?: object|null }>}
 */
export async function continueSelfReflectionSession({ session, text }) {
  const answer = String(text || "").trim().slice(0, 1200);
  if (isSelfReflectionCancel(answer)) {
    return {
      session: null,
      reply: "好，这次先停在这里。想继续时，跟我说「开始自我照见」就好。",
      record: null,
      feedback: null,
      receipt: null,
    };
  }
  const current = {
    ...(session && typeof session === "object" ? session : startSelfReflectionSession()),
    data: cloneData(session?.data),
    updatedAt: new Date().toISOString(),
  };
  const step = current.step || "fact";
  const next = { ...current, data: { ...current.data } };

  if (step === "fact") {
    next.data.event = { ...next.data.event, fact: answer };
    next.step = "interpretation";
    next.updatedAt = new Date().toISOString();
    return {
      session: next,
      reply: "我听到了。当时你脑海里冒出的解释或想法是什么？也可以说一个当时最明显的情绪。",
    };
  }
  if (step === "interpretation") {
    next.data.event = {
      ...next.data.event,
      interpretation: answer,
      emotion: detectEmotion(answer) || next.data.event.emotion,
    };
    next.step = "alternative";
    next.updatedAt = new Date().toISOString();
    return {
      session: next,
      reply: "谢谢你说出来。换个角度看看：除了这个解释，当时的状态、场合或对方处境，还有哪些可能？",
    };
  }
  if (step === "alternative") {
    next.data.perspectives = { ...next.data.perspectives, situation: answer };
    next.step = "action";
    next.updatedAt = new Date().toISOString();
    return {
      session: next,
      reply: "很好，你已经给自己留出了别的可能。最后一步：今天或本周，你愿意试一个什么小行动？",
    };
  }
  if (step === "action") {
    next.data.experiment = { ...next.data.experiment, action: answer };
    next.step = "belief";
    next.updatedAt = new Date().toISOString();
    return {
      session: next,
      reply: "这个动作很小，也可以验证。做完或想到它时，你对自己或这件事多了一点什么新的认识？",
    };
  }

  // belief：收尾并生成反馈
  next.data.review = { ...next.data.review, newBelief: answer };
  const record = buildRecord(next);
  const feedback = await generateFeedback(record);
  if (feedback?.risk === "high") {
    return {
      session: null,
      reply: composeFeedbackReply(feedback),
      record: null,
      feedback,
      receipt: null,
    };
  }
  record.ai_feedback = feedback;
  return {
    session: null,
    reply: composeFeedbackReply(feedback),
    record,
    feedback,
    receipt: {
      kind: "self_reflection",
      title: "已保存到自我照见",
      detail: record.title,
    },
  };
}
