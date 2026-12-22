// 口语搭子「同声传译」纯数据层：不预设场景，按真实对话逐句翻译、记录与完成，
// 完成后可把整段真实沟通整理成口语剧场的自定义场景。
// 不依赖 React / 网络 / 浏览器或 Node 特有 API，前端面板、后端接口与测试共用。

import {
  normalizeTheaterLanguage,
  normalizeTheaterLevel,
  sanitizeCustomSceneBrief,
  theaterCleanText as cleanText,
  theaterCleanMultiline as cleanMultiline,
} from "./languageTheater.js";

export const MAX_TRANSLATE_HISTORY = 12;
export const MAX_TRANSLATE_SESSION_TURNS = 12;

function list(value, maxItems = 3, maxLen = 100) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function uniqueStrings(values = [], maxItems = 6) {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const text = cleanText(value, 200);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

const CJK_RE = /[㐀-鿿]/;
const KANA_RE = /[぀-ヿ]/;
const HANGUL_RE = /[가-힯]/;
const LATIN_RE = /[A-Za-zÀ-ÿ]/;

/** 根据文本脚本粗略判断翻译方向；AI 返回 direction 时以 AI 为准。 */
export function inferTranslateDirection(text, language = "en-US") {
  const raw = String(text || "");
  const lang = normalizeTheaterLanguage(language);
  const hasKana = KANA_RE.test(raw);
  const hasHangul = HANGUL_RE.test(raw);
  const hasCjk = CJK_RE.test(raw);
  const hasLatin = LATIN_RE.test(raw);
  if (lang === "zh-CN") {
    return hasKana || hasHangul || hasLatin ? "to_target" : "to_native";
  }
  if (lang === "ja-JP") return hasKana ? "to_native" : "to_target";
  if (lang === "ko-KR") return hasHangul ? "to_native" : "to_target";
  if (["en-US", "fr-FR", "es-ES"].includes(lang)) {
    if (hasLatin && !hasCjk) return "to_native";
    return "to_target";
  }
  return hasCjk && !hasLatin ? "to_target" : "to_native";
}

/** 这条翻译结果里属于目标语言的那句话（用于朗读、口语剧场 must_use）。 */
export function translateTargetText(entry) {
  if (!entry || typeof entry !== "object") return "";
  return entry.direction === "to_native"
    ? String(entry.source_text || "").trim()
    : String(entry.translation || "").trim();
}

function expressionList(raw, limit = 3, excludeText = "") {
  const out = [];
  const seen = new Set();
  const excluded = cleanText(excludeText, 240).toLowerCase();
  if (excluded) seen.add(excluded);
  for (const item of Array.isArray(raw) ? raw : []) {
    const source = typeof item === "string" ? { text: item } : (item && typeof item === "object" ? item : null);
    if (!source) continue;
    const text = cleanText(source.text || source.expression || source.phrase, 180);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      text,
      translation: cleanText(source.translation || source.zh || source.meaning, 180),
      style: cleanText(source.style || source.register, 12) || "地道",
      note: cleanText(source.note || source.usage || source.tip, 80),
    });
    if (out.length >= limit) break;
  }
  return out;
}

function replyList(raw, limit = 3) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(raw) ? raw : []) {
    const source = typeof item === "string" ? { text: item } : (item && typeof item === "object" ? item : null);
    if (!source) continue;
    const text = cleanText(source.text || source.reply, 180);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      text,
      translation: cleanText(source.translation || source.zh, 180),
      note: cleanText(source.note || source.tip, 60),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** 清洗 AI 同传结果：保证原文、译文、方向、场景概括、地道表达与可能回应字段完整一致。 */
export function sanitizeTranslateResult(raw, { text = "", language = "en-US" } = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const lang = normalizeTheaterLanguage(source.language || language);
  const sourceText = cleanText(source.source_text ?? source.original ?? source.text, 300) || cleanText(text, 300);
  const direction = source.direction === "to_target" || source.direction === "to_native"
    ? source.direction
    : inferTranslateDirection(sourceText, lang);
  const translation = cleanMultiline(source.translation ?? source.translated_text ?? source.result, 400);
  const native_expressions = expressionList(source.native_expressions ?? source.expressions, 3, translation);
  const tips = list(source.tips ?? source.advice, 3, 100);
  const reply_suggestions = replyList(source.reply_suggestions ?? source.replies, 3);
  return {
    source_text: sourceText,
    translation,
    direction,
    language: lang,
    scene_title: cleanText(source.scene_title ?? source.scene, 24),
    native_expressions,
    tips,
    reply_suggestions,
  };
}

export function sanitizeTranslateEntry(raw, index = 0) {
  if (!raw || typeof raw !== "object") return null;
  const result = sanitizeTranslateResult(raw, { language: raw.language });
  if (!result.source_text || !result.translation) return null;
  return {
    id: cleanText(raw.id, 40) || `entry_${index + 1}`,
    session_id: cleanText(raw.session_id, 40),
    created_at: cleanText(raw.created_at, 40),
    ...result,
  };
}

export function sanitizeTranslateHistory(rawList = []) {
  const seen = new Set();
  const out = [];
  for (let index = 0; index < (Array.isArray(rawList) ? rawList.length : 0); index += 1) {
    const entry = sanitizeTranslateEntry(rawList[index], index);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    out.push(entry);
    if (out.length >= MAX_TRANSLATE_HISTORY) break;
  }
  return out;
}

export function entriesForSession(entries = [], sessionId = "") {
  const wanted = cleanText(sessionId, 40);
  if (!wanted) return [];
  return sanitizeTranslateHistory(entries).filter((entry) => entry.session_id === wanted);
}

/** 用最新一轮自动概括的场景名作为本次同传会话标题。 */
export function inferTranslateSessionTitle(entries = [], fallback = "真实场景沟通") {
  const list = sanitizeTranslateHistory(entries);
  const titled = list.find((entry) => entry.scene_title);
  return titled?.scene_title || fallback;
}

/** 把整段真实沟通整理成口语剧场的自定义场景设定（不依赖预先定义的场景）。 */
export function buildTranslationTheaterBrief({
  scenario = null,
  sessionTitle = "",
  notes = "",
  entries = [],
  language = "en-US",
  level = "beginner",
  id = "",
  now = new Date().toISOString(),
} = {}) {
  const safeScenario = scenario && typeof scenario === "object" ? scenario : null;
  const history = sanitizeTranslateHistory(entries).slice(0, 8);
  const chronological = [...history].reverse();
  const safeNotes = cleanText(notes, 120);

  const expressionCandidates = [];
  for (const entry of history) {
    for (const expression of entry.native_expressions || []) expressionCandidates.push(expression.text);
    const targetText = translateTargetText(entry);
    if (targetText) expressionCandidates.push(targetText);
  }
  const expressions = uniqueStrings(expressionCandidates, 4);

  const recentPairs = chronological.slice(-4)
    .map((entry) => `${entry.source_text} → ${entry.translation}`)
    .filter(Boolean)
    .join("；");
  const sceneTitle = cleanText(
    safeScenario?.title || sessionTitle || inferTranslateSessionTitle(history, "真实场景演练"),
    30
  ) || "真实场景演练";
  const scenarioLine = safeScenario?.description
    ? `用户已经在真实场景中实操过「${sceneTitle}」：${safeScenario.description}。`
    : `用户刚刚在真实生活中完成了「${sceneTitle}」这段真实沟通${safeNotes ? `（补充信息：${safeNotes}）` : ""}。`;
  const practiceLine = recentPairs
    ? ` 真实沟通过的内容：${recentPairs}。`
    : " 请根据场景重新编排一段演练。";
  const description = cleanMultiline(
    `${scenarioLine}${practiceLine} 请按这些真实沟通内容重新编排，参考表达要专业、地道、符合目标语言习惯。`,
    400
  );
  const customContent = cleanText(
    chronological.slice(-4).map((entry) => entry.source_text).filter(Boolean).join("；"),
    300
  );
  return sanitizeCustomSceneBrief({
    id: cleanText(id, 60) || `rehearse_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: sceneTitle,
    description,
    user_role: cleanText(safeScenario?.user_role, 120) || "这段真实沟通中的一方",
    goal: cleanText(safeScenario?.goal, 200) || `在类似真实场景中自然、专业地完成这次沟通`,
    custom_content: customContent,
    must_use: cleanText(expressions.join("；"), 200),
    level: normalizeTheaterLevel(level),
    language: normalizeTheaterLanguage(language),
    created_at: now,
  });
}

export function selectTranslationRehearsal(history, { session_id, scope, entry_ids }) {
  const entries = entriesForSession(history, session_id);
  if (!entries.length) return null;
  if (scope === "whole_session") return entry_ids === undefined ? entries : null;
  if (scope !== "selection" || !Array.isArray(entry_ids)) return null;
  const wanted = new Set(entry_ids);
  if (!wanted.size || wanted.size !== entry_ids.length) return null;
  const selection = entries.filter(entry => wanted.has(entry.id));
  return selection.length === wanted.size ? selection.map(entry => ({
    id: entry.id, session_id: entry.session_id, source_text: entry.source_text,
    translation: entry.translation, direction: entry.direction, language: entry.language,
  })) : null;
}
