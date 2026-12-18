// 口语剧场前端侧共用的纯数据与浏览器缓存工具。
export * from "../../shared/languageTheater.js";

const CACHE_PREFIX = "soulsentry_theater_v1:";
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;

export function theaterCatalogCacheKey(buddyId, language, level) {
  return `${CACHE_PREFIX}catalog:${buddyId}:${language}:${level}`;
}

export function theaterCustomCacheKey(buddyId, language, level, briefId) {
  return `${CACHE_PREFIX}custom:${buddyId}:${language}:${level}:${briefId}`;
}

export function readTheaterCache(key) {
  if (typeof window === "undefined" || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.at && Date.now() - Number(parsed.at) > CACHE_TTL) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed.value ?? null;
  } catch (_error) {
    return null;
  }
}

export function writeTheaterCache(key, value) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch (_error) {
    // localStorage 满了或被禁用时不影响练习
  }
}

export function removeTheaterCache(key) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.removeItem(key);
  } catch (_error) {
    // ignore
  }
}
