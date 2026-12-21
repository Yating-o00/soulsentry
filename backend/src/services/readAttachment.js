import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { env } from "../config/env.js";
import { analyzeImage } from "./analyzeImage.js";

// Agent 读附件的统一入口：文件提文本（pdf/doc/docx/wps/xlsx/txt/html/csv 等），图片走视觉识别管线。
// 供心流对话、协同空间 Agent、自动执行等需要"读用户附件"的管道复用。

const MAX_FILE_SIZE = 200 * 1024 * 1024;
const DEFAULT_MAX_ATTACHMENT_CHARS = 8000;
// 资料库/论文原文要保留结构和全文，不能沿用聊天附件的 8000 字截断。
// 论文搭子的资料作为数据库使用，按 200 万字保留完整正文，不再因为 20 万字截断长论文。
export const MATERIAL_MAX_CHARS = 2_000_000;
const OCR_PAGE_LIMIT = 6;
const OCR_MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const TEXT_EXTENSIONS = [
  ".txt", ".md", ".csv", ".json", ".ipynb", ".log",
  ".tex", ".bib", ".xml", ".yaml", ".yml", ".ini", ".conf",
  ".js", ".jsx", ".ts", ".tsx", ".py", ".java", ".c", ".cpp", ".h", ".hpp", ".sql", ".r",
];

// /uploads/xxx 或 uploads/xxx → 磁盘绝对路径；防目录穿越，只允许纯文件名
export function resolveUploadPath(fileUrl) {
  let raw = String(fileUrl || "").trim();
  if (raw.startsWith("/")) raw = raw.slice(1);
  if (!raw.startsWith("uploads/")) return null;
  const name = decodeURIComponent(raw.slice("uploads/".length)).split("/")[0];
  if (!name || name.includes("..")) return null;
  return path.resolve(process.cwd(), env.UPLOAD_DIR, name);
}

/** 单行内压缩空白，但保留换行；连续空行压成一个。 */
function preserveLinesText(value) {
  const lines = String(value || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t 　]+/g, " ").trim());
  const out = [];
  for (const line of lines) {
    if (!line) {
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      continue;
    }
    out.push(line);
  }
  while (out.length > 0 && out[out.length - 1] === "") out.pop();
  return out.join("\n");
}

/**
 * PDF 抽出来的文字通常每行都是视觉换行：
 * - 行尾是句号/分号 → 视为段落结束；
 * - 行尾没有标点 → 是同一段的软换行，接回上一行（中文不补空格）；
 * - 短行且像「一、」「第 3 章」「摘要」等 → 单独成段。
 */
export function reflowPdfText(value) {
  const lines = String(value || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t 　]+/g, " ").trim());
  const headingRe = /^(?:第\s*[一二三四五六七八九十百0-9]{1,6}\s*[章节部分篇]|[一二三四五六七八九十]{1,3}\s*[、.．]|[（(]\s*[一二三四五六七八九十0-9]{1,3}\s*[)）]|[0-9]{1,2}(?:\.[0-9]{1,2}){0,3}\s+[^\s]|摘\s*要|关键词|关键字|Abstract|Keywords|参考文献|References|引\s*言|绪\s*论|结\s*论|讨\s*论|研究方法|研究结果|致\s*谢|附\s*录)/i;
  const paragraphs = [];
  let current = "";
  const flush = () => {
    if (current.trim()) paragraphs.push(current.trim());
    current = "";
  };
  for (const line of lines) {
    if (!line) {
      flush();
      continue;
    }
    const isHeading = line.length <= 40 && headingRe.test(line) && !/[。！？；，,]$/.test(line);
    if (isHeading) {
      flush();
      paragraphs.push(line);
      continue;
    }
    if (!current) {
      current = line;
      continue;
    }
    const prevEndsSentence = /[。！？!?；;：:]$/.test(current);
    if (prevEndsSentence) {
      flush();
      current = line;
      continue;
    }
    const asciiJoin = /[A-Za-z0-9,]$/.test(current) && /^[A-Za-z0-9]/.test(line);
    current = `${current}${asciiJoin ? " " : ""}${line}`;
  }
  flush();
  return paragraphs.join("\n\n");
}

function normalizeText(value, { preserveLines = false, pdf = false } = {}) {
  if (preserveLines && pdf) return reflowPdfText(value);
  if (preserveLines) return preserveLinesText(value);
  return String(value || "").replace(/\s+/g, " ").trim();
}

function truncateText(text, maxChars, fileSize = 0) {
  if (text.length <= maxChars) return text;
  const sizeHint = fileSize > 0 ? `，原文件共 ${fileSize} 字节` : "";
  return `${text.slice(0, maxChars)}\n...（已截断${sizeHint}）`;
}

/** 把 PDF 页面渲染成临时 PNG，交给现有视觉识别管线逐页 OCR。 */
async function ocrPdfPages(filePath, displayName, { maxChars = DEFAULT_MAX_ATTACHMENT_CHARS, imageSystemPrompt = "", imagePrompt = "" } = {}) {
  let doc;
  try {
    const mupdf = await import("mupdf");
    doc = mupdf.Document.openDocument(fs.readFileSync(filePath), "application/pdf");
  } catch (error) {
    console.warn("[readAttachment] PDF 渲染器加载失败:", error?.message || error);
    return "";
  }
  const total = doc.countPages();
  const pageCount = Math.min(total, OCR_PAGE_LIMIT);
  if (pageCount <= 0) return "";
  const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_DIR);
  const mupdf = await import("mupdf");
  const pageTexts = new Array(pageCount).fill("");
  const results = await Promise.allSettled(
    Array.from({ length: pageCount }, async (_, index) => {
      const page = doc.loadPage(index);
      let scale = 1.7;
      let pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false);
      let png = Buffer.from(pixmap.asPNG());
      // 视觉模型单文件上限 8MB；过大的页面先降分辨率再试一次。
      while (png.length > OCR_MAX_IMAGE_BYTES && scale > 0.8) {
        scale -= 0.35;
        pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false);
        png = Buffer.from(pixmap.asPNG());
      }
      if (png.length > OCR_MAX_IMAGE_BYTES) return "";
      const tempName = `ocr-${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${index}.png`;
      const tempPath = path.join(uploadRoot, tempName);
      fs.mkdirSync(uploadRoot, { recursive: true });
      fs.writeFileSync(tempPath, png);
      try {
        const result = await analyzeImage({
          fileUrl: `/uploads/${tempName}`,
          ...(imageSystemPrompt ? { systemPrompt: imageSystemPrompt } : {}),
          ...(imagePrompt ? { userPrompt: imagePrompt } : {}),
        });
        return String(result?.extracted_text || "").trim();
      } finally {
        fs.rmSync(tempPath, { force: true });
      }
    })
  );
  results.forEach((result, index) => {
    if (result.status === "fulfilled" && result.value) pageTexts[index] = result.value;
    else if (result.status === "rejected") {
      console.warn("[readAttachment] 第 %d 页 OCR 失败:", index + 1, result.reason?.message || result.reason);
    }
  });
  const merged = pageTexts.filter(Boolean).join("\n\n");
  if (!merged) return "";
  const note = total > pageCount ? `\n（扫描件共 ${total} 页，已识别前 ${pageCount} 页）` : "";
  return `${merged}${note}`;
}

/** PDF 文字层不可信：空、只有页码、CID 占位符，或大量替换字符时都改走 OCR。 */
function isPoorPdfText(value) {
  const text = String(value || "");
  const compact = text.replace(/\s+/g, "");
  if (compact.length < 20) return true;
  if (/\(cid:\d+\)/i.test(text)) return true;
  const replacement = (text.match(/�/g) || []).length;
  return replacement / compact.length > 0.1;
}

/** pdf-parse 读不出时，再用 mupdf 的文字层读一遍；比直接 OCR 快且不依赖视觉模型。 */
async function readPdfTextWithMupdf(filePath) {
  try {
    const mupdf = await import("mupdf");
    const doc = mupdf.Document.openDocument(fs.readFileSync(filePath), "application/pdf");
    const total = Math.min(doc.countPages(), 300);
    const parts = [];
    for (let index = 0; index < total; index += 1) {
      const page = doc.loadPage(index);
      const text = String(page.toStructuredText().asText() || "").trim();
      if (text) parts.push(text);
    }
    return parts.join("\n\n");
  } catch (error) {
    console.warn("[readAttachment] mupdf 文字层读取失败:", error?.message || error);
    return "";
  }
}

async function readPdfText(filePath, displayName, options) {
  let text = "";
  try {
    const buffer = fs.readFileSync(filePath);
    const parsed = await pdfParse(buffer);
    text = String(parsed.text || "");
  } catch (error) {
    console.warn("[readAttachment] PDF 文字层解析失败，尝试 OCR:", error?.message || error);
  }
  // 扫描件没有文字层，或字体缺少 ToUnicode 映射时 pdf-parse 会返回空/CID 乱码。
  if (isPoorPdfText(text)) {
    const mupdfText = await readPdfTextWithMupdf(filePath);
    if (!isPoorPdfText(mupdfText)) {
      text = mupdfText;
    } else {
      const ocrText = await ocrPdfPages(filePath, displayName, options);
      // OCR 也失败时不要保留 CID 乱码，让上层给出「换一份带文字层的 PDF」的明确提示。
      text = ocrText || "";
    }
  }
  return text;
}

async function readLegacyWord(filePath) {
  // word-extractor 同时能读部分 WPS 导出的 OLE 复合文档。
  const extractor = new WordExtractor();
  const doc = await extractor.extract(filePath);
  return String(doc.getBody() || "");
}

function decodeXmlEntities(value) {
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

/** RTF 里的中文通常是 \'hh 十六进制字节（GBK）或 \uN 转义；按顺序解码，别直接丢掉。 */
export function decodeRtfText(value) {
  let text = String(value || "").replace(/\r\n?/g, "\n");
  // 字体表/颜色表在正文之前，先跳到第一个段落标记，避免字体名混进资料。
  const bodyStart = text.search(/\\pard\b/);
  if (bodyStart > 0) text = text.slice(bodyStart);
  // \uN 后面的 ? 和空格是 RTF 分隔符，要一起吃掉，否则中文会变成「第 一 章」。
  text = text.replace(/\\u(-?\d+)\?? ?/g, (_, raw) => {
    const code = ((Number(raw) % 65536) + 65536) % 65536;
    return String.fromCharCode(code);
  });
  text = text.replace(/(?:\\'[0-9a-f]{2})+/gi, (run) => {
    const bytes = Uint8Array.from((run.match(/[0-9a-f]{2}/gi) || []).map((hex) => parseInt(hex, 16)));
    try {
      return new TextDecoder("gbk").decode(bytes);
    } catch {
      return Buffer.from(bytes).toString("latin1");
    }
  });
  return text
    .replace(/\\par[d]?\b/gi, "\n")
    .replace(/\\line\b/gi, "\n")
    .replace(/\\tab\b/gi, "\t")
    // 反斜杠 + 换行是 RTF 的软换行控制符，保留成真正的换行。
    .replace(/\\\n/g, "\n")
    .replace(/\\[a-z]+-?\d* ?/gi, " ")
    .replace(/\\\*/g, "")
    .replace(/[{}]/g, " ")
    .replace(/\\/g, " ")
    .replace(/([㐀-鿿])[ \t]+(?=[，。！？；：、])/g, "$1")
    .replace(/(?<=[，。！？；：、])[ \t]+(?=[㐀-鿿])/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** OOXML（docx/wps）兜底：直接解压 word/document.xml，按段落抽 <w:t> 文本。 */
async function readDocxXmlText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) return "";
  const paragraphs = [];
  for (const paragraph of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi)) {
    const runs = [...paragraph[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/gi)]
      .map((match) => decodeXmlEntities(match[1]));
    if (runs.length > 0) paragraphs.push(runs.join(""));
  }
  return paragraphs.join("\n");
}

/** .pptx：按页读 ppt/slides/slideN.xml 中的 <a:t> 文本，保留页码顺序。 */
async function readPptxText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });
  const parts = [];
  for (let index = 0; index < slides.length; index += 1) {
    const xml = await zip.file(slides[index])?.async("string");
    if (!xml) continue;
    const lines = [...xml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/gi)]
      .map((match) => decodeXmlEntities(match[1]).trim())
      .filter(Boolean);
    if (lines.length > 0) parts.push(`【第 ${index + 1} 页】\n${lines.join("\n")}`);
  }
  return parts.join("\n\n");
}

/** .odt：解压 content.xml，按段落抽文本。 */
async function readOpenDocumentText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file("content.xml")?.async("string");
  if (!xml) return "";
  return [...xml.matchAll(/<text:(?:p|h)[^>]*>([\s\S]*?)<\/text:(?:p|h)>/gi)]
    .map((match) => decodeXmlEntities(match[1].replace(/<text:(?:s|tab)\b[^>]*\/?>/gi, " ").replace(/<[^>]+>/g, "")))
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n\n");
}

/**
 * 提取文件文本内容，返回带【文件名】包装的字符串；失败/不支持时返回兜底说明而不抛错。
 * @param {string} fileUrl /uploads/ 形式的地址
 * @param {string} fileName 展示用文件名
 * @param {{ maxChars?: number, preserveLines?: boolean }} options 资料库需保留全文与段落时传入
 */
export async function extractFileText(fileUrl, fileName, options = {}) {
  try {
    const displayName = fileName || "未知文件";
    const filePath = resolveUploadPath(fileUrl);
    if (!filePath || !fs.existsSync(filePath)) return null;

    // 上传落盘时保留了原始扩展名；优先用磁盘名判断类型，
    // 避免调用方传入的展示名被截断后丢掉 .docx/.pdf 后缀。
    const ext = path.extname(filePath).toLowerCase() || path.extname(fileName || "").toLowerCase();
    const maxChars = Math.max(200, Number(options.maxChars) || DEFAULT_MAX_ATTACHMENT_CHARS);
    const preserveLines = Boolean(options.preserveLines);
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_FILE_SIZE) {
      return `【${displayName}】文件过大，仅作为背景参考`;
    }

    let text = "";
    if (TEXT_EXTENSIONS.includes(ext)) {
      text = fs.readFileSync(filePath, "utf8");
    } else if ([".html", ".htm"].includes(ext)) {
      text = fs.readFileSync(filePath, "utf8").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    } else if (ext === ".pdf") {
      text = await readPdfText(filePath, displayName, {
        maxChars,
        imageSystemPrompt: options.imageSystemPrompt || "",
        imagePrompt: options.imagePrompt || "",
      });
    } else if (ext === ".docx") {
      const buffer = fs.readFileSync(filePath);
      try {
        const result = await mammoth.extractRawText({ buffer });
        text = result.value || "";
      } catch (_mammothError) {
        text = "";
      }
      // 少数 docx 的样式/兼容模式会让 mammoth 读空，直接解压 XML 再兜一层。
      if (!text.trim()) {
        try { text = await readDocxXmlText(buffer); } catch (_zipError) { text = ""; }
      }
    } else if (ext === ".doc") {
      text = await readLegacyWord(filePath);
    } else if ([".wps", ".wpt"].includes(ext)) {
      // 新版 WPS 有时实际是 OOXML，先按 docx 读；失败再按老式复合文档读。
      try {
        const buffer = fs.readFileSync(filePath);
        const result = await mammoth.extractRawText({ buffer });
        text = result.value || "";
      } catch (_mammothError) {
        text = "";
      }
      if (!text.trim()) {
        try { text = await readLegacyWord(filePath); } catch (_legacyError) { text = ""; }
      }
      if (!text.trim()) {
        try { text = await readDocxXmlText(fs.readFileSync(filePath)); } catch (_zipError) { text = ""; }
      }
    } else if (ext === ".rtf") {
      text = decodeRtfText(fs.readFileSync(filePath, "utf8"));
    } else if (ext === ".pptx") {
      text = await readPptxText(fs.readFileSync(filePath));
    } else if (ext === ".odt") {
      text = await readOpenDocumentText(fs.readFileSync(filePath));
    } else if ([".ppt"].includes(ext)) {
      return `【${displayName}】暂不支持旧版 PPT，请另存为 .pptx、PDF 或 Word 后再上传`;
    } else if ([".xlsx", ".xls"].includes(ext)) {
      const buffer = fs.readFileSync(filePath);
      const workbook = XLSX.read(buffer, { type: "buffer" });
      text = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        return `【工作表：${name}】\n${XLSX.utils.sheet_to_csv(sheet)}`;
      }).join("\n\n");
    } else if ([".caj", ".nh", ".kdh"].includes(ext)) {
      return `【${displayName}】暂不支持 CAJ/知网格式，请在知网导出 PDF 后再上传`;
    } else {
      return `【${displayName}】不支持的文件类型，仅作为背景参考`;
    }

    text = normalizeText(text, { preserveLines, pdf: ext === ".pdf" });
    text = truncateText(text, maxChars, stat.size);
    if (!text.trim()) return `【${displayName}】文件内容为空，仅作为背景参考`;
    return `【${displayName}】\n${text}`;
  } catch (err) {
    console.error("[readAttachment] extractFileText error:", err?.message || err);
    return `【${fileName || "未知文件"}】文件内容提取失败，仅作为背景参考`;
  }
}

/**
 * 图片内容识别：复用 analyzeImage 视觉管线（OCR 转录 + 结构化摘要），失败返回 null。
 */
export async function extractImageText(fileUrl, fileName, { maxChars = DEFAULT_MAX_ATTACHMENT_CHARS, imageSystemPrompt = "", imagePrompt = "" } = {}) {
  try {
    const r = await analyzeImage({
      fileUrl,
      ...(imageSystemPrompt ? { systemPrompt: imageSystemPrompt } : {}),
      ...(imagePrompt ? { userPrompt: imagePrompt } : {}),
    });
    if (!r) return null;
    const suggestion = r.suggestion && typeof r.suggestion === "object"
      ? (r.suggestion.summary || r.suggestion.title || "")
      : "";
    const desc = [r.extracted_text, suggestion].filter(Boolean).join("；").trim();
    if (!desc) return null;
    return `【${fileName || "图片"}】\n${desc.slice(0, maxChars)}`;
  } catch (err) {
    console.warn("[readAttachment] extractImageText failed:", err?.message || err);
    return null;
  }
}

/** 展示名最多 120 字，但必须保留扩展名：长论文文件名不能因为截断变成「不支持的类型」。 */
function truncateDisplayName(value, max = 120) {
  const raw = String(value || "附件").trim() || "附件";
  if (raw.length <= max) return raw;
  const ext = path.extname(raw).slice(0, 12);
  return `${raw.slice(0, Math.max(1, max - ext.length))}${ext}`;
}

/**
 * 统一入口：按附件类型分发到文件/图片提取。
 * @param {object} att { url, name, type, size }
 * @param {{ maxChars?: number, preserveLines?: boolean }} options
 * @returns {Promise<string|null>} 带【文件名】包装的内容；无法读取返回 null
 */
export async function readAttachmentText(att, options = {}) {
  const url = String(att?.url || att?.file_url || "");
  const name = truncateDisplayName(att?.name || att?.file_name || "附件");
  const type = String(att?.type || att?.file_type || "");
  if (!url) return null;
  if (type.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp)$/i.test(name)) {
    return extractImageText(url, name, options);
  }
  return extractFileText(url, name, options);
}
