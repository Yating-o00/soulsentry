// 手写/纸面记账单识别：专用视觉提示词 + 结构化账目 + 本地合计校验。
// 与通用图片识别分开，避免把记账单误判成普通表格，也避免丢掉金额、收入/支出方向。
import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";
import { chinaDate } from "../lib/chinaTime.js";
import { callKimiChat, invokeKimiText, parseModelJson } from "../lib/kimi.js";
import { ocrWithAliyun, VISION_MODELS } from "./analyzeImage.js";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_ENTRIES = 100;
const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const CATEGORIES = new Set(["餐饮", "交通", "购物", "居住", "娱乐", "医疗", "学习", "收入", "其他"]);
const TOTAL_ROW_RE = /^(合计|总计|小计|结余|余额|total|balance|sum)/i;

const LEDGER_SYSTEM_PROMPT = `你是心栈 SoulSentry 的纸面记账单识别器。图片是一张手写或打印的记账单。请逐行忠实识别，并输出严格 JSON。

硬性规则：
1. 先逐行转录图片里所有可见文字，保留行列结构、数字、小数点、负号、勾叉和涂改痕迹；不要润色、不要补全。
2. 只提取图片中真实出现的账目。看不清的数字不要猜：amount 填 0，needs_review=true，并在 warnings 中写明第几行不清楚。
3. 金额方向：收入/工资/退款/收款/红包/利息/转入/+ → type="income"；支出/花/买/付/消费/转出/- → type="expense"。如果记账单有「收入」「支出」两列，按所在列判断；没有明确标记时默认 expense。
4. 金额保留两位小数，例如 12.5 元和 12 元 5 角都写成 12.50；不要四舍五入，注意 0 与 O、1 与 7、5 与 S、小数点。
5. 合计/总计/小计/结余/余额行不要放进 entries，放进 declared；如果合计行被划掉或多处出现，以最清楚的最终合计为准，并在 warnings 说明。
6. 分类只能从：餐饮、交通、购物、居住、娱乐、医疗、学习、收入、其他 中选择。
7. 日期尽量补全为 YYYY-MM-DD；只写月日时按当前年份推断；看不清就留空，不要编造。
8. 如果图片不是记账单、或没有可读账目：entries 返回空数组，warnings 说明原因（如「照片模糊」「只拍到一半」）。
9. 绝不编造商家、日期、金额或分类。输出 JSON，不要 markdown、代码块或解释。

输出结构：
{
  "extracted_text": "逐行转录",
  "document": { "title": "", "date": "YYYY-MM-DD或空", "currency": "CNY" },
  "entries": [
    { "line": 1, "date": "YYYY-MM-DD或空", "item": "事项/商家", "category": "餐饮", "amount": 12.5, "type": "expense", "note": "", "needs_review": false }
  ],
  "declared": { "total_expense": null, "total_income": null, "balance": null },
  "warnings": [],
  "confidence": 0.0
}`;

const OCR_TEXT_PROMPT = `下面是从一张纸面记账单图片 OCR 出来的文字（可能有错字、漏行）。请只依据这段文字做结构化整理：
- 不得编造 OCR 中不存在的账目或金额；
- 无法确定金额/方向的行标记 needs_review=true，并写入 warnings；
- 合计行放入 declared，不放入 entries；
- 仍按系统要求输出完整 JSON。`;

function cleanText(value, max = 200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function resolveUploadPath(fileUrl) {
  const raw = String(fileUrl || "").trim();
  if (!raw.startsWith("/uploads/")) return null;
  const name = decodeURIComponent(raw.slice("/uploads/".length)).split("/")[0];
  if (!name || name.includes("..")) return null;
  return path.resolve(process.cwd(), env.UPLOAD_DIR, name);
}

function imageDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] || "image/jpeg";
  return `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

/** 金额解析：只认图片/模型明确给出的阿拉伯数字，不猜测中文数字。 */
export function parseMoney(value) {
  if (typeof value === "number") return Number.isFinite(value) ? round2(value) : null;
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  // 手写账本常见「12元5角」「5角」「3分」写法
  const yuanJiao = raw.match(/(-?\d+(?:\.\d+)?)\s*元\s*(\d{1,2})\s*角(?:\s*(\d{1,2})\s*分)?/);
  if (yuanJiao) {
    const base = Number(yuanJiao[1]);
    const fraction = Number(yuanJiao[2]) / 10 + Number(yuanJiao[3] || 0) / 100;
    return round2(base + (base < 0 ? -fraction : fraction));
  }
  const yuanFen = raw.match(/(-?\d+(?:\.\d+)?)\s*元\s*(\d{1,2})\s*分/);
  if (yuanFen) {
    const base = Number(yuanFen[1]);
    const fraction = Number(yuanFen[2]) / 100;
    return round2(base + (base < 0 ? -fraction : fraction));
  }
  const jiaoOnly = raw.match(/(-?\d+(?:\.\d+)?)\s*角/);
  if (jiaoOnly) return round2(Number(jiaoOnly[1]) / 10);
  const fenOnly = raw.match(/(-?\d+(?:\.\d+)?)\s*分/);
  if (fenOnly) return round2(Number(fenOnly[1]) / 100);
  const normalized = raw
    .replace(/[¥￥,，\s]/g, "")
    .replace(/元|块钱|块|角|分|人民币|RMB/gi, "");
  const match = normalized.match(/-?\d+(?:\.\d{1,2})?/);
  if (!match) return null;
  const number = Number(match[0]);
  return Number.isFinite(number) ? round2(number) : null;
}

function normalizeDate(value) {
  const raw = cleanText(value, 40);
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const full = raw.match(/^(\d{4})[\/.年-](\d{1,2})[\/.月-](\d{1,2})日?$/);
  if (full) {
    return `${full[1]}-${String(full[2]).padStart(2, "0")}-${String(full[3]).padStart(2, "0")}`;
  }
  const monthDay = raw.match(/^(\d{1,2})[\/.月-](\d{1,2})日?$/);
  if (monthDay) {
    const year = chinaDate().slice(0, 4);
    return `${year}-${String(monthDay[1]).padStart(2, "0")}-${String(monthDay[2]).padStart(2, "0")}`;
  }
  return "";
}

function normalizeType(rawType, rawAmount) {
  const type = String(rawType || "").toLowerCase();
  if (/(income|收入|收款|工资|退款|转入)/.test(type)) return "income";
  if (/(expense|支出|付款|消费|转出)/.test(type)) return "expense";
  const raw = String(rawAmount ?? "").trim();
  if (/^[-−]/.test(raw)) return "expense";
  if (/^\+/.test(raw)) return "income";
  return "expense";
}

function normalizeCategory(rawCategory, type) {
  const category = cleanText(rawCategory, 12);
  if (CATEGORIES.has(category)) return category;
  return type === "income" ? "收入" : "其他";
}

function isTotalRow(item) {
  return TOTAL_ROW_RE.test(cleanText(item, 40).replace(/[：:].*$/, ""));
}

export function computeLedgerTotals(entries = []) {
  const totalExpense = round2(
    entries.filter((entry) => entry.type === "expense").reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0)
  );
  const totalIncome = round2(
    entries.filter((entry) => entry.type === "income").reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0)
  );
  return {
    expense: totalExpense,
    income: totalIncome,
    balance: round2(totalIncome - totalExpense),
  };
}

/** 把模型/OCR 结果归一化成可展示、可保存的账单；所有金额服务端重算。 */
export function normalizeLedgerDraft(draft = {}, { source = "vision", sourceImage = "" } = {}) {
  const document = draft?.document && typeof draft.document === "object" ? draft.document : {};
  const documentDate = normalizeDate(document.date);
  const rawEntries = Array.isArray(draft?.entries) ? draft.entries : [];
  const entries = [];
  const warnings = [];
  const seenLines = new Set();

  for (const [index, raw] of rawEntries.slice(0, MAX_ENTRIES).entries()) {
    if (!raw || typeof raw !== "object") continue;
    const item = cleanText(raw.item || raw.name || raw.description, 60);
    if (!item || isTotalRow(item)) continue;
    const parsedAmount = parseMoney(raw.amount) ?? parseMoney(raw.amount_text);
    // 负号代表支出方向，入库金额本身始终保存为正数；方向由 type 表达。
    const amountValue = parsedAmount != null ? round2(Math.abs(parsedAmount)) : null;
    const type = normalizeType(raw.type, raw.amount);
    const needsReview = raw.needs_review === true || amountValue == null || amountValue <= 0;
    const entry = {
      line: Number(raw.line) || index + 1,
      date: normalizeDate(raw.date) || documentDate,
      item,
      name: item,
      category: normalizeCategory(raw.category, type),
      amount: amountValue != null && amountValue > 0 ? amountValue : 0,
      type,
      note: cleanText(raw.note, 80),
      needs_review: needsReview,
    };
    if (!entry.item && !entry.amount) continue;
    // 同一行被模型重复输出时只保留一条；真实重复购买（不同行号）仍然保留。
    const lineKey = `${entry.line}|${entry.item}|${entry.amount}|${entry.type}`;
    if (seenLines.has(lineKey)) continue;
    seenLines.add(lineKey);
    entries.push(entry);
  }

  const totals = computeLedgerTotals(entries);
  const declared = {
    total_expense: parseMoney(draft?.declared?.total_expense),
    total_income: parseMoney(draft?.declared?.total_income),
    balance: parseMoney(draft?.declared?.balance),
  };
  const rawWarnings = Array.isArray(draft?.warnings) ? draft.warnings : [];
  for (const warning of rawWarnings) {
    const text = cleanText(warning, 120);
    if (!text) continue;
    // 模型常把「合计与明细一致」「金额核对无误」也放进 warnings；这些是正向说明，不当作告警。
    if (/一致|相符|无误/.test(text) && !/不一致|不符|有误/.test(text)) continue;
    warnings.push(text);
    if (warnings.length >= 5) break;
  }
  const reviewCount = entries.filter((entry) => entry.needs_review).length;
  if (entries.length === 0) {
    warnings.push("没有识别到可入账的明细，请确认照片完整、清晰、没有反光或遮挡");
  } else if (reviewCount > 0) {
    warnings.push(`有 ${reviewCount} 笔金额或文字不确定，请核对后再保存`);
  }
  if (declared.total_expense != null && Math.abs(declared.total_expense - totals.expense) > 0.01) {
    warnings.push(`图中支出合计 ${declared.total_expense} 与明细合计 ${totals.expense} 不一致，请核对`);
  }
  if (declared.total_income != null && Math.abs(declared.total_income - totals.income) > 0.01) {
    warnings.push(`图中收入合计 ${declared.total_income} 与明细合计 ${totals.income} 不一致，请核对`);
  }
  if (declared.balance != null && Math.abs(declared.balance - totals.balance) > 0.01) {
    warnings.push(`图中结余 ${declared.balance} 与明细结余 ${totals.balance} 不一致，请核对`);
  }

  const confidenceValue = Number(draft?.confidence);
  const confidence = Number.isFinite(confidenceValue)
    ? Math.min(1, Math.max(0, confidenceValue))
    : null;

  return {
    entries,
    items: entries,
    totals,
    declared,
    warnings: [...new Set(warnings)].slice(0, 8),
    confidence,
    extracted_text: cleanText(draft?.extracted_text, 6000),
    document: {
      title: cleanText(document.title, 60),
      date: documentDate,
      currency: cleanText(document.currency, 8) || "CNY",
    },
    source,
    source_image: sourceImage,
    needs_review: entries.length === 0 || reviewCount > 0,
  };
}

function shouldAudit(result) {
  if (!result?.entries?.length) return false;
  if (result.entries.some((entry) => entry.needs_review)) return true;
  if (result.confidence != null && result.confidence < 0.85) return true;
  return result.warnings.some((warning) => /不一致|合计|核对|不清楚/.test(warning));
}

async function visionDraft(filePath, hint = "") {
  const imagePart = { type: "image_url", image_url: { url: imageDataUri(filePath) } };
  const messages = [
    { role: "system", content: LEDGER_SYSTEM_PROMPT },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `请识别这张纸面记账单${hint ? `。用户补充：${cleanText(hint, 300)}` : ""}。`,
        },
        imagePart,
      ],
    },
  ];
  let lastError = null;
  const started = Date.now();
  for (const model of VISION_MODELS) {
    if (Date.now() - started > 32000) break;
    try {
      const result = await callKimiChat({
        messages,
        model,
        responseJsonSchema: true,
        temperature: 0.1,
        maxTokens: 5000,
        fetchTimeout: 30000,
      });
      return parseModelJson(result.content);
    } catch (error) {
      lastError = error;
      console.log(`[ledgerVision] model ${model} failed: ${error?.message || error}`);
    }
  }
  throw lastError || new Error("视觉模型不可用");
}

async function auditDraft(filePath, draft, hint = "") {
  const compactDraft = {
    document: draft.document,
    entries: draft.entries,
    declared: draft.declared,
    warnings: draft.warnings,
  };
  const messages = [
    { role: "system", content: LEDGER_SYSTEM_PROMPT },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `请把这张记账单和下面的第一遍识别结果逐项核对，修正金额、收入/支出方向、漏行和合计行。第一遍结果：\n${JSON.stringify(compactDraft)}\n${hint ? `用户补充：${cleanText(hint, 300)}\n` : ""}只输出修正后的完整 JSON。`,
        },
        { type: "image_url", image_url: { url: imageDataUri(filePath) } },
      ],
    },
  ];
  for (const model of VISION_MODELS.slice(0, 2)) {
    try {
      const result = await callKimiChat({
        messages,
        model,
        responseJsonSchema: true,
        temperature: 0.1,
        maxTokens: 5000,
        fetchTimeout: 22000,
      });
      return parseModelJson(result.content);
    } catch (error) {
      console.log(`[ledgerVision] audit ${model} failed: ${error?.message || error}`);
    }
  }
  return null;
}

async function ocrDraft(filePath) {
  const attempts = [
    () => ocrWithAliyun(filePath, "Handwriting", "RecognizeHandwriting"),
    () => ocrWithAliyun(filePath, "Advanced", "RecognizeAllText"),
    () => ocrWithAliyun(filePath, "General", "RecognizeAllText"),
  ];
  let text = "";
  let lastError = null;
  for (const attempt of attempts) {
    try {
      const value = await attempt();
      if (value && String(value).trim()) {
        text = String(value);
        break;
      }
    } catch (error) {
      lastError = error;
      console.log(`[ledgerVision] OCR attempt failed: ${error?.message || error}`);
    }
  }
  if (!text.trim()) {
    const error = new Error("图片里的字没有看清，请重拍一张完整、清晰、无反光的记账单");
    error.status = 422;
    error.cause = lastError?.message;
    throw error;
  }
  const result = await invokeKimiText({
    prompt: `${OCR_TEXT_PROMPT}\n\nOCR 文本：\n"""${text.slice(0, 8000)}"""`,
    systemPrompt: LEDGER_SYSTEM_PROMPT,
    responseJsonSchema: true,
    temperature: 0.1,
    maxTokens: 5000,
    fetchTimeout: 30000,
  });
  return {
    ...result,
    extracted_text: String(result?.extracted_text || "").trim() ? result.extracted_text : text,
  };
}

/**
 * 识别一张手写/纸面记账单。
 * 先走视觉模型；不可用时降级阿里云手写 OCR + 文本结构化。
 * 金额、合计全部在本地重算；不确定的条目会标记 needs_review，不静默猜测。
 */
export async function parseLedgerImage({ fileUrl, hint = "" }) {
  const filePath = resolveUploadPath(fileUrl);
  if (!filePath) {
    const error = new Error("无效的图片地址");
    error.status = 400;
    throw error;
  }
  if (!fs.existsSync(filePath)) {
    const error = new Error("图片文件不存在或已过期，请重新上传");
    error.status = 400;
    throw error;
  }
  if (fs.statSync(filePath).size > MAX_IMAGE_SIZE) {
    const error = new Error("图片过大，请压缩后重新上传");
    error.status = 400;
    throw error;
  }

  let draft = null;
  let source = "vision";
  try {
    draft = await visionDraft(filePath, hint);
  } catch (visionError) {
    console.warn("[ledgerVision] vision failed, fallback to OCR:", visionError?.message || visionError);
    draft = await ocrDraft(filePath);
    source = "ocr";
  }
  let result = normalizeLedgerDraft(draft, { source, sourceImage: fileUrl });
  if (shouldAudit(result)) {
    try {
      const audited = await auditDraft(filePath, result, hint);
      if (audited) {
        const auditedResult = normalizeLedgerDraft(audited, { source: `${source}+audit`, sourceImage: fileUrl });
        if (
          auditedResult.entries.length >= result.entries.length &&
          (auditedResult.confidence == null || result.confidence == null || auditedResult.confidence >= result.confidence - 0.05)
        ) {
          auditedResult.warnings = [...new Set([...auditedResult.warnings, "已对金额和合计自动复核一次"])].slice(0, 8);
          result = auditedResult;
        }
      }
    } catch (auditError) {
      console.warn("[ledgerVision] audit failed:", auditError?.message || auditError);
    }
  }
  return result;
}
