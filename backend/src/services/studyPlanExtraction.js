// 学习计划快速上传：读取图片/PDF/Word/Excel/TXT 等附件文字，前端/后端共用的规则解析器先排期；
// 只有资料是叙述性长文、规则几乎识别不出任务时，才用快速模型整理成任务条目，保留“快速上传”的体验。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { readAttachmentText } from "./readAttachment.js";
import {
  parsePlanTextWithMeta,
  schedulePlanDrafts,
  studyPlanDateKey,
  validPlanDateKey,
} from "../../../shared/studyPlan.js";

const EXTRACTION_FAILURE_RE = /(暂不支持|不支持的文件类型|文件内容为空|文件内容提取失败|文件过大|没有读到|读取失败)/;

function statusError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function cleanExtractedText(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .replace(/^\s*【[^】]{1,160}】\s*\n?/, "")
    .replace(/\n\.\.\.（已截断[^）]*）/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 14000);
}

function friendlyFailure(rawText, fileName) {
  const raw = String(rawText || "");
  if (/暂不支持 CAJ\/知网格式/.test(raw)) return `「${fileName}」是知网 CAJ 格式，暂不能直接读取；请在知网导出 PDF 后再上传`;
  if (/不支持的文件类型/.test(raw)) return `暂不能读取「${fileName}」这种格式；请上传图片、PDF、Word、Excel、TXT 或 Markdown`;
  if (/文件过大/.test(raw)) return `「${fileName}」超过附件识别大小限制，请压缩或拆成几份后再上传`;
  if (/\.pdf$/i.test(fileName)) return `没有从「${fileName}」里读到文字（可能是扫描件或加密 PDF），可以换一份清晰的 PDF 或直接拍照上传`;
  return `没有从「${fileName}」里读到可用的学习计划内容，可以换一份清晰的文件，或直接粘贴文字生成计划`;
}

function needsAiStructure(text, parsed) {
  if (parsed.drafts.length === 0) return true;
  if (parsed.meta.explicit_date_count > 0 || parsed.meta.explicit_time_count > 0) return false;
  const longLines = String(text || "").split("\n").filter((line) => line.trim().length > 60).length;
  return longLines >= 2;
}

async function extractDraftsWithAi({ text, startDate, perDay, dayStart, defaultDuration }) {
  const prompt = `下面是一位用户上传的学习计划资料（可能是课程表、备考计划或文字说明）。请忠实整理成可执行的学习任务条目，不要编造资料里没有的日期、时间或内容；资料里没写日期/时间/时长的可以留空，由系统自动排期。
最多整理 80 条；每条标题简洁具体（不超过 60 字），同一内容不要重复拆分。
只输出严格 JSON：{"tasks":[{"title":"学习内容","date":"YYYY-MM-DD 或空字符串","time":"HH:mm 或空字符串","duration":分钟数字或null,"details":"可选说明（40字内）"}]}

资料：
${String(text || "").slice(0, 12000)}`;
  try {
    const data = await invokeKimiText({
      systemPrompt: "你是学习计划整理助手。只忠实提取资料里的学习内容与时间信息，不编造、不扩写，不输出 JSON 之外的文字。",
      prompt,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 3800,
      fetchTimeout: 24000,
      preferDeepSeek: true,
    });
    const tasks = Array.isArray(data?.tasks) ? data.tasks.slice(0, 80) : [];
    const drafts = schedulePlanDrafts(tasks, startDate, perDay, { dayStart, defaultDuration });
    return drafts.slice(0, 80);
  } catch (error) {
    console.warn("[studyPlanExtraction] 模型整理资料失败，保留规则解析:", error?.message || error);
    return [];
  }
}

/**
 * 识别上传的学习计划附件并生成可校对的任务草稿。
 * @returns {Promise<{ text: string, drafts: object[], meta: object, notice: string }>}
 */
export async function extractStudyPlanAttachment({ attachment, settings = {} } = {}) {
  const att = attachment && typeof attachment === "object" ? attachment : {};
  const url = String(att.url || att.file_url || "").trim();
  if (!url) throw statusError("先选择要上传的学习计划文件");
  const fileName = String(att.name || att.file_name || "学习计划").slice(0, 160);
  const fileType = String(att.type || att.file_type || "");
  let rawText = "";
  try {
    rawText = await readAttachmentText(
      { url, name: fileName, type: fileType },
      { maxChars: 14000, preserveLines: true }
    );
  } catch (error) {
    throw statusError(error?.message || friendlyFailure("", fileName), error?.status === 413 ? 413 : 400);
  }
  const rawString = String(rawText || "").trim();
  if (!rawString) throw statusError(friendlyFailure("", fileName), 422);
  if (rawString.length < 160 && EXTRACTION_FAILURE_RE.test(rawString)) {
    throw statusError(friendlyFailure(rawString, fileName), 422);
  }
  const text = cleanExtractedText(rawString);
  if (!text) throw statusError(friendlyFailure(rawString, fileName), 422);

  const startDate = validPlanDateKey(settings.start_date) || studyPlanDateKey();
  const perDay = Math.max(1, Math.min(8, Math.round(Number(settings.per_day) || 2)));
  const dayStart = String(settings.day_start || "19:00").slice(0, 5);
  const defaultDuration = Math.max(5, Math.min(240, Math.round(Number(settings.default_duration) || 25)));
  const options = { dayStart, defaultDuration };
  const parsed = parsePlanTextWithMeta(text, startDate, perDay, options);
  let drafts = parsed.drafts;
  let engine = "rules";

  if (needsAiStructure(text, parsed)) {
    const aiDrafts = await extractDraftsWithAi({ text, startDate, perDay, dayStart, defaultDuration });
    if (aiDrafts.length > 0) {
      drafts = aiDrafts;
      engine = "ai";
    }
  }
  if (drafts.length === 0) {
    throw statusError("内容读出来了，但没有识别成学习任务；可以换一份更清晰的计划，或直接粘贴文字生成", 422);
  }

  return {
    text,
    drafts,
    meta: {
      ...parsed.meta,
      engine,
      task_count: drafts.length,
      file_name: fileName,
    },
    notice: engine === "ai"
      ? "资料偏文字说明，已按内容整理成任务；请先校对再写入计划。"
      : "已按内容识别并排好日期与时间，请先校对再写入计划。",
  };
}
