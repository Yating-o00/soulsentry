import test from "node:test";
import assert from "node:assert/strict";
import {
  abstractToText,
  clearPaperMetadataCache,
  enrichPaperResult,
  pickQuoteSentence,
  titleSimilarity,
} from "./paperMetadata.js";

test("Crossref 摘要去掉 JATS 标签后保留完整句子", () => {
  const text = abstractToText(
    "<jats:title>Abstract</jats:title><jats:p>The method improves accuracy. It reconstructs the fiber.</jats:p>"
  );
  assert.equal(text, "The method improves accuracy. It reconstructs the fiber.");
});

test("标题相似度能匹配同一篇文献的不同写法", () => {
  assert.equal(
    titleSimilarity(
      "Digital holographic microtomography for geometric parameter measurement of optical fiber",
      "Digital holographic microtomography for geometric parameter measurement of optical fibers"
    ) > 0.8,
    true
  );
});

test("原文句优先选与选中内容最相关的一句", () => {
  const abstract = "The setup is compact. Numerical compensation corrects lateral and axial motion during rotation. Results show fiber structures.";
  const quote = pickQuoteSentence(abstract, "rotation motion compensation axial");
  assert.equal(quote, "Numerical compensation corrects lateral and axial motion during rotation.");
});

test("Crossref 429 后会重试一次而不是直接丢失链接", async () => {
  clearPaperMetadataCache();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) return new Response("rate limited", { status: 429 });
    return new Response(JSON.stringify({
      message: {
        items: [{
          DOI: "10.1000/retry",
          title: ["Retryable Crossref Paper"],
          abstract: "<jats:p>Retry enrichment returns the exact source sentence.</jats:p>",
          "container-title": ["Test Journal"],
          issued: { "date-parts": [[2024]] },
        }],
      },
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = { sentence_detail: { refs: [{ title: "Retryable Crossref Paper" }] }, literature: [] };
    await enrichPaperResult(result, { query: "retry enrichment" });
    const ref = result.sentence_detail.refs[0];
    assert.ok(calls >= 2);
    assert.equal(ref.url, "https://doi.org/10.1000/retry");
    assert.match(ref.quote, /exact source sentence/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("引用缺少链接和原文句时会用 Crossref 元数据补全", async () => {
  clearPaperMetadataCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    message: {
      items: [{
        DOI: "10.1117/1.3242833",
        title: ["Rotation error correction by numerical focus adjustment in tomographic phase microscopy"],
        abstract: "<jats:p>Numerical focus adjustment corrects rotation errors. The method is validated on optical fibers.</jats:p>",
        "container-title": ["Optical Engineering"],
        issued: { "date-parts": [[2009]] },
        author: [{ family: "Jeon", given: "J." }, { family: "Hong", given: "K." }],
      }],
    },
  }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const result = {
      sentence_detail: {
        refs: [{ title: "Rotation error correction by numerical focus adjustment in tomographic phase microscopy", authors: "", year: "", conclusion: "" }],
      },
      literature: [],
    };
    await enrichPaperResult(result, { query: "rotation error correction" });
    const ref = result.sentence_detail.refs[0];
    assert.equal(ref.url, "https://doi.org/10.1117/1.3242833");
    assert.match(ref.quote, /Numerical focus adjustment corrects rotation errors/);
    assert.equal(ref.quote_source, "原文摘要");
    assert.equal(ref.source, "Optical Engineering");
    assert.equal(ref.year, "2009");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
