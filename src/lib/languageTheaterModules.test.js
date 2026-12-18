import test from "node:test";
import assert from "node:assert/strict";
import { moduleCatalogFor, resolveBuddyModules } from "./buddyModules.js";
import { isLanguagePracticeBuddy } from "./voiceLanguages.js";

const speakingBuddy = {
  id: "custom_en_speaking",
  custom: true,
  name: "英语口语搭子",
  slogan: "每天开口说英语",
  home: { kind: "language", title: "英语口语练习" },
  sections: ["今天", "协同", "资料", "画像"],
  modules: [],
};

test("口语搭子默认带有口语剧场，排在首页与协同之后", () => {
  const modules = resolveBuddyModules(speakingBuddy, null);
  assert.ok(modules.some((module) => module.type === "language_theater"));
  const labels = modules.map((module) => module.label);
  assert.ok(labels.indexOf("口语剧场") > labels.indexOf("协同"));
  assert.ok(labels.indexOf("口语剧场") < labels.indexOf("资料"));
  assert.equal(modules.filter((module) => module.type === "language_theater").length, 1);
});

test("口语搭子旧布局自动补上口语剧场，用户主动收起后不再出现", () => {
  const saved = resolveBuddyModules(speakingBuddy, {
    layout: { modules: [{ id: "今天" }, { id: "协同" }, { id: "资料" }, { id: "画像" }] },
  });
  assert.ok(saved.some((module) => module.type === "language_theater"));

  const archived = resolveBuddyModules(speakingBuddy, {
    layout: {
      modules: [{ id: "今天" }, { id: "协同" }, { id: "资料" }],
      archived: [{ id: "language_theater", label: "口语剧场", type: "language_theater", icon: "clapperboard" }],
    },
  });
  assert.equal(archived.some((module) => module.type === "language_theater"), false);
  assert.ok(moduleCatalogFor(speakingBuddy).some((module) => module.type === "language_theater"));
});

test("非口语搭子不会出现口语剧场", () => {
  const photography = {
    id: "custom_photo",
    custom: true,
    name: "摄影搭子",
    slogan: "每周拍一个主题",
    sections: ["今天", "协同"],
    modules: [],
  };
  const modules = resolveBuddyModules(photography, null);
  assert.equal(modules.some((module) => module.type === "language_theater"), false);
});

test("带有双语口语能力模块的自定义搭子也会被识别为口语陪练", () => {
  assert.equal(
    isLanguagePracticeBuddy({
      name: "对话搭子",
      slogan: "随时练两句",
      modules: [{ id: "ft_1", label: "口语练习", mode: "language", instructions: "陪练英语口语" }],
    }),
    true
  );
});
