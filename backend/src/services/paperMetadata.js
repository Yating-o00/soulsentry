// 论文文献元数据补全：AI 检索结果经常只给标题/结论，没有原文链接和原文句子。
// 这里用 Crossref 按标题匹配 DOI 与摘要，给每条引用补上：
// - 原文链接（DOI 优先）
// - 从原文摘要中逐字摘录的完整句子
// 不抓取论文全文、不绕过付费墙；摘要里没有可直接引用的句子时保持空，交给前端提示核对。

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CROSSREF_TIMEOUT_MS = 6000;
const CROSSREF_CONCURRENCY = 2;
const cache = new Map();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeEntities(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return " "; }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(Number(dec)); } catch { return " "; }
    })
    .replace(/&([a-z]+);/gi, (match, name) => named[name.toLowerCase()] ?? match);
}

/** Crossref 的 abstract 是 JATS/HTML 片段，去掉标签保留原文。 */
export function abstractToText(value) {
  return decodeEntities(
    String(value || "")
      .replace(/<jats:title[^>]*>[\s\S]*?<\/jats:title>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9一-鿿]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value) {
  const words = normalize(value).split(" ").filter(Boolean);
  const tokens = new Set(words);
  // 中文标题没有空格，补 2 字片段，避免整句只有一个 token。
  for (const word of words) {
    if (/[一-鿿]/.test(word) && word.length > 1) {
      for (let index = 0; index < word.length - 1; index += 1) {
        tokens.add(word.slice(index, index + 2));
      }
    }
  }
  return tokens;
}

export function titleSimilarity(a, b) {
  const left = tokenize(a);
  const right = tokenize(b);
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  return intersection / Math.max(left.size, right.size);
}

function splitSentences(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。！？])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 20 && sentence.length <= 500);
}

/** 从摘要里挑一句最贴近选中内容的完整句子；没有匹配就取第一句。 */
export function pickQuoteSentence(abstract, query = "") {
  const sentences = splitSentences(abstract);
  if (sentences.length === 0) return "";
  const queryTokens = tokenize(query);
  let best = sentences[0];
  let bestScore = -1;
  for (const sentence of sentences) {
    const tokens = tokenize(sentence);
    let score = 0;
    for (const token of queryTokens) if (tokens.has(token)) score += 1;
    // 同等命中时优先信息量更足的句子
    score += Math.min(tokens.size, 20) / 1000;
    if (score > bestScore) {
      best = sentence;
      bestScore = score;
    }
  }
  return best;
}

function formatAuthors(item) {
  const authors = Array.isArray(item?.author) ? item.author.slice(0, 6) : [];
  if (authors.length === 0) return "";
  return authors.map((author) => {
    const family = String(author?.family || "").trim();
    const given = String(author?.given || "").trim();
    if (!family) return given;
    return given ? `${family} ${given}` : family;
  }).filter(Boolean).join(", ").slice(0, 120);
}

function formatYear(item) {
  const parts = item?.issued?.["date-parts"];
  const year = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : "";
  return year ? String(year) : "";
}

async function lookupCrossref(ref) {
  const title = String(ref?.title || "").trim().slice(0, 300);
  if (!title) return null;
  const cacheKey = normalize(title);
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const query = [title, ref?.authors, ref?.year].filter(Boolean).join(" ").slice(0, 500);
  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("query.bibliographic", query);
  url.searchParams.set("rows", "3");
  url.searchParams.set("select", "DOI,title,author,issued,container-title,abstract,URL,publisher");
  try {
    let response = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      response = await fetch(url, {
        signal: AbortSignal.timeout(CROSSREF_TIMEOUT_MS),
        headers: {
          "user-agent": "SoulSentry/1.0 (paper reference enrichment)",
          accept: "application/json",
        },
      });
      if (response.status !== 429) break;
      // Crossref 匿名查询会限流；等一小会儿再试一次，避免同一条引用直接丢失链接。
      if (attempt === 0) await sleep(1200);
    }
    if (!response?.ok) throw new Error(`CROSSREF_HTTP_${response?.status || "UNKNOWN"}`);
    const data = await response.json();
    const items = Array.isArray(data?.message?.items) ? data.message.items : [];
    let best = null;
    let bestScore = 0;
    for (const item of items) {
      const itemTitle = Array.isArray(item?.title) ? item.title[0] : item?.title;
      const score = titleSimilarity(title, itemTitle);
      if (score > bestScore) {
        best = item;
        bestScore = score;
      }
    }
    if (!best || bestScore < 0.55) {
      cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, value: null });
      return null;
    }
    const doi = String(best.DOI || "").trim();
    const doiUrl = doi ? `https://doi.org/${doi}` : String(best.URL || "").trim() || null;
    const abstract = abstractToText(best.abstract);
    const quote = pickQuoteSentence(abstract, [query, ref?.conclusion, title].filter(Boolean).join(" "));
    const value = {
      url: doiUrl,
      quote,
      quote_source: quote ? "原文摘要" : "",
      source: String(
        (Array.isArray(best["container-title"]) ? best["container-title"][0] : best["container-title"])
        || best.publisher
        || ""
      ).slice(0, 80),
      year: formatYear(best),
      authors: formatAuthors(best),
    };
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value });
    return value;
  } catch (error) {
    console.warn("[paperMetadata] Crossref 查询失败:", error?.message || error);
    // 限流/网络失败不缓存，下次请求还能补；只有明确查无此文献才缓存空结果。
    if (!/429|CROSSREF_HTTP|timeout|abort/i.test(String(error?.message || ""))) {
      cache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, value: null });
    }
    return null;
  }
}

async function runWithConcurrency(items, concurrency, worker) {
  const queue = [...items];
  const runners = Array.from(
    { length: Math.min(Math.max(1, concurrency), queue.length) },
    async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        await worker(item);
      }
    }
  );
  await Promise.all(runners);
}

function collectRefs(result) {
  const refs = [];
  const detailRefs = result?.sentence_detail?.refs;
  if (Array.isArray(detailRefs)) refs.push(...detailRefs);
  if (Array.isArray(result?.literature)) refs.push(...result.literature);
  return refs.filter((ref) => ref && typeof ref === "object" && ref.title);
}

/**
 * 给论文结果里缺链接/原文句的引用补上 Crossref 元数据。
 * 只处理前 limit 条（优先当前选中句子的 refs），避免一条回答发起过多外部请求。
 */
export async function enrichPaperResult(result, { query = "", limit = 4 } = {}) {
  if (!result || typeof result !== "object") return result;
  const refs = collectRefs(result);
  const unique = [];
  const seen = new Set();
  for (const ref of refs) {
    if (ref.quote && ref.url) continue;
    const key = normalize(ref.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(ref);
    if (unique.length >= Math.max(0, Number(limit) || 0)) break;
  }
  if (unique.length === 0) return result;
  await runWithConcurrency(unique, CROSSREF_CONCURRENCY, async (ref) => {
    const meta = await lookupCrossref(ref);
    if (!meta) return;
    if (!ref.url && meta.url) ref.url = meta.url;
    if (!ref.quote && meta.quote) {
      ref.quote = meta.quote;
      ref.quote_source = meta.quote_source;
    }
    if (!ref.source && meta.source) ref.source = meta.source;
    if (!ref.year && meta.year) ref.year = meta.year;
    if (!ref.authors && meta.authors) ref.authors = meta.authors;
  });
  return result;
}

/** 测试用：清空缓存，便于固定 fetch 断言。 */
export function clearPaperMetadataCache() {
  cache.clear();
}
