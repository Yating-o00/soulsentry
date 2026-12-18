// 语音识别 / 朗读可用的语言。语音识别必须明确告诉浏览器语言，否则外语很容易被按中文识别。
export const VOICE_LANGUAGES = [
  { code: "zh-CN", label: "中文", short: "中" },
  { code: "en-US", label: "English", short: "EN" },
  { code: "ja-JP", label: "日本語", short: "日" },
  { code: "ko-KR", label: "한국어", short: "韩" },
  { code: "fr-FR", label: "Français", short: "FR" },
  { code: "es-ES", label: "Español", short: "ES" },
];

const LANGUAGE_PATTERNS = [
  { code: "ja-JP", pattern: /日语|日文|日本語|japanese/i },
  { code: "ko-KR", pattern: /韩语|韩文|한국어|korean/i },
  { code: "fr-FR", pattern: /法语|法文|français|francais|french/i },
  { code: "es-ES", pattern: /西班牙语|español|espanol|spanish/i },
  { code: "en-US", pattern: /英语|英文|english/i },
  { code: "zh-CN", pattern: /中文|汉语|普通话|chinese|mandarin/i },
];

// 服务端阿里云一句话识别当前支持中文普通话与英文；其他语言只能依赖浏览器识别。
const SERVER_ASR_LANGUAGES = new Set(["zh-CN", "en-US"]);

export function serverAsrSupports(code) {
  return SERVER_ASR_LANGUAGES.has(String(code || ""));
}

/** 口语/语言练习类搭子：语音输入要优先保证目标语言能被识别。 */
export function isLanguagePracticeBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const home = buddy.home && typeof buddy.home === "object" ? buddy.home : {};
  const capabilityKeys = (Array.isArray(buddy.capabilities) ? buddy.capabilities : [])
    .map((item) => (typeof item === "string" ? item : item?.key))
    .filter(Boolean);
  if (capabilityKeys.includes("language_practice") || home.kind === "language") return true;
  const modules = Array.isArray(buddy.modules) ? buddy.modules : [];
  if (modules.some((item) => item && typeof item === "object" && item.mode === "language")) return true;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.description,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    home.title,
    home.subtitle,
    home.level,
    home.focus,
    ...(Array.isArray(home.scenarios) ? home.scenarios.flatMap((item) => [item?.title, item?.goal, item?.prompt]) : []),
    ...(Array.isArray(home.quick_actions) ? home.quick_actions.flatMap((item) => [item?.label, item?.prompt]) : []),
    ...modules.filter((item) => item && typeof item === "object").flatMap((item) => [item.label, item.instructions]),
  ].filter(Boolean).join(" ");
  return /(口语|陪练|发音|朗读|外语|英语|日语|韩语|法语|西语|english|japanese|korean|french|spanish|pronunciation|language practice)/i.test(corpus);
}

export function voiceLanguageLabel(code) {
  return VOICE_LANGUAGES.find((item) => item.code === code)?.label || code || "中文";
}

export function voiceLanguageShort(code) {
  return VOICE_LANGUAGES.find((item) => item.code === code)?.short || "中";
}

/** 从搭子/功能说明中推断外语；找不到时回落到调用方给的语言。 */
export function detectVoiceLanguage(text, fallback = "zh-CN") {
  const corpus = String(text || "");
  if (!corpus) return fallback;
  const match = LANGUAGE_PATTERNS.find((item) => item.pattern.test(corpus));
  return match?.code || fallback;
}

/** 朗读前清掉 Markdown 符号，避免把星号、井号念出来。 */
export function cleanSpeechText(text) {
  return String(text || "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_#`>]/g, "")
    .trim();
}
