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
  ],
};

test("论文搭子会自动获得生成论文模块，并排在修改论文前面", () => {
  assert.equal(isPaperBuddy(paperBuddy), true);
  const modules = resolveBuddyModules(paperBuddy, null);
  const labels = modules.map((item) => item.label);
  assert.ok(labels.includes("生成论文"));
  assert.ok(labels.includes("修改论文"));
  assert.ok(labels.indexOf("生成论文") < labels.indexOf("修改论文"));
  assert.equal(modules.filter((item) => item.type === "paper_generate").length, 1);
});

test("论文搭子旧布局也会补上生成论文，主动收起后不再强制出现", () => {
  const saved = resolveBuddyModules(paperBuddy, {
    layout: {
      modules: [
        { id: "今天" },
        { id: "协同" },
        { id: "ft_paper", label: "修改论文", type: "assistant", mode: "paper", icon: "book-open", instructions: "逐句对照文献修改论文" },
        { id: "资料" },
        { id: "画像" },
      ],
    },
  });
  assert.ok(saved.some((item) => item.type === "paper_generate"));
  assert.ok(saved.some((item) => item.type === "paper_generate") && saved.some((item) => item.id === "ft_paper"));
  assert.ok(saved.findIndex((item) => item.type === "paper_generate") < saved.findIndex((item) => item.id === "ft_paper"));

  const archived = resolveBuddyModules(paperBuddy, {
    layout: {
      modules: [
        { id: "今天" },
        { id: "协同" },
        { id: "ft_paper", label: "修改论文", type: "assistant", mode: "paper", icon: "book-open", instructions: "逐句对照文献修改论文" },
        { id: "资料" },
      ],
      archived: [{ id: "paper_generate", label: "生成论文", type: "paper_generate", icon: "file-pen-line" }],
    },
  });
  assert.equal(archived.some((item) => item.type === "paper_generate"), false);
  assert.ok(moduleCatalogFor(paperBuddy).some((item) => item.type === "paper_generate"));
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
