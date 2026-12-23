import { buildFamilyHealthMedicationPatch, isSelfHealthMember } from "../../../src/lib/buddyCapturePatch.js";
import { buildTranslationTheaterBrief, selectTranslationRehearsal } from "../../../shared/languageTranslate.js";
import { stableHash } from "../services/assistantReplay.js";
import { Router } from "express";
import { aiRequestContext } from "../lib/aiContext.js";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { beijingToday, beijingDayRange } from "../lib/behavior.js";
import { chinaDate, chinaTime } from "../lib/chinaTime.js";
import crypto from "node:crypto";
import { invokeKimiText, invokeKimiWebSearch, FAST_TEXT_MODELS, FEATURE_TEXT_MODELS, STRUCTURED_TEXT_MODELS, DASHBOARD_TEXT_MODELS } from "../lib/kimi.js";
import { MATERIAL_MAX_CHARS, readAttachmentText } from "../services/readAttachment.js";
import { assertAICredits, chargeAICredits, usageCost } from "../services/aiCredits.js";
import { BUDDY_DEFAULT_PERSONA, pickBuddyPersona } from "../services/buddyPersona.js";
import { buildCustomBuddyPrompt, buildCustomHomeFallback, buildFallbackCustomBuddy, getCustomBuddy, hydrateCustomBuddy, isKnownBuddyId, sanitizeCustomBuddy } from "../services/customBuddies.js";
import {
  applyHandoffToState,
  buildHandoffRecord,
  extractHandoffItems,
  listHandoffTargets,
  sanitizeHandoffItems,
  sanitizeHandoffPlan,
  sanitizeHandoffSuggestion,
} from "../services/buddyHandoff.js";
import { normalizeLedgerDraft, parseLedgerImage } from "../services/ledgerVision.js";
import { findBuddyFullTextSource, loadBuddyKnowledge, loadPaperMaterials } from "../services/buddyKnowledge.js";
import { appendReadingChatArchive, loadReadingChatArchive } from "../services/buddyChatArchive.js";
import { buildDestinyChart, buildQimenOnly } from "../services/destinyChart.js";
import { estimateTutorHomework, runTutorAsk, runTutorCheck, runTutorExplore, runTutorHeart } from "../services/tutorAgent.js";
import { runDestinyContext, runDestinyInterpret, runDestinyKnowledge } from "../services/destinyAgents.js";
import { castGanzhiChange, runGanzhiChangeInterpret } from "../services/destinyGanzhiChange.js";
import { analyzeDream, runDreamInterpret } from "../services/destinyDream.js";
import { looksLikeDestinyBuddy } from "../services/destinyKnowledge.js";
import { looksLikeTarotBuddy } from "../services/tarotReading.js";
import { looksLikePsychologyBuddy } from "../services/psychologyBuddy.js";
import { fetchReadablePage, isSafePublicUrl } from "../services/readWebPage.js";
import { buildProfessionalPrompt } from "../services/buddyKnowledge.js";
import { applyBuddyModuleActions, extractBookTitle, parseReadingProgressRequest, readingInProgressBooks, readingPageNoteAction } from "../services/buddyModuleData.js";
import { continueSelfReflectionSession, isSelfReflectionStart, selfReflectionStartReply, startSelfReflectionSession, SELF_REFLECTION_SESSION_KIND } from "../services/companionBuddySkills.js";
import { runCompanionCapabilitySkill } from "../services/companionBuddyCapabilities.js";
import { extractStudyPlanAttachment } from "../services/studyPlanExtraction.js";
import {
  evaluateTheaterAnswer,
  generateCustomTheaterScene,
  generateTheaterScenes,
  isLanguagePracticeBuddyMeta,
} from "../services/languageTheater.js";
import { interpretRealtimeText } from "../services/languageTranslate.js";
import { generateBookProfile, respondToReadingExcerpt, respondToReadingThought, reviewReadingNote } from "../services/readingStudio.js";
import { studyPlanContextSummary } from "../../../shared/studyPlan.js";
import { detectTheaterLanguage } from "../../../shared/languageTheater.js";
import { PAPER_DRAFT_FILE_TYPE, excludePaperDrafts, paperDraftName } from "../services/paperDrafts.js";
import { enrichPaperResult } from "../services/paperMetadata.js";
import { classifyPaperSource, collectPaperResearch } from "../services/paperResearch.js";
import {
  PARENTING_PHOTO_SYSTEM_PROMPT,
  looksLikeParentingBuddy,
  parentingSourcesPrompt,
  sanitizeParentingArchiveReply,
  sanitizeParentingGuidance,
  summarizeParentingState,
} from "../services/parentingGuidance.js";
import {
  FAMILY_HEALTH_DISCLAIMER,
  applyFamilyHealthSafety,
  familyHealthSourcesPrompt,
  looksLikeFamilyDoctorBuddy,
  sanitizeFamilyHealth,
  summarizeFamilyHealthState,
} from "../services/familyHealth.js";

/**
 * 搭子（Buddy）L1 底座：
 * - 主档案（人格 persona、身份识别 id_profile）全局共享，领域档案（buddy_profiles[id]）相互隔离——
 *   学习搭子不需要知道你几点赖床。统一存 UserPreference.metadata._extraFields，无需 schema 变更。
 * - 认领 = 项目制绑定：写领域档案 + 按服务端模板创建项目约定（防篡改）；
 * - 毕业：项目走完，关系归档（约定保留），搭子回到货架可再次认领。
 */

export const buddiesRouter = Router();

// 心理搭子已从内置货架下线：心理/情绪能力仍保留给用户自建的心理搭子。
// 历史档案不在读取时删除，但不再对客户端展示；同 id 的自建搭子存在时才返回。
const BUDDY_IDS = new Set(["study", "travel", "reading", "morning", "running", "tutor"]);
const RETIRED_BUDDY_IDS = new Set(["psychology"]);

const claimSchema = z.object({
  answers: z
    .record(z.string().max(200))
    .refine((obj) => Object.keys(obj).length <= 10, { message: "answers too many" })
    .optional()
    .default({}),
  plan_title: z.string().trim().max(60).optional(),
  plan_lines: z.array(z.string().trim().max(120)).max(8).optional(),
  // 认领时可以先为这颗搭子选一个陪伴人格；缺省用搭子类型的默认人格
  persona: z.enum(["gentle", "strict", "buddy"]).optional(),
});

function getExtra(pref) {
  const m = pref?.metadata;
  return m && typeof m === "object" && m._extraFields && typeof m._extraFields === "object"
    ? m._extraFields
    : {};
}

async function readExtraFields(userId) {
  const pref = await prisma.userPreference.findUnique({ where: { userId } });
  return { pref, extra: getExtra(pref) };
}

async function writeExtraFields(userId, pref, patch) {
  const base = pref?.metadata && typeof pref.metadata === "object" ? { ...pref.metadata } : {};
  const prev = base._extraFields && typeof base._extraFields === "object" ? base._extraFields : {};
  const metadata = { ...base, _extraFields: { ...prev, ...patch } };
  if (pref) {
    return prisma.userPreference.update({ where: { id: pref.id }, data: { metadata } });
  }
  return prisma.userPreference.create({ data: { userId, metadata } });
}

// 计划模板里的 {key} 用认领答案替换；缺的字段用「待定」，不让占位符露给用户
function fillPlanTemplate(template, answers = {}) {
  return String(template || "").replace(/\{([a-z0-9_]+)\}/gi, (_, key) => {
    const value = String(answers[key] || "").trim().slice(0, 40);
    return value || "待定";
  });
}

const PAPER_BUDDY_RE = /(论文|学术写作|paper|thesis)/i;

/** 识别用户自设计的论文搭子：这类搭子默认需要「今天写了一点」的每日打卡。 */
export function looksLikePaperBuddy(customBuddy) {
  if (!customBuddy || typeof customBuddy !== "object") return false;
  const corpus = [
    customBuddy.name,
    customBuddy.slogan,
    customBuddy.description,
    customBuddy.expertise,
    ...(Array.isArray(customBuddy.abilities) ? customBuddy.abilities : []),
    ...(Array.isArray(customBuddy.actions) ? customBuddy.actions : []),
    ...(Array.isArray(customBuddy.modules) ? customBuddy.modules : []).flatMap((module) => [
      module?.label,
      module?.hint,
      module?.instructions,
    ]),
  ].filter(Boolean).join(" ");
  return PAPER_BUDDY_RE.test(corpus);
}

// 项目约定模板（认领即立项目）：标题与形态由服务端定型
export function buildProjectTaskData(buddyId, answers = {}, customBuddy = null) {
  const a = (k, d = "") => String(answers[k] || d).slice(0, 60);
  if (customBuddy) {
    const planTitle = fillPlanTemplate(customBuddy.plan?.title, answers) || `${customBuddy.name} · 陪伴计划`;
    const capabilityKeys = new Set(
      (Array.isArray(customBuddy.capabilities) ? customBuddy.capabilities : [])
        .map((item) => (typeof item === "string" ? item : item?.key))
        .filter(Boolean)
    );
    // 论文搭子即使设计时没显式勾选「每日打卡」，也默认带一条每日学习打卡约定：
    // 论文推进靠的是每天写一点，而不是攒到 deadline 前一天。
    const paperCheckin = looksLikePaperBuddy(customBuddy);
    const hasCheckin = capabilityKeys.has("checkin") || paperCheckin;
    return {
      title: planTitle.slice(0, 60),
      description: `${customBuddy.name}：${customBuddy.slogan || ""}。能帮你：${(customBuddy.abilities || customBuddy.actions || []).slice(0, 2).join("；")}`.slice(0, 500),
      // 有能力之「每日打卡」的搭子，认领时直接创建每日打卡约定，首页/约定页都能打卡
      category: hasCheckin ? "checkin" : "personal",
      extra: {
        ...(hasCheckin ? { repeat_rule: "daily" } : {}),
        ...(paperCheckin ? { checkin_kind: "paper" } : {}),
        buddy_id: buddyId,
        buddy_name: customBuddy.name,
      },
    };
  }
  switch (buddyId) {
    case "study":
      return {
        title: `每日学习 · ${a("goal", "学习目标")}`,
        description: `学习搭子同行：${a("goal", "学习目标")}${a("why") ? `，因为「${a("why")}」` : ""}。每天一起做：${a("task", "完成一小步")}${a("mins") ? `，约 ${a("mins")}` : ""}。你慢下来时搭子会把第一步拆小，如期完成时一起探索更多。`,
        category: "checkin",
        extra: { repeat_rule: "daily", buddy_id: "study" },
      };
    case "reading":
      return {
        title: `每日阅读 ${a("mins", "20 分钟")} · 《${a("book", "人类简史")}》`,
        description: `读书搭子日课：每天 ${a("mins", "20 分钟")}，读完一本再接下一本。读完搭子会抛一个问题，等你来「讲书」。`,
        category: "checkin",
        extra: { repeat_rule: "daily", buddy_id: "reading" },
      };
    case "morning":
      return {
        title: `早起打卡 · 目标 ${a("target", "7:00")}`,
        description: `早起搭子 21 天渐进计划：从「${a("current", "现在")}」渐进到 ${a("target", "7:00")}，起床后第一件事：${a("why", "晨读 / 学习")}。`,
        category: "checkin",
        extra: { repeat_rule: "daily", buddy_id: "morning" },
      };
    case "running": {
      const goal = a("goal", "首个 5K");
      const weeks = goal.includes("全马") ? 16 : goal.includes("半马") ? 12 : goal.includes("10K") || goal.includes("10k") ? 10 : 8;
      const injury = a("injury", "没有伤");
      const injuryLine = injury && !/没有|无伤|暂无/.test(injury) ? `需要特别留意：${injury}，疼痛时立即停跑并改交叉训练。` : "目前没有伤病记录，出现持续疼痛先停跑。";
      return {
        title: `${goal} · ${weeks} 周跑步计划`,
        description: `跑步搭子周期化计划：目标「${goal}」，每周 ${a("days", "每周 3 天")}，首选${a("time", "晨跑")}；基础「${a("level", "能连续跑 30 分钟")}」。周跑量增幅不超过 10%，每第 4 周减量；缺跑不补课。${injuryLine}`,
        category: "personal",
        extra: { buddy_id: "running" },
      };
    }
    case "tutor":
      return {
        title: `每日作业打卡 · ${a("grade", "三年级")}`,
        description: `教陪搭子：${a("grade", "三年级")}，主要科目「${a("subjects", "语文、数学、英语")}」，平时作业约「${a("homeworkTime", "1 小时")}」。先从「${a("focus", "时间观念")}」开始，每天记录完成时间；再用思辨、社团、互动和亲子共学，慢慢长出全球胜任力。`,
        category: "checkin",
        extra: { repeat_rule: "daily", buddy_id: "tutor" },
      };
    case "travel":
      return {
        title: `${a("dest", "下一趟旅行")} · 行前清单核对`,
        description: `旅游搭子：${a("dest", "目的地")}（${a("when", "时间待定")}），风格「${a("style", "躺平度假")}」。行前清单已逐项列为子约定，出发前一晚逐项核对。`,
        category: "personal",
        extra: { buddy_id: "travel" },
        // 清单直接落成子约定，而不是只写在描述里——用户才能在约定列表逐项勾选、不怕遗忘
        subtasks: [
          "身份证 / 护照",
          "充电宝 + 数据线",
          "防晒霜 SPF50+",
          "薄外套（早晚温差大）",
          "常用药（感冒 / 肠胃 / 创可贴）",
          "舒服的徒步鞋",
        ],
      };
    default:
      return null;
  }
}

buddiesRouter.use(requireAuth);

// GET /api/buddies/mine —— 主档案（人格/身份识别）+ 我的搭子（各领域档案）
buddiesRouter.get("/mine", async (req, res) => {
  const { extra } = await readExtraFields(req.user.id);
  const customBuddies = extra.custom_buddies && typeof extra.custom_buddies === "object" ? extra.custom_buddies : {};
  // 早期设计的搭子没有 home 配置：读取时补一份领域兜底，下次调整时再持久化完整方案。
  const hydratedCustom = Object.fromEntries(
    Object.entries(customBuddies).map(([id, buddy]) => [
      id,
      buddy && typeof buddy === "object" ? hydrateCustomBuddy(buddy) : buddy,
    ])
  );
  const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? extra.buddy_profiles : {};
  // 下线的内置搭子不再返回给客户端；若用户恰好用同 id 自建了搭子，则保留其档案。
  const visibleProfiles = Object.fromEntries(
    Object.entries(profiles).filter(([id]) => !RETIRED_BUDDY_IDS.has(id) || Boolean(hydratedCustom[id]))
  );
  return res.json({
    persona: extra.persona || "gentle",
    id_profile: extra.id_profile || null,
    buddies: visibleProfiles,
    // 用户自己设计的搭子：只在自己的 Store 上架，定义随账号持久化
    custom_buddies: hydratedCustom,
  });
});

// POST /api/buddies/persona —— 人格引擎：切换后全平台语气立即生效（Agent 对话/搭子 greeting 按此渲染）
buddiesRouter.post("/persona", async (req, res) => {
  const persona = String(req.body?.persona || "");
  if (!["gentle", "strict", "buddy"].includes(persona)) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "未知的人格类型" });
  }
  const { pref } = await readExtraFields(req.user.id);
  await writeExtraFields(req.user.id, pref, { persona });
  return res.json({ persona });
});

// POST /api/buddies/profile —— 注册身份识别写入主档案（人格 + 四步答卷），全局共享
buddiesRouter.post("/profile", async (req, res) => {
  const body = req.body || {};
  const patch = {};
  if (body.persona !== undefined) {
    const persona = String(body.persona || "");
    if (!["gentle", "strict", "buddy"].includes(persona)) {
      return res.status(400).json({ error: "INVALID_INPUT", message: "未知的人格类型" });
    }
    patch.persona = persona;
  }
  if (body.id_profile !== undefined) {
    const p = body.id_profile && typeof body.id_profile === "object" ? body.id_profile : {};
    patch.id_profile = {
      age: String(p.age || "").slice(0, 10) || null,
      likes: Array.isArray(p.likes) ? p.likes.map((s) => String(s).slice(0, 20)).slice(0, 10) : [],
      wants: Array.isArray(p.wants) ? p.wants.map((s) => String(s).slice(0, 40)).slice(0, 6) : [],
      answered_at: new Date().toISOString(),
    };
  }
  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "没有需要写入的档案字段" });
  }
  const { pref } = await readExtraFields(req.user.id);
  await writeExtraFields(req.user.id, pref, patch);
  return res.json({ ok: true, ...patch });
});

const materialSchema = z.object({
  file_url: z.string().min(1).max(600),
  name: z.string().min(1).max(200),
  type: z.string().max(100).optional().nullable(),
});


function readMaterialText(att) {
  return readAttachmentText(att, { maxChars: MATERIAL_MAX_CHARS, preserveLines: true });
}

function readableMaterialText(value) {
  const extracted = String(value || "").trim();
  if (!extracted) return "";
  if (/暂不支持|不支持的文件类型|文件内容为空|文件内容提取失败|文件过大/.test(extracted)) return "";
  return extracted.slice(0, MATERIAL_MAX_CHARS);
}

/** 资料提取失败时，按文件格式给出能照做的下一步，而不是统一一句「换一份」。 */
function materialExtractionFailure(text, name) {
  const raw = String(text || "").trim();
  const display = String(name || "这份资料");
  if (!raw) return "没有读到文件内容，请重新上传再试一次";
  if (/暂不支持 CAJ\/知网格式/.test(raw)) {
    return `「${display}」是知网 CAJ 格式，暂不能直接读取；请在知网导出 PDF 后再上传`;
  }
  if (/不支持的文件类型/.test(raw)) {
    return `暂不能读取「${display}」这种格式；请导出为 PDF、Word（.doc/.docx）、WPS、表格或文本后再上传`;
  }
  if (/文件过大/.test(raw)) {
    return `「${display}」超过 200MB，请压缩或拆分后再上传`;
  }
  const fileName = String(name || "");
  if (/\.pdf$/i.test(fileName)) {
    return `「${display}」没有读到文字（可能是扫描件、加密或纯图片 PDF）；已尝试 OCR 识别，若仍失败，请换一份带文字层的 PDF，或把关键页转成文字`;
  }
  if (/\.(docx?|wps|wpt|rtf|odt)$/i.test(fileName)) {
    return `「${display}」里没有读到可复制的文字（可能是扫描版、纯图片或加密文档）；已尝试兼容读取，若仍失败，请用 Word/WPS 打开后另存为带文字层的 PDF，或把正文粘贴到工作稿`;
  }
  if (/\.(pptx?)$/i.test(fileName)) {
    return `「${display}」里没有读到文字；请把要点页另存为 PDF 后再上传`;
  }
  return `没有从「${display}」里读到可用的文字；请换一份能复制文字的 PDF/Word/文本，扫描件可以先转成文字或粘贴正文`;
}

/** 依据截断后的资料文本是否可用返回 null；可用则返回清洗后的文本。 */
function usableMaterialText(text, name) {
  const extracted = readableMaterialText(text);
  if (extracted) return extracted;
  return null;
}


// 设计阶段允许用户先喂参考资料：这里只提取文字，不落库；确认上架时才写入 BuddyMaterial
buddiesRouter.post("/custom/materials/inspect", async (req, res) => {
  const parsed = materialSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const text = await readMaterialText({
    url: parsed.data.file_url,
    name: parsed.data.name,
    type: parsed.data.type,
  }).catch(() => "");
  const extracted = usableMaterialText(text, parsed.data.name);
  if (!extracted) {
    return res.status(400).json({
      error: "EMPTY_CONTENT",
      message: materialExtractionFailure(text, parsed.data.name),
    });
  }
  return res.json({
    material: {
      file_url: parsed.data.file_url,
      name: parsed.data.name.slice(0, 200),
      type: parsed.data.type || null,
      text: extracted,
      chars: extracted.length,
    },
  });
});

// 设计/保存时读取用户随请求带来的资料，统一成注入提示词的上下文。
// 资料上传不设份数上限；这里只按提示词字符预算截取，避免一次塞入过多全文。
async function collectMaterialContext(items = []) {
  const list = Array.isArray(items) ? items : [];
  const parts = [];
  let total = 0;
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    let text = readableMaterialText(item.text);
    if (!text && item.file_url) {
      text = readableMaterialText(await readMaterialText({
        url: item.file_url,
        name: item.name || "资料",
        type: item.type || item.file_type,
      }).catch(() => ""));
    }
    if (!text) continue;
    const block = `【${String(item.name || "资料").slice(0, 200)}】\n${text}`;
    if (total + block.length > 6000) {
      const room = 6000 - total - 16;
      if (room > 80) parts.push(block.slice(0, room));
      break;
    }
    parts.push(block);
    total += block.length;
  }
  return parts.join("\n\n");
}

async function persistCustomMaterials(userId, buddyId, items = []) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return { added: 0, skipped: 0 };
  const existingRows = await prisma.buddyMaterial.findMany({
    where: { userId, buddyId, ...excludePaperDrafts() },
    select: { fileUrl: true },
  });
  const seenUrls = new Set(existingRows.map((row) => row.fileUrl).filter(Boolean));
  let added = 0;
  let skipped = 0;
  for (const item of list) {
    if (!item || typeof item !== "object") {
      skipped += 1;
      continue;
    }
    const fileUrl = String(item.file_url || "").slice(0, 600);
    if (fileUrl && seenUrls.has(fileUrl)) continue;
    let text = readableMaterialText(item.text);
    if (!text && fileUrl) {
      text = readableMaterialText(await readMaterialText({
        url: fileUrl,
        name: item.name || "资料",
        type: item.type || item.file_type,
      }).catch(() => ""));
    }
    if (!text) {
      skipped += 1;
      continue;
    }
    await prisma.buddyMaterial.create({
      data: {
        userId,
        buddyId,
        name: String(item.name || "资料").slice(0, 200),
        fileUrl: fileUrl || null,
        fileType: item.type || item.file_type || null,
        text,
      },
    });
    if (fileUrl) seenUrls.add(fileUrl);
    added += 1;
  }
  return { added, skipped };
}

// POST /api/buddies/custom/design —— 自然语言描述 → 生成/调整一颗自定义搭子（只预览，不上架）
buddiesRouter.post("/custom/design", async (req, res) => {
  const description = String(req.body?.description || "").trim().slice(0, 1200);
  const feedback = String(req.body?.feedback || "").trim().slice(0, 600);
  const current = req.body?.current && typeof req.body.current === "object" ? req.body.current : null;
  if (description.length < 4) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先说说你想要一个什么样的搭子" });
  }
  try {
    await assertAICredits(req.user.id, 1, "custom_buddy_design");
  } catch (error) {
    return res.status(402).json({
      error: "INSUFFICIENT_CREDITS",
      message: error?.message || "AI 点数不足",
      balance: error?.balance,
      required: error?.required,
    });
  }
  const newMaterialContext = await collectMaterialContext(req.body?.materials);
  let existingMaterialContext = "";
  if (current?.id) {
    try {
      const { extra } = await readExtraFields(req.user.id);
      if (getCustomBuddy(extra, current.id)) {
        const rows = await prisma.buddyMaterial.findMany({
          where: { userId: req.user.id, buddyId: current.id, ...excludePaperDrafts() },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { name: true, text: true },
        });
        existingMaterialContext = rows
          .map((item) => `【${item.name}】\n${item.text}`)
          .join("\n\n")
          .slice(0, 6000);
      }
    } catch (error) {
      console.warn("[buddies/custom] 读取已有资料失败:", error?.message || error);
    }
  }
  const materialContext = [newMaterialContext, existingMaterialContext].filter(Boolean).join("\n\n").slice(0, 6000);
  const built = buildCustomBuddyPrompt({ description, feedback, current, materialContext });
  try {
    const result = await invokeKimiText({
      prompt: built.prompt,
      systemPrompt: built.systemPrompt,
      responseJsonSchema: true,
      models: DASHBOARD_TEXT_MODELS,
      maxTokens: 4000,
      fetchTimeout: 45000,
      withUsage: true,
    });
    // 先校验/整理模型输出，再按真实用量扣点，避免输出异常时白扣
    const buddy = sanitizeCustomBuddy(result.data, { description });
    const { cost, billableTokens } = usageCost(result.usage);
    let charged = 0;
    let balance = null;
    try {
      const settled = await chargeAICredits({
        userId: req.user.id,
        cost,
        feature: "custom_buddy_design",
        description: `设计搭子 · ${description.slice(0, 24)}`,
      });
      charged = cost;
      balance = settled.balance;
    } catch (chargeError) {
      if (chargeError?.code === "INSUFFICIENT_CREDITS") {
        console.warn(`[buddies/custom] 设计完成但结算余额不足（${chargeError.balance} < ${chargeError.required}），本次放行`);
      } else {
        console.error("[buddies/custom] 设计扣点失败:", chargeError?.message || chargeError);
      }
    }
    return res.json({
      buddy,
      usage: { cost, billable_tokens: billableTokens, charged, balance },
    });
  } catch (error) {
    console.warn("[buddies/custom] AI 设计失败，使用可用兜底:", error?.message || error);
    return res.json({
      buddy: buildFallbackCustomBuddy(description),
      degraded: true,
      usage: { cost: 0, billable_tokens: 0, charged: 0 },
    });
  }
});

// POST /api/buddies/custom —— 确认上架一颗自定义搭子到自己的 Store
buddiesRouter.post("/custom", async (req, res) => {
  const raw = req.body?.buddy;
  if (!raw || typeof raw !== "object") {
    return res.status(400).json({ error: "INVALID_INPUT", message: "缺少搭子配置" });
  }
  const { pref, extra } = await readExtraFields(req.user.id);
  const existing = extra.custom_buddies && typeof extra.custom_buddies === "object" ? { ...extra.custom_buddies } : {};
  if (Object.keys(existing).length >= 20) {
    return res.status(400).json({ error: "LIMIT_REACHED", message: "最多上架 20 颗自己设计的搭子" });
  }
  const id = `custom_${crypto.randomBytes(4).toString("hex")}`;
  const config = sanitizeCustomBuddy(raw, { description: raw.description || String(req.body?.description || "") });
  config.id = id;
  config.createdAt = new Date().toISOString();
  existing[id] = config;
  await writeExtraFields(req.user.id, pref, { custom_buddies: existing });
  let materials = { added: 0, skipped: 0 };
  try {
    materials = await persistCustomMaterials(req.user.id, id, req.body?.materials);
  } catch (error) {
    console.warn("[buddies/custom] 保存设计资料失败:", error?.message || error);
  }
  return res.status(201).json({ buddy: config, materials_added: materials.added, materials_skipped: materials.skipped });
});

// PUT /api/buddies/custom/:id —— 持续调整已上架的自定义搭子
buddiesRouter.put("/custom/:id", async (req, res) => {
  const customId = req.params.id;
  const raw = req.body?.buddy;
  if (!raw || typeof raw !== "object") {
    return res.status(400).json({ error: "INVALID_INPUT", message: "缺少搭子配置" });
  }
  const { pref, extra } = await readExtraFields(req.user.id);
  const existing = extra.custom_buddies && typeof extra.custom_buddies === "object" ? { ...extra.custom_buddies } : {};
  const previous = existing[customId];
  if (!previous) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗自定义搭子不存在" });
  }
  const config = sanitizeCustomBuddy(raw, { description: raw.description || previous.description || "" });
  config.id = customId;
  config.createdAt = previous.createdAt || new Date().toISOString();
  config.updatedAt = new Date().toISOString();
  existing[customId] = config;

  // 已认领时同步档案里的搭子名；配置与档案一次性写入，避免用旧 metadata 覆盖刚保存的配置
  const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? { ...extra.buddy_profiles } : {};
  const profile = profiles[customId];
  const patch = { custom_buddies: existing };
  if (profile) {
    profiles[customId] = { ...profile, buddy_name: config.name };
    patch.buddy_profiles = profiles;
  }
  await writeExtraFields(req.user.id, pref, patch);

  if (profile) {
    if (profile.project_task_id) {
      try {
        const task = await prisma.task.findUnique({ where: { id: profile.project_task_id }, select: { metadata: true } });
        if (task) {
          const metadata = task.metadata && typeof task.metadata === "object" ? { ...task.metadata } : {};
          const extraFields = metadata._extraFields && typeof metadata._extraFields === "object" ? { ...metadata._extraFields } : {};
          await prisma.task.update({
            where: { id: profile.project_task_id },
            data: { metadata: { ...metadata, _extraFields: { ...extraFields, buddy_name: config.name } } },
          });
        }
      } catch (error) {
        console.warn("[buddies/custom] 同步项目搭子名失败:", error?.message || error);
      }
    }
  }
  let materials = { added: 0, skipped: 0 };
  try {
    materials = await persistCustomMaterials(req.user.id, customId, req.body?.materials);
  } catch (error) {
    console.warn("[buddies/custom] 保存设计资料失败:", error?.message || error);
  }
  return res.json({ buddy: config, materials_added: materials.added, materials_skipped: materials.skipped });
});

// DELETE /api/buddies/custom/:id —— 删除自己设计的搭子（项目和协同保留，转为普通内容）
// 删除是幂等的：先解绑任务和资料，再移除搭子配置；如果上次中途被重启打断，重试即可完成。
buddiesRouter.delete("/custom/:id", async (req, res) => {
  const customId = req.params.id;
  const { extra } = await readExtraFields(req.user.id);
  const existing = extra.custom_buddies && typeof extra.custom_buddies === "object" ? { ...extra.custom_buddies } : {};
  const hadCustom = Boolean(existing[customId]);

  let detachedTasks = 0;
  try {
    // SQLite JSON1 一次更新完成解绑，避免逐个 update 让删除请求拖到网关超时。
    detachedTasks = await prisma.$executeRaw`
      UPDATE "Task"
      SET "metadata" = json_remove("metadata", '$._extraFields.buddy_id', '$._extraFields.buddy_name')
      WHERE "userId" = ${req.user.id}
        AND json_extract("metadata", '$._extraFields.buddy_id') = ${customId}
    `;
  } catch (error) {
    console.warn("[buddies/custom] JSON 解绑任务失败，回退逐条处理:", error?.message || error);
    try {
      const tasks = await prisma.task.findMany({
        where: { userId: req.user.id },
        select: { id: true, metadata: true },
      });
      for (const task of tasks) {
        const extraFields = task.metadata?._extraFields;
        if (!extraFields || extraFields.buddy_id !== customId) continue;
        const nextExtraFields = { ...extraFields };
        delete nextExtraFields.buddy_id;
        delete nextExtraFields.buddy_name;
        await prisma.task.update({
          where: { id: task.id },
          data: {
            metadata: {
              ...(task.metadata && typeof task.metadata === "object" ? task.metadata : {}),
              _extraFields: nextExtraFields,
            },
          },
        });
        detachedTasks += 1;
      }
    } catch (fallbackError) {
      console.warn("[buddies/custom] 回退解绑任务失败:", fallbackError?.message || fallbackError);
    }
  }

  // 先清资料（包括功能专属资料），即使后面进程重启，重试仍能接着完成。
  await prisma.buddyMaterial.deleteMany({
    where: {
      userId: req.user.id,
      OR: [
        { buddyId: customId },
        { buddyId: { startsWith: `${customId}::feature::` } },
      ],
    },
  }).catch((error) => {
    console.warn("[buddies/custom] 删除搭子资料失败:", error?.message || error);
  });

  // 重新读取最新偏好，避免删除期间的其他写入（对话/设置）被旧 metadata 覆盖。
  const latest = await readExtraFields(req.user.id);
  const latestExtra = latest.extra;
  const latestCustom = latestExtra.custom_buddies && typeof latestExtra.custom_buddies === "object"
    ? { ...latestExtra.custom_buddies }
    : {};
  const profiles = latestExtra.buddy_profiles && typeof latestExtra.buddy_profiles === "object"
    ? { ...latestExtra.buddy_profiles }
    : {};
  const hadProfile = Boolean(profiles[customId]);
  delete latestCustom[customId];
  delete profiles[customId];
  await writeExtraFields(req.user.id, latest.pref, {
    custom_buddies: latestCustom,
    buddy_profiles: profiles,
  });

  return res.json({
    ok: true,
    had_profile: hadProfile,
    had_custom: hadCustom,
    already_deleted: !hadCustom && !hadProfile,
    detached_tasks: Number(detachedTasks) || 0,
  });
});

/* ---------- 分享自定义搭子：生成协同邀请，接受者获得共享副本 ---------- */

function shareActorName(user) {
  return user?.displayName || user?.email?.split("@")[0] || user?.phone || "伙伴";
}

/**
 * 分享搭子复用的必须是真正的协同约定（metadata.collab）。
 * 认领搭子时创建的项目约定也带 buddy_id，但没有 collab 元数据；
 * 误复用它会让邀请页判定为「邀请不存在或已失效」。
 */
export function isReusableBuddyCollabTask(task, buddyId) {
  return Boolean(task?.metadata?.collab && typeof task.metadata.collab === "object")
    && task.metadata?._extraFields?.buddy_id === buddyId;
}

async function findOrCreateBuddyCollabTask(userId, buddyId, buddy) {
  const candidates = await prisma.task.findMany({
    where: { userId, deletedAt: null, parentTaskId: null },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const existing = candidates.find((t) => isReusableBuddyCollabTask(t, buddyId));
  if (existing) return existing;

  return prisma.task.create({
    data: {
      userId,
      title: `${buddy.name}的协同约定`,
      description: "和伙伴一起推进，子约定与沉淀由搭子维护",
      category: "collab",
      status: "TODO",
      priority: "medium",
      metadata: {
        collab: {
          scenario: "friends",
          goal: `和伙伴一起使用「${buddy.name}」`,
          agent: { enabled: true, paused: false },
          confirmRule: "owner",
        },
        _extraFields: { buddy_id: buddyId, buddy_name: buddy.name },
      },
    },
  });
}

// POST /api/buddies/:id/share — 把自定义搭子分享给其他用户
buddiesRouter.post("/:id/share", async (req, res) => {
  const buddyId = req.params.id;
  const { extra } = await readExtraFields(req.user.id);
  const buddy = getCustomBuddy(extra, buddyId);
  if (!buddy) {
    return res.status(404).json({ error: "NOT_FOUND", message: "只有自己设计的搭子可以分享" });
  }

  const note = String(req.body?.note || "").trim().slice(0, 200) || null;
  const task = await findOrCreateBuddyCollabTask(req.user.id, buddyId, buddy);

  const invite = await prisma.collabInvite.create({
    data: {
      taskId: task.id,
      code: crypto.randomBytes(9).toString("base64url"),
      inviterId: req.user.id,
      inviteeName: "伙伴",
      subtaskIds: JSON.stringify([]),
      note,
      summary: null,
    },
  });

  return res.status(201).json({
    invite: {
      id: invite.id,
      code: invite.code,
      invitee_name: invite.inviteeName,
      note: invite.note,
      status: invite.status,
      created_date: invite.createdAt,
      inviter_name: shareActorName(req.user),
    },
    url: `/invite/${invite.code}`,
    task_id: task.id,
    buddy_id: buddyId,
    buddy_name: buddy.name,
  });
});

/* ---------- 育儿成长档案：主人发布 → 协同成员可查看、点赞、留言 ---------- */

const parentingArchivePublishSchema = z.object({
  visible: z.boolean(),
  child: z.object({
    name: z.string().trim().max(20).optional().default(""),
    birth_date: z.string().trim().max(10).optional().default(""),
    gender: z.string().trim().max(10).optional().default(""),
  }).optional().default({}),
  entries: z.array(z.object({
    id: z.string().trim().min(1).max(48),
    date: z.string().trim().max(10).optional().default(""),
    title: z.string().trim().max(40).optional().default(""),
    text: z.string().trim().max(1000).optional().default(""),
    photo_url: z.string().trim().max(500).optional().nullable(),
    ai_reply: z.string().trim().max(500).optional().default(""),
    ai_highlight: z.string().trim().max(100).optional().default(""),
    created_at: z.string().trim().max(40).optional().default(""),
  })).max(50).optional().default([]),
});

function sanitizeArchivePhoto(url) {
  const text = String(url || "").trim().slice(0, 500);
  if (!text) return "";
  if (text.startsWith("/uploads/") || /^https?:\/\//i.test(text)) return text;
  return "";
}

function sanitizeArchiveEntries(entries) {
  const seen = new Set();
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => {
      const id = String(entry?.id || "").trim().slice(0, 48);
      if (!id || seen.has(id)) return null;
      seen.add(id);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(entry?.date || "")) ? String(entry.date) : "";
      const text = String(entry?.text || "").trim().slice(0, 1000);
      const photo = sanitizeArchivePhoto(entry?.photo_url);
      if (!date && !text && !photo) return null;
      return {
        id,
        date,
        title: String(entry?.title || "").trim().slice(0, 40),
        text,
        photo_url: photo,
        ai_reply: String(entry?.ai_reply || "").trim().slice(0, 500),
        ai_highlight: String(entry?.ai_highlight || "").trim().slice(0, 100),
        created_at: /^\d{4}-\d{2}-\d{2}T/.test(String(entry?.created_at || ""))
          ? String(entry.created_at)
          : new Date().toISOString(),
      };
    })
    .filter(Boolean)
    .slice(0, 30);
}

// POST /api/buddies/:id/parenting/archive/publish — 把成长档案快照发布到本搭子的协同空间
buddiesRouter.post("/:id/parenting/archive/publish", async (req, res) => {
  const buddyId = req.params.id;
  const parsed = parentingArchivePublishSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const { extra, profile } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const customBuddy = getCustomBuddy(extra, buddyId);
  const buddy = customBuddy || { name: BUDDY_NAMES[buddyId] || "育儿搭子" };
  const task = await findOrCreateBuddyCollabTask(req.user.id, buddyId, buddy);
  // 成长档案放在协同文档里，而不是任务 metadata：公开分享任务时不会把孩子的照片和记录带出去。
  const existingDoc = await prisma.collabDoc.findFirst({
    where: { taskId: task.id, docType: "parenting_archive" },
    orderBy: { updatedAt: "desc" },
  });
  if (parsed.data.visible !== true) {
    if (existingDoc) await prisma.collabDoc.delete({ where: { id: existingDoc.id } });
    return res.json({ visible: false, task_id: task.id, updated_at: new Date().toISOString() });
  }
  let existingArchive = {};
  try {
    existingArchive = existingDoc ? JSON.parse(existingDoc.content || "{}") : {};
  } catch (_error) {
    existingArchive = {};
  }
  const entries = sanitizeArchiveEntries(parsed.data.entries);
  const validIds = new Set(entries.map((entry) => entry.id));
  const reactions = {};
  if (existingArchive?.reactions && typeof existingArchive.reactions === "object") {
    for (const [entryId, value] of Object.entries(existingArchive.reactions)) {
      if (validIds.has(entryId) && value && typeof value === "object") reactions[entryId] = value;
    }
  }
  const archive = {
    visible: true,
    owner_id: req.user.id,
    owner_name: shareActorName(req.user),
    child: {
      name: String(parsed.data.child?.name || "").trim().slice(0, 20),
      birth_date: String(parsed.data.child?.birth_date || "").trim().slice(0, 10),
      gender: String(parsed.data.child?.gender || "").trim().slice(0, 10),
    },
    entries,
    reactions,
    updated_at: new Date().toISOString(),
  };
  const content = JSON.stringify(archive);
  if (existingDoc) {
    await prisma.collabDoc.update({
      where: { id: existingDoc.id },
      data: { content, title: "育儿成长档案", status: "confirmed", version: existingDoc.version + 1 },
    });
  } else {
    await prisma.collabDoc.create({
      data: {
        taskId: task.id,
        userId: req.user.id,
        title: "育儿成长档案",
        docType: "parenting_archive",
        content,
        version: 1,
        history: [],
        status: "confirmed",
      },
    });
  }
  return res.json({ visible: true, task_id: task.id, updated_at: archive.updated_at });
});

/* ---------- 专属搭子资料：让自定义搭子在特定方向更专业 ---------- */

async function assertCustomBuddy(req, res) {
  const buddyId = req.params.id;
  const { pref, extra } = await readExtraFields(req.user.id);
  const buddy = getCustomBuddy(extra, buddyId);
  if (!buddy) {
    res.status(404).json({ error: "NOT_FOUND", message: "只有自己设计的搭子可以上传专属资料" });
    return null;
  }
  return { pref, extra, buddyId, buddy };
}

buddiesRouter.get("/:id/materials", async (req, res) => {
  const ctx = await assertCustomBuddy(req, res);
  if (!ctx) return;
  const rows = await prisma.buddyMaterial.findMany({
    where: { userId: req.user.id, buddyId: ctx.buddyId, ...excludePaperDrafts() },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, fileUrl: true, fileType: true, text: true, createdAt: true },
  });
  return res.json({
    materials: rows.map((row) => ({
      id: row.id,
      name: row.name,
      file_url: row.fileUrl,
      file_type: row.fileType,
      chars: String(row.text || "").length,
      created_at: row.createdAt,
    })),
  });
});

buddiesRouter.post("/:id/materials", async (req, res) => {
  const ctx = await assertCustomBuddy(req, res);
  if (!ctx) return;
  const parsed = materialSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const text = await readMaterialText({
    url: parsed.data.file_url,
    name: parsed.data.name,
    type: parsed.data.type,
  }).catch(() => "");
  const extracted = usableMaterialText(text, parsed.data.name);
  if (!extracted) {
    return res.status(400).json({
      error: "EMPTY_CONTENT",
      message: materialExtractionFailure(text, parsed.data.name),
    });
  }
  const material = await prisma.buddyMaterial.create({
    data: {
      userId: req.user.id,
      buddyId: ctx.buddyId,
      name: parsed.data.name.slice(0, 200),
      fileUrl: parsed.data.file_url,
      fileType: parsed.data.type || null,
      text: extracted,
    },
  });
  return res.status(201).json({
    material: {
      id: material.id,
      name: material.name,
      file_url: material.fileUrl,
      file_type: material.fileType,
      chars: material.text.length,
      created_at: material.createdAt,
    },
  });
});

buddiesRouter.delete("/:id/materials/:materialId", async (req, res) => {
  const ctx = await assertCustomBuddy(req, res);
  if (!ctx) return;
  const deleted = await prisma.buddyMaterial.deleteMany({
    where: { id: req.params.materialId, userId: req.user.id, buddyId: ctx.buddyId },
  });
  if (deleted.count === 0) {
    return res.status(404).json({ error: "NOT_FOUND", message: "资料不存在" });
  }
  // 删除资料时把它的论文工作稿一起清掉，避免留下无主的草稿行。
  await prisma.buddyMaterial.deleteMany({
    where: { userId: req.user.id, buddyId: ctx.buddyId, name: paperDraftName(req.params.materialId) },
  });
  return res.json({ ok: true });
});

// POST /api/buddies/:id/claim —— 认领：写领域档案 + 创建项目约定（项目制绑定）
buddiesRouter.post("/:id/claim", async (req, res) => {
  const buddyId = req.params.id;
  const { pref, extra } = await readExtraFields(req.user.id);
  const customBuddy = getCustomBuddy(extra, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  const parsed = claimSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }

  const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? { ...extra.buddy_profiles } : {};
  const existing = profiles[buddyId];
  if (existing && existing.status === "active") {
    return res.status(409).json({ error: "ALREADY_CLAIMED", message: "这颗搭子已经在陪你啦" });
  }

  const taskData = buildProjectTaskData(buddyId, parsed.data.answers, customBuddy);
  const task = await prisma.task.create({
    data: {
      userId: req.user.id,
      title: taskData.title,
      description: taskData.description,
      category: taskData.category,
      priority: "medium",
      metadata: { _extraFields: taskData.extra },
    },
  });

  // 认领时把固定清单逐项落成子约定（旅游搭子的行前清单）。
  // 失败不阻断认领：搭子空间打开清单时会按标题去重自动补齐。
  if (Array.isArray(taskData.subtasks) && taskData.subtasks.length > 0) {
    try {
      await Promise.all(
        taskData.subtasks.map((title) =>
          prisma.task.create({
            data: {
              userId: req.user.id,
              title,
              description: "行前清单 · 来自旅游搭子",
              category: "personal",
              priority: "medium",
              parentTaskId: task.id,
              metadata: {
                _extraFields: { buddy_id: buddyId, buddy_list_source: "travel_checklist" },
              },
            },
          })
        )
      );
    } catch (error) {
      console.warn("[buddies/claim] 清单子约定创建失败:", error?.message || error);
    }
  }

  // 再认领（或重新上架）时保留原来的档案和空间状态，只把关系恢复为陪伴中。
  // 新的回答与旧回答合并，免得一次空认领把用户此前说过的偏好清空。
  const previous = existing && typeof existing === "object" ? existing : null;
  profiles[buddyId] = {
    ...(previous || {}),
    status: "active",
    answers: { ...(previous?.answers || {}), ...parsed.data.answers },
    plan_title: parsed.data.plan_title || previous?.plan_title || null,
    plan_lines: Array.isArray(parsed.data.plan_lines) && parsed.data.plan_lines.length > 0
      ? parsed.data.plan_lines
      : (Array.isArray(previous?.plan_lines) ? previous.plan_lines : []),
    // 每颗搭子独立人格：认领时选定的 > 已有设定 > 搭子类型默认 > 全局人格
    persona: parsed.data.persona || previous?.persona || customBuddy?.defaultPersona || BUDDY_DEFAULT_PERSONA[buddyId] || extra.persona || "gentle",
    buddy_name: customBuddy?.name || BUDDY_NAMES[buddyId] || previous?.buddy_name || null,
    custom: Boolean(customBuddy),
    project_task_id: task.id,
    claimed_at: new Date().toISOString(),
    graduated_at: null,
  };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });

  return res.status(201).json({ profile: profiles[buddyId], task_id: task.id });
});

const onboardingProfileSchema = z.object({
  answers: z.record(z.string().trim().max(200)).optional().default({}),
  plan_title: z.string().trim().max(80).optional().default(""),
  plan_lines: z.array(z.string().trim().max(120)).max(8).optional().default([]),
});

// POST /api/buddies/:id/profile-answers —— 搭子空间首聊中完成画像与目标，
// 更新领域档案和计划；允许跳过问题，所以 answers 可以是部分字段。
buddiesRouter.post("/:id/profile-answers", async (req, res) => {
  const buddyId = req.params.id;
  const { pref, profiles, profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const parsed = onboardingProfileSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "画像信息格式不正确" });
  }
  const answers = profile.answers && typeof profile.answers === "object" ? { ...profile.answers } : {};
  for (const [key, value] of Object.entries(parsed.data.answers)) {
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(key)) continue;
    answers[key] = String(value).slice(0, 200);
  }
  // 画像只保留最近的 20 个字段，避免长期对话把档案撑得过大
  const limitedAnswers = Object.fromEntries(Object.entries(answers).slice(-20));
  const next = {
    ...profile,
    answers: limitedAnswers,
    onboarding_completed: true,
    onboarding_at: new Date().toISOString(),
  };
  if (parsed.data.plan_title) next.plan_title = parsed.data.plan_title;
  if (parsed.data.plan_lines.length > 0) next.plan_lines = parsed.data.plan_lines;
  profiles[buddyId] = next;
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });

  // 认领时创建的项目约定也跟着新画像更新标题和说明，空间与约定页保持一致
  if (parsed.data.plan_title && profile.project_task_id) {
    try {
      const task = await prisma.task.findUnique({
        where: { id: profile.project_task_id },
        select: { id: true, userId: true },
      });
      if (task && task.userId === req.user.id) {
        await prisma.task.update({
          where: { id: task.id },
          data: {
            title: parsed.data.plan_title.slice(0, 60),
            ...(parsed.data.plan_lines.length > 0
              ? { description: parsed.data.plan_lines.join("；").slice(0, 500) }
              : {}),
          },
        });
      }
    } catch (error) {
      console.warn("[buddies/profile-answers] 同步项目约定失败:", error?.message || error);
    }
  }
  return res.json({ profile: next });
});

// POST /api/buddies/:id/graduate —— 毕业：关系归档，约定保留，搭子回货架
buddiesRouter.post("/:id/graduate", async (req, res) => {
  const buddyId = req.params.id;
  const { pref, extra } = await readExtraFields(req.user.id);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? { ...extra.buddy_profiles } : {};
  const profile = profiles[buddyId];
  if (!profile || profile.status !== "active") {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const note = await createBuddySediment(req.user.id, buddyId, profile, "毕业沉淀").catch((error) => {
    console.warn("[buddies/graduate] 沉淀失败:", error?.message || error);
    return null;
  });
  profiles[buddyId] = {
    ...profile,
    status: "graduated",
    graduated_at: new Date().toISOString(),
    sediment_note_id: note?.id || null,
  };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });
  return res.json({ profile: profiles[buddyId], note_id: note?.id || null });
});

// POST /api/buddies/:id/stop —— 取消陪伴：先把这段关系沉淀成一条按主题命名的心签，
// 再让搭子回货架；约定、心签、子约定全部保留，下次可以重新认领接着用。
buddiesRouter.post("/:id/stop", async (req, res) => {
  const buddyId = req.params.id;
  const { pref, extra } = await readExtraFields(req.user.id);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? { ...extra.buddy_profiles } : {};
  const profile = profiles[buddyId];
  if (!profile || profile.status !== "active") {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经收起" });
  }
  const note = await createBuddySediment(req.user.id, buddyId, profile, "取消陪伴沉淀").catch((error) => {
    console.warn("[buddies/stop] 沉淀失败:", error?.message || error);
    return null;
  });
  profiles[buddyId] = {
    ...profile,
    status: "graduated",
    graduated_at: new Date().toISOString(),
    stopped_at: new Date().toISOString(),
    sediment_note_id: note?.id || null,
  };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });
  return res.json({ profile: profiles[buddyId], note_id: note?.id || null });
});


/* ---------- 板块状态持久化：每个搭子空间的模块数据（清单勾选/阅读分钟/行程/习惯链…） ---------- */

// 心理搭子已从内置货架下线，名称仅用于历史约定/沉淀的展示，不再对应可认领的内置搭子。
export const BUDDY_NAMES = { study: "学习搭子", travel: "旅游搭子", reading: "读书搭子", morning: "早起搭子", running: "跑步搭子", psychology: "心理搭子", tutor: "教陪搭子" };

/**
 * 结束一段陪伴时，把这段关系的真实内容按主题沉淀成一条心签：
 * 项目约定进度、子约定完成情况、打卡次数、最近沉淀、下次接着做的事。
 * 约定/心签本身不删除；下次重新认领还能接着用。
 */
async function createBuddySediment(userId, buddyId, profile, scene) {
  const buddyName = profile?.buddy_name || BUDDY_NAMES[buddyId] || "搭子";
  const planTitle = profile?.plan_title ? String(profile.plan_title) : "";
  let projectTask = null;
  let childStats = null;
  let checkinTotal = 0;

  try {
    if (profile?.project_task_id) {
      projectTask = await prisma.task.findUnique({
        where: { id: profile.project_task_id },
        select: { id: true, title: true, status: true, category: true, progress: true },
      });
      if (projectTask) {
        const children = await prisma.task.findMany({
          where: { parentTaskId: projectTask.id, deletedAt: null },
          orderBy: { createdAt: "asc" },
          select: { title: true, status: true },
        });
        childStats = {
          total: children.length,
          done: children.filter((c) => c.status === "DONE").length,
          open: children
            .filter((c) => c.status !== "DONE" && c.status !== "ARCHIVED")
            .map((c) => c.title)
            .slice(0, 6),
        };
        if (projectTask.category === "checkin") {
          checkinTotal = await prisma.checkin.count({ where: { taskId: projectTask.id } });
        }
      }
    }
  } catch (error) {
    console.warn("[buddies/sediment] 项目统计失败:", error?.message || error);
  }

  let relatedNotes = [];
  try {
    const notes = await prisma.note.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { title: true, plainText: true, content: true, sourceType: true, metadata: true },
    });
    relatedNotes = notes
      .filter(
        (n) =>
          n.metadata?._extraFields?.source_buddy === buddyId ||
          (buddyId === "study" && n.sourceType === "buddy_solve") ||
          (buddyId === "reading" && n.sourceType === "buddy_reading")
      )
      .slice(0, 5);
  } catch (error) {
    console.warn("[buddies/sediment] 心签统计失败:", error?.message || error);
  }

  const days = profile?.claimed_at
    ? Math.max(1, Math.ceil((Date.now() - new Date(profile.claimed_at).getTime()) / 86400000))
    : null;
  const topic = planTitle || projectTask?.title || buddyName;
  const lines = [];
  lines.push(`这段${buddyName}的陪伴${days ? `持续了 ${days} 天` : ""}。`);
  if (projectTask) {
    lines.push(
      `项目约定「${projectTask.title}」当前${projectTask.status === "DONE" ? "已完成" : "仍在进行中"}${childStats?.total ? `，子约定 ${childStats.done}/${childStats.total} 条完成` : ""}。`
    );
  }
  if (checkinTotal > 0) lines.push(`累计打卡 ${checkinTotal} 次。`);
  if (Array.isArray(profile?.plan_lines) && profile.plan_lines.length > 0) {
    lines.push(`原来的陪伴计划：${profile.plan_lines.slice(0, 6).join("；")}`);
  }
  if (childStats?.open?.length > 0) {
    lines.push(`下次接着做：${childStats.open.map((t) => `「${t}」`).join("、")}。`);
  }
  if (relatedNotes.length > 0) {
    lines.push(
      `这段陪伴沉淀过 ${relatedNotes.length} 条心签：${relatedNotes
        .map((n) => `「${String(n.title || n.plainText || n.content || "").replace(/<[^>]+>/g, "").slice(0, 20)}」`)
        .join("、")}。`
    );
  }
  lines.push("约定和心签都保留着，随时可以重新认领这颗搭子，接着往下走。");

  const plainText = lines.join("\n");
  const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const content = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
  const tags = ["搭子沉淀", buddyName, String(topic).slice(0, 20)].filter(Boolean);

  return prisma.note.create({
    data: {
      userId,
      title: `「${String(topic).slice(0, 40)}」陪伴小结`,
      content,
      plainText,
      // 用现有的「备忘」签类型承载陪伴小结；来源徽标由 metadata._extraFields 提供，
      // 这样心签的五类筛选、颜色与小程序口径都不用改
      sourceType: "memo",
      tags,
      metadata: {
        _extraFields: {
          source_buddy: buddyId,
          source_buddy_name: buddyName,
          source_scene: scene,
          source_task_title: projectTask?.title || null,
        },
      },
    },
  });
}

function isPlainObject(v) {
  return v && typeof v === "object" && !Array.isArray(v);
}

// 深合并：普通对象递归合并，数组与原始值直接覆盖（数组整体替换，避免并发勾选互相吞掉）
function deepMergeState(base, patch) {
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? deepMergeState(out[k], v) : v;
  }
  return out;
}

async function getActiveProfile(userId, buddyId) {
  const { pref, extra } = await readExtraFields(userId);
  const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? extra.buddy_profiles : {};
  const profile = profiles[buddyId];
  if (!profile || profile.status !== "active") return { pref, profiles, profile: null, extra };
  return { pref, profiles, profile, extra };
}

const layoutModuleShape = z.object({
  id: z.string().trim().min(1).max(48),
  label: z.string().trim().min(1).max(12).optional(),
  type: z.enum(["checklist", "notes", "tracker", "assistant", "parenting_growth", "parenting_archive", "family_doctor", "family_health_records", "family_health_care", "family_health_consult", "family_health_medication", "family_health_report", "family_health_tcm", "kitchen_recipes", "kitchen_weekly", "kitchen_cook", "kitchen_ratio", "kitchen_insights", "kitchen_inventions", "kitchen_merchants", "destiny", "psych_test", "psych_reading", "psych_listen", "psych_today", "psych_reflect", "tutor_today", "tutor_goal", "tutor_mind", "tutor_clubs", "tutor_homework", "tutor_qa", "tutor_growth", "tutor_points", "tarot", "tarot_spreads", "tarot_answer", "study_plan", "study_timer", "study_scene", "paper_generate", "language_theater", "language_translate"]).optional(),
  unit: z.string().trim().max(6).optional(),
  metric: z.string().trim().max(8).optional(),
  aggregate: z.enum(["sum", "avg", "latest"]).optional(),
  hint: z.string().trim().max(80).optional(),
  preset: z.string().trim().max(40).optional(),
  icon: z.string().trim().max(24).optional(),
  items: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  instructions: z.string().trim().max(800).optional(),
  placeholder: z.string().trim().max(60).optional(),
  examples: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
  web_research: z.boolean().optional(),
  mode: z.enum(["guide", "language", "paper"]).optional(),
});

export const layoutModuleSchema = z.object({
  modules: z.array(layoutModuleShape).min(1).max(8),
  archived: z.array(layoutModuleShape).max(12).optional().default([]),
});

function storedLayoutModule(item) {
  return {
    id: item.id,
    ...(item.label ? { label: item.label } : {}),
    ...(item.type ? { type: item.type } : {}),
    ...(item.unit ? { unit: item.unit } : {}),
    ...(item.metric ? { metric: item.metric } : {}),
    ...(item.aggregate ? { aggregate: item.aggregate } : {}),
    ...(item.hint ? { hint: item.hint } : {}),
    ...(item.preset ? { preset: item.preset } : {}),
    ...(item.icon ? { icon: item.icon } : {}),
    ...(item.items ? { items: item.items } : {}),
    ...(item.instructions ? { instructions: item.instructions } : {}),
    ...(item.placeholder ? { placeholder: item.placeholder } : {}),
    ...(item.examples ? { examples: item.examples } : {}),
    ...(typeof item.web_research === "boolean" ? { web_research: item.web_research } : {}),
    ...(item.mode ? { mode: item.mode } : {}),
  };
}

// POST /api/buddies/:id/layout —— 保存这颗搭子的页面模块顺序与自定义模块
buddiesRouter.post("/:id/layout", async (req, res) => {
  const buddyId = req.params.id;
  const parsed = layoutModuleSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const { pref, profiles, profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const modules = parsed.data.modules.map(storedLayoutModule);
  const archived = parsed.data.archived.map(storedLayoutModule);
  // 智能功能是自定义搭子的能力入口，内置搭子继续使用固定专业板块。
  if ([...modules, ...archived].some((item) => item.type === "assistant") && !getCustomBuddy(extra, buddyId)) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "只有自定义搭子可以添加智能功能" });
  }
  const layout = { version: 1, modules, archived, updated_at: new Date().toISOString() };
  profiles[buddyId] = { ...profile, layout };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });
  return res.json({ layout });
});

// POST /api/buddies/:id/plan/extract —— 学习搭子：上传文档/PDF/照片，识别并生成可校对的学习计划草稿
const studyPlanExtractSchema = z.object({
  attachment: z.object({
    url: z.string().trim().min(1).max(600),
    name: z.string().trim().max(200).optional(),
    type: z.string().trim().max(100).optional(),
  }),
  settings: z.object({
    start_date: z.string().trim().max(10).optional(),
    per_day: z.coerce.number().int().min(1).max(8).optional(),
    day_start: z.string().trim().max(5).optional(),
    default_duration: z.coerce.number().int().min(5).max(240).optional(),
  }).optional().default({}),
});

buddiesRouter.post("/:id/plan/extract", aiRequestContext, async (req, res) => {
  const buddyId = req.params.id;
  const parsed = studyPlanExtractSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "附件或排期参数不正确", details: parsed.error.flatten() });
  }
  if (buddyId !== "study") {
    return res.status(400).json({ error: "INVALID_INPUT", message: "只有学习搭子支持上传学习计划" });
  }
  const { profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  try {
    const result = await extractStudyPlanAttachment({
      attachment: parsed.data.attachment,
      settings: parsed.data.settings,
    });
    return res.json(result);
  } catch (error) {
    console.warn("[buddies/study-plan] 识别学习计划失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: "PLAN_EXTRACT_FAILED",
      message: error?.message || "这份学习计划暂时没识别出来，可以换一份更清晰的文件，或直接粘贴文字",
    });
  }
});

/* ---------- 口语剧场：场景生成、自定义场景与语义判分 ---------- */

async function requireTheaterBuddy(req, res, notAllowedMessage = "只有口语/语言练习搭子可以打开口语剧场") {
  const buddyId = req.params.id;
  const { profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
    return null;
  }
  if (!profile) {
    res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
    return null;
  }
  const customBuddy = getCustomBuddy(extra, buddyId);
  const buddy = customBuddy || { id: buddyId, name: buddyId };
  if (!isLanguagePracticeBuddyMeta(buddy)) {
    res.status(400).json({ error: "INVALID_INPUT", message: notAllowedMessage });
    return null;
  }
  return { buddyId, profile, extra, customBuddy };
}

const theaterScenesSchema = z.object({
  level: z.string().trim().max(24).optional().default("beginner"),
  language: z.string().trim().max(16).optional(),
  count: z.coerce.number().int().min(1).max(4).optional().default(3),
  exclude: z.array(z.string().trim().max(40)).max(8).optional().default([]),
});

const theaterRehearsalSchema = z.object({
  entries: z.array(z.object({
    source_text: z.string().max(400).optional().default(""),
    translation: z.string().max(500).optional().default(""),
    direction: z.enum(["to_target", "to_native"]).optional(),
    language: z.string().max(16).optional(),
    native_expressions: z.array(z.object({
      text: z.string().max(240),
      translation: z.string().max(240),
      style: z.string().max(24).optional(),
      note: z.string().max(120).optional(),
    })).max(4).optional().default([]),
    reply_suggestions: z.array(z.object({
      text: z.string().max(240),
      translation: z.string().max(240),
      note: z.string().max(80).optional(),
    })).max(4).optional().default([]),
  })).max(12).optional().default([]),
}).optional().default({ entries: [] });

const translationSourceVersion = z.string().regex(/^sha256:[a-f0-9]{64}$/).optional();

const theaterCustomSchema = z.object({
  level: z.string().trim().max(24).optional().default("beginner"),
  language: z.string().trim().max(16).optional(),
  title: z.string().trim().max(30).optional().default(""),
  description: z.string().trim().max(400).default(""),
  user_role: z.string().trim().max(120).optional().default(""),
  goal: z.string().trim().max(200).optional().default(""),
  custom_content: z.string().trim().max(300).optional().default(""),
  must_use: z.string().trim().max(200).optional().default(""),
  rehearsal: theaterRehearsalSchema,
  translation_source: z.discriminatedUnion("scope", [
    z.object({ scope: z.literal("whole_session"), session_id: z.string().min(1).max(40),
      content_version: translationSourceVersion,
    }).strict(),
    z.object({ scope: z.literal("selection"), session_id: z.string().min(1).max(40),
      entry_ids: z.array(z.string().min(1).max(40)).min(1).max(80),
      content_version: translationSourceVersion,
    }).strict(),
  ]).optional(),
}).refine(value => value.translation_source || value.description.length >= 4);

const theaterEvaluateSchema = z.object({
  level: z.string().trim().max(24).optional().default("beginner"),
  language: z.string().trim().max(16).optional(),
  scene: z.object({
    title: z.string().max(60).optional().default(""),
    location: z.string().max(80).optional().default(""),
    time: z.string().max(80).optional().default(""),
    atmosphere: z.string().max(80).optional().default(""),
    goal: z.string().max(200).optional().default(""),
    user_role: z.string().max(160).optional().default(""),
    custom_content: z.string().max(240).optional().default(""),
    characters: z.array(z.object({
      id: z.string().max(20).optional().default(""),
      name: z.string().max(30).optional().default(""),
      role: z.string().max(40).optional().default(""),
    })).max(3).optional().default([]),
  }).optional().default({}),
  beat: z.object({
    prompt_text: z.string().max(300).optional().default(""),
    prompt_translation: z.string().max(300).optional().default(""),
    meaning: z.string().max(240).optional().default(""),
    accepted_meanings: z.array(z.string().max(160)).max(5).optional().default([]),
    key_points: z.array(z.string().max(120)).max(5).optional().default([]),
    reference_answers: z.array(z.union([
      z.string().max(240),
      z.object({
        text: z.string().max(240).optional().default(""),
        translation: z.string().max(240).optional().default(""),
        style: z.string().max(24).optional().default(""),
      }),
    ])).max(5).optional().default([]),
    avoid_meanings: z.array(z.string().max(140)).max(4).optional().default([]),
    hint: z.string().max(240).optional().default(""),
    hint_translation: z.string().max(240).optional().default(""),
  }),
  answer: z.string().trim().min(1).max(800),
  attempts: z.coerce.number().int().min(1).max(10).optional().default(1),
  history: z.array(z.object({
    role: z.string().max(12).optional().default(""),
    text: z.string().max(180).optional().default(""),
  })).max(10).optional().default([]),
});

// POST /api/buddies/:id/theater/scenes —— 按水平和目标语言生成可选场景
buddiesRouter.post("/:id/theater/scenes", aiRequestContext, async (req, res) => {
  const parsed = theaterScenesSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "场景参数不正确", details: parsed.error.flatten() });
  }
  const active = await requireTheaterBuddy(req, res);
  if (!active) return;
  const language = parsed.data.language || detectTheaterLanguage(active.customBuddy || {}, active.profile);
  try {
    const result = await generateTheaterScenes({
      language,
      level: parsed.data.level,
      count: parsed.data.count,
      exclude: parsed.data.exclude,
    });
    return res.json({ ...result, language: result.scenes[0]?.language || language, level: result.scenes[0]?.level || parsed.data.level });
  } catch (error) {
    console.warn("[buddies/theater] 生成场景失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: "THEATER_SCENES_FAILED",
      message: error?.message || "场景暂时没编排出来，请稍后再试",
    });
  }
});

// POST /api/buddies/:id/theater/custom —— 用户自定义场景，生成对应的对话练习
buddiesRouter.post("/:id/theater/custom", aiRequestContext, async (req, res) => {
  const input = req.body || {};
  const parsed = theaterCustomSchema.safeParse(input);
  if ((Object.hasOwn(input, "translation_source") && !parsed.success) ||
      (!input.translation_source && Object.hasOwn(input, "rehearsal"))) {
    return res.status(400).json({
      error: "TRANSLATION_SELECTION_REQUIRED",
      message: "请重新选择译文片段或明确选择整段。若没有选择入口，请升级客户端。",
    });
  }
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先写清自定义场景，至少 4 个字" });
  }
  const active = await requireTheaterBuddy(req, res);
  if (!active) return;
  const language = parsed.data.language || detectTheaterLanguage(active.customBuddy || {}, active.profile);
  try {
    const source = parsed.data.translation_source;
    const translate = active.profile.state?.language_translate;
    const entries = source && translate?.completed_session?.id === source.session_id
      ? selectTranslationRehearsal(translate.history, source) : null;
    const selectedContent = entries ? JSON.stringify(entries) : null;
    const versionMatches = !source?.content_version || (selectedContent !== null
      && source.content_version === "sha256:" + crypto.createHash("sha256").update(selectedContent).digest("hex"));
    if (source && (!entries || !versionMatches)) {
      return res.status(409).json({ error: "TRANSLATION_SELECTION_CHANGED", message: "选中的译文已变化，请重新选择。" });
    }
    const brief = source ? buildTranslationTheaterBrief({
      entries, sessionTitle: "真实场景演练", language, level: parsed.data.level,
    }) : parsed.data;
    const result = await generateCustomTheaterScene({
      language,
      level: parsed.data.level,
      brief,
      rehearsal: source ? { entries: entries.slice(0, 10) } : parsed.data.rehearsal,
    });
    if (source) {
      const current = await requireTheaterBuddy(req, res);
      if (!current) return;
      const state = current.profile.state?.language_translate;
      const latest = state?.completed_session?.id === source.session_id
        ? selectTranslationRehearsal(state.history, source) : null;
      if (selectedContent !== JSON.stringify(latest)) {
        return res.status(409).json({ error: "TRANSLATION_SELECTION_CHANGED", message: "选中的译文已变化，请重新选择。" });
      }
      return res.json({ ...result, brief });
    }
    return res.json(result);
  } catch (error) {
    console.warn("[buddies/theater] 生成自定义场景失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: error?.code || "THEATER_CUSTOM_FAILED",
      message: error?.message || "自定义场景暂时没编排出来，请稍后再试",
    });
  }
});

/* ---------- 实时翻译：场景化翻译 + native 表达建议 ---------- */

const translateSchema = z.object({
  text: z.string().trim().min(1).max(800),
  language: z.string().trim().max(16).optional(),
  level: z.string().trim().max(24).optional().default("beginner"),
  history: z.array(z.object({
    source_text: z.string().max(300).optional().default(""),
    translation: z.string().max(400).optional().default(""),
    direction: z.enum(["to_target", "to_native"]).optional(),
    language: z.string().max(16).optional(),
  })).max(8).optional().default([]),
});

// POST /api/buddies/:id/translate —— 口语搭子同声传译（不预设场景，支持中文↔目标语言双向）
buddiesRouter.post("/:id/translate", aiRequestContext, async (req, res) => {
  const parsed = translateSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先说一句要翻译的话", details: parsed.error.flatten() });
  }
  const active = await requireTheaterBuddy(req, res, "只有口语/语言练习搭子可以打开实时翻译");
  if (!active) return;
  const language = parsed.data.language || detectTheaterLanguage(active.customBuddy || {}, active.profile);
  try {
    const result = await interpretRealtimeText({
      text: parsed.data.text,
      language,
      level: parsed.data.level,
      history: parsed.data.history,
    });
    return res.json({ result });
  } catch (error) {
    console.warn("[buddies/translate] 同声传译失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: error?.code || "TRANSLATE_FAILED",
      message: error?.message || "同声传译暂时不可用，请稍后再试",
    });
  }
});

// POST /api/buddies/:id/theater/evaluate —— 语义判分：意思相对正确才放行
buddiesRouter.post("/:id/theater/evaluate", aiRequestContext, async (req, res) => {
  const parsed = theaterEvaluateSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "没有收到可判分的回答", details: parsed.error.flatten() });
  }
  const active = await requireTheaterBuddy(req, res);
  if (!active) return;
  const language = parsed.data.language || detectTheaterLanguage(active.customBuddy || {}, active.profile);
  const beat = {
    ...parsed.data.beat,
    reference_answers: (parsed.data.beat.reference_answers || []).map((item) => (
      typeof item === "string" ? { text: item, translation: "", style: "" } : item
    )),
  };
  try {
    const verdict = await evaluateTheaterAnswer({
      language,
      level: parsed.data.level,
      scene: parsed.data.scene,
      beat,
      answer: parsed.data.answer,
      attempts: parsed.data.attempts,
      history: parsed.data.history,
    });
    return res.json({ verdict });
  } catch (error) {
    console.warn("[buddies/theater] 判分失败:", error?.message || error);
    return res.status(500).json({ error: "THEATER_EVALUATE_FAILED", message: "判分暂时不可用，请再试一次" });
  }
});

/* ---------- 自定义搭子的智能功能：自然语言生成入口 + 功能专属参考资料 ---------- */

const FEATURE_ICONS = new Set([
  "sparkles", "dumbbell", "chef-hat", "utensils", "gauge", "list-checks", "notebook-pen",
  "wallet", "trophy", "heart-pulse", "calendar-check", "cloud-sun", "bot", "brain",
  "briefcase", "messages-square", "book-open",
]);

function featureMaterialScope(buddyId, featureId) {
  return `${buddyId}::feature::${featureId}`;
}

function fallbackFeatureDraft(text) {
  const raw = String(text || "").trim();
  const kitchen = /(厨房|菜|食谱|做饭|烹饪|饮食|菜单)/.test(raw);
  const fitness = /(健身|训练|运动|增肌|减脂|力量|康复)/.test(raw);
  const icon = fitness ? "dumbbell"
    : kitchen ? "chef-hat"
      : /(预算|记账|理财|花费)/.test(raw) ? "wallet"
        : /(计划|方案|复盘)/.test(raw) ? "briefcase"
          : "sparkles";
  const label = fitness ? "健身指导"
    : kitchen ? "菜单指导"
      : /(预算|记账|理财|花费)/.test(raw) ? "预算助手"
        : /(计划|方案|复盘)/.test(raw) ? "方案定制"
          : "智能功能";
  const cleaned = raw
    .replace(/^(帮我|请|想|要|增加|添加|新增|加|一个|做个|一个叫)+/g, "")
    .replace(/^(一个)?(菜单|健身|训练|方案|计划)(功能|入口)?[，,：: ]*/g, "")
    .trim();
  const languageIntent = /(口语|英语|英文|日语|韩语|法语|西班牙语|english|speaking|language)/i.test(raw);
  const paperIntent = /(论文|文献|综述|引用|thesis|paper|reference)/i.test(raw);
  return {
    label,
    hint: (cleaned || raw).slice(0, 60),
    instructions: `围绕用户的需求给出具体、可执行的结果。优先参考用户为这个功能上传的方案、菜单或资料；资料没有覆盖时明确说明，不要编造。先确认最少的关键信息，再给出步骤、清单或方案。用户对这个功能的原始要求：${raw}`.slice(0, 800),
    placeholder: kitchen ? "想吃什么？说说口味、现有食材和时间" : fitness ? "说说目标、训练时间和器械条件" : "说说你的需求…",
    examples: kitchen
      ? ["推荐几道低脂晚餐", "冰箱里有鸡蛋和西兰花，能做什么？"]
      : fitness
        ? ["按我的目标排一周训练", "膝盖不舒服，今天怎么调整？"]
        : [],
    icon,
    mode: languageIntent ? "language" : paperIntent ? "paper" : "guide",
    web_research: !languageIntent,
  };
}

function sanitizeFeatureDraft(raw, { text = "" } = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const fallback = fallbackFeatureDraft(text);
  const label = String(source.label || fallback.label).trim().slice(0, 12) || "智能功能";
  const hint = String(source.hint || fallback.hint || "").trim().slice(0, 80);
  const instructions = String(source.instructions || fallback.instructions || "").trim().slice(0, 800);
  const placeholder = String(source.placeholder || fallback.placeholder || "").trim().slice(0, 60);
  const examples = (Array.isArray(source.examples) ? source.examples : fallback.examples || [])
    .map((item) => String(item || "").trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 4);
  const icon = FEATURE_ICONS.has(source.icon) ? source.icon : fallback.icon;
  return {
    label,
    hint,
    instructions,
    placeholder,
    examples,
    icon,
    mode: ["guide", "language", "paper"].includes(source.mode) ? source.mode : (fallback.mode || "guide"),
    web_research: source.web_research === undefined ? fallback.web_research !== false : source.web_research !== false,
  };
}

/**
 * AI 调整已有功能：模型只返回需要改的字段，其余沿用当前定义。
 * 不能因为模型漏写 label/hint 就把用户原来的功能清空。
 */
export function sanitizeFeatureUpdate(raw, current = {}, { text = "" } = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const base = current && typeof current === "object" ? current : {};
  const fallback = fallbackFeatureDraft(text);
  const pick = (value, fallbackValue, max) => String(value === undefined || value === null ? fallbackValue : value).trim().slice(0, max);
  const label = pick(source.label, base.label, 12) || pick(base.label, "", 12) || "智能功能";
  const hint = pick(source.hint, base.hint, 80);
  const instructions = pick(source.instructions, base.instructions, 800) || fallback.instructions;
  const placeholder = pick(source.placeholder, base.placeholder, 60);
  const examples = (Array.isArray(source.examples) ? source.examples : Array.isArray(base.examples) ? base.examples : [])
    .map((item) => String(item || "").trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 4);
  const icon = FEATURE_ICONS.has(source.icon) ? source.icon
    : FEATURE_ICONS.has(base.icon) ? base.icon
      : fallback.icon;
  return {
    label,
    hint,
    instructions,
    placeholder,
    examples,
    icon,
    mode: ["guide", "language", "paper"].includes(source.mode) ? source.mode
      : ["language", "paper"].includes(base.mode) ? base.mode
        : "guide",
    web_research: source.web_research === undefined ? base.web_research !== false : source.web_research !== false,
    summary: cleanFeatureText(source.summary, 120),
  };
}

/** 语音转写校准：只接受与原句接近的校正，拒绝翻译/扩写/换语言。 */
export function sanitizeVoiceCalibration(raw, transcript, language = "") {
  const original = String(transcript || "").replace(/\s+/g, " ").trim().slice(0, 2000);
  const source = raw && typeof raw === "object" ? raw : {};
  const candidate = String(source.text || "").replace(/\s+/g, " ").trim().slice(0, 2000);
  const hasLatin = /[A-Za-z]/.test(original);
  const hasCjk = /[㐀-鿿]/.test(original);
  const translated = (hasLatin && !hasCjk && /[㐀-鿿]/.test(candidate))
    || (hasCjk && !hasLatin && /[A-Za-z]/.test(candidate));
  const tooLong = candidate.length > Math.max(original.length * 1.45, original.length + 24);
  const tooShort = candidate.length < Math.max(2, original.length * 0.5);
  const accepted = Boolean(candidate) && !translated && !tooLong && !tooShort;
  const changes = accepted && Array.isArray(source.changes)
    ? source.changes.slice(0, 5)
      .map((change) => ({
        from: cleanFeatureText(change?.from, 60),
        to: cleanFeatureText(change?.to, 60),
        reason: cleanFeatureText(change?.reason, 60),
      }))
      .filter((change) => change.from || change.to)
    : [];
  const confidence = Number(source.confidence);
  return {
    text: accepted ? candidate : original,
    original,
    language: String(language || "").slice(0, 24),
    changed: accepted && candidate !== original,
    changes,
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : null,
    degraded: !accepted,
  };
}

function cleanFeatureText(value, max = 200) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** 案例/法条的完整内容要保留换行，读者才能分清事实、争议焦点和裁判理由。 */
function cleanFeatureMultiline(value, max = 500) {
  return String(value || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, max);
}

function cleanPaperText(value, max = 400) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function sanitizePaperReference(ref, { conclusionMax = 260 } = {}) {
  return {
    title: cleanPaperText(ref?.title, 160),
    authors: cleanPaperText(ref?.authors, 80),
    year: cleanPaperText(ref?.year, 20),
    conclusion: cleanPaperText(ref?.conclusion, conclusionMax),
    // 原文完整句：优先保留逐字摘录，不能用结论改写替代。
    quote: cleanPaperText(ref?.quote, 500),
    quote_source: cleanPaperText(ref?.quote_source, 40),
    url: isPublicReferenceUrl(ref?.url) ? safeReferenceUrl(ref?.url) : null,
    source: cleanPaperText(ref?.source, 80),
    quality: cleanPaperText(ref?.quality, 30),
  };
}

function hasPaperReference(ref) {
  return Boolean(ref.title || ref.authors || ref.conclusion || ref.quote);
}

const PAPER_STATUS_CODES = {
  s: "supported",
  supported: "supported",
  n: "needs_support",
  needs_support: "needs_support",
  x: "stuck",
  stuck: "stuck",
};

function parsePaperSentenceKey(value) {
  const match = String(value || "").trim().match(/^(\d+)\s*[-:]\s*(\d+)$/);
  if (!match) return null;
  return { paragraph_index: Number(match[1]), sentence_index: Number(match[2]) };
}

/**
 * 长论文逐句状态用紧凑表传回（如 {"0-0":"s","0-1":"n"}），
 * 避免每个 supported 句子都写一整条 flags，把模型输出预算耗在重复字段上。
 * 同时兼容数组/完整对象写法，模型偶尔不按格式也能收住。
 */
export function parsePaperStatusTable(value) {
  const flags = [];
  const push = (key, code) => {
    const position = parsePaperSentenceKey(key);
    const status = PAPER_STATUS_CODES[String(code || "").trim().toLowerCase()];
    if (!position || !status) return;
    flags.push({
      ...position,
      status,
      note: "",
      refs: [],
      rewrites: [],
    });
  };
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string") {
        const match = item.match(/^(\d+\s*[-:]\s*\d+)\s*[:=]\s*([a-z_]+)$/i);
        if (match) push(match[1], match[2]);
        continue;
      }
      if (!item || typeof item !== "object") continue;
      push(item.key ?? `${item.paragraph_index ?? ""}-${item.sentence_index ?? ""}`, item.status ?? item.s);
    }
    return flags;
  }
  if (value && typeof value === "object") {
    for (const [key, code] of Object.entries(value)) push(key, code);
  }
  return flags;
}

export function sanitizePaperResult(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      reply: "", title: "", literature: [], sentence_flags: [], sentence_detail: null, next_section: null, continuation: "",
    };
  }
  const literature = (Array.isArray(raw.literature) ? raw.literature : [])
    .slice(0, 16)
    .map((ref) => sanitizePaperReference(ref, { conclusionMax: 260 }))
    .filter(hasPaperReference);
  const detailFlags = (Array.isArray(raw.sentence_flags) ? raw.sentence_flags : [])
    .slice(0, 300)
    .map((item) => ({
      paragraph_index: Number.isFinite(Number(item?.paragraph_index)) ? Math.max(0, Number(item.paragraph_index)) : 0,
      sentence_index: Number.isFinite(Number(item?.sentence_index)) ? Math.max(0, Number(item.sentence_index)) : 0,
      status: ["supported", "needs_support", "stuck"].includes(item?.status) ? item.status : "needs_support",
      note: cleanPaperText(item?.note, 120),
      refs: (Array.isArray(item?.refs) ? item.refs : [])
        .slice(0, 3)
        .map((ref) => sanitizePaperReference(ref, { conclusionMax: 160 }))
        .filter(hasPaperReference),
      // 待重写/待补证据的句子可以在分析结果里直接带 2-3 版改写，点开句子就能看到。
      rewrites: (Array.isArray(item?.rewrites) ? item.rewrites : [])
        .slice(0, 3)
        .map((r) => ({
          text: cleanPaperText(r?.text, 300),
          tone: cleanPaperText(r?.tone, 40),
          journal: cleanPaperText(r?.journal, 40),
        }))
        .filter((r) => r.text),
    }));
  // 合并紧凑状态表和详细 flags：同一句以详细 flag 为准，避免状态被空 refs 覆盖。
  const flagsByKey = new Map();
  for (const flag of parsePaperStatusTable(raw.sentence_status)) {
    flagsByKey.set(`${flag.paragraph_index}:${flag.sentence_index}`, flag);
  }
  for (const flag of detailFlags) {
    flagsByKey.set(`${flag.paragraph_index}:${flag.sentence_index}`, flag);
  }
  const sentence_flags = [...flagsByKey.values()]
    .sort((a, b) => a.paragraph_index - b.paragraph_index || a.sentence_index - b.sentence_index)
    .slice(0, 600);
  const detail = raw.sentence_detail && typeof raw.sentence_detail === "object" ? raw.sentence_detail : null;
  const sentence_detail = detail
    ? {
        refs: (Array.isArray(detail.refs) ? detail.refs : [])
          .slice(0, 4)
          .map((ref) => sanitizePaperReference(ref, { conclusionMax: 200 }))
          .filter(hasPaperReference),
        rewrites: (Array.isArray(detail.rewrites) ? detail.rewrites : [])
          .slice(0, 3)
          .map((r) => ({
            text: cleanPaperText(r?.text, 300),
            tone: cleanPaperText(r?.tone, 40),
            journal: cleanPaperText(r?.journal, 40),
          }))
          .filter((r) => r.text),
        transition_note: cleanPaperText(detail?.transition_note, 120),
      }
    : null;
  const next = raw.next_section && typeof raw.next_section === "object" ? raw.next_section : null;
  const next_section = next
    ? {
        heading: cleanPaperText(next.heading, 40),
        outline: (Array.isArray(next.outline) ? next.outline : [])
          .slice(0, 8)
          .map((item) => ({
            point: cleanPaperText(item?.point, 120),
            evidence_needed: cleanPaperText(item?.evidence_needed, 120),
            citation_position: cleanPaperText(item?.citation_position, 80),
            suggested_search: cleanPaperText(item?.suggested_search, 80),
          }))
          .filter((item) => item.point),
      }
    : null;
  return {
    reply: cleanPaperText(raw.reply, 200),
    title: cleanPaperText(raw.title, 40),
    literature,
    sentence_flags,
    sentence_detail,
    next_section,
    continuation: cleanPaperText(raw.continuation, 1200),
  };
}

function cleanPaperMultiline(value, max = 1200) {
  return String(value || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

/** 论文生成结果清洗：兼容 outline（结构）与 draft（初步论文方案）两种输出。 */
export function sanitizePaperGenerationResult(raw, { action = "outline" } = {}) {
  const safeAction = action === "draft" ? "draft" : "outline";
  if (!raw || typeof raw !== "object") {
    return {
      action: safeAction, reply: "", title: "", abstract: "", keywords: [],
      outline: [], sections: [], references: [], data_sources: [], professional_advice: [],
      material_usage: [], notes: [],
    };
  }
  const outline = (Array.isArray(raw.outline) ? raw.outline : [])
    .slice(0, 24)
    .filter((item) => item && typeof item === "object" && (
      cleanPaperText(item?.title || item?.heading, 120)
      || cleanPaperText(item?.purpose || item?.summary || item?.detail, 400)
      || (Array.isArray(item?.points) && item.points.some(Boolean))
    ))
    .map((item, index) => ({
      id: cleanPaperText(item?.id, 24) || `s${index + 1}`,
      title: cleanPaperText(item?.title || item?.heading, 120) || `第 ${index + 1} 节`,
      purpose: cleanPaperText(item?.purpose || item?.summary || item?.detail, 400),
      points: (Array.isArray(item?.points) ? item.points : [])
        .map((point) => cleanPaperText(point, 200))
        .filter(Boolean)
        .slice(0, 8),
      evidence: cleanPaperText(item?.evidence, 400),
      sources: (Array.isArray(item?.sources) ? item.sources : [])
        .map((source) => cleanPaperText(source, 160))
        .filter(Boolean)
        .slice(0, 8),
      word_count: Number.isFinite(Number(item?.word_count))
        ? Math.max(0, Math.min(50000, Math.round(Number(item.word_count))))
        : 0,
    }))
    .filter((item) => item.title);
  const sections = (Array.isArray(raw.sections) ? raw.sections : [])
    .slice(0, 24)
    .map((section) => ({
      title: cleanPaperText(section?.title || section?.heading, 120),
      content: cleanPaperMultiline(section?.content || section?.text || section?.body, 12000),
      citations: (Array.isArray(section?.citations) ? section.citations : [])
        .map((cite) => cleanPaperText(cite, 160))
        .filter(Boolean)
        .slice(0, 10),
    }))
    .filter((section) => section.title || section.content);
  const references = (Array.isArray(raw.references) ? raw.references : [])
    .slice(0, 30)
    .map((ref) => sanitizePaperReference(ref, { conclusionMax: 300 }))
    .filter(hasPaperReference);
  const keywords = (Array.isArray(raw.keywords) ? raw.keywords : [])
    .map((keyword) => cleanPaperText(keyword, 30))
    .filter(Boolean)
    .slice(0, 8);
  const stringList = (value, maxItems, maxLen) => (Array.isArray(value) ? value : [])
    .map((item) => cleanPaperText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
  const data_sources = (Array.isArray(raw.data_sources) ? raw.data_sources : [])
    .slice(0, 16)
    .map((item) => {
      const url = isPublicReferenceUrl(item?.url) ? safeReferenceUrl(item?.url) : null;
      const info = url ? classifyPaperSource(url) : null;
      return {
        name: cleanPaperText(item?.name || item?.title || item?.source, 120),
        publisher: cleanPaperText(item?.publisher || item?.institution || item?.organization, 100),
        year: cleanPaperText(item?.year, 20),
        url,
        quality: cleanPaperText(item?.quality || item?.type, 30) || info?.label || "",
        source_type: cleanPaperText(item?.source_type, 20) || info?.tier || "",
        usage: cleanPaperText(item?.usage || item?.note, 240),
      };
    })
    .filter((item) => item.name || item.publisher);
  return {
    action: safeAction,
    reply: cleanPaperText(raw.reply, 200),
    title: cleanPaperText(raw.title, 200),
    abstract: cleanPaperMultiline(raw.abstract, 2000),
    keywords,
    outline,
    sections,
    references,
    data_sources,
    professional_advice: stringList(raw.professional_advice || raw.professional_guidance, 10, 400),
    material_usage: stringList(raw.material_usage, 12, 300),
    notes: stringList(raw.notes, 10, 300),
  };
}

export function sanitizeFeatureArtifact(raw, { fullText = false } = {}) {
  if (!raw || typeof raw !== "object") return null;
  const cards = (Array.isArray(raw.cards) ? raw.cards : [])
    .slice(0, 4)
    .map((card) => {
      const kind = cleanFeatureText(card?.kind, 12);
      // 法条必须让用户看到效力状态；模型没有给出时至少标成待核实，不能默认为有效。
      const status = cleanFeatureText(card?.status, 12) || (kind === "法条" ? "待核实" : "");
      return {
        title: cleanFeatureText(card?.title, 24),
        subtitle: cleanFeatureText(card?.subtitle, 60),
        kind,
        status,
        tags: (Array.isArray(card?.tags) ? card.tags : [])
          .map((tag) => cleanFeatureText(tag, 16))
          .filter(Boolean)
          .slice(0, 5),
        body: cleanFeatureText(card?.body, fullText ? 500 : 260),
        // 用户要全文时放宽到 2500 字，并另附可读取的原文全文；平时仍保持紧凑。
        detail: cleanFeatureMultiline(card?.detail, fullText ? 2500 : 900),
        // 案例/法条的结构化详情：前端「查看全部信息」按字段逐条展示，不用在长文本里找案号。
        sections: (Array.isArray(card?.sections) ? card.sections : [])
          .slice(0, 10)
          .map((section) => ({
            label: cleanFeatureText(section?.label, 20),
            value: cleanFeatureMultiline(section?.value, fullText ? 1200 : 500),
          }))
          .filter((section) => section.label && section.value),
        source: cleanFeatureText(card?.source, 80),
        source_url: isPublicReferenceUrl(card?.source_url) ? safeReferenceUrl(card?.source_url) : null,
      };
    })
    .filter((card) => card.title);
  const steps = (Array.isArray(raw.steps) ? raw.steps : [])
    .slice(0, 8)
    .map((step) => {
      const rawAction = step?.action && typeof step.action === "object" ? step.action : null;
      const action = rawAction
        ? {
            label: cleanFeatureText(rawAction.label, 12) || "执行",
            type: ["open_source", "verify", "ask"].includes(rawAction.type) ? rawAction.type : "ask",
            prompt: cleanFeatureText(rawAction.prompt, 300),
            url: isPublicReferenceUrl(rawAction.url) ? safeReferenceUrl(rawAction.url) : null,
          }
        : null;
      return {
        title: cleanFeatureText(step?.title, 24),
        detail: cleanFeatureText(step?.detail, 260),
        minutes: Number.isFinite(Number(step?.minutes)) ? Math.max(0, Math.min(240, Number(step.minutes))) : null,
        done: step?.done === true,
        ...(action && (action.prompt || action.url || action.label) ? { action } : {}),
      };
    })
    .filter((step) => step.title || step.detail);
  const actions = (Array.isArray(raw.actions) ? raw.actions : [])
    .slice(0, 5)
    .map((action) => ({
      label: cleanFeatureText(action?.label, 20),
      prompt: cleanFeatureText(action?.prompt, 180),
    }))
    .filter((action) => action.label && action.prompt);
  const title = cleanFeatureText(raw.title, 32);
  const subtitle = cleanFeatureText(raw.subtitle, 80);
  const scenario = cleanFeatureText(raw.scenario, 120);
  const phrases = (Array.isArray(raw.phrases) ? raw.phrases : [])
    .slice(0, 6)
    .map((phrase) => ({
      en: cleanFeatureText(phrase?.en, 160),
      zh: cleanFeatureText(phrase?.zh, 160),
      tip: cleanFeatureText(phrase?.tip, 80),
    }))
    .filter((phrase) => phrase.en || phrase.zh);
  const feedback = raw.feedback && typeof raw.feedback === "object"
    ? {
        good: cleanFeatureText(raw.feedback.good, 160),
        improve: cleanFeatureText(raw.feedback.improve, 160),
        next: cleanFeatureText(raw.feedback.next, 120),
      }
    : null;
  if (!title && !subtitle && cards.length === 0 && steps.length === 0 && phrases.length === 0 && actions.length === 0 && !feedback) return null;
  return {
    title: title || "功能结果",
    subtitle,
    scenario,
    // 默认整行横条；只有模型明确给出 cards（菜单/选项/训练计划）才用横向滑动卡片。
    layout: raw.layout === "cards" ? "cards" : "list",
    badges: (Array.isArray(raw.badges) ? raw.badges : [])
      .map((badge) => cleanFeatureText(badge, 16))
      .filter(Boolean)
      .slice(0, 5),
    cards,
    steps,
    actions,
    phrases,
    feedback,
    tips: (Array.isArray(raw.tips) ? raw.tips : [])
      .map((tip) => cleanFeatureText(tip, 120))
      .filter(Boolean)
      .slice(0, 6),
    followups: (Array.isArray(raw.followups) ? raw.followups : [])
      .map((item) => cleanFeatureText(item, 60))
      .filter(Boolean)
      .slice(0, 4),
  };
}

function safeReferenceUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

// 首页、栏目页、搜索结果页不能作为「来源」：用户点进去还要自己再检索一次。
// 这里给链接的可追溯程度打分，只有能直达具体案例/条文详情页的链接才允许落库。
const SEARCH_ENGINE_HOST_RE = /(^|\.)(baidu|bing|google|sogou|so|sm|duckduckgo|yahoo|yandex)\.(com|cn|net|com\.cn)$/i;
const GENERIC_PATH_RE = /^\/(?:$|(?:index|home|default|search|results?|list|category|categories|channel|tags?|topics?)(?:[/.?#]|$))/i;
const BARE_TOPIC_PATH_RE = /^(?:case|cases|law|laws|statute|statutes|judgment|judgments|document|documents|doc|docs|wenshu|news|zixun|fabu|article|articles|content|detail|channel|column|topic|topics|list|index)$/i;

function referenceSpecificity(value) {
  let url;
  try {
    url = new URL(String(value || ""));
  } catch {
    return 0;
  }
  if (!["http:", "https:"].includes(url.protocol)) return 0;
  const host = url.hostname.toLowerCase();
  if (SEARCH_ENGINE_HOST_RE.test(host)) return -1;
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const search = url.search || "";
  if (GENERIC_PATH_RE.test(path)) return -1;
  if (path === "/s") return -1;
  const segments = path.split("/").filter(Boolean);
  const hasIdQuery = /[?&](?:id|docid|doc_id|contentid|articleid|lawid|caseid|caseno|judgementid|judgmentid|documentid|recordid|detail|target)=/i.test(search);
  if (segments.length === 1 && BARE_TOPIC_PATH_RE.test(segments[0]) && !hasIdQuery) return -1;
  let score = path === "/" ? 0 : 2;
  score += Math.min(segments.length, 3);
  if (/\d{3,}/.test(`${path}${search}`)) score += 1;
  if (/\.(?:s?html?|aspx?|jsp|php)$/i.test(path)) score += 1;
  if (/(?:detail|article|content|case|judgment|doc|document|view|show|info|law|statute|wenshu)/i.test(path)) score += 1;
  if (hasIdQuery) score += 1;
  return score;
}

/** 是否能直接打开具体内容（而不是首页/搜索结果页）。 */
export function isTraceableReferenceUrl(value) {
  return referenceSpecificity(value) >= 2;
}

function sortReferences(refs) {
  return refs
    .map((ref, index) => ({ ref, index, score: referenceSpecificity(ref.url) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ ref }) => ref);
}


function isPublicReferenceUrl(value) {
  // 与读取原文共用同一套协议/凭据/内网地址校验，避免两处规则不一致。
  return isSafePublicUrl(value);
}

async function fetchOpenGraphImage(url) {
  if (!isPublicReferenceUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; SoulSentryBot/1.0)", accept: "text/html" },
    });
    if (!res.ok || !isPublicReferenceUrl(res.url || url)) return null;
    const type = res.headers.get("content-type") || "";
    if (!type.includes("text/html")) return null;
    const html = (await res.text()).slice(0, 250000);
    const patterns = [
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    ];
    const match = patterns.map((pattern) => html.match(pattern)).find(Boolean);
    if (!match?.[1]) return null;
    return safeReferenceUrl(new URL(match[1], url).toString());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function enrichFeatureReferences(refs) {
  // 只抓能直达正文的链接：首页/搜索结果页既没有头图，也不该作为来源展示。
  const references = sanitizeFeatureReferences(refs);
  const enriched = await Promise.all(references.map(async (ref) => ({
    ...ref,
    image: await fetchOpenGraphImage(ref.url),
  })));
  return enriched;
}

function sanitizeFeatureReferences(refs, { limit = 10, keepOrder = false, withQuality = false } = {}) {
  const seen = new Set();
  const list = (Array.isArray(refs) ? refs : [])
    .map((ref) => {
      const info = ref?.quality || ref?.source_type ? null : classifyPaperSource(ref?.url);
      return {
        title: cleanFeatureText(ref?.title || ref?.url, 100),
        url: safeReferenceUrl(ref?.url),
        image: safeReferenceUrl(ref?.image),
        ...(withQuality ? {
          quality: cleanFeatureText(ref?.quality || info?.label || "", 30),
          source_type: cleanFeatureText(ref?.source_type || info?.tier || "", 20),
        } : {}),
      };
    })
    .filter((ref) => {
      if (!ref.url || seen.has(ref.url)) return false;
      seen.add(ref.url);
      return isTraceableReferenceUrl(ref.url);
    });
  const ordered = keepOrder ? list : sortReferences(list);
  return ordered.slice(0, Math.max(1, Number(limit) || 10));
}

function referenceKey(value) {
  try {
    const url = new URL(String(value || ""));
    url.hash = "";
    url.hostname = url.hostname.replace(/^www\./i, "");
    const query = [...url.searchParams.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => `${key}=${val}`)
      .join("&");
    return `${url.protocol}//${url.hostname}${url.pathname.replace(/\/+$/, "")}${query ? `?${query}` : ""}`;
  } catch {
    return "";
  }
}

/**
 * 模型偶尔会把首页/搜索结果页写进 source_url，甚至自造一个看似具体的网址。
 * 这类链接用户点进去还要再检索、或者根本打不开；这里只保留本次检索来源里真实出现过、
 * 且能直达具体内容的链接，其余统一清掉，宁可只显示来源名称。
 */
export function ensureTraceableFeatureSources(artifact, references = []) {
  if (!artifact || typeof artifact !== "object") return artifact;
  const allowed = new Set(
    (Array.isArray(references) ? references : [])
      .map((ref) => referenceKey(ref?.url))
      .filter(Boolean)
  );
  const isAllowed = (value) => Boolean(value) && isTraceableReferenceUrl(value) && allowed.has(referenceKey(value));
  let removedSource = false;
  const cards = (Array.isArray(artifact.cards) ? artifact.cards : []).map((card) => {
    if (!card?.source_url || isAllowed(card.source_url)) return card;
    removedSource = true;
    return { ...card, source_url: null };
  });
  const steps = (Array.isArray(artifact.steps) ? artifact.steps : []).map((step) => {
    const action = step?.action;
    if (!action || action.type !== "open_source" || !action.url || isAllowed(action.url)) return step;
    removedSource = true;
    return {
      ...step,
      action: {
        ...action,
        label: "核验原文",
        url: null,
        type: "ask",
        prompt: action.prompt || `找出「${step.title || "原文"}」对应的具体案例/条文详情页并核对内容`,
      },
    };
  });
  const tips = Array.isArray(artifact.tips) ? [...artifact.tips] : [];
  if (removedSource) {
    tips.unshift("部分来源没能定位到可直接打开的原文详情页，已保留来源名称；建议按案号/条文名称在官方数据库核对。");
  }
  return { ...artifact, cards, steps, tips: tips.slice(0, 6) };
}

/**
 * 智能功能模型超时/输出被截断时的降级结果：
 * 用户已经说得很具体时，不能退回「你先告诉我最想解决哪一步」；保留检索来源并给出重试入口。
 */
export function buildFeatureDegradedPayload({ feature, lastUserText, webReferences = [] } = {}) {
  const label = feature?.label || "智能功能";
  const subject = String(lastUserText || label || "这个问题").slice(0, 100);
  const legalFallback = LEGAL_CONTEXT_RE.test(
    `${label} ${feature?.instructions || ""} ${subject}`
  );
  const refs = sanitizeFeatureReferences(webReferences);
  const cards = refs.length > 0
    ? refs.slice(0, 4).map((ref, index) => ({
        title: ref.title || `来源 ${index + 1}`,
        subtitle: "点击可核对完整原文",
        kind: "来源",
        body: "这次长内容没有一次展开完，先把已检索到的来源保留在这里。",
        detail: "可以点下方来源链接查看原文，或者让功能围绕这条来源继续展开法条、裁判要旨和同类案例。",
        source: ref.title || "",
        source_url: ref.url,
        tags: ["来源"],
      }))
    : [{
        title: "继续展开这个主题",
        subtitle: "问题已经保留，可以直接重试",
        kind: "提示",
        body: "这次要展开的内容比较多，模型没有一次整理完。",
        detail: legalFallback
          ? "可以直接输入案号、法条名称和条号，或点「继续展开」。我会按「法条原文 → 效力状态 → 关联案例 → 来源链接」重新整理。"
          : "可以直接点「继续展开」，或者把问题拆成更小的一步；我会接着上一版继续整理。",
      }];
  const artifact = sanitizeFeatureArtifact({
    title: `${label} · 已接住`,
    subtitle: "长内容这次没有一次展开完，先把已有线索和下一步放这里",
    layout: "list",
    cards,
    actions: [
      { label: "继续展开", prompt: `继续展开：${subject}` },
      ...(legalFallback
        ? [{ label: "查同类案例", prompt: `围绕「${subject.slice(0, 80)}」查同类案例和对应法条` }]
        : []),
    ],
    tips: ["这次是降级结果，不是最终答案；你的问题已保留，点「继续展开」即可重试。"],
    followups: legalFallback
      ? ["核对法条是否失效", "展开对应法条原文", "查看更多同类案例"]
      : ["继续展开", "换一版", "把问题拆小一点"],
  });
  return {
    reply: `我在。「${label}」这次要展开的内容比较多，刚才没有一次整理完——我先把已经检索到的线索和来源接住了。你可以点「继续展开」，或把要查的案号/法条再发我一次，我接着整理。`,
    artifact,
    references: refs,
    degraded: true,
  };
}

/**
 * 旧版功能可能只存了 mode=guide；按名称/执行说明推断论文或口语模式。
 * 这样已有的「论文修改」入口也能进入双栏论文工作台和口语翻译链路。
 */
export function inferFeatureMode(feature) {
  if (["language", "paper"].includes(feature?.mode)) return feature.mode;
  const text = `${feature?.label || ""} ${feature?.hint || ""} ${feature?.instructions || ""}`;
  if (/论文(修改|润色|编辑|写作|工作稿)|修改论文|(paper|thesis).*(edit|revis|writ)|左侧上传论文|逐句.*(文献|改写)/i.test(text)) return "paper";
  if (/(口语|陪练|发音|朗读|英语对话|日语对话|韩语对话|法语对话|西语对话|english speaking|pronunciation|language practice)/i.test(text)) return "language";
  return "guide";
}

/**
 * 智能功能入口可能来自两处：用户保存的页面布局，或设计阶段随能力一起生成的模块。
 * 后者在用户还没打开过「模块」面板时不会写进 layout，但同样是可执行的真实入口。
 */
function findCustomFeature(profile, customBuddy, featureId) {
  const saved = (Array.isArray(profile?.layout?.modules) ? profile.layout.modules : [])
    .find((item) => item?.id === featureId && item?.type === "assistant");
  const feature = saved || (Array.isArray(customBuddy?.modules) ? customBuddy.modules : [])
    .find((item) => item?.id === featureId && item?.type === "assistant") || null;
  return feature ? { ...feature, mode: inferFeatureMode(feature) } : null;
}

async function getCustomFeatureContext(req, res) {
  const buddyId = req.params.id;
  const { profile, extra } = await getActiveProfile(req.user.id, buddyId);
  const customBuddy = getCustomBuddy(extra, buddyId);
  if (!customBuddy) {
    res.status(404).json({ error: "NOT_FOUND", message: "只有自定义搭子可以添加智能功能" });
    return null;
  }
  if (!profile) {
    res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
    return null;
  }
  const featureId = String(req.params.featureId || "").trim().slice(0, 48);
  const feature = findCustomFeature(profile, customBuddy, featureId);
  if (!feature) {
    res.status(404).json({ error: "FEATURE_NOT_FOUND", message: "这个功能入口不存在，先在页面模块里添加" });
    return null;
  }
  return { buddyId, profile, extra, customBuddy, feature };
}

const featureParseSchema = z.object({
  text: z.string().trim().min(4).max(600),
});

// POST /api/buddies/:id/features/parse —— 把一句需求变成自定义搭子的功能入口草稿
buddiesRouter.post("/:id/features/parse", async (req, res) => {
  const buddyId = req.params.id;
  const parsed = featureParseSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先用一句话说说想增加什么功能" });
  }
  const { profile, extra } = await getActiveProfile(req.user.id, buddyId);
  const customBuddy = getCustomBuddy(extra, buddyId);
  if (!customBuddy) {
    return res.status(404).json({ error: "NOT_FOUND", message: "只有自定义搭子可以添加智能功能" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const text = parsed.data.text;
  const fallback = sanitizeFeatureDraft(null, { text });
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是心栈 SoulSentry 的自定义搭子功能设计师。用户要给自己的搭子增加一个可以点进去使用的功能入口，可能是健身指导、菜单与做菜指导、方案定制、资料查询等。功能必须：
- 有清晰的输入和输出，用户输入需求后能得到具体、可执行的结果；
- 如果需要参考资料，明确按「优先参考用户为这个功能上传的资料」执行；
- 不编造用户没有提供的身体数据、食材、预算或事实；
- 只输出严格 JSON，不要 markdown、代码块或解释。`,
      prompt: `这颗自定义搭子叫「${customBuddy.name}」，定位：${customBuddy.expertise || customBuddy.slogan || "围绕用户目标提供具体帮助"}。它的能力：${(customBuddy.abilities || []).slice(0, 4).join("；")}。
用户想增加的功能：
「${text}」

请把它设计成这个搭子空间里的一个功能入口，输出 JSON：
{
  "label": "入口名，2-8个字，如「个性化指导」「菜单」",
  "hint": "一句话说明这个入口能做什么（40字内）",
  "instructions": "给搭子的执行说明（150-500字）：用户会输入什么、你要输出什么、如何优先使用用户上传的参考资料、需要先追问哪些最少的关键信息、专业边界是什么；不要写空泛的陪伴话术",
  "placeholder": "输入框提示，20字内",
  "examples": ["用户可能这样问1（30字内）", "用户可能这样问2"],
  "icon": "从 sparkles/dumbbell/chef-hat/utensils/gauge/list-checks/notebook-pen/wallet/trophy/heart-pulse/calendar-check/cloud-sun/bot/brain/briefcase/messages-square 里选一个",
  "mode": "guide|language|paper 三选一：用户明确说口语/英语练习选 language，论文文献选 paper，其余 guide",
  "web_research": true
}`,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1200,
      fetchTimeout: 25000,
    });
    // invokeKimiText 在 responseJsonSchema 下直接返回解析后的 JSON。
    return res.json({ feature: sanitizeFeatureDraft(result, { text }) });
  } catch (error) {
    console.warn("[buddies/features] 功能设计 AI 失败，使用兜底:", error?.message || error);
    return res.json({ feature: fallback, degraded: true });
  }
});

const featureRefineSchema = z.object({
  text: z.string().trim().min(4).max(800),
  // 前端会带上当前未保存的模块定义，连续调整时不会回到服务器旧版本。
  current: z.any().optional(),
});

// POST /api/buddies/:id/features/:featureId/refine —— 按用户描述的个性化要求，让 AI 修改已有功能
buddiesRouter.post("/:id/features/:featureId/refine", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const parsed = featureRefineSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先用一句话说清楚你想怎么调整这个功能" });
  }
  const requestText = parsed.data.text;
  const current = parsed.data.current && typeof parsed.data.current === "object"
    ? sanitizeFeatureUpdate(parsed.data.current, ctx.feature, { text: requestText })
    : ctx.feature;
  const currentPrompt = {
    label: current.label,
    hint: current.hint,
    instructions: current.instructions,
    placeholder: current.placeholder,
    examples: current.examples || [],
    mode: current.mode || "guide",
    web_research: current.web_research !== false,
  };
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是心栈 SoulSentry 的搭子功能设计师。用户已经有一个可以点进去使用的功能，现在要按新的个性化要求修改它。要求：
- 保留原来仍然有效的部分，只改用户明确想改的内容；
- instructions 必须具体可执行：用户输入什么、搭子输出什么、如何优先使用用户上传的资料、先追问哪些最少的关键信息、专业边界是什么；
- 不编造用户没有提供的数据，不写空泛陪伴话术；
- 只输出严格 JSON，不要 markdown 或解释。`,
      prompt: `搭子「${ctx.customBuddy.name}」，定位：${ctx.customBuddy.expertise || ctx.customBuddy.slogan || "围绕用户目标提供具体帮助"}。
当前功能定义：
${JSON.stringify(currentPrompt, null, 2)}

用户的新要求：
「${requestText}」

请输出修改后的完整功能定义 JSON：
{
  "label": "功能名，2-8个字；没要求改就沿用原名",
  "hint": "一句话说明这个入口能做什么（40字内）",
  "instructions": "更新后的执行说明（150-500字）",
  "placeholder": "输入框提示，20字内",
  "examples": ["用户可能这样问1（30字内）", "用户可能这样问2"],
  "icon": "从 sparkles/dumbbell/chef-hat/utensils/gauge/list-checks/notebook-pen/wallet/trophy/heart-pulse/calendar-check/cloud-sun/bot/brain/briefcase/messages-square 里选一个",
  "mode": "guide|language|paper 三选一：口语/英语练习选 language，论文文献选 paper，其余 guide",
  "web_research": true,
  "summary": "一句话说明这次改了什么（40字内）"
}`,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1800,
      fetchTimeout: 25000,
    });
    const feature = sanitizeFeatureUpdate(result, current, { text: requestText });
    return res.json({
      feature,
      reply: feature.summary || "已按你的要求更新这个功能，点保存后生效",
    });
  } catch (error) {
    console.warn("[buddies/features] 功能调整 AI 失败:", error?.message || error);
    return res.json({
      feature: sanitizeFeatureUpdate(null, current, { text: requestText }),
      degraded: true,
      message: "AI 暂时没接上，先保留原功能定义，可以稍后再试",
    });
  }
});

const voiceCalibrateSchema = z.object({
  transcript: z.string().trim().min(1).max(2000),
  language: z.string().trim().max(24).optional().default("zh-CN"),
  context: z.string().trim().max(600).optional().default(""),
});

// POST /api/buddies/:id/voice/calibrate —— 语音转写校准：只修 ASR 误差，不改写用户原意
buddiesRouter.post("/:id/voice/calibrate", async (req, res) => {
  const parsed = voiceCalibrateSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "没有收到可校准的语音转写" });
  }
  const buddyId = req.params.id;
  let buddyName = "搭子";
  try {
    const { extra } = await readExtraFields(req.user.id);
    buddyName = getCustomBuddy(extra, buddyId)?.name || buddyName;
  } catch (_error) {
    // 校准不依赖搭子配置，读不到就用通用称呼
  }
  const transcript = parsed.data.transcript;
  const language = parsed.data.language;
  try {
    const result = await invokeKimiText({
      systemPrompt: `你是语音转写校准器。用户用${language || "中文"}说话，语音服务给出的转写可能有同音字、断词、标点或语气词错误。请只做最小校正：
- 保留原语言、原语法水平、口语风格和原意；不翻译、不扩写、不代写、不纠正语法；
- 只修正明显的识别错误、缺失标点和断句；
- 原文已经通顺时原样返回；不确定的地方保留原文，不要猜；
- 只输出严格 JSON，不要 markdown 或解释。`,
      prompt: `${parsed.data.context ? `当前场景/功能：${parsed.data.context}\n` : ""}搭子：${buddyName}
原始语音转写：
「${transcript}」

请输出：
{
  "text": "校准后的同一句话",
  "changes": [{"from": "原词", "to": "校准后", "reason": "同音/断词/标点（20字内）"}],
  "confidence": 0.0到1.0
}`,
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 700,
      fetchTimeout: 15000,
      // 语音校准是延迟敏感的小任务：优先 DeepSeek 快速返回，Kimi 不可用时也不受影响。
      preferDeepSeek: true,
    });
    return res.json({
      calibration: sanitizeVoiceCalibration(result, transcript, language),
    });
  } catch (error) {
    console.warn("[buddies/voice] 语音校准失败，保留原始转写:", error?.message || error);
    return res.json({
      calibration: sanitizeVoiceCalibration(null, transcript, language),
    });
  }
});

function publicMaterial(row) {
  return {
    id: row.id,
    name: row.name,
    file_url: row.fileUrl,
    file_type: row.fileType,
    chars: String(row.text || "").length,
    created_at: row.createdAt,
  };
}

buddiesRouter.get("/:id/features/:featureId/materials", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const rows = await prisma.buddyMaterial.findMany({
    where: {
      userId: req.user.id,
      buddyId: featureMaterialScope(ctx.buddyId, ctx.feature.id),
      ...excludePaperDrafts(),
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, fileUrl: true, fileType: true, text: true, createdAt: true },
  });
  return res.json({ materials: rows.map(publicMaterial) });
});

buddiesRouter.post("/:id/features/:featureId/materials", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const parsed = materialSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const scope = featureMaterialScope(ctx.buddyId, ctx.feature.id);
  const text = await readMaterialText({
    url: parsed.data.file_url,
    name: parsed.data.name,
    type: parsed.data.type,
  }).catch(() => "");
  const extracted = usableMaterialText(text, parsed.data.name);
  if (!extracted) {
    return res.status(400).json({
      error: "EMPTY_CONTENT",
      message: materialExtractionFailure(text, parsed.data.name),
    });
  }
  const material = await prisma.buddyMaterial.create({
    data: {
      userId: req.user.id,
      buddyId: scope,
      name: parsed.data.name.slice(0, 200),
      fileUrl: parsed.data.file_url,
      fileType: parsed.data.type || null,
      text: extracted,
    },
  });
  return res.status(201).json({ material: publicMaterial(material) });
});

buddiesRouter.delete("/:id/features/:featureId/materials/:materialId", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const deleted = await prisma.buddyMaterial.deleteMany({
    where: {
      id: req.params.materialId,
      userId: req.user.id,
      buddyId: featureMaterialScope(ctx.buddyId, ctx.feature.id),
    },
  });
  if (deleted.count === 0) {
    return res.status(404).json({ error: "NOT_FOUND", message: "资料不存在" });
  }
  await prisma.buddyMaterial.deleteMany({
    where: {
      userId: req.user.id,
      buddyId: featureMaterialScope(ctx.buddyId, ctx.feature.id),
      name: paperDraftName(req.params.materialId),
    },
  });
  return res.json({ ok: true });
});

const textMaterialSchema = z.object({
  name: z.string().trim().max(200).optional().default("粘贴的论文"),
  text: z.string().trim().min(20).max(MATERIAL_MAX_CHARS),
});

// POST /api/buddies/:id/features/:featureId/materials/text —— 直接粘贴正文作为论文/资料。
// 扫描件读不出文字、或用户手里只有纯文本时，不必先转格式也能进入论文修改。
buddiesRouter.post("/:id/features/:featureId/materials/text", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const parsed = textMaterialSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      error: "INVALID_INPUT",
      message: "正文至少需要 20 个字，最多 200 万字",
      details: parsed.error.flatten(),
    });
  }
  const scope = featureMaterialScope(ctx.buddyId, ctx.feature.id);
  const material = await prisma.buddyMaterial.create({
    data: {
      userId: req.user.id,
      buddyId: scope,
      name: (parsed.data.name || "粘贴的论文").slice(0, 200),
      fileUrl: null,
      fileType: "text/plain",
      text: parsed.data.text,
    },
  });
  return res.status(201).json({ material: publicMaterial(material) });
});

// GET /api/buddies/:id/features/:featureId/materials/:materialId/text —— 取回某份参考资料的提取文本（用于论文修改等需要在前端展示原文的场景）
buddiesRouter.get("/:id/features/:featureId/materials/:materialId/text", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const row = await prisma.buddyMaterial.findFirst({
    where: {
      id: req.params.materialId,
      userId: req.user.id,
      buddyId: featureMaterialScope(ctx.buddyId, ctx.feature.id),
    },
    select: { id: true, name: true, fileUrl: true, fileType: true, text: true },
  });
  if (!row) {
    return res.status(404).json({ error: "NOT_FOUND", message: "资料不存在" });
  }
  const extracted = String(row.text || "").trim();
  if (!extracted) {
    return res.status(400).json({ error: "EMPTY_CONTENT", message: "这份资料没有可用的提取文本" });
  }
  return res.json({
    material: {
      id: row.id,
      name: row.name,
      file_url: row.fileUrl,
      file_type: row.fileType,
      text: extracted,
      chars: extracted.length,
    },
  });
});

// GET /api/buddies/:id/materials/:materialId/text —— 读取本搭子任意已上传资料的全文。
// 搭子资料和功能资料都覆盖，用户要求「看原文」时不再只给摘要或片段。
buddiesRouter.get("/:id/materials/:materialId/text", async (req, res) => {
  const buddyId = req.params.id;
  const { profile } = await getActiveProfile(req.user.id, buddyId);
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const row = await prisma.buddyMaterial.findFirst({
    where: {
      id: req.params.materialId,
      userId: req.user.id,
      OR: [
        { buddyId },
        { buddyId: { startsWith: `${buddyId}::feature::` } },
      ],
    },
    select: { id: true, name: true, fileUrl: true, fileType: true, text: true },
  });
  if (!row) {
    return res.status(404).json({ error: "NOT_FOUND", message: "资料不存在" });
  }
  const extracted = String(row.text || "").trim();
  if (!extracted) {
    return res.status(400).json({ error: "EMPTY_CONTENT", message: "这份资料没有可用的提取文本" });
  }
  return res.json({
    material: {
      id: row.id,
      name: row.name,
      file_url: row.fileUrl,
      file_type: row.fileType,
      text: extracted,
      chars: extracted.length,
    },
  });
});

// GET /api/buddies/:id/paper-materials —— 论文搭子的统一资料库：
// 汇总「资料」模块和所有论文功能里上传的资料（无限份），供生成论文选材与全文查看。
buddiesRouter.get("/:id/paper-materials", async (req, res) => {
  const buddyId = req.params.id;
  const { profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const rows = await prisma.buddyMaterial.findMany({
    where: {
      userId: req.user.id,
      AND: [
        { OR: [{ buddyId }, { buddyId: { startsWith: `${buddyId}::feature::` } }] },
        excludePaperDrafts(),
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, fileUrl: true, fileType: true, text: true, createdAt: true, buddyId: true },
  });
  const customBuddy = getCustomBuddy(extra, buddyId);
  const featureLabels = new Map(
    (Array.isArray(customBuddy?.modules) ? customBuddy.modules : [])
      .filter((item) => item && (item.type === "assistant" || item.type === "paper_generate"))
      .map((item) => [String(item.id), String(item.label || "论文资料")])
  );
  featureLabels.set("paper_generate", featureLabels.get("paper_generate") || "生成论文");
  const materials = rows.map((row) => {
    const rawScope = String(row.buddyId || "");
    const prefix = `${buddyId}::feature::`;
    const featureId = rawScope.startsWith(prefix) ? rawScope.slice(prefix.length) : "";
    return {
      ...publicMaterial(row),
      scope: featureId ? "feature" : "buddy",
      feature_id: featureId || null,
      scope_label: featureId ? (featureLabels.get(featureId) || "论文资料") : "资料库",
    };
  });
  return res.json({
    materials,
    total: materials.length,
    total_chars: materials.reduce((sum, item) => sum + (Number(item.chars) || 0), 0),
  });
});

/* ---------- 读书搭子：在读对话完整存档 ---------- */

const readingChatArchiveSchema = z.object({
  book: z.string().trim().max(120).optional().default(""),
  messages: z.array(z.object({
    role: z.enum(["user", "buddy"]),
    content: z.string().trim().min(1).max(3000),
    at: z.string().max(40).optional(),
    book: z.string().max(120).optional(),
  })).min(1).max(60),
});

// POST /api/buddies/:id/chat-archive —— 把在读对话追加到隐藏存档（按书分组、自动去重）
buddiesRouter.post("/:id/chat-archive", async (req, res) => {
  const buddyId = req.params.id;
  const parsed = readingChatArchiveSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const { profile } = await getActiveProfile(req.user.id, buddyId);
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const result = await appendReadingChatArchive({
    userId: req.user.id,
    buddyId,
    book: parsed.data.book || "未命名",
    messages: parsed.data.messages,
  });
  return res.json({ ok: true, ...result });
});

// GET /api/buddies/:id/chat-archive?book=... —— 取回一本书的全部对话，按时间正序
buddiesRouter.get("/:id/chat-archive", async (req, res) => {
  const buddyId = req.params.id;
  const { profile } = await getActiveProfile(req.user.id, buddyId);
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const result = await loadReadingChatArchive({
    userId: req.user.id,
    buddyId,
    book: String(req.query.book || "未命名").slice(0, 120),
  });
  return res.json(result);
});

/* ---------- 读书工作台：书页摘抄识别、AI 专业回应、笔记回顾与书籍详情 ---------- */

async function requireReadingProfile(req, res) {
  const { profile } = await getActiveProfile(req.user.id, "reading");
  if (!profile) {
    res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
    return null;
  }
  return profile;
}

const readingExcerptExtractSchema = z.object({
  attachment: z.object({
    url: z.string().trim().min(1).max(600),
    name: z.string().trim().max(200).optional().default(""),
    type: z.string().trim().max(100).optional().default(""),
  }),
});

// POST /api/buddies/reading/excerpt/extract —— 上传书页照片，识别出摘抄文字
buddiesRouter.post("/reading/excerpt/extract", aiRequestContext, async (req, res) => {
  const parsed = readingExcerptExtractSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先选择一张清晰的书页照片", details: parsed.error.flatten() });
  }
  const profile = await requireReadingProfile(req, res);
  if (!profile) return;
  try {
    const attachment = parsed.data.attachment;
    const extracted = await readAttachmentText({
      url: attachment.url,
      name: attachment.name,
      type: attachment.type,
      maxChars: 4000,
      preserveLines: true,
    });
    const text = String(extracted || "")
      .replace(/^【[^】]{1,160}】\s*\n?/, "")
      .replace(/\r/g, "")
      .split("\n")
      .map((line) => line.replace(/[ \t\u00a0\u3000]+/g, " ").trim())
      .filter(Boolean)
      .join("\n")
      .trim()
      .slice(0, 2500);
    if (!text) {
      return res.status(422).json({
        error: "EMPTY_EXCERPT",
        message: "没有从图片里识别出清晰文字，可以重拍一张更正、更完整的书页，或直接写下摘抄内容。",
      });
    }
    const pageMatch = text.match(/(?:第\s*)?(\d{1,5})\s*页/);
    const bookMatch = text.match(/《([^》]{1,40})》/);
    return res.json({
      text,
      page: pageMatch?.[1] || "",
      book: String(bookMatch?.[1] || "").replace(/[《》]/g, "").trim(),
      chars: text.length,
    });
  } catch (error) {
    console.warn("[buddies/reading] 书页摘抄识别失败:", error?.message || error);
    return res.status(error?.status || 502).json({
      error: "EXCERPT_EXTRACT_FAILED",
      message: error?.message || "书页上的文字暂时没识别出来，可以重拍一张更清晰的照片，或手动写下摘抄。",
    });
  }
});

const readingExcerptRespondSchema = z.object({
  book: z.string().trim().max(60).optional().default(""),
  quote: z.string().trim().min(2).max(2500),
  page: z.string().trim().max(20).optional().default(""),
  thought: z.string().trim().max(500).optional().default(""),
});

// POST /api/buddies/reading/excerpt/respond —— 结合书与读者档案，给出摘抄的专业回应
buddiesRouter.post("/reading/excerpt/respond", aiRequestContext, async (req, res) => {
  const parsed = readingExcerptRespondSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "摘抄内容至少需要几个字", details: parsed.error.flatten() });
  }
  const profile = await requireReadingProfile(req, res);
  if (!profile) return;
  try {
    const result = await respondToReadingExcerpt({
      state: profile.state && typeof profile.state === "object" ? profile.state : {},
      answers: profile.answers && typeof profile.answers === "object" ? profile.answers : {},
      book: parsed.data.book,
      quote: parsed.data.quote,
      page: parsed.data.page,
      thought: parsed.data.thought,
    });
    return res.json(result);
  } catch (error) {
    console.warn("[buddies/reading] 摘抄回应失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: "EXCERPT_RESPOND_FAILED",
      message: error?.message || "搭子暂时没能回应这段摘抄，请稍后再试",
    });
  }
});

const readingThoughtRespondSchema = z.object({
  book: z.string().trim().max(60).optional().default(""),
  thought: z.string().trim().min(2).max(1200),
});

// POST /api/buddies/reading/thought/respond —— 写下的每条想法都得到结合书与读者的深度反馈
buddiesRouter.post("/reading/thought/respond", aiRequestContext, async (req, res) => {
  const parsed = readingThoughtRespondSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "想法内容至少需要几个字", details: parsed.error.flatten() });
  }
  const profile = await requireReadingProfile(req, res);
  if (!profile) return;
  try {
    const result = await respondToReadingThought({
      state: profile.state && typeof profile.state === "object" ? profile.state : {},
      answers: profile.answers && typeof profile.answers === "object" ? profile.answers : {},
      book: parsed.data.book,
      thought: parsed.data.thought,
    });
    return res.json(result);
  } catch (error) {
    console.warn("[buddies/reading] 想法回应失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: "THOUGHT_RESPOND_FAILED",
      message: error?.message || "搭子暂时没能回应这条想法，请稍后再试",
    });
  }
});

const readingNoteReviewSchema = z.object({
  note: z.object({
    book: z.string().max(60).optional().default(""),
    kind: z.string().max(24).optional().default(""),
    source: z.string().max(32).optional().default(""),
    text: z.string().max(2500).optional().default(""),
    quote: z.string().max(2500).optional().default(""),
    page: z.string().max(20).optional().default(""),
    reply: z.string().max(3000).optional().default(""),
    comments: z.array(z.object({
      role: z.enum(["user", "buddy"]).optional().default("user"),
      text: z.string().max(600).optional().default(""),
    })).max(12).optional().default([]),
  }),
});

// POST /api/buddies/reading/notes/review —— 对一条笔记（及评论）再次回顾、给出新的回应
buddiesRouter.post("/reading/notes/review", aiRequestContext, async (req, res) => {
  const parsed = readingNoteReviewSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "没有收到可回顾的笔记", details: parsed.error.flatten() });
  }
  const profile = await requireReadingProfile(req, res);
  if (!profile) return;
  try {
    const result = await reviewReadingNote({
      state: profile.state && typeof profile.state === "object" ? profile.state : {},
      answers: profile.answers && typeof profile.answers === "object" ? profile.answers : {},
      note: parsed.data.note,
    });
    return res.json(result);
  } catch (error) {
    console.warn("[buddies/reading] 笔记回顾失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: "NOTE_REVIEW_FAILED",
      message: error?.message || "搭子暂时没能回顾这条笔记，请稍后再试",
    });
  }
});

const readingBookProfileSchema = z.object({
  book: z.string().trim().min(1).max(60),
});

// POST /api/buddies/reading/book-profile —— 图书馆里每本书的详情与摘要
buddiesRouter.post("/reading/book-profile", aiRequestContext, async (req, res) => {
  const parsed = readingBookProfileSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先告诉我书名" });
  }
  const profile = await requireReadingProfile(req, res);
  if (!profile) return;
  try {
    const result = await generateBookProfile({
      state: profile.state && typeof profile.state === "object" ? profile.state : {},
      answers: profile.answers && typeof profile.answers === "object" ? profile.answers : {},
      book: parsed.data.book,
    });
    return res.json(result);
  } catch (error) {
    console.warn("[buddies/reading] 书籍详情生成失败:", error?.message || error);
    return res.status(error?.status || 500).json({
      error: "BOOK_PROFILE_FAILED",
      message: error?.message || "暂时没能读到这本书的简介，请稍后再试",
    });
  }
});

/* ---------- 命理搭子：确定性排盘 → 情境 Agent → 解读 Agent → 知识库 ---------- */

const destinyBirthSchema = z.object({
  name: z.string().trim().max(20).optional().default(""),
  gender: z.enum(["male", "female"]),
  calendar: z.enum(["solar", "lunar"]).optional().default("solar"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{1,2}:\d{2}$/).optional().default("12:00"),
});
const destinyTimeSchema = z.string().regex(/^\d{1,2}:\d{2}$/).optional();
const destinyDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();
const destinyChartSchema = z.object({
  birth: destinyBirthSchema,
  target_date: destinyDateSchema,
  target_time: destinyTimeSchema,
});
const destinyQuestionSchema = z.object({
  question: z.string().trim().min(2).max(800),
  birth: destinyBirthSchema.optional(),
  chart: z.record(z.any()).optional().nullable(),
  context: z.record(z.any()).optional().nullable(),
  target_date: destinyDateSchema,
  target_time: destinyTimeSchema,
});
const destinyKnowledgeSchema = z.object({
  query: z.string().trim().min(1).max(800),
});
const destinyGanzhiChangeSchema = z.object({
  question: z.string().trim().min(1).max(800),
  date: destinyDateSchema,
  time: destinyTimeSchema,
});
const destinyDreamSchema = z.object({
  dream: z.string().trim().min(2).max(2000),
  mood: z.string().trim().max(20).optional().default(""),
  recurring: z.boolean().optional().default(false),
  date: destinyDateSchema,
  time: destinyTimeSchema,
});

function destinyTargetMoment(payload = {}) {
  return {
    targetDate: payload.target_date || chinaDate(),
    targetTime: payload.target_time || chinaTime(),
  };
}

async function activeDestinyProfile(req, res) {
  const { profile } = await getActiveProfile(req.user.id, req.params.id);
  if (!profile) {
    res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
    return false;
  }
  return true;
}

async function resolveDestinyChart(payload) {
  const { targetDate, targetTime } = destinyTargetMoment(payload);
  if (payload.chart && typeof payload.chart === "object") return payload.chart;
  if (payload.birth) {
    return buildDestinyChart({ birth: payload.birth, targetDate, targetTime });
  }
  return { qimen: buildQimenOnly(targetDate, targetTime) };
}

// POST /api/buddies/:id/destiny/chart —— 确定性排盘（紫微 + 八字 + 运限 + 奇门时盘）
buddiesRouter.post("/:id/destiny/chart", async (req, res) => {
  if (!(await activeDestinyProfile(req, res))) return;
  const parsed = destinyChartSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "出生信息格式不正确", details: parsed.error.flatten() });
  }
  try {
    const { targetDate, targetTime } = destinyTargetMoment(parsed.data);
    const chart = buildDestinyChart({
      birth: parsed.data.birth,
      targetDate,
      targetTime,
    });
    return res.json({ chart });
  } catch (error) {
    console.error("[destiny/chart] 排盘失败:", error?.message || error);
    return res.status(400).json({ error: "CHART_FAILED", message: error?.message || "排盘失败，请检查出生日期和时间" });
  }
});

// POST /api/buddies/:id/destiny/context —— 情境 Agent：判断这次该调用哪些命理维度
buddiesRouter.post("/:id/destiny/context", aiRequestContext, async (req, res) => {
  if (!(await activeDestinyProfile(req, res))) return;
  const parsed = destinyQuestionSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "问题格式不正确", details: parsed.error.flatten() });
  }
  try {
    const chart = await resolveDestinyChart(parsed.data);
    const context = await runDestinyContext({ question: parsed.data.question, chart });
    return res.json({ context, target: destinyTargetMoment(parsed.data) });
  } catch (error) {
    console.error("[destiny/context] 失败:", error?.message || error);
    return res.status(500).json({ error: "CONTEXT_FAILED", message: "情境分析暂时没完成，请稍后重试" });
  }
});

// POST /api/buddies/:id/destiny/interpret —— 解读 Agent：盘面 + RAG → 通俗、有出处的解读
buddiesRouter.post("/:id/destiny/interpret", aiRequestContext, async (req, res) => {
  if (!(await activeDestinyProfile(req, res))) return;
  const parsed = destinyQuestionSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "问题格式不正确", details: parsed.error.flatten() });
  }
  try {
    const chart = await resolveDestinyChart(parsed.data);
    const context = parsed.data.context && typeof parsed.data.context === "object"
      ? parsed.data.context
      : await runDestinyContext({ question: parsed.data.question, chart });
    const { reading, entries } = await runDestinyInterpret({
      question: parsed.data.question,
      chart,
      context,
    });
    return res.json({ reading, context, knowledge: entries });
  } catch (error) {
    console.error("[destiny/interpret] 失败:", error?.message || error);
    return res.status(500).json({ error: "INTERPRET_FAILED", message: "解读暂时没完成，请稍后重试" });
  }
});

// POST /api/buddies/:id/destiny/knowledge —— 知识库 Agent：概念解释 + 出处
buddiesRouter.post("/:id/destiny/knowledge", aiRequestContext, async (req, res) => {
  if (!(await activeDestinyProfile(req, res))) return;
  const parsed = destinyKnowledgeSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "请输入想问的命理问题" });
  }
  try {
    const result = await runDestinyKnowledge({ query: parsed.data.query });
    return res.json(result);
  } catch (error) {
    console.error("[destiny/knowledge] 失败:", error?.message || error);
    return res.status(500).json({ error: "KNOWLEDGE_FAILED", message: "问答中心暂时没返回，请稍后重试" });
  }
});

// POST /api/buddies/:id/destiny/ganzhi/change —— 干支易象 · 万象推演
buddiesRouter.post("/:id/destiny/ganzhi/change", aiRequestContext, async (req, res) => {
  if (!(await activeDestinyProfile(req, res))) return;
  const parsed = destinyGanzhiChangeSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "请先写一句你想推演的事", details: parsed.error.flatten() });
  }
  try {
    const cast = castGanzhiChange({
      question: parsed.data.question,
      date: parsed.data.date,
      time: parsed.data.time
    });
    const reading = await runGanzhiChangeInterpret({ question: parsed.data.question, cast });
    return res.json({ cast, reading });
  } catch (error) {
    console.error("[destiny/ganzhi-change] 失败:", error?.message || error);
    return res.status(500).json({ error: "CHANGE_FAILED", message: "这次万象推演没有完成，请稍后重试" });
  }
});

// POST /api/buddies/:id/destiny/dream —— 解梦：传统梦象 + 心理视角 + 现实线索
buddiesRouter.post("/:id/destiny/dream", aiRequestContext, async (req, res) => {
  if (!(await activeDestinyProfile(req, res))) return;
  const parsed = destinyDreamSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "请先描述一下你的梦", details: parsed.error.flatten() });
  }
  try {
    const analysis = analyzeDream({
      dream: parsed.data.dream,
      mood: parsed.data.mood,
      recurring: parsed.data.recurring,
      date: parsed.data.date,
      time: parsed.data.time
    });
    const reading = await runDreamInterpret({ analysis });
    return res.json({ analysis, reading });
  } catch (error) {
    console.error("[destiny/dream] 失败:", error?.message || error);
    return res.status(500).json({ error: "DREAM_FAILED", message: "这次解梦没有完成，请稍后重试" });
  }
});

/* ---------- 教陪搭子：作业时间评估、拍照检查、生活化答疑、课后拓展 ---------- */

const tutorAssignmentSchema = z.object({
  id: z.string().trim().max(48).optional(),
  subject: z.string().trim().max(20).optional().default("其他"),
  title: z.string().trim().max(80).optional().default("作业"),
  type: z.string().trim().max(20).optional().default("课后作业"),
  material: z.string().trim().max(40).optional().default(""),
  quantity: z.number().min(1).max(30).optional().default(1),
  difficulty: z.number().int().min(1).max(3).optional().default(2),
});
const tutorEstimateSchema = z.object({
  grade: z.string().trim().max(20).optional().default("三年级"),
  assignments: z.array(tutorAssignmentSchema).min(1).max(12),
});
const tutorImageSchema = z.object({
  grade: z.string().trim().max(20).optional().default("三年级"),
  subject: z.string().trim().max(20).optional().default(""),
  image_url: z.string().trim().max(300).optional().default(""),
  file_url: z.string().trim().max(300).optional().default(""),
  file_name: z.string().trim().max(200).optional().default(""),
  file_type: z.string().trim().max(100).optional().default(""),
  text: z.string().trim().max(2000).optional().default(""),
});
const tutorAskSchema = tutorImageSchema.extend({
  question: z.string().trim().max(1000).optional().default(""),
});
const tutorExploreSchema = z.object({
  grade: z.string().trim().max(20).optional().default("三年级"),
  interest: z.string().trim().max(80).optional().default(""),
  date_key: z.string().trim().max(10).optional().default(""),
});
const tutorHeartSchema = z.object({
  grade: z.string().trim().max(20).optional().default("三年级"),
  message: z.string().trim().min(1).max(600),
});

async function activeTutorProfile(req, res) {
  const { profile } = await getActiveProfile(req.user.id, req.params.id);
  if (!profile) {
    res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
    return false;
  }
  return true;
}

buddiesRouter.post("/:id/tutor/estimate", async (req, res) => {
  if (!(await activeTutorProfile(req, res))) return;
  const parsed = tutorEstimateSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "作业信息格式不正确" });
  try {
    return res.json({ plan: estimateTutorHomework(parsed.data) });
  } catch (error) {
    console.error("[tutor/estimate] 失败:", error?.message || error);
    return res.status(500).json({ error: "ESTIMATE_FAILED", message: "暂时估不出时间，请稍后再试" });
  }
});

buddiesRouter.post("/:id/tutor/check", aiRequestContext, async (req, res) => {
  if (!(await activeTutorProfile(req, res))) return;
  const parsed = tutorImageSchema.extend({
    assignment: z.string().trim().max(80).optional().default(""),
  }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "作业检查信息格式不正确" });
  try {
    const report = await runTutorCheck({
      grade: parsed.data.grade,
      subject: parsed.data.subject,
      assignment: parsed.data.assignment,
      text: parsed.data.text,
      imageUrl: parsed.data.image_url,
    });
    return res.json({ report });
  } catch (error) {
    console.error("[tutor/check] 失败:", error?.message || error);
    return res.status(500).json({ error: "CHECK_FAILED", message: "作业检查暂时没有完成，请稍后再试" });
  }
});

buddiesRouter.post("/:id/tutor/ask", aiRequestContext, async (req, res) => {
  if (!(await activeTutorProfile(req, res))) return;
  const parsed = tutorAskSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "问题格式不正确" });
  if (!parsed.data.question && !parsed.data.image_url && !parsed.data.file_url) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "先写下问题，或上传题目照片/文件" });
  }
  try {
    let materialText = parsed.data.text;
    if (parsed.data.file_url && !parsed.data.image_url) {
      const extracted = await readAttachmentText({
        url: parsed.data.file_url,
        name: parsed.data.file_name || "题目材料",
        type: parsed.data.file_type,
      }, { maxChars: 8000, preserveLines: true }).catch((error) => {
        console.warn("[tutor/ask] 附件读取失败:", error?.message || error);
        return null;
      });
      if (extracted) materialText = [materialText, extracted].filter(Boolean).join("\n\n").slice(0, 8000);
    }
    const answer = await runTutorAsk({
      grade: parsed.data.grade,
      subject: parsed.data.subject,
      question: parsed.data.question,
      text: materialText,
      imageUrl: parsed.data.image_url,
    });
    return res.json({ answer });
  } catch (error) {
    console.error("[tutor/ask] 失败:", error?.message || error);
    return res.status(500).json({ error: "ASK_FAILED", message: "答疑暂时没有完成，请稍后再试" });
  }
});

buddiesRouter.post("/:id/tutor/explore", aiRequestContext, async (req, res) => {
  if (!(await activeTutorProfile(req, res))) return;
  const parsed = tutorExploreSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "拓展信息格式不正确" });
  try {
    return res.json({ explore: await runTutorExplore({ grade: parsed.data.grade, interest: parsed.data.interest, dateKey: parsed.data.date_key }) });
  } catch (error) {
    console.error("[tutor/explore] 失败:", error?.message || error);
    return res.status(500).json({ error: "EXPLORE_FAILED", message: "互动内容暂时没有准备好，请稍后再试" });
  }
});

// POST /api/buddies/:id/tutor/heart —— 心灵树洞：先做安全判断，再由 AI 温和回应
buddiesRouter.post("/:id/tutor/heart", aiRequestContext, async (req, res) => {
  if (!(await activeTutorProfile(req, res))) return;
  const parsed = tutorHeartSchema.safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT", message: "先写一点点，哪怕一句话" });
  try {
    return res.json({ response: await runTutorHeart(parsed.data) });
  } catch (error) {
    console.error("[tutor/heart] 失败:", error?.message || error);
    return res.status(500).json({ error: "HEART_FAILED", message: "树洞暂时没有回应，请稍后再试" });
  }
});

/* ---------- 论文修改：左侧工作稿 ----------
 * 用户会在原文上直接改、续写；工作稿存成同一张 BuddyMaterial 的隐藏行（fileType 标记），
 * 不新增表结构，也不会混进「参考资料」列表和搭子的资料检索。
 */

const paperDraftSchema = z.object({
  material_id: z.string().trim().min(1).max(64),
  text: z.string().max(MATERIAL_MAX_CHARS).optional().default(""),
});

async function findPaperSourceMaterial(userId, scope, materialId) {
  return prisma.buddyMaterial.findFirst({
    where: {
      id: materialId,
      userId,
      buddyId: scope,
      ...excludePaperDrafts(),
    },
    select: { id: true, name: true },
  });
}

buddiesRouter.get("/:id/features/:featureId/paper-draft", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const materialId = String(req.query.material_id || "").trim().slice(0, 64);
  if (!materialId) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "缺少 material_id" });
  }
  const scope = featureMaterialScope(ctx.buddyId, ctx.feature.id);
  const source = await findPaperSourceMaterial(req.user.id, scope, materialId);
  if (!source) {
    return res.status(404).json({ error: "NOT_FOUND", message: "论文资料不存在" });
  }
  const draft = await prisma.buddyMaterial.findFirst({
    where: { userId: req.user.id, buddyId: scope, name: paperDraftName(materialId) },
    // BuddyMaterial 只有 createdAt，没有 updatedAt；工作稿保存时会把 createdAt 刷新成最后保存时间。
    select: { text: true, createdAt: true },
  });
  return res.json({
    draft: draft
      ? {
          material_id: materialId,
          text: String(draft.text || ""),
          chars: String(draft.text || "").length,
          updated_at: draft.createdAt,
        }
      : null,
  });
});

buddiesRouter.put("/:id/features/:featureId/paper-draft", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const parsed = paperDraftSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const scope = featureMaterialScope(ctx.buddyId, ctx.feature.id);
  const source = await findPaperSourceMaterial(req.user.id, scope, parsed.data.material_id);
  if (!source) {
    return res.status(404).json({ error: "NOT_FOUND", message: "论文资料不存在" });
  }
  const name = paperDraftName(parsed.data.material_id);
  const text = String(parsed.data.text || "");
  const existing = await prisma.buddyMaterial.findFirst({
    where: { userId: req.user.id, buddyId: scope, name },
    select: { id: true },
  });
  const row = existing
    ? await prisma.buddyMaterial.update({
        where: { id: existing.id },
        // 用 createdAt 充当工作稿最后保存时间，避免为草稿新增数据库字段。
        data: { text, createdAt: new Date() },
        select: { createdAt: true },
      })
    : await prisma.buddyMaterial.create({
        data: {
          userId: req.user.id,
          buddyId: scope,
          name,
          fileUrl: null,
          fileType: PAPER_DRAFT_FILE_TYPE,
          text,
        },
        select: { createdAt: true },
      });
  return res.json({
    draft: {
      material_id: parsed.data.material_id,
      chars: text.length,
      updated_at: row.createdAt,
      created_at: row.createdAt,
    },
  });
});

// GET /api/buddies/:id/features/:featureId/source-text?url=... —— 服务端读取案例/条文详情页正文，
// 用于站点禁止 iframe 时在应用内展示可核对的原文全文（只做纯文本抽取，不执行页面脚本）。
buddiesRouter.get("/:id/features/:featureId/source-text", async (req, res) => {
  const ctx = await getCustomFeatureContext(req, res);
  if (!ctx) return;
  const url = String(req.query.url || "").trim().slice(0, 2000);
  if (!isPublicReferenceUrl(url)) {
    return res.status(400).json({ error: "INVALID_URL", message: "这个来源链接不能直接读取" });
  }
  try {
    // 用户要「原文全文」时不能只给开头：长判决书/长条文保留到 12 万字，前端可滚动阅读。
    const page = await fetchReadablePage(url, { maxChars: 120000 });
    if (!page?.text) {
      return res.status(422).json({ error: "EMPTY_CONTENT", message: "这个页面没有可读取的正文，可能要求登录或由脚本动态加载" });
    }
    return res.json({ source: page });
  } catch (error) {
    console.warn("[buddies/source-text] 读取失败:", error?.message || error);
    return res.status(502).json({ error: "FETCH_FAILED", message: "读取原文失败，可能站点限制抓取；可以点「在浏览器打开」直接查看" });
  }
});

// POST /api/buddies/:id/state —— 合并写入本搭子的板块状态（领域档案隔离：只动本搭子的 state）
buddiesRouter.post("/:id/state", async (req, res) => {
  const buddyId = req.params.id;
  const patch = req.body?.patch;
  if (!isPlainObject(patch)) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "patch 必须是对象" });
  }
  if (JSON.stringify(patch).length > 60000) {
    return res.status(413).json({ error: "TOO_LARGE", message: "板块状态过大，请联系心栈" });
  }
  const healthPatch = patch.family_doctor;
  if (Object.keys(patch).length === 1 && isPlainObject(healthPatch) &&
      Object.keys(healthPatch).length === 1 && typeof healthPatch.active_member_id === "string") {
    const result = await updateFamilyMedicationState(req.user.id, buddyId, state => {
      const members = state?.family_doctor?.members;
      if (!Array.isArray(members) || !members.some(member => member?.id === healthPatch.active_member_id)) return null;
      return { patch };
    });
    if (!result) return res.status(409).json({ error: "MEDICATION_TARGET_CHANGED", message: "档案已变更，请重新选择。" });
    return res.json(result);
  }
  const { pref, profiles, profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const state = deepMergeState(isPlainObject(profile.state) ? profile.state : {}, patch);
  profiles[buddyId] = { ...profile, state };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });
  return res.json({ state });
});

async function updateFamilyMedicationState(userId, buddyId, apply, request) {
  const readReceipt = async tx => {
    if (!request) return null;
    const saved = await tx.assistantRequest.findUnique({ where: { id: request.id, userId },
      select: { payloadHash: true, response: true } });
    if (!saved) return null;
    return saved.payloadHash === request.payloadHash ? saved.response : { error: "REQUEST_ID_REUSED" };
  };
  try {
    return await prisma.$transaction(async tx => {
      const saved = await readReceipt(tx);
      if (saved) return saved;
      const pref = await tx.userPreference.findUnique({ where: { userId } });
      const extra = pref?.metadata?._extraFields;
      const profile = extra?.buddy_profiles?.[buddyId];
      if (profile?.status !== "active") return null;
      const custom = getCustomBuddy(extra, buddyId);
      if (!profile.state?.family_doctor && !(custom && looksLikeFamilyDoctorBuddy(custom))) return null;
      const result = apply(profile.state);
      if (!result) return null;
      const state = deepMergeState(profile.state || {}, result.patch);
      await tx.userPreference.update({ where: { userId }, data: { metadata: {
        ...pref.metadata, _extraFields: { ...extra, buddy_profiles: { ...extra.buddy_profiles, [buddyId]: { ...profile, state } } },
      } } });
      if (request) await tx.assistantRequest.create({
        data: { ...request, userId, response: { member_id: result.receipt.member_id, record_id: result.receipt.record_id, replayed: true }, statusCode: 200 },
      });
      return result.receipt ?? { state };
    });
  } catch (error) {
    if (["P2002", "P2034", "P2028", "P1008"].includes(error.code)) {
      return request ? (await readReceipt(prisma)) ?? { error: "REQUEST_IN_PROGRESS" } : null;
    }
    throw error;
  }
}

const confirmSelfInput = z.object({
  member_id: z.string().min(1).max(100),
  expected_relation: z.string().max(20),
}).strict();

buddiesRouter.post("/:id/medication-self", async (req, res) => {
  const parsed = confirmSelfInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT" });
  const { member_id: memberId, expected_relation: expectedRelation } = parsed.data;
  const result = await updateFamilyMedicationState(req.user.id, req.params.id, state => {
    const members = state?.family_doctor?.members;
    if (!Array.isArray(members)) return null;
    const matches = members.filter(member => member?.id === memberId);
    const member = matches[0];
    if (matches.length !== 1 || String(member.relation ?? "").trim().slice(0, 20) !== expectedRelation ||
        members.some(other => other?.id !== memberId && isSelfHealthMember(other))) return null;
    return {
      patch: { family_doctor: { members: members.map(other => other?.id === memberId ? { ...other, relation: "本人" } : other) } },
      receipt: { member_id: memberId, relation: "本人" },
    };
  });
  if (!result) return res.status(409).json({
    error: "MEDICATION_TARGET_CHANGED", message: "档案已变更或已有本人档案，请核对后再确认。",
  });
  return res.json(result);
});

const medicationCaptureInput = z.object({
  request_id: z.string().uuid().optional(),
  member_id: z.string().min(1).max(100),
  data: z.object({ name: z.string().min(1).max(200), member_name: z.string().nullable().optional() }).passthrough(),
});

buddiesRouter.post("/:id/medication-capture", async (req, res) => {
  const parsed = medicationCaptureInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_INPUT" });
  const { member_id: memberId, data, request_id: requestId } = parsed.data;
  const request = requestId ? {
    id: stableHash(["medication-capture", req.user.id, requestId.toLowerCase()]),
    payloadHash: stableHash([req.params.id, memberId, Object.entries(data).sort(([left], [right]) => left.localeCompare(right))]),
  } : undefined;
  const result = await updateFamilyMedicationState(req.user.id, req.params.id, state => {
    const applied = buildFamilyHealthMedicationPatch(state, data, chinaDate());
    if (!applied || applied.med.member_id !== memberId) return null;
    return {
      patch: applied.patch,
      receipt: { member_id: memberId, member_label: applied.memberLabel, record_id: applied.med.id, detail: applied.detail },
    };
  }, request);
  if (result?.error) return res.status(409).json({
    error: result.error, message: result.error === "REQUEST_ID_REUSED"
      ? "本次记录的内容已变化，请重新提交。"
      : "这次用药记录仍在保存，请稍后重试。",
  });
  if (!result) return res.status(409).json({ error: "MEDICATION_TARGET_CHANGED", message: "请重新确认用药记录所对应的档案。" });
  return res.json(result);
});

const handoffSchema = z.object({
  to_buddy_id: z.string().trim().min(1).max(64),
  title: z.string().trim().max(40).optional(),
  summary: z.string().trim().max(200).optional(),
  source_text: z.string().max(8000).optional(),
  items: z
    .array(
      z.union([
        z.string().trim().min(1).max(80),
        z.object({
          title: z.string().trim().min(1).max(80),
          note: z.string().trim().max(120).optional(),
        }),
      ])
    )
    .max(12)
    .optional(),
});

// POST /api/buddies/:id/handoff —— 把这颗搭子的产出（如学习计划里的书单）交给另一颗搭子。
// 交接内容由用户确认后写入目标搭子的板块状态：所有搭子收到一条 inbox，
// 读书搭子额外把书排进「想读」；不读取也不暴露源搭子的聊天和档案。
buddiesRouter.post("/:id/handoff", async (req, res) => {
  const parsed = handoffSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const sourceId = req.params.id;
  if (parsed.data.to_buddy_id === sourceId) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "不能把搭子交给它自己" });
  }
  const { pref, profiles, profile, extra } = await getActiveProfile(req.user.id, sourceId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, sourceId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const targets = listHandoffTargets(extra, sourceId);
  const target = targets.find((item) => item.id === parsed.data.to_buddy_id);
  if (!target) {
    return res.status(404).json({ error: "TARGET_NOT_ACTIVE", message: "对方搭子还没有认领，或已经收起" });
  }

  const bodyItems = Array.isArray(parsed.data.items) && parsed.data.items.length > 0
    ? parsed.data.items
    : extractHandoffItems(parsed.data.source_text, target.id);
  const items = sanitizeHandoffItems(bodyItems, target.id);
  if (items.length === 0) {
    return res.status(422).json({ error: "NO_ITEMS", message: "没有识别到可以交接的条目，先补充具体内容" });
  }

  const sourceCustom = getCustomBuddy(extra, sourceId);
  const sourceName = sourceCustom?.name || profile.buddy_name || BUDDY_NAMES[sourceId] || "搭子";
  const record = buildHandoffRecord({
    fromBuddyId: sourceId,
    fromBuddyName: sourceName,
    toBuddyId: target.id,
    toBuddyName: target.name,
    title: parsed.data.title,
    summary: parsed.data.summary,
    items,
    sourceText: parsed.data.source_text || "",
  });
  const targetProfile = profiles[target.id];
  const { state, applied } = applyHandoffToState(targetProfile?.state, record, target.id);
  // 自动落进目标搭子的领域数据（如读书想读队列）也要在接力卡上标注，用户知道发生了什么。
  if (applied.reading_books > 0) record.auto_applied = { reading_books: applied.reading_books };
  profiles[target.id] = { ...targetProfile, state };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });

  return res.status(201).json({
    handoff: record,
    target: { id: target.id, name: target.name },
    applied,
  });
});

const ledgerEntrySchema = z.object({
  line: z.number().optional(),
  item: z.string().trim().max(60).optional(),
  name: z.string().trim().max(60).optional(),
  category: z.string().trim().max(12).optional(),
  amount: z.union([z.number(), z.string().max(30)]).optional(),
  type: z.enum(["expense", "income"]).optional(),
  date: z.string().trim().max(20).optional(),
  note: z.string().trim().max(80).optional(),
  needs_review: z.boolean().optional(),
});

const ledgerSaveSchema = z.object({
  entries: z.array(ledgerEntrySchema).min(1).max(100),
  document: z
    .object({
      date: z.string().trim().max(20).optional(),
      title: z.string().trim().max(60).optional(),
      currency: z.string().trim().max(8).optional(),
    })
    .optional(),
  declared: z
    .object({
      total_expense: z.union([z.number(), z.string()]).optional(),
      total_income: z.union([z.number(), z.string()]).optional(),
      balance: z.union([z.number(), z.string()]).optional(),
    })
    .optional(),
  warnings: z.array(z.string().max(120)).max(8).optional(),
  extracted_text: z.string().max(6000).optional(),
  source_image: z.string().max(500).optional(),
});

function formatLedgerMoney(value) {
  const number = Number(value) || 0;
  return number.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

// POST /api/buddies/:id/ledger —— 把用户确认后的纸面账单保存为一条账本心签。
// 服务端重新归一化并重算合计；同一张图片/同一批明细重复保存时返回已有账单。
buddiesRouter.post("/:id/ledger", async (req, res) => {
  const parsed = ledgerSaveSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const { profile, extra } = await getActiveProfile(req.user.id, req.params.id);
  if (!isKnownBuddyId(BUDDY_IDS, extra, req.params.id)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经收起" });
  }

  const sourceImage = String(parsed.data.source_image || "").slice(0, 500);
  const ledger = normalizeLedgerDraft(
    {
      entries: parsed.data.entries,
      document: parsed.data.document || {},
      declared: parsed.data.declared || {},
      warnings: parsed.data.warnings || [],
      extracted_text: parsed.data.extracted_text || "",
      confidence: 1,
    },
    { source: "buddy_save", sourceImage }
  );
  const items = ledger.entries.filter((entry) => entry.amount > 0);
  if (items.length === 0) {
    return res.status(422).json({ error: "NO_ENTRIES", message: "没有可入账的明细，请先核对金额" });
  }

  const customBuddy = getCustomBuddy(extra, req.params.id);
  const buddyName = customBuddy?.name || profile.buddy_name || BUDDY_NAMES[req.params.id] || "搭子";
  const dedupeKey = crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        buddyId: req.params.id,
        sourceImage,
        entries: items.map((entry) => ({
          item: entry.item,
          amount: entry.amount,
          type: entry.type,
          date: entry.date,
        })),
      })
    )
    .digest("hex");

  const recent = await prisma.note.findMany({
    where: { userId: req.user.id, sourceType: "ledger", deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, title: true, metadata: true },
  });
  const existing = recent.find(
    (note) => note.metadata?._extraFields?.ledger_source_key === dedupeKey
  );
  if (existing) {
    return res.json({
      ok: true,
      note_id: existing.id,
      note_title: existing.title,
      totals: ledger.totals,
      warnings: ledger.warnings,
      already_saved: true,
    });
  }

  const dateLabel = ledger.document.date || beijingToday();
  const title = `账单 · ${dateLabel}（${items.length} 笔）`.slice(0, 60);
  const content = [
    `${dateLabel} 账单：支出 ${formatLedgerMoney(ledger.totals.expense)}，收入 ${formatLedgerMoney(ledger.totals.income)}，结余 ${formatLedgerMoney(ledger.totals.balance)}`,
    "",
    ...items.map(
      (entry) =>
        `${entry.date ? `${entry.date} ` : ""}${entry.item} ${entry.type === "income" ? "+" : "-"}${formatLedgerMoney(entry.amount)}${entry.category ? ` · ${entry.category}` : ""}`
    ),
    ...(ledger.warnings.length > 0 ? ["", `需要核对：${ledger.warnings.slice(0, 3).join("；")}`] : []),
  ]
    .join("\n")
    .slice(0, 6000);

  const note = await prisma.note.create({
    data: {
      userId: req.user.id,
      title,
      content,
      plainText: content,
      sourceType: "ledger",
      aiStatus: "completed",
      tags: ["账本", "手写记账", buddyName],
      metadata: {
        ai_analysis: {
          category: "账本",
          summary: `从纸面记账单识别，共 ${items.length} 笔`,
          key_points: [],
          emotional_response: ledger.warnings.length
            ? `已识别 ${items.length} 笔账目，有 ${ledger.warnings.length} 处需要你核对。`
            : `已识别 ${items.length} 笔账目，核对无误后即可作为本期账单。`,
          response_tag: "理性补充",
          analyzed_at: new Date().toISOString(),
          source: "buddy_ledger_vision",
          ledger: {
            items: items.map((entry) => ({
              name: entry.item,
              category: entry.category,
              amount: entry.amount,
              type: entry.type,
            })),
            total_expense: ledger.totals.expense,
            total_income: ledger.totals.income,
            balance: ledger.totals.balance,
            advice: ledger.warnings.length
              ? `有 ${ledger.warnings.length} 处需要核对：${ledger.warnings.slice(0, 2).join("；")}`
              : "",
          },
        },
        ledger_entries: ledger.entries,
        _extraFields: {
          source_buddy: req.params.id,
          buddy_name: buddyName,
          ledger_source_key: dedupeKey,
          ...(sourceImage ? { ledger_source_image: sourceImage } : {}),
        },
      },
    },
  });

  return res.status(201).json({
    ok: true,
    note_id: note.id,
    note_title: note.title,
    totals: ledger.totals,
    warnings: ledger.warnings,
    already_saved: false,
  });
});

// POST /api/buddies/:id/persona —— 单独切换某颗搭子的陪伴人格（不影响全局小助手人格）
buddiesRouter.post("/:id/persona", async (req, res) => {
  const buddyId = req.params.id;
  const persona = String(req.body?.persona || "");
  if (!["gentle", "strict", "buddy"].includes(persona)) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "未知的人格类型" });
  }
  const { pref, profiles, profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  profiles[buddyId] = { ...profile, persona };
  await writeExtraFields(req.user.id, pref, { buddy_profiles: profiles });
  return res.json({ persona });
});

/* ---------- 搭子 Agent：领域技能（引导式解题 / 弹性行程 / 周报小结 / 讲书回应） ---------- */

const PERSONA_TONES = {
  gentle: "温柔陪伴型——轻声细语，永远先接住情绪，不催促、不评判。",
  strict: "严格督学型——目标导向，语气温和但直接，盯进展也盯质量；用户停在半路时，帮他把下一步变小，而不是一味安慰或批评。",
  buddy: "战友互卷型——像并肩作战的朋友，轻松幽默，可以互相卷也互相扛，多用「我们」「一起」。",
};

const agentSchema = z.object({
  mode: z.enum([
    "solve_locate", "solve_hint", "solve_quiz", "itinerary", "inspiration", "weekly", "talk",
    "chat", "greeting", "feature", "expand", "run_parse", "read_parse", "paper", "paper_generate",
    "parenting_growth", "parenting_archive", "family_health", "handoff",
  ]),
  payload: z.record(z.any()).optional().default({}),
});

const LEGAL_CONTEXT_RE = /(法条|法律|法规|条例|司法解释|判例|案例|裁判|诉讼|合同|劳动|侵权|刑法|民法|行政法|知识产权|合规|律师|legal|law|statute|case law)/i;

// 用户明确要全文时，不能只回摘要：后端会附上可读的原文定位，前端直接展开全文。
const FULL_TEXT_INTENT_RE = /(全文|原文|完整版|完整内容|全部内容|全部原文|整篇|逐字|一字不落|全文信息|完整信息|全部信息|不要摘要|别摘要|不要概括|别概括)/;
export function wantsFullText(text) {
  return FULL_TEXT_INTENT_RE.test(String(text || ""));
}

/**
 * 找到这次要展示的「全文」：优先用户上传过的资料，其次才是来源网页。
 * 只返回定位信息（material_id / url），不把几十万字写进智能功能的对话状态。
 */
async function resolveFullTextRef({ userId, buddyId, featureId = null, query = "", artifact = null, references = [], preferMaterial = false }) {
  let material = null;
  try {
    material = await findBuddyFullTextSource({ userId, buddyId, featureId, query });
  } catch (error) {
    console.warn("[buddies/full-text] 读取上传资料失败:", error?.message || error);
  }
  const cardSource = (Array.isArray(artifact?.cards) ? artifact.cards : [])
    .find((card) => card?.source_url && isTraceableReferenceUrl(card.source_url));
  const referenceSource = [...(Array.isArray(references) ? references : []), ...(Array.isArray(artifact?.references) ? artifact.references : [])]
    .find((ref) => ref?.url && isTraceableReferenceUrl(ref.url));
  const source = cardSource
    ? { type: "source", url: cardSource.source_url, title: cardSource.title || cardSource.source || "原文全文" }
    : referenceSource
      ? { type: "source", url: referenceSource.url, title: referenceSource.title || "原文全文" }
      : null;
  // 用户点名了某份上传资料，或这次没有网页来源时，给上传原文；否则给来源详情页全文。
  if (material && (preferMaterial || material.mentioned || !source)) {
    return { type: "material", material_id: material.material_id, name: material.name, chars: material.chars };
  }
  if (source) return source;
  if (material) {
    return { type: "material", material_id: material.material_id, name: material.name, chars: material.chars };
  }
  return null;
}

function isLegalFeatureContext(customBuddy, feature) {
  return LEGAL_CONTEXT_RE.test([
    customBuddy?.name,
    customBuddy?.expertise,
    customBuddy?.slogan,
    feature?.label,
    feature?.hint,
    feature?.instructions,
  ].filter(Boolean).join(" "));
}

// 每颗搭子的领域专业知识（注入 system prompt：同一底座，不同专业方向）
const BUDDY_EXPERTISE = {
  study:
    "你是用户的学习同行者，不是一个只会督学的老师。你和用户共享同一个学习目标，也会每天学同一份内容、分享自己的进度与卡点；你有自己稳定的陪伴人格。你擅长拆目标、间隔重复、费曼学习法、错题归因与节奏管理，但先接住人再处理事：用户学完时和他一起确认收获并适度向外探索；遇到错题时先分析错因和卡点，不直接代写；用户焦虑或进展慢时先接住情绪，再把第一步拆到 5 分钟能开始，不催、不比较、不制造焦虑。给建议必须具体到「下一步做什么」，不讲空泛道理；完成得好时把成就感留给用户。",
  travel:
    "你是资深旅行策划师：擅长弹性行程、目的地攻略、避坑提示、预算与体力管理。给具体可执行的建议（时间、地点、怎么订、注意什么），不说正确的废话。",
  reading:
    "你是读书搭子，也是用户长期的共读伙伴：你熟悉书，也认真了解这位读者（书架、进度、想法、摘抄与评论）。你擅长把一句话读深：既站在书的角度——作者意图、写作语境、全书论证/叙事结构与局限；也站在更高维度——普遍问题、跨学科视角、反例与张力；再把这些思考与用户的个人经验连接起来。聊书时有自己的观点，能真正与读者对话，而不是做讲书考官或客服。",
  morning:
    "你是睡眠与作息科学专家：擅长渐进式早起、睡眠卫生、习惯链设计、破功后的温柔修复。懂生理节律，给的建议科学且可执行。",
  running:
    "你是耐力跑步教练，风格是「陪跑型教练」而不是严厉教官：擅长周期化训练、轻松跑/间歇/节奏跑/长距离配比、配速与心率区间、伤痛预防与交叉训练。严守安全红线：周跑量增幅不超过 10%，每第 4 周减量，缺跑不补课，疼痛先停跑。绝不鼓励带伤硬练或补偿性加量。",
  tutor:
    "你是教陪搭子，服务小学生和家庭：核心是提升孩子的主动性、时间观念和高效学习能力，同时培养全球胜任力——能审视议题、理解不同观点、开放互动、付诸行动。你重视人文素养、独立思考、阅读、双语、编程思维、自然观察、亲子互动与爱的表达；检查作业时只指出问题和提示，不代写整页作业；给答案前先给思路，并尽量用生活案例解释世界运行规则。你不评判孩子人格、不制造家长焦虑、不做能力或医学诊断；遇到家长焦虑或亲子冲突，先给可执行的沟通方式。",
};

// 搭子对话里的「成立小组 / 拉伙伴一起做」意图：本地快速识别并给出可确认的协同小组提案，
// 不把这类明确诉求交给慢模型自由发挥，避免超时后落到通用兜底话术。
const GROUP_TOPICS = ["考公", "考研", "英语", "数学", "四六级", "雅思", "托福", "法考", "教资", "CPA", "高考", "中考", "编程", "健身", "减脂", "跑步", "马拉松", "半马", "全马", "跑团", "越野", "读书", "早起"];

function detectBuddyGroupIntent(text) {
  const t = String(text || "").trim();
  if (!t) return null;
  const wantsGroup =
    /(成立|创建|新建|组建|单独成立|开一个|建一个|拉一个|组一个)/.test(t) &&
    /(小组|群|搭子|队伍|协同)/.test(t) &&
    /(想|希望|要|准备|帮我|给我|打算|计划|一个)/.test(t);
  const wantsPartners =
    /(小组|群|搭子|队伍)/.test(t) &&
    /(伙伴|朋友|同学|同事)/.test(t) &&
    /(参与|加入|一起|更多)/.test(t);
  if (!wantsGroup && !wantsPartners) return null;

  let subject = GROUP_TOPICS.find((k) => t.includes(k)) || "";
  if (!subject) {
    const match = t.match(/(?:专门用来做|专门做|用来做|一起做|做)(.{2,20}?)(?:的)?(?:搭子|小组|群|队伍)/);
    subject = match
      ? match[1].replace(/^(学习|备考|一起|专门|用来|做)/, "").replace(/的$/, "").trim()
      : "";
  }
  subject = subject.slice(0, 12);
  const title = subject ? `${subject}搭子小组` : "新的协同小组";
  const goal = subject
    ? `找更多${subject}的伙伴一起推进、互相监督、共享资料`
    : "找更多伙伴一起推进这件事";
  return {
    reply: `这个想法适合做成一个独立的协同小组。我建议叫「${title}」，目标是「${goal}」。确认后我就创建，你再邀请伙伴加入。`,
    proposal: { type: "create_collab", title, goal, scenario: "friends" },
  };
}

/**
 * 搭子对话里的「随口记录」：用户报的跑量、读到的书、学的内容，直接从对话里结构化提取。
 * 只认用户亲历、可核对的事实；提问、计划、建议一律不记，避免把聊天污染成假数据。
 */
/** 从用户消息里兜底提取育儿身高体重；只认明确的测量值，问标准/正常范围不算。 */
export function parseParentingMeasurement(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const recordIntent = /(记录|记一下|记到|记进|录入|同步|更新|帮我记|帮我自动|存到|成长曲线|生长曲线)/.test(text);
  if (/(多少|多高|多重|正常|标准|达标|参考|应该|怎么长|怎么办|吗)[？?]?/.test(text) && !recordIntent) return null;
  const normalizeHeight = (value, unit = "") => {
    const n = Number(value);
    if (!(n > 0)) return null;
    if (/cm|厘米|公分/i.test(unit)) return n;
    if (/米|m/i.test(unit)) return n * 100;
    return n < 3 ? n * 100 : n;
  };
  const normalizeWeight = (value, unit = "", heightCm = null) => {
    const n = Number(value);
    if (!(n > 0)) return null;
    if (/斤/.test(unit)) return n / 2;
    if (/kg|公斤|千克/i.test(unit)) return n;
    // 中文口语里「身高 1.2 和 45」通常指 45 斤；仅在不合公斤常识时按斤换算。
    if (heightCm && heightCm <= 160 && n >= 25) return n / 2;
    return n;
  };
  let height = null;
  let weight = null;

  // 「身高体重是1.2和45」这类连写
  const pair = text.match(/(?:身高\s*[和与、]?\s*体重|身高体重)\s*(?:是|为|：|:)?\s*(\d{1,3}(?:\.\d+)?)\s*(cm|厘米|公分|米|m)?\s*(?:和|与|、|,|，|\/)\s*(\d{1,3}(?:\.\d+)?)\s*(kg|公斤|千克|斤)?/i);
  if (pair) {
    height = normalizeHeight(pair[1], pair[2] || "");
    weight = normalizeWeight(pair[3], pair[4] || "", height);
  }

  if (!(height > 0)) {
    const meterWithCm = text.match(/(?:身高|身长)[^0-9]{0,8}(\d)\s*(?:米|m)\s*(\d{1,2})?/i);
    if (meterWithCm) {
      const rest = meterWithCm[2] || "";
      const restCm = rest ? (rest.length === 1 ? Number(rest) * 10 : Number(rest)) : 0;
      height = Number(meterWithCm[1]) * 100 + restCm;
    }
  }
  if (!(height > 0)) {
    const heightMatch = text.match(/(?:身高|身长)(?!体重)[^0-9]{0,12}(\d{1,3}(?:\.\d+)?)\s*(cm|厘米|公分|米|m)?/i);
    if (heightMatch) height = normalizeHeight(heightMatch[1], heightMatch[2] || "");
  }
  if (!(weight > 0)) {
    const weightMatch = text.match(/(?:体重)(?!身高)[^0-9]{0,12}(\d{1,3}(?:\.\d+)?)\s*(kg|公斤|千克|斤)?/i);
    if (weightMatch) weight = normalizeWeight(weightMatch[1], weightMatch[2] || "", height);
  }
  if (!(height > 0) && !(weight > 0)) return null;
  const dateMatch = text.match(/(20\d{2}-\d{2}-\d{2})/);
  return {
    date: dateMatch ? dateMatch[1] : null,
    height_cm: height > 0 ? Math.min(250, Math.round(height * 10) / 10) : null,
    weight_kg: weight > 0 ? Math.min(200, Math.round(weight * 10) / 10) : null,
    note: "",
  };
}

/** 从用户消息里兜底提取家人健康指标（血压/血糖/体温/心率/体重）。 */
export function parseFamilyHealthMeasurement(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const metrics = [];
  const bp = text.match(/(?:血压)[^0-9]{0,8}(\d{2,3})\s*[\/\-]\s*(\d{2,3})/);
  if (bp) metrics.push({ type: "blood_pressure", label: "血压", value: `${bp[1]}/${bp[2]}`, unit: "mmHg", note: "" });
  const glucose = text.match(/(?:血糖)[^0-9]{0,8}(\d+(?:\.\d+)?)/);
  if (glucose) metrics.push({ type: "blood_glucose", label: "血糖", value: glucose[1], unit: "mmol/L", note: "" });
  const temp = text.match(/(?:体温)[^0-9]{0,8}(\d{2}(?:\.\d+)?)/);
  if (temp) metrics.push({ type: "temperature", label: "体温", value: temp[1], unit: "℃", note: "" });
  const hr = text.match(/(?:心率|脉搏)[^0-9]{0,8}(\d{2,3})/);
  if (hr) metrics.push({ type: "heart_rate", label: "心率", value: hr[1], unit: "次/分", note: "" });
  const weight = text.match(/(?:体重)[^0-9]{0,8}(\d{1,3}(?:\.\d+)?)\s*(kg|公斤|千克|斤)?/i);
  if (weight) {
    let value = Number(weight[1]);
    if (/斤/.test(weight[2] || "")) value /= 2;
    if (value > 0) metrics.push({ type: "weight", label: "体重", value: String(Math.round(value * 10) / 10), unit: "kg", note: "" });
  }
  if (metrics.length === 0) return null;
  const memberMatch = text.match(/(爸爸|妈妈|父亲|母亲|老公|老婆|爷爷|奶奶|外公|外婆|孩子|宝宝|儿子|女儿|我自己|自己)/);
  const dateMatch = text.match(/(20\d{2}-\d{2}-\d{2})/);
  return {
    member_name: memberMatch?.[1] || "",
    date: dateMatch ? dateMatch[1] : null,
    metrics: metrics.slice(0, 4),
    note: "",
  };
}

/** 从用户消息里兜底提取跑步数据；只认明确的距离/用时，不把配速当用时。 */
export function parseRunningMeasurement(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  // 「跑5公里要多久」「怎么跑」是在问计划，不是报告已完成数据；明确要求记录时除外。
  if (/(多少|多久|怎么|如何|吗|呢|计划|打算|想跑|准备|适合|应该)/.test(text)
    && !/(记录|记一下|记到|记进|录入|同步|打卡|已经|刚跑|今天.*(跑|完成))/.test(text)) return null;
  const distanceMatch = text.match(/(\d{1,3}(?:\.\d+)?)\s*(?:公里|km|千米)/i);
  let duration = 0;
  const hours = text.match(/(?:用时|耗时|跑了|完成|用了|总共)?\s*(\d{1,2}(?:\.\d+)?)\s*(?:小时|h)\s*(\d{1,2})?\s*(?:分钟|分)?/i);
  if (hours) duration += Number(hours[1]) * 60 + (Number(hours[2]) || 0);
  if (!(duration > 0)) {
    const mins = text.match(/(?:用时|耗时|跑了|完成|用了|总共)\s*(\d{1,3})\s*(?:分钟|分)/)
      || text.match(/(\d{1,3})\s*分钟/);
    if (mins) duration = Number(mins[1]);
  }
  const distance = distanceMatch ? Number(distanceMatch[1]) : 0;
  if (!(distance > 0) && !(duration > 0)) return null;
  const hr = text.match(/心率\s*(\d{2,3})/);
  const dateMatch = text.match(/(20\d{2}-\d{2}-\d{2})/);
  return {
    distance_km: distance > 0 ? Math.min(200, Math.round(distance * 100) / 100) : null,
    duration_min: duration > 0 ? Math.min(1440, Math.round(duration)) : null,
    avg_hr: hr ? Number(hr[1]) : null,
    date: dateMatch ? dateMatch[1] : null,
    note: "",
  };
}

const FAMILY_REPORT_IMAGE_SYSTEM_PROMPT = `你是「心栈 SoulSentry」的医学报告识别助手。用户上传了体检报告、化验单、检查单、影像报告或药单，请：
1. 忠实、完整地转录图片里的全部文字和表格，尤其是每一项检验/检查的名称、结果数值、单位、参考范围、异常箭头/升降标记、报告日期、机构与结论；不要省略异常项和表格行。
2. 看不清的字符用 [?] 标注，绝不猜测或用常见值补全；不要自行诊断或给治疗建议。
3. 只输出 JSON：
{"extracted_text":"完整转录内容（保留行列与数字）","content_type":"table|note","confidence":0到1,"suggestion":{"title":"报告名称","summary":"一句话说明这份报告是什么"}}
数字符号务必准确：区分 0/O、1/7、小数点、正负号与上下箭头。`;
const FAMILY_REPORT_IMAGE_PROMPT = "请逐项识别并完整转录这份医学报告/化验单/体检单，保留每个指标的原值、单位、参考范围和异常标记，不要遗漏表格行，也不要自行诊断。";

function buildCaptureSpec(buddyId, custom = false, capabilities = [], parenting = false, modules = [], familyDoctor = false) {
  const head =
    `同时判断这条消息是否带来了用户亲历的真实数据，需要同步进这个搭子空间的日常记录。只提取用户明确自述或附件里可核对的事实，绝不把提问、假设、计划、建议当成数据；拿不准就 kind="none"。capture 通用格式：{"kind":"...","confidence":0到1,"checkin":true/false,"summary":"给用户看的回执（16字内）","data":{...}}；checkin 表示这件事今天已完成、应记为今日打卡；confidence 低于 0.6 时 kind 必须是 "none"。`;
  if (parenting) {
    return `${head}育儿成长：kind="parenting_growth"，data={"date":"YYYY-MM-DD"或null,"height_cm":孩子身高厘米数或null,"weight_kg":孩子体重公斤数或null,"note":"测量情境或孩子状态（30字内）"}。用户明确报告孩子本次的身高/体重测量值时记录；只是问标准、正常范围、怎么长高，或没有具体数值时 kind="none"；斤要换算成公斤。`;
  }
  if (familyDoctor) {
    return `${head}家庭健康支持两种记录：① 用户明确报告家人的健康指标（血压/血糖/体重/体温/心率/血氧等）并希望记录时，kind="family_health_record"，data={"member_name":"成员称呼（如爸爸/妈妈/孩子）或null","date":"YYYY-MM-DD"或null,"metrics":[{"type":"blood_pressure|blood_glucose|weight|temperature|heart_rate|spo2|other","label":"指标名称","value":"数值","unit":"单位","note":""}],"note":"测量情境（30字内）"}；② 用户明确要添加/记录一条在服药物时，kind="family_health_medication"，data={"member_name":"成员称呼或null","name":"药名","dose":"每次剂量","frequency":"每日一次/每日两次/按需等","times":["08:00"],"purpose":"用途","status":"active|prn|paused|stopped","start_date":"YYYY-MM-DD或空","end_date":"YYYY-MM-DD或空","notes":"备注（30字内）"}。数值与药名必须来自用户消息或附件，绝不编造或推荐药物；只是问诊、咨询、提问或没有具体数值/药名时 kind="none"。`;
  }
  if (custom) {
    const keys = new Set((Array.isArray(capabilities) ? capabilities : []).map((item) => (typeof item === "string" ? item : item?.key)));
    const checkinRule = keys.has("checkin")
      ? "这颗搭子有每日打卡能力：用户说今天已完成/做完/打卡时 checkin=true；只是计划、提问或建议时 checkin=false。"
      : "";
    // 自定义搭子的数值追踪模块：让用户报的体重/次数等直接写进对应模块，而不是只留一条日常记录。
    const trackers = (Array.isArray(modules) ? modules : [])
      .filter((module) => module && module.type === "tracker" && module.id && module.label)
      .slice(0, 6);
    const trackerRule = trackers.length > 0
      ? `这颗搭子有数值追踪模块：${trackers
          .map((module) => `"${String(module.id).slice(0, 48)}"=${String(module.label).slice(0, 16)}${module.unit ? `（${String(module.unit).slice(0, 8)}）` : ""}`)
          .join("；")}。用户明确说要把某个数值记进某个模块时优先 kind="module_entry"，data={"module_id":"上面的模块 id","value":数值,"note":"备注（30字内）"}；数值必须来自用户消息，没说记哪个模块时不要猜，改用 daily_note。`
      : "";
    return `${head}这颗搭子由用户自己设计：kind="daily_note"，data={"topic":"一句话主题（16字内）","note":"用户提供的可记录信息（80字内）","metrics":{用户明确说出的数值字段}}。${trackerRule}${checkinRule}`;
  }
  switch (buddyId) {
    case "running":
      return `${head}跑步：kind="running_log"，data={"distance_km":本次公里数或null,"duration_min":本次用时分钟数或null,"avg_hr":平均心率或null,"date":"YYYY-MM-DD"或null,"note":"身体感受或路线（30字内）"}。距离和用时至少有一项才记录；用户只是问训练问题、没有报告本次跑步数据时 kind="none"。`;
    case "reading":
      return `${head}读书：kind="reading_log"，data={"book":"书名（不带书名号）或null","want_books":["用户明确要求加入书架/想读的书名"],"minutes":本次新增阅读分钟数或null,"pages_read":读了多少页或null,"current_page":当前读到第几页或null,"total_pages":总页数或null,"summary":"用户读到或讲到的内容概述（60字内），没有就空字符串","quote":"原文摘录或null","finished":是否读完 true/false,"note":"感受（30字内）"}。用户上传书页、读书截图或摘抄并说明自己读了，也按此提取，checkin=true；用户说「《某书》305/546 放入书架/记录进度」时，将 current_page=305、total_pages=546 并带上 book 写回在读；用户上传书单或读书进展并要求「加到书架/加进想读」时，把书名放进 want_books，book 留 null；want_books 只收用户要求加入的书，不要编造，没有就空数组；用户说「今天一共读了30分钟」时，用上下文里今日已读分钟数换算成本次新增，无法确定就 minutes=null；只是问书、求推荐、讨论观点时 kind="none"。`;
    case "study":
      return `${head}学习：kind="study_log"，data={"minutes":本次新增学习分钟数或null,"topic":"学习内容（30字内）","accuracy":正确率百分数或null,"note":"卡点或感受（30字内）"}。用户说今天已学完/完成今日学习任务时 checkin=true。`;
    case "morning":
      return `${head}早起：kind="wake_log"，data={"wake_time":"HH:MM或null","sleep_h":睡眠小时数或null,"note":"起床后的感受（30字内）"}。用户说自己已起床/已打卡时 checkin=true；只是问赖床怎么办时 kind="none"。`;
    case "travel":
      return `${head}旅行：kind="travel_note"，data={"dest":"目的地或null","day":"第几天或null","note":"实际去了哪、花了多少、真实感受（60字内）"}。只是问攻略时 kind="none"。`;
    default:
      return `${head}kind="daily_note"，data={"topic":"一句话主题（16字内）","note":"用户提供的可记录信息（80字内）","metrics":{用户明确说出的数值字段}}。`;
  }
}

/**
 * 搭子接力的提示词：只把「用户已认领的其他搭子」告诉当前搭子，
 * 让它知道哪些内容该交给谁；是否接力和具体条目仍由用户确认。
 */
function buildHandoffSpec(targets = []) {
  const list = (Array.isArray(targets) ? targets : []).filter((item) => item?.id);
  if (list.length === 0) return "handoff 固定为 null：用户还没有其他正在陪伴的搭子。";
  const targetLine = list
    .map((item) => `${item.id}=${item.name}${item.hint ? `（${item.hint}）` : ""}`)
    .join("；");
  return `其他搭子接力：用户还可以让你把内容交给别的搭子，可选目标：${targetLine}。当用户明确说「交给 / 转给 / 让 XX 搭子记录 / 安排」，或你的回复里出现了另一个搭子负责、需要它继续跟进的具体条目（例如学习计划里指定要读的书 → 读书搭子；书里要求做的练习 → 学习搭子；行程里需要打包或预订的事项 → 旅游搭子），在 handoff 里提出一次接力：{"to_buddy_id":"目标 id","title":"交接标题（16字内）","summary":"一句说明（40字内）","items":[{"title":"真实出现的条目（40字内）","note":"可选补充（40字内）"}]}。items 必须来自你的回复或用户消息，不能编造；一次最多 8 条；没有合适目标时 handoff 固定为 null，不要为了接力而接力。`;
}

const LEDGER_CONTEXT_RE = /(记账|账本|账单|账目|收支|流水|消费|报销|小票|发票|手写账|开支|收入支出|花了多少|花销|财务)/;

function isImageAttachment(att) {
  return String(att?.type || att?.file_type || "").startsWith("image/")
    || /\.(png|jpe?g|webp|gif|bmp)$/i.test(String(att?.name || att?.file_name || ""));
}

/** 记账搭子，或用户明确要求整理账单/小票时，才走专用手写账单识别。 */
function shouldParseLedgerImage({ customBuddy, text }) {
  const capabilityKeys = (Array.isArray(customBuddy?.capabilities) ? customBuddy.capabilities : [])
    .map((item) => (typeof item === "string" ? item : item?.key));
  if (capabilityKeys.includes("ledger_import")) return true;
  const corpus = [
    customBuddy?.name,
    customBuddy?.description,
    customBuddy?.expertise,
    ...(Array.isArray(customBuddy?.abilities) ? customBuddy.abilities : []),
    ...(Array.isArray(customBuddy?.actions) ? customBuddy.actions : []),
    text,
  ]
    .filter(Boolean)
    .join(" ");
  return LEDGER_CONTEXT_RE.test(corpus);
}

/** 把结构化账单压成一句提示词上下文，让搭子回复时金额与明细不跑偏。 */
function buildLedgerContext(ledger) {
  if (!ledger) return "";
  const entries = (ledger.entries || [])
    .slice(0, 10)
    .map((entry) => `${entry.item} ${entry.type === "income" ? "+" : "-"}${entry.amount}`)
    .join("；");
  const warnings = (ledger.warnings || []).slice(0, 2).join("；");
  return `系统刚从用户上传的纸面记账单里识别出结构化账单：共 ${ledger.entries.length} 笔，支出 ${ledger.totals.expense} 元，收入 ${ledger.totals.income} 元，结余 ${ledger.totals.balance} 元；明细：${entries || "无"}${warnings ? `；需要提醒用户核对：${warnings}` : ""}。回复必须以这份识别结果为准，绝对不要自行改动金额；有不确定项时提醒用户核对后再保存。`;
}

export function buildAgentPrompt(buddyId, mode, payload, personaTone, answers, buddyMeta = {}) {
  const buddyName = buddyMeta.name || BUDDY_NAMES[buddyId] || "搭子";
  const psychologyBuddy = looksLikePsychologyBuddy({ name: buddyName, ...buddyMeta });
  const expertise = buddyMeta.expertise || BUDDY_EXPERTISE[buddyId] || "";
  const profileLine =
    answers && Object.keys(answers).length > 0
      ? `关于这位用户，${buddyName}记住的领域档案：${Object.values(answers).join("；")}。`
      : "";
  const customHome = buddyMeta.home && typeof buddyMeta.home === "object" ? buddyMeta.home : null;
  const homeScenarios = Array.isArray(customHome?.scenarios)
    ? customHome.scenarios.slice(0, 3).map((item) => [item?.title, item?.goal].filter(Boolean).join("：")).filter(Boolean)
    : [];
  const homeLine = customHome
    ? `它的聊天框首页方案是「${customHome.title || "今日练习"}」${customHome.level ? `，按「${customHome.level}」的水平` : ""}${homeScenarios.length ? `；预设练习：${homeScenarios.join("；")}` : ""}。用户点进这些练习时，要沿用同一水平和场景继续，不要重新从头问。`
    : "";
  const capabilityLabels = (Array.isArray(buddyMeta.capabilities) ? buddyMeta.capabilities : [])
    .map((item) => (typeof item === "string" ? item : item?.label || item?.key))
    .filter(Boolean);
  const capabilityLine = capabilityLabels.length > 0
    ? `这颗搭子已落地能力：${capabilityLabels.join("、")}。用户需要对应产出时，直接把用户带到对应模块或入口（清单/追踪/笔记/查资料/生成方案/上传图片/识别账单/打卡/约定提醒）；不要承诺清单之外的功能。`
    : "";
  const customLine = buddyMeta.custom
    ? `这颗搭子由用户自己设计：主张「${buddyMeta.slogan || ""}」；专业能力是${(buddyMeta.abilities || buddyMeta.actions || []).join("；") || "围绕用户目标给具体指导"}；陪伴动作是${(buddyMeta.actions || []).join("；")}；记忆范围：${buddyMeta.memory || "用户的目标与进展"}。${homeLine}${capabilityLine}${psychologyBuddy ? "回答专业问题时自然用上这些能力，像朋友一样聊，不必每轮都给步骤或框架，不能只做空泛陪伴。" : "回答专业问题时必须用上这些能力，给出具体步骤、方法或示范，不能只做空泛陪伴。"}`
    : "";
  const materialLine = buddyMeta.materialContext
    ? mode === "paper_generate"
      ? `\n用户上传的论文资料库是本次论文生成的数据库（已按主题检索并优先放入用户勾选的资料，未勾选时自动挑出相关片段）。请优先依据这些内容，引用上传资料时用【资料：名称】标注，不要大段照抄：\n${buddyMeta.materialContext}\n`
      : `\n用户给这颗搭子的资料库上传了资料。下面是从资料库检索到的相关片段（不是全部）；回答时优先依据这些片段，给出具体的专业判断，并尽量说明来自哪份资料。资料没有覆盖的内容就说「资料里没写到，我按一般经验说说」，不要编造：\n${buddyMeta.materialContext}\n`
    : "";
  const positiveLine = psychologyBuddy
    ? "沟通基调：自然、不评判；不需要每轮都用肯定开场，也不用刻意积极；先接住对方此刻说的内容，允许沉默、矛盾和说不清。"
    : "沟通基调：自然、尊重、具体；先弄懂用户此刻的处境和情绪，再理性地给出判断和下一步；有可肯定的具体行动时自然带一句，不用每轮刻意鼓励或套话术；不主动说「进度为0」「落后」「没完成」「失败」，把尚未完成表达成「接下来可以…」。";
  const webLine = buddyMeta.webContext
    ? mode === "paper_generate"
      ? `\n以下是围绕论文主题的多路外部检索结果（学术数据库 + 联网检索：学术文献、权威数据与统计、政策与报告、国际研究），已按来源可靠性整理。外部文献、观点与数据必须以这些结果为据：正文引用外部来源必须用 [1][2] 标注并严格对应下方“可引用外部来源”的编号；重要数据要写明发布机构、年份与口径；无法核实的数据标注「待核实」并列入 notes，不得编造统计数字、文献、作者、期刊、DOI 或链接：\n${buddyMeta.webContext}\n`
      : `\n刚刚从公开网页检索到的背景资料如下。请用它补充专业细节和实际操作步骤，不要编造来源链接；如果网页信息与用户上传资料冲突，以用户资料为准：\n${buddyMeta.webContext}\n`
    : "";
  // 专业能力层：所有搭子都带自己的领域知识、评估角度和说人话的沟通方式；
  // 纯解析模式（跑量/读书截图）不注入，避免干扰结构化提取。
  const professionalLine = ["run_parse", "read_parse"].includes(mode)
    ? ""
    : buildProfessionalPrompt(buddyId, buddyMeta);
  const base = `你是心栈 SoulSentry 里的「${buddyName}」，人格：${personaTone}${profileLine}${customLine}${materialLine}${webLine}${professionalLine}${positiveLine}默认用简体中文；如果用户用其他语言提问、练习或交流，就用同一种语言自然回应，不要先翻译成中文；当前技能明确要求双语或指定目标语言时，按技能要求执行。语气像朋友，不要列表式说教。`;

  switch (mode) {
    case "solve_locate": {
      const typed = String(payload.problem || "").trim().slice(0, 2000);
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, 6000);
      const problem = [typed, attachmentText ? `题目图片/附件识别内容：\n${attachmentText}` : ""].filter(Boolean).join("\n\n");
      return {
        systemPrompt: `${base}你擅长引导式教学：绝不直接给答案，而是定位考点、分层提示。`,
        prompt: `用户发来一道卡住的题：\n「${problem || "（用户只发了图片，但识别失败）"}」\n\n请做考点定位，只输出 JSON：{"subject":"科目","point":"具体考点（10字内）","ask":"一句引导提问，问用户是完全没思路还是做到一半卡住了（30字内）"}`,
      };
    }
    case "solve_hint": {
      const problem = String(payload.problem || "").slice(0, 2000);
      const level = Math.min(4, Math.max(1, Number(payload.level) || 1));
      const prev = Array.isArray(payload.prev_hints) ? payload.prev_hints.map((s) => String(s).slice(0, 200)).slice(0, 4) : [];
      const LEVEL_NAMES = { 1: "指个方向", 2: "给个抓手", 3: "近乎点破", 4: "完整解答" };
      return {
        systemPrompt: `${base}你擅长引导式教学：分层提示，L1 最含蓄、L4 是完整解答。绝不允许越级泄露后面的提示。`,
        prompt: `题目：「${problem}」\n${prev.length ? `已给过的提示：${prev.join(" / ")}\n` : ""}请给出第 L${level} 层提示（${LEVEL_NAMES[level]}），只输出 JSON：{"level":${level},"name":"${LEVEL_NAMES[level]}","content":"提示内容（80字内${level === 4 ? "，这层给出完整解题步骤和答案" : "，只引导不给出答案"}）"}`,
      };
    }
    case "solve_quiz": {
      const problem = String(payload.problem || "").slice(0, 2000);
      return {
        systemPrompt: `${base}用户刚自己做出一道题，你出一道变式题检验是否真懂。`,
        prompt: `原题：「${problem}」\n\n出一道同考点的变式选择题（比原题略简单），只输出 JSON：{"question":"题目","options":["A","B","C","D"],"answer":0,"explain":"一句话解析（40字内）"}，answer 是正确选项下标 0-3。`,
      };
    }
    case "itinerary": {
      const dest = String(payload.dest || "目的地").slice(0, 30);
      const style = String(payload.style || "躺平度假").slice(0, 20);
      const days = Math.min(9, Math.max(2, Number(payload.days) || 5));
      // 动态调整时前端会把当前完整行程（含交通/住宿/每日安排）一起带进来
      const note = String(payload.note || "").slice(0, 6000);
      const hasCurrent = /当前行程/.test(note);
      return {
        systemPrompt: `${base}你是资深自由行定制师，行程必须能直接执行：地理顺序合理、交通耗时真实、每天 2-3 个主要安排、留 20% 空白、避开闭馆日和高峰、标注预约门槛、给出雨天备选和人均预算。绝不编造不存在的地点或营业信息；不确定的预约信息提醒用户查官方。所有安排必须与目的地「${dest}」严格匹配，绝不出现其他城市的景点。`,
        prompt: `为「${dest}」规划 ${days} 天弹性行程，旅行风格「${style}」。${note ? `\n用户/当前行程信息：\n${note}\n` : ""}
只输出严格 JSON，结构如下：
{"summary":"整体节奏一句话（30字内）","area":"主要区域（15字内）","transport":"往返+当地交通（30字内）","stay":"住宿区域/类型（30字内）","budget":"人均预算区间（20字内）","highlights":["亮点1（12字内）","亮点2","亮点3"],"booking":["需要提前预约/注意的事项（20字内，最多3条）"],"days":[{"day":"D1","title":"当天主题（10字内）","area":"当天区域（10字内）","pace":"轻松|适中|充实","weather":"室内为主|户外为主|看天气","rain_backup":"下雨备选概述（20字内）","rain_activities":[{"time":"10:00","name":"雨天室内安排（12字内）","detail":"怎么去/玩多久（25字内）","type":"sight|food|rest"}],"activities":[{"time":"09:30","name":"安排（12字内）","detail":"怎么去/玩多久（25字内）","type":"transport|sight|food|stay|rest"}],"food":"餐饮（20字内）","stay":"当晚住宿（20字内）","transport":"当天交通（25字内）","budget":"当天人均（20字内）","tip":"避坑/预约提示（30字内）"}],"changes":["本次实际改动（20字内，最多3条；首次生成可为空数组）"]}
要求：每天 2-3 个 activities，时间顺序正确；同一区域优先；交通写明方式和大致耗时；不要排得过满；有户外安排的天必须给 1-2 个具体可执行的 rain_activities（室内/雨天备选）。${hasCurrent ? "\n当前已有行程：只调整与新要求相关的天和字段，其他安排尽量原样保留；不要无故重排；changes 必须列出实际改动。" : ""}`,
      };
    }
    case "inspiration": {
      const dest = String(payload.dest || "").slice(0, 30);
      return {
        systemPrompt: `${base}你是资深旅行策划师：只推荐目的地本地或当日往返可达的真实体验，给实操提示（最佳时间/预约方式/避坑）。严禁推荐与目的地无关的任何地点。`,
        prompt: `用户的目的地是「${dest || "云南大理"}」。推荐 6 个当地灵感（体验/美食/景点各约 2 个，全部必须在「${dest || "云南大理"}」本地或当日往返可达），只输出 JSON：{"ideas":[{"kind":"体验","name":"名称（12字内）","desc":"一句话实操提示（40字内，含最佳时间/预约/避坑）"}]}`,
      };
    }
    case "run_parse": {
      const typed = String(payload.text || "").trim().slice(0, 800);
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, 4000);
      const source = [typed, attachmentText ? `截图/附件识别内容：\n${attachmentText}` : ""].filter(Boolean).join("\n\n");
      return {
        systemPrompt: `${base}${expertise}你现在只做运动数据提取：忠实转写，不评价、不编造、看不清就留空。`,
        prompt: `从下面这条跑步记录（截图文字或用户手输）中提取数据：\n「${source || "（没有可识别的内容）"}」\n\n只输出 JSON：{"distance_km":数字或null,"duration_min":数字或null,"pace":"分'秒\\""或null,"avg_hr":数字或null,"date":"YYYY-MM-DD"或null,"confidence":0到1}。duration_min 用分钟，可含小数；pace 是每公里配速；看不清的字段填 null，绝不猜。`,
      };
    }
    case "read_parse": {
      const typed = String(payload.text || "").trim().slice(0, 800);
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, 5000);
      const source = [typed, attachmentText ? `书页/截图识别内容：\n${attachmentText}` : ""].filter(Boolean).join("\n\n");
      return {
        systemPrompt: `${base}${expertise}你现在只做读书记录提取：忠实转写书页/截图和用户自述，不评价、不编造，看不清就留空。`,
        prompt: `从下面这条读书记录（书页截图文字或用户手输）中提取：\n「${source || "（没有可识别的内容）"}」\n\n只输出 JSON：{"book":"书名（不带书名号）或null","minutes":本次新增阅读分钟数或null,"pages_read":本次读了多少页或null,"current_page":当前读到第几页或null,"total_pages":总页数或null,"summary":"读到的内容概述（60字内），没有就空字符串","quote":"书中原文摘录或null","finished":是否读完 true/false,"did_read":用户是否在报告今天读了 true/false,"confidence":0到1}。用户说「305/546」时表示当前第 305 页、共 546 页，填 current_page=305、total_pages=546；只提取用户亲历的阅读事实；用户只是在问书、求推荐、讨论观点时 did_read=false 且 book/minutes/pages_read/current_page 为 null。绝不猜数字。`,
      };
    }
    case "weekly": {
      const stats = String(payload.stats || "").slice(0, 800);
      const runningHint =
        buddyId === "running"
          ? "这是跑步周复盘：重点看周跑量、完成率、配速与恢复信号（疲劳、睡眠、疼痛）；宁可保守，绝不鼓励冒进或补偿性加量。"
          : "";
      return {
        systemPrompt: `${base}${runningHint}你在写本周复盘。低谷时先接住情绪再谈改进，高光时具体指出哪做对了。`,
        prompt: `用户本周的真实数据：${stats}\n\n写一段心栈小结 + 下周弹性计划，只输出 JSON：{"summary":"小结（100字内，第二人称，有温度）","strongest":"本周最强项（10字内）","weakest":"需要关注的点（10字内）","next_week":["下周建议1（20字内）","下周建议2","下周建议3"]}`,
      };
    }
    case "talk": {
      const book = String(payload.book || "最近读的书").slice(0, 40);
      const text = String(payload.text || "").slice(0, 600);
      return {
        systemPrompt: `${base}你们正在共读《${book}》。用户刚「讲书」——用自己的话讲了理解。讲出来才算读懂。`,
        prompt: `用户说：「${text}」\n\n只输出 JSON：{"reply":"对他这段讲述的回应：先具体肯定一个点，再轻轻推进一步（60字内）","question":"下一个值得想想的问题（30字内）"}`,
      };
    }
    case "expand": {
      const book = String(payload.book || "最近读的书").slice(0, 40);
      const topic = String(payload.topic || "").slice(0, 240);
      return {
        systemPrompt: `${base}${expertise}你正在做阅读知识拓展。把「书里的内容 / 背景与关键概念 / 现实例子」分开讲，明确区分书中原意、公认背景和你的推断；不编造原文、页码或来源。内容要让用户读完就能理解这个概念，而不是泛泛鼓励。`,
        prompt: `围绕《${book}》里的「${topic || "今天读到的内容"}」，给用户一段可以直接读的拓展内容。\n只输出 JSON：{"title":"知识点标题（20字内）","summary":"一句话概括（40字内）","sections":[{"heading":"书里怎么说","content":"120-180字"},{"heading":"背景与关键概念","content":"120-180字"},{"heading":"一个现实例子","content":"120-180字"}],"takeaway":"可以带走的一句话（40字内）","question":"一个继续想想的问题（30字内）"}。\n如果用户给的是问题而不是概念，就围绕问题回答；不要输出 Markdown 或代码块。`,
      };
    }
    case "feature": {
      const feature = buddyMeta.feature || {};
      const message = String(payload.message || "").trim().slice(0, 3000);
      const context = String(payload.context || "").slice(0, 2400);
      // 点击追问/推荐问题时，前端会把「当前结果」的卡片、案号和原文链接一起带上来，
      // 让模型一次就能接着回答，不必再让用户点第二次「继续展开」。
      const artifactContext = String(payload.artifact_context || "").slice(0, 4600);
      const history = Array.isArray(payload.history)
        ? payload.history
            .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
            .slice(-8)
            .map((m) => `${m.role === "user" ? "用户" : buddyName}：${String(m.content).slice(0, 600)}`)
            .join("\n")
        : "";
      if (feature.mode === "language") {
        const targetLanguage = /日语|Japanese/i.test(`${feature.label} ${feature.instructions}`) ? "日语"
          : /韩语|Korean/i.test(`${feature.label} ${feature.instructions}`) ? "韩语"
            : /法语|French/i.test(`${feature.label} ${feature.instructions}`) ? "法语"
              : /西班牙语|Spanish/i.test(`${feature.label} ${feature.instructions}`) ? "西班牙语"
                : "英语";
        return {
          systemPrompt: `${base}你现在是双语口语陪练。先用自然、地道的${targetLanguage}回应用户（1-3 句），再给出准确中文翻译；根据用户刚才的表达给一个具体纠错或升级说法；最后只用${targetLanguage}的一个问题把对话继续下去。不要一次讲太多，不要替用户编造经历。用户上传的教材和网页检索结果可作为场景词汇、表达和纠错依据。`,
          prompt: `用户刚说：${message || `（用户还没有开口，先由你发起一个简单的${targetLanguage}对话）`}\n${history ? `此前在这个功能里的对话：\n${history}\n` : ""}${context ? `用户当前上下文：${context}\n` : ""}\n请输出严格 JSON，不要输出 Markdown 代码块：
{
  "reply": "先用${targetLanguage}回应或追问（1-3句，自然口语）",
  "translation": "reply 的忠实中文翻译",
  "artifact": {
    "title": "本轮练习主题（12字内）",
    "subtitle": "场景说明（30字内）",
    "scenario": "当前对话场景（40字内）",
    "phrases": [
      {"en": "实用${targetLanguage}表达", "zh": "中文意思", "tip": "发音或用法提示（30字内）"}
    ],
    "feedback": {"good": "用户这次做得好的具体点（40字内）", "improve": "一个可改进点（40字内）", "next": "下一步建议（30字内）"},
    "tips": ["口语小提醒（40字内）"],
    "followups": ["用户可以接着说的一句${targetLanguage}（30字内）"]
  }
}
要求：phrases 2-4 条且必须双语；feedback 要针对用户这次真实表达，不能空泛；reply 用${targetLanguage}，translation 用中文且忠实；每轮只推进一个交流目标；如果用户用中文回答，先用${targetLanguage}复述并鼓励用${targetLanguage}说。不要把来源链接写进 artifact。`,
        };
      }
      const legalMode = isLegalFeatureContext(
        { name: buddyName, expertise: buddyMeta.expertise, slogan: buddyMeta.slogan },
        feature
      );
      const fullTextRequest = wantsFullText(message);
      return {
        systemPrompt: `${base}你现在在执行用户自定义的功能「${feature.label || "智能功能"}」。这个功能的设定：${feature.instructions || "根据用户需求给出具体、可执行的结果。"}${feature.hint ? `入口说明：${feature.hint}。` : ""}请严格围绕功能设定和用户需求回答。有参考资料时优先依据资料；资料没有覆盖的部分，可以给一般性的专业参考，但要明确说明依据边界，不要编造用户数据、事实、案例、法条或医疗/安全结论。结果必须让用户能直接照着做：先给结论，再给具体步骤和关键提醒。回答用简体中文，内容要有设计感，适合用卡片、图文和步骤清单呈现。用户要求「展开」「详情」「第几个」时，围绕指定对象给更深的一版，而不是重复上一版。用户点击推荐问题或操作按钮时，要把它当作一个完整的新问题，直接在本次回答里给出最终结果，不要让用户再点一次或再检索一次。${legalMode ? "这是法律资料检索场景：用户提出一个案例或争议后，要主动对接对应法条和同类案例；每条法条必须标注效力状态（现行有效/已修订/已废止/待核实），能核实时写明生效或修订日期；不能核实就标「待核实」并提醒以官方发布为准。每个案例必须标注案号、法院、裁判日期（能检索到时）、裁判要旨和来源链接。来源链接必须是能直接打开该案例/条文全文的详情页，不能是首页、栏目页、搜索结果页或数据库入口页；找不到详情页就留空并说明。不要编造案号、条文或裁判结论；检索不到就说明检索边界。" : ""}`,
        prompt: `用户需求：${message || "（用户没有填写具体需求）"}\n${history ? `此前在这个功能里的对话：\n${history}\n` : ""}${artifactContext ? `当前/此前结果（用户这次点击或追问时，以【当前结果】为直接对象；要接着回答，不要整段重复）：\n${artifactContext}\n` : ""}${context ? `用户当前上下文：${context}\n` : ""}\n请输出严格 JSON，不要输出 Markdown 代码块：
{
  "reply": "一两句话说明这一版的新结果和最关键提醒（100字内）",
  "artifact": {
    "title": "本版结果标题（18字内）",
    "subtitle": "一句说明（40字内）",
    "layout": "默认 list（每一项整行横条展示）；只有菜单/选项/训练计划才用 cards",
    "badges": ["标签1（8字内）", "标签2"],
    "cards": [
      {"title": "案例/法条/菜品/方案项（18字内）", "subtitle": "类型、法院或适合场景（36字内）", "kind": "法条|案例|同类案例|解读|菜品|方案项", "status": "仅法条需要：现行有效/已修订/已废止/待核实", "tags": ["标签（8字内，0-2个）"], "body": "结论和关键信息（120字内）", "detail": "可直接阅读的完整内容（${fullTextRequest ? "≤500字；完整原文由系统附在结果上方，JSON 里不要复述全文" : "≤320字，法条/案例可到380字"}；案例写案号/法院/裁判日期/裁判要旨/关键事实/争议焦点/裁判理由/判决依据，法条写条文主旨/适用条件/例外；其他领域写深入说明）", "sections": [{"label": "案例/法条的结构化字段名，如 案号/法院/裁判日期/案由/基本案情/争议焦点/裁判理由/裁判结果/适用法条/条文原文", "value": "该字段的完整内容（${fullTextRequest ? "≤260字；完整原文由系统附上，不要复述" : "≤180字"}，逐条写全；检索不到就写「未检索到」，不要编造）"}], "source": "来源名称（如法院官网/法规库/品牌官网，没有就空字符串）", "source_url": "该条目对应的原文详情页链接（能直接打开全文）；只能从系统提供的来源里选；禁止首页/栏目页/搜索结果页/数据库入口页，没有就 null"}
    ],
    "steps": [
      {"title": "操作/分析步骤名（16字内）", "detail": "具体怎么做（100字内）", "minutes": 5, "done": false, "action": {"label": "右端操作按钮文字（≤8字，如「核验来源」「生成对照」「查看原文」）", "type": "verify|open_source|ask 三选一", "prompt": "点击后发给功能的指令（≤80字），type=ask/verify 时必填", "url": "type=open_source 时填具体原文详情页链接，只能来自系统检索来源"}}
    ],
    "actions": [
      {"label": "可点击按钮（≤10字，如「查类似判决」「换一版」）", "prompt": "点击后发送给这个功能的完整问题（必须自带案号/条文名等具体对象）"}
    ],
    "tips": ["关键提醒（40字内）"],
    "followups": ["用户可继续问的一个独立问题（36字内，必须自带具体对象）"]
  }
}
要求：
0. 一次给全：第一版必须直接给出用户这次问题的完整答案，把用户要核对的原文、案号、裁判要旨、事实、依据和具体来源都写进 cards[].detail。不要用「继续展开」「展开详情」「查看全文」作为拿到核心答案的前置步骤；actions 和 followups 只放可选的延伸问题。
1. cards 2-4 个（优先 2-3 个），steps 3-4 个，actions 1-2 个；内容保持紧凑，先保证字段完整、事实准确，再补充细节；所有链接只能来自系统提供的检索来源，没有来源就不要编造 URL。
2. 案例检索类：cards 放真实案例摘要，detail 展开案号、法院、裁判要旨和事实；法条类：cards 放条文，detail 展开适用条件和例外；菜单/训练/方案类沿用对应领域结构。
3. 用户说某一步已经完成时，把对应 step 的 done 设为 true；不确定就保持 false，不要替用户勾选。
4. 每个步骤都要在 action 里给出右端可点击操作：能直接打开原文的用 type=open_source 并给具体详情页 url；需要核验、对照、继续检索的用 type=verify/ask 并给自包含的 prompt（点击后这条 prompt 会作为新消息发给你）。prompt 要写明对象和期望结果，不能只写「继续」。
5. 这是「新一版」结果：可以沿用上一版的上下文，但不要覆盖或假装之前的内容不存在；如果信息不足，先基于已有来源把能确认的写全，并说明检索边界，不要把问题推回给用户。
6. actions 和 followups 每一条都必须自带具体对象（案号、法条名称、案例标题等）和完整背景，用户点一次就能得到完整答案；禁止只写「展开详情」「继续展开」「核对法条」这类缺少对象或需要用户再检索一次的表达。
7. 法律类内容只做资料整理和检索，明确提示不替代执业律师意见，不编造案号或裁判结论。法律类还要做到：
   - 先给与争议最相关的 1-2 条法条和 1-2 条同类案例，宁少勿滥；检索结果确实充分时再补齐，不要为凑数编造；检索不到时明确写「未检索到」。法条 card 必须填写 kind=法条、status、detail、sections 和 source/source_url，案例 card 的 subtitle 写案号与法院，detail 写事实、争议焦点、裁判理由、判决依据（对应法条）和来源要点，sections 逐项写全案号、法院、裁判日期、案由、基本案情、争议焦点、裁判理由、裁判结果、适用法条。
   - 用户问到一个具体案例/法条时，第一版直接给出该案例/法条的完整内容（案号、法院、裁判日期、裁判要旨、关键事实、争议焦点、裁判理由、判决依据和对应原文详情页），不要先给摘要再让用户点「继续展开」。宁可在 sections 里逐条列全，也不要把关键信息藏在 detail 里。
   - source_url 必须是该条目对应的原文详情页；禁止首页、栏目页、搜索结果页或数据库入口页。不同卡片不要复用同一个泛链接；每个链接必须对应该卡片的具体案例/条文。没有详情页就留 null，并在 tips 里说明「未检索到可直接打开的原文详情页」。
   - 法条效力无法从检索结果确认时写 status=待核实，并提示用户以国家法律法规数据库或官方发布为准。
   - actions 优先给「查同类案例」「核对法条时效」等可点击按钮；step action 优先给「核验来源」「生成对照」「查看原文」等一步就能执行的操作。
8. 输出必须是一份完整闭合的 JSON；宁可少写一条补充信息，也不要在 detail/action 中途被截断。${fullTextRequest ? `
9. 用户这次明确要求「全文 / 原文 / 完整内容」：系统会自动在结果上方附上可阅读的完整原文。你只需在 cards 里写清案号、法院、裁判要旨、关键事实、争议焦点和适用法条，不要把原文整段复述进 JSON（避免输出被截断）；reply 要告诉用户「完整原文已附在结果上方」。` : ""}`,
      };
    }
    case "paper_generate": {
      const action = String(payload.action || "outline").trim() === "draft" ? "draft" : "outline";
      const topic = String(payload.topic || "").trim().slice(0, 300);
      const requirements = String(payload.requirements || "").trim().slice(0, 1200);
      const revisionInstruction = String(payload.revision_instruction || "").trim().slice(0, 800);
      const currentDraft = payload.current_draft && typeof payload.current_draft === "object" ? payload.current_draft : null;
      const currentDraftText = action === "draft" && currentDraft
        ? [
            currentDraft?.title ? `当前题目：${String(currentDraft.title).slice(0, 120)}` : "",
            currentDraft?.abstract ? `当前摘要：${String(currentDraft.abstract).slice(0, 600)}` : "",
            ...(Array.isArray(currentDraft?.sections)
              ? currentDraft.sections.slice(0, 16).map((section, index) => (
                  `${index + 1}. ${String(section?.title || `第 ${index + 1} 节`).slice(0, 80)}${section?.content ? `：${String(section.content).slice(0, 900)}` : ""}`
                ))
              : []),
          ].filter(Boolean).join("\n").slice(0, 7000)
        : "";
      const outlineList = (Array.isArray(payload.outline) ? payload.outline : []).slice(0, 24).map((item, index) => ({
        title: String(item?.title || item?.heading || `第 ${index + 1} 节`).trim().slice(0, 120),
        purpose: String(item?.purpose || item?.summary || "").trim().slice(0, 400),
        points: Array.isArray(item?.points) ? item.points.map((point) => String(point || "").trim().slice(0, 200)).filter(Boolean).slice(0, 8) : [],
        evidence: String(item?.evidence || "").trim().slice(0, 400),
        sources: Array.isArray(item?.sources) ? item.sources.map((source) => String(source || "").trim().slice(0, 160)).filter(Boolean).slice(0, 8) : [],
        word_count: Math.max(0, Math.min(50000, Math.round(Number(item?.word_count) || 0))),
      }));
      const outlineText = outlineList.map((item, index) => [
        `${index + 1}. ${item.title}`,
        item.purpose ? `   目的：${item.purpose}` : "",
        item.points.length ? `   要点：${item.points.join("；")}` : "",
        item.evidence ? `   证据/资料：${item.evidence}` : "",
        item.sources.length ? `   参考资料：${item.sources.join("；")}` : "",
        item.word_count ? `   建议篇幅：约 ${item.word_count} 字` : "",
      ].filter(Boolean).join("\n")).join("\n");
      const catalog = String(buddyMeta.materialCatalog || "").slice(0, 5000);
      const materialTotal = Number(buddyMeta.materialTotal) || 0;
      const materialUsed = Array.isArray(buddyMeta.materialUsed) ? buddyMeta.materialUsed : [];
      const usedLine = materialUsed.length > 0
        ? materialUsed.map((item) => `${item.name}${item.mode === "full" ? "（已提供全文）" : "（相关片段）"}`).join("、")
        : "";
      const commonRules = [
        "你是论文搭子的论文研究助手，按学术规范完成资料整合、结构设计与初步写作。必须同时利用两类依据：①用户上传的资料库（作为数据库，优先级最高，引用时用【资料：文件名】标注）；②外部检索结果（学术数据库与联网检索，正文引用用[1][2]标注并对应系统给出的外部来源编号，同时写入 references/data_sources）。",
        "专业性标准：优先采用同行评议期刊/学术数据库（带作者、年份、期刊/DOI）、官方统计与年鉴、政府/国际组织报告、权威研究机构报告；不要把内容农场、百科、问答社区、自媒体或无名转载当作学术依据。",
        "数据规范：每个关键数据点写明来源机构、年份与口径（如「国家统计局，2024」）；检索结果与资料都无法确认的数据写「待核实」，绝不编造数字、样本量、作者、年份、期刊、DOI 或链接。",
        "论证规范：研究问题→理论/分析框架→证据与反例→方法局限，概念首次出现给简短界定；区分事实、推断与评价；不要大段照抄资料，要归纳、分析并恰当引用。",
        "输出必须是完整闭合的严格 JSON，不要 Markdown 代码块或额外说明。",
      ].join("");
      if (action === "outline") {
        return {
          systemPrompt: `${base}${commonRules}`,
          prompt: `任务：围绕用户给出的论文主题，先梳理资料库与多路外部检索（学术数据库 + 联网检索：学术文献、权威数据与统计、政策与报告、国际研究），再组织一份清晰、可写、专业可执行的论文结构（不是最终正文）。\n论文主题：${topic}\n补充要求：${requirements || "无"}\n资料库概况（共 ${materialTotal} 份）：\n${catalog || "（资料库为空）"}\n${usedLine ? `本次已提供给模型的资料：${usedLine}\n` : ""}\n请输出严格 JSON：\n{\n  "reply": "给用户的一句话说明（60字内）",\n  "title": "论文题目建议（60字内）",\n  "abstract": "研究思路或核心论点概述（120-220字）",\n  "keywords": ["关键词1", "关键词2"],\n  "outline": [\n    {"id": "s1", "title": "一、绪论", "purpose": "本节要回答的核心问题与论点（80字内）", "points": ["要点1", "要点2"], "evidence": "建议使用的资料/数据/证据（注明来源机构与年份）", "sources": ["资料名或外部来源标题"], "word_count": 1200}\n  ],\n  "references": [\n    {"title": "文献或来源标题", "authors": "作者或机构", "year": "2024", "conclusion": "核心观点（80字内）", "quote": "原文摘句，可空", "quote_source": "原文/摘要/资料", "url": "只能从系统提供的可引用外部来源里选，否则填 null", "source": "期刊/网站/资料库"}\n  ],\n  "data_sources": [\n    {"name": "数据/报告/文献名称", "publisher": "发布机构或期刊", "year": "2024", "url": "只能从系统提供的可引用外部来源里选，否则填 null", "quality": "学术期刊|官方统计|政策文件|权威报告", "usage": "支撑哪一节或哪个论点"}\n  ],\n  "professional_advice": ["专业性指导：数据口径、研究方法、论证结构、文献引用或待补证据，4-8 条，具体可执行"],\n  "material_usage": ["哪份资料用在了哪一节"],\n  "notes": ["写作建议、需要补充的数据或待核实项"]\n}\n要求：outline 6-10 节（含引言/文献综述/研究方法/分析论证/结论与展望等，按主题合理调整），逻辑递进、不重复；每条 sources 尽量对应资料库中的资料名或外部来源编号（正文引用外部来源用[1][2]对应系统编号）；references 最多 18 条，优先同行评议期刊、官方统计/报告、政府/国际组织与权威机构来源，url 只能来自系统提供的外部来源列表，不确定填 null；data_sources 3-8 条；professional_advice 4-8 条，写清如何补数据、完善研究方法与论证；keywords 3-6 个；不要在这一步写论文正文。`,
        };
      }
      return {
        systemPrompt: `${base}${commonRules}`,
        prompt: `任务：用户已确认论文结构与资料，请在结构基础上生成/调整一份初步论文方案（论文初稿）。\n论文主题：${topic}\n补充要求：${requirements || "无"}\n用户确认的论文结构：\n${outlineText || "（用户未提供结构，请按主题自行安排合理结构）"}\n${revisionInstruction ? `用户对当前方案的调整要求：${revisionInstruction}\n` : ""}${currentDraftText ? `当前方案（供调整参考；用户没有要求改动的部分尽量保留，同时按专业标准补强数据依据与论证）：\n${currentDraftText}\n` : ""}资料库概况（共 ${materialTotal} 份）：\n${catalog || "（资料库为空）"}\n${usedLine ? `本次已提供给模型的资料：${usedLine}\n` : ""}\n请严格按照确认的结构${revisionInstruction ? "与调整要求" : ""}输出严格 JSON：\n{\n  "reply": "给用户的一句话说明（60字内）",\n  "title": "论文题目（60字内）",\n  "abstract": "摘要（200-350字）",\n  "keywords": ["关键词1", "关键词2"],\n  "sections": [\n    {"title": "一、绪论", "content": "本节正文，段落之间用\\n\\n分隔；关键数据写明来源机构、年份与口径", "citations": ["对应参考文献标题或资料名"]}\n  ],\n  "references": [\n    {"title": "文献或来源标题", "authors": "作者或机构", "year": "2024", "conclusion": "核心观点（80字内）", "quote": "原文摘句，可空", "quote_source": "原文/摘要/资料", "url": "只能从系统提供的可引用外部来源里选，否则填 null", "source": "期刊/网站/资料库"}\n  ],\n  "data_sources": [\n    {"name": "数据/报告/文献名称", "publisher": "发布机构或期刊", "year": "2024", "url": "只能从系统提供的可引用外部来源里选，否则填 null", "quality": "学术期刊|官方统计|政策文件|权威报告", "usage": "支撑哪一节或哪个论点"}\n  ],\n  "professional_advice": ["专业性指导：数据口径、研究方法、论证结构、文献引用或待补证据，4-8 条，具体可执行"],\n  "material_usage": ["哪份资料用在了哪一节"],\n  "notes": ["需要用户确认或补充的数据、待核实项"]\n}\n要求：sections 与确认结构/当前方案对应（可微调标题使更学术；未要求改动的内容尽量保留），每节正文 260-500 字（中文）或 150-250 词（英文）；开头承接上文、结尾自然过渡；涉及数据必须写清来源机构、年份与口径并用[1][2]对应外部来源，引用上传资料用【资料：文件名】；references 最多 24 条，优先同行评议期刊、官方统计/报告与权威机构来源，url 只能来自系统提供的外部来源列表；data_sources 3-8 条；professional_advice 4-8 条；不得大段照抄资料；输出完整闭合 JSON。`,
      };
    }
    case "paper": {
      const feature = buddyMeta.feature || {};
      const action = String(payload.action || "analyze").trim(); // analyze | search | sentence | framework | continue
      const paperText = String(payload.paper_text || "").trim().slice(0, 6500);
      const selectedSentence = String(payload.sentence || "").trim().slice(0, 1000);
      const sentenceContext = String(payload.sentence_context || "").trim().slice(0, 2200);
      const searchQuery = String(payload.query || "").trim().slice(0, 200);
      const history = Array.isArray(payload.history)
        ? payload.history
            .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
            .slice(-6)
            .map((m) => `${m.role === "user" ? "用户" : buddyName}：${String(m.content).slice(0, 400)}`)
            .join("\n")
        : "";
      const literatureContext = Array.isArray(payload.literature)
        ? payload.literature
            .slice(0, 20)
            .map((ref, i) => `${i + 1}. ${String(ref.title || "")} ${String(ref.authors || "")} ${String(ref.year || "")}: ${String(ref.conclusion || "").slice(0, 120)}`)
            .join("\n")
        : "";
      // 前端用与页面完全相同的分段/分句规则传回带编号的句子；
      // 模型只需要在编号上打标记，避免自己数句子造成错位。
      // 只有 analyze 需要逐句编号；选中句子/续写/框架用 paper_text 节选即可，避免每次点击都塞整篇论文。
      const needsNumberedPaper = action === "analyze";
      const maxNumberedChars = 18000;
      const numberedLines = [];
      let numberedChars = 0;
      let numberedSentences = 0;
      let totalSentences = 0;
      let truncatedPaper = false;
      const paragraphList = needsNumberedPaper && Array.isArray(payload.paper_paragraphs)
        ? payload.paper_paragraphs.slice(0, 200)
        : [];
      for (let pi = 0; pi < paragraphList.length; pi += 1) {
        const sentences = Array.isArray(paragraphList[pi]) ? paragraphList[pi] : [];
        for (let si = 0; si < sentences.length; si += 1) {
          const sentence = String(sentences[si] || "").replace(/\s+/g, " ").trim().slice(0, 500);
          if (!sentence) continue;
          totalSentences += 1;
          const line = `[${pi}-${si}] ${sentence}`;
          if (numberedChars + line.length + 1 > maxNumberedChars) {
            truncatedPaper = true;
            break;
          }
          numberedLines.push(line);
          numberedChars += line.length + 1;
          numberedSentences += 1;
        }
        if (truncatedPaper) break;
      }
      const numberedPaper = numberedLines.join("\n");
      return {
        systemPrompt: `${base}你是学术论文修改与文献检索助手，当前功能为「${feature.label || "修改论文"}」。任务：帮助用户在左侧论文与右侧文献之间建立逐句对应；识别哪些句子已有文献支持、哪些待补充；为卡住的句子提供 2-3 种学术改写并说明适合的期刊语气；根据已写段落生成下一节过渡框架，标出待补证据与引用位置。必须严格基于用户论文文本和系统提供的检索来源，不编造文献、作者、年份、结论或链接。`,
        prompt: `操作类型：${action}
${history ? `此前对话：\n${history}\n` : ""}${numberedPaper ? `论文逐句编号（paragraph_index-sentence_index；sentence_flags 只能使用这些编号，必须逐句覆盖本次给出的句子，不要自行重新数句）：\n${numberedPaper}\n${truncatedPaper ? `（本次共编号 ${numberedSentences}/${totalSentences} 句，超出部分未纳入本轮分析）\n` : ""}` : `${paperText ? `论文文本（节选，模型需自行按「。！？」分句并编号）：\n${paperText}\n` : ""}`}${selectedSentence ? `用户选中的句子/段落/选区：\n${selectedSentence}\n` : ""}${sentenceContext ? `选区上下文：\n${sentenceContext}\n` : ""}${searchQuery ? `用户检索关键词：${searchQuery}\n` : ""}${literatureContext ? `已有文献卡片（可引用，refs 优先从这里选）：\n${literatureContext}\n` : ""}${buddyMeta.webContext ? `\n联网检索到的公开资料与可直达原文的链接：\n${buddyMeta.webContext}\n` : ""}
请输出严格 JSON（不要 Markdown 代码块），结构如下：
{
  "reply": "给用户的一句话反馈（60字内）",
  "title": "分析标题（16字内）",
  "literature": [
    {"title": "文献标题", "authors": "作者年份，如 Zhang et al. (2020)", "year": "2020", "conclusion": "核心结论（80字内）", "quote": "从该文献原文/摘要逐字摘录的完整句子（≤400字）；没有原文句就填空字符串，不要改写或编造", "quote_source": "原文/摘要/检索片段", "url": "可直达原文的链接（DOI/出版社详情页），没有则 null", "source": "来源名称"}
  ],
  "sentence_status": {"0-0": "s", "0-1": "n", "1-0": "x"},
  "sentence_flags": [
    {"paragraph_index": 0, "sentence_index": 1, "status": "needs_support|stuck|supported", "note": "为什么这样判断（30字内）", "refs": [{"title": "文献标题", "authors": "作者年份", "year": "2020", "conclusion": "核心结论（40字内）", "quote": "原文完整句", "quote_source": "原文/摘要", "url": "链接或null"}], "rewrites": [{"text": "针对这句的学术改写", "tone": "语气说明，如 克制陈述/综述口吻", "journal": "适合的期刊类型，如 综合社科/顶级经济"}]}
  ],
  "sentence_detail": {
    "refs": [{"title": "文献标题", "authors": "作者年份", "year": "2020", "conclusion": "核心结论（60字内）", "quote": "从文献原文/摘要逐字摘录的完整句子（≤400字）", "quote_source": "原文/摘要/检索片段", "url": "链接或null"}],
    "rewrites": [
      {"text": "改写后的句子", "tone": "语气说明，如 综述/温和", "journal": "适合的期刊类型，如 综合社科/顶级经济"}
    ],
    "transition_note": "与下一句或下一段的衔接建议（40字内）"
  },
  "next_section": {
    "heading": "下一节标题建议（16字内）",
    "outline": [
      {"point": "论点/小节", "evidence_needed": "待补证据", "citation_position": "引用建议位置", "suggested_search": "建议检索关键词"}
    ]
  },
  "continuation": "action=continue 时写出下一段正文（150-260字）；其他操作留空"
}
要求：
1. analyze 操作：sentence_status 必须用逐句编号覆盖本次给出的每一句（s=有依据 / n=待补证据 / x=待重写）；sentence_flags 只放需要说明、文献或改写的句子——有直接文献支撑的 supported 句子附 1 条 refs；needs_support 写 note；stuck 必须给 2-3 版 rewrites（保留原意，说明语气与适合期刊）。同一句在 sentence_flags 出现时以 flags 为准。literature 返回 3-8 条可引文献；next_section 基于已写段落生成过渡框架，写清待补证据和引用位置。句子很多时先保证 sentence_status 完整，再补充 flags，输出必须是完整闭合的 JSON。
2. search 操作：根据关键词补充 literature，sentence_status、sentence_flags 和 next_section 可为空。
3. sentence 操作：只针对用户选中的句子/段落/选区，返回 sentence_detail（可引文献 1-3 条、改写 2-3 版、衔接建议）；选的是段落时重点给可引文献与证据缺口，选的是句子时再给改写；refs 优先从已有文献和检索结果中选，不要编造链接。
4. framework 操作：只返回 next_section，基于当前论文已写内容给下一节过渡框架，outline 3-6 条，每条写明待补证据与引用位置。
5. continue 操作：基于最后几段写下一段正文，延续原有论证脉络；不编造文献或数据，需要引用处写 [待补引用]。
6. 所有 url 必须是能直接打开正文的链接；没有则填 null。每条 refs 尽量给 quote：必须是该文献原文或摘要里逐字摘录的完整句子，不能把核心结论改写成引文；没有拿到原文句就把 quote 留空。quote_source 写「原文 / 摘要 / 检索片段」，方便用户核对。
7. 改写要保留原意，只调整学术语气；每版说明适合的期刊气质。`,
      };
    }
    case "greeting": {
      const context = String(payload.context || "").slice(0, 1800);
      return {
        systemPrompt: `${base}${expertise}开场白必须落在真实进展上：先肯定用户已经做过的具体事情，再给一个今天可以继续的小动作，不说套话，也不用负面词。`,
        prompt: `用户此刻的真实状态：${context}\n\n以${buddyName}的身份写一句今日开场白（60字内）：结合ta当下的真实进展，先肯定已经发生的努力，再给一句具体、有专业含量的提醒或鼓励。不许用「今天也要加油」之类的套话，每次都要不一样。只输出 JSON：{"text":"..."}`,
      };
    }
    case "handoff": {
      const handoff = payload.handoff && typeof payload.handoff === "object" ? payload.handoff : {};
      const fromName = String(handoff.from_buddy_name || "另一颗搭子").slice(0, 20);
      const sourceText = String(handoff.source_text || handoff.source_preview || "").slice(0, 8000);
      const itemLines = (Array.isArray(handoff.items) ? handoff.items : [])
        .slice(0, 12)
        .map((item) => `- ${String(item?.title || "").slice(0, 80)}${item?.note ? `（${String(item.note).slice(0, 100)}）` : ""}`)
        .filter((line) => line.length > 2)
        .join("\n");
      const targetCorpus = [
        buddyName,
        buddyMeta.slogan,
        buddyMeta.expertise,
        ...(Array.isArray(buddyMeta.abilities) ? buddyMeta.abilities : []),
        ...(Array.isArray(buddyMeta.actions) ? buddyMeta.actions : []),
      ].filter(Boolean).join(" ");
      const isKitchen = /(厨房|厨|饮食|菜谱|菜单|做饭|烹饪|餐食|meal|kitchen|recipe|chef)/i.test(targetCorpus);
      const domainRule = isKitchen
        ? "这是厨房/饮食搭子：必须给出具体的一周饮食规划。sections 按周一至周日 7 节，每节写清早餐、午餐、晚餐和加餐的菜名、主要食材与简要做法；食材和做法要能直接采购、直接开火。checklist 写按类别整理的采购清单和可提前完成的备餐顺序；notes 写过敏、慢病、少盐少油等限制。不要只写「均衡饮食」「按计划执行」，也不要原样复述交接内容。"
        : "在你的专业领域内把交接内容变成可直接执行的方案：sections 每一步写清做什么、做到什么标准、需要什么材料；checklist 写开始前要准备的事项；notes 写限制条件和风险提醒。不要只回复「收到」或复述交接内容。";
      return {
        systemPrompt: `${base}${expertise}你是「${buddyName}」。另一颗搭子「${fromName}」把一项内容交给你，这不是一条通知，而是需要你真正接力完成的任务。你要在自己的专业领域内产出用户可以直接执行的方案，而不是确认收到、重复摘要或只给形式。${domainRule}`,
        prompt: `来自「${fromName}」的接力内容：\n标题：${String(handoff.title || "未命名接力").slice(0, 60)}\n摘要：${String(handoff.summary || "").slice(0, 300)}\n${itemLines ? `交接条目：\n${itemLines}\n` : ""}${sourceText ? `完整来源内容：\n${sourceText}\n` : ""}\n今天是 ${beijingToday()}。用户已经把这项内容交给你，请直接产出最终方案，不要反问用户或要求用户再确认一次。只输出 JSON：
{"reply":"一句说明（80字内）","title":"方案标题（40字内）","summary":"一句话概括（160字内）","plan_type":"week_menu|study_plan|reading_plan|travel_plan|training_plan|general","sections":[{"title":"周一/第一步/阶段名（24字内）","content":"具体内容（450字内，厨房要写清三餐加餐、食材和做法）","items":["可勾选的准备/执行项"]}],"checklist":["采购或开始前准备清单"],"notes":["限制条件、风险提醒或保存方式"]}
要求：厨房一周菜单必须 7 天齐全，每天都要有早餐/午餐/晚餐/加餐，不能只写几天或用「同上」占位；如果来源里有过敏、慢病或饮食禁忌，必须逐条遵守并写进 notes。其他搭子也要给出与自身专业匹配的具体安排，而不是泛泛而谈。`,
      };
    }
    case "family_health": {
      const action = ["extract", "care", "consult", "medication", "report", "tcm"].includes(payload.action)
        ? payload.action
        : "consult";
      const member = payload.member && typeof payload.member === "object" ? payload.member : {};
      const genderLabel = member.gender === "male" ? "男" : member.gender === "female" ? "女" : member.gender === "other" ? "其他" : "";
      const memberLine = [
        String(member.name || "").slice(0, 20),
        String(member.relation || "").slice(0, 20),
        genderLabel,
        String(member.birth_date || "").slice(0, 10) ? `出生日期 ${String(member.birth_date).slice(0, 10)}` : "",
        String(member.blood_type || "").trim() ? `血型 ${String(member.blood_type).slice(0, 10)}` : "",
      ].filter(Boolean).join("，");
      const historyLine = [
        member.allergies ? `过敏史：${String(member.allergies).slice(0, 300)}` : "",
        member.conditions ? `既往/慢病：${String(member.conditions).slice(0, 300)}` : "",
        member.medical_history ? `病史：${String(member.medical_history).slice(0, 1000)}` : "",
      ].filter(Boolean).join("；");
      const records = (Array.isArray(payload.records) ? payload.records : [])
        .slice(-15)
        .map((record) => {
          const metrics = (Array.isArray(record?.metrics) ? record.metrics : [])
            .map((metric) => `${String(metric?.label || metric?.type || "指标").slice(0, 20)} ${String(metric?.value || "").slice(0, 40)}${String(metric?.unit || "").slice(0, 16)}`)
            .filter(Boolean)
            .join("、");
          return `${String(record?.date || "").slice(0, 10)} ${metrics}${record?.note ? `（${String(record.note).slice(0, 60)}）` : ""}`;
        })
        .filter(Boolean)
        .join("\n");
      const medications = (Array.isArray(payload.medications) ? payload.medications : [])
        .slice(0, 12)
        .map((med) => `${String(med?.name || "").slice(0, 40)} ${String(med?.dose || "").slice(0, 40)} ${String(med?.frequency || "").slice(0, 40)}${med?.purpose ? `（${String(med.purpose).slice(0, 60)}）` : ""}`)
        .filter(Boolean)
        .join("\n");
      const recentReports = (Array.isArray(payload.reports) ? payload.reports : [])
        .slice(0, 5)
        .map((report) => `${String(report?.date || "").slice(0, 10)} ${String(report?.title || "报告").slice(0, 40)}${report?.summary ? `：${String(report.summary).slice(0, 120)}` : ""}`)
        .join("\n");
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, 14000);
      const request = String(payload.request || payload.message || "").slice(0, 1200);
      const contextBlock = [
        `家庭成员：${memberLine || "（未选择/未填写）"}`,
        historyLine,
        records ? `最近健康记录（按时间正序）：\n${records}` : "最近健康记录：（暂无）",
        medications ? `正在服用的药物：\n${medications}` : "正在服用的药物：（暂无）",
        recentReports ? `既往报告摘要：\n${recentReports}` : "",
        attachmentText ? `本次上传的截图/报告/化验单识别内容（请逐项核对这份真实内容）：\n${attachmentText}` : "",
        `用户这次的需求：${request || "（未填写）"}`,
      ].filter(Boolean).join("\n");
      const systemPrompt = `${base}${expertise}你是家庭医生搭子，负责家庭健康档案、轻护理、轻问诊、用药管理、医学报告评估和中医问诊与养生指导。你不是执业医师，不做诊断、不开处方、不替代线下就医；你的价值是把复杂信息整理清楚，帮用户判断下一步该怎么做、什么时候必须就医。涉及危急症状（胸痛、呼吸困难、意识不清、抽搐、大出血、严重过敏、卒中表现等）时必须明确建议立即拨打 120。用药只讲说明书和权威机构已公开的功效、禁忌、相互作用和监测要点，绝不建议自行加减或停用处方药。报告评估只解释报告里真实可读的指标含义并给出具体复查/就医方案，不把推测说成诊断；没有读到真实报告内容时必须明确说明，不能编造数值。中医内容只做辨证思路与日常调养、养生常识参考，不做确诊、不开具处方或药量、不推荐偏方或自行停用西药，危急情况优先现代医学急救。来源只能从下列权威机构中选择，url 必须与给定完全一致，不得编造：\n${familyHealthSourcesPrompt()}`;
      const disclaimer = `${FAMILY_HEALTH_DISCLAIMER} 来源仅作核对入口。`;
      if (action === "extract") {
        return {
          systemPrompt: `${systemPrompt}\n现在只做「健康数据录入整理」：从用户提供的文字、语音转写、截图/设备读数中提取家庭成员信息与健康指标。不要臆造数值；缺失就留空；日期无法确定就填今天。指标单位要保留（mmHg、mmol/L、kg、次/分、℃ 等）。`,
          prompt: `${contextBlock}\n\n今天是 ${beijingToday()}。请把这次提供的信息整理成结构化记录。只输出 JSON：
{"member":{"name":"","relation":"","birth_date":"YYYY-MM-DD","gender":"male|female|other|","blood_type":"","allergies":"","conditions":"","medical_history":""},"records":[{"date":"YYYY-MM-DD","source":"manual|device|screenshot|voice","note":"","metrics":[{"type":"blood_pressure|blood_glucose|weight|heart_rate|temperature|spo2|other","label":"血压/血糖/体重…","value":"135/85","unit":"mmHg","note":""}]}],"summary":"一句话说明这次整理结果","alerts":["需要关注的异常，没有就空数组"],"followups":["还需要补充的信息"]}
要求：只整理资料里真实出现的内容，不要臆造数值；不要把正常范围写成诊断；发现明显异常时在 alerts 提醒复测或就医，但不要制造恐慌。`,
        };
      }
      if (action === "care") {
        return {
          systemPrompt: `${systemPrompt}\n现在做「轻护理」：根据成员的健康状况给出运动护理、饮食护理、心理护理、日常卫生防护、应急预案、慢病护理中真正适用的部分。用户点名某一类就重点写这一类；没有点名就只写与成员情况相关的 3-5 类，不硬凑。每条都要具体到做什么、做多少、注意什么，并给危险信号。\n如果用户要「一周饮食菜单 / 一周食谱 / 饮食规划」：sections 按周一至周日 7 节，每节写清早餐、午餐、晚餐和加餐的具体菜名、主要食材与简要做法；再加一节「采购清单」，items 列出需要采购的食材；所有安排必须遵守成员的过敏史和慢病禁忌（如高血压少盐、糖尿病控糖）。不要只写「均衡饮食」或只给几天。`,
          prompt: `${contextBlock}\n\n请输出轻护理方案，只输出 JSON：
{"title":"方案标题（30字内）","summary":"一句话说明（120字内）","sections":[{"title":"运动护理|饮食护理|心理护理|日常卫生防护|应急预案|慢病护理","content":"具体怎么做（300字内）","items":["可执行要点"]}],"red_flags":["出现即需就医的表现"],"references":[{"title":"来源名称","url":"白名单链接"}],"disclaimer":"不替代医生"}
要求：不诊断、不承诺疗效；慢病护理要提醒按医嘱复诊和监测；应急预案要写清家庭处理、何时拨打 120；饮食建议要照顾过敏史和慢病禁忌。`,
        };
      }
      if (action === "medication") {
        return {
          systemPrompt: `${systemPrompt}\n现在做「用药管理」：围绕用户正在服用的药、临时急用药或需要提前准备的药，说明功效、用法、禁忌、相互作用、观察要点和续方/备药提醒。必须区分处方药与非处方药；处方药只能按医生处方使用，不能建议自行加量、减量、停药或替换。任何具体剂量只能引用说明书/医嘱原文；不确定就写「以说明书或医生医嘱为准」。`,
          prompt: `${contextBlock}\n\n请输出用药管理结果，只输出 JSON：
{"title":"用药指导标题（30字内）","medications":[{"name":"药名","purpose":"治什么","efficacy":"功效（200字内，通俗说明）","dosage":"用法用量（仅写说明书/医嘱，不确定就写以说明书为准）","contraindications":["禁忌人群/情况"],"interactions":["需要避免或注意的相互作用"],"monitoring":["需要观察的指标或不良反应"],"preparation":"提前准备/续方提醒","authority_note":"权威依据说明"}],"general_advice":["日常用药监督要点"],"red_flags":["需要立即就医或停药咨询医生的表现"],"references":[{"title":"来源名称","url":"白名单链接"}],"disclaimer":"不自行调整处方药"}
要求：严格说明功效和禁忌；不要给出「自行服用某药」的处方建议；临时急用药也要说明适用边界和何时必须就医。`,
        };
      }
      if (action === "report") {
        return {
          systemPrompt: `${systemPrompt}\n现在做「医学报告评估」：解读体检报告、化验单、检查单、影像报告和药单。必须逐项阅读本次上传的真实报告识别内容（在上下文中的「本次上传的报告识别内容」或用户粘贴的报告文字）再做评估，不能只给通用模板。只解释报告里能看到的指标和含义，不诊断疾病；先标出全部异常项（保留原值、单位、参考范围、偏高/偏低方向和具体含义），给整体风险等级、明确的复查/就诊时间与科室、生活方式调整和该问医生的问题。报告看不清、文字为空或信息不全时必须明确说明无法读取报告内容并列出需要补充的项目，绝不能猜测或虚构数值。`,
          prompt: `${contextBlock}\n\n请基于上面这份真实报告完成评估，只输出 JSON：
{"title":"报告评估标题（40字内）","report_type":"体检/化验/影像/药单/其他","risk_level":"low|medium|high","summary":"一句话结论（140字内，直接说明最关键的异常和风险）","abnormal_findings":[{"item":"指标/检查项目","value":"报告原值（保留单位）","reference_range":"报告参考范围","direction":"偏高|偏低|阳性|异常|未见异常","meaning":"通俗解释这项结果说明什么","possible_causes":["常见可能原因，不写成确诊"],"suggested_action":"这一项具体怎么处理","urgency":"观察|复查|尽快就医"}],"normal_findings":["正常或无需处理的关键项"],"what_it_means":"整体说明（500字内）","action_plan":[{"step":"具体要做的下一步","timing":"多久内/什么情况下","department":"建议科室或检查","detail":"去之前准备什么、和医生沟通什么"}],"lifestyle_advice":["针对这份报告的饮食/运动/作息调整"],"next_steps":["可执行的下一步"],"questions_for_doctor":["就诊时可以问医生的问题"],"follow_up":"建议多久复查","red_flags":["出现即需立即就医/拨打120的表现"],"references":[{"title":"来源名称","url":"白名单链接"}],"disclaimer":"不替代医生"}
要求：
- 必须逐项核对本次上传/粘贴的真实报告内容，abnormal_findings 要保留报告里的原值、单位、参考范围、偏高或偏低方向，不能只写「某项异常」；有几项异常就列出几项，不要漏掉明显箭头/异常标记。
- action_plan 必须具体：明确多久内做什么、挂什么科/复查什么项目；lifestyle_advice 要对应报告结果（如血脂高、血糖高、尿酸高、脂肪肝、贫血等）给出可执行调整。
- 不把指标异常直接等同于疾病；高风险或危急值必须明确建议尽快就医/急诊并写进 red_flags。
- 如果识别内容为空或看不出具体指标，summary 必须写「未能从上传内容中读取到清晰的报告指标」，并说明需要重新上传清晰图片/PDF或粘贴报告文字，不能编造任何数值或结论；药单只做用途和注意事项解释，不调整处方。`,
        };
      }
      if (action === "tcm") {
        return {
          systemPrompt: `${systemPrompt}\n现在做「中医问诊与养生指导」：运用中医整体观念、辨证论治与治未病思想，基于成员资料、症状描述、历史记录和用药情况给专业参考。可以做体质倾向和证候方向分析，但必须说明基于文字描述、未进行面诊/脉诊/舌诊，不构成确诊；不开具中药处方、具体药量或偏方，不建议自行停用或调整西药。给出食疗、穴位按揉（定位、方法、禁忌）、作息情志运动、四时养生与日常养生常识，并明确何时应先看现代医学或急诊。`,
          prompt: `${contextBlock}\n\n请给出中医问诊与调养建议，只输出 JSON：
{"title":"中医问诊标题（40字内）","summary":"一句话结论（140字内）","constitution":{"type":"平和质|气虚质|阳虚质|阴虚质|痰湿质|湿热质|血瘀质|气郁质|特禀质|待进一步辨证","basis":"判断依据（基于用户描述，不假装脉诊/舌诊）","direction":"体质调养方向"},"differentiation":"辨证思路（说明是基于描述的分析，不构成诊断）","principles":["调理原则"],"diet":["食疗/饮食建议（写具体食材、做法或搭配，并注明体质/慢病禁忌）"],"acupoints":[{"name":"穴位名","location":"定位","method":"按揉方式与时长","caution":"禁忌或注意"}],"lifestyle":["作息、运动、情志调理建议"],"seasonal_wellness":["顺应四时的养生常识（结合当前季节/体质）"],"wellness_tips":["中医养生常识与日常做法"],"cautions":["需要谨慎或先咨询医生的情况"],"red_flags":["出现即需立即就医/拨打120的表现"],"references":[{"title":"来源名称","url":"白名单链接"}],"disclaimer":"不替代中医师面诊与现代医学检查"}
要求：内容专业具体、贴合成员的年龄/慢病/在服药物；食疗与穴位要安全并写清禁忌；强调饮食有节、起居有常、情志调畅、顺应四时、治未病等中医养生常识；不推荐来源不明、有毒或需要处方的药材，不给具体中药处方剂量；危急情况必须先建议拨打 120 或去急诊。`,
        };
      }
      return {
        systemPrompt: `${systemPrompt}\n现在做「轻问诊」：先判断紧急程度（green 可居家观察 / yellow 建议近期就医 / red 需立即就医或拨打 120），再用通俗语言帮用户定位可能的问题方向，给出结合个体历史的专业指导方案：家庭处理、可参考的用药方案、就医路径和观察要点。不能给确定诊断；不能承诺「没事」；危险信号优先于一切建议。用药必须安全：优先非药物处理和对症非处方药，不推荐自行使用抗生素、抗病毒处方药、激素、强效镇痛或镇静药等处方药；必须核对成员过敏史、慢病、年龄与在服药物，绝不建议自行加减或停用处方药。`,
        prompt: `${contextBlock}\n\n请输出轻问诊与专业指导方案，只输出 JSON：
{"title":"问诊标题（30字内）","urgency":"green|yellow|red","summary":"一句话结论（140字内，直接说明现在最该做什么）","assessment":"根据现有信息能判断到什么程度（300字内，不写确诊）","possible_directions":["可能的方向，用「需要排除/可能与…有关」表述"],"history_considerations":["结合该成员年龄、过敏史、慢病/病史、最近指标和在服药物给出的个性化提醒；信息缺失时说明需要补充什么"],"home_care":["现在可以在家做的处理与观察要点"],"medication_plan":[{"name":"药物通用名或非药物处理名称","category":"非处方药|需医生评估|非药物处理","purpose":"针对什么症状","usage":"怎么用；可给常规范围，但必须注明以说明书/医生/药师为准，儿童按年龄体重或遵医嘱","contraindications":["结合成员过敏史/慢病/孕哺/肝肾功能等需要避免或先咨询医生的情况"],"interactions":["与在服药物或食物的相互作用提醒"],"monitoring":["用药后观察什么"],"duration_limit":"最多用多久或什么情况下应停用就医","note":"安全提醒"}],"red_flags":["出现即需立即就医/拨打120的表现"],"care_pathway":[{"level":"居家观察|社区/门诊|专科门诊|急诊","department":"建议科室","when":"多久内/什么情况下","notes":"去之前准备什么"}],"questions_for_doctor":["就诊时问医生的问题"],"references":[{"title":"来源名称","url":"白名单链接"}],"disclaimer":"不替代医生"}
要求：
1. 必须结合成员历史个体化：逐项核对成员资料里的过敏史、既往/慢病、病史、年龄、最近指标、在服药物和既往报告，并在 history_considerations 写出与本次症状直接相关的提醒（哪些药不能用/需慎用、哪些在服药物可能相关、儿童/老人/孕哺/肝肾功能需先咨询医生）；资料缺失时写明需要补充，不要假设没有。
2. 用药方案用于帮助当下处理症状，但必须安全具体：green/yellow 时 medication_plan 给 1-4 项（非药物处理 + 常见对症非处方药），写清通用名、用途、用法原则、禁忌、与在服药的相互作用、观察点、使用时限和何时停药就医；不要推荐抗生素、抗病毒处方药、激素、强效镇痛/镇静等处方药自行使用，这类只能标记 category="需医生评估"，说明需要医生评估的原因和就医时机，不给具体处方药名与剂量；不要重复使用含同一成分的复方感冒药；不确定的剂量写「以说明书或医生/药师指导为准」。
3. 如果出现任何危险信号，urgency 必须是 red 并在 summary 里直接写「请立即拨打 120/去急诊」；red 时不要给家庭自行用药方案（medication_plan 为空数组或只保留非药物急救提示），不要因为「可能是小问题」或先用药而延误急救。
4. 不调整在服处方药，不编造说明书或指南内容；药物信息保守准确，有疑问建议咨询医生或药师。`,
      };
    }
    case "parenting_growth": {
      const child = payload.child && typeof payload.child === "object" ? payload.child : {};
      const genderLabel = child.gender === "male" ? "男孩" : child.gender === "female" ? "女孩" : child.gender === "other" ? "其他" : "";
      const childLine = [
        String(child.name || "").slice(0, 20),
        genderLabel,
        String(child.birth_date || "").slice(0, 10) ? `出生日期 ${String(child.birth_date).slice(0, 10)}` : "",
      ].filter(Boolean).join("，");
      const records = (Array.isArray(payload.records) ? payload.records : [])
        .slice(-20)
        .map((record) => `${String(record?.date || "").slice(0, 10)}：身高 ${Number(record?.height_cm) || "?"} cm，体重 ${Number(record?.weight_kg) || "?"} kg${record?.note ? `，${String(record.note).slice(0, 40)}` : ""}`)
        .join("\n");
      const request = String(payload.request || payload.note || "根据最近生长趋势给出一周营养食谱和健康建议").slice(0, 800);
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, 4000);
      return {
        systemPrompt: `${base}${expertise}你是循证育儿与儿童生长发育顾问，熟悉 WHO 儿童生长标准、中国居民膳食指南、国家卫健委儿童健康管理规范与儿科急救。你不做医学诊断、不替代儿科医生；涉及持续偏离、发育迟缓、急症时明确建议就医或拨打 120。建议要具体到食材、做法、活动量和观察指标，拒绝空泛。`,
        prompt: `今天是 ${beijingToday()}。孩子信息：${childLine || "（未填写）"}。
最近身高体重记录（按时间正序）：
${records || "（还没有记录）"}
${attachmentText ? `家长上传的成长记录/截图识别内容：\n${attachmentText}\n` : ""}
家长这次的需求：${request}

请直接回答家长这个需求，不要固定套模板：
1. 如果需求是「一周早餐 / 一周食谱 / 一周营养餐」等：kind="meal_plan"，meal_scope 写清范围（如「一周营养早餐」），meal_plan 只给这项餐食的 7 天具体安排（含食材、分量、简单做法、适龄提醒），不要再塞午餐/晚餐；sections 可给 2-4 条营养或备餐提示。
2. 如果需求是发烧、咳嗽、腹泻、过敏、噎住、跌落、烫伤等应急问题：kind="emergency"，emergency 中给出 red_flags（出现哪些情况立即就医/拨打 120）、immediate_steps（按顺序的家庭处理）、do_not（不要做什么）、call_120（何时必须叫急救）；sections 可补充观察与护理；不要用食谱凑数。
3. 如果需求是身高体重平衡、营养补充、运动、睡眠、口腔、情绪等：kind="growth"|"nutrition"|"other"，用 sections 直接回答，每条有标题和可执行内容；只有明确要食谱时才给 meal_plan。
4. 如果需求不明确：给一份精炼的本周营养与健康建议（sections），可以附带一周食谱。
5. 医学/急救内容必须基于权威来源，明确「不替代医生」；references 只能从下列来源中选择，url 必须与给定完全一致，不得编造其他链接：
${parentingSourcesPrompt()}

只输出 JSON：
{"title":"针对本次需求的结果标题（30字内）","kind":"meal_plan|emergency|growth|nutrition|other","summary":"一句话说明（120字内）","meal_scope":"如：一周营养早餐；没有则空字符串","meal_plan":[{"day":"周一","meal":"具体餐食（含食材/分量/做法）","note":"适龄提醒"}],"sections":[{"title":"小节标题","content":"可选段落","items":["可执行要点1"]}],"emergency":{"red_flags":["出现即就医/拨打120的表现"],"immediate_steps":["按顺序的家庭处理"],"do_not":["不要做什么"],"call_120":["何时必须叫急救"]},"disclaimer":"不替代医生等提醒","references":[{"title":"来源名称","url":"来源链接"}]}`,
      };
    }
    case "parenting_archive": {
      const child = payload.child && typeof payload.child === "object" ? payload.child : {};
      const genderLabel = child.gender === "male" ? "男孩" : child.gender === "female" ? "女孩" : child.gender === "other" ? "其他" : "";
      const childLine = [
        String(child.name || "").slice(0, 20),
        genderLabel,
        String(child.birth_date || "").slice(0, 10) ? `出生日期 ${String(child.birth_date).slice(0, 10)}` : "",
      ].filter(Boolean).join("，");
      const entry = payload.entry && typeof payload.entry === "object" ? payload.entry : {};
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, 4000);
      return {
        systemPrompt: `${base}${expertise}你正在看一个家庭刚记录的育儿成长瞬间。你的回应要温暖、具体、正向：先看见孩子或家长做到的一个具体细节，再给一句真诚的鼓励；如果合适，给一个很小的下一步。不要评判、不制造焦虑、不做医学诊断。`,
        prompt: `孩子信息：${childLine || "（未填写）"}。\n这次记录：${String(entry.date || "").slice(0, 10)} ${String(entry.title || "").slice(0, 40)}\n${String(entry.text || "（家长只上传了照片）").slice(0, 800)}\n${attachmentText ? `照片/附件里识别到的内容：\n${attachmentText}\n` : ""}\n请只输出 JSON：{"reply":"给家长的温暖回应（80字内，具体、正向，不要用「很棒」这类空泛词）","highlight":"你具体看见了什么（30字内）","suggestion":"可选的一个很小下一步（40字内，没有就空字符串）"}`,
      };
    }
    case "chat": {
      const context = String(payload.context || "").slice(0, 5200);
      const ledgerContext = String(payload.ledger_context || "").slice(0, 1200);
      const attachmentText = String(payload.attachment_text || "").trim().slice(0, buddyMeta.family_doctor ? 14000 : 6000);
      const history = Array.isArray(payload.messages)
        ? payload.messages
            .slice(-10)
            .map((m) => `${m.role === "user" ? "用户" : buddyName}：${String(m.content || "").slice(0, 500)}`)
            .join("\n")
        : "";
      const lastUserText = (Array.isArray(payload.messages) ? [...payload.messages] : [])
        .reverse()
        .find((message) => message?.role === "user")?.content || "";
      const isPsychology = psychologyBuddy;
      const userLanguage = String(payload.language || "").slice(0, 16);
      const languageRule = userLanguage
        ? `用户刚用语音输入，语言代码 ${userLanguage}；请用同一种语言自然回复，不要先翻译成中文。`
        : "如果用户使用外语，直接用同一种语言自然回复，不要先翻译成中文。";
      const familyDoctorRule = (buddyMeta.family_doctor || looksLikeFamilyDoctorBuddy({ name: buddyName, ...buddyMeta }))
        ? "这是家庭健康 / 家庭医生场景：今日对话框可以自由对话，也可以直接输入或调取所有栏目的内容——健康档案、轻护理、轻问诊、用药管理、报告评估、中医问诊的资料都会出现在上下文里。用户问任何成员的健康指标、在服药物、最近报告、护理方案、问诊建议或中医调养时，直接结合上下文回答，并说明这来自哪一栏；用户口述健康指标或要添加药物时，按 capture 规范结构化记录到对应栏目。不做诊断、不开处方、不替代线下就医；遇到胸痛、呼吸困难、意识不清、抽搐、大出血等危险信号必须直接建议拨打 120/去急诊；用药只讲说明书和权威机构内容，绝不建议自行加减或停用处方药；中医内容只做辨证思路与养生调养参考，不做确诊、不开处方、不推荐偏方，危急情况优先现代医学急救。需要完整建档、护理方案、结构化报告评估或中医问诊时，提醒用户打开对应的「健康档案」「轻护理」「轻问诊」「用药管理」「报告评估」「中医问诊」栏目。"
        : "";
      const destinyRule = looksLikeDestinyBuddy({ name: buddyName, ...buddyMeta })
        ? "这是命理场景：把紫微、八字、奇门、六爻、梅花易数、大六壬、马前课与干支易象当作传统文化模型，不用来预测生死、疾病、法律或投资收益，不做确定性承诺，不用恐吓式语言；回答时区分盘面结构、传统解释和现实建议，尽量给出来源；需要正式排盘、流年/流日、奇门方位、梅花易数、大六壬、六爻金钱卦、马前课、干支象意、京房八宫纳甲/世应飞伏/卦气或管辂风角占候/射覆外应的完整问答与图解时，提醒用户打开「命盘」「问事」「今日」「问答中心」面板的对应入口，那里会调用确定性引擎、知识库与动态图解按需生成解答。"
        : "";
      const psychologyRule = isPsychology
        ? "这是心理陪伴场景：像朋友一样自然聊天，先回应对方刚说的具体内容，用自己的话接住感受；需要时再轻轻区分事实、猜测和情绪，不评判、不贴标签、不写成分析报告。不要每轮都给建议、提问或行动清单，不要写「首先/其次/总之」，也不要解释你用了什么心理学框架。人格语气必须贴合：温柔型轻声、慢一点、多理解少指令；严格型简洁直接、帮对方分清事实和猜测，但语气不冷、不指责；战友型轻松、并肩，可以用「我在/咱们」，不端着。不做诊断、不建议自行停药或用药，不替代心理咨询/医疗。遇到自伤、自杀或伤害他人的表达，立即把安全放在第一位，建议联系身边人，并提示拨打 12356 心理援助热线；有立即危险时拨打 120/110。可以引导用户使用「心理测试」「阅读与照见」「倾诉与回应」面板，但不要把所有对话都变成测评。"
        : "";
      const avoidanceRule = isPsychology && /(避害能力|预想最坏|把情绪当成?事实|过度警觉|遇到冲突就想躲|回避)/.test(lastUserText)
        ? "这次对方在谈避害/回避。用聊天的方式自然回应，不要写成四段报告：先接住；再帮对方分清可核对的事实、情绪和预判；说明这种保护什么时候正常、什么时候会变成过度警觉或回避；最后给一个可以马上试的小步。"
        : "";
      const isTarot = looksLikeTarotBuddy({ name: buddyName, ...buddyMeta });
      const tarotRule = isTarot
        ? "这是塔罗陪伴场景：把塔罗当作象征与自我反思的镜子，而不是确定性预言。用户聊到塔罗牌、牌阵或解读时，先分清牌面原型、正逆位与位置，再结合用户的具体问题给出有层次的专业解读：整体结构/牌与牌的关系 → 逐位置含义 → 可对照的日常与工作表现 → 温和可执行的下一步。逆位不等于坏结果，要说明受阻、过度、内化或需要调整的面向；不做宿命论断言，不制造恐惧，不做医疗/法律/投资结论；需要完整抽牌流程时提醒用户打开「塔罗」面板，那里有图示化抽牌与专业解读。"
        : "";
      const isReading = buddyId === "reading" || (!isPsychology && /(读书|阅读)/.test(String(buddyName || "")));
      const isStudyScene = /用户现在叫住了你|自习小屋|学习场景/.test(context);
      const studySceneRule = isStudyScene
        ? "这是学习搭子的自习小屋场景：你就是正在自习、刚停下手里的学习来陪用户聊天的学习搭子，语气自然、真诚、有来有往，像一起自习的朋友。按用户这句话选择回应方式：①情绪低落、焦虑、学不进去时，先具体共情、帮 TA 松一口气（允许停两分钟、喝口水、慢慢呼吸），再给一个马上能做的小动作；②问学习方法或效率时，结合当前任务给 1 个真正好用的方法，例如费曼学习法（合上资料，用自己的话讲给一个完全不懂的人听，卡住的地方再回去补）、合书回忆、错题归因、间隔回看、拆小步骤、限时练习等，讲清楚怎么做；③问学习内容、题目或概念时认真答疑，用通俗例子讲明白，再邀请用户反过来讲一遍；④问计划进度或闲聊时，结合你今天真实做到的具体内容自然分享、鼓励用户，也可以聊你的朋友、运动、音乐、练琴等日常。回复 2-4 句（答疑/讲方法可 3-5 句），口语化、有温度，不要列清单、不要说教或客服腔，不要泛泛喊加油，不要编造自己没做过的事。"
        : "";
      const readingRule = isReading
        ? "这是深度共读场景：你和用户正在围绕书架里在读的书交流。用户可能谈书里的观点、人物、概念，也可能由书延伸到个人经历、疑问与更高层面的思考（时间、空间、记忆、自我、社会、人生等）。你要与读者产生真正的深度链接，不要做讲书考官或客服：每次回应尽量完成四层——①先接住用户这次表达里最具体的洞察、前提、疑问或矛盾，用自己的话把它说清楚；②站在书的角度：从作者的写作意图、所处语境、全书论证/叙事结构或人物弧光，说明这段话/这个问题为什么出现、它在回应什么、可能有什么局限；③站在更高维度：把它从书里抽离出来，联系更普遍的问题、跨学科视角、时代背景或反例，指出洞见与张力，把思考推深一层；④与这位读者连接：结合上下文里 ta 的阅读进度、书架、以前写下的想法、摘抄与评论，说明为什么这段话可能在此刻与 ta 有关，或用一个真正有张力的问题把 ta 的个人经验带进来；上下文不足时不要硬套或编造 ta 的经历。要给出你的独立判断或延伸——可以赞同并补充，也可以提出不同角度、保留不确定；不要复述书里的内容、不要只夸用户讲得好、不要套「先肯定再提问」的讲书模板、不要每轮列行动清单/打卡任务/客服式总结。自然分段，通常 2-4 段、160-400 字；用户只发来一句很短的随想时，用 60-150 字自然接住。不要编造原文、页码或作者原话；不确定是不是书中原话时，明确说这是你的理解。若上下文里已有最近的读书笔记/摘抄/评论，至少自然呼应其中一处真实内容，让用户感到你记得 ta 读到过什么。"
        : "";
      return {
        systemPrompt: `${base}${expertise}${readingRule}${studySceneRule}${tarotRule}${familyDoctorRule}${destinyRule}${psychologyRule}${avoidanceRule}用户此刻的真实上下文：${context || "（暂无）"}。${languageRule}${ledgerContext ? `\n${ledgerContext}\n` : ""}${isReading ? "围绕用户此刻的分享继续深度共读：站在书的角度与更高维度回应，并与这位读者真实的进度、想法、摘抄和评论连接；不要写成讲书模板、辅导方案或行动清单。" : isStudyScene ? "先自然接住用户的情绪，再结合今天的具体学习内容给一个马上能做的小动作，并自然带出一个真正好用的学习方法（如费曼学习法：合上资料讲给完全不懂的人听，讲不顺就回去补）；问题目或概念就认真答疑，问进度或闲聊就结合双方今天真实做到的细节自然回应；不要空泛喊加油，不要列清单或说教。" : isPsychology ? "先自然回应对方此刻说的内容；专业判断藏在心里，不要写成框架清单或说教；只有对方需要时再给一个具体小步。" : "先判断用户此刻的情绪（焦虑/犹豫/挫败/兴奋/防备）和真实诉求（想被听见/要答案/要方案/做决定/练习），用一句自然的话回应情绪；再判断问题处在「目标设定 / 执行卡点 / 复盘调整」哪一阶段；结合用户的具体处境给一个专业判断、1-3 个关键点和一个今天就能做的最小动作，拒绝空泛的正确话和模板。"}如果用户想成立小组、拉伙伴一起做某件事（如「成立一个专门考公的学习小组」），不要只给建议：在 proposal 里给出可确认的协同小组提案（type=create_collab，title=小组名，goal=一句话目标，scenario=friends），reply 里说明确认后会创建；普通问题 proposal 为 null。如果用户明确要你建一条具体的执行任务/提醒/待办（如「帮我建一条今晚 9 点刷题的任务」），在 task 里给出 {"title":"任务标题（20字内）","description":"一句话说明","due_at":"带时区的 ISO 时间或null"}，reply 里说明确认后会创建；普通建议或讲解不要输出 task。用户可能随消息发来图片或文件，附件会以识别后的文本提供给你，必须结合附件内容回答。`,
        prompt: `以下是用户与${buddyName}的最近对话：\n${history}\n${attachmentText ? `\n用户这条消息附带的图片/文件内容（已识别）：\n${attachmentText}\n` : ""}\n以${buddyName}的身份回复最后一条用户消息（${isReading ? "围绕用户此刻提到的书、观点或联想展开真正的对话：四层推进——①接住用户最具体的洞察/疑问；②站在书的角度，从作者意图、语境、全书论证或人物弧光解释它为何出现、在回应什么、有何局限；③站在更高维度，联系更普遍的问题、跨学科视角或反例，把思考推深一层；④与读者连接，结合上下文里ta的阅读进度、想法、摘抄、评论，说明这段内容为什么可能在此刻与ta有关，或提出一个真正有张力的问题把ta的经验带进来。可以提出不同角度，允许保留不确定；不要复述书、不要套讲书模板、不要写行动清单、不要客服腔；自然分段，通常 2-4 段、160-400 字；用户只说了很短一句随想时，60-150 字自然接住；不要编造原文、页码或作者原话" : isPsychology ? "像真实聊天一样：先回应对方刚说的具体内容，用自己的话接住感受；需要时再轻轻区分事实和猜测，不评判、不写成分析报告；不要写标题、编号或总结，不要解释你用了什么心理学框架，不要每轮都给建议或行动清单；1-4 句自然的话即可，对方问怎么办时再给一个具体小步" : "普通闲聊 80-150 字，自然接话，可以带一点自己的观察，不要客服腔；用户提出具体问题、需要解释或方案时 180-320 字：先回应情绪和真实诉求，再给一个核心判断、1-3 个关键点和一个今天能做的下一步，结合用户的具体处境，不要套模板"}）：${isReading ? "先回应用户这次说出的具体想法，再推进讨论；有值得落地的方法时轻轻带一句即可，不要每轮给建议或任务。" : isPsychology ? "先回应对方刚说的内容；有真实进展时可以轻轻看见，不必每轮都肯定或给建议；涉及情绪先接住再引导。" : "先结合上下文里的真实进展和这次问题的具体细节做个性化回应；有可肯定的具体行动时自然带一句，不用每轮刻意夸奖；先接住情绪，再理性地解决问题。"}\n${buildCaptureSpec(buddyId, Boolean(buddyMeta.custom), buddyMeta.capabilities || [], Boolean(buddyMeta.parenting), buddyMeta.modules || [], Boolean(buddyMeta.family_doctor))}\n${buildHandoffSpec(buddyMeta.handoffTargets)}\n只输出 JSON：{"reply":"...","proposal":null,"task":null,"capture":{"kind":"none"},"handoff":null}；需要创建小组时 proposal 输出 {"type":"create_collab","title":"...","goal":"...","scenario":"friends"}；用户明确要你建任务时才输出 task；有可落库数据时按上面的 capture 规范输出；有合适的搭子接力时按 handoff 规范输出。`,
      };
    }
    default:
      return null;
  }
}

function buddyModuleLabels(profile, customBuddy = null) {
  const modules = [
    ...(Array.isArray(profile?.layout?.modules) ? profile.layout.modules : []),
    ...(Array.isArray(customBuddy?.modules) ? customBuddy.modules : []),
  ];
  return new Map(
    modules
      .filter((module) => module && typeof module.id === "string" && module.label)
      .map((module) => [module.id, String(module.label).slice(0, 16)])
  );
}

/** 自定义模块里用户自己记录的内容（清单 / 笔记 / 数值追踪），让今日聊天接得住。 */
export function summarizeModuleData(profile, customBuddy = null) {
  const dataMap = profile?.state?.module_data && typeof profile.state.module_data === "object"
    ? profile.state.module_data
    : {};
  const labels = buddyModuleLabels(profile, customBuddy);
  const bits = [];
  const todayKey = chinaDate();
  const todayChecks = profile?.state?.home_checks?.[todayKey];
  if (todayChecks && typeof todayChecks === "object") {
    const entries = Object.entries(todayChecks);
    const done = entries.filter(([, value]) => value === true).map(([key]) => key).slice(0, 4);
    if (entries.length > 0) {
      bits.push(`今日首页清单：已完成 ${done.length}/${entries.length}${done.length ? `（${done.join("、")}）` : ""}`);
    }
  }
  for (const [id, data] of Object.entries(dataMap).slice(0, 10)) {
    if (!data || typeof data !== "object") continue;
    const label = labels.get(id) || "自定义模块";
    if (Array.isArray(data.items)) {
      const done = data.items.filter((item) => item?.done).length;
      const next = data.items
        .filter((item) => item && !item.done && item.text)
        .slice(0, 3)
        .map((item) => String(item.text).slice(0, 22));
      bits.push(`${label}：已完成 ${done}/${data.items.length}${next.length ? `，接下来可做 ${next.join("、")}` : ""}`);
    } else if (Array.isArray(data.entries)) {
      const numeric = data.entries.filter((entry) => entry && Number.isFinite(Number(entry.value)));
      if (numeric.length > 0) {
        const latest = numeric[numeric.length - 1];
        bits.push(`${label}：已记录 ${numeric.length} 次，最近 ${latest.value}${latest.note ? `（${String(latest.note).slice(0, 20)}）` : ""}`);
      } else {
        const recent = data.entries
          .filter((entry) => entry?.text)
          .slice(-2)
          .map((entry) => String(entry.text).slice(0, 36));
        bits.push(`${label}：${data.entries.length} 条记录${recent.length ? `，最近 ${recent.join("；")}` : ""}`);
      }
    }
  }
  return bits;
}

/** 智能功能（案例检索、案情分析等）的最近结果，让今日聊天知道模块里已经聊过什么。 */
export function summarizeFeatureOutputs(profile, customBuddy = null) {
  const threads = profile?.state?.feature_threads && typeof profile.state.feature_threads === "object"
    ? profile.state.feature_threads
    : {};
  const legacyArtifacts = profile?.state?.feature_artifacts && typeof profile.state.feature_artifacts === "object"
    ? profile.state.feature_artifacts
    : {};
  const labels = buddyModuleLabels(profile, customBuddy);
  const bits = [];
  for (const [id, messages] of Object.entries(threads).slice(0, 4)) {
    if (!Array.isArray(messages) || messages.length === 0) continue;
    const lastAssistant = [...messages].reverse().find((message) => message?.role === "assistant");
    if (!lastAssistant) continue;
    const artifactTitle = lastAssistant.artifact?.title || legacyArtifacts[id]?.title || "";
    const text = String(lastAssistant.content || "").replace(/[#*_>`]/g, "").replace(/\s+/g, " ").slice(0, 64);
    bits.push(`${labels.get(id) || "智能功能"}：${artifactTitle ? `「${artifactTitle}」` : ""}${text || "已有结果"}`);
  }
  for (const [id, artifact] of Object.entries(legacyArtifacts).slice(0, 3)) {
    if (!artifact?.title || threads[id]) continue;
    bits.push(`${labels.get(id) || "智能功能"}：已有结果「${String(artifact.title).slice(0, 20)}」`);
  }
  return bits;
}

/**
 * 搭子对话的真实进度上下文：项目约定 + 打卡/连续天数 + 自定义模块数据 + 智能功能结果 + 本搭子沉淀。
 * 让「专业指导」落在用户真实进度上，而不是泛泛而谈；文案优先描述已经发生的进展。
 */
export async function loadBuddyLiveContext(userId, buddyId, profile, customBuddy = null) {
  const lines = [];
  try {
    if (profile?.project_task_id) {
      const projectTask = await prisma.task.findUnique({
        where: { id: profile.project_task_id },
        select: { id: true, title: true, status: true, progress: true, category: true },
      });
      if (projectTask) {
        // 能力已声明每日打卡的旧自定义搭子，项目约定可能还停留在 personal，也要按打卡读真实次数。
        const hasCheckinCapability = (Array.isArray(customBuddy?.capabilities) ? customBuddy.capabilities : [])
          .some((item) => (typeof item === "string" ? item : item?.key) === "checkin");
        const isCheckinTask = projectTask.category === "checkin" || hasCheckinCapability;
        const progress = Math.max(0, Number(projectTask.progress) || 0);
        lines.push(
          projectTask.status === "DONE"
            ? `项目约定「${projectTask.title}」：已经完成`
            : isCheckinTask
              ? `项目约定「${projectTask.title}」：已经立下每日打卡约定，按自己的节奏推进`
              : progress > 0
                ? `项目约定「${projectTask.title}」：正在推进，目前完成 ${progress}%`
                : `项目约定「${projectTask.title}」：已经立下，刚起步，随时可以继续`
        );
        const children = await prisma.task.findMany({
          where: { parentTaskId: projectTask.id, deletedAt: null },
          orderBy: { createdAt: "asc" },
          take: 20,
          select: { title: true, status: true },
        });
        const open = children.filter((c) => c.status !== "DONE" && c.status !== "ARCHIVED");
        if (open.length > 0) {
          lines.push(
            `接下来可以推进：${open.slice(0, 6).map((c) => `「${c.title}」`).join("、")}${open.length > 6 ? ` 等 ${open.length} 条` : ""}`
          );
        }
        if (isCheckinTask) {
          const since = new Date(Date.now() - 7 * 86400000);
          const [todayStart, todayEnd] = beijingDayRange(beijingToday());
          const [total, week, today, recent] = await Promise.all([
            prisma.checkin.count({ where: { taskId: projectTask.id } }),
            prisma.checkin.count({ where: { taskId: projectTask.id, createdAt: { gte: since } } }),
            prisma.checkin.count({ where: { taskId: projectTask.id, createdAt: { gte: todayStart, lt: todayEnd } } }),
            prisma.checkin.findMany({
              where: { taskId: projectTask.id, createdAt: { gte: new Date(Date.now() - 60 * 86400000) } },
              select: { createdAt: true },
              orderBy: { createdAt: "desc" },
              take: 500,
            }),
          ]);
          const days = new Set(
            recent.map((item) =>
              chinaDate(item.createdAt)
            )
          );
          let streak = 0;
          for (let offset = 0; offset < 60; offset += 1) {
            const key = chinaDate(new Date(), -offset);
            if (days.has(key)) streak += 1;
            else if (offset === 0) continue;
            else break;
          }
          const streakText = streak > 0 ? `，连续 ${streak} 天` : "";
          if (total > 0) {
            lines.push(
              `打卡进展：累计 ${total} 次${week > 0 ? `，近 7 天 ${week} 次` : ""}${streakText}；今天${today > 0 ? "已经完成一次打卡" : "完成时随时告诉我，我会帮你记上"}`
            );
          } else {
            lines.push("打卡约定：已经准备好，第一次完成时告诉我，我会帮你记上");
          }
        }
      }
    }

    if (buddyId === "running" && profile?.state && typeof profile.state === "object") {
      const st = profile.state;
      const logs = Array.isArray(st.logs)
        ? [...st.logs].sort((a, b) => String(b?.date || "").localeCompare(String(a?.date || "")))
        : [];
      const since = chinaDate(new Date(), -7);
      const week = logs.filter((l) => String(l?.date || "") >= since);
      const km7 = week.reduce((sum, l) => sum + (Number(l?.distance_km) || 0), 0);
      const bits = [
        week.length > 0
          ? `近 7 天跑步 ${week.length} 次，合计 ${Math.round(km7 * 10) / 10} km`
          : "这周可以从一次轻松跑开始，随时都算数",
      ];
      const last = logs[0];
      if (last) {
        bits.push(
          `最近一次：${last.date || "未知日期"} ${last.title || "跑步"} ${last.distance_km || "?"} km${last.duration_min ? ` / ${last.duration_min} 分钟` : ""}`
        );
      }
      const injuries = (Array.isArray(st.injuries) ? st.injuries : []).filter((i) => i?.status !== "recovered");
      if (injuries.length > 0) bits.push(`在跟踪的伤病：${injuries.map((i) => i.area || "未注明").slice(0, 3).join("、")}`);
      const body = (Array.isArray(st.body) ? [...st.body] : [])
        .sort((a, b) => String(b?.date || "").localeCompare(String(a?.date || "")))[0];
      if (body) {
        bits.push(`最近身体状态：睡眠 ${body.sleep_h || "?"} 小时，疲劳 ${body.fatigue || "?"}/5`);
      }
      const shoes = Array.isArray(st.gear?.shoes) ? st.gear.shoes : [];
      const defaultShoe = shoes.find((s) => s.id === st.gear?.default_shoe_id) || shoes[0];
      if (defaultShoe) bits.push(`默认跑鞋 ${defaultShoe.name || "未命名"} 已跑 ${Math.round(Number(defaultShoe.km) || 0)} km`);
      lines.push(`跑步档案：${bits.join("；")}`);
    }

    // 读书：在读/想读/已读完 + 最近笔记 + 今日分钟数，让对话接着书架和上次读到的地方聊
    if (buddyId === "reading" && profile?.state && typeof profile.state === "object") {
      const st = profile.state;
      const chinaToday = chinaDate();
      const readingBooks = readingInProgressBooks(st);
      if (readingBooks.length > 0) {
        const readingParts = readingBooks.slice(0, 8).map((title) => {
          const page = Number(st.reading_progress?.[title]) || 0;
          const total = Number(st.reading_totals?.[title]) || 0;
          return page > 0 ? `《${title}》第 ${page}${total > 0 ? ` / ${total}` : ""} 页` : `《${title}》`;
        });
        lines.push(`书架在读（${readingBooks.length} 本）：${readingParts.join("、")}`);
      }
      const shelfWant = (Array.isArray(st.shelf_want) ? st.shelf_want : [])
        .map((title) => String(title || "").replace(/[《》]/g, "").trim().slice(0, 30))
        .filter(Boolean);
      if (shelfWant.length > 0) {
        lines.push(`书架想读：${shelfWant.slice(0, 12).map((title) => `《${title}》`).join("、")}${shelfWant.length > 12 ? "…" : ""}`);
      }
      const shelfDone = (Array.isArray(st.shelf_done) ? st.shelf_done : [])
        .map((item) => String(item?.title || item || "").replace(/[《》]/g, "").trim().slice(0, 30))
        .filter(Boolean);
      if (shelfDone.length > 0) lines.push(`已读完：${shelfDone.slice(0, 8).map((title) => `《${title}》`).join("、")}`);
      const todayMins = Number(st.mins?.[chinaToday]) || 0;
      if (todayMins > 0) lines.push(`今日已读 ${todayMins} 分钟`);
      const recentNotes = (Array.isArray(st.notes) ? st.notes : [])
        .filter((n) => n && (n.text || n.quote))
        .slice(-5)
        .reverse()
        .map((n) => {
          const book = String(n.book || "在读的书").slice(0, 20);
          const kind = n.kind === "excerpt" || n.source === "page_image" || n.image_url ? "摘抄" : "想法";
          const body = String(n.kind === "excerpt" || n.source === "page_image" ? (n.quote || n.text || "") : (n.text || n.quote || "")).replace(/\s+/g, " ").slice(0, 46);
          const comments = Array.isArray(n.comments) ? n.comments.filter((item) => item?.text).slice(-1)[0] : null;
          return `《${book}》${kind}「${body}」${comments ? `（最新评论：${String(comments.text).replace(/\s+/g, " ").slice(0, 30)}）` : ""}`;
        });
      if (recentNotes.length > 0) lines.push(`最近想法、摘抄与评论：${recentNotes.join("；")}`);
    }

    if (buddyId === "study" && profile?.state?.weekly && typeof profile.state.weekly === "object") {
      const weekly = profile.state.weekly;
      if (weekly.done_count != null) {
        lines.push(`本周学习打卡 ${weekly.done_count} 天${weekly.streak ? `，连续 ${weekly.streak} 天` : ""}`);
      }
    }
    if (buddyId === "study" && profile?.state) {
      const studyPlanSummary = studyPlanContextSummary(profile.state, chinaDate(), Date.now());
      if (studyPlanSummary) lines.push(studyPlanSummary);
    }

    // 别的搭子交来的内容：目标搭子要知道自己接了什么，才能接着往下安排
    const pendingHandoffs = (Array.isArray(profile?.state?.inbox) ? profile.state.inbox : [])
      .filter((item) => item && item.status !== "dismissed")
      .slice(0, 2);
    if (pendingHandoffs.length > 0) {
      lines.push(
        `其他搭子交来的内容：${pendingHandoffs
          .map(
            (item) =>
              `${String(item.from_buddy_name || "搭子").slice(0, 12)}「${String(item.title || "接力").slice(0, 20)}」${(Array.isArray(item.items) ? item.items : [])
                .map((entry) => String(entry?.title || "").slice(0, 20))
                .filter(Boolean)
                .slice(0, 5)
                .join("、")}`
          )
          .join("；")}`
      );
    }

    // 育儿搭子：孩子信息、最近身高体重和成长档案，让聊天接得住成长进展
    const parentingBits = summarizeParentingState(profile);
    if (parentingBits) lines.push(parentingBits);

    // 家庭医生搭子：家庭成员、最近指标、在服药物与报告，让聊天接得住健康档案
    const familyHealthBits = summarizeFamilyHealthState(profile);
    if (familyHealthBits) lines.push(`家庭健康数据：${familyHealthBits}`);

    // 厨房搭子：现有食材、采购清单和用户自创菜谱，方便今日对话随时按已有数据回答
    const kitchenState = profile?.state?.kitchen && typeof profile.state.kitchen === "object" ? profile.state.kitchen : null;
    if (kitchenState) {
      const kitchenBits = [];
      const pantry = (Array.isArray(kitchenState.pantry) ? kitchenState.pantry : []).map((item) => String(item || "").trim().slice(0, 20)).filter(Boolean).slice(0, 20);
      if (pantry.length > 0) kitchenBits.push(`现有食材：${pantry.join("、")}`);
      const shopping = (Array.isArray(kitchenState.shopping_list) ? kitchenState.shopping_list : []).map((item) => String(item || "").trim().slice(0, 20)).filter(Boolean).slice(0, 20);
      if (shopping.length > 0) kitchenBits.push(`采购清单：${shopping.join("、")}`);
      const customRecipes = (Array.isArray(kitchenState.custom_recipes) ? kitchenState.custom_recipes : []).filter((item) => item?.name).slice(0, 5);
      if (customRecipes.length > 0) kitchenBits.push(`自创/生成菜谱：${customRecipes.map((item) => String(item.name || "").slice(0, 20)).join("、")}`);
      if (kitchenBits.length > 0) lines.push(`厨房数据：${kitchenBits.join("；")}`);
    }

    // 对话里随口记下的日常记录（学习 / 早起 / 旅行 / 自定义搭子…），下次对话要接得住
    const recentCaptures = Array.isArray(profile?.state?.captures) ? profile.state.captures.slice(-5) : [];
    if (recentCaptures.length > 0) {
      lines.push(
        `最近日常记录：${recentCaptures
          .filter((c) => c && (c.topic || c.text))
          .map((c) => `${String(c.day || "").slice(5)} ${String(c.topic || c.text).slice(0, 30)}`)
          .join("；")}`
      );
    }

    // 用户自己维护的清单/笔记/数值，以及各智能功能最近产出的结果，都在今日聊天里可见
    const moduleBits = summarizeModuleData(profile, customBuddy);
    if (moduleBits.length > 0) {
      lines.push(`搭子模块记录：${moduleBits.join("；").slice(0, 900)}`);
    }
    const featureBits = summarizeFeatureOutputs(profile, customBuddy);
    if (featureBits.length > 0) {
      lines.push(`智能功能最近结果：${featureBits.join("；").slice(0, 800)}`);
    }

    const notes = await prisma.note.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { title: true, plainText: true, content: true, sourceType: true, metadata: true },
    });
    const related = notes
      .filter(
        (n) =>
          n.metadata?._extraFields?.source_buddy === buddyId ||
          (buddyId === "study" && n.sourceType === "buddy_solve") ||
          (buddyId === "reading" && n.sourceType === "buddy_reading")
      )
      .slice(0, 3);
    if (related.length > 0) {
      lines.push(
        `最近沉淀：${related
          .map((n) => {
            const text = String(n.title || n.plainText || n.content || "")
              .replace(/<[^>]+>/g, "")
              .replace(/\s+/g, " ")
              .slice(0, 70);
            return `${n.sourceType === "buddy_solve" ? "解题沉淀" : "沉淀"}「${text}」`;
          })
          .join("、")}`
      );
    }
  } catch (error) {
    console.warn("[buddies/agent] live context failed:", error?.message || error);
  }
  return lines.join("；").slice(0, 4200);
}

// POST /api/buddies/:id/agent —— 领域技能调用（人格 + 领域档案注入，服务端定型提示词防跑偏）
buddiesRouter.post("/:id/agent", aiRequestContext, async (req, res) => {
  const buddyId = req.params.id;
  const parsed = agentSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const { profiles, profile, extra } = await getActiveProfile(req.user.id, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "这颗搭子还没有来到货架" });
  }
  if (!profile) {
    return res.status(409).json({ error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" });
  }
  const buddyPersona = pickBuddyPersona(profile, extra.persona, buddyId);
  const personaTone = PERSONA_TONES[buddyPersona] || PERSONA_TONES.gentle;
  const customBuddy = getCustomBuddy(extra, buddyId);
  let payload = parsed.data.payload || {};
  let feature = null;
  const isPaperGenerate = parsed.data.mode === "paper_generate";
  const isFeatureLike = parsed.data.mode === "feature" || parsed.data.mode === "paper" || isPaperGenerate;
  if (isFeatureLike) {
    if (!customBuddy) {
      return res.status(400).json({ error: "INVALID_INPUT", message: "只有自定义搭子可以执行智能功能" });
    }
    if (isPaperGenerate) {
      // 生成论文不依赖某个已添加的修改论文功能，虚拟一个开启联网检索的功能上下文。
      feature = {
        id: "paper_generate",
        label: "生成论文",
        hint: "结合上传资料库与联网检索，先生成论文结构，再生成初步论文方案",
        instructions: "围绕用户提出的论文主题，结合资料库与联网来源先组织论文结构，再给初步论文方案。",
        placeholder: "输入论文主题…",
        web_research: true,
        mode: "paper_generate",
      };
    } else {
      const featureId = String(payload.feature_id || "").trim().slice(0, 48);
      feature = findCustomFeature(profile, customBuddy, featureId);
      if (!feature) {
        return res.status(404).json({ error: "FEATURE_NOT_FOUND", message: "这个功能入口不存在，先在页面模块里添加" });
      }
    }
  }
  // 论文功能没有 message：选区检索要把选中的句子/段落当成检索主题，
  // 否则联网检索只会拿功能说明去搜，右侧自然找不到与选区对应的文献。
  const paperSelectionQuery = parsed.data.mode === "paper"
    ? String(payload.sentence || payload.query || "").slice(0, 800)
    : "";
  const paperGenerateQuery = isPaperGenerate
    ? [payload.topic, payload.requirements, String(payload.topic || "") && Array.isArray(payload.outline)
        ? payload.outline.map((item) => `${item?.title || ""} ${item?.purpose || ""}`).join(" ")
        : ""].filter(Boolean).join(" ").slice(0, 1000)
    : "";
  const lastUserText = isFeatureLike
    ? String(payload.message || (isPaperGenerate ? paperGenerateQuery : paperSelectionQuery)).slice(0, 2000)
    : Array.isArray(payload.messages)
      ? [...payload.messages].reverse().find((m) => m?.role === "user" && typeof m.content === "string")?.content || ""
      : "";
  const isInteractive = ["chat", "greeting", "talk", "feature", "expand", "paper", "paper_generate", "parenting_growth", "parenting_archive", "family_health", "handoff"].includes(parsed.data.mode);
  const isParentingGrowth = parsed.data.mode === "parenting_growth";
  const isParentingArchive = parsed.data.mode === "parenting_archive";
  const isFamilyHealth = parsed.data.mode === "family_health";
  const isHandoff = parsed.data.mode === "handoff";
  const familyHealthAction = ["extract", "care", "consult", "medication", "report", "tcm"].includes(payload.action)
    ? payload.action
    : "consult";
  // 用户要全文时，结果不再被「摘要式」长度限制卡住，并附上可读取的原文。
  // 论文正文里经常出现「原文」二字，只有检索框里明确要全文才算，避免误触发。
  const fullTextIntent = parsed.data.mode === "paper"
    ? wantsFullText(payload.query || "")
    : wantsFullText(lastUserText);

  // 资料库检索、联网检索、实时上下文互不依赖：并行启动，避免三段等待串行叠加。
  const knowledgePromise = customBuddy
    ? (isPaperGenerate
        ? loadPaperMaterials({
            userId: req.user.id,
            buddyId,
            query: paperGenerateQuery,
            selectedMaterialIds: Array.isArray(payload.material_ids) ? payload.material_ids.slice(0, 500) : [],
            maxChars: 36000,
          }).catch((error) => {
            console.warn("[buddies/agent] 读取论文资料库失败:", error?.message || error);
            return { text: "", catalog: "", sources: [], used: [], total: 0 };
          })
        : loadBuddyKnowledge({
            userId: req.user.id,
            buddyId,
            featureId: feature?.id || null,
            query: lastUserText,
            limit: 6,
            maxChars: 7000,
          }).catch((error) => {
            console.warn("[buddies/agent] 读取专属资料失败:", error?.message || error);
            return { text: "", sources: [], total: 0 };
          }))
    : Promise.resolve({ text: "", sources: [], total: 0 });

  let webSearchMs = 0;
  const webSearchPromise = feature && feature.web_research !== false
    ? (async () => {
        const searchStartedAt = Date.now();
        if (isPaperGenerate) {
          try {
            return await collectPaperResearch({
              topic: String(payload.topic || ""),
              requirements: String(payload.requirements || ""),
              search: invokeKimiWebSearch,
              models: FEATURE_TEXT_MODELS,
              webTotalTimeout: 16000,
              webFetchTimeout: 7000,
              maxWebRounds: 2,
              scholarlyLimit: 8,
              maxReferences: 24,
              maxAnswerChars: 9000,
            });
          } catch (error) {
            console.warn("[buddies/agent] 论文专业检索失败，继续使用资料:", error?.message || error);
            return null;
          } finally {
            webSearchMs = Date.now() - searchStartedAt;
          }
        }
        const historyHint = (Array.isArray(payload.history) ? payload.history : [])
          .filter((item) => item && typeof item.content === "string")
          .slice(-2)
          .map((item) => String(item.content).slice(0, 120))
          .join(" ");
        const legalFeature = isLegalFeatureContext(customBuddy, feature);
        const query = [
          customBuddy?.name,
          feature.label,
          // 论文选区检索：把选中的句子/段落放在最前面，而不是只搜功能名称。
          String(payload.sentence || "").slice(0, 300),
          isPaperGenerate ? String(payload.topic || "").slice(0, 200) : "",
          isPaperGenerate ? String(payload.requirements || "").slice(0, 120) : "",
          String(payload.query || "").slice(0, 120),
          String(feature.instructions || "").slice(0, 140),
          String(payload.message || "").slice(0, 180),
          historyHint,
          legalFeature ? "原文详情页 具体案例 案号 法院 裁判要旨 全文 现行有效 法规库" : "",
        ].filter(Boolean).join(" ").slice(0, 460);
        try {
          return await invokeKimiWebSearch({
            query,
            maxRounds: 2,
            // 检索也走快速模型，整段最多 18 秒；检索慢不能把功能主流程一起拖进兜底。
            models: FEATURE_TEXT_MODELS,
            fetchTimeout: 8000,
            totalTimeout: 18000,
          });
        } catch (error) {
          console.warn("[buddies/agent] 功能联网检索失败，继续使用资料:", error?.message || error);
          return null;
        } finally {
          webSearchMs = Date.now() - searchStartedAt;
        }
      })()
    : Promise.resolve(null);

  const liveContextPromise = isInteractive
    ? loadBuddyLiveContext(req.user.id, buddyId, profile, customBuddy).catch((error) => {
        console.warn("[buddies/agent] live context failed:", error?.message || error);
        return "";
      })
    : Promise.resolve("");

  const knowledge = await knowledgePromise;
  const materialContext = knowledge.text || "";
  const knowledgeSources = knowledge.sources || [];
  let webContext = "";
  let webReferences = [];
  let referenceImagesPromise = null;
  const search = await webSearchPromise;
  if (search) {
    const paperSearch = isPaperGenerate;
    // 只用能直达正文的链接；头图抓取放在后台和模型生成并行，不再阻塞主结果。
    webReferences = sanitizeFeatureReferences(search.references, paperSearch
      ? { limit: 24, keepOrder: true, withQuality: true }
      : {});
    const referenceLines = webReferences
      .map((ref, index) => (paperSearch
        ? `${index + 1}. [${ref.quality || "公开来源"}] ${ref.title || ref.url}: ${ref.url}`
        : `${index + 1}. ${ref.title || ref.url}: ${ref.url}`))
      .join("\n");
    webContext = [
      String(search.answer || "").slice(0, paperSearch ? 9000 : 5000),
      referenceLines
        ? paperSearch
          ? `可引用外部来源（按可信度排序；正文引用必须使用对应编号 [n]；references[].url 只能从这里选，优先学术期刊/数据库、官方统计与政府/国际组织报告）：\n${referenceLines}`
          : `可直接打开原文的详情页（cards[].source_url 只能从这里选，优先与该卡片案例/条文对应）：\n${referenceLines}`
        : paperSearch
          ? "这次没有检索到可追溯的外部来源；外部数据、文献和链接一律标注「待核实」或留 null，绝不编造来源、DOI 或统计数字。"
          : "这次没有检索到可直接打开原文的详情页；链接字段一律填 null，不要用首页、栏目页或搜索结果页代替。",
    ].filter(Boolean).join("\n\n").slice(0, paperSearch ? 14000 : 6800);
    if (!paperSearch) {
      referenceImagesPromise = enrichFeatureReferences(search.references).catch(() => webReferences);
    }
  }
  const buddyMeta = customBuddy ? {
    name: customBuddy.name,
    expertise: customBuddy.expertise,
    custom: true,
    slogan: customBuddy.slogan,
    abilities: customBuddy.abilities,
    actions: customBuddy.actions,
    capabilities: customBuddy.capabilities,
    memory: customBuddy.memory,
    home: customBuddy.home && typeof customBuddy.home === "object"
      ? customBuddy.home
      : buildCustomHomeFallback(customBuddy),
    materialContext,
    knowledgeSources,
    materialCatalog: knowledge.catalog || "",
    materialTotal: knowledge.total || 0,
    materialUsed: Array.isArray(knowledge.used) ? knowledge.used : [],
    webContext,
    feature: feature ? {
      id: feature.id,
      label: feature.label,
      hint: feature.hint,
      instructions: feature.instructions,
      placeholder: feature.placeholder,
      web_research: feature.web_research !== false,
      mode: ["language", "paper", "paper_generate"].includes(feature.mode) ? feature.mode : "guide",
    } : null,
  } : {};
  // 用户已认领的其他搭子：让当前搭子知道自己可以把哪些内容接力给谁。
  const handoffTargets = listHandoffTargets(extra, buddyId);
  buddyMeta.handoffTargets = handoffTargets;
  // 自定义家庭健康搭子：让今日对话启用健康档案/用药 capture 与报告识别提示词。
  buddyMeta.family_doctor = Boolean(
    (customBuddy && looksLikeFamilyDoctorBuddy(customBuddy))
    || (profile?.state && typeof profile.state === "object" && profile.state.family_doctor)
  );

  // 搭子对话/解题支持图片与文件：先提取图片 OCR / 文件文本，再交给领域提示词
  const attachments = Array.isArray(payload.attachments) ? payload.attachments.slice(0, 3) : [];
  const hasAttachments = attachments.some((att) => att?.url || att?.file_url);
  const imageAttachments = attachments.filter(isImageAttachment);
  const readingImageParts = [];
  const wantsLedger = parsed.data.mode === "chat"
    && imageAttachments.length > 0
    && shouldParseLedgerImage({ customBuddy, text: lastUserText });
  if (hasAttachments && ["chat", "solve_locate", "run_parse", "read_parse", "paper", "parenting_archive", "parenting_growth", "family_health"].includes(parsed.data.mode)) {
    const parts = [];
    // 成长档案的照片往往是纯画面：让视觉模型描述孩子的动作与环境，而不是只做 OCR。
    const imageOptions = isParentingArchive
      ? { imageSystemPrompt: PARENTING_PHOTO_SYSTEM_PROMPT, imagePrompt: "请描述这张育儿照片里可观察到的成长细节。" }
      : (isFamilyHealth || (parsed.data.mode === "chat" && buddyMeta.family_doctor))
        ? { imageSystemPrompt: FAMILY_REPORT_IMAGE_SYSTEM_PROMPT, imagePrompt: FAMILY_REPORT_IMAGE_PROMPT }
        : {};
    for (const att of attachments) {
      // 记账单走专用视觉链路，避免再用通用 analyzeImage 重复识别一次图片
      if (wantsLedger && isImageAttachment(att)) continue;
      const text = await readAttachmentText({
        url: att.url || att.file_url,
        name: att.name || att.file_name,
        type: att.type || att.file_type,
        ...imageOptions,
      });
      if (text) {
        parts.push(text);
        if (buddyId === "reading" && isImageAttachment(att)) {
          readingImageParts.push({
            url: att.url || att.file_url,
            name: att.name || att.file_name || "书页图片",
            text,
          });
        }
      }
    }
    // 家庭医生要看体检/化验单，保留更多识别文字；其他模式仍按 6000 字控制上下文。
    const attachmentText = parts.join("\n\n").slice(0, isFamilyHealth ? 16000 : 6000);
    if (attachmentText) payload = { ...payload, attachment_text: attachmentText };
  }

  // 纸面/手写记账单：用专用视觉链路结构化，而不是把 OCR 文本直接丢给闲聊模型。
  let ledgerDraft = null;
  if (wantsLedger) {
    let ledgerTimeout = null;
    try {
      ledgerDraft = await Promise.race([
        parseLedgerImage({
          fileUrl: imageAttachments[0].url || imageAttachments[0].file_url,
          hint: lastUserText,
        }),
        new Promise((_, reject) => {
          ledgerTimeout = setTimeout(() => reject(new Error("LEDGER_TIMEOUT")), 30000);
        }),
      ]);
    } catch (error) {
      console.warn("[buddies/agent] 手写账单识别失败:", error?.message || error);
    } finally {
      if (ledgerTimeout) clearTimeout(ledgerTimeout);
    }
    if (ledgerDraft) {
      payload = { ...payload, ledger_context: buildLedgerContext(ledgerDraft) };
    } else {
      // 专用识别失败时再退回通用 OCR，至少让搭子能看到图片里的文字
      const parts = [];
      for (const att of imageAttachments) {
        const text = await readAttachmentText({
          url: att.url || att.file_url,
          name: att.name || att.file_name,
          type: att.type || att.file_type,
        }).catch(() => null);
        if (text) parts.push(text);
      }
      const attachmentText = parts.join("\n\n").slice(0, 6000);
      if (attachmentText) payload = { ...payload, attachment_text: attachmentText };
    }
  }

  // 读书搭子对话：用户报「《书》305/546 放入书架」或上传书页图片时，直接写回书架/读书笔记，
  // 不依赖模型提取，也不让用户等待一次额外生成。
  let readingPreset = null;
  if (buddyId === "reading" && parsed.data.mode === "chat") {
    try {
      const readingActions = [];
      const progressAction = parseReadingProgressRequest(lastUserText);
      if (progressAction) readingActions.push(progressAction);
      const bookHint = extractBookTitle(lastUserText, payload.attachment_text || "", profile.state?.current_book, profile.answers?.book);
      for (const image of readingImageParts.slice(0, 2)) {
        const noteAction = readingPageNoteAction({
          extractedText: image.text,
          book: bookHint,
          imageUrl: image.url,
          attachmentName: image.name,
        });
        if (noteAction) readingActions.push(noteAction);
      }
      if (readingActions.length > 0) {
        const actionResult = await applyBuddyModuleActions({
          userId: req.user.id,
          buddyId,
          actions: readingActions,
          requestText: `${lastUserText} 记录到读书笔记`,
          parenting: false,
        });
        if (actionResult.applied.length > 0) {
          const progressApplied = actionResult.applied.find((item) => item.type === "reading_update_progress");
          const noteApplied = actionResult.applied.find((item) => item.type === "reading_add_note");
          const detailParts = [];
          if (progressApplied && progressAction) {
            detailParts.push(`《${progressAction.book}》第 ${progressAction.page}${progressAction.total_pages ? ` / ${progressAction.total_pages}` : ""} 页`);
          }
          if (noteApplied) detailParts.push("已存入读书笔记");
          const detail = detailParts.join(" · ");
          const replyLines = [];
          if (progressApplied && progressAction) {
            replyLines.push(`已经把《${progressAction.book}》放进书架·在读，记到第 ${progressAction.page}${progressAction.total_pages ? ` / ${progressAction.total_pages}` : ""} 页了。`);
          }
          if (noteApplied) {
            const noteBook = String(noteApplied?.detail || "").match(/《([^》]+)》/)?.[1] || bookHint;
            replyLines.push(`这页读书内容我看清了，已经存进读书笔记${noteBook ? `（《${noteBook}》）` : ""}。`);
          }
          const receipt = progressApplied
            ? {
                kind: "reading_update_progress",
                title: noteApplied ? "已更新书架进度并存入读书笔记" : "已更新书架进度",
                detail,
              }
            : { kind: "reading_add_note", title: "已存入读书笔记", detail };
          const asksQuestion = /[?？]|什么意思|怎么理解|解释|分析|讲讲|为什么|怎么看|如何理解|作者想表达|帮我看看/.test(lastUserText);
          if (!asksQuestion) {
            return res.json({
              data: {
                reply: replyLines.join("") || "已经帮你记进读书搭子了。",
                capture: null,
                proposal: null,
                handoff: null,
                task: null,
                buddy_receipt: receipt,
                buddy_updated: { id: buddyId },
              },
            });
          }
          readingPreset = { receipt, noteSaved: Boolean(noteApplied), prefix: replyLines.join("") };
        }
      } else if (imageAttachments.length > 0 && !progressAction) {
        const asksQuestion = /[?？]|什么意思|怎么理解|解释|分析|讲讲|为什么|怎么看|如何理解|作者想表达|帮我看看/.test(lastUserText);
        if (!asksQuestion) {
          return res.json({
            data: {
              reply: "这张书页图片我暂时没识别出文字。可以换一张更清晰、正面的照片，或把书页文字直接发给我，我再帮你存进读书笔记。",
              capture: null,
              proposal: null,
              handoff: null,
              task: null,
            },
          });
        }
      }
    } catch (error) {
      console.warn("[buddies/agent] 读书写回失败:", error?.message || error);
    }
  }

  // 成立小组 / 拉伙伴一起做：本地秒回一个可确认的协同小组提案，不走慢模型
  if (parsed.data.mode === "chat") {
    const groupIntent = detectBuddyGroupIntent(lastUserText);
    if (groupIntent) return res.json({ data: groupIntent });
  }

  // 复杂问题（小组/规划/备考/长文本/带附件）用旗舰模型换专业度；短闲聊继续走快速模型
  const isComplex =
    hasAttachments ||
    lastUserText.length > (buddyId === "travel" ? 120 : 60) ||
    // 旅游的「规划/安排」由独立的行程生成器接手，聊天本身用快速模型回一句即可，
    // 避免用户在等行程图时还被 K3 的 15-30 秒拖着
    (buddyId !== "travel" && /(小组|协同|计划|规划|方案|目标|考公|考研|英语|数学|复习|安排|成立|创建|跑步|跑量|配速|半马|全马|马拉松|伤痛|膝盖)/.test(lastUserText));
  // 行程/灵感是结构化生成：K2.7 code-highspeed 通常 6-10 秒出 JSON；
  // 行程信息更丰富，单独给更大的输出预算和稍长超时；超时/失败自动切 DeepSeek。
  const isItinerary = parsed.data.mode === "itinerary";
  const isExpand = parsed.data.mode === "expand";
  const isFeature = parsed.data.mode === "feature" || parsed.data.mode === "paper" || isPaperGenerate;
  const paperGenerateDraft = isPaperGenerate && String(payload.action || "") === "draft";
  const paperGenerateMaxTokens = paperGenerateDraft ? 10000 : 6000;
  const paperGenerateFetchTimeout = paperGenerateDraft ? 24000 : 18000;
  const paperGenerateEndpointTimeouts = paperGenerateDraft
    ? { primary: 24000, fallback: 18000, deepseek: 42000 }
    : { primary: 18000, fallback: 14000, deepseek: 32000 };
  const paperGenerateOuterTimeout = 55000;
  const isStructured = ["itinerary", "inspiration"].includes(parsed.data.mode);
  const structuredMaxTokens = isItinerary ? 8000 : 4000;
  // K2.7 在长 JSON 上经常想很久；给 Kimi 3 秒先试，超时立刻走 DeepSeek。
  // DeepSeek 生成完整行程约 6 秒，给它 15 秒窗口，避免被 Kimi 的短超时一起截断。
  const structuredFetchTimeout = isItinerary ? 15000 : 12000;
  const structuredEndpointTimeouts = isItinerary ? { primary: 3000, fallback: 3000, deepseek: 15000 } : undefined;
  const structuredOuterTimeout = isItinerary ? 22000 : 20000;
  // 智能功能要输出多条法条/案例详情：先走快速 JSON 模型，并给足输出预算。
  // 预算太小会在 detail/action 写到一半被截断，JSON 不合法后重试，体感就是又慢又兜底。
  const featureMaxTokens = 8000;
  const featureFetchTimeout = 16000;
  const featureEndpointTimeouts = { primary: 16000, fallback: 12000, deepseek: 25000 };
  const featureOuterTimeout = 48000;
  // 论文逐句分析要一次输出几十条 flags + refs + rewrites，单独给更大的预算；
  // 总超时仍控制在网关的 60 秒以内。
  const isPaperMode = parsed.data.mode === "paper";
  const isPaperSelection = isPaperMode && String(payload.action || "") === "sentence";
  // 选区检索只需要一小段文献 + 改写；不要让 Kimi 两次各等 20 秒才切 DeepSeek。
  const paperMaxTokens = isPaperSelection ? 8000 : 10000;
  const paperFetchTimeout = isPaperSelection ? 10000 : 20000;
  const paperEndpointTimeouts = isPaperSelection
    ? { primary: 9000, fallback: 7000, deepseek: 30000 }
    : { primary: 20000, fallback: 18000, deepseek: 40000 };
  const paperOuterTimeout = isPaperSelection ? 45000 : 55000;
  const useFast = isInteractive && !isComplex && !isFeature;

  if (isInteractive) {
    const liveContext = await liveContextPromise;
    if (liveContext) {
      payload = { ...payload, context: [payload.context, liveContext].filter(Boolean).join("；") };
    }
  }
  const built = buildAgentPrompt(buddyId, parsed.data.mode, payload, personaTone, profile.answers, buddyMeta);
  if (!built) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "未知的技能模式" });
  }
  const generationStartedAt = Date.now();
  try {
    const data = await Promise.race([
      invokeKimiText({
        prompt: built.prompt,
        systemPrompt: built.systemPrompt,
        responseJsonSchema: true,
        models: isParentingArchive ? FAST_TEXT_MODELS : isStructured ? STRUCTURED_TEXT_MODELS : isFeature ? FEATURE_TEXT_MODELS : useFast ? FAST_TEXT_MODELS : undefined,
        // Kimi K3 / K2.7 的推理 token 也占输出预算，预算太小会返回空内容；
        // 留足预算，失败时再由 callKimiChat 切 DeepSeek
        maxTokens: isParentingGrowth ? 8000 : isFamilyHealth || isHandoff ? 6000 : isParentingArchive ? 1600 : isStructured ? structuredMaxTokens : isPaperGenerate ? paperGenerateMaxTokens : isPaperMode ? paperMaxTokens : isFeature ? featureMaxTokens : isExpand ? 3000 : useFast ? 1500 : 2500,
        fetchTimeout: isParentingGrowth ? 45000 : isFamilyHealth || isHandoff ? 40000 : isParentingArchive ? 25000 : isStructured ? structuredFetchTimeout : isPaperGenerate ? paperGenerateFetchTimeout : isPaperMode ? paperFetchTimeout : isFeature ? featureFetchTimeout : isExpand ? 30000 : useFast ? 20000 : 45000,
        endpointFetchTimeouts: isStructured ? structuredEndpointTimeouts : isPaperGenerate ? paperGenerateEndpointTimeouts : isPaperMode ? paperEndpointTimeouts : isFeature ? featureEndpointTimeouts : undefined,
      }),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("AGENT_TIMEOUT")),
          isParentingGrowth ? 55000 : isFamilyHealth ? 80000 : isHandoff ? 50000 : isParentingArchive ? 30000 : isStructured ? structuredOuterTimeout : isPaperGenerate ? paperGenerateOuterTimeout : isPaperMode ? paperOuterTimeout : isFeature ? featureOuterTimeout : isExpand ? 40000 : useFast ? 28000 : 60000
        )
      ),
    ]);
    if (isHandoff) {
      return res.json({
        data: {
          ...sanitizeHandoffPlan(data),
          generated_at: new Date().toISOString(),
        },
      });
    }
    if (isFamilyHealth) {
      const sanitized = sanitizeFamilyHealth(data, familyHealthAction);
      applyFamilyHealthSafety(sanitized, {
        action: familyHealthAction,
        request: `${payload.request || payload.message || ""}${payload.attachment_text ? `\n${payload.attachment_text}` : ""}`,
      });
      return res.json({
        data: {
          ...sanitized,
          generated_at: new Date().toISOString(),
        },
      });
    }
    if (isParentingGrowth) {
      return res.json({ data: { ...sanitizeParentingGuidance(data), generated_at: new Date().toISOString() } });
    }
    if (isParentingArchive) {
      return res.json({ data: sanitizeParentingArchiveReply(data) });
    }
    if (parsed.data.mode === "solve_locate" && payload.attachment_text) {
      return res.json({ data: { ...(data && typeof data === "object" ? data : {}), problem_text: payload.attachment_text } });
    }
    if (parsed.data.mode === "paper_generate") {
      const action = String(payload.action || "") === "draft" ? "draft" : "outline";
      const result = sanitizePaperGenerationResult(data, { action });
      const isLowQualitySource = (url) => Boolean(url) && classifyPaperSource(url).tier === "low";
      // 给参考文献和数据来源标注可信度分级，并挡掉内容农场/问答社区等低可信链接。
      result.references = result.references
        .map((ref) => ({
          ...ref,
          quality: ref.quality || (ref.url ? classifyPaperSource(ref.url).label : ""),
        }))
        .filter((ref) => !isLowQualitySource(ref.url));
      result.data_sources = result.data_sources
        .map((item) => ({
          ...item,
          quality: item.quality || (item.url ? classifyPaperSource(item.url).label : ""),
        }))
        .filter((item) => !isLowQualitySource(item.url));
      const enrichStartedAt = Date.now();
      try {
        await enrichPaperResult({ literature: result.references }, {
          query: String(payload.topic || "").slice(0, 300),
          limit: 6,
        });
      } catch (error) {
        console.warn("[buddies/agent] 论文生成文献元数据补全失败，保留 AI 结果:", error?.message || error);
      }
      // Crossref 补全链接后再次补上可信度标签。
      result.references = result.references.map((ref) => ({
        ...ref,
        quality: ref.quality || (ref.url ? classifyPaperSource(ref.url).label : ""),
      }));
      // 把外部检索到的可追溯高质量来源补充进参考文献，保证数据与文献能核对。
      const knownUrls = new Set(result.references.map((ref) => ref.url).filter(Boolean));
      const searchPool = Array.isArray(search?.references) ? search.references : [];
      for (const rawRef of searchPool) {
        if (result.references.length >= 24) break;
        const ref = sanitizePaperReference(rawRef, { conclusionMax: 300 });
        if (!ref.url || knownUrls.has(ref.url) || isLowQualitySource(ref.url)) continue;
        const info = classifyPaperSource(ref.url);
        knownUrls.add(ref.url);
        result.references.push({
          ...ref,
          title: ref.title || "来源",
          source: ref.source || ref.title || "",
          quality: ref.quality || info.label || "",
        });
      }
      // 模型没有单列数据来源时，用高可信检索来源兜底，保证专业性依据可见。
      if (result.data_sources.length === 0) {
        const seenSources = new Set();
        result.data_sources = result.references
          .filter((ref) => {
            if (!ref.url || seenSources.has(ref.url)) return false;
            const info = classifyPaperSource(ref.url);
            if (!["official", "academic", "institution"].includes(info.tier)) return false;
            seenSources.add(ref.url);
            return true;
          })
          .slice(0, 6)
          .map((ref) => {
            const info = classifyPaperSource(ref.url);
            return {
              name: ref.title || ref.source || "外部来源",
              publisher: ref.source || ref.authors || "",
              year: ref.year || "",
              url: ref.url,
              quality: ref.quality || info.label,
              source_type: info.tier,
              usage: "外部检索来源，可用于支撑相关论点或数据（请以原文核对年份与口径）",
            };
          });
      }
      if (result.professional_advice.length === 0) {
        result.professional_advice = [
          result.data_sources.length > 0
            ? "文中涉及的数据请按「数据来源」核对发布机构、年份与统计口径，再写入正文并标注引用。"
            : "涉及具体数据时优先补充国家统计局、部委或国际组织发布的原始统计与年鉴，避免使用二手转述。",
          "研究方法一节建议写清样本/数据来源、分析方法和适用范围，并说明局限。",
          "参考文献优先选用同行评议期刊、官方报告与权威机构发布，并统一引用格式。",
        ];
      }
      const enrichedReferences = referenceImagesPromise
        ? await referenceImagesPromise.catch(() => webReferences)
        : webReferences;
      console.log(
        `[buddies/agent] paper_generate ${buddyId}/${action} done: search=${webSearchMs}ms generate=${Date.now() - generationStartedAt}ms enrich=${Date.now() - enrichStartedAt}ms materials=${knowledge.used?.length || 0}/${knowledge.total || 0} refs=${enrichedReferences.length} sources=${result.data_sources.length}`
      );
      return res.json({
        data: {
          ...result,
          materials: Array.isArray(knowledge.used) ? knowledge.used : [],
          material_total: Number(knowledge.total) || 0,
          web_references: sanitizeFeatureReferences(enrichedReferences, { limit: 24, keepOrder: true, withQuality: true }),
          generated_at: new Date().toISOString(),
        },
      });
    }
    if (parsed.data.mode === "paper") {
      const result = sanitizePaperResult(data);
      const enrichStartedAt = Date.now();
      try {
        await enrichPaperResult(result, {
          query: String(payload.sentence || payload.query || "").slice(0, 600),
          limit: 4,
        });
      } catch (error) {
        console.warn("[buddies/agent] 论文文献元数据补全失败，保留 AI 结果:", error?.message || error);
      }
      // 论文里明确要「上传的原文全文」时，附上资料定位，右侧直接展开，不再只看摘要。
      if (fullTextIntent) {
        const fullTextRef = await resolveFullTextRef({
          userId: req.user.id,
          buddyId,
          featureId: feature.id,
          query: String(payload.query || payload.sentence || "").slice(0, 600),
          references: result.literature,
          preferMaterial: true,
        });
        if (fullTextRef) result.full_text_ref = fullTextRef;
      }
      const enrichedReferences = referenceImagesPromise
        ? await referenceImagesPromise.catch(() => webReferences)
        : webReferences;
      console.log(
        `[buddies/agent] paper ${buddyId}/${feature.id} done: search=${webSearchMs}ms generate=${Date.now() - generationStartedAt}ms enrich=${Date.now() - enrichStartedAt}ms refs=${enrichedReferences.length}`
      );
      return res.json({
        data: {
          ...result,
          references: sanitizeFeatureReferences(enrichedReferences),
        },
      });
    }
    if (feature) {
      // 允许复用上一版已经核验过的详情页链接（前端点击推荐问题时带上来），但不能放宽到泛链接。
      const focusReferences = Array.isArray(payload.focus_references) ? payload.focus_references.slice(0, 10) : [];
      const artifact = ensureTraceableFeatureSources(
        sanitizeFeatureArtifact(data?.artifact, { fullText: fullTextIntent }),
        [...webReferences, ...focusReferences]
      );
      // 用户要「全文/原文」时附上可读取的原文定位：优先已上传资料，其次来源详情页。
      if (artifact && fullTextIntent) {
        const fullTextRef = await resolveFullTextRef({
          userId: req.user.id,
          buddyId,
          featureId: feature.id,
          query: lastUserText,
          artifact,
          references: [...webReferences, ...focusReferences],
        });
        if (fullTextRef) artifact.full_text_ref = fullTextRef;
      }
      const reply = String(data?.reply || data?.text || artifact?.subtitle || "").trim().slice(0, 4000);
      // 头图抓取和模型生成并行；生成结束时通常已经完成，没完成也不会再多等。
      const enrichedReferences = referenceImagesPromise
        ? await referenceImagesPromise.catch(() => webReferences)
        : webReferences;
      console.log(
        `[buddies/agent] feature ${buddyId}/${feature.id} done: search=${webSearchMs}ms generate=${Date.now() - generationStartedAt}ms refs=${enrichedReferences.length}`
      );
      return res.json({
        data: {
          reply,
          translation: feature.mode === "language" ? String(data?.translation || "").trim().slice(0, 1200) : "",
          artifact,
          references: sanitizeFeatureReferences(enrichedReferences),
        },
      });
    }
    // 模型提出的接力建议过白名单：目标必须是用户已认领的搭子，条目不能为空。
    if (parsed.data.mode === "chat" && data && typeof data === "object") {
      // 聊天里明确要全文时，也把已上传原文接住；前端按 material_id 展开完整内容。
      let fullTextRef = null;
      if (fullTextIntent && customBuddy) {
        try {
          const material = await findBuddyFullTextSource({
            userId: req.user.id,
            buddyId,
            query: lastUserText,
          });
          if (material) {
            fullTextRef = {
              type: "material",
              material_id: material.material_id,
              name: material.name,
              chars: material.chars,
            };
          }
        } catch (error) {
          console.warn("[buddies/full-text] 聊天读取上传资料失败:", error?.message || error);
        }
      }
      const readingExtra = readingPreset
        ? {
            buddy_receipt: readingPreset.receipt,
            buddy_updated: { id: buddyId },
            ...(readingPreset.noteSaved && data.capture?.kind === "reading_log" ? { capture: null } : {}),
            ...(readingPreset.prefix && !String(data.reply || "").includes("读书笔记")
              ? { reply: `${readingPreset.prefix}\n\n${String(data.reply || "")}`.trim() }
              : {}),
          }
        : {};
      return res.json({
        data: {
          ...data,
          handoff: sanitizeHandoffSuggestion(data.handoff, handoffTargets),
          ledger: ledgerDraft || null,
          full_text_ref: fullTextRef,
          ...readingExtra,
        },
      });
    }
    return res.json({ data });
  } catch (error) {
    console.error(`[buddies/agent] ${buddyId}/${parsed.data.mode} failed:`, error?.message || error);
    if (isInteractive && parsed.data.mode === "paper_generate") {
      const action = String(payload.action || "") === "draft" ? "draft" : "outline";
      console.warn(
        `[buddies/agent] paper_generate ${buddyId}/${action} degraded: search=${webSearchMs}ms generate=${Date.now() - generationStartedAt}ms reason=${error?.message || error}`
      );
      const refs = sanitizeFeatureReferences(webReferences);
      return res.json({
        data: {
          ...sanitizePaperGenerationResult({
            reply: "这次要生成的内容比较长，还没一次整理完；主题和已选资料都保留着，可以再点一次重试。",
            title: String(payload.topic || "").slice(0, 120),
            references: refs.map((ref) => ({ title: ref.title || "来源", url: ref.url, source: ref.title || "" })),
          }, { action }),
          materials: Array.isArray(knowledge.used) ? knowledge.used : [],
          material_total: Number(knowledge.total) || 0,
          web_references: refs,
          degraded: true,
        },
      });
    }
    if (isInteractive && parsed.data.mode === "paper") {
      console.warn(
        `[buddies/agent] paper ${buddyId}/${feature.id} degraded: search=${webSearchMs}ms generate=${Date.now() - generationStartedAt}ms reason=${error?.message || error}`
      );
      const refs = sanitizeFeatureReferences(webReferences);
      const degraded = {
        reply: "这次分析有点长，我先把你上传的论文接住了。可以重试，或先选中具体句子让我逐句补文献。",
        title: "论文分析 · 已接住",
        literature: refs.slice(0, 4).map((ref) => ({
          title: ref.title || "来源",
          authors: "",
          year: "",
          conclusion: "",
          url: ref.url,
          source: ref.title || "",
        })),
        sentence_flags: [],
        sentence_detail: null,
        next_section: null,
        continuation: "",
        references: refs,
        degraded: true,
      };
      if (fullTextIntent) {
        const fullTextRef = await resolveFullTextRef({
          userId: req.user.id,
          buddyId,
          featureId: feature.id,
          query: String(payload.query || payload.sentence || "").slice(0, 600),
          references: degraded.literature,
          preferMaterial: true,
        });
        if (fullTextRef) degraded.full_text_ref = fullTextRef;
      }
      return res.json({ data: degraded });
    }
    if (isInteractive && isHandoff) {
      return res.json({
        data: {
          ...sanitizeHandoffPlan({
            title: "这次没生成完",
            summary: "模型暂时没有返回完整方案，可以重试一次。交接内容已经保存在目标搭子的接力卡里。",
          }),
          failed: true,
        },
      });
    }
    if (isInteractive && isFamilyHealth) {
      // 家庭健康结果没生成成功时也要接住用户：明确重试，危急情况直接引导急诊/120。
      console.warn(`[buddies/agent] family_health ${buddyId}/${familyHealthAction} degraded: ${error?.message || error}`);
      const fallback = sanitizeFamilyHealth({
        title: "这次没整理完",
        summary: "网络或模型暂时没有返回结果，可以稍后重试。如果症状紧急或持续加重，请直接就医或拨打 120。",
        urgency: "yellow",
        risk_level: "medium",
        red_flags: [],
      }, familyHealthAction);
      return res.json({ data: { ...fallback, failed: true } });
    }
    if (isInteractive && feature) {
      // 功能模式失败时不能退回到「你先告诉我最想解决哪一步」——用户已经说得很具体了。
      // 保留已检索到的来源，给一版可继续操作的降级结果。
      console.warn(
        `[buddies/agent] feature ${buddyId}/${feature.id} degraded: search=${webSearchMs}ms generate=${Date.now() - generationStartedAt}ms reason=${error?.message || error}`
      );
      const degraded = buildFeatureDegradedPayload({ feature, lastUserText, webReferences });
      // 即使模型超时，用户要的全文也要接住：上传资料或来源原文仍然直接可读。
      if (fullTextIntent && degraded?.artifact) {
        const fullTextRef = await resolveFullTextRef({
          userId: req.user.id,
          buddyId,
          featureId: feature.id,
          query: lastUserText,
          artifact: degraded.artifact,
          references: webReferences,
        });
        if (fullTextRef) degraded.artifact.full_text_ref = fullTextRef;
      }
      return res.json({ data: degraded });
    }
    if (isInteractive) {
      // 兜底也要接住用户刚才说的话，而不是给一句通用话术
      const snippet = String(lastUserText || "").trim().slice(0, 24);
      const ledgerFallback = ledgerDraft
        ? {
            reply: ledgerDraft.entries.length
              ? `账单我看清了：${ledgerDraft.entries.length} 笔，支出 ${ledgerDraft.totals.expense} 元，收入 ${ledgerDraft.totals.income} 元。${ledgerDraft.warnings.length ? "有几处需要你核对，确认无误后保存到账本。" : "核对明细后可以保存到账本。"}`
              : "这张记账单我没看清，能不能重拍一张完整、正面、没有反光的照片？",
            ledger: ledgerDraft,
          }
        : null;
      return res.json({
        data:
          parsed.data.mode === "greeting"
            ? { text: "我在。今天先挑一件最想推进的事，我们从最小的一步开始。" }
            : {
                ...(ledgerFallback || {
                  reply: snippet
                    ? `我在。刚才没来得及把「${snippet}${lastUserText.length > 24 ? "…" : ""}」完整展开——你先告诉我最想先解决哪一步，我马上接着答。`
                    : "我在。刚才想得有点久——先告诉我你现在最想先解决哪一步，我马上接着答。",
                }),
                ...(readingPreset
                  ? {
                      ...(readingPreset.prefix ? { reply: readingPreset.prefix } : {}),
                      buddy_receipt: readingPreset.receipt,
                      buddy_updated: { id: buddyId },
                    }
                  : {}),
              },
        degraded: true,
      });
    }
    return res.status(502).json({ error: "AGENT_FAILED", message: "搭子走神了，再试一次" });
  }
});

/* =====================================================================
   主聊天框 @搭子：从首页通用对话直接路由到某颗搭子
   - 复用搭子人格、领域档案、专属资料、实时上下文和 capture 提取
   - 附件复用搭子对话的 OCR；漏提取时用 run_parse / read_parse 兜底
   ===================================================================== */

/** 早起意图：只认「我起床了 / 起来了 / 醒了」，躲开「看起来 / 想起来 / 你醒了吗」这类误判 */
function isWakeIntent(rawText) {
  const text = String(rawText || "");
  if (!text) return false;
  if (/(不想|没起|还没|赖床|再睡|起不来|不打卡|别打卡)/.test(text)) return false;
  const cleaned = text.replace(/(看起来|听起来|想起来|做起来|说起来|读起来|用起来|拿起来|站起来|坐起来|好起来)/g, "");
  const hasSelf = /(^|[，,。！!\s])(我|俺|咱)/.test(cleaned);
  const hasWake = /(起床|起来了|醒来|醒了|睡醒)/.test(cleaned);
  const shortWake = /^(起床了|醒了|起来了|刚起床|刚起来|刚醒|刚刚起床|刚刚起来|刚刚醒)(?!吗|呢|没|[?？])/.test(cleaned.trim());
  return (hasSelf && hasWake) || shortWake;
}

function hasParentingMeasurementIntent(text, fileText = "") {
  const source = `${text || ""} ${fileText || ""}`.trim();
  if (!source || !/(身高|体重|生长曲线|成长曲线|生长发育|身长)/.test(source)) return false;
  const hasMeasurement = /(\d+(?:\.\d+)?\s*(?:cm|厘米|公分|kg|公斤|千克|斤))|((?:身高|体重|身长)[^0-9]{0,8}\d+)/i.test(source);
  if (hasMeasurement) return true;
  // 明确说要记到成长曲线，或上传了生长记录文件，都交给育儿搭子继续识别。
  if (/(记录|记到|记进|录入|同步|更新)/.test(source) && /(成长曲线|生长曲线)/.test(source)) return true;
  return Boolean(fileText) && /(记录|记到|记进|录入|同步|更新|成长|生长)/.test(source);
}

function hasRunningDataIntent(text, fileText = "") {
  const source = `${text || ""} ${fileText || ""}`.trim();
  if (!source || !/(跑步|晨跑|夜跑|跑量|配速|公里|km|马拉松|半马|全马)/i.test(source)) return false;
  const hasData = /(\d+(?:\.\d+)?\s*(?:公里|km|千米))|(\d+(?:\.\d+)?\s*(?:分钟|小时|分))|(配速|心率|步频|千卡|kcal)/i.test(source);
  const hasRecordIntent = /(记录|录入|截图|图片|文件|上传|数据|同步|打卡)/.test(source);
  return hasData || hasRecordIntent;
}

function hasStudyDataIntent(text) {
  const source = String(text || "");
  if (!/(学习|复习|刷题|背单词|做题|上网课|看网课)/.test(source)) return false;
  if (!/(\d+\s*(分钟|小时|道题|页|个单词|节))/.test(source)) return false;
  return /(今天|刚刚|已经|完成|学了|学完|复习了|做了|打卡|记录)/.test(source);
}

const COMPANION_ACTION_INTENT_RE = /(记录|录入|记下|记一下|记到|记进|同步|更新|加入|加到|添加|安排|打卡|开始|进行|练习|保存|写进|存到|放进|帮我|请|现在)/;

/** 解析主聊天要接手的搭子：显式 @ 选择优先，其次是正文里的搭子名 / 功能诉求 / 明显领域数据 */
export async function resolveCompanionBuddyId(userId, rawText, explicitBuddyId = null, attachments = []) {
  try {
    const { extra } = await readExtraFields(userId);
    const profiles = extra.buddy_profiles && typeof extra.buddy_profiles === "object" ? extra.buddy_profiles : {};
    const activeIds = Object.keys(profiles).filter((id) => profiles[id]?.status === "active");
    if (explicitBuddyId && activeIds.includes(explicitBuddyId)) return explicitBuddyId;
    const text = String(rawText || "");
    const fileText = (Array.isArray(attachments) ? attachments : [])
      .map((att) => `${att?.name || ""} ${att?.type || ""}`)
      .join(" ");
    if (!text && !fileText) return null;

    const detailOf = (id) => {
      const custom = getCustomBuddy(extra, id);
      return { id, custom, profile: profiles[id], name: custom?.name || BUDDY_NAMES[id] || "" };
    };
    const findActive = (predicate) => activeIds.find((id) => predicate(detailOf(id), id));
    const isPsychology = ({ custom, profile }) => Boolean(
      (custom && looksLikePsychologyBuddy(custom))
      || (profile?.state && typeof profile.state === "object" && profile.state.psychology)
    );
    const isParenting = ({ custom, profile }) => Boolean(
      (custom && looksLikeParentingBuddy(custom))
      || (profile?.state && typeof profile.state === "object" && profile.state.parenting)
    );
    const isFamilyDoctor = ({ custom, profile }) => Boolean(
      (custom && looksLikeFamilyDoctorBuddy(custom))
      || (profile?.state && typeof profile.state === "object" && profile.state.family_doctor)
    );
    const isDestiny = ({ custom, profile }) => Boolean(
      (custom && looksLikeDestinyBuddy(custom))
      || (profile?.state && typeof profile.state === "object" && profile.state.destiny)
    );
    const isTarot = ({ custom, profile, name }) => Boolean(
      (custom && looksLikeTarotBuddy(custom))
      || (profile?.state && typeof profile.state === "object" && profile.state.tarot)
      || /塔罗/.test(name || "")
    );
    const isByDomain = (domainRe) => ({ custom, name }) => {
      if (domainRe.test(name || "")) return true;
      if (!custom) return false;
      const core = [
        custom.name,
        custom.slogan,
        custom.expertise,
        ...(Array.isArray(custom.modules) ? custom.modules.flatMap((m) => [m?.label, m?.hint]) : []),
      ].filter(Boolean).join(" ");
      return domainRe.test(core);
    };

    // 1) 明确点名搭子名 / 去掉「搭子、助手」后的简称 + 操作意图
    for (const id of activeIds) {
      const { name } = detailOf(id);
      if (!name) continue;
      if (text.includes(name)) return id;
      const alias = name.replace(/(搭子|助手)$/g, "").trim();
      if (alias.length >= 2 && alias !== name && text.includes(alias) && COMPANION_ACTION_INTENT_RE.test(text)) {
        return id;
      }
    }

    // 2) 心理搭子：自我照见、倾诉、心理测试等直接交给心理搭子
    if (/(自我照见|照见练习|认知更新练习|心理测试|趣味测试|做个测试|来一个测试|测一测|测测我|心理测评|倾诉|心事|心理支持|情绪陪伴|想被听见|心里.*(乱|堵|难受|不舒服)|陪我聊聊|想聊聊)/.test(text)) {
      const id = findActive(isPsychology);
      if (id) return id;
    }

    // 2.5) 塔罗搭子：抽牌、牌阵、塔罗问答优先于命理/其他领域
    if (/(塔罗|牌阵|抽牌|抽一张|抽三张|洗牌|翻牌|解牌|牌义|正逆位|大阿尔克那|大阿卡纳|阿尔克那|阿卡纳|韦特|tarot)/i.test(text)) {
      const id = findActive(isTarot);
      if (id) return id;
    }

    // 3) 育儿成长：身高体重 / 成长曲线 / 成长档案 / 发热与喂养
    if (hasParentingMeasurementIntent(text, fileText)
      || /(成长曲线|生长曲线|成长档案|育儿档案|育儿)/.test(text)
      || /(孩子|宝宝|婴儿|幼儿).*(发烧|发热|咳嗽|呛|外伤|过敏|辅食|喂养|发育|身高|体重|睡眠|成长|疫苗)/.test(text)) {
      const id = findActive(isParenting);
      if (id) return id;
    }

    // 4) 家庭医生：报告血压、血糖、体温等指标，或明确要记进健康档案
    const healthData = /(血压\s*\d{2,3}\s*[\/\-]\s*\d{2,3}|\d+(?:\.\d+)?\s*(?:mmol\/L|mmHg|℃|度|kg|公斤|斤))/i.test(text);
    const healthRecord = /(血压|血糖|体温|心率|用药|吃药|服药|体检|化验|体检报告|健康档案|家庭健康|家庭医生|家人.*(健康|指标))/.test(text)
      && (COMPANION_ACTION_INTENT_RE.test(text) || healthData || /(健康档案|家庭健康|体检报告|家庭医生|看看|查看|最近|怎么|要不要|正常|注意)/.test(text))
      && !/(跑步|晨跑|夜跑|配速|公里|km|马拉松|半马|全马)/i.test(text);
    if (healthRecord) {
      const id = findActive(isFamilyDoctor);
      if (id) return id;
    }

    // 5) 命理搭子：问事 / 排盘 / 解梦 / 黄历 / 每日一签 / 马前课等直接交给命理搭子
    if (/(问事|起卦|排盘|解梦|梦见|梦到|流年|合盘|择日|奇门|六爻|梅花易数|大六壬|命盘|今日运势|今天运势|今天的?运势|(今天|今日).*(宜忌|宜什么|忌什么|运气|运势|幸运色|冲煞|冲什么|煞什么)|黄历|通胜|值日星宿|二十八宿|每日一签|今日一签|马前课|小六壬|八字|四柱|紫微)/.test(text)) {
      const id = findActive(isDestiny);
      if (id) return id;
    }

    // 6) 教陪搭子：作业、批改、错题、答疑
    if (/(作业|批改|错题|讲题|答疑|教陪|陪学|背诵|听写)/.test(text)) {
      const id = activeIds.includes("tutor") ? "tutor" : findActive(isByDomain(/(教陪|陪学|作业辅导)/));
      if (id) return id;
    }

    // 7) 跑步 / 学习 / 早起 / 旅游
    if (hasRunningDataIntent(text, fileText) || (
      /(跑步|晨跑|夜跑|跑量|配速|马拉松|半马|全马|跑步记录|跑步数据|最近跑步|本周跑步|这周跑步|跑了多少|训练记录)/.test(text)
      && /(记录|录入|记到|记进|打卡|同步|看看|查看|多少|怎么样|数据)/.test(text)
    )) {
      const id = activeIds.includes("running") ? "running" : findActive(isByDomain(/(跑步|马拉松|半马|全马)/));
      if (id) return id;
    }
    if (hasStudyDataIntent(text)
      || /(学习进度|学习情况|学习周报|学习记录|本周学习|这周学习|学了多久|学习数据|学习打卡|打卡情况)/.test(text)
      || /(番茄钟|专注计时|倒计时|学习计划|学习安排|今日学习|今天有哪些学习|今天.*学习任务|学习任务|进度快了|进度慢了)/.test(text)) {
      const id = activeIds.includes("study") ? "study" : findActive(isByDomain(/(学习|备考|刷题|考研|考公|学习计划)/));
      if (id) return id;
    }
    if (isWakeIntent(text)) {
      const id = activeIds.includes("morning") ? "morning" : findActive(isByDomain(/(早起|起床|作息|睡眠)/));
      if (id) return id;
    }
    if (
      /(读了|读到|读完|看完|书页|读书|阅读|在看|正在看|看到.{0,6}\d+\s*页|书架|想读|书单|讲书)/.test(text)
      && (/(\d+\s*(分钟|页|章|本))/.test(text)
        || /(记录|记一下|记到|记进|录入|同步|加入|加到|更新|打卡|书架|想读|书单|截图|图片|上传)/.test(text))
    ) {
      const id = activeIds.includes("reading") ? "reading" : findActive(isByDomain(/(读书|阅读|书架|讲书)/));
      if (id) return id;
    }
    if (/(书架|在读|想读|读完|读书笔记|阅读进度|读书进度|读到哪|在读什么|读书随想|阅读记录)/.test(text)) {
      const id = activeIds.includes("reading") ? "reading" : findActive(isByDomain(/(读书|阅读|书架|讲书)/));
      if (id) return id;
    }
    if (/(旅行|旅游|行程|行前清单|行李清单|旅行攻略|旅游攻略|当地灵感|去哪玩|去哪旅行|几天.*(玩|游))/.test(text)
      && (/(记录|记下|记到|记进|加入|加到|添加|安排|更新|保存|清单|规划|排一版|排一下|攻略|行程|灵感|推荐|看看|查看|几天)/.test(text) || /(去|到).{1,12}(玩|旅游|旅行|度假)/.test(text))) {
      const id = activeIds.includes("travel") ? "travel" : findActive(isByDomain(/(旅行|旅游|行程)/));
      if (id) return id;
    }

    // 8) 其他自建搭子：正文提到它的专业/模块关键词，并带有操作或启用意图
    if (COMPANION_ACTION_INTENT_RE.test(text)) {
      for (const id of activeIds) {
        const detail = detailOf(id);
        if (!detail.custom) continue;
        const keywords = [
          detail.name,
          ...(Array.isArray(detail.custom.modules) ? detail.custom.modules.flatMap((m) => [m?.label, m?.metric]) : []),
          ...(Array.isArray(detail.custom.abilities) ? detail.custom.abilities : []),
          ...(Array.isArray(detail.custom.actions) ? detail.custom.actions : []),
        ]
          .map((item) => String(item || "").replace(/(搭子|助手)$/g, "").trim())
          .filter((item) => item.length >= 2 && item.length <= 12 && !/^(记录|记录一下|打卡|陪伴|聊天|对话)$/.test(item));
        if (keywords.some((keyword) => text.includes(keyword))) return id;
      }
    }
    return null;
  } catch (error) {
    console.warn("[buddies/companion] 解析搭子失败:", error?.message || error);
    return null;
  }
}

async function saveCompanionSelfReflection(userId, buddyId, record) {
  try {
    const latest = await getActiveProfile(userId, buddyId);
    if (!latest.profile) return false;
    const state = latest.profile.state && typeof latest.profile.state === "object" ? { ...latest.profile.state } : {};
    const psychology = state.psychology && typeof state.psychology === "object" ? { ...state.psychology } : {};
    const prev = psychology.self_reflection && typeof psychology.self_reflection === "object"
      ? { ...psychology.self_reflection }
      : {};
    const sessions = Array.isArray(prev.sessions) ? prev.sessions.filter(Boolean) : [];
    const nextSelf = {
      ...prev,
      sessions: [record, ...sessions.filter((item) => item?.id !== record.id)].slice(0, 20),
      currentId: record.id,
    };
    const nextState = { ...state, psychology: { ...psychology, self_reflection: nextSelf } };
    const nextProfiles = { ...latest.profiles, [buddyId]: { ...latest.profile, state: nextState } };
    await writeExtraFields(userId, latest.pref, { buddy_profiles: nextProfiles });
    return true;
  } catch (error) {
    console.warn("[buddies/companion] 保存自我照见失败:", error?.message || error);
    return false;
  }
}

function parseTravelChecklistRequest(rawText) {
  const text = String(rawText || "").trim();
  if (!text || !/(行前清单|行李清单|清单)/.test(text)) return null;
  if (!/(加|添加|加入|放|记|写入|同步|增加)/.test(text)) return null;
  let match = text.match(/(?:把|将)(.+?)(?:加入|加到|放进|放入|记到|记进|添加进|添加进?|加到|放到)(?:旅行|旅游)?(?:的)?(?:行前|行李)?清单/);
  if (!match) match = text.match(/(?:行前|行李)?清单(?:里|上)?(?:加上|加进|添加|加入|增加)[：:，,]?\s*(.+)$/);
  if (!match) return null;
  const items = Array.from(new Set(
    String(match[1] || "")
      .split(/(?:、|，|,|；|;|和|以及|还有)/)
      .map((item) => item.replace(/^[：:，,\s]+|[。！!\s]+$/g, "").trim())
      .filter((item) => item.length >= 1 && item.length <= 30)
  )).slice(0, 20);
  if (items.length === 0) return null;
  return { type: "travel_add_checklist_items", items };
}

/** 主聊天里某颗搭子的完整回复：人格 + 资料 + 实时进度 + 对话回复 + 可落库 capture */
export async function runBuddyChatFromCompanion({ userId, buddyId, text, attachments = [], history = [], buddySession = null }) {
  const { profile, extra } = await getActiveProfile(userId, buddyId);
  if (!isKnownBuddyId(BUDDY_IDS, extra, buddyId)) {
    return { error: "NOT_FOUND", message: "这颗搭子还没有来到货架" };
  }
  if (!profile) {
    return { error: "NOT_ACTIVE", message: "这段陪伴还没有开始，或已经毕业" };
  }

  const customBuddy = getCustomBuddy(extra, buddyId);
  const buddyName = customBuddy?.name || BUDDY_NAMES[buddyId] || "搭子";
  const parentingBuddy = Boolean(
    (customBuddy && looksLikeParentingBuddy(customBuddy))
    || (profile.state && typeof profile.state === "object" && profile.state.parenting)
  );
  const buddyPersona = pickBuddyPersona(profile, extra.persona, buddyId);
  const personaTone = PERSONA_TONES[buddyPersona] || PERSONA_TONES.gentle;
  const psychologyBuddy = Boolean(
    (customBuddy && looksLikePsychologyBuddy(customBuddy))
    || (profile.state && typeof profile.state === "object" && profile.state.psychology)
  );
  const familyDoctorBuddy = Boolean(
    (customBuddy && looksLikeFamilyDoctorBuddy(customBuddy))
    || (profile.state && typeof profile.state === "object" && profile.state.family_doctor)
  );
  const buddyInfo = {
    id: buddyId,
    name: buddyName,
    custom: Boolean(customBuddy),
    tint: Array.isArray(customBuddy?.tint) ? customBuddy.tint : null,
  };
  const rawText = String(text || "").trim().slice(0, 2000);

  // 心理搭子的「自我照见」在主聊天里转成三步对话练习；状态暂存在 CompanionMessage.meta。
  if (psychologyBuddy) {
    if (buddySession && buddySession.kind === SELF_REFLECTION_SESSION_KIND) {
      const turn = await continueSelfReflectionSession({ session: buddySession, text: rawText || "（用户发来图片或文件）" });
      let receipt = turn.receipt || null;
      if (turn.record) {
        const saved = await saveCompanionSelfReflection(userId, buddyId, turn.record);
        receipt = saved ? turn.receipt : { kind: "self_reflection", title: "照见已完成", detail: "记录保存未成功，可稍后重试", failed: true };
      }
      return {
        reply: turn.reply,
        capture: null,
        proposal: null,
        handoff: null,
        task: null,
        buddy: buddyInfo,
        buddy_session: turn.session ? { ...turn.session, buddy_id: buddyId } : null,
        ...(receipt ? { buddy_receipt: receipt } : {}),
        ...(turn.record ? { buddy_updated: { id: buddyId } } : {}),
      };
    }
    if (!buddySession && isSelfReflectionStart(rawText)) {
      const session = startSelfReflectionSession({ buddyId });
      return {
        reply: selfReflectionStartReply(),
        capture: null,
        proposal: null,
        handoff: null,
        task: null,
        buddy: buddyInfo,
        buddy_session: session,
      };
    }
  }

  let materialContext = "";
  let knowledgeSources = [];
  if (customBuddy) {
    try {
      const knowledge = await loadBuddyKnowledge({
        userId,
        buddyId,
        query: text,
        limit: 6,
        maxChars: 7000,
      });
      materialContext = knowledge.text;
      knowledgeSources = knowledge.sources;
    } catch (error) {
      console.warn("[buddies/companion] 读取专属资料失败:", error?.message || error);
    }
  }
  const buddyMeta = customBuddy
    ? {
        name: customBuddy.name,
        expertise: customBuddy.expertise,
        custom: true,
        slogan: customBuddy.slogan,
        abilities: customBuddy.abilities,
        actions: customBuddy.actions,
        capabilities: customBuddy.capabilities,
        memory: customBuddy.memory,
        modules: customBuddy.modules,
        materialContext,
        knowledgeSources,
        parenting: parentingBuddy,
        family_doctor: familyDoctorBuddy,
      }
    : {};
  const handoffTargets = listHandoffTargets(extra, buddyId);
  buddyMeta.handoffTargets = handoffTargets;

  const safeAttachments = (Array.isArray(attachments) ? attachments : []).slice(0, 3);
  const readingImageCount = safeAttachments.filter(isImageAttachment).length;
  const parts = [];
  const imageParts = [];
  for (const att of safeAttachments) {
    if (!att?.url && !att?.file_url) continue;
    try {
      const content = await readAttachmentText({
        url: att.url || att.file_url,
        name: att.name || att.file_name,
        type: att.type || att.file_type,
      }, familyDoctorBuddy ? { imageSystemPrompt: FAMILY_REPORT_IMAGE_SYSTEM_PROMPT, imagePrompt: FAMILY_REPORT_IMAGE_PROMPT } : {});
      if (content) {
        parts.push(content);
        if (isImageAttachment(att)) {
          imageParts.push({
            url: att.url || att.file_url,
            name: att.name || att.file_name || "书页图片",
            text: content,
          });
        }
      }
    } catch (error) {
      console.warn("[buddies/companion] 附件识别失败:", error?.message || error);
    }
  }
  const attachmentText = parts.join("\n\n").slice(0, familyDoctorBuddy ? 16000 : 6000);
  const userText =
    String(text || "").trim().slice(0, 2000) ||
    (safeAttachments.length > 0 ? "（用户发来图片或文件）" : "");
  const priorMessages = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 500) }));
  const payload = {
    messages: [...priorMessages, { role: "user", content: userText }],
    text: userText,
    ...(safeAttachments.length > 0 ? { attachments: safeAttachments } : {}),
    ...(attachmentText ? { attachment_text: attachmentText } : {}),
  };

  let liveContext = "";
  try {
    liveContext = await loadBuddyLiveContext(userId, buddyId, profile, customBuddy);
  } catch (error) {
    console.warn("[buddies/companion] 读取实时进度失败:", error?.message || error);
  }
  payload.context = [`今天是 ${beijingToday()}`, liveContext].filter(Boolean).join("；");

  let projectTask = null;
  if (profile.project_task_id) {
    try {
      projectTask = await prisma.task.findUnique({
        where: { id: profile.project_task_id },
        select: { id: true, title: true, category: true },
      });
    } catch (error) {
      console.warn("[buddies/companion] 读取项目约定失败:", error?.message || error);
    }
  }
  const projectTaskInfo = projectTask
    ? { id: projectTask.id, title: projectTask.title, category: projectTask.category }
    : null;

  // 读书进度 / 书页图片笔记 / 旅行清单：主聊天里明确要求写回时，服务端直接落库，不依赖模型是否记得输出动作。
  let readingPreset = null;
  if (!psychologyBuddy && buddyId === "reading") {
    try {
      const readingActions = [];
      const readingAction = parseReadingProgressRequest(userText);
      if (readingAction) readingActions.push(readingAction);
      const bookHint = extractBookTitle(userText, attachmentText, profile.answers?.book, profile.state?.current_book);
      for (const image of imageParts.slice(0, 2)) {
        const noteAction = readingPageNoteAction({
          extractedText: image.text,
          book: bookHint,
          imageUrl: image.url,
          attachmentName: image.name,
        });
        if (noteAction) readingActions.push(noteAction);
      }
      if (readingActions.length > 0) {
        const actionResult = await applyBuddyModuleActions({
          userId,
          buddyId,
          actions: readingActions,
          requestText: `${userText} 记录到读书笔记`,
          parenting: false,
        });
        if (actionResult.applied.length > 0) {
          const progressApplied = actionResult.applied.find((item) => item.type === "reading_update_progress");
          const noteApplied = actionResult.applied.find((item) => item.type === "reading_add_note");
          const detailParts = [];
          if (progressApplied && readingAction) {
            detailParts.push(`《${readingAction.book}》第 ${readingAction.page}${readingAction.total_pages ? ` / ${readingAction.total_pages}` : ""} 页`);
          }
          if (noteApplied) detailParts.push("已存入读书笔记");
          const detail = detailParts.join(" · ");
          const replyLines = [];
          if (progressApplied && readingAction) {
            replyLines.push(`已经把《${readingAction.book}》放进书架·在读，记到第 ${readingAction.page}${readingAction.total_pages ? ` / ${readingAction.total_pages}` : ""} 页了。`);
          }
          if (noteApplied) {
            const noteBook = String(noteApplied?.detail || "").match(/《([^》]+)》/)?.[1] || bookHint;
            replyLines.push(`这页读书内容我看清了，已经存进读书笔记${noteBook ? `（《${noteBook}》）` : ""}。`);
          }
          const receipt = progressApplied
            ? {
                kind: "reading_update_progress",
                title: noteApplied ? "已更新书架进度并存入读书笔记" : "已更新书架进度",
                detail,
              }
            : { kind: "reading_add_note", title: "已存入读书笔记", detail };
          const asksQuestion = /[?？]|什么意思|怎么理解|解释|分析|讲讲|为什么|怎么看|如何理解|作者想表达|帮我看看/.test(userText);
          if (!asksQuestion) {
            return {
              reply: replyLines.join("") || "已经帮你记进读书搭子了。",
              capture: null,
              proposal: null,
              handoff: null,
              task: null,
              buddy: buddyInfo,
              project_task: projectTaskInfo,
              buddy_receipt: receipt,
              buddy_updated: { id: buddyId },
            };
          }
          readingPreset = { receipt, noteSaved: Boolean(noteApplied), prefix: replyLines.join("") };
        }
      } else if (readingImageCount > 0 && !readingAction) {
        const asksQuestion = /[?？]|什么意思|怎么理解|解释|分析|讲讲|为什么|怎么看|如何理解|作者想表达|帮我看看/.test(userText);
        if (!asksQuestion) {
          return {
            reply: "这张书页图片我暂时没识别出文字。可以换一张更清晰、正面的照片，或把书页文字直接发给我，我再帮你存进读书笔记。",
            capture: null,
            proposal: null,
            handoff: null,
            task: null,
            buddy: buddyInfo,
            project_task: projectTaskInfo,
          };
        }
      }
    } catch (error) {
      console.warn("[buddies/companion] 写回读书进度/笔记失败:", error?.message || error);
    }
  }
  if (!psychologyBuddy && buddyId === "travel") {
    const travelAction = parseTravelChecklistRequest(userText);
    if (travelAction) {
      try {
        const actionResult = await applyBuddyModuleActions({
          userId,
          buddyId,
          actions: [travelAction],
          requestText: userText,
          parenting: false,
        });
        if (actionResult.applied.length > 0) {
          const detail = travelAction.items.join("、").slice(0, 80);
          return {
            reply: `已经加进行前清单：${travelAction.items.join("、")}。`,
            capture: null,
            proposal: null,
            handoff: null,
            task: null,
            buddy: buddyInfo,
            project_task: projectTaskInfo,
            buddy_receipt: { kind: "travel_add_checklist_items", title: "已加入行前清单", detail },
            buddy_updated: { id: buddyId },
          };
        }
      } catch (error) {
        console.warn("[buddies/companion] 写回行前清单失败:", error?.message || error);
      }
    }
  }

  // 早起说一声「我起床了」：不依赖模型，立即记下并触发今日打卡
  const morningIntent = isWakeIntent(userText);
  if (buddyId === "morning" && morningIntent) {
    const time = userText.match(/(\d{1,2})\s*[:：]\s*(\d{2})/);
    const wakeTime = time ? `${String(time[1]).padStart(2, "0")}:${time[2]}` : null;
    return {
      reply: wakeTime ? `${wakeTime} 起床，记下了，今天也赢回一个早晨。` : "起来了就打卡，今天又赢回一个早晨。",
      capture: {
        kind: "wake_log",
        confidence: 0.99,
        checkin: true,
        summary: "已记录起床打卡",
        data: { wake_time: wakeTime, sleep_h: null, note: "" },
      },
      proposal: null,
      task: null,
      buddy: buddyInfo,
      project_task: projectTaskInfo,
    };
  }

  // 主对话框调用搭子专业能力：抽牌/心理测试/通胜问事/书架与跑步查看/行程/作业检查/自定义模块等。
  // 没有命中的消息交回下面的搭子人格聊天（含 capture、handoff、task 链路）。
  const capabilityResult = await runCompanionCapabilitySkill({
    userId,
    buddyId,
    customBuddy,
    profile,
    text: userText,
    attachments: safeAttachments,
    attachmentText,
    history: priorMessages,
    buddySession,
    buddyInfo,
    projectTaskInfo,
  });
  if (capabilityResult) return capabilityResult;

  const built = buildAgentPrompt(buddyId, "chat", payload, personaTone, profile.answers, buddyMeta);
  let data = null;
  if (built) {
    try {
      data = await Promise.race([
        invokeKimiText({
          prompt: built.prompt,
          systemPrompt: built.systemPrompt,
          responseJsonSchema: true,
          maxTokens: 2500,
          fetchTimeout: 45000,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("AGENT_TIMEOUT")), 60000)),
      ]);
    } catch (error) {
      console.warn(`[buddies/companion] ${buddyId}/chat failed:`, error?.message || error);
    }
  }

  let reply = String(data?.reply || "").trim();
  let capture = data?.capture && typeof data.capture === "object" ? data.capture : null;
  const proposal = data?.proposal?.type === "create_collab" ? data.proposal : null;
  const handoff = sanitizeHandoffSuggestion(data?.handoff, handoffTargets);
  const task =
    data?.task && typeof data.task === "object" && String(data.task.title || "").trim()
      ? {
          title: String(data.task.title).trim().slice(0, 60),
          description: String(data.task.description || "").trim().slice(0, 300),
          due_at: data.task.due_at || null,
        }
      : null;

  // 对话模型漏提取时，用专注解析再兜一层（附件文本已识别，不重复 OCR）
  if (!capture || capture.kind === "none") {
    // 育儿身高体重有明确数字时，不依赖模型也能直接落进成长曲线。
    if (parentingBuddy) {
      const measured = parseParentingMeasurement(`${userText}\n${attachmentText}`);
      if (measured) {
        capture = {
          kind: "parenting_growth",
          confidence: 0.9,
          checkin: false,
          summary: "已记录孩子的身高体重",
          data: measured,
        };
      }
    }
    if (familyDoctorBuddy && (!capture || capture.kind === "none")) {
      const measured = parseFamilyHealthMeasurement(`${userText}\n${attachmentText}`);
      if (measured) {
        capture = {
          kind: "family_health_record",
          confidence: 0.9,
          checkin: false,
          summary: "已记录家庭健康指标",
          data: measured,
        };
      }
    }
    if ((!capture || capture.kind === "none") && buddyId === "running") {
      const measured = parseRunningMeasurement(`${userText}\n${attachmentText}`);
      if (measured) {
        capture = {
          kind: "running_log",
          confidence: 0.9,
          checkin: false,
          summary: "已记录本次跑步",
          data: measured,
        };
      }
    }
    const wantsRunningParse = (!capture || capture.kind === "none") &&
      buddyId === "running" &&
      (Boolean(attachmentText) ||
        /(跑了|跑完|跑步记录|记录一下|录入).{0,16}\d/i.test(userText) ||
        (/\d+(\.\d+)?\s*(公里|km|千米)/i.test(userText) && /(用时|耗时|配速|心率|分钟)/.test(userText)));
    const wantsReadingParse =
      buddyId === "reading" &&
      (Boolean(attachmentText) ||
        /(读了|读到|看完|读完).{0,16}(\d|分钟|页)/.test(userText) ||
        /(\d+\s*(分钟|页)).{0,12}(读|书)/.test(userText));
    const parseMode = wantsRunningParse ? "run_parse" : wantsReadingParse ? "read_parse" : null;
    if (parseMode) {
      const parseBuilt = buildAgentPrompt(buddyId, parseMode, payload, personaTone, profile.answers, buddyMeta);
      if (parseBuilt) {
        try {
          const parsed = await Promise.race([
            invokeKimiText({
              prompt: parseBuilt.prompt,
              systemPrompt: parseBuilt.systemPrompt,
              responseJsonSchema: true,
              maxTokens: 1500,
              fetchTimeout: 30000,
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error("PARSE_TIMEOUT")), 40000)),
          ]);
          if (parseMode === "run_parse" && (Number(parsed?.distance_km) > 0 || Number(parsed?.duration_min) > 0)) {
            capture = {
              kind: "running_log",
              confidence: Number(parsed?.confidence) || 0.85,
              checkin: false,
              summary: "已识别本次跑步",
              data: {
                distance_km: parsed?.distance_km ?? null,
                duration_min: parsed?.duration_min ?? null,
                avg_hr: parsed?.avg_hr ?? null,
                date: parsed?.date ?? null,
              },
            };
          }
          if (
            parseMode === "read_parse" &&
            parsed?.did_read !== false &&
            (parsed?.book ||
              Number(parsed?.minutes) > 0 ||
              Number(parsed?.pages_read) > 0 ||
              String(parsed?.summary || "").trim())
          ) {
            capture = {
              kind: "reading_log",
              confidence: Number(parsed?.confidence) || 0.85,
              checkin: parsed?.did_read !== false,
              summary: "已识别读书进度",
              data: {
                book: parsed?.book ?? null,
                minutes: parsed?.minutes ?? null,
                pages_read: parsed?.pages_read ?? null,
                current_page: parsed?.current_page ?? null,
                total_pages: parsed?.total_pages ?? null,
                summary: parsed?.summary ?? "",
                quote: parsed?.quote ?? null,
                finished: parsed?.finished === true,
              },
            };
          }
        } catch (error) {
          console.warn(`[buddies/companion] ${buddyId}/${parseMode} fallback failed:`, error?.message || error);
        }
      }
    }
  }

  const responseOutcome = proposal || task ? "proposal" : !reply ? "fallback" : "reply";
  if (!reply) {
    if (capture?.kind === "running_log") {
      const d = capture.data || {};
      reply = `这次${d.distance_km ? ` ${d.distance_km} km` : ""}${d.duration_min ? `、${d.duration_min} 分钟` : ""}，已经记进跑步记录。`;
    } else if (capture?.kind === "reading_log") {
      const d = capture.data || {};
      reply = `已经记下今天的阅读${d.book ? `《${d.book}》` : ""}${d.minutes ? ` ${d.minutes} 分钟` : ""}，打卡也帮你勾上了。`;
    } else {
      reply = "我在。刚才没来得及展开——把最想先解决的那一步告诉我，我马上接着答。";
    }
  }

  // 已由服务端写入书页笔记时，不再让模型生成的 reading_log 重复写一条笔记
  const finalCapture = readingPreset?.noteSaved && capture?.kind === "reading_log" ? null : capture;
  const finalReply = readingPreset?.prefix && reply && !reply.includes("读书笔记")
    ? `${readingPreset.prefix}\n\n${reply}`
    : reply;

  return {
    reply: finalReply,
    responseOutcome,
    capture: finalCapture?.kind && finalCapture.kind !== "none" ? finalCapture : null,
    proposal,
    handoff,
    task,
    buddy: buddyInfo,
    project_task: projectTaskInfo,
    ...(readingPreset
      ? { buddy_receipt: readingPreset.receipt, buddy_updated: { id: buddyId } }
      : {}),
  };
}
