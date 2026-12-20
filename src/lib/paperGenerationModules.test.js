import test from "node:test";
import assert from "node:assert/strict";
import { isPaperBuddy, moduleCatalogFor, resolveBuddyModules } from "./buddyModules.js";

const paperBuddy = {
  id: "custom_paper",
  custom: true,
  name: "论文搭子",
  slogan: "陪你把论文一点点写出来",
  sections: ["今天", "协同", "资料", "画像"],
  modules: [
    { id: "ft_paper", label: "修改论文", type: "assistant", mode: "paper", icon: "book-open", instructions: "逐句对照文献修改论文" },
    { id: "ft_search", label: "文献检索", type: "assistant", mode: "guide", icon: "book-open", instructions: "根据论文句子检索相关学术文献" },
  ],
};

test("论文搭子固定目录为生成论文、论文修改、文献检索、资料、协同", () => {
  assert.equal(isPaperBuddy(paperBuddy), true);
  const modules = resolveBuddyModules(paperBuddy, null);
  assert.deepEqual(modules.map((item) => item.label), ["生成论文", "论文修改", "文献检索", "资料", "协同"]);
  assert.deepEqual(modules.map((item) => item.type), ["paper_generate", "assistant", "assistant", "custom_materials", "collab"]);
  assert.equal(modules[1].mode, "paper");
  assert.equal(modules[2].mode, "guide");
  // 复用已有的论文修改与文献检索模块，保留原 ID 与配置
  assert.equal(modules[1].id, "ft_paper");
  assert.equal(modules[2].id, "ft_search");
  assert.equal(modules[1].builtin, false);
  assert.equal(modules[2].builtin, false);
  assert.equal(modules[0].type === "paper_generate" && modules.filter((item) => item.type === "paper_generate").length, 1);
});

test("论文搭子旧布局里的其它栏目会被删除", () => {
  const saved = resolveBuddyModules(paperBuddy, {
    layout: {
      modules: [
        { id: "今天" },
        { id: "协同" },
        { id: "my_notes", label: "笔记", type: "notes", icon: "sticky-note", hint: "自己加的" },
        { id: "ft_paper", label: "修改论文", type: "assistant", mode: "paper", icon: "book-open", instructions: "逐句对照文献修改论文" },
        { id: "资料" },
        { id: "画像" },
        { id: "ft_search", label: "文献检索", type: "assistant", mode: "guide", icon: "book-open", instructions: "根据论文句子检索相关学术文献" },
      ],
      archived: [{ id: "paper_generate", label: "生成论文", type: "paper_generate", icon: "file-pen-line" }],
    },
  });
  assert.deepEqual(saved.map((item) => item.label), ["生成论文", "论文修改", "文献检索", "资料", "协同"]);
  assert.equal(saved.some((item) => item.id === "今天" || item.id === "画像" || item.id === "my_notes"), false);
  assert.deepEqual(moduleCatalogFor(paperBuddy).map((item) => item.label), ["生成论文", "论文修改", "文献检索", "资料", "协同"]);
});

test("缺少论文修改与文献检索功能时使用稳定的默认模块", () => {
  const bare = { id: "custom_paper_bare", custom: true, name: "论文搭子", sections: ["今天", "协同"], modules: [] };
  const modules = resolveBuddyModules(bare, null);
  assert.deepEqual(modules.map((item) => item.label), ["生成论文", "论文修改", "文献检索", "资料", "协同"]);
  assert.equal(modules[1].id, "paper_revision");
  assert.equal(modules[2].id, "paper_literature_search");
  assert.equal(modules[1].mode, "paper");
  assert.equal(modules[2].mode, "guide");
});

test("没有论文功能的搭子不会被塞入生成论文", () => {
  const photography = { id: "custom_photo", custom: true, name: "摄影搭子", slogan: "每周拍一个主题", sections: ["今天", "协同"], modules: [] };
  assert.equal(isPaperBuddy(photography), false);
  assert.equal(resolveBuddyModules(photography, null).some((item) => item.type === "paper_generate"), false);
});

test("名称或设定含论文的搭子也会被识别为论文搭子", () => {
  assert.equal(isPaperBuddy({ custom: true, name: "论文搭子", modules: [] }), true);
  assert.equal(isPaperBuddy({ custom: true, name: "学术写作搭子", modules: [] }), true);
  assert.equal(isPaperBuddy({ custom: true, name: "读书搭子", slogan: "一起读书", modules: [] }), false);
});
