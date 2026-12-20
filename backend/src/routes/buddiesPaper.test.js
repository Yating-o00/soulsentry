import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPrompt, sanitizeFeatureArtifact, sanitizePaperGenerationResult, sanitizePaperResult } from "./buddies.js";

test("论文结果清洗保留文献、句子标记与下一节框架", () => {
  const result = sanitizePaperResult({
    reply: "  已分析  ",
    title: "论文分析",
    literature: [
      {
        title: "Example Study",
        authors: "Smith et al. (2021)",
        year: "2021",
        conclusion: "X significantly affects Y.",
        url: "https://example.com/paper",
        source: "Journal of Examples",
      },
      { title: "", authors: "", conclusion: "" },
    ],
    sentence_flags: [
      { paragraph_index: 0, sentence_index: 1, status: "needs_support", note: "需要文献" },
      { paragraph_index: 1, sentence_index: 0, status: "supported", refs: [{ authors: "Smith et al. (2021)", conclusion: "X affects Y" }] },
    ],
    sentence_detail: {
      refs: [{ authors: "Smith et al. (2021)", conclusion: "X affects Y", url: "https://example.com/paper" }],
      rewrites: [
        { text: "Rewrite one.", tone: "formal", journal: "top economics" },
        { text: "", tone: "", journal: "" },
      ],
      transition_note: "Add a bridge.",
    },
    next_section: {
      heading: "Mechanism",
      outline: [
        { point: "Explain channel A.", evidence_needed: "empirical test", citation_position: "after first sentence", suggested_search: "channel A empirical" },
      ],
    },
  });

  assert.equal(result.reply, "已分析");
  assert.equal(result.literature.length, 1);
  assert.equal(result.literature[0].url, "https://example.com/paper");
  assert.equal(result.sentence_flags.length, 2);
  assert.equal(result.sentence_flags[0].status, "needs_support");
  assert.equal(result.sentence_flags[1].refs.length, 1);
  assert.equal(result.sentence_detail.rewrites.length, 1);
  assert.equal(result.sentence_detail.rewrites[0].text, "Rewrite one.");
  assert.equal(result.next_section.heading, "Mechanism");
  assert.equal(result.next_section.outline[0].suggested_search, "channel A empirical");
});

test("不安全的论文来源链接会被丢弃", () => {
  const result = sanitizePaperResult({
    literature: [{ title: "Bad", url: "javascript:alert(1)", conclusion: "..." }],
    sentence_flags: [{ paragraph_index: 0, sentence_index: 0, refs: [{ authors: "Local", conclusion: "...", url: "http://localhost:3000/paper" }] }],
  });
  assert.equal(result.literature[0].url, null);
  assert.equal(result.sentence_flags[0].refs[0].url, null);
});

test("空输入返回安全默认值", () => {
  const result = sanitizePaperResult(null);
  assert.deepEqual(result, { reply: "", title: "", literature: [], sentence_flags: [], sentence_detail: null, next_section: null, continuation: "" });
});

test("逐句标记保留作者年份、文献标题与改写建议", () => {
  const result = sanitizePaperResult({
    sentence_flags: [
      {
        paragraph_index: 2,
        sentence_index: 1,
        status: "stuck",
        note: "断言缺依据",
        refs: [{ title: "Digital Divide", authors: "Smith et al.", year: "2021", conclusion: "宽带接入影响收入", quote: "Broadband access is associated with higher household income.", quote_source: "原文摘要", url: "https://example.com/paper" }],
        rewrites: [{ text: "现有研究提示……", tone: "克制陈述", journal: "综合社科" }],
      },
    ],
    continuation: "  下一段正文  ",
  });
  const flag = result.sentence_flags[0];
  assert.equal(flag.paragraph_index, 2);
  assert.equal(flag.refs[0].year, "2021");
  assert.equal(flag.refs[0].title, "Digital Divide");
  assert.equal(flag.refs[0].quote, "Broadband access is associated with higher household income.");
  assert.equal(flag.refs[0].quote_source, "原文摘要");
  assert.equal(flag.rewrites[0].tone, "克制陈述");
  assert.equal(flag.rewrites[0].journal, "综合社科");
  assert.equal(result.continuation, "下一段正文");
});

test("紧凑逐句状态表会展开成 flags，并与详细 flags 合并", () => {
  const result = sanitizePaperResult({
    sentence_status: {
      "0-0": "s",
      "0-1": "n",
      "1-0": "x",
      "bad-key": "s",
      "1-1": "unknown",
    },
    sentence_flags: [
      {
        paragraph_index: 1,
        sentence_index: 0,
        status: "stuck",
        note: "缺证据",
        rewrites: [{ text: "改写版", tone: "克制", journal: "综合社科" }],
      },
    ],
  });
  assert.deepEqual(
    result.sentence_flags.map((flag) => [flag.paragraph_index, flag.sentence_index, flag.status]),
    [[0, 0, "supported"], [0, 1, "needs_support"], [1, 0, "stuck"]]
  );
  assert.equal(result.sentence_flags[2].rewrites[0].text, "改写版");
});

test("同一句在状态表与详细 flags 中重复时，以详细 flags 为准", () => {
  const result = sanitizePaperResult({
    sentence_status: { "0-0": "s" },
    sentence_flags: [{ paragraph_index: 0, sentence_index: 0, status: "needs_support", note: "补引用" }],
  });
  assert.equal(result.sentence_flags.length, 1);
  assert.equal(result.sentence_flags[0].status, "needs_support");
  assert.equal(result.sentence_flags[0].note, "补引用");
});

test("案例结构化字段会被清洗并保留", () => {
  const artifact = sanitizeFeatureArtifact({
    title: "指导案例",
    cards: [{
      title: "张某诉某公司案",
      kind: "案例",
      sections: [
        { label: "案号", value: "（2025）京01民终123号" },
        { label: "法院", value: "北京市第一中级人民法院" },
        { label: "", value: "丢弃" },
      ],
    }],
  });
  assert.deepEqual(artifact.cards[0].sections, [
    { label: "案号", value: "（2025）京01民终123号" },
    { label: "法院", value: "北京市第一中级人民法院" },
  ]);
});

test("论文生成结构清洗保留章节、来源并过滤危险链接", () => {
  const result = sanitizePaperGenerationResult({
    reply: "  已整理结构  ",
    title: "人工智能对高校教学的影响",
    abstract: "研究思路",
    keywords: ["人工智能", "高校教学", ""],
    outline: [
      {
        id: "s1",
        title: "一、绪论",
        purpose: "提出研究问题",
        points: ["背景", "问题"],
        evidence: "访谈记录",
        sources: ["访谈记录.pdf"],
        word_count: 900,
      },
      { title: "" },
    ],
    references: [
      { title: "智慧教育研究", authors: "张三", year: "2025", url: "https://example.com/paper", conclusion: "AI 改善教学反馈" },
      { title: "危险链接", url: "javascript:alert(1)" },
    ],
    material_usage: ["访谈记录.pdf 用于绪论"],
    notes: ["数据需核对"],
  }, { action: "outline" });
  assert.equal(result.action, "outline");
  assert.equal(result.title, "人工智能对高校教学的影响");
  assert.equal(result.keywords.length, 2);
  assert.equal(result.outline.length, 1);
  assert.equal(result.outline[0].title, "一、绪论");
  assert.deepEqual(result.outline[0].points, ["背景", "问题"]);
  assert.equal(result.outline[0].word_count, 900);
  assert.equal(result.references.length, 2);
  assert.equal(result.references[0].url, "https://example.com/paper");
  assert.equal(result.references[1].url, null);
  assert.deepEqual(result.material_usage, ["访谈记录.pdf 用于绪论"]);
  assert.deepEqual(result.notes, ["数据需核对"]);
});

test("论文生成方案清洗保留正文段落与章节", () => {
  const result = sanitizePaperGenerationResult({
    title: "论文题目",
    abstract: "摘要内容",
    keywords: ["关键词一"],
    sections: [
      { title: "一、绪论", content: "第一段。\n\n第二段。", citations: ["来源一", ""] },
      { title: "", content: "" },
    ],
  }, { action: "draft" });
  assert.equal(result.action, "draft");
  assert.equal(result.sections.length, 1);
  assert.equal(result.sections[0].title, "一、绪论");
  assert.equal(result.sections[0].content, "第一段。\n\n第二段。");
  assert.deepEqual(result.sections[0].citations, ["来源一"]);
  assert.equal(result.outline.length, 0);
});

test("论文生成提示词同时带入主题、资料库与联网来源，并区分结构与方案两步", () => {
  const buddyMeta = {
    name: "论文搭子",
    custom: true,
    slogan: "陪你把论文写出来",
    materialContext: "【访谈记录.pdf】（全文）\n受访教师认为 AI 能节省备课时间。",
    materialCatalog: "资料库共 1 份资料：\n1. 访谈记录.pdf（1200 字，资料库）",
    materialTotal: 1,
    materialUsed: [{ name: "访谈记录.pdf", mode: "full" }],
    webContext: "公开网页资料：某高校发布 AI 教学白皮书。",
    feature: { label: "生成论文", mode: "paper_generate" },
  };
  const outline = buildAgentPrompt("custom_paper", "paper_generate", {
    action: "outline",
    topic: "人工智能对高校教学的影响",
    requirements: "课程论文；3000 字",
  }, "温柔陪伴型", {}, buddyMeta);
  assert.match(outline.systemPrompt, /资料库/);
  assert.match(outline.systemPrompt, /不编造/);
  assert.match(outline.prompt, /人工智能对高校教学的影响/);
  assert.match(outline.prompt, /访谈记录\.pdf/);
  assert.match(outline.prompt, /outline/);
  assert.match(outline.prompt, /references/);
  assert.match(outline.prompt, /不要在这一步写论文正文/);
  assert.match(outline.systemPrompt, /某高校发布 AI 教学白皮书/);

  const draft = buildAgentPrompt("custom_paper", "paper_generate", {
    action: "draft",
    topic: "人工智能对高校教学的影响",
    outline: [{ title: "一、绪论", purpose: "提出研究问题" }],
  }, "温柔陪伴型", {}, buddyMeta);
  assert.match(draft.prompt, /一、绪论/);
  assert.match(draft.prompt, /sections/);
  assert.match(draft.prompt, /abstract/);
  assert.match(draft.prompt, /【资料：文件名】/);
});

test("论文生成结果保留专业性指导与数据来源并过滤危险链接", () => {
  const result = sanitizePaperGenerationResult({
    reply: "已给出专业指导",
    professional_advice: ["先补国家统计局年度数据", "  ", "研究方法要写清数据口径与局限"],
    data_sources: [
      {
        name: "中国统计年鉴 2024",
        publisher: "国家统计局",
        year: "2024",
        url: "https://www.stats.gov.cn/sj/ndsj/2024/indexch.htm",
        quality: "官方统计",
        usage: "支撑绪论中的宏观背景",
      },
      { name: "危险来源", url: "javascript:alert(1)", quality: "公开来源" },
      { name: "", publisher: "", year: "2024" },
    ],
  }, { action: "draft" });
  assert.deepEqual(result.professional_advice, ["先补国家统计局年度数据", "研究方法要写清数据口径与局限"]);
  assert.equal(result.data_sources.length, 2);
  assert.equal(result.data_sources[0].publisher, "国家统计局");
  assert.equal(result.data_sources[0].source_type, "official");
  assert.equal(result.data_sources[1].url, null);
  assert.deepEqual(sanitizePaperGenerationResult(null).professional_advice, []);
  assert.deepEqual(sanitizePaperGenerationResult(null).data_sources, []);
});

test("论文生成提示词要求高质量外部来源与专业性指导，并支持按说明调整方案", () => {
  const buddyMeta = {
    name: "论文搭子",
    custom: true,
    slogan: "陪你把论文写出来",
    materialContext: "",
    webContext: "可引用外部来源：\n1. [官方统计/政府/国际组织] 中国教育统计公报: https://www.moe.gov.cn/example.html",
    feature: { label: "生成论文", mode: "paper_generate" },
  };
  const outline = buildAgentPrompt("custom_paper", "paper_generate", {
    action: "outline",
    topic: "人工智能对高校教学的影响",
    requirements: "课程论文",
  }, "温柔陪伴型", {}, buddyMeta);
  assert.match(outline.systemPrompt, /同行评议/);
  assert.match(outline.systemPrompt, /官方统计/);
  assert.match(outline.systemPrompt, /内容农场/);
  assert.match(outline.systemPrompt, /可引用外部来源/);
  assert.match(outline.prompt, /data_sources/);
  assert.match(outline.prompt, /professional_advice/);
  assert.match(outline.prompt, /\[1\]\[2\]/);

  const draft = buildAgentPrompt("custom_paper", "paper_generate", {
    action: "draft",
    topic: "人工智能对高校教学的影响",
    outline: [{ title: "一、绪论", purpose: "提出研究问题" }],
    revision_instruction: "补充近三年权威数据，并把研究方法写具体",
    current_draft: {
      title: "旧题目",
      abstract: "旧摘要",
      sections: [{ title: "一、绪论", content: "旧正文内容" }],
    },
  }, "温柔陪伴型", {}, buddyMeta);
  assert.match(draft.prompt, /补充近三年权威数据/);
  assert.match(draft.prompt, /旧正文内容/);
  assert.match(draft.prompt, /data_sources/);
  assert.match(draft.prompt, /professional_advice/);
  assert.match(draft.prompt, /每节正文 260-500 字/);
});
