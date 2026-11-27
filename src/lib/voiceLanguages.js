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
