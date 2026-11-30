import test from "node:test";
import assert from "node:assert/strict";
import { sanitizePaperResult } from "./buddies.js";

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
  assert.deepEqual(result, { reply: "", title: "", literature: [], sentence_flags: [], sentence_detail: null, next_section: null });
});
