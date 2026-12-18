// 服务端读取公开网页正文：用于法条/案例详情页在应用内核对原文。
// 只做纯文本抽取，不执行脚本；禁止访问内网/本机地址，避免 SSRF。

import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOST_RE = /^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i;
const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 4;

export function isBlockedIpAddress(value) {
  const ip = String(value || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0
      || a === 10
      || a === 127
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 100 && b >= 64 && b <= 127)
      || a >= 224;
  }
  if (net.isIPv6(ip)) {
    if (ip === "::1" || ip === "::") return true;
    if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:") || ip.startsWith("ff")) return true;
    const mapped = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isBlockedIpAddress(mapped[1]);
    // ::ffff:7f00:1 这类十六进制形式的 IPv4 映射地址也要还原后再判断。
    const hexMapped = ip.match(/::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1], 16);
      const lo = parseInt(hexMapped[2], 16);
      return isBlockedIpAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return false;
  }
  return true;
}

export function isSafePublicUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol)) return false;
    if (url.username || url.password) return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host || BLOCKED_HOST_RE.test(host)) return false;
    // 直接写 IP 地址时先按网段拦截；域名在真正请求前再做 DNS 解析校验。
    if (net.isIP(host)) return !isBlockedIpAddress(host);
    return true;
  } catch {
    return false;
  }
}

/** 域名可能在 DNS 层指向内网；请求前解析一遍，拒绝任何私有/保留地址。 */
async function assertPublicHost(url) {
  if (!isSafePublicUrl(url)) {
    const error = new Error("URL_NOT_ALLOWED");
    error.status = 400;
    throw error;
  }
  const host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIP(host)) return;
  let addresses;
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    const error = new Error("DNS_LOOKUP_FAILED");
    error.status = 502;
    throw error;
  }
  if (addresses.length === 0 || addresses.some((item) => isBlockedIpAddress(item.address))) {
    const error = new Error("URL_NOT_ALLOWED");
    error.status = 400;
    throw error;
  }
}

function decodeEntities(value) {
  const named = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", mdash: "—", ndash: "–",
    hellip: "…", middot: "·", bull: "•", copy: "©", reg: "®", trade: "™",
  };
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return " "; }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try { return String.fromCodePoint(Number(dec)); } catch { return " "; }
    })
    .replace(/&([a-z][a-z0-9]+);/gi, (match, name) => named[name.toLowerCase()] ?? match);
}

function htmlToText(html) {
  let body = String(html || "");
  // 先去掉整块不可见内容，避免脚本/样式混进正文。
  body = body
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|canvas|template|iframe|object|embed)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(script|style|noscript|svg|canvas|template|iframe|object|embed)\b[^>]*\/?>/gi, " ");
  // 常见导航/页脚对核对原文没有帮助。
  body = body
    .replace(/<(header|footer|nav|aside|form)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(header|footer|nav|aside|form)\b[^>]*\/?>/gi, " ");
  // 优先取正文容器；没有就用全页。
  const articleMatch = body.match(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i);
  if (articleMatch?.[2] && articleMatch[2].replace(/<[^>]+>/g, "").trim().length > 120) {
    body = articleMatch[2];
  }
  body = body
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|li|tr|h[1-6]|blockquote|pre)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "· ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(body)
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[\t 　]+/g, " ").trim())
    .filter((line, index, list) => line || (index > 0 && list[index - 1]))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractTitle(html) {
  const match = String(html || "").match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1]).replace(/\s+/g, " ").trim().slice(0, 160) : "";
}

/**
 * 读取一个公开网页的可读正文。
 * @param {string} url
 * @param {{ maxChars?: number, timeoutMs?: number }} options
 * @returns {Promise<{ url:string, final_url:string, title:string, text:string, chars:number, truncated:boolean } | null>}
 */
export async function fetchReadablePage(url, { maxChars = 30000, timeoutMs = 9000 } = {}) {
  if (!isSafePublicUrl(url)) {
    const error = new Error("URL_NOT_ALLOWED");
    error.status = 400;
    throw error;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("FETCH_TIMEOUT")), timeoutMs);
  try {
    // 手动跟随跳转：每一跳都重新校验域名/DNS，避免公网链接 302 到内网地址。
    let currentUrl = String(url);
    let response = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      await assertPublicHost(currentUrl);
      response = await fetch(currentUrl, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36",
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "accept-language": "zh-CN,zh;q=0.9,en;q=0.6",
        },
      });
      const location = response.headers.get("location");
      if (!REDIRECT_STATUS.has(response.status) || !location) break;
      if (hop === MAX_REDIRECTS) {
        const error = new Error("TOO_MANY_REDIRECTS");
        error.status = 502;
        throw error;
      }
      currentUrl = new URL(location, currentUrl).toString();
      // 跳转响应不读正文，取消底层连接。
      try { await response.body?.cancel(); } catch (_error) { /* ignore */ }
    }
    if (!response) {
      const error = new Error("FETCH_FAILED");
      error.status = 502;
      throw error;
    }
    if (!response.ok) {
      const error = new Error(`HTTP_${response.status}`);
      error.status = 502;
      throw error;
    }
    if (!isSafePublicUrl(currentUrl)) {
      const error = new Error("URL_NOT_ALLOWED");
      error.status = 400;
      throw error;
    }
    const type = String(response.headers.get("content-type") || "").toLowerCase();
    if (type && !/(text\/html|application\/xhtml\+xml|text\/plain)/.test(type)) {
      const error = new Error("UNSUPPORTED_CONTENT_TYPE");
      error.status = 422;
      throw error;
    }
    // 限制读取体积：正文抽取不需要整个多媒体页面。
    const bytes = new Uint8Array(await response.arrayBuffer()).slice(0, 2_500_000);
    const sniffed = new TextDecoder("utf-8").decode(bytes.slice(0, 4096));
    const charsetMatch = type.match(/charset\s*=\s*([\w-]+)/i)
      || sniffed.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i);
    const charset = (charsetMatch?.[1] || "utf-8").toLowerCase();
    let decoded;
    try {
      decoded = new TextDecoder(charset === "gb2312" ? "gbk" : charset).decode(bytes);
    } catch {
      decoded = new TextDecoder("utf-8").decode(bytes);
    }
    const title = extractTitle(decoded);
    let text = /<html|<body|<div|<p\b/i.test(decoded) ? htmlToText(decoded) : decoded.trim();
    const truncated = text.length > maxChars;
    if (truncated) text = `${text.slice(0, maxChars)}\n\n...（原文较长，已截取前 ${maxChars} 字）`;
    if (!text) return null;
    return {
      url,
      final_url: currentUrl,
      title,
      text,
      chars: text.length,
      truncated,
    };
  } finally {
    clearTimeout(timer);
  }
}
