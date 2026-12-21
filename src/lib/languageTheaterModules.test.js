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

test("口语搭子默认带有口语剧场和实时翻译，排在首页与协同之后", () => {
  const modules = resolveBuddyModules(speakingBuddy, null);
  assert.ok(modules.some((module) => module.type === "language_theater"));
  assert.ok(modules.some((module) => module.type === "language_translate"));
  assert.deepEqual(modules.map((module) => module.label), ["今天", "协同", "口语剧场", "实时翻译", "资料", "画像"]);
  assert.equal(modules.filter((module) => module.type === "language_theater").length, 1);
  assert.equal(modules.filter((module) => module.type === "language_translate").length, 1);
});

test("口语搭子旧布局自动补上口语剧场与实时翻译，用户主动收起后不再出现", () => {
  const saved = resolveBuddyModules(speakingBuddy, {
    layout: { modules: [{ id: "今天" }, { id: "协同" }, { id: "资料" }, { id: "画像" }] },
  });
  assert.ok(saved.some((module) => module.type === "language_theater"));
  assert.ok(saved.some((module) => module.type === "language_translate"));

  const archivedTheater = resolveBuddyModules(speakingBuddy, {
    layout: {
      modules: [{ id: "今天" }, { id: "协同" }, { id: "资料" }],
      archived: [{ id: "language_theater", label: "口语剧场", type: "language_theater", icon: "clapperboard" }],
    },
  });
  assert.equal(archivedTheater.some((module) => module.type === "language_theater"), false);
  assert.ok(archivedTheater.some((module) => module.type === "language_translate"));

  const archivedTranslate = resolveBuddyModules(speakingBuddy, {
    layout: {
      modules: [{ id: "今天" }, { id: "协同" }, { id: "资料" }],
      archived: [{ id: "language_translate", label: "实时翻译", type: "language_translate", icon: "languages" }],
    },
  });
  assert.ok(archivedTranslate.some((module) => module.type === "language_theater"));
  assert.equal(archivedTranslate.some((module) => module.type === "language_translate"), false);

  const catalog = moduleCatalogFor(speakingBuddy);
  assert.ok(catalog.some((module) => module.type === "language_theater"));
  assert.ok(catalog.some((module) => module.type === "language_translate"));
});

test("非口语搭子不会出现口语剧场与实时翻译", () => {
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
  assert.equal(modules.some((module) => module.type === "language_translate"), false);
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
