import test from "node:test";
import assert from "node:assert/strict";
import {
  filterPaperMaterials,
  formatGeneratedPaperText,
  outlineForPayload,
  paperFeatureFromModules,
  paperTextStats,
} from "./paperGeneration.js";

test("定位论文修改功能并忽略口语和引导功能", () => {
  const modules = [
    { id: "chat", type: "chat" },
    { id: "ft_lang", type: "assistant", mode: "language", label: "英语口语" },
    { id: "ft_guide", type: "assistant", mode: "guide", label: "文献检索" },
    { id: "ft_paper", type: "assistant", mode: "paper", label: "修改论文" },
  ];
  assert.equal(paperFeatureFromModules(modules).id, "ft_paper");
  assert.equal(paperFeatureFromModules(modules.filter((item) => item.id !== "ft_paper")), null);
  // 旧版功能只有名称也识别为论文修改
  assert.equal(
    paperFeatureFromModules([{ id: "old", type: "assistant", mode: "guide", label: "修改论文" }]).id,
    "old"
  );
});

test("结构载荷只保留可编辑字段并过滤空标题", () => {
  const outline = outlineForPayload([
    {
      id: "s1",
      title: "  一、绪论  ",
      purpose: "  研究背景与问题  ",
      points: [" 要点一 ", "", "要点二"],
      evidence: "访谈记录",
      sources: ["访谈资料", ""],
      word_count: 800.4,
      extra: "丢弃",
    },
    { title: "  " },
  ]);
  assert.equal(outline.length, 1);
  assert.equal(outline[0].title, "一、绪论");
  assert.equal(outline[0].purpose, "研究背景与问题");
  assert.deepEqual(outline[0].points, ["要点一", "要点二"]);
  assert.equal(outline[0].word_count, 800);
  assert.equal("extra" in outline[0], false);
});

test("把生成的初步方案整理为可同步到论文修改的纯文本", () => {
  const text = formatGeneratedPaperText({
    title: "人工智能对高校教学的影响",
    abstract: "本文讨论人工智能在高校教学中的应用。",
    keywords: ["人工智能", "高校教学"],
    sections: [
      { title: "一、绪论", content: "第一段内容。\n\n第二段内容。" },
      { title: "二、结论", content: "总结全文。" },
    ],
    references: [
      { authors: "张三", title: "智慧教育研究", source: "教育研究", year: "2025", url: "https://example.com/a" },
      { title: "无作者来源" },
    ],
  });
  assert.match(text, /人工智能对高校教学的影响/);
  assert.match(text, /摘要\n本文讨论/);
  assert.match(text, /关键词：人工智能；高校教学/);
  assert.match(text, /一、绪论\n第一段内容。\n\n第二段内容。/);
  assert.match(text, /二、结论\n总结全文。/);
  assert.match(text, /参考文献\n\[1\] 张三\. 智慧教育研究\. 教育研究, 2025\. https:\/\/example\.com\/a/);
  assert.match(text, /\[2\] 无作者来源/);
});

test("只有结构没有正文时也能整理为可读文本", () => {
  const text = formatGeneratedPaperText({
    title: "研究方案",
    outline: [
      { title: "一、问题提出", purpose: "说明研究问题" },
      { title: "二、研究方法", purpose: "说明数据来源" },
    ],
  });
  assert.match(text, /研究方案/);
  assert.match(text, /一、问题提出\n说明研究问题/);
  assert.match(text, /二、研究方法\n说明数据来源/);
});

test("资料库本地筛选与方案字数统计", () => {
  const materials = [{ name: "访谈记录.pdf" }, { name: "政策文件.docx" }, { name: "Survey Data.csv" }];
  assert.equal(filterPaperMaterials(materials, "").length, 3);
  assert.equal(filterPaperMaterials(materials, "访谈")[0].name, "访谈记录.pdf");
  assert.equal(filterPaperMaterials(materials, "survey")[0].name, "Survey Data.csv");
  assert.equal(filterPaperMaterials(materials, "不存在").length, 0);

  const stats = paperTextStats({
    title: "标题",
    abstract: "摘要内容",
    sections: [{ title: "一", content: "正文内容" }],
    references: [{ title: "文献" }],
    outline: [{ title: "一" }],
  });
  assert.ok(stats.chars > 10);
  assert.equal(stats.sections, 1);
  assert.equal(stats.references, 1);
  assert.equal(stats.outline, 1);
});
