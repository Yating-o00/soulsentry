// 联网结果里的来源链接：只保留可直接打开的 http(s) 页面，过滤搜索引擎与栏目页。
const SEARCH_ENGINE_HOST_RE = /(^|\.)(baidu|bing|google|sogou|so|sm|duckduckgo|yahoo|yandex)\.(com|cn|net|com\.cn)$/i;
const GENERIC_PATH_RE = /^\/(?:$|(?:index|home|default|search|results?|list|category|categories|channel|tags?|topics?)(?:[/.?#]|$))/i;

function safeUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (SEARCH_ENGINE_HOST_RE.test(url.hostname)) return null;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (GENERIC_PATH_RE.test(path)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function sanitizeWebReferences(raw, limit = 5) {
  const seen = new Set();
  const picked = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    const url = safeUrl(item?.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    picked.push({
      title: String(item?.title || url).replace(/\s+/g, " ").trim().slice(0, 120) || url,
      url,
    });
    if (picked.length >= limit) break;
  }
  return picked;
}
