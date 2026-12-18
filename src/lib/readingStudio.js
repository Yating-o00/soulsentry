// 读书搭子阅读工作台：共享纯逻辑 + 图书馆封面视觉辅助。
export * from "../../shared/readingStudio.js";

const BOOK_COVER_THEMES = [
  { cover: "#5b4a76", spine: "#463760", ink: "#f3edf9", accent: "#c8b6e2", pattern: "arch" },
  { cover: "#47557c", spine: "#364366", ink: "#eef2fb", accent: "#aebde0", pattern: "lines" },
  { cover: "#4e6570", spine: "#3b4f59", ink: "#edf5f6", accent: "#a9c6cf", pattern: "circle" },
  { cover: "#5d5470", spine: "#48405b", ink: "#f4f1f7", accent: "#c5b9d8", pattern: "grid" },
  { cover: "#59605a", spine: "#444b45", ink: "#f0f4ef", accent: "#bcc9bb", pattern: "arch" },
  { cover: "#6b5866", spine: "#544452", ink: "#fbf1f5", accent: "#d6bccb", pattern: "circle" },
  { cover: "#4c5f72", spine: "#3a4a5b", ink: "#eff4fa", accent: "#b4c8dc", pattern: "lines" },
];

function hashTitle(title) {
  let hash = 0;
  const text = String(title || "");
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 10007;
  }
  return hash;
}

export function bookCoverTheme(title) {
  const theme = BOOK_COVER_THEMES[hashTitle(title) % BOOK_COVER_THEMES.length];
  return { ...theme, seed: hashTitle(title) };
}

export function readingProgressPct(page, total) {
  const current = Math.max(0, Number(page) || 0);
  const overall = Math.max(0, Number(total) || 0);
  if (overall <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((current / overall) * 100)));
}
