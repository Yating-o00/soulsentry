import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPaperResearchQueries,
  classifyPaperSource,
  collectPaperResearch,
  crossrefItemToReference,
  formatPaperResearchContext,
  normalizePaperReferenceUrl,
  openAlexWorkToReference,
  rankPaperReferences,
  reconstructOpenAlexAbstract,
} from "./paperResearch.js";

test("外部来源按学术/官方/机构/低可信分级", () => {
  assert.equal(classifyPaperSource("https://doi.org/10.1000/xyz123").tier, "academic");
  assert.equal(classifyPaperSource("https://www.cnki.net/kcms/detail/1.html").tier, "academic");
  assert.equal(classifyPaperSource("https://www.stats.gov.cn/sj/zxfb/202401/t20240101_123.html").tier, "official");
  assert.equal(classifyPaperSource("https://www.worldbank.org/en/publication/report").tier, "official");
  assert.equal(classifyPaperSource("https://www.tsinghua.edu.cn/info/1002/1234.htm").tier, "institution");
  assert.equal(classifyPaperSource("https://baike.baidu.com/item/人工智能").tier, "low");
  assert.equal(classifyPaperSource("https://www.zhihu.com/question/123").tier, "low");
  assert.equal(classifyPaperSource("https://news.example.com/article/1").tier, "other");
  assert.equal(classifyPaperSource("javascript:alert(1)").tier, "other");
});

test("论文外部检索会拆成学术文献、权威数据、政策报告与国际研究四路", () => {
  const queries = buildPaperResearchQueries({ topic: "短视频使用与大学生睡眠质量", requirements: "课程论文" });
  assert.equal(queries.length, 4);
  assert.deepEqual(queries.map((item) => item.key), ["academic", "data", "policy", "international"]);
  for (const item of queries) assert.match(item.query, /短视频使用与大学生睡眠质量/);
  assert.match(queries[0].query, /DOI/);
  assert.match(queries[1].query, /国家统计局/);
  assert.match(queries[2].query, /政策文件/);
  assert.match(queries[3].query, /systematic review/);
  assert.deepEqual(buildPaperResearchQueries({ topic: " " }), []);
});

test("OpenAlex 倒排摘要按位置还原，并保留中文连续文本", () => {
  const abstract = reconstructOpenAlexAbstract({
    人工智能: [2],
    推动: [3],
    "higher": [0],
    "education": [1],
    发展: [4],
  });
  assert.equal(abstract, "higher education 人工智能推动发展");
});

test("OpenAlex work 转成可追溯参考文献", () => {
  const work = {
    display_name: "Artificial Intelligence in Higher Education",
    publication_year: 2024,
    doi: "https://doi.org/10.1000/ai-education",
    authorships: [
      { author: { display_name: "Alice Zhang" } },
      { author: { display_name: "Bob Li" } },
      { author: { display_name: "Carol Wang" } },
      { author: { display_name: "David Chen" } },
    ],
    primary_location: { source: { display_name: "Journal of Educational Technology" } },
    cited_by_count: 42,
    abstract_inverted_index: {
      Research: [0],
      shows: [1],
      AI: [2],
      improves: [3],
      feedback: [4],
    },
  };
  const ref = openAlexWorkToReference(work);
  assert.equal(ref.title, "Artificial Intelligence in Higher Education");
  assert.equal(ref.authors, "Alice Zhang, Bob Li, Carol Wang 等");
  assert.equal(ref.year, "2024");
  assert.equal(ref.source, "Journal of Educational Technology");
  assert.equal(ref.url, "https://doi.org/10.1000/ai-education");
  assert.equal(ref.quality, "学术期刊/数据库");
  assert.equal(ref.cited_by_count, 42);
  assert.match(ref.conclusion, /AI improves feedback/);
  assert.equal(ref.quote_source, "OpenAlex 摘要");
  assert.equal(openAlexWorkToReference({ display_name: "无链接", publication_year: 2024 }), null);
});

test("Crossref 条目转成可追溯参考文献", () => {
  const ref = crossrefItemToReference({
    title: ["短视频使用与大学生睡眠质量的关系"],
    DOI: "10.1000/sleep-1",
    author: [
      { given: "Mei", family: "Wang" },
      { given: "Jun", family: "Li" },
    ],
    issued: { "date-parts": [[2024, 5, 1]] },
    "container-title": ["中国健康心理学杂志"],
    abstract: " <jats:p>本文调查了短视频使用与大学生睡眠质量之间的关系，发现使用时长与睡眠质量显著负相关。</jats:p> ",
    "is-referenced-by-count": 18,
  });
  assert.equal(ref.title, "短视频使用与大学生睡眠质量的关系");
  assert.equal(ref.authors, "Mei Wang, Jun Li");
  assert.equal(ref.year, "2024");
  assert.equal(ref.source, "中国健康心理学杂志");
  assert.equal(ref.url, "https://doi.org/10.1000/sleep-1");
  assert.equal(ref.quality, "学术期刊/数据库");
  assert.equal(ref.cited_by_count, 18);
  assert.match(ref.quote, /短视频使用与大学生睡眠质量/);
  assert.equal(ref.quote_source, "Crossref 摘要");
  assert.equal(crossrefItemToReference({ title: [""], DOI: "10.1/x" }), null);
});

test("参考文献去重并优先官方统计与学术来源，过滤低可信链接", () => {
  assert.equal(
    normalizePaperReferenceUrl("http://dx.doi.org/10.1000/abc/?utm_source=x"),
    "https://doi.org/10.1000/abc"
  );
  const ranked = rankPaperReferences([
    { title: "内容农场解读", url: "https://baike.baidu.com/item/ai" },
    { title: "综合新闻", url: "https://news.example.com/article/1" },
    { title: "期刊论文", url: "https://doi.org/10.1000/abc", cited_by_count: 5 },
    { title: "期刊论文重复", url: "http://dx.doi.org/10.1000/abc/?utm_source=feed" },
    { title: "国家统计局年鉴", url: "https://www.stats.gov.cn/sj/ndsj/2024/indexch.htm" },
    { title: "高校研究报告", url: "https://www.pku.edu.cn/report/2024" },
  ]);
  assert.deepEqual(
    ranked.map((item) => item.title),
    ["国家统计局年鉴", "期刊论文", "高校研究报告", "综合新闻"]
  );
  assert.equal(ranked[0].source_type, "official");
  assert.equal(ranked[1].quality, "学术期刊/数据库");
  assert.ok(ranked.every((item) => !/baidu|zhihu/.test(item.url)));
});

test("多路检索聚合保留成功来源、容忍单路失败并整理专业上下文", async () => {
  const seenQueries = [];
  const search = async ({ query }) => {
    seenQueries.push(query);
    if (query.includes("政策文件")) throw new Error("search down");
    if (query.includes("官方统计")) {
      return {
        answer: "国家统计局 2024 年发布高等教育相关统计。",
        references: [
          { title: "2024 年统计公报", url: "https://www.stats.gov.cn/sj/zxfb/202402/t20240229_123.html" },
          { title: "百科词条", url: "https://baike.baidu.com/item/教育" },
        ],
      };
    }
    if (query.includes("systematic review")) {
      return {
        answer: "国际综述提示样本量与方法差异。",
        references: [{ title: "国际综述", url: "https://www.tsinghua.edu.cn/review/2024" }],
      };
    }
    return {
      answer: "多篇核心期刊讨论 AI 教学反馈。",
      references: [{ title: "期刊论文", url: "https://doi.org/10.1000/paper-1" }],
    };
  };
  const scholarlySearch = async () => [
    {
      title: "OpenAlex 论文",
      authors: "Zhang et al.",
      year: "2023",
      source: "Computers & Education",
      url: "https://doi.org/10.1000/openalex-1",
      conclusion: "AI feedback improves writing.",
      quality: "学术期刊/数据库",
      source_type: "academic",
      cited_by_count: 12,
    },
  ];
  const result = await collectPaperResearch({
    topic: "人工智能对高校教学的影响",
    requirements: "课程论文",
    search,
    scholarlySearch,
  });
  assert.equal(seenQueries.length, 4);
  assert.ok(seenQueries.every((query) => query.includes("人工智能对高校教学的影响")));
  assert.equal(result.failed, 1);
  assert.equal(result.webCount, 3);
  assert.equal(result.scholarlyCount, 1);
  assert.match(result.answer, /OpenAlex/);
  assert.match(result.answer, /国家统计局 2024 年发布/);
  assert.match(result.answer, /国际综述提示样本量/);
  assert.match(result.answer, /联网检索·学术文献/);
  assert.ok(result.references.some((ref) => ref.url.includes("stats.gov.cn")));
  assert.ok(result.references.some((ref) => ref.url.includes("openalex-1")));
  assert.ok(result.references.every((ref) => !ref.url.includes("baidu")));
  assert.equal(result.references[0].source_type, "official");
});

test("专业检索上下文受长度限制并包含摘要要点", () => {
  const context = formatPaperResearchContext({
    sections: [{ key: "academic", label: "学术文献", answer: "很长的联网检索答案".repeat(500) }],
    scholarly: [
      {
        title: "Paper A",
        authors: "Smith",
        year: "2024",
        source: "Nature",
        url: "https://doi.org/10.1000/a",
        conclusion: "摘要要点",
      },
    ],
    maxChars: 1200,
  });
  assert.ok(context.length <= 1200);
  assert.match(context, /Paper A/);
  assert.match(context, /摘要要点/);
  assert.match(context, /学术文献/);
});
