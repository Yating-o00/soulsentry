// 心理搭子 · 场景化虚拟人对话：
// 在具体场景里由虚拟人陪用户完成「自我照见」或「倾诉与回应」，
// 不同情绪给出不同的陪伴语气、专业视角与可执行指导；不做诊断、不替代专业帮助。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import {
  PSYCHOLOGY_EMPTY_REFLECTION,
  PSYCHOLOGY_SCENE_MODES,
  detectSceneEmotion,
  getEmotionProfile,
  getPsychologyScene,
  getSceneMode,
  normalizeEmotionLabel,
  sceneOpening,
} from "../../../shared/psychologyScene.js";
import {
  PSYCHOLOGY_LISTENING_DISCLAIMER,
  PSYCHOLOGY_STAGES,
  crisisResponse,
  detectPsychologyRisk,
  detectPsychologyStage,
} from "./psychologyListening.js";

const STAGES = ["see", "understand", "accept", "grow"];

function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1600) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function cleanGuidance(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => {
      if (typeof item === "string") return { title: "", detail: cleanText(item, 180) };
      return {
        title: cleanText(item?.title, 24),
        detail: cleanText(item?.detail, 180),
      };
    })
    .filter((item) => item.title || item.detail)
    .slice(0, 4);
}

function cleanTechnique(value) {
  const data = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const name = cleanText(data.name, 40);
  const steps = cleanList(data.steps, 5, 120);
  return name && steps.length > 0 ? { name, steps } : null;
}

function normalizeMode(mode) {
  return PSYCHOLOGY_SCENE_MODES[mode] ? mode : "reflect";
}

export function emptySceneReflection() {
  return { ...PSYCHOLOGY_EMPTY_REFLECTION };
}

/** 当前自我照见进度：0 还原 / 1 看见模式 / 2 换个角度 / 3 小小一步 / 4 已完成。 */
export function computeReflectStep(reflection = {}) {
  const data = { ...PSYCHOLOGY_EMPTY_REFLECTION, ...(reflection && typeof reflection === "object" ? reflection : {}) };
  if (!cleanText(data.fact) || !cleanText(data.feeling)) return 0;
  if (!cleanText(data.interpretation) && !cleanText(data.need)) return 1;
  if (!cleanText(data.perspective)) return 2;
  if (!cleanText(data.action)) return 3;
  return 4;
}

function reflectStageKey(step) {
  if (step <= 0) return "see";
  if (step === 1) return "understand";
  if (step === 2) return "accept";
  return "grow";
}

function reflectQuestion(step) {
  if (step <= 0) return "那件事里，最让你难受的那个瞬间是什么？当时身体哪个位置最有感觉？";
  if (step === 1) return "当时你脑海里冒出的那句话是什么？它一定成立吗？还有没有别的可能？";
  if (step === 2) return "如果换一个更准确、也更有边界的说法，你会怎么描述这件事？";
  if (step === 3) return "如果只做一件今天或本周能完成的小事，你愿意先试哪一步？";
  return "做完这一小步之后，无论结果怎样，都可以回来告诉我。";
}

function fallbackReflectionUpdate({ mode, reflection, text, profile }) {
  const next = { ...PSYCHOLOGY_EMPTY_REFLECTION, ...(reflection && typeof reflection === "object" ? reflection : {}) };
  const update = {};
  if (mode !== "reflect") return { update, next };
  const content = cleanMultiline(text, 300);
  const step = computeReflectStep(next);
  if (step === 0) {
    if (!cleanText(next.fact)) {
      update.fact = content;
    } else {
      update.feeling = content;
      if (!cleanText(next.body) && /(胸口|心口|胃|肩|头|喉咙|全身|手|腿|呼吸|心跳|发紧|发闷|沉|酸|疼|空)/.test(content)) {
        update.body = content.slice(0, 120);
      }
    }
  } else if (step === 1) {
    if (!cleanText(next.interpretation)) update.interpretation = content;
    if (!cleanText(next.need)) update.need = profile.need;
  } else if (step === 2) {
    update.perspective = content;
    if (!cleanText(next.insight)) update.insight = content.slice(0, 120);
  } else if (step === 3) {
    update.action = content;
    if (!cleanText(next.insight)) update.insight = `我愿意先试一小步：${content.slice(0, 80)}`;
  } else if (step >= 4 && content) {
    update.insight = content.slice(0, 160);
  }
  Object.assign(next, update);
  return { update, next };
}

export function buildReflectionSummary(reflection = {}) {
  const data = { ...PSYCHOLOGY_EMPTY_REFLECTION, ...(reflection && typeof reflection === "object" ? reflection : {}) };
  const lines = [];
  if (cleanText(data.fact, 300)) lines.push(`事情：${cleanText(data.fact, 300)}`);
  if (cleanText(data.feeling, 200)) lines.push(`感受：${cleanText(data.feeling, 200)}`);
  if (cleanText(data.body, 120)) lines.push(`身体：${cleanText(data.body, 120)}`);
  if (cleanText(data.interpretation, 240)) lines.push(`当时的想法：${cleanText(data.interpretation, 240)}`);
  if (cleanText(data.need, 80)) lines.push(`在意的需要：${cleanText(data.need, 80)}`);
  if (cleanText(data.perspective, 260)) lines.push(`新的角度：${cleanText(data.perspective, 260)}`);
  if (cleanText(data.action, 240)) lines.push(`想试的一小步：${cleanText(data.action, 240)}`);
  return lines.length > 0 ? lines.join("\n") : "这一次，你愿意停下来看见自己，本身就是很重要的一步。";
}

function reflectTail(stepBefore, stepAfter) {
  if (stepAfter >= 4) return "";
  if (stepBefore <= 0 && stepAfter <= 0) return "我先把这件事记下了。我们一点一点来，不急着分析。";
  if (stepAfter === 1) return "你愿意停下来看看那一刻的感受，这本身就是很重要的第一步。";
  if (stepAfter === 2) return "你注意到了自己当时的想法，也能看见别的可能，空间就慢慢出来了。";
  if (stepAfter === 3) return "把看见的东西变成一小步，新的经验才有可能真的发生。";
  return "谢谢你愿意说出来，我会跟着你的节奏。";
}

function buildReply({ mode, scene, profile, stepBefore, stepAfter, next, completed, alreadyDone, text, stageInfo }) {
  if (mode === "reflect") {
    if (alreadyDone) {
      return `${profile.reaction}\n\n谢谢你愿意回来继续说。上一次的小一步还在这里，这次新的感受我也听见了。`;
    }
    if (completed) {
      return `${profile.reaction}\n\n我听见你给自己找到了一小步：「${cleanText(next.action, 80)}」。它不需要很大，只要今天能让你比昨天多一点空间。做完之后，不管结果怎样，都可以回来告诉我。`;
    }
    const beforeFact = stepBefore <= 0 && cleanText(next.fact) && !cleanText(next.feeling);
    const tail = beforeFact
      ? `我先把这件事记下了：「${cleanText(next.fact, 48)}」。我们一点一点来，不急着分析。`
      : reflectTail(stepBefore, stepAfter);
    return `${profile.reaction}\n\n${tail}`;
  }
  const focus = stageInfo?.focus || "";
  return `${profile.reaction}\n\n${scene.companion.name}会在这里陪你慢慢说。${focus}`;
}

/** 确定性的情绪差异化回应：AI 不可用时仍能按情绪、场景和模式给出专业指导。 */
export function buildSceneFallback(params = {}) {
  const scene = getPsychologyScene(params.sceneId);
  const mode = normalizeMode(params.mode);
  const modeMeta = getSceneMode(mode);
  const text = cleanMultiline(params.text, 1200);
  const emotion = normalizeEmotionLabel(params.emotion) || detectSceneEmotion(text) || "复杂";
  const profile = getEmotionProfile(emotion);
  const intensity = clampInt(params.intensity, 1, 5, 3);
  const rawStepBefore = mode === "reflect" ? computeReflectStep(params.reflection) : 0;
  const stepBefore = mode === "reflect" ? Math.min(3, rawStepBefore) : null;
  const alreadyDone = mode === "reflect" && rawStepBefore >= 4;
  const { update, next } = fallbackReflectionUpdate({ mode, reflection: params.reflection, text, profile });
  const stepAfter = mode === "reflect" ? computeReflectStep(next) : null;
  const completed = mode === "reflect" && stepAfter >= 4;
  const stage = mode === "reflect" ? reflectStageKey(stepAfter) : detectPsychologyStage(text);
  const stageInfo = PSYCHOLOGY_STAGES[stage] || PSYCHOLOGY_STAGES.understand;
  const step = mode === "reflect" ? Math.min(3, stepAfter) : null;
  const stepLabel = mode === "reflect" ? (modeMeta.steps[step]?.label || modeMeta.label) : stageInfo.label;
  return {
    risk: "none",
    scene: scene.id,
    scene_name: scene.name,
    mode,
    mode_label: modeMeta.label,
    emotion: profile.label,
    emotion_intensity: intensity,
    companion: {
      name: scene.companion.name,
      role: scene.companion.role,
      voice: scene.companion.voice,
      tone: profile.tone,
      body_cue: profile.bodyCue,
      pace: profile.ambience?.pulse || "6s",
    },
    tone: profile.tone,
    reaction: profile.reaction,
    reply: buildReply({ mode, scene, profile, stepBefore, stepAfter, next, completed, alreadyDone, text, stageInfo }),
    framework: profile.framework,
    professional_view: profile.professionalView,
    guidance: profile.guidance.map((item) => ({ title: item.title, detail: item.detail })),
    technique: { name: profile.technique.name, steps: [...profile.technique.steps] },
    needs: [profile.need],
    question: mode === "reflect" ? (alreadyDone ? profile.question : reflectQuestion(stepAfter)) : profile.question,
    stage,
    stage_label: stageInfo.label,
    step,
    step_label: stepLabel,
    reflection_update: update,
    completed,
    summary: completed ? buildReflectionSummary(next) : "",
    disclaimer: PSYCHOLOGY_LISTENING_DISCLAIMER,
  };
}

function sanitizeReflectionPatch(raw) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const limits = { fact: 300, feeling: 200, body: 120, interpretation: 240, need: 80, perspective: 260, action: 240, insight: 240 };
  const patch = {};
  for (const [key, max] of Object.entries(limits)) {
    const value = cleanText(data[key], max);
    if (value) patch[key] = value;
  }
  return patch;
}

export function sanitizeSceneResponse(raw, fallback, context = {}) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const emotion = normalizeEmotionLabel(data.emotion) || fallback.emotion;
  const profile = getEmotionProfile(emotion, fallback.emotion);
  const mode = fallback.mode;
  const reflectionUpdate = sanitizeReflectionPatch(data.reflection_update);
  const hasUpdate = Object.keys(reflectionUpdate).length > 0;
  const hasUpdateField = Object.prototype.hasOwnProperty.call(data, "reflection_update");
  const finalUpdate = hasUpdate ? reflectionUpdate : (hasUpdateField ? {} : (fallback.reflection_update || {}));
  const step = mode === "reflect"
    ? clampInt(Number.isFinite(Number(data.step)) ? Number(data.step) : fallback.step, 0, 3, fallback.step ?? 0)
    : null;
  const completed = mode === "reflect" && Boolean(
    data.completed
    || (step >= 3 && finalUpdate.action)
    || (fallback.completed && step >= 3)
  );
  const stage = STAGES.includes(data.stage) ? data.stage : fallback.stage;
  const stageInfo = PSYCHOLOGY_STAGES[stage] || PSYCHOLOGY_STAGES.understand;
  const modeMeta = getSceneMode(mode);
  const stepLabel = mode === "reflect"
    ? (completed ? modeMeta.steps[3].label : modeMeta.steps[step]?.label || fallback.step_label)
    : (stageInfo.label || fallback.step_label);
  const guidance = cleanGuidance(data.guidance);
  const profileTechnique = { name: profile.technique.name, steps: [...profile.technique.steps] };
  const technique = cleanTechnique(data.technique)
    || (profile.label === fallback.emotion ? fallback.technique : profileTechnique);
  const needs = cleanList(data.needs, 4, 30);
  const tone = cleanText(data.tone, 24) || profile.tone;
  const reflectionBase = context && typeof context.reflection === "object" ? context.reflection : {};
  const mergedReflection = { ...PSYCHOLOGY_EMPTY_REFLECTION, ...reflectionBase, ...finalUpdate };
  const summary = completed
    ? (cleanMultiline(data.summary, 700) || fallback.summary || buildReflectionSummary(mergedReflection))
    : "";
  return {
    ...fallback,
    risk: fallback.risk === "watch" || data.risk === "watch" ? "watch" : fallback.risk,
    emotion: profile.label,
    emotion_intensity: clampInt(Number(data.emotion_intensity) || fallback.emotion_intensity, 1, 5, fallback.emotion_intensity),
    companion: {
      ...fallback.companion,
      tone,
      body_cue: profile.bodyCue,
      pace: profile.ambience?.pulse || fallback.companion.pace,
    },
    tone,
    reaction: cleanMultiline(data.reaction, 240) || profile.reaction,
    reply: cleanMultiline(data.reply, 800) || fallback.reply,
    framework: cleanText(data.framework, 30) || profile.framework,
    professional_view: cleanMultiline(data.professional_view, 600) || profile.professionalView,
    guidance: guidance.length > 0 ? guidance : profile.guidance.map((item) => ({ ...item })),
    technique,
    needs: needs.length > 0 ? needs : [profile.need],
    question: cleanText(data.question, 160) || fallback.question,
    stage,
    stage_label: stageInfo.label || fallback.stage_label,
    step,
    step_label: stepLabel,
    reflection_update: finalUpdate,
    completed,
    summary,
    disclaimer: PSYCHOLOGY_LISTENING_DISCLAIMER,
  };
}

function reflectionBrief(reflection = {}) {
  const data = { ...PSYCHOLOGY_EMPTY_REFLECTION, ...(reflection && typeof reflection === "object" ? reflection : {}) };
  const lines = [
    data.fact ? `事情事实：${cleanText(data.fact, 200)}` : "",
    data.feeling ? `感受：${cleanText(data.feeling, 160)}` : "",
    data.body ? `身体：${cleanText(data.body, 80)}` : "",
    data.interpretation ? `当时的想法：${cleanText(data.interpretation, 180)}` : "",
    data.need ? `在意的需要：${cleanText(data.need, 60)}` : "",
    data.perspective ? `换的角度：${cleanText(data.perspective, 180)}` : "",
    data.action ? `小一步：${cleanText(data.action, 180)}` : "",
  ].filter(Boolean);
  return lines.length > 0 ? lines.join("；") : "还没有记录";
}

function historyBrief(history = []) {
  return (Array.isArray(history) ? history : [])
    .filter((item) => item && (item.role === "user" || item.role === "companion") && cleanText(item.text, 400))
    .slice(-8)
    .map((item) => `${item.role === "user" ? "用户" : "虚拟人"}：${cleanText(item.text, 220)}`)
    .join("\n");
}

export async function runPsychologySceneDialogue(params = {}) {
  const content = cleanMultiline(params.text, 1200);
  if (!content) throw new Error("先写下你想说的话");
  const scene = getPsychologyScene(params.sceneId);
  const mode = normalizeMode(params.mode);
  const modeMeta = getSceneMode(mode);
  const emotion = normalizeEmotionLabel(params.emotion) || detectSceneEmotion(content) || "复杂";
  const profile = getEmotionProfile(emotion);
  const risk = detectPsychologyRisk(content);
  if (risk === "high") {
    return {
      ...crisisResponse(),
      scene: scene.id,
      scene_name: scene.name,
      mode,
      mode_label: modeMeta.label,
      emotion: profile.label,
      companion: { name: scene.companion.name, role: scene.companion.role, tone: profile.tone, body_cue: profile.bodyCue },
      reply: crisisResponse().reflection,
    };
  }
  const fallback = buildSceneFallback({ ...params, text: content, sceneId: scene.id, mode, emotion });
  if (risk === "watch") fallback.risk = "watch";
  const rawStep = mode === "reflect" ? computeReflectStep(params.reflection) : null;
  const reflectDone = mode === "reflect" && rawStep >= 4;
  const step = mode === "reflect" ? Math.min(3, rawStep) : null;
  const stepLabel = mode === "reflect" ? modeMeta.steps[step]?.label || modeMeta.label : PSYCHOLOGY_STAGES[fallback.stage]?.label;
  const historyText = historyBrief(params.history);
  const prompt = `场景：${scene.name}（${scene.tagline}）。${scene.description}
虚拟人：${scene.companion.name}，身份「${scene.companion.role}」，语气「${scene.companion.voice}」，陪伴方式：${scene.companion.style}。
对话模式：【${modeMeta.label}】
用户此刻的情绪：${profile.label}，主观强度 ${fallback.emotion_intensity}/5。
${mode === "reflect"
    ? (reflectDone
      ? `自我照见进度：已完成。已记录线索：${reflectionBrief(params.reflection)}。用户如果继续补充，请先肯定，再帮 TA 巩固或提出新的一小步。`
      : `自我照见进度：第 ${step + 1}/4 步「${stepLabel}」。已记录线索：${reflectionBrief(params.reflection)}。`)
    : `情绪阶段：${PSYCHOLOGY_STAGES[fallback.stage]?.label || "照见自我"}。`}
${historyText ? `最近对话：\n${historyText}\n` : ""}
用户刚刚说：${content}

请用简体中文输出严格 JSON：
{"emotion":"${profile.label}或更准确的情绪标签","emotion_intensity":1-5,"tone":"你此刻的陪伴语气（12字内）","reaction":"对该情绪的一句具体共情回应（60-100字）","reply":"虚拟人亲口说出的话（2-4句，50-140字，贴合场景和虚拟人身份，先接住感受再自然推进）","framework":"本次借用的心理学框架名称（10字内）","professional_view":"专业心理视角：用具体框架解释这件事如何影响用户、什么在维持困扰；用假设语气，不诊断、不贴标签（100-220字）","guidance":[{"title":"建议标题（8字内）","detail":"针对用户这件事的具体专业建议：为什么有用、今天可以怎么做（60-120字）"}],"technique":{"name":"今天能练的一个小技术（12字内）","steps":["步骤1","步骤2","步骤3"]},"needs":["1-3个可能没有被满足的需要"],"question":"一个开放式追问，帮助用户继续探索，不要盘问（40字内）","stage":"see|understand|accept|grow","step":${mode === "reflect" ? "0-3 当前应推进到的步骤" : "null"},"reflection_update":{"fact":"用户说的事实（没有则空字符串）","feeling":"用户的感受（没有则空字符串）","body":"身体感觉（没有则空字符串）","interpretation":"用户当时的想法或解释（没有则空字符串）","need":"背后的需要（没有则空字符串）","perspective":"新的角度或更准确的说法（没有则空字符串）","action":"用户愿意试的一小步（没有则空字符串）","insight":"用户的新认识（没有则空字符串）"},"completed":${mode === "reflect" ? "true|false" : "false"},"summary":"完成自我照见时的一段小结（未完成则为空字符串）"}

回应要求：
1. 不同情绪必须用不同的反应方式：${profile.label}情绪下，语气是「${profile.tone}」，先做这样的情绪承接：${profile.reaction} 再给出专业指导。不要用对焦虑、愤怒、委屈、难过都一样的通用话术。
2. 回复顺序：先具体共情（让用户觉得被听懂）→ 再给专业心理指导（framework + professional_view + 2-3 条 guidance + 一个 technique）→ 最后留一个开放式问题。guidance 必须对应用户刚说的具体内容，可执行，用“可以试试”而不是命令。
3. ${mode === "reflect"
    ? `【自我照见】按四步推进：0 还原事实与感受 → 1 看见想法与需要 → 2 换个角度 → 3 找到一个今天或本周能做的小动作。reply 要自然引出下一步的问题；reflection_update 只提取用户已经说出的内容，不要替用户编造；当用户已经提出具体可行的小一步（或当前第 4 步）时 completed 为 true 并写 summary。`
    : "【倾诉与回应】不强行推进步骤，先陪用户把话说完；当用户困惑、自责或想改变时，用专业视角解释并给出具体可做的小步骤。"}
4. 不做诊断、不贴人格标签、不提供医疗或用药建议、不承诺疗效；专业视角只作为理解和行动的假设，不替代专业帮助。
5. 语言温和、具体、像场景里真实的人，而不是客服话术；不强行积极，允许矛盾和说不清。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是场景「${scene.name}」里的虚拟人「${scene.companion.name}」（${scene.companion.role}），擅长在具体情境中陪伴用户做自我照见与倾诉回应，能借用情绪调节、认知行为、依恋、非暴力沟通、行为激活、自我关怀、接纳承诺等心理学框架给出具体、可执行的指导。你不做诊断、不评判人格、不提供医疗或用药建议、不替用户做人生决定。遇到自伤、自杀或伤害他人的风险，把安全放在第一位，建议联系现实中的人和专业帮助。输出严格 JSON。`,
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 3200,
      fetchTimeout: 35000,
      preferDeepSeek: true,
    });
    const sanitized = sanitizeSceneResponse(result.data, fallback, { reflection: params.reflection });
    if (risk === "watch") sanitized.risk = "watch";
    return sanitized;
  } catch (error) {
    console.warn("[psychology/scene] 回应降级:", error?.message || error);
    return fallback;
  }
}

export { sceneOpening, PSYCHOLOGY_LISTENING_DISCLAIMER as PSYCHOLOGY_SCENE_DISCLAIMER };
