// 口语剧场纯数据层：水平、语言、场景进度与语义判分兜底。
// 不依赖 React / 网络 / 浏览器或 Node 特有 API，前端页面、后端接口与测试共用。

export const THEATER_LEVELS = [
  {
    id: "beginner",
    label: "入门",
    cefr: "A1–A2",
    tagline: "短句就能开口",
    description: "用高频词和短句完成简单交流，允许慢一点、允许不完整。",
  },
  {
    id: "intermediate",
    label: "进阶",
    cefr: "B1–B2",
    tagline: "把意思说完整",
    description: "能说明需求、补充细节并回应对方，练习真实交流里的完整表达。",
  },
  {
    id: "advanced",
    label: "高阶",
    cefr: "C1–C2",
    tagline: "自然又得体",
    description: "讲究分寸、语气和临场应变，练习接近母语者的自然表达。",
  },
];

export const THEATER_LEVEL_IDS = THEATER_LEVELS.map((item) => item.id);

export const THEATER_LANGUAGES = [
  { code: "en-US", label: "英语", native: "English", nameForAI: "英语（English）" },
  { code: "zh-CN", label: "中文", native: "中文", nameForAI: "中文（普通话）" },
  { code: "ja-JP", label: "日语", native: "日本語", nameForAI: "日语（日本語）" },
  { code: "ko-KR", label: "韩语", native: "한국어", nameForAI: "韩语（한국어）" },
  { code: "fr-FR", label: "法语", native: "Français", nameForAI: "法语（Français）" },
  { code: "es-ES", label: "西班牙语", native: "Español", nameForAI: "西班牙语（Español）" },
];

const LANGUAGE_CODE_ALIASES = {
  en: "en-US",
  "en-gb": "en-US",
  english: "en-US",
  zh: "zh-CN",
  "zh-cn": "zh-CN",
  chinese: "zh-CN",
  ja: "ja-JP",
  japanese: "ja-JP",
  ko: "ko-KR",
  korean: "ko-KR",
  fr: "fr-FR",
  french: "fr-FR",
  es: "es-ES",
  spanish: "es-ES",
};

const LANGUAGE_PATTERNS = [
  { code: "ja-JP", pattern: /(日语|日文|日本語|japanese)/i },
  { code: "ko-KR", pattern: /(韩语|韩文|한국어|korean)/i },
  { code: "fr-FR", pattern: /(法语|法文|français|francais|french)/i },
  { code: "es-ES", pattern: /(西班牙语|西语|español|espanol|spanish)/i },
  { code: "en-US", pattern: /(英语|英文|english)/i },
  { code: "zh-CN", pattern: /(中文|汉语|普通话|chinese|mandarin)/i },
];

const isObj = (value) => value && typeof value === "object" && !Array.isArray(value);
const cleanText = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanMultiline = (value, max = 600) => String(value ?? "")
  .replace(/\r/g, "")
  .split("\n")
  .map((line) => line.replace(/[ \t]+/g, " ").trim())
  .join("\n")
  .trim()
  .slice(0, max);

/* ---------- 水平与语言 ---------- */

export function isTheaterLevel(value) {
  return THEATER_LEVEL_IDS.includes(String(value || ""));
}

export function theaterLevelMeta(value) {
  return THEATER_LEVELS.find((item) => item.id === value) || THEATER_LEVELS[0];
}

/** 把自由文本水平（入门 / A2-B1 / 能简单交流 / 比较流利…）归一到三档。 */
export function normalizeTheaterLevel(raw, fallback = "beginner") {
  if (isTheaterLevel(raw)) return String(raw);
  const text = cleanText(raw, 80).toLowerCase();
  if (!text) return fallback;
  if (/中高级/.test(text)) return "intermediate";
  if (/(c1|c2|高阶|高级|流利|母语|advanced|fluent|native)/.test(text)) return "advanced";
  if (/(b1|b2|中级|进阶|简单交流|聊日常|日常交流|能聊|intermediate)/.test(text)) return "intermediate";
  if (/(a1|a2|入门|初级|零基础|刚入门|基础薄弱|beginner|starter)/.test(text)) return "beginner";
  return fallback;
}

/** 从搭子档案 / 首聊回答 / 首页水平推断默认档位。 */
export function resolveTheaterLevel(buddy, profile, override) {
  if (isTheaterLevel(override)) return String(override);
  const answers = isObj(profile?.answers) ? profile.answers : {};
  const levelEntries = Object.entries(answers).filter(([key, value]) =>
    /(level|水平|基础|级别|年级|grade)/i.test(String(key || ""))
    || /^(入门|初级|中级|高级|A[12]|B[12]|C[12]|刚入门|能简单交流|能聊日常话题|比较流利)/i.test(String(value || ""))
  );
  for (const [, value] of levelEntries) {
    const matched = matchLevelText(value);
    if (matched) return matched;
  }
  const home = isObj(buddy?.home) ? buddy.home : {};
  const homeMatches = [home.level, home.title, home.focus].map(matchLevelText).find(Boolean);
  if (homeMatches) return homeMatches;
  const corpus = [
    buddy?.name,
    buddy?.slogan,
    buddy?.expertise,
    ...(Array.isArray(buddy?.abilities) ? buddy.abilities : []),
    ...(Array.isArray(profile?.plan_lines) ? profile.plan_lines : []),
  ].filter(Boolean).join(" ");
  return matchLevelText(corpus) || "beginner";
}

function matchLevelText(raw) {
  const text = cleanText(raw, 160).toLowerCase();
  if (!text) return null;
  if (/中高级/.test(text)) return "intermediate";
  if (/(c1|c2|高阶|高级|流利|母语|advanced|fluent|native)/.test(text)) return "advanced";
  if (/(b1|b2|中级|进阶|能简单交流|能聊日常|日常交流|intermediate)/.test(text)) return "intermediate";
  if (/(a1|a2|入门|初级|零基础|刚入门|beginner|starter)/.test(text)) return "beginner";
  return null;
}

export function normalizeTheaterLanguage(code, fallback = "en-US") {
  const raw = cleanText(code, 24);
  if (!raw) return fallback;
  if (THEATER_LANGUAGES.some((item) => item.code === raw)) return raw;
  return LANGUAGE_CODE_ALIASES[raw.toLowerCase()] || fallback;
}

export function theaterLanguageMeta(code) {
  const normalized = normalizeTheaterLanguage(code);
  return THEATER_LANGUAGES.find((item) => item.code === normalized) || THEATER_LANGUAGES[0];
}

export function isTheaterLanguage(code) {
  return THEATER_LANGUAGES.some((item) => item.code === code);
}

/** 从搭子信息推断目标语言；只在没有外语线索时才回落到英语。 */
export function detectTheaterLanguage(buddy, profile) {
  const home = isObj(buddy?.home) ? buddy.home : {};
  const modules = Array.isArray(buddy?.modules) ? buddy.modules : [];
  const corpus = [
    buddy?.name,
    buddy?.slogan,
    buddy?.description,
    buddy?.expertise,
    buddy?.forWhom,
    ...(Array.isArray(buddy?.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy?.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy?.quickAsks) ? buddy.quickAsks : []),
    home.title,
    home.subtitle,
    home.level,
    home.focus,
    ...(Array.isArray(home.scenarios) ? home.scenarios.flatMap((item) => [item?.title, item?.goal, item?.prompt]) : []),
    ...(Array.isArray(home.quick_actions) ? home.quick_actions.flatMap((item) => [item?.label, item?.prompt]) : []),
    ...modules.filter((item) => item && typeof item === "object").flatMap((item) => [item.label, item.instructions, item.mode === "language" ? "language" : ""]),
    ...Object.values(isObj(profile?.answers) ? profile.answers : {}),
  ].filter(Boolean).join(" ");
  // 外语线索优先，避免搭子介绍里的中文界面文案把目标语言误判成中文。
  const foreign = LANGUAGE_PATTERNS.filter((item) => item.code !== "zh-CN").find((item) => item.pattern.test(corpus));
  if (foreign) return foreign.code;
  // 没有写语言名称时，从场景示例/快捷动作的文字本身判断（假名、谚文、常见法语/西语词）。
  if (/[぀-ヿ]/.test(corpus)) return "ja-JP";
  if (/[가-힯]/.test(corpus)) return "ko-KR";
  if (/(bonjour|merci beaucoup|je voudrais|s'il vous pla[iî]t|au revoir|comment allez)/i.test(corpus)) return "fr-FR";
  if (/(hola|muchas gracias|quisiera|por favor|buenos d[ií]as|¿c[oó]mo est[aá]s)/i.test(corpus)) return "es-ES";
  const chinese = LANGUAGE_PATTERNS.find((item) => item.code === "zh-CN");
  if (chinese && chinese.pattern.test(corpus) && /(口语|陪练|中文|汉语|普通话|mandarin|chinese)/i.test(corpus)) {
    // 明确教中文（对外汉语）的搭子才当作中文口语；普通中文 UI 介绍不误判。
    if (/(对外汉语|中文口语|中文陪练|普通话|汉语口语|mandarin|chinese speaking|chinese practice)/i.test(corpus)) return "zh-CN";
  }
  return "en-US";
}

/* ---------- 文本对比（本地判分兜底） ---------- */

const STOP_WORDS = new Set([
  // English
  "i", "im", "i'm", "i'd", "i'll", "you", "you're", "you'd", "it", "it's", "is", "am", "are", "was", "were",
  "be", "been", "the", "a", "an", "to", "of", "and", "or", "but", "in", "on", "at", "for", "with", "from",
  "can", "could", "would", "will", "shall", "should", "may", "might", "like", "love", "want", "need",
  "please", "me", "my", "mine", "we", "us", "our", "this", "that", "these", "those", "do", "does", "did",
  "have", "has", "had", "get", "got", "just", "some", "any", "ok", "okay", "hi", "hello", "hey", "thanks",
  "thank", "yes", "yeah", "no", "not", "sure", "well", "so", "very", "really", "here", "there", "how",
  "what", "where", "when", "who", "why", "which", "about", "right", "now", "today", "thanks",
  // Français
  "je", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "le", "la", "les", "un", "une", "des",
  "de", "du", "et", "ou", "mais", "à", "a", "en", "dans", "sur", "pour", "avec", "est", "sont", "suis",
  "êtes", "être", "ce", "cette", "ces", "que", "qui", "quoi", "merci", "bonjour", "salut", "s'il", "vous",
  "plaît", "plait", "voudrais", "veux", "aimerais", "oui", "non", "bien", "très", "tres",
  // Español
  "yo", "tú", "tu", "usted", "él", "el", "ella", "nosotros", "ellos", "un", "una", "unos", "unas", "de",
  "del", "y", "o", "pero", "en", "por", "para", "con", "sin", "es", "son", "soy", "eres", "esta", "este",
  "está", "estoy", "que", "qué", "quien", "quién", "como", "cómo", "gracias", "hola", "buenos", "buenas",
  "días", "tardes", "quiero", "quisiera", "me", "mi", "mis", "por", "favor", "sí", "si", "no", "muy",
  "bien", "ok", "vale", "puede", "puedo", "tiene", "tengo",
]);

const CJK_FILLERS = new Set([
  "我", "你", "您", "他", "她", "它", "们", "的", "地", "得", "了", "吗", "呢", "吧", "啊", "呀", "哦", "嗯",
  "是", "一", "个", "请", "想", "要", "这", "那", "有", "在", "就", "也", "很", "好", "和", "跟", "把",
  "给", "来", "去", "说", "下", "上", "里", "吗", "么", "什么", "怎么", "可以", "一下",
]);

function normalizeForMatch(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[.,!?;:，。！？；：、…“”‘’"'()（）\[\]【】《》<>~～—–\-_/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactForMatch(text) {
  return normalizeForMatch(text).replace(/\s+/g, "");
}

function stemLatin(word) {
  let next = word;
  if (next.length > 4 && /(ing|ed)$/.test(next)) next = next.slice(0, -3);
  else if (next.length > 3 && /(es|s)$/.test(next) && !/ss$/.test(next)) next = next.slice(0, -1);
  return next;
}

function tokenizeForMatch(text) {
  const normalized = normalizeForMatch(text);
  const tokens = [];
  const latinWords = normalized.match(/[a-zà-ÿ0-9']+/g) || [];
  for (const word of latinWords) {
    const clean = word.replace(/^'+|'+$/g, "");
    if (!clean) continue;
    if (STOP_WORDS.has(clean)) continue;
    const stem = stemLatin(clean);
    if (stem.length >= 2 && !STOP_WORDS.has(stem)) tokens.push(stem);
  }
  const cjkRuns = normalized.match(/[぀-ヿ㐀-鿿가-힯]+/g) || [];
  for (const run of cjkRuns) {
    const chars = [...run].filter((ch) => !CJK_FILLERS.has(ch));
    for (let index = 0; index < chars.length; index += 1) {
      tokens.push(chars[index]);
      if (index + 1 < chars.length) tokens.push(chars[index] + chars[index + 1]);
    }
  }
  return tokens;
}

function ngramSet(text, size = 2) {
  const compact = compactForMatch(text);
  const chars = [...compact];
  const set = new Set();
  if (chars.length === 0) return set;
  if (chars.length <= size) {
    set.add(compact);
    return set;
  }
  for (let index = 0; index + size <= chars.length; index += 1) {
    set.add(chars.slice(index, index + size).join(""));
  }
  return set;
}

function diceCoefficient(a, b) {
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap += 1;
  return (2 * overlap) / (a.size + b.size);
}

function tokenOverlap(answerTokens, refTokens) {
  if (answerTokens.length === 0 || refTokens.length === 0) return 0;
  const refSet = new Set(refTokens);
  const answerSet = new Set(answerTokens);
  let overlap = 0;
  for (const token of answerSet) if (refSet.has(token)) overlap += 1;
  const coverage = overlap / answerSet.size;
  const recall = overlap / refSet.size;
  return { overlap, coverage, recall, score: (coverage * 0.55 + recall * 0.45) };
}

/** 0~1 的文本相似度：词/二元组重合 + 字符二元组 Dice，面向口语短答。 */
export function theaterTextSimilarity(answer, reference) {
  const a = compactForMatch(answer);
  const b = compactForMatch(reference);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length >= 2 && b.length >= 2 && (a.includes(b) || b.includes(a))) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return 0.78 + 0.18 * ratio;
  }
  const tokenScore = tokenOverlap(tokenizeForMatch(answer), tokenizeForMatch(reference)).score;
  const charScore = diceCoefficient(ngramSet(answer), ngramSet(reference));
  return Math.max(0, Math.min(1, tokenScore * 0.65 + charScore * 0.35));
}

function detectScript(text) {
  const raw = String(text || "");
  const latin = (raw.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  const cjk = (raw.match(/[㐀-鿿]/g) || []).length;
  const kana = (raw.match(/[぀-ヿ]/g) || []).length;
  const hangul = (raw.match(/[가-힯]/g) || []).length;
  return { latin, cjk, kana, hangul };
}

function targetLanguageMismatch(answer, language, referenceTranslations = []) {
  const script = detectScript(answer);
  const code = normalizeTheaterLanguage(language);
  let wrongScript = false;
  if (["en-US", "fr-FR", "es-ES"].includes(code)) {
    wrongScript = script.latin === 0 || (script.cjk + script.kana + script.hangul) > script.latin * 1.5;
  } else if (code === "ko-KR") {
    wrongScript = script.hangul === 0 && (script.latin + script.cjk) > 1;
  } else if (code === "ja-JP") {
    wrongScript = script.kana === 0 && script.latin > script.cjk + script.kana;
  } else if (code === "zh-CN") {
    wrongScript = script.cjk === 0 && script.latin > 1;
  }
  if (!wrongScript) return { wrong: false, meaningFromTranslation: 0 };
  // 用中文/母语回答时，至少确认 ta 是否真的理解了意思（对照参考译文）。
  const translationScore = referenceTranslations.reduce((best, ref) => {
    const score = theaterTextSimilarity(answer, ref);
    return Math.max(best, score);
  }, 0);
  return { wrong: true, meaningFromTranslation: translationScore };
}

/* ---------- 本地语义判分兜底 ---------- */

/**
 * AI 判分不可用时的本地兜底：只做“相对意思”的近似匹配，不要求标准答案逐字一致。
 * 真正的非标准语义判断由后端 AI 判分完成，这里保证降级时流程不中断。
 */
export function localEvaluateTheaterAnswer({ answer, beat, language = "en-US", attempts = 1 } = {}) {
  const safeBeat = isObj(beat) ? beat : {};
  const userAnswer = cleanText(answer, 1000);
  const references = (Array.isArray(safeBeat.reference_answers) ? safeBeat.reference_answers : [])
    .map((item) => (typeof item === "string" ? { text: item, translation: "", style: "" } : item))
    .map((item) => ({
      text: cleanText(item?.text, 300),
      translation: cleanText(item?.translation, 300),
      style: cleanText(item?.style, 30),
    }))
    .filter((item) => item.text);
  const referenceTranslations = references.map((item) => item.translation).filter(Boolean);
  const bestRef = references.reduce((best, ref) => {
    const score = theaterTextSimilarity(userAnswer, ref.text);
    if (!best || score > best.score) return { ref, score };
    return best;
  }, null);
  const standardRef = bestRef?.ref
    || { text: cleanText(safeBeat.meaning, 240), translation: "", style: "" };
  const fallbackRef = references.find((ref) => ref.text !== standardRef.text) || null;
  const meaning = cleanText(safeBeat.meaning, 300);
  const hint = cleanText(safeBeat.hint || safeBeat.hint_translation, 300);
  const answerCompact = compactForMatch(userAnswer);
  const refCompact = compactForMatch(standardRef.text);

  const baseVerdict = (patch) => ({
    correct: false,
    meaning_ok: false,
    wrong_language: false,
    confidence: 0.55,
    matched_points: [],
    missing_points: [],
    feedback_zh: "",
    meaning_gap: "",
    correction: standardRef.text,
    correction_note: "",
    alternative: fallbackRef?.text || "",
    translation: standardRef.translation || "",
    next_hint: hint,
    source: "local",
    ...patch,
  });

  if (!answerCompact) {
    return baseVerdict({
      feedback_zh: "还没有听到你的表达，先开口或输入一句试试。",
      meaning_gap: meaning ? `这里需要表达：${meaning}` : "先回应对方的问题。",
      confidence: 0.9,
    });
  }

  const mismatch = targetLanguageMismatch(userAnswer, language, referenceTranslations);
  if (mismatch.wrong) {
    if (mismatch.meaningFromTranslation >= 0.58) {
      return baseVerdict({
        meaning_ok: true,
        wrong_language: true,
        confidence: 0.72,
        feedback_zh: "意思理解对了，不过这句话要用目标语言说出来，虚拟人才能接下去。",
        meaning_gap: "把刚才的意思换成目标语言再试一次。",
        correction_note: "可以先照着提示词组织句子，不用一次说完美。",
      });
    }
    return baseVerdict({
      feedback_zh: "这句话还没有用目标语言表达，换一种说法再试试。",
      meaning_gap: meaning ? `这里需要表达：${meaning}` : "用目标语言回应当前的场景问题。",
      confidence: 0.66,
    });
  }

  const score = bestRef?.score || 0;
  const refTokens = tokenizeForMatch(standardRef.text);
  const answerTokens = tokenizeForMatch(userAnswer);
  const tokenStats = tokenOverlap(answerTokens, refTokens);
  const enoughLength = answerCompact.length >= Math.max(2, Math.min(8, refCompact.length * 0.35));
  const exact = Boolean(answerCompact && refCompact) && (answerCompact === refCompact || (refCompact.length >= 3 && answerCompact.includes(refCompact)));
  const correct = exact || score >= 0.66 || (tokenStats.recall >= 0.72 && tokenStats.overlap >= 2 && enoughLength);
  const meaningOk = correct || score >= 0.48 || (tokenStats.recall >= 0.55 && enoughLength);

  if (correct) {
    const natural = !exact && score < 0.93;
    return baseVerdict({
      correct: true,
      meaning_ok: true,
      confidence: Math.max(0.6, Math.min(0.9, score + 0.12)),
      matched_points: [meaning || "交际意图对上了"].filter(Boolean),
      feedback_zh: natural
        ? "意思对上了，表达稍微换了个说法，完全可以继续交流。"
        : "意思准确，对方听懂了。",
      correction: natural ? standardRef.text : userAnswer,
      correction_note: natural ? "更自然/标准的说法可以这样讲：" : "",
      alternative: fallbackRef?.text || "",
      translation: standardRef.translation || "",
    });
  }

  const missing = Array.isArray(safeBeat.key_points)
    ? safeBeat.key_points.map((item) => cleanText(item, 100)).filter(Boolean).slice(0, 3)
    : [];
  return baseVerdict({
    meaning_ok: meaningOk,
    confidence: meaningOk ? 0.5 : 0.68,
    missing_points: missing.length ? missing : (meaning ? [meaning] : []),
    feedback_zh: meaningOk
      ? "方向接近了，但关键信息还没说清楚，换个说法把意思补完整。"
      : "这句话和场景里要表达的意思不太一样，先看看提示再试一次。",
    meaning_gap: meaning ? `这里需要表达的是：${meaning}` : "还没有对上对方的交际意图。",
    correction_note: attempts >= 2 ? "可以参考下面的表达，再用自己的话说一遍。" : "",
  });
}

/** 统一清洗 AI / 本地判分结果，保证前端拿到的字段完整一致。 */
export function normalizeTheaterVerdict(raw, fallback = null) {
  const source = isObj(raw) ? raw : {};
  const base = isObj(fallback) ? fallback : {};
  const pickText = (value, fallbackValue, max) => {
    const next = cleanText(value, max);
    return next || cleanText(fallbackValue, max);
  };
  const rawCorrect = source.correct ?? base.correct;
  const wrongLanguage = source.wrong_language === true || base.wrong_language === true;
  // 用了非目标语言回答时，即使意思接近也不能放行，必须请用户用目标语言再说一遍。
  const correct = !wrongLanguage && (rawCorrect === true || rawCorrect === "true");
  const rawMeaning = source.meaning_ok ?? base.meaning_ok;
  let meaningOk = rawMeaning === undefined ? correct : rawMeaning === true || rawMeaning === "true";
  if (correct) meaningOk = true;
  const confidenceRaw = Number(source.confidence ?? base.confidence ?? (correct ? 0.8 : 0.6));
  const listOfText = (value, fallbackValue) => {
    const items = Array.isArray(value) ? value : Array.isArray(fallbackValue) ? fallbackValue : [];
    return items.map((item) => cleanText(item, 120)).filter(Boolean).slice(0, 4);
  };
  const feedback = pickText(
    source.feedback_zh ?? source.feedback,
    base.feedback_zh || (correct ? "意思对上了，继续交流。" : "还差一点，再试一次。"),
    240
  );
  return {
    correct,
    meaning_ok: meaningOk,
    wrong_language: wrongLanguage,
    confidence: Number.isFinite(confidenceRaw) ? Math.max(0, Math.min(1, confidenceRaw)) : 0.6,
    matched_points: listOfText(source.matched_points, base.matched_points),
    missing_points: listOfText(source.missing_points, base.missing_points),
    feedback_zh: feedback,
    meaning_gap: pickText(source.meaning_gap, base.meaning_gap, 240),
    correction: pickText(source.correction, base.correction, 300),
    correction_note: pickText(source.correction_note, base.correction_note, 240),
    alternative: pickText(source.alternative, base.alternative, 300),
    translation: pickText(source.translation, base.translation, 300),
    next_hint: pickText(source.next_hint, base.next_hint, 240),
    source: source.source === "ai" || base.source === "local" ? (source.source || base.source) : "ai",
  };
}

/* ---------- 场景与会话工具 ---------- */

export const THEATER_BACKGROUNDS = [
  "cafe", "restaurant", "hotel", "airport", "street", "shop", "office",
  "hospital", "station", "park", "school", "home", "generic",
];

export function isTheaterBackground(value) {
  return THEATER_BACKGROUNDS.includes(String(value || ""));
}

export function normalizeTheaterBackground(value) {
  return isTheaterBackground(value) ? String(value) : "generic";
}

export function theaterBeatList(scene) {
  return Array.isArray(scene?.beats) ? scene.beats.filter((beat) => isObj(beat)) : [];
}

export function theaterUserBeats(scene) {
  return theaterBeatList(scene).filter((beat) => beat.type === "user");
}

export function theaterUserBeatOrdinal(scene, beatIndex) {
  const beats = theaterBeatList(scene);
  let ordinal = 0;
  for (let index = 0; index <= Math.min(beatIndex, beats.length - 1); index += 1) {
    if (beats[index]?.type === "user") ordinal += 1;
  }
  return ordinal;
}

export function theaterSceneCharacter(scene, characterId) {
  const list = Array.isArray(scene?.characters) ? scene.characters : [];
  return list.find((item) => item?.id === characterId) || list[0] || null;
}

export function theaterBeatLines(beat) {
  if (!isObj(beat)) return [];
  if (beat.type === "user") {
    return [{
      speaker: beat.speaker || "",
      text: beat.prompt_text || "",
      translation: beat.prompt_translation || "",
      tone: "curious",
    }];
  }
  return (Array.isArray(beat.lines) ? beat.lines : []).filter((line) => isObj(line) && line.text);
}

/** 场景摘要：给判分请求 / 场景卡片 / 历史记录用，去掉冗长对话。 */
export function theaterSceneContext(scene) {
  const safe = isObj(scene) ? scene : {};
  return {
    title: cleanText(safe.title, 60),
    location: cleanText(safe.location, 80),
    time: cleanText(safe.time, 80),
    atmosphere: cleanText(safe.atmosphere, 80),
    goal: cleanText(safe.goal, 200),
    user_role: cleanText(safe.user_role, 160),
    custom_content: cleanText(safe.custom_content, 240),
    characters: (Array.isArray(safe.characters) ? safe.characters : []).slice(0, 3).map((item) => ({
      id: cleanText(item?.id, 20),
      name: cleanText(item?.name, 30),
      role: cleanText(item?.role, 40),
    })),
  };
}

/** 判分只需要当前这一句的期望意思与参考答案，不带整段剧情。 */
export function theaterBeatContext(beat) {
  const safe = isObj(beat) ? beat : {};
  return {
    prompt_text: cleanText(safe.prompt_text, 300),
    prompt_translation: cleanText(safe.prompt_translation, 300),
    meaning: cleanText(safe.meaning, 240),
    accepted_meanings: (Array.isArray(safe.accepted_meanings) ? safe.accepted_meanings : [])
      .map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 5),
    key_points: (Array.isArray(safe.key_points) ? safe.key_points : [])
      .map((item) => cleanText(item, 120)).filter(Boolean).slice(0, 5),
    reference_answers: (Array.isArray(safe.reference_answers) ? safe.reference_answers : [])
      .map((item) => (typeof item === "string"
        ? { text: cleanText(item, 240), translation: "", style: "" }
        : {
            text: cleanText(item?.text, 240),
            translation: cleanText(item?.translation, 240),
            style: cleanText(item?.style, 24),
          }))
      .filter((item) => item.text)
      .slice(0, 5),
    avoid_meanings: (Array.isArray(safe.avoid_meanings) ? safe.avoid_meanings : [])
      .map((item) => cleanText(item, 140)).filter(Boolean).slice(0, 4),
    hint: cleanText(safe.hint, 240),
    hint_translation: cleanText(safe.hint_translation, 240),
  };
}

/** 保存到用户档案里的当前会话：裁掉反馈和过长记录，避免挤占状态体积。 */
export function compactTheaterSession(session) {
  if (!isObj(session) || !isObj(session.scene)) return null;
  const transcript = (Array.isArray(session.transcript) ? session.transcript : [])
    .slice(-12)
    .map((entry) => ({
      role: entry?.role === "user" ? "user" : "character",
      speaker: cleanText(entry?.speaker, 30),
      text: cleanText(entry?.text, 300),
      translation: cleanText(entry?.translation, 300),
      correct: entry?.correct === true ? true : entry?.correct === false ? false : undefined,
      at: cleanText(entry?.at, 30),
    }));
  return {
    id: cleanText(session.id, 60),
    scene: session.scene,
    level: isTheaterLevel(session.level) ? session.level : "beginner",
    language: normalizeTheaterLanguage(session.language),
    beatIndex: Math.max(0, Number(session.beatIndex) || 0),
    attempts: isObj(session.attempts) ? session.attempts : {},
    firstTry: Math.max(0, Number(session.firstTry) || 0),
    answered: Math.max(0, Number(session.answered) || 0),
    startedAt: cleanText(session.startedAt, 30),
    transcript,
    custom: session.custom === true,
  };
}

export function sanitizeCustomSceneBrief(raw) {
  const safe = isObj(raw) ? raw : {};
  return {
    id: cleanText(safe.id, 60) || `custom_${Date.now().toString(36)}`,
    title: cleanText(safe.title, 30),
    description: cleanMultiline(safe.description, 400),
    user_role: cleanText(safe.user_role, 120),
    goal: cleanText(safe.goal, 200),
    custom_content: cleanText(safe.custom_content, 300),
    must_use: cleanText(safe.must_use, 200),
    level: isTheaterLevel(safe.level) ? safe.level : "beginner",
    language: normalizeTheaterLanguage(safe.language),
    created_at: cleanText(safe.created_at, 40) || new Date().toISOString(),
  };
}

export { cleanText as theaterCleanText, cleanMultiline as theaterCleanMultiline };
