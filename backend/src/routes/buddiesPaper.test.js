import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeFeatureArtifact, sanitizePaperResult } from "./buddies.js";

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
