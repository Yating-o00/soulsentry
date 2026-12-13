import test from "node:test";
import assert from "node:assert/strict";
import { buildProfessionalPrompt, detectBuddyProfessionalDomain } from "./buddyKnowledge.js";

test("心理搭子会带上心理学框架和说人话的沟通要求", () => {
  const buddy = { name: "心理搭子", expertise: "情绪陪伴", abilities: ["倾诉", "自我觉察"] };
  assert.equal(detectBuddyProfessionalDomain("custom_psych", buddy), "psychology");
  const prompt = buildProfessionalPrompt("custom_psych", buddy);
  assert.match(prompt, /CBT/);
  assert.match(prompt, /依恋/);
  assert.match(prompt, /非暴力沟通/);
  assert.match(prompt, /不做诊断/);
  assert.match(prompt, /像朋友一样自然聊天/);
  assert.match(prompt, /温柔型轻声慢一点/);
  assert.match(prompt, /情绪与诉求/);
  assert.match(prompt, /不要每轮都进入辅导结构/);
});

test("命理搭子会带上传统术数框架和现实边界", () => {
  const prompt = buildProfessionalPrompt("custom_destiny", {
    name: "命理搭子",
    abilities: ["紫微排盘", "奇门问事"],
  });
  assert.match(prompt, /紫微斗数/);
  assert.match(prompt, /八字/);
  assert.match(prompt, /奇门遁甲/);
  assert.match(prompt, /不做确定性预言/);
});

test("育儿、家庭医生、教陪和学习搭子各自拿到对应专业知识", () => {
  assert.equal(detectBuddyProfessionalDomain("custom_baby", { name: "育儿搭子" }), "parenting");
  assert.equal(detectBuddyProfessionalDomain("custom_health", { name: "家庭医生搭子" }), "family_doctor");
  assert.equal(detectBuddyProfessionalDomain("tutor", {}), "tutor");
  assert.equal(detectBuddyProfessionalDomain("study", {}), "study");
  assert.match(buildProfessionalPrompt("study", {}), /检索练习/);
  assert.match(buildProfessionalPrompt("tutor", {}), /最近发展区/);
  assert.match(buildProfessionalPrompt("custom_baby", { name: "育儿搭子" }), /WHO/);
  assert.match(buildProfessionalPrompt("custom_health", { name: "家庭医生搭子" }), /红旗/);
});

test("跑步、阅读、旅行等生活搭子也有可用的专业方法", () => {
  assert.match(buildProfessionalPrompt("running", {}), /80\/20/);
  assert.match(buildProfessionalPrompt("reading", {}), /主动阅读/);
  assert.match(buildProfessionalPrompt("travel", {}), /行程节奏/);
  assert.match(buildProfessionalPrompt("morning", {}), /昼夜节律/);
});

test("未知领域会使用搭子自己的专业设定，而不是套通用话术", () => {
  const buddy = {
    name: "咖啡搭子",
    expertise: "手冲咖啡萃取与风味校准",
    abilities: ["记录粉水比", "杯测对比"],
  };
  const prompt = buildProfessionalPrompt("custom_coffee", buddy);
  assert.match(prompt, /手冲咖啡萃取与风味校准/);
  assert.match(prompt, /记录粉水比/);
  assert.match(prompt, /可命名的框架/);
  assert.match(prompt, /不要为了显得专业而堆术语/);
});

test("自定义的同类搭子也能识别到对应专业领域", () => {
  assert.equal(detectBuddyProfessionalDomain("custom_morning", { name: "早起搭子" }), "morning");
  assert.equal(detectBuddyProfessionalDomain("custom_travel", { name: "旅行搭子" }), "travel");
  assert.equal(detectBuddyProfessionalDomain("custom_reading", { name: "读书搭子" }), "reading");
  assert.equal(detectBuddyProfessionalDomain("custom_running", { name: "跑步搭子" }), "running");
  assert.equal(detectBuddyProfessionalDomain("custom_coffee", { name: "咖啡搭子", expertise: "手冲萃取" }), "general");
});

test("每类搭子都有对应的问题判断流程和自然辅导方式", () => {
  const study = buildProfessionalPrompt("study", {});
  assert.match(study, /辅导流程/);
  assert.match(study, /今天的最小动作/);
  assert.match(study, /先判断用户此刻的情绪/);
  assert.match(study, /不要给通用模板/);

  const career = buildProfessionalPrompt("custom_career", { name: "职业搭子" });
  assert.match(career, /拆能力\/信息\/作品\/人脉/);
  assert.match(career, /不替用户做重大决定/);

  const general = buildProfessionalPrompt("custom_coffee", { name: "咖啡搭子", expertise: "手冲萃取" });
  assert.match(general, /一个今天能验证的下一步/);
  assert.match(general, /先判断用户此刻的情绪/);
});
