import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFallbackTarotInterpretation,
  buildLocalTarotAnswer,
  buildTarotAnswerPrompt,
  buildTarotPrompt,
  looksLikeTarotBuddy,
  normalizeTarotInterpretation,
} from "./tarotReading.js";

test("识别塔罗搭子，不抢占命理与普通搭子", () => {
  assert.equal(looksLikeTarotBuddy({ name: "塔罗搭子", slogan: "抽三张牌看看最近的状态", abilities: ["塔罗占卜", "牌义解读"] }), true);
  assert.equal(looksLikeTarotBuddy({ name: "摄影搭子", abilities: ["构图"] }), false);
  assert.equal(looksLikeTarotBuddy({ name: "命理搭子", slogan: "紫微八字与奇门问事" }), false);
});

test("专业解读提示词包含牌阵位置、正逆位与深度解读要求", () => {
  const prompt = buildTarotPrompt({
    question: "面对现在的工作，我忽略了什么？",
    theme: "工作事业",
    spread: "triple",
    cards: [
      { cardId: 0, reversed: false },
      { cardId: 8, reversed: true },
      { cardId: 17, reversed: false },
    ],
  });
  assert.match(prompt, /面对现在的工作/);
  assert.match(prompt, /来处/);
  assert.match(prompt, /愚者/);
  assert.match(prompt, /力量.*逆位/);
  assert.match(prompt, /牌与牌之间/);
  assert.match(prompt, /不做宿命论预测/);
  assert.match(prompt, /advice/);
  assert.match(prompt, /verification/);
  assert.match(prompt, /权杖/);
  assert.match(prompt, /星币/);
  assert.match(prompt, /小阿尔克那/);
  assert.match(prompt, /问题类型判断：工作与事业/);
  assert.match(prompt, /"guidance"/);
  assert.match(prompt, /禁止只复述牌库参考牌义/);
  assert.match(prompt, /针对用户问题的具体指导/);
  assert.match(prompt, /"plain_summary"/);
  assert.match(prompt, /专业分析/);
  assert.match(prompt, /易懂表达/);
});

test("本地兜底按真实抽牌位置生成完整解读", () => {
  const fallback = buildFallbackTarotInterpretation({
    question: "要不要换工作",
    theme: "工作事业",
    spread: "triple",
    cards: [
      { cardId: 0, reversed: false },
      { cardId: 8, reversed: true },
      { cardId: 17, reversed: false },
    ],
  });
  assert.equal(fallback.positions.length, 3);
  assert.equal(fallback.positions[0].position, "来处");
  assert.equal(fallback.positions[0].card, "愚者");
  assert.equal(fallback.positions[1].reversed, true);
  assert.ok(fallback.summary.includes("要不要换工作"));
  assert.ok(fallback.synthesis.includes("力量"));
  assert.ok(fallback.advice.length >= 2);
  assert.ok(fallback.verification.length > 20);
  assert.ok(fallback.positions.every((item) => item.guidance && item.guidance.length > 30));
  assert.ok(fallback.positions.every((item) => item.reading.includes("要不要换工作")));
  assert.ok(fallback.positions.every((item) => item.guidance.includes("要不要换工作")));
  assert.notEqual(fallback.positions[0].guidance, fallback.positions[1].guidance);
  assert.ok(fallback.plain_summary && fallback.plain_summary.length > 30);
  assert.equal(fallback.plain_summary.includes("力量"), false);
  assert.ok(fallback.positions[0].reading.includes("工作"));
  assert.match(fallback.summary, /重要选择|工作与事业/);
});

test("本地解读会按问题类型给出不同落点的指导", () => {
  const cards = [{ cardId: 0, reversed: false }, { cardId: 8, reversed: true }, { cardId: 17, reversed: false }];
  const career = buildFallbackTarotInterpretation({ question: "面对现在的工作，我忽略了什么？", theme: "工作事业", spread: "triple", cards });
  const relationship = buildFallbackTarotInterpretation({ question: "我和他最近总是争执，我该怎么沟通？", theme: "关系情感", spread: "triple", cards });
  const choice = buildFallbackTarotInterpretation({ question: "我该不该接受新的工作 offer", theme: "重要选择", spread: "triple", cards });
  assert.equal(career.question_domain, "career");
  assert.equal(relationship.question_domain, "relationship");
  assert.equal(choice.question_domain, "choice");
  assert.match(career.positions[0].reading, /工作处境/);
  assert.match(relationship.positions[0].reading, /对方|关系/);
  assert.match(choice.positions[0].reading, /选择/);
  assert.match(career.positions[0].guidance, /工作目标|工作/);
  assert.match(relationship.positions[0].guidance, /对方|沟通/);
  assert.match(choice.positions[0].guidance, /选项|选择/);
  assert.notEqual(career.positions[0].reading, relationship.positions[0].reading);
});

test("78 张完整牌库中的小阿尔克那与新增牌阵都能正常解读", () => {
  const context = {
    question: "接下来一周怎么安排",
    theme: "自我成长",
    spread: "week",
    cards: [
      { cardId: 22, reversed: false },
      { cardId: 36, reversed: true },
      { cardId: 50, reversed: false },
      { cardId: 64, reversed: false },
      { cardId: 77, reversed: true },
      { cardId: 13, reversed: false },
      { cardId: 19, reversed: false },
    ],
  };
  const prompt = buildTarotPrompt(context);
  assert.match(prompt, /第 7 天/);
  assert.match(prompt, /权杖王牌/);
  assert.match(prompt, /星币国王/);
  const fallback = buildFallbackTarotInterpretation(context);
  assert.equal(fallback.positions.length, 7);
  assert.equal(fallback.positions[0].card, "权杖王牌");
  assert.equal(fallback.positions[1].reversed, true);
  assert.equal(fallback.positions[6].position, "第 7 天 · 复盘");
});

test("模型返回错位时仍按真实抽牌对齐位置、牌名与正逆位", () => {
  const context = {
    question: "这件事怎么推进",
    theme: "工作事业",
    spread: "single",
    cards: [{ cardId: 10, reversed: true }],
  };
  const normalized = normalizeTarotInterpretation({
    plain_summary: "这次牌面提醒你先稳住节奏，再做一个小选择。",
    summary: "整体主题",
    synthesis: "牌阵动态",
    positions: [{
      index: 0,
      position: "错误位置",
      card: "错误牌名",
      reversed: false,
      heading: "核心洞察",
      reading: "针对问题的深度解读",
      guidance: "针对问题的具体指导",
      evidence: "牌面依据",
      work_life: "工作生活表现",
      reflection: "反思问题",
    }],
    advice: ["行动一", "行动二", "行动三"],
    verification: "现实验证",
  }, context);
  assert.equal(normalized.positions[0].position, "此刻提示");
  assert.equal(normalized.positions[0].card, "命运之轮");
  assert.equal(normalized.positions[0].reversed, true);
  assert.equal(normalized.plain_summary, "这次牌面提醒你先稳住节奏，再做一个小选择。");
  assert.equal(normalized.positions[0].reading, "针对问题的深度解读");
  assert.equal(normalized.positions[0].guidance, "针对问题的具体指导");
  assert.equal(normalized.advice[0], "行动一");
  assert.equal(normalizeTarotInterpretation({}, context), null);

  const withoutGuidance = normalizeTarotInterpretation({
    summary: "整体主题",
    synthesis: "牌阵动态",
    positions: [{ index: 0, heading: "核心洞察", reading: "针对问题的深度解读" }],
  }, context);
  assert.ok(withoutGuidance.positions[0].guidance && withoutGuidance.positions[0].guidance.length > 20);
});

test("塔罗解答可以用牌库回答具体牌义，并带上对话历史与边界", () => {
  const prompt = buildTarotAnswerPrompt({
    question: "为什么我总抽到愚者？",
    history: [
      { role: "user", content: "我最近在纠结要不要换工作" },
      { role: "assistant", content: "可以先把两个选择各自最在意的东西写下来。" },
    ],
  });
  assert.match(prompt, /为什么我总抽到愚者/);
  assert.match(prompt, /要不要换工作/);
  assert.match(prompt, /愚者/);
  assert.match(prompt, /原型/);
  assert.match(prompt, /不编造/);
  assert.match(prompt, /12356/);

  const answer = buildLocalTarotAnswer("愚者逆位是什么意思？", [{ name: "愚者", english: "THE FOOL", essence: "启程", upright: ["开始", "好奇"], reversed: ["迟疑", "冲动"], uprightText: "正位说明。", reversedText: "逆位说明。" }]);
  assert.match(answer, /愚者/);
  assert.match(answer, /逆位/);
  assert.match(buildLocalTarotAnswer("为什么我总抽到同一张牌？"), /同一张牌/);
  assert.match(buildLocalTarotAnswer("怎么向塔罗提问？"), /问题/);
});
