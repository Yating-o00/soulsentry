// 论文搭子 · 专业外部检索：
// 1) 联网多路检索：学术文献、权威数据与统计、政策与权威报告、国际研究证据；
// 2) OpenAlex + Crossref 学术数据库直连检索：返回真实 DOI、期刊、年份、摘要与被引量；
// 3) 按来源可信度分级、去重和排序，过滤内容农场/百科/问答社区等低可信来源。
import { FEATURE_TEXT_MODELS, invokeKimiWebSearch } from "../lib/kimi.js";
import { abstractToText, pickQuoteSentence } from "./paperMetadata.js";

const ACADEMIC_HOSTS = [
  "doi.org",
  "cnki.net",
  "cnki.com.cn",
  "wanfangdata.com.cn",
  "cqvip.com",
  "pubmed.ncbi.nlm.nih.gov",
  "ncbi.nlm.nih.gov",
  "sciencedirect.com",
  "springer.com",
  "link.springer.com",
  "wiley.com",
  "onlinelibrary.wiley.com",
  "tandfonline.com",
  "sagepub.com",
  "journals.sagepub.com",
  "nature.com",
  "science.org",
  "cell.com",
  "ieee.org",
  "acm.org",
  "jstor.org",
  "arxiv.org",
  "ssrn.com",
  "semanticscholar.org",
  "eric.ed.gov",
  "frontiersin.org",
  "mdpi.com",
  "plos.org",
  "journals.plos.org",
  "bmj.com",
  "thelancet.com",
  "nejm.org",
  "jamanetwork.com",
  "annualreviews.org",
  "cambridge.org",
  "academic.oup.com",
  "emerald.com",
  "scielo.org",
  "researchgate.net",
  "webofscience.com",
  "clarivate.com",
  "proquest.com",
  "ebsco.com",
];

// 国家统计局/部委（*.gov.cn）与国际组织、政府官网。
const OFFICIAL_HOSTS = [
  "gov.cn",
  "gov",
  "gov.uk",
  "gov.au",
  "gov.ca",
  "go.jp",
  "go.kr",
  "gov.in",
  "gov.br",
  "un.org",
  "unesco.org",
  "who.int",
  "worldbank.org",
  "worldbank.org.cn",
  "oecd.org",
  "oecd-ilibrary.org",
  "imf.org",
  "undp.org",
  "unicef.org",
  "ilo.org",
  "wto.org",
  "fao.org",
  "iea.org",
  "unctad.org",
  "unido.org",
  "unfpa.org",
  "unep.org",
  "unhabitat.org",
  "wfp.org",
  "ifc.org",
  "adb.org",
  "aiib.org",
  "europa.eu",
  "cnnic.net.cn",
  "caict.ac.cn",
];

const INSTITUTION_HOSTS = [
  "edu.cn",
  "edu",
  "ac.cn",
  "ac.uk",
  "ac.jp",
  "edu.hk",
  "edu.tw",
  "edu.sg",
  "edu.au",
  "cass.cn",
  "cass.org.cn",
  "weforum.org",
  "pewresearch.org",
  "gallup.com",
  "rand.org",
  "mckinsey.com",
  "mckinsey.com.cn",
  "deloitte.com",
  "pwc.com",
  "ey.com",
  "kpmg.com",
  "bcg.com",
  "accenture.com",
  "statista.com",
  "idc.com",
  "gartner.com",
  "iresearch.cn",
  "iresearch.com.cn",
  "nber.org",
  "brookings.edu",
];

// 内容农场、问答社区、自媒体、文库转载等不作为论文依据。
const LOW_QUALITY_HOSTS = [
  "baidu.com",
  "zhihu.com",
  "docin.com",
  "doc88.com",
  "360doc.com",
  "book118.com",
  "renrendoc.com",
  "taodocs.com",
  "csdn.net",
  "jianshu.com",
  "toutiao.com",
  "weibo.com",
  "xiaohongshu.com",
  "douyin.com",
  "kuaishou.com",
  "bilibili.com",
  "douban.com",
  "wikipedia.org",
  "wikihow.com",
];

const SEARCH_ENGINE_HOST_RE = /(^|\.)(baidu|bing|google|sogou|so|sm|duckduckgo|yahoo|yandex)\.(com|cn|net|com\.cn|org|co\.jp)$/i;

function cleanText(value, max = 300) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function parseHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url;
  } catch {
    return null;
  }
}

function safeHttpUrl(value) {
  const url = parseHttpUrl(value);
  return url ? url.toString() : null;
}

function hostMatches(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

/** 对一条外部来源做可信度分级；低可信来源返回 tier=low，不进入论文依据。 */
export function classifyPaperSource(value) {
  const url = parseHttpUrl(value);
  if (!url) return { tier: "other", label: "公开来源", score: 1 };
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (SEARCH_ENGINE_HOST_RE.test(host) || LOW_QUALITY_HOSTS.some((domain) => hostMatches(host, domain))) {
    return { tier: "low", label: "低可信来源", score: 0 };
  }
  if (OFFICIAL_HOSTS.some((domain) => hostMatches(host, domain))) {
    return { tier: "official", label: "官方统计/政府/国际组织", score: 4 };
  }
  if (ACADEMIC_HOSTS.some((domain) => hostMatches(host, domain))) {
    return { tier: "academic", label: "学术期刊/数据库", score: 3 };
  }
  if (INSTITUTION_HOSTS.some((domain) => hostMatches(host, domain))) {
    return { tier: "institution", label: "高校/权威研究机构", score: 2 };
  }
  return { tier: "other", label: "公开来源", score: 1 };
}

/** 生成多路外部检索查询：学术文献 / 权威数据 / 政策与报告 / 国际研究。 */
export function buildPaperResearchQueries({ topic = "", requirements = "" } = {}) {
  const cleanTopic = cleanText(topic, 120);
  if (!cleanTopic) return [];
  const req = cleanText(requirements, 80);
  const shortReq = req && req.length <= 48 ? req : "";
  const makeQuery = (parts) => parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 360);
  return [
    {
      key: "academic",
      label: "学术文献",
      query: makeQuery([cleanTopic, shortReq, "学术研究 文献综述 实证分析 核心期刊 论文 DOI"]),
    },
    {
      key: "data",
      label: "权威数据与统计",
      query: makeQuery([cleanTopic, "官方统计数据 指标 年度 年鉴 调查报告 国家统计局 教育部 世界银行 OECD"]),
    },
    {
      key: "policy",
      label: "政策与权威报告",
      query: makeQuery([cleanTopic, "政策文件 白皮书 研究报告 权威机构 官网 发布"]),
    },
    {
      key: "international",
      label: "国际研究证据",
      query: makeQuery([cleanTopic, "systematic review meta-analysis empirical study official statistics report"]),
    },
  ];
}

/** 把 OpenAlex 的 abstract_inverted_index 还原成可读摘要文本。 */
export function reconstructOpenAlexAbstract(inverted) {
  if (!inverted || typeof inverted !== "object") return "";
  const words = [];
  for (const [word, positions] of Object.entries(inverted)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) {
      if (Number.isInteger(position) && position >= 0) words[position] = word;
    }
  }
  const joined = words.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  // 中文摘要的倒排词之间不需要空格。
  return joined.replace(/([一-鿿])\s+(?=[一-鿿])/g, "$1");
}

function quoteFromAbstract(abstract) {
  const text = String(abstract || "").trim();
  if (!text) return "";
  const sentence = text.match(/^.{20,400}?[.!?。！？](?:\s|$)/);
  return (sentence ? sentence[0] : text.slice(0, 360)).trim().slice(0, 400);
}

function firstHttpUrl(values) {
  for (const value of values) {
    const url = safeHttpUrl(value);
    if (url) return url;
  }
  return null;
}

/** 把 OpenAlex work 转成论文参考文献格式。 */
export function openAlexWorkToReference(work) {
  if (!work || typeof work !== "object") return null;
  const title = cleanText(work.display_name || work.title, 180);
  if (!title) return null;
  const authorNames = (Array.isArray(work.authorships) ? work.authorships : [])
    .map((item) => cleanText(item?.author?.display_name, 80))
    .filter(Boolean);
  const authors = authorNames.length > 3
    ? `${authorNames.slice(0, 3).join(", ")} 等`
    : authorNames.join(", ");
  const year = work.publication_year ? String(work.publication_year) : "";
  const source = cleanText(
    work.primary_location?.source?.display_name
    || work.primary_location?.source?.host_organization_name
    || "",
    90
  );
  const url = firstHttpUrl([
    work.doi,
    work.primary_location?.landing_page_url,
    work.open_access?.oa_url,
  ]);
  if (!url) return null;
  const abstract = reconstructOpenAlexAbstract(work.abstract_inverted_index);
  const quote = quoteFromAbstract(abstract);
  const isPreprint = /\b(arxiv|biorxiv|medrxiv|ssrn|preprint)\b/i.test(`${source} ${url}`);
  return {
    title,
    authors,
    year,
    conclusion: cleanText(abstract, 280),
    quote,
    quote_source: quote ? "OpenAlex 摘要" : "",
    url,
    source,
    quality: isPreprint ? "预印本/学术数据库" : "学术期刊/数据库",
    source_type: "academic",
    cited_by_count: Number(work.cited_by_count) || 0,
  };
}

/** 直连 OpenAlex 检索真实学术文献；失败时返回空数组，不阻塞主流程。 */
export async function fetchOpenAlexWorks({ topic = "", limit = 8, timeoutMs = 6500 } = {}) {
  const query = cleanText(topic, 200);
  if (!query) return [];
  const perPage = Math.max(1, Math.min(12, Number(limit) || 8));
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", query);
  url.searchParams.set("per-page", String(perPage));
  url.searchParams.set("filter", "from_publication_date:2015-01-01");
  url.searchParams.set(
    "select",
    "id,doi,display_name,publication_year,authorships,primary_location,cited_by_count,abstract_inverted_index,open_access,type"
  );
  try {
    const response = await fetch(url, {
      headers: {
        "user-agent": "SoulSentry/1.0 (paper research; mailto:support@soulsentry.cn)",
        accept: "application/json",
      },
      signal: AbortSignal.timeout(Math.max(1500, Number(timeoutMs) || 6500)),
    });
    if (!response.ok) throw new Error(`OPENALEX_HTTP_${response.status}`);
    const data = await response.json();
    return (Array.isArray(data?.results) ? data.results : [])
      .map(openAlexWorkToReference)
      .filter(Boolean);
  } catch (error) {
    console.warn("[paperResearch] OpenAlex 检索失败:", error?.message || error);
    return [];
  }
}

/** 把 Crossref work 转成论文参考文献格式。 */
export function crossrefItemToReference(item) {
  if (!item || typeof item !== "object") return null;
  const title = cleanText(Array.isArray(item.title) ? item.title[0] : item.title, 180);
  if (!title) return null;
  const doi = cleanText(item.DOI, 120);
  const url = doi ? `https://doi.org/${doi}` : firstHttpUrl([item.URL]);
  if (!url) return null;
  const authorNames = (Array.isArray(item.author) ? item.author : [])
    .map((author) => [author?.given, author?.family].filter(Boolean).join(" ") || cleanText(author?.name, 80))
    .filter(Boolean);
  const authors = authorNames.length > 3
    ? `${authorNames.slice(0, 3).join(", ")} 等`
    : authorNames.join(", ");
  const yearParts = item.issued?.["date-parts"]?.[0];
  const year = Array.isArray(yearParts) && yearParts[0] ? String(yearParts[0]) : "";
  const source = cleanText(
    Array.isArray(item["container-title"]) ? item["container-title"][0] : item["container-title"],
    90
  );
  const abstract = abstractToText(item.abstract);
  const quote = abstract
    ? pickQuoteSentence(abstract, `${title} ${source}`).slice(0, 400)
    : "";
  return {
    title,
    authors,
    year,
    conclusion: cleanText(abstract, 280),
    quote,
    quote_source: quote ? "Crossref 摘要" : "",
    url,
    source,
    quality: "学术期刊/数据库",
    source_type: "academic",
    cited_by_count: Number(item["is-referenced-by-count"]) || 0,
  };
}

/** 直连 Crossref 检索学术文献（对中文主题的标题匹配更稳）；失败时返回空数组。 */
export async function fetchCrossrefWorks({ topic = "", limit = 4, timeoutMs = 6500 } = {}) {
  const query = cleanText(topic, 200);
  if (!query) return [];
  const rows = Math.max(1, Math.min(10, Number(limit) || 4));
  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query.bibliographic", query);
  url.searchParams.set("rows", String(rows));
  url.searchParams.set("filter", "from-pub-date:2018-01-01");
  url.searchParams.set("select", "DOI,title,author,issued,container-title,abstract,is-referenced-by-count,URL");
  try {
    const response = await fetch(url, {
      headers: {
        "user-agent": "SoulSentry/1.0 (paper research; mailto:support@soulsentry.cn)",
        accept: "application/json",
      },
      signal: AbortSignal.timeout(Math.max(1500, Number(timeoutMs) || 6500)),
    });
    if (!response.ok) throw new Error(`CROSSREF_HTTP_${response.status}`);
    const data = await response.json();
    return (Array.isArray(data?.message?.items) ? data.message.items : [])
      .map(crossrefItemToReference)
      .filter(Boolean);
  } catch (error) {
    console.warn("[paperResearch] Crossref 检索失败:", error?.message || error);
    return [];
  }
}

/** 并行检索 OpenAlex 与 Crossref，合并两个学术数据库的结果。 */
export async function fetchScholarlyWorks({ topic = "", limit = 8, timeoutMs = 6500 } = {}) {
  const total = Math.max(1, Math.min(16, Number(limit) || 8));
  const perSource = Math.max(1, Math.ceil(total / 2));
  const [openalex, crossref] = await Promise.all([
    fetchOpenAlexWorks({ topic, limit: perSource, timeoutMs }),
    fetchCrossrefWorks({ topic, limit: perSource, timeoutMs }),
  ]);
  // 交替合并两个数据库的相关度排序，避免单一库的结果压过另一库。
  const merged = [];
  for (let index = 0; index < Math.max(openalex.length, crossref.length); index += 1) {
    if (openalex[index]) merged.push(openalex[index]);
    if (crossref[index]) merged.push(crossref[index]);
  }
  return merged.slice(0, total);
}

/** 统一 URL 形式，用于去重（dx.doi.org 归一成 doi.org，去掉追踪参数和末尾斜杠）。 */
export function normalizePaperReferenceUrl(value) {
  const url = parseHttpUrl(value);
  if (!url) return "";
  url.hash = "";
  if (url.hostname.toLowerCase() === "dx.doi.org") url.hostname = "doi.org";
  if (url.hostname.toLowerCase() === "doi.org") url.protocol = "https:";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|spm$)/i.test(key)) url.searchParams.delete(key);
  }
  return `${url.protocol}//${url.hostname}${url.pathname.replace(/\/+$/, "")}${url.search ? `?${url.searchParams.toString()}` : ""}`.toLowerCase();
}

/**
 * 去重、过滤低可信来源并排序：
 * 官方统计/政府/国际组织 > 学术期刊/数据库 > 高校/权威机构 > 其他公开来源。
 */
export function rankPaperReferences(refs, { limit = 24 } = {}) {
  const seen = new Set();
  const scored = [];
  (Array.isArray(refs) ? refs : []).forEach((ref, index) => {
    if (!ref || typeof ref !== "object") return;
    const url = safeHttpUrl(ref.url);
    const title = cleanText(ref.title, 180);
    if (!url || !title) return;
    const info = classifyPaperSource(url);
    if (info.tier === "low") return;
    const key = normalizePaperReferenceUrl(url);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const quality = cleanText(ref.quality, 30)
      || (info.label === "官方统计/政府/国际组织" ? "官方统计/政府/国际组织" : info.label);
    scored.push({
      ref: {
        ...ref,
        title,
        url,
        quality,
        source_type: ref.source_type || info.tier,
      },
      index,
      score: info.score,
      cited: Number(ref.cited_by_count) || 0,
    });
  });
  scored.sort((left, right) => (
    right.score - left.score
    || left.index - right.index
  ));
  const max = Math.max(1, Number(limit) || 24);
  return scored.slice(0, max).map((item) => item.ref);
}

/** 把学术数据库结果与多路联网检索答案整理成给模型的上下文。 */
export function formatPaperResearchContext({ sections = [], scholarly = [], maxChars = 9000 } = {}) {
  const blocks = [];
  const scholarlyRefs = (Array.isArray(scholarly) ? scholarly : []).slice(0, 8).filter(Boolean);
  if (scholarlyRefs.length > 0) {
    const lines = scholarlyRefs.map((ref, index) => {
      const meta = [ref.authors, ref.year, ref.source].filter(Boolean).join("，");
      const cited = Number(ref.cited_by_count) > 0 ? `被引 ${ref.cited_by_count}` : "";
      const metaText = [meta, cited].filter(Boolean).join("；");
      const head = `${index + 1}. ${ref.title}${metaText ? `（${metaText}）` : ""}${ref.url ? ` ${ref.url}` : ""}`;
      return ref.conclusion ? `${head}\n   摘要要点：${ref.conclusion}` : head;
    });
    blocks.push(`【学术数据库检索（OpenAlex + Crossref，按主题相关度返回，含 DOI/期刊/年份/被引）】\n${lines.join("\n")}`);
  }
  for (const section of Array.isArray(sections) ? sections : []) {
    const answer = String(section?.answer || "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
    if (!answer) continue;
    blocks.push(`【联网检索·${section.label || section.key || "外部资料"}】\n${answer.slice(0, 2400)}`);
  }
  return blocks.join("\n\n").slice(0, Math.max(1000, Number(maxChars) || 9000));
}

/**
 * 论文生成的外部检索聚合：多路联网检索与 OpenAlex 并行执行，
 * 其中任意一路失败都不影响其他来源；返回给模型的上下文与可追溯参考文献。
 */
export async function collectPaperResearch({
  topic = "",
  requirements = "",
  search = invokeKimiWebSearch,
  scholarlySearch = fetchScholarlyWorks,
  models = FEATURE_TEXT_MODELS,
  webTotalTimeout = 16000,
  webFetchTimeout = 7000,
  maxWebRounds = 2,
  scholarlyLimit = 8,
  maxReferences = 24,
  maxAnswerChars = 9000,
} = {}) {
  const cleanTopic = cleanText(topic, 200);
  if (!cleanTopic) {
    return { answer: "", references: [], sections: [], queries: [], failed: 0, webCount: 0, scholarlyCount: 0 };
  }
  const queries = buildPaperResearchQueries({ topic: cleanTopic, requirements });
  const webPromise = Promise.allSettled(
    queries.map((item) => Promise.resolve().then(() => search({
      query: item.query,
      maxRounds: maxWebRounds,
      fetchTimeout: webFetchTimeout,
      totalTimeout: webTotalTimeout,
      ...(Array.isArray(models) && models.length > 0 ? { models } : {}),
    })))
  );
  const scholarlyPromise = Promise.resolve()
    .then(() => scholarlySearch({ topic: cleanTopic, limit: scholarlyLimit }))
    .catch((error) => {
      console.warn("[paperResearch] 学术数据库检索失败:", error?.message || error);
      return [];
    });
  const [webSettled, scholarlyRaw] = await Promise.all([webPromise, scholarlyPromise]);
  const sections = [];
  const webReferences = [];
  let failed = 0;
  webSettled.forEach((settled, index) => {
    const meta = queries[index];
    if (settled.status !== "fulfilled" || !settled.value) {
      failed += 1;
      return;
    }
    const answer = String(settled.value.answer || "").replace(/\r/g, "").trim();
    if (answer) {
      sections.push({ key: meta.key, label: meta.label, query: meta.query, answer });
    }
    for (const ref of Array.isArray(settled.value.references) ? settled.value.references : []) {
      if (!ref?.url) continue;
      const info = classifyPaperSource(ref.url);
      if (info.tier === "low") continue;
      webReferences.push({
        ...ref,
        quality: ref.quality || info.label,
        source_type: ref.source_type || info.tier,
      });
    }
  });
  const scholarly = (Array.isArray(scholarlyRaw) ? scholarlyRaw : [])
    .map((ref) => {
      if (!ref || typeof ref !== "object" || !ref.url) return null;
      const info = classifyPaperSource(ref.url);
      if (info.tier === "low") return null;
      return {
        ...ref,
        quality: ref.quality || info.label,
        source_type: ref.source_type || info.tier,
      };
    })
    .filter(Boolean);
  const references = rankPaperReferences([...scholarly, ...webReferences], { limit: maxReferences });
  const answer = formatPaperResearchContext({ sections, scholarly, maxChars: maxAnswerChars });
  return {
    answer,
    references,
    sections,
    queries,
    failed,
    webCount: sections.length,
    scholarlyCount: scholarly.length,
  };
}
