import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSceneFallback,
  computeReflectStep,
  emptySceneReflection,
  runPsychologySceneDialogue,
  sanitizeSceneResponse,
} from "./psychologySceneDialogue.js";
import { PSYCHOLOGY_SCENES, getEmotionProfile } from "../../../shared/psychologyScene.js";

test("不同情绪得到不同的陪伴语气、专业视角与练习", () => {
  const anxious = buildSceneFallback({ sceneId: "night_window", mode: "listen", emotion: "焦虑", text: "我最近总是担心做不好" });
  const angry = buildSceneFallback({ sceneId: "night_window", mode: "listen", emotion: "愤怒", text: "他太过分了" });
  const hurt = buildSceneFallback({ sceneId: "rain_park", mode: "listen", emotion: "委屈", text: "我明明很用心" });
  for (const item of [anxious, angry, hurt]) {
    assert.equal(item.risk, "none");
    assert.ok(item.reply.length > 20);
    assert.ok(item.professional_view.length > 30);
    assert.ok(item.guidance.length >= 2);
    assert.ok(item.guidance.every((entry) => entry.title && entry.detail));
    assert.ok(item.technique.name && item.technique.steps.length >= 3);
    assert.ok(item.question);
  }
  assert.notEqual(anxious.tone, angry.tone);
  assert.notEqual(anxious.reaction, hurt.reaction);
  assert.notEqual(anxious.framework, angry.framework);
  assert.notEqual(anxious.professional_view, hurt.professional_view);
  assert.notEqual(anxious.technique.name, angry.technique.name);
  assert.equal(anxious.companion.name, "南汐");
  assert.equal(hurt.companion.name, "林深");
  assert.match(anxious.tone, /慢下来/);
  assert.match(angry.tone, /边界/);
  assert.match(hurt.tone, /没被看见/);
});

test("未显式选择情绪时会从倾诉内容识别情绪", () => {
  const tired = buildSceneFallback({ sceneId: "morning_roof", mode: "listen", text: "最近真的好累，一点力气都没有，撑不住了" });
  assert.equal(tired.emotion, "疲惫");
  assert.match(tired.guidance.map((item) => item.detail).join(" "), /休息|省力|减/);
  const lonely = buildSceneFallback({ sceneId: "rain_park", mode: "listen", text: "身边很多人，却觉得没人懂我" });
  assert.equal(lonely.emotion, "孤独");
});

test("每个场景都有虚拟人和两种模式的开场白", () => {
  assert.equal(PSYCHOLOGY_SCENES.length >= 4, true);
  for (const scene of PSYCHOLOGY_SCENES) {
    assert.ok(scene.companion.name && scene.companion.role);
    assert.ok(scene.opening.reflect.length > 10);
    assert.ok(scene.opening.listen.length > 10);
    assert.ok(scene.suggestions.length >= 2);
  }
});

test("自我照见模式按四步推进，最后给出可回看的小结", () => {
  const turns = [
    { text: "开会时我讲到一半被打断了", expectStep: 0 },
    { text: "特别委屈，胸口发闷，脸都热了", expectStep: 1 },
    { text: "我觉得大家不重视我", expectStep: 2 },
    { text: "也许对方只是急着推进议程，不代表我不重要", expectStep: 3 },
    { text: "明天开会前我先和主持人确认发言顺序", expectStep: 3 },
  ];
  let reflection = emptySceneReflection();
  let last = null;
  for (const turn of turns) {
    last = buildSceneFallback({ sceneId: "quiet_room", mode: "reflect", emotion: "委屈", text: turn.text, reflection });
    assert.equal(last.step, turn.expectStep);
    reflection = { ...reflection, ...last.reflection_update };
  }
  assert.equal(computeReflectStep(reflection), 4);
  assert.equal(reflection.fact, "开会时我讲到一半被打断了");
  assert.ok(reflection.feeling.includes("委屈"));
  assert.ok(reflection.body.includes("胸口"));
  assert.ok(reflection.interpretation.includes("不重视"));
  assert.ok(reflection.need);
  assert.ok(reflection.perspective.includes("议程"));
  assert.ok(reflection.action.includes("确认发言顺序"));
  assert.equal(last.completed, true);
  assert.match(last.summary, /事情：/);
  assert.match(last.summary, /想试的一小步：/);
  assert.match(last.reply, /一小步/);
  assert.equal(last.step_label, "小小一步");
});

test("倾诉与回应模式不强行推进照见步骤，仍给出情绪阶段与专业指导", () => {
  const result = buildSceneFallback({ sceneId: "night_window", mode: "listen", emotion: "难过", text: "我今天分手了，好难过", reflection: emptySceneReflection() });
  assert.equal(result.mode, "listen");
  assert.equal(result.step, null);
  assert.equal(result.completed, false);
  assert.deepEqual(result.reflection_update, {});
  assert.ok(result.stage_label);
  assert.ok(result.framework);
  assert.ok(result.guidance.length >= 2);
  assert.equal(result.emotion, "难过");
});

test("AI 返回值会被清洗，缺失字段回退到情绪对应内容", () => {
  const fallback = buildSceneFallback({ sceneId: "quiet_room", mode: "reflect", emotion: "焦虑", text: "明天要汇报，我怕搞砸", reflection: emptySceneReflection() });
  const sanitized = sanitizeSceneResponse({
    emotion: "紧张",
    emotion_intensity: 9,
    reply: "听起来你很怕搞砸。我们先看看最担心的是什么。",
    step: 1,
    reflection_update: { fact: "明天要汇报", feeling: "紧张害怕", fabrication: "忽略" },
    guidance: [{ title: "拆小", detail: "把汇报拆成三段准备。" }],
    completed: false,
  }, fallback, { reflection: emptySceneReflection() });
  assert.equal(sanitized.emotion, "焦虑");
  assert.equal(sanitized.emotion_intensity, 5);
  assert.equal(sanitized.step, 1);
  assert.equal(sanitized.step_label, "看见模式");
  assert.equal(sanitized.reflection_update.fact, "明天要汇报");
  assert.equal(sanitized.reflection_update.fabrication, undefined);
  assert.equal(sanitized.professional_view, getEmotionProfile("焦虑").professionalView);
  assert.equal(sanitized.guidance[0].title, "拆小");
  assert.equal(sanitized.technique.name, fallback.technique.name);
  assert.equal(sanitized.reply, "听起来你很怕搞砸。我们先看看最担心的是什么。");
});

test("AI 明确返回空的照见更新时，不强行把用户的话记成事实", () => {
  const fallback = buildSceneFallback({ sceneId: "quiet_room", mode: "reflect", emotion: "焦虑", text: "嗯", reflection: emptySceneReflection() });
  const sanitized = sanitizeSceneResponse({ emotion: "焦虑", reply: "我在听，你可以慢慢说。", reflection_update: {}, step: 0 }, fallback, { reflection: emptySceneReflection() });
  assert.deepEqual(sanitized.reflection_update, {});
  assert.equal(sanitized.reply, "我在听，你可以慢慢说。");
});

test("AI 判断完成照见时会用合并后的线索生成小结", () => {
  const reflection = {
    ...emptySceneReflection(),
    fact: "汇报被临时加了一页",
    feeling: "焦虑",
    interpretation: "我一定会讲砸",
    need: "掌控感",
    perspective: "多一页不代表我能力不够",
  };
  const fallback = buildSceneFallback({ sceneId: "quiet_room", mode: "reflect", emotion: "焦虑", text: "我明天提前十分钟到场演练一遍", reflection });
  const sanitized = sanitizeSceneResponse({
    emotion: "焦虑",
    reply: "你已经想到一个具体的小一步了。",
    step: 3,
    completed: true,
    reflection_update: { action: "明天提前十分钟到场演练一遍" },
    summary: "",
  }, fallback, { reflection });
  assert.equal(sanitized.completed, true);
  assert.match(sanitized.summary, /事情：汇报被临时加了一页/);
  assert.match(sanitized.summary, /想试的一小步：.*提前十分钟到场演练一遍/);
});

test("高危机表达优先返回安全支持而不是普通场景对话", async () => {
  const result = await runPsychologySceneDialogue({
    sceneId: "night_window",
    mode: "listen",
    emotion: "难过",
    text: "我真的不想活了",
  });
  assert.equal(result.risk, "high");
  assert.match(result.reflection + result.actions.join(" "), /12356|安全/);
  assert.ok(result.actions.some((item) => item.includes("120") || item.includes("110")));
});
