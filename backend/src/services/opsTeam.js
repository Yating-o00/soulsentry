// 运营 Agent 团队：搭子洞察、文案、投放方案、公开情报、线索沟通、反馈筛选与效果统计。
// 状态保存在管理员 UserPreference.metadata._extraFields.ops_team，避免新增数据库表；
// 所有外部触达均为草稿/人工确认模式，只使用公开数据与已授权线索。
import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { chinaDate, chinaDateTime } from "../lib/chinaTime.js";
import { FEATURE_TEXT_MODELS, invokeKimiText, invokeKimiWebSearch } from "../lib/kimi.js";
import { OPS_BUDDY_CATALOG, OPS_PLATFORMS, getOpsBuddy, listOpsBuddies } from "./opsCatalog.js";
import { sendOpsDigestMail } from "./opsDigestMail.js";

const ARRAY_LIMITS = {
  copies: 80,
  intel: 60,
  plans: 30,
  campaigns: 100,
  leads: 100,
  extraFeedback: 180,
  digests: 20,
  trackingEvents: 2000,
  agentRuns: 60,
};

const AGENTS = {
  strategist: { name: "小策", role: "策略分析 Agent" },
  copywriter: { name: "小案", role: "文案策划 Agent" },
  planner: { name: "小投", role: "投放策划 Agent" },
  intel: { name: "小情", role: "市场情报 Agent" },
  outreach: { name: "小触", role: "用户触达 Agent" },
  feedback: { name: "小析", role: "反馈分析 Agent" },
};

const OPS_SYSTEM = "你是心栈 SoulSentry 的资深增长运营 Agent。熟悉搭子产品、内容平台规则和中国用户语境。坚持真实、不夸大、不制造焦虑、不做虚假承诺；只输出严格 JSON，不要 Markdown 代码块。";

function httpError(status, message, code = "INVALID_INPUT") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export function cleanText(value, max = 500) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 4000) {
  return String(value ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
}

export function cleanList(value, { maxItems = 8, maxLength = 200 } = {}) {
  const list = Array.isArray(value) ? value : (typeof value === "string" && value.trim() ? [value] : []);
  const out = [];
  for (const item of list) {
    const text = cleanText(item, maxLength);
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function objectOf(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function numberOr(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function nonNegative(value) {
  return Math.max(0, numberOr(value, 0));
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function percent(numerator, denominator) {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function nowIso() {
  return new Date().toISOString();
}

export function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
}

function sortByTimeDesc(list, key) {
  return [...list].sort((a, b) => String(b?.[key] || "").localeCompare(String(a?.[key] || "")));
}

function clipArray(list, limit) {
  return Array.isArray(list) ? list.filter((item) => item && typeof item === "object").slice(0, limit) : [];
}

export function defaultOpsAutopilot() {
  return {
    enabled: true,
    intervalMinutes: 30,
    status: "idle",
    runningSince: null,
    lastCycleAt: null,
    lastCycleStatus: null,
    lastCycleSummary: "",
    nextRunAt: null,
    agentStates: {},
    cycles: [],
  };
}

export function normalizeAutopilot(raw) {
  const source = objectOf(raw);
  const interval = Math.min(720, Math.max(5, Math.round(numberOr(source.intervalMinutes, 30))));
  return {
    enabled: source.enabled !== false,
    intervalMinutes: interval,
    status: source.status === "running" ? "running" : "idle",
    runningSince: source.runningSince || null,
    lastCycleAt: source.lastCycleAt || null,
    lastCycleStatus: source.lastCycleStatus || null,
    lastCycleSummary: cleanText(source.lastCycleSummary, 600),
    nextRunAt: source.nextRunAt || null,
    agentStates: objectOf(source.agentStates),
    cycles: clipArray(source.cycles, 20),
  };
}

export function normalizeWorkspace(raw) {
  const source = objectOf(raw);
  const extraFeedback = clipArray(source.extraFeedback, ARRAY_LIMITS.extraFeedback);
  return {
    version: 1,
    updatedAt: typeof source.updatedAt === "string" ? source.updatedAt : nowIso(),
    buddyAnalyses: objectOf(source.buddyAnalyses),
    copies: clipArray(source.copies, ARRAY_LIMITS.copies),
    intel: clipArray(source.intel, ARRAY_LIMITS.intel),
    plans: clipArray(source.plans, ARRAY_LIMITS.plans),
    campaigns: clipArray(source.campaigns, ARRAY_LIMITS.campaigns),
    leads: clipArray(source.leads, ARRAY_LIMITS.leads).map((lead) => ({
      ...lead,
      messages: Array.isArray(lead.messages) ? lead.messages.slice(-40) : [],
    })),
    extraFeedback,
    feedbackAnalysis: objectOf(source.feedbackAnalysis),
    digests: clipArray(source.digests, ARRAY_LIMITS.digests),
    trackingEvents: clipArray(source.trackingEvents, ARRAY_LIMITS.trackingEvents),
    agentRuns: clipArray(source.agentRuns, ARRAY_LIMITS.agentRuns),
    autopilot: normalizeAutopilot(source.autopilot),
  };
}

export function trimWorkspace(raw) {
  const ws = normalizeWorkspace(raw);
  ws.copies = sortByTimeDesc(ws.copies, "createdAt").slice(0, ARRAY_LIMITS.copies);
  ws.intel = sortByTimeDesc(ws.intel, "createdAt").slice(0, ARRAY_LIMITS.intel);
  ws.plans = sortByTimeDesc(ws.plans, "createdAt").slice(0, ARRAY_LIMITS.plans);
  ws.campaigns = sortByTimeDesc(ws.campaigns, "updatedAt").slice(0, ARRAY_LIMITS.campaigns);
  ws.leads = sortByTimeDesc(ws.leads, "updatedAt").slice(0, ARRAY_LIMITS.leads)
    .map((lead) => ({ ...lead, messages: Array.isArray(lead.messages) ? lead.messages.slice(-40) : [] }));
  ws.extraFeedback = sortByTimeDesc(ws.extraFeedback, "createdAt").slice(0, ARRAY_LIMITS.extraFeedback);
  ws.digests = sortByTimeDesc(ws.digests, "createdAt").slice(0, ARRAY_LIMITS.digests);
  ws.trackingEvents = sortByTimeDesc(ws.trackingEvents, "at").slice(0, ARRAY_LIMITS.trackingEvents);
  ws.agentRuns = sortByTimeDesc(ws.agentRuns, "createdAt").slice(0, ARRAY_LIMITS.agentRuns);
  ws.autopilot = normalizeAutopilot(ws.autopilot);
  ws.autopilot.cycles = clipArray(ws.autopilot.cycles, 20);
  const analysisEntries = Object.entries(ws.feedbackAnalysis)
    .filter(([, value]) => value && typeof value === "object")
    .sort((a, b) => String(b[1]?.analyzedAt || "").localeCompare(String(a[1]?.analyzedAt || "")))
    .slice(0, 500);
  ws.feedbackAnalysis = Object.fromEntries(analysisEntries);
  return ws;
}

export function logAgentRun(workspace, { agent, buddyId = "", status = "success", summary = "", durationMs = 0 }) {
  const meta = AGENTS[agent] || { name: agent, role: "运营 Agent" };
  if (!Array.isArray(workspace.agentRuns)) workspace.agentRuns = [];
  workspace.agentRuns.unshift({
    id: newId("run"),
    agent,
    agent_name: meta.name,
    agent_role: meta.role,
    buddyId,
    status,
    summary: cleanText(summary, 260),
    durationMs: Math.max(0, Math.round(numberOr(durationMs))),
    createdAt: nowIso(),
  });
  return workspace;
}

// ---------------- 工作区持久化（无 schema 变更） ----------------

export async function resolveOpsOwnerId(fallbackUserId = null) {
  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return admin?.id || fallbackUserId || null;
}

function readExtra(metadata) {
  const meta = objectOf(metadata);
  return objectOf(meta._extraFields);
}

async function readWorkspaceForOwner(ownerId) {
  if (!ownerId) return normalizeWorkspace(null);
  const pref = await prisma.userPreference.findUnique({ where: { userId: ownerId } });
  const extra = readExtra(pref?.metadata);
  return normalizeWorkspace(extra.ops_team);
}

async function saveWorkspaceForOwner(ownerId, workspace) {
  const pref = await prisma.userPreference.findUnique({ where: { userId: ownerId } });
  const metadata = objectOf(pref?.metadata);
  const extra = readExtra(metadata);
  const nextMetadata = {
    ...metadata,
    _extraFields: {
      ...extra,
      ops_team: trimWorkspace(workspace),
    },
  };
  if (pref) {
    await prisma.userPreference.update({ where: { id: pref.id }, data: { metadata: nextMetadata } });
  } else {
    try {
      await prisma.userPreference.create({ data: { userId: ownerId, metadata: nextMetadata } });
    } catch (error) {
      if (error?.code === "P2002") {
        await prisma.userPreference.update({ where: { userId: ownerId }, data: { metadata: nextMetadata } });
      } else {
        throw error;
      }
    }
  }
}

export async function readOpsWorkspace(fallbackUserId = null) {
  const ownerId = await resolveOpsOwnerId(fallbackUserId);
  return readWorkspaceForOwner(ownerId);
}

// 串行化工作区写操作，避免点击追踪与人工编辑并发时互相覆盖。
let opsWriteQueue = Promise.resolve();

export function updateOpsWorkspace(fallbackUserId, updater) {
  const run = async () => {
    const ownerId = await resolveOpsOwnerId(fallbackUserId);
    if (!ownerId) throw httpError(500, "找不到可用的运营工作区管理员", "NO_WORKSPACE_OWNER");
    const current = await readWorkspaceForOwner(ownerId);
    const next = normalizeWorkspace(await updater(current));
    next.updatedAt = nowIso();
    await saveWorkspaceForOwner(ownerId, next);
    return next;
  };
  const result = opsWriteQueue.then(run, run);
  opsWriteQueue = result.catch(() => {});
  return result;
}

// ---------------- 产品数据与搭子洞察 ----------------

export async function getOpsProductStats() {
  const since30 = new Date(Date.now() - 30 * 86400000);
  const [totalUsers, newUsers30d, preferences, checkinCount, feedbackCount] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: since30 } } }),
    prisma.userPreference.findMany({ select: { metadata: true } }),
    prisma.checkin.count(),
    prisma.feedback.count(),
  ]);
  const buddyClaims = {};
  let customBuddyCount = 0;
  for (const pref of preferences) {
    const extra = readExtra(pref.metadata);
    const profiles = objectOf(extra.buddy_profiles);
    for (const [id, profile] of Object.entries(profiles)) {
      if (!profile || typeof profile !== "object") continue;
      if (!buddyClaims[id]) buddyClaims[id] = { active: 0, graduated: 0 };
      if (profile.status === "active") buddyClaims[id].active += 1;
      else if (profile.status === "graduated") buddyClaims[id].graduated += 1;
    }
    customBuddyCount += Object.keys(objectOf(extra.custom_buddies)).length;
  }
  return {
    totalUsers,
    newUsers30d,
    checkinCount,
    feedbackCount,
    customBuddyCount,
    buddyClaims,
  };
}

export function listBuddyInsights(workspace) {
  return OPS_BUDDY_CATALOG.map((buddy) => {
    const saved = objectOf(workspace?.buddyAnalyses?.[buddy.id]);
    const hasSaved = Object.keys(saved).length > 0;
    const analysis = hasSaved
      ? { ...buddy.baseline, ...saved, source: saved.source || "agent" }
      : { ...buddy.baseline };
    return {
      id: buddy.id,
      name: buddy.name,
      category: buddy.category,
      slogan: buddy.slogan,
      summary: buddy.summary,
      features: buddy.features,
      coreUsers: buddy.coreUsers,
      painPoints: buddy.painPoints,
      differentiators: buddy.differentiators,
      keywords: buddy.keywords,
      tone: buddy.tone,
      compliance: buddy.compliance,
      scenarios: buddy.scenarios,
      baseline: buddy.baseline,
      analysis,
      analysis_source: analysis.source === "agent" ? "agent" : "baseline",
    };
  });
}

function analysisInput(buddy) {
  return {
    buddyId: buddy.id,
    name: buddy.name,
    category: buddy.category,
    slogan: buddy.slogan,
    summary: buddy.summary,
    features: buddy.features,
    coreUsers: buddy.coreUsers,
    painPoints: buddy.painPoints,
    scenarios: buddy.scenarios,
    differentiators: buddy.differentiators,
    keywords: buddy.keywords,
    compliance: buddy.compliance,
  };
}

function hasMeaningfulAnalysis(raw) {
  const source = objectOf(raw);
  return Boolean(cleanText(source.summary, 20) || cleanText(source.coreUser, 10) || cleanList(source.valueProps).length > 0);
}

function sanitizeChannels(value, fallback) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list.slice(0, 6)) {
    const source = objectOf(item);
    const name = cleanText(source.name, 30);
    const play = cleanText(source.play || source.tactic || source.note, 240);
    if (!name || !play) continue;
    out.push({ name, fit: cleanText(source.fit, 12) || "中", play });
  }
  return out.length > 0 ? out : fallback;
}

export function sanitizeAnalysis(raw, buddy, generatedAt = nowIso()) {
  const baseline = buddy.baseline;
  const source = objectOf(raw);
  const pickList = (key, maxItems = 6, maxLength = 200) => {
    const list = cleanList(source[key], { maxItems, maxLength });
    return list.length > 0 ? list : baseline[key];
  };
  return {
    summary: cleanText(source.summary, 600) || baseline.summary,
    coreUser: cleanText(source.coreUser, 360) || baseline.coreUser,
    jtbd: pickList("jtbd", 5, 180),
    painPoints: pickList("painPoints", 6, 160),
    valueProps: pickList("valueProps", 6, 200),
    hooks: pickList("hooks", 6, 160),
    keywords: pickList("keywords", 12, 40),
    channels: sanitizeChannels(source.channels, baseline.channels),
    suggestedAngles: pickList("suggestedAngles", 6, 140),
    objections: pickList("objections", 5, 160),
    compliance: cleanText(source.compliance, 400) || baseline.compliance,
    generatedAt,
    source: hasMeaningfulAnalysis(source) ? "agent" : "baseline",
  };
}

export async function analyzeBuddiesWithAgent({ userId, buddyId = "", all = false }) {
  const startedAt = Date.now();
  const targetId = cleanText(buddyId, 64);
  const catalog = all || !targetId
    ? listOpsBuddies()
    : [getOpsBuddy(targetId)].filter(Boolean);
  if (catalog.length === 0) throw httpError(404, "没有找到这颗搭子", "NOT_FOUND");
  const [stats, workspace] = await Promise.all([
    getOpsProductStats().catch(() => null),
    readOpsWorkspace(userId),
  ]);
  const generatedAt = nowIso();
  const updates = {};
  let aiUsed = false;
  const statsLine = stats
    ? `产品统计：注册用户 ${stats.totalUsers}，近 30 天新增 ${stats.newUsers30d}，累计打卡 ${stats.checkinCount}，用户反馈 ${stats.feedbackCount}，自设计搭子 ${stats.customBuddyCount}。各搭子认领：${JSON.stringify(stats.buddyClaims)}`
    : "产品统计暂不可用。";

  if (catalog.length === 1) {
    const buddy = catalog[0];
    try {
      const prompt = [
        "请分析下面这颗搭子的运营定位，输出严格 JSON：",
        '{"analysis":{"summary":"一句话定位（80字内）","coreUser":"核心用户画像（120字内）","jtbd":["用户想完成的任务"],"painPoints":["真实痛点"],"valueProps":["产品差异化价值"],"hooks":["可直接用于内容开头的钩子"],"keywords":["平台搜索关键词"],"channels":[{"name":"平台名","fit":"高/中/低","play":"具体打法"}],"suggestedAngles":["内容选题角度"],"objections":["用户可能的顾虑"],"compliance":"合规与表达边界"}}',
        "要求：结合搭子特性、目标用户和真实使用场景；建议要具体可执行，不要空泛口号。",
        `搭子信息：${JSON.stringify(analysisInput(buddy))}`,
        statsLine,
        `已有竞品/市场情报摘要：${JSON.stringify((workspace.intel || []).filter((item) => item.buddyId === buddy.id).slice(0, 3).map((item) => item.summary))}`,
      ].join("\n");
      const data = await invokeKimiText({
        prompt,
        systemPrompt: OPS_SYSTEM,
        responseJsonSchema: true,
        models: FEATURE_TEXT_MODELS,
        maxTokens: 2600,
        fetchTimeout: 40000,
      });
      const raw = objectOf(data?.analysis || data);
      if (hasMeaningfulAnalysis(raw)) {
        updates[buddy.id] = sanitizeAnalysis(raw, buddy, generatedAt);
        aiUsed = true;
      }
    } catch (error) {
      console.warn("[opsTeam] 策略分析 AI 失败，使用基础洞察:", error?.message || error);
    }
    if (!updates[buddy.id]) updates[buddy.id] = { ...buddy.baseline, generatedAt, source: "baseline" };
  } else {
    try {
      const prompt = [
        `请一次性分析以下 ${catalog.length} 颗搭子，输出严格 JSON：`,
        '{"analyses":[{"buddyId":"搭子id","summary":"一句话定位","coreUser":"核心用户画像","jtbd":["..."],"painPoints":["..."],"valueProps":["..."],"hooks":["..."],"keywords":["..."],"channels":[{"name":"平台名","fit":"高/中/低","play":"具体打法"}],"suggestedAngles":["..."],"objections":["..."],"compliance":"..."}]}',
        "每颗搭子都必须返回；内容具体、可执行、有区分度；不要编造用户数据或效果承诺。",
        `搭子列表：${JSON.stringify(catalog.map(analysisInput))}`,
        statsLine,
        `已有市场情报摘要：${JSON.stringify((workspace.intel || []).slice(0, 5).map((item) => ({ buddyId: item.buddyId, summary: item.summary })))}`,
      ].join("\n");
      const data = await invokeKimiText({
        prompt,
        systemPrompt: OPS_SYSTEM,
        responseJsonSchema: true,
        models: FEATURE_TEXT_MODELS,
        maxTokens: 7000,
        fetchTimeout: 60000,
      });
      const items = Array.isArray(data?.analyses) ? data.analyses : [];
      for (const item of items) {
        const source = objectOf(item);
        const buddy = getOpsBuddy(source.buddyId || source.id);
        if (!buddy) continue;
        const raw = source;
        if (hasMeaningfulAnalysis(raw)) {
          updates[buddy.id] = sanitizeAnalysis(raw, buddy, generatedAt);
          aiUsed = true;
        }
      }
    } catch (error) {
      console.warn("[opsTeam] 全量策略分析 AI 失败，使用基础洞察:", error?.message || error);
    }
    for (const buddy of catalog) {
      if (!updates[buddy.id]) updates[buddy.id] = { ...buddy.baseline, generatedAt, source: "baseline" };
    }
  }

  const saved = await updateOpsWorkspace(userId, (ws) => {
    for (const [id, analysis] of Object.entries(updates)) ws.buddyAnalyses[id] = analysis;
    logAgentRun(ws, {
      agent: "strategist",
      buddyId: targetId || "all",
      status: aiUsed ? "success" : "degraded",
      summary: aiUsed
        ? `已更新 ${Object.keys(updates).length} 颗搭子的运营画像`
        : "模型暂不可用，已写入基础洞察",
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });

  return {
    analyses: listBuddyInsights(saved),
    ai_used: aiUsed,
    fallback_used: !aiUsed,
  };
}

// ---------------- 文案 Agent ----------------

function platformGuidance(platform) {
  return OPS_PLATFORMS.find((item) => item.name === platform)
    || { name: platform || "通用", style: "表达自然、有具体场景和明确行动入口；遵守平台规则，不夸大承诺。", fits: [] };
}

export function buildFallbackCopies({ buddy, platform, objective, angle, audience }) {
  const baseline = buddy.baseline;
  const hooks = baseline.hooks?.length ? baseline.hooks : [`关于${buddy.name}，你可能也有过这样的时刻`];
  const painPoints = baseline.painPoints?.length ? baseline.painPoints : ["想坚持却总是断掉"];
  const features = buddy.features || [];
  const ctaByObjective = {
    拉新: "想试试的话，可以从今天最小的一步开始。",
    唤醒: "之前留下的目标还在，今天回来接着走就好。",
    口碑: "如果这件事也戳中你，转给同样需要的朋友。",
    活动: "想一起开始，可以按文末入口来看看。",
  };
  const cta = ctaByObjective[objective] || "想体验的话，可以从一句自己的现状开始。";
  const baseTags = [buddy.name.replace(/搭子$/, ""), ...baseline.keywords.slice(0, 4)];
  const variants = [0, 1, 2].map((index) => {
    const hook = hooks[index % hooks.length];
    const pain = painPoints[index % painPoints.length];
    const featureA = features[index % Math.max(1, features.length)] || "";
    const featureB = features[(index + 1) % Math.max(1, features.length)] || "";
    const angleLine = angle ? `这次我们从「${angle}」聊起。` : "";
    return {
      platform,
      title: `${hook}｜${buddy.name}`.slice(0, 34),
      hook,
      body: [
        angleLine,
        `很多人卡住的地方是：${pain}`,
        `${buddy.name}想做的不是替你完成，而是陪你一起把这件事走下来。`,
        featureA ? `比如：${featureA}` : "",
        featureB && featureB !== featureA ? `还有：${featureB}` : "",
        audience ? `如果你正是${audience}，这套陪伴方式会更贴近你的日常。` : "",
        cta,
      ].filter(Boolean).join("\n\n"),
      tags: baseTags.slice(0, 8),
      cta,
      cover_idea: `真实使用场景 + 一句用户痛点「${pain}」，不要堆砌功能名。`,
      compliance_note: baseline.compliance || "避免绝对化承诺，遵守平台规范。",
    };
  });
  return variants;
}

function sanitizeCopyVariants(value, { buddy, platform, fallback }) {
  const list = Array.isArray(value?.variants) ? value.variants : [];
  const out = [];
  for (const item of list.slice(0, 4)) {
    const source = objectOf(item);
    const title = cleanText(source.title, 80);
    const body = cleanMultiline(source.body, 1800);
    if (!title || !body) continue;
    out.push({
      platform: cleanText(source.platform, 30) || platform,
      title,
      hook: cleanText(source.hook, 120),
      body,
      tags: cleanList(source.tags, { maxItems: 8, maxLength: 30 }),
      cta: cleanText(source.cta, 200),
      cover_idea: cleanText(source.cover_idea || source.coverIdea, 200),
      compliance_note: cleanText(source.compliance_note || source.complianceNote, 260) || buddy.compliance,
    });
  }
  return out.length > 0 ? out : fallback;
}

export async function generateCopiesWithAgent({ userId, buddyId, platform, objective = "拉新", angle = "", audience = "", count = 3 }) {
  const startedAt = Date.now();
  const buddy = getOpsBuddy(buddyId);
  if (!buddy) throw httpError(400, "请选择一颗已有搭子", "UNKNOWN_BUDDY");
  const workspace = await readOpsWorkspace(userId);
  const savedAnalysis = objectOf(workspace.buddyAnalyses?.[buddy.id]);
  const analysis = { ...buddy.baseline, ...savedAnalysis };
  const platformInfo = platformGuidance(platform);
  const variantCount = Math.max(1, Math.min(4, Number(count) || 3));
  const fallback = buildFallbackCopies({ buddy, platform, objective, angle, audience }).slice(0, variantCount);
  let variants = fallback;
  let aiUsed = false;

  try {
    const prompt = [
      `请为「${buddy.name}」写 ${variantCount} 条适合「${platform}」的运营文案，严格输出 JSON：`,
      '{"variants":[{"platform":"平台","title":"标题（不用标题党）","hook":"开头钩子","body":"正文，段落清楚，可复制发布","tags":["话题标签"],"cta":"行动引导","cover_idea":"封面/首图建议","compliance_note":"合规提醒"}]}',
      `目标：${objective}；切入角度：${angle || "由你结合用户痛点选择"}; 目标人群补充：${audience || "参考核心用户"}`,
      `平台风格要求：${platformInfo.style}`,
      `搭子洞察：${JSON.stringify({ summary: analysis.summary, coreUser: analysis.coreUser, painPoints: analysis.painPoints, valueProps: analysis.valueProps, hooks: analysis.hooks, keywords: analysis.keywords, compliance: analysis.compliance })}`,
      `搭子真实功能：${JSON.stringify(buddy.features)}`,
      `搭子故事：${buddy.baseline.summary}`,
      "文案必须真实、具体、不编造用户案例或数据；结尾可自然引导来搭子 Store 看看。",
    ].join("\n");
    const data = await invokeKimiText({
      prompt,
      systemPrompt: OPS_SYSTEM,
      responseJsonSchema: true,
      models: FEATURE_TEXT_MODELS,
      maxTokens: 4200,
      fetchTimeout: 45000,
    });
    const raw = sanitizeCopyVariants(data, { buddy, platform, fallback });
    const aiHasBody = Array.isArray(data?.variants) && data.variants.some((item) => cleanText(item?.body, 20));
    if (aiHasBody) {
      variants = raw.slice(0, variantCount);
      aiUsed = true;
    }
  } catch (error) {
    console.warn("[opsTeam] 文案 Agent AI 失败，使用模板:", error?.message || error);
  }

  const createdAt = nowIso();
  const copies = variants.map((variant) => ({
    id: newId("copy"),
    buddyId: buddy.id,
    buddyName: buddy.name,
    platform: variant.platform || platform,
    objective,
    angle: cleanText(angle, 120),
    audience: cleanText(audience, 120),
    title: variant.title,
    hook: variant.hook || "",
    body: variant.body,
    tags: variant.tags || [],
    cta: variant.cta || "",
    cover_idea: variant.cover_idea || "",
    compliance_note: variant.compliance_note || buddy.compliance,
    source: aiUsed ? "agent" : "fallback",
    createdAt,
  }));

  await updateOpsWorkspace(userId, (ws) => {
    ws.copies = [...copies, ...(ws.copies || [])].slice(0, ARRAY_LIMITS.copies);
    logAgentRun(ws, {
      agent: "copywriter",
      buddyId: buddy.id,
      status: aiUsed ? "success" : "degraded",
      summary: `为${buddy.name}生成 ${copies.length} 条${platform}文案`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });

  return { copies, ai_used: aiUsed, fallback_used: !aiUsed };
}

// ---------------- 投放方案 Agent ----------------

export function buildFallbackPlan({ buddy, focusPlatform = "", budget = "" }) {
  const analysis = buddy.baseline;
  const platformNames = analysis.channels?.map((item) => item.name) || OPS_PLATFORMS.slice(0, 3).map((item) => item.name);
  const chosen = focusPlatform ? [focusPlatform, ...platformNames.filter((name) => name !== focusPlatform)] : platformNames;
  return {
    title: `${buddy.name} · 冷启动投放方案`,
    summary: `先围绕「${buddy.coreUsers[0] || "核心用户"}」的真实痛点做场景内容，在主平台完成选题验证，再把流量沉淀到搭子 Store 体验和私域沟通。`,
    targetSegments: buddy.coreUsers.slice(0, 4),
    platforms: [...new Set(chosen)].slice(0, 4).map((name, index) => {
      const guidance = platformGuidance(name);
      const baselineChannel = analysis.channels?.find((item) => item.name === name);
      return {
        name,
        fitScore: index === 0 ? 88 : Math.max(55, 80 - index * 8),
        why: baselineChannel?.play || guidance.style.slice(0, 80),
        formats: name === "小红书" ? ["图文笔记", "清单卡片"] : name === "视频号" || name === "抖音" ? ["30-60 秒口播"] : ["专栏文章", "问答"],
        keywords: analysis.keywords.slice(0, 8),
        communities: ["目标用户聚集的公开话题/社群（先征得群主同意）"],
        cadence: index === 0 ? "每周 3 条，连续 2 周" : "每周 1-2 条",
        bestTimes: ["工作日 20:00-22:00", "周末 10:00-12:00"],
        acquisition_tactics: ["用可保存清单/方法引导评论互动", "私信只回复主动咨询者并保留授权记录", "用带追踪参数的链接观察点击和体验转化"],
      };
    }),
    contentPillars: analysis.suggestedAngles.slice(0, 4).map((angle, index) => ({
      theme: angle,
      angle: `${analysis.painPoints[index % analysis.painPoints.length] || analysis.painPoints[0]}`,
      format: index % 2 === 0 ? "真实场景笔记" : "方法清单",
      cta: "来搭子 Store 找到对应的搭子，从最小一步开始",
    })),
    outreachPlaybook: [
      {
        scenario: "主动咨询的用户",
        channel: "站内 / 平台私信",
        message: "先确认对方的具体场景，再给一个最小可行动作；不群发、不连续追问。",
        compliance: "只联系主动咨询或已授权用户；对方拒绝后立即停止并标记。",
      },
    ],
    kpis: [
      { metric: "点击率 CTR", target: "≥ 4%" },
      { metric: "落地页访问率", target: "≥ 60%" },
      { metric: "认领/线索转化", target: "先观察 2 周基线再定目标" },
      { metric: "有效反馈", target: "每周 ≥ 5 条可行动反馈" },
    ],
    experiments: ["同一搭子用两个不同痛点钩子做 A/B 测试", "小红书图文 vs 清单卡片对比", "不同发布时间段对比"],
    budgetPlan: budget
      ? [{ item: "内容制作与小流量测试", percent: 40, note: `预算参考：${budget}，先小额验证内容再放大` }, { item: "优质内容加热", percent: 40, note: "只加热自然互动率达标的内容" }, { item: "工具与素材", percent: 20, note: "预留 20%" }]
      : [{ item: "内容制作", percent: 60, note: "先用自然流量验证，不盲目投流" }, { item: "小额测试", percent: 30, note: "只对已验证内容小额加热" }, { item: "预留", percent: 10, note: "保留机动预算" }],
    complianceNotes: [analysis.compliance, "不自动群发、不抓取登录后数据或私域数据；所有触达需人工确认并遵守平台规则。"],
  };
}

function sanitizePlan(raw, { buddy, focusPlatform, budget }) {
  const fallback = buildFallbackPlan({ buddy, focusPlatform, budget });
  const source = objectOf(raw?.plan || raw);
  const pickList = (key, fallbackList, maxItems = 6, maxLength = 200) => {
    const list = cleanList(source[key], { maxItems, maxLength });
    return list.length > 0 ? list : fallbackList;
  };
  const platforms = Array.isArray(source.platforms) && source.platforms.length > 0
    ? source.platforms.slice(0, 6).map((item) => {
        const p = objectOf(item);
        const name = cleanText(p.name, 30);
        if (!name) return null;
        return {
          name,
          fitScore: Math.max(0, Math.min(100, Math.round(numberOr(p.fitScore ?? p.fit_score, 70)))),
          why: cleanText(p.why, 260),
          formats: cleanList(p.formats, { maxItems: 4, maxLength: 40 }),
          keywords: cleanList(p.keywords, { maxItems: 8, maxLength: 30 }),
          communities: cleanList(p.communities, { maxItems: 4, maxLength: 80 }),
          cadence: cleanText(p.cadence, 120),
          bestTimes: cleanList(p.bestTimes || p.best_times, { maxItems: 4, maxLength: 60 }),
          acquisition_tactics: cleanList(p.acquisition_tactics || p.acquisitionTactics, { maxItems: 5, maxLength: 160 }),
        };
      }).filter(Boolean)
    : fallback.platforms;
  const contentPillars = Array.isArray(source.contentPillars) && source.contentPillars.length > 0
    ? source.contentPillars.slice(0, 6).map((item) => {
        const p = objectOf(item);
        return {
          theme: cleanText(p.theme, 80),
          angle: cleanText(p.angle, 160),
          format: cleanText(p.format, 60),
          cta: cleanText(p.cta, 160),
        };
      }).filter((item) => item.theme && item.angle)
    : fallback.contentPillars;
  const kpis = Array.isArray(source.kpis) && source.kpis.length > 0
    ? source.kpis.slice(0, 6).map((item) => {
        const p = objectOf(item);
        return { metric: cleanText(p.metric, 60), target: cleanText(p.target, 60) };
      }).filter((item) => item.metric)
    : fallback.kpis;
  return {
    title: cleanText(source.title, 100) || fallback.title,
    summary: cleanText(source.summary, 500) || fallback.summary,
    targetSegments: pickList("targetSegments", fallback.targetSegments, 5, 120),
    platforms,
    contentPillars,
    outreachPlaybook: Array.isArray(source.outreachPlaybook) ? source.outreachPlaybook.slice(0, 5).map((item) => {
      const p = objectOf(item);
      return { scenario: cleanText(p.scenario, 80), channel: cleanText(p.channel, 40), message: cleanText(p.message, 260), compliance: cleanText(p.compliance, 180) };
    }).filter((item) => item.message) : fallback.outreachPlaybook,
    kpis,
    experiments: pickList("experiments", fallback.experiments, 5, 140),
    budgetPlan: Array.isArray(source.budgetPlan) ? source.budgetPlan.slice(0, 5).map((item) => {
      const p = objectOf(item);
      return { item: cleanText(p.item, 60), percent: Math.max(0, Math.min(100, Math.round(numberOr(p.percent, 0)))), note: cleanText(p.note, 160) };
    }).filter((item) => item.item) : fallback.budgetPlan,
    complianceNotes: pickList("complianceNotes", fallback.complianceNotes, 5, 220),
  };
}

export async function generatePlanWithAgent({ userId, buddyId, focusPlatform = "", budget = "" }) {
  const startedAt = Date.now();
  const buddy = getOpsBuddy(buddyId);
  if (!buddy) throw httpError(400, "请选择一颗已有搭子", "UNKNOWN_BUDDY");
  const workspace = await readOpsWorkspace(userId);
  const analysis = { ...buddy.baseline, ...objectOf(workspace.buddyAnalyses?.[buddy.id]) };
  const intel = (workspace.intel || []).filter((item) => item.buddyId === buddy.id).slice(0, 5);
  const analytics = computeOpsAnalytics(workspace);
  const fallback = buildFallbackPlan({ buddy, focusPlatform, budget });
  let planRaw = fallback;
  let aiUsed = false;

  try {
    const prompt = [
      `为「${buddy.name}」制定一份可执行的小型投放与获客方案，严格输出 JSON：`,
      '{"plan":{"title":"方案标题","summary":"总体策略","targetSegments":["目标细分人群"],"platforms":[{"name":"平台","fitScore":85,"why":"选择理由","formats":["内容形式"],"keywords":["搜索/话题关键词"],"communities":["目标社区或场景"],"cadence":"发布节奏","bestTimes":["建议时段"],"acquisition_tactics":["获客动作"]}],"contentPillars":[{"theme":"选题主题","angle":"切入角度","format":"形式","cta":"行动引导"}],"outreachPlaybook":[{"scenario":"场景","channel":"渠道","message":"沟通原则/话术方向","compliance":"合规边界"}],"kpis":[{"metric":"指标","target":"目标"}],"experiments":["A/B 实验"],"budgetPlan":[{"item":"预算项","percent":40,"note":"说明"}],"complianceNotes":["合规提醒"]}}',
      `优先平台：${focusPlatform || "由你判断"}；预算参考：${budget || "以自然流量和小额测试为主"}`,
      `搭子洞察：${JSON.stringify({ summary: analysis.summary, coreUser: analysis.coreUser, painPoints: analysis.painPoints, valueProps: analysis.valueProps, hooks: analysis.hooks, keywords: analysis.keywords, channels: analysis.channels, suggestedAngles: analysis.suggestedAngles, compliance: analysis.compliance })}`,
      `搭子功能：${JSON.stringify(buddy.features)}`,
      `已采集的市场情报：${JSON.stringify(intel.map((item) => ({ summary: item.summary, painPoints: item.painPoints, opportunities: item.opportunities, keywords: item.keywords })))}`,
      `已有投放数据摘要：${JSON.stringify({ totals: analytics.totals, by_platform: analytics.by_platform.slice(0, 3) })}`,
      "要求：具体到平台打法和内容选题；不承诺效果；不设计自动群发、爬取私域或绕过平台规则的动作；所有用户触达都需要授权和人工确认。",
    ].join("\n");
    const data = await invokeKimiText({
      prompt,
      systemPrompt: OPS_SYSTEM,
      responseJsonSchema: true,
      models: FEATURE_TEXT_MODELS,
      maxTokens: 5200,
      fetchTimeout: 55000,
    });
    const raw = objectOf(data?.plan || data);
    if (raw && Object.keys(raw).length > 0) {
      planRaw = sanitizePlan(raw, { buddy, focusPlatform, budget });
      aiUsed = true;
    }
  } catch (error) {
    console.warn("[opsTeam] 投放方案 AI 失败，使用基础方案:", error?.message || error);
  }

  const plan = {
    id: newId("plan"),
    buddyId: buddy.id,
    buddyName: buddy.name,
    focusPlatform: cleanText(focusPlatform, 40),
    budget: cleanText(budget, 80),
    source: aiUsed ? "agent" : "fallback",
    createdAt: nowIso(),
    ...planRaw,
  };

  await updateOpsWorkspace(userId, (ws) => {
    ws.plans = [plan, ...(ws.plans || [])].slice(0, ARRAY_LIMITS.plans);
    logAgentRun(ws, {
      agent: "planner",
      buddyId: buddy.id,
      status: aiUsed ? "success" : "degraded",
      summary: `生成${buddy.name}投放与获客方案`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });

  return { plan, ai_used: aiUsed, fallback_used: !aiUsed };
}

// ---------------- 公开情报 Agent ----------------

export function extractIntelFallback(buddy, rawText) {
  const text = cleanMultiline(rawText, 1200);
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const quotes = [];
  for (const line of lines) {
    if (/[“"「]/.test(line) || line.length <= 90) {
      quotes.push(line.slice(0, 110));
      if (quotes.length >= 3) break;
    }
  }
  return {
    summary: text.slice(0, 320) || `关于${buddy.name}目标用户的公开信息`,
    painPoints: buddy.baseline.painPoints.slice(0, 4),
    keywords: buddy.baseline.keywords.slice(0, 8),
    opportunities: buddy.baseline.suggestedAngles.slice(0, 4),
    quotes,
  };
}

async function extractIntelWithAgent(buddy, rawText, references = []) {
  const fallback = extractIntelFallback(buddy, rawText);
  try {
    const prompt = [
      "请把下面这段公开市场资料整理为运营情报，严格输出 JSON：",
      '{"summary":"资料核心结论（200字内）","painPoints":["目标用户真实痛点"],"keywords":["值得关注的搜索/话题关键词"],"opportunities":["可执行的内容或触达机会"],"quotes":["有价值的原话/摘录，最多3条"]}',
      `搭子：${buddy.name}；核心用户：${buddy.coreUsers.join("、")}`,
      `资料来源：${cleanMultiline(rawText, 6500)}`,
      references.length ? `参考链接：${JSON.stringify(references.slice(0, 8))}` : "",
      "只提取资料中体现或合理推断的洞察；不要编造具体数据、人名或案例。",
    ].filter(Boolean).join("\n");
    const data = await invokeKimiText({
      prompt,
      systemPrompt: OPS_SYSTEM,
      responseJsonSchema: true,
      models: FEATURE_TEXT_MODELS,
      maxTokens: 2200,
      fetchTimeout: 35000,
    });
    const raw = objectOf(data);
    const pick = (key, maxItems, maxLength) => {
      const list = cleanList(raw[key], { maxItems, maxLength });
      return list.length > 0 ? list : fallback[key];
    };
    if (!cleanText(raw.summary, 10)) return fallback;
    return {
      summary: cleanText(raw.summary, 500),
      painPoints: pick("painPoints", 6, 160),
      keywords: pick("keywords", 10, 40),
      opportunities: pick("opportunities", 6, 180),
      quotes: pick("quotes", 3, 140),
    };
  } catch (error) {
    console.warn("[opsTeam] 情报提取 AI 失败，使用基础整理:", error?.message || error);
    return fallback;
  }
}

export async function collectOpsIntel({ userId, buddyId, mode = "import", query = "", title = "", source = "", rawText = "" }) {
  const startedAt = Date.now();
  const buddy = getOpsBuddy(buddyId);
  if (!buddy) throw httpError(400, "请选择一颗已有搭子", "UNKNOWN_BUDDY");
  let text = cleanMultiline(rawText, 8000);
  let references = [];
  let queryText = cleanText(query, 300);
  let sourceType = "manual_import";
  let intelTitle = cleanText(title, 120) || `${buddy.name} · 公开资料整理`;

  if (mode === "search") {
    const searchQuery = queryText || `${buddy.name} ${buddy.keywords.slice(0, 4).join(" ")} 用户痛点 平台讨论 2026`;
    const result = await invokeKimiWebSearch({
      query: `请检索公开网页信息：${searchQuery}。重点总结目标用户在公开平台的真实困惑、常见搜索词、内容形态和可参与的公开社区；不要抓取或猜测私域/登录后内容。`,
      maxRounds: 3,
      totalTimeout: 38000,
    }).catch((error) => {
      console.warn("[opsTeam] 公开检索失败:", error?.message || error);
      throw httpError(502, "公开检索暂时不可用，可以先使用「导入公开数据」继续分析", "SEARCH_FAILED");
    });
    text = cleanMultiline(result?.answer, 8000);
    if (text.length < 20) throw httpError(502, "这次公开检索没有返回可用内容，可以换个关键词或使用数据导入", "EMPTY_SEARCH");
    references = Array.isArray(result?.references) ? result.references.slice(0, 12).map((ref) => ({ title: cleanText(ref.title, 120), url: cleanText(ref.url, 500) })).filter((ref) => /^https?:\/\//i.test(ref.url)) : [];
    queryText = searchQuery;
    sourceType = "public_search";
    intelTitle = cleanText(title, 120) || `${buddy.name} · 公开趋势检索`;
  } else {
    if (text.length < 10) throw httpError(400, "请粘贴要分析的公开数据、评论摘录或关键词表", "EMPTY_DATA");
  }

  const extracted = await extractIntelWithAgent(buddy, text, references);
  const intel = {
    id: newId("intel"),
    buddyId: buddy.id,
    buddyName: buddy.name,
    sourceType,
    source: cleanText(source, 120) || (sourceType === "public_search" ? "公开联网检索" : "人工导入公开资料"),
    title: intelTitle,
    query: queryText,
    rawExcerpt: text.slice(0, 3000),
    summary: extracted.summary,
    painPoints: extracted.painPoints,
    keywords: extracted.keywords,
    opportunities: extracted.opportunities,
    quotes: extracted.quotes,
    references,
    createdAt: nowIso(),
  };

  await updateOpsWorkspace(userId, (ws) => {
    ws.intel = [intel, ...(ws.intel || [])].slice(0, ARRAY_LIMITS.intel);
    logAgentRun(ws, {
      agent: "intel",
      buddyId: buddy.id,
      status: references.length > 0 || sourceType === "manual_import" ? "success" : "degraded",
      summary: sourceType === "public_search" ? `完成${buddy.name}公开趋势检索，获得 ${references.length} 个参考来源` : `整理${buddy.name}公开资料情报`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });
  return { intel };
}

// ---------------- 投放执行与数据统计 ----------------

const CAMPAIGN_STATUSES = new Set(["draft", "scheduled", "live", "paused", "done"]);

function sanitizeMetrics(input = {}, existing = {}) {
  const base = objectOf(existing);
  const source = objectOf(input);
  const keys = ["impressions", "clicks", "leads", "conversations", "conversions", "cost"];
  const out = {};
  for (const key of keys) {
    out[key] = source[key] !== undefined ? round2(nonNegative(source[key])) : round2(nonNegative(base[key]));
  }
  return out;
}

function sanitizeCampaign(raw, existing = null, workspace = null) {
  const source = objectOf(raw);
  const prev = objectOf(existing);
  const buddyId = cleanText(source.buddyId ?? prev.buddyId, 64);
  const platform = cleanText(source.platform ?? prev.platform, 40);
  if (!buddyId) throw httpError(400, "请选择搭子", "MISSING_BUDDY");
  if (!platform) throw httpError(400, "请填写投放平台", "MISSING_PLATFORM");
  const buddy = getOpsBuddy(buddyId);
  const friendName = buddy?.name || buddyId;
  let trackingCode = prev.trackingCode || "";
  if (!trackingCode) {
    const used = new Set((workspace?.campaigns || []).map((item) => item.trackingCode));
    do {
      trackingCode = `c${crypto.randomBytes(4).toString("hex")}`;
    } while (used.has(trackingCode));
  }
  const status = CAMPAIGN_STATUSES.has(source.status) ? source.status : (CAMPAIGN_STATUSES.has(prev.status) ? prev.status : "draft");
  const now = nowIso();
  return {
    id: prev.id || newId("camp"),
    buddyId,
    buddyName: friendName,
    platform,
    name: cleanText(source.name ?? prev.name, 100) || `${platform} · ${friendName}投放`,
    objective: cleanText(source.objective ?? prev.objective, 60) || "拉新",
    copyId: cleanText(source.copyId ?? prev.copyId, 64),
    copyText: cleanMultiline(source.copyText ?? prev.copyText, 3000),
    targetSegment: cleanText(source.targetSegment ?? prev.targetSegment, 200),
    angle: cleanText(source.angle ?? prev.angle, 120),
    status,
    scheduledAt: cleanText(source.scheduledAt ?? prev.scheduledAt, 40),
    notes: cleanMultiline(source.notes ?? prev.notes, 1200),
    metrics: sanitizeMetrics(source.metrics, prev.metrics),
    tracking: objectOf(prev.tracking).clicks !== undefined || objectOf(prev.tracking).visits !== undefined
      ? { clicks: nonNegative(prev.tracking.clicks), visits: nonNegative(prev.tracking.visits), claims: nonNegative(prev.tracking.claims) }
      : { clicks: 0, visits: 0, claims: 0 },
    trackingCode,
    createdAt: prev.createdAt || now,
    updatedAt: now,
  };
}

export async function createOpsCampaign(userId, input) {
  let created = null;
  await updateOpsWorkspace(userId, (ws) => {
    const campaign = sanitizeCampaign(input, null, ws);
    created = campaign;
    ws.campaigns = [campaign, ...(ws.campaigns || [])].slice(0, ARRAY_LIMITS.campaigns);
    return ws;
  });
  return created;
}

export async function updateOpsCampaign(userId, campaignId, patch) {
  let updated = null;
  await updateOpsWorkspace(userId, (ws) => {
    const index = (ws.campaigns || []).findIndex((item) => item.id === campaignId);
    if (index < 0) throw httpError(404, "投放计划不存在", "NOT_FOUND");
    const next = sanitizeCampaign(patch, ws.campaigns[index], ws);
    next.createdAt = ws.campaigns[index].createdAt;
    ws.campaigns[index] = next;
    updated = next;
    return ws;
  });
  return updated;
}

export async function deleteOpsCampaign(userId, campaignId) {
  let removed = false;
  await updateOpsWorkspace(userId, (ws) => {
    const target = (ws.campaigns || []).find((item) => item.id === campaignId);
    if (!target) throw httpError(404, "投放计划不存在", "NOT_FOUND");
    ws.campaigns = ws.campaigns.filter((item) => item.id !== campaignId);
    ws.trackingEvents = (ws.trackingEvents || []).filter((item) => item.code !== target.trackingCode);
    removed = true;
    return ws;
  });
  return { removed };
}

function campaignComputed(campaign) {
  const metrics = objectOf(campaign?.metrics);
  const tracking = objectOf(campaign?.tracking);
  const impressions = round2(nonNegative(metrics.impressions));
  const manualClicks = round2(nonNegative(metrics.clicks));
  const trackedClicks = Math.round(nonNegative(tracking.clicks));
  const clicks = round2(manualClicks + trackedClicks);
  const visits = Math.round(nonNegative(tracking.visits));
  const claims = Math.round(nonNegative(tracking.claims));
  const leads = round2(nonNegative(metrics.leads));
  const conversations = round2(nonNegative(metrics.conversations));
  const conversions = round2(nonNegative(metrics.conversions));
  const cost = round2(nonNegative(metrics.cost));
  return {
    impressions,
    clicks,
    manual_clicks: manualClicks,
    tracked_clicks: trackedClicks,
    visits,
    claims,
    leads,
    conversations,
    conversions,
    cost,
    ctr: percent(clicks, impressions),
    visit_rate: percent(visits, clicks),
    claim_rate: percent(claims, visits),
    lead_rate: percent(leads, clicks),
    conversion_rate: percent(conversions, leads),
    click_conversion_rate: percent(conversions, clicks),
    cost_per_lead: leads > 0 ? round2(cost / leads) : null,
    cost_per_conversion: conversions > 0 ? round2(cost / conversions) : null,
  };
}

function aggregateRows(rows, keyName) {
  const map = new Map();
  for (const row of rows) {
    const key = row[keyName] || "未分类";
    if (!map.has(key)) {
      map.set(key, {
        key,
        label: row[keyName === "platform" ? "platform" : "buddyName"] || key,
        campaigns: 0,
        impressions: 0,
        clicks: 0,
        visits: 0,
        claims: 0,
        leads: 0,
        conversations: 0,
        conversions: 0,
        cost: 0,
      });
    }
    const target = map.get(key);
    target.campaigns += 1;
    for (const field of ["impressions", "clicks", "visits", "claims", "leads", "conversations", "conversions", "cost"]) {
      target[field] = round2(target[field] + numberOr(row.computed[field]));
    }
  }
  return [...map.values()].map((item) => ({
    ...item,
    ctr: percent(item.clicks, item.impressions),
    visit_rate: percent(item.visits, item.clicks),
    claim_rate: percent(item.claims, item.visits),
    lead_rate: percent(item.leads, item.clicks),
    conversion_rate: percent(item.conversions, item.leads),
    cost_per_lead: item.leads > 0 ? round2(item.cost / item.leads) : null,
  })).sort((a, b) => (b.clicks + b.leads * 5) - (a.clicks + a.leads * 5));
}

export function computeOpsAnalytics(workspace) {
  const campaigns = Array.isArray(workspace?.campaigns) ? workspace.campaigns : [];
  const rows = campaigns.map((campaign) => ({
    id: campaign.id,
    buddyId: campaign.buddyId,
    buddyName: campaign.buddyName || getOpsBuddy(campaign.buddyId)?.name || campaign.buddyId,
    platform: campaign.platform,
    name: campaign.name,
    objective: campaign.objective,
    status: campaign.status,
    trackingCode: campaign.trackingCode,
    createdAt: campaign.createdAt,
    updatedAt: campaign.updatedAt,
    metrics: objectOf(campaign.metrics),
    tracking: objectOf(campaign.tracking),
    computed: campaignComputed(campaign),
  }));
  const totals = {
    campaigns: rows.length,
    active_campaigns: rows.filter((row) => row.status === "live").length,
    impressions: 0,
    clicks: 0,
    tracked_clicks: 0,
    visits: 0,
    claims: 0,
    leads: 0,
    conversations: 0,
    conversions: 0,
    cost: 0,
  };
  for (const row of rows) {
    totals.impressions += row.computed.impressions;
    totals.clicks += row.computed.clicks;
    totals.tracked_clicks += row.computed.tracked_clicks;
    totals.visits += row.computed.visits;
    totals.claims += row.computed.claims;
    totals.leads += row.computed.leads;
    totals.conversations += row.computed.conversations;
    totals.conversions += row.computed.conversions;
    totals.cost += row.computed.cost;
  }
  for (const field of ["impressions", "clicks", "tracked_clicks", "visits", "claims", "leads", "conversations", "conversions", "cost"]) {
    totals[field] = round2(totals[field]);
  }
  Object.assign(totals, {
    ctr: percent(totals.clicks, totals.impressions),
    visit_rate: percent(totals.visits, totals.clicks),
    claim_rate: percent(totals.claims, totals.visits),
    lead_rate: percent(totals.leads, totals.clicks),
    conversion_rate: percent(totals.conversions, totals.leads),
    click_conversion_rate: percent(totals.conversions, totals.clicks),
    cost_per_lead: totals.leads > 0 ? round2(totals.cost / totals.leads) : null,
  });

  const events = Array.isArray(workspace?.trackingEvents) ? workspace.trackingEvents : [];
  const trend = [];
  for (let i = 13; i >= 0; i -= 1) {
    const date = chinaDate(new Date(), -i);
    const dayEvents = events.filter((event) => (event.date || chinaDate(new Date(event.at))) === date);
    trend.push({
      date,
      clicks: dayEvents.filter((event) => event.event === "click").length,
      visits: dayEvents.filter((event) => event.event === "visit").length,
      claims: dayEvents.filter((event) => event.event === "claim").length,
    });
  }

  return {
    campaigns: rows,
    totals,
    by_platform: aggregateRows(rows, "platform"),
    by_buddy: aggregateRows(rows, "buddyId"),
    funnel: {
      impressions: totals.impressions,
      clicks: totals.clicks,
      visits: totals.visits,
      claims: totals.claims,
      leads: totals.leads,
      conversations: totals.conversations,
      conversions: totals.conversions,
    },
    trend,
  };
}

export async function findOpsCampaignByCode(code) {
  const workspace = await readOpsWorkspace(null);
  const campaign = (workspace.campaigns || []).find((item) => item.trackingCode === code);
  if (!campaign) return null;
  return {
    id: campaign.id,
    buddyId: campaign.buddyId,
    platform: campaign.platform,
    status: campaign.status,
  };
}

export async function trackOpsPublicEvent(code, event) {
  const cleanCode = cleanText(code, 32);
  if (!cleanCode || !["click", "visit", "claim"].includes(event)) return null;
  let found = null;
  await updateOpsWorkspace(null, (ws) => {
    const campaign = (ws.campaigns || []).find((item) => item.trackingCode === cleanCode);
    if (!campaign) return ws;
    const tracking = objectOf(campaign.tracking);
    const field = event === "click" ? "clicks" : event === "visit" ? "visits" : "claims";
    campaign.tracking = {
      clicks: nonNegative(tracking.clicks),
      visits: nonNegative(tracking.visits),
      claims: nonNegative(tracking.claims),
      [field]: nonNegative(tracking[field]) + 1,
    };
    found = { id: campaign.id, buddyId: campaign.buddyId, platform: campaign.platform, status: campaign.status };
    const at = nowIso();
    ws.trackingEvents = [
      {
        id: newId("evt"),
        code: cleanCode,
        campaignId: campaign.id,
        buddyId: campaign.buddyId,
        event,
        at,
        date: chinaDate(new Date()),
      },
      ...(ws.trackingEvents || []),
    ].slice(0, ARRAY_LIMITS.trackingEvents);
    return ws;
  });
  return found;
}

// ---------------- 线索触达 Agent ----------------

const LEAD_STAGES = new Set(["new", "contacted", "replied", "qualified", "converted", "declined"]);

function sanitizeLeadMessage(raw) {
  const source = objectOf(raw);
  const role = source.role === "us" ? "us" : "lead";
  const text = cleanMultiline(source.text, 1200);
  if (!text) return null;
  return { id: newId("msg"), role, text, at: nowIso() };
}

function sanitizeLead(raw, existing = null) {
  const source = objectOf(raw);
  const prev = objectOf(existing);
  const now = nowIso();
  const messages = Array.isArray(prev.messages) ? [...prev.messages] : [];
  const append = sanitizeLeadMessage(source.message);
  if (append) messages.push(append);
  const stage = LEAD_STAGES.has(source.stage) ? source.stage : (LEAD_STAGES.has(prev.stage) ? prev.stage : "new");
  return {
    id: prev.id || newId("lead"),
    name: cleanText(source.name ?? prev.name, 60),
    handle: cleanText(source.handle ?? prev.handle, 100),
    platform: cleanText(source.platform ?? prev.platform, 40) || "站内",
    buddyId: cleanText(source.buddyId ?? prev.buddyId, 64),
    source: cleanText(source.source ?? prev.source, 120),
    stage,
    optIn: source.optIn !== undefined ? Boolean(source.optIn) : (prev.optIn !== undefined ? Boolean(prev.optIn) : false),
    notes: cleanMultiline(source.notes ?? prev.notes, 1200),
    messages: messages.slice(-40),
    lastDraft: cleanMultiline(source.lastDraft ?? prev.lastDraft, 1200),
    lastReplyAt: source.lastReplyAt ?? prev.lastReplyAt ?? null,
    feedbackId: prev.feedbackId || null,
    createdAt: prev.createdAt || now,
    updatedAt: now,
  };
}

export async function createOpsLead(userId, input) {
  let created = null;
  await updateOpsWorkspace(userId, (ws) => {
    const lead = sanitizeLead(input, null);
    if (!lead.name && !lead.handle) throw httpError(400, "请填写线索昵称或联系方式", "MISSING_LEAD_NAME");
    created = lead;
    ws.leads = [lead, ...(ws.leads || [])].slice(0, ARRAY_LIMITS.leads);
    return ws;
  });
  return created;
}

export async function updateOpsLead(userId, leadId, patch) {
  let updated = null;
  await updateOpsWorkspace(userId, (ws) => {
    const index = (ws.leads || []).findIndex((item) => item.id === leadId);
    if (index < 0) throw httpError(404, "线索不存在", "NOT_FOUND");
    const next = sanitizeLead(patch, ws.leads[index]);
    next.createdAt = ws.leads[index].createdAt;
    ws.leads[index] = next;
    updated = next;
    return ws;
  });
  return updated;
}

export async function deleteOpsLead(userId, leadId) {
  await updateOpsWorkspace(userId, (ws) => {
    ws.leads = (ws.leads || []).filter((item) => item.id !== leadId);
    return ws;
  });
  return { removed: true };
}

function leadConversationText(lead) {
  const lines = (lead.messages || []).slice(-12).map((message) => `${message.role === "us" ? "我方" : "对方"}：${message.text}`);
  if (lead.notes) lines.unshift(`备注：${lead.notes}`);
  return lines.join("\n").slice(0, 4000);
}

export async function generateLeadReply({ userId, leadId, instruction = "" }) {
  const startedAt = Date.now();
  const workspace = await readOpsWorkspace(userId);
  const lead = (workspace.leads || []).find((item) => item.id === leadId);
  if (!lead) throw httpError(404, "线索不存在", "NOT_FOUND");
  const buddy = getOpsBuddy(lead.buddyId);
  const analysis = buddy ? { ...buddy.baseline, ...objectOf(workspace.buddyAnalyses?.[buddy.id]) } : null;
  const conversation = leadConversationText(lead) || "对方还没有发来消息，可先做一次轻量开场确认需求。";
  const fallbackDraft = lead.messages?.some((item) => item.role === "lead")
    ? "谢谢你愿意说这些。我先确认一下：你现在最想解决的是哪一件具体的小事？我可以先陪你把它拆成今天能做的一步。如果暂时不想继续，也可以直接告诉我。"
    : "你好，看到你对这类陪伴方式感兴趣。方便说说你现在最想解决的具体场景吗？我先帮你判断它是否适合，不适合也会直说，不会一直打扰你。";
  let draft = fallbackDraft;
  let nextStep = "等待对方回复；如对方表示不需要，立即标记 declined 并停止联系。";
  let riskNote = "仅联系主动咨询或已获授权的用户；不群发、不施压，尊重拒绝和退订。";
  let feedbackHint = "";
  let aiUsed = false;

  try {
    const prompt = [
      "你是用户触达 Agent，请根据线索对话写一条自然、克制、尊重边界的下一条回复，严格输出 JSON：",
      '{"reply":"给对方的回复，120字内，先理解再给一个具体小建议","follow_up_question":"可选的追问","next_step":"运营下一步动作","risk_note":"需要注意的合规或情绪风险","feedback_hint":"从对话里读到的用户需求/顾虑摘要"}',
      `搭子：${buddy ? buddy.name : lead.buddyId || "心栈搭子"}`,
      buddy ? `搭子定位：${analysis.summary}；核心用户：${analysis.coreUser}；合规边界：${analysis.compliance}` : "",
      `线索：${lead.name || lead.handle || "匿名用户"}；平台：${lead.platform}；阶段：${lead.stage}；是否已授权联系：${lead.optIn ? "是" : "否"}`,
      `对话记录：\n${conversation}`,
      instruction ? `本次补充要求：${cleanText(instruction, 300)}` : "",
      "如果对方没有授权联系，请只输出“需先确认授权”的提醒而不是主动推销话术；不要承诺效果、不要制造焦虑、不要编造身份。",
    ].filter(Boolean).join("\n");
    const data = await invokeKimiText({
      prompt,
      systemPrompt: OPS_SYSTEM,
      responseJsonSchema: true,
      models: FEATURE_TEXT_MODELS,
      maxTokens: 1600,
      fetchTimeout: 30000,
    });
    const raw = objectOf(data);
    if (cleanText(raw.reply, 10)) {
      draft = cleanMultiline(raw.reply, 600);
      nextStep = cleanText(raw.next_step, 160) || nextStep;
      riskNote = cleanText(raw.risk_note, 200) || riskNote;
      feedbackHint = cleanText(raw.feedback_hint, 200);
      aiUsed = true;
    }
  } catch (error) {
    console.warn("[opsTeam] 触达回复 AI 失败，使用保守草稿:", error?.message || error);
  }

  await updateOpsWorkspace(userId, (ws) => {
    const target = (ws.leads || []).find((item) => item.id === leadId);
    if (target) {
      target.lastDraft = draft;
      target.lastReplyAt = nowIso();
      target.updatedAt = nowIso();
    }
    logAgentRun(ws, {
      agent: "outreach",
      buddyId: lead.buddyId || "",
      status: aiUsed ? "success" : "degraded",
      summary: `为线索「${lead.name || lead.handle || "未命名"}」生成沟通回复草稿`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });

  return { reply: draft, next_step: nextStep, risk_note: riskNote, feedback_hint: feedbackHint, ai_used: aiUsed };
}

export function classifyFeedbackFallback(item) {
  const content = cleanMultiline(item?.content || "", 3000);
  const lower = content.toLowerCase();
  const categoryRules = [
    [/自杀|自伤|不想活|伤害自己|没有意义|活不下去/, "risk", "P0", "立即人工确认安全风险，必要时联系紧急联系人/专业机构"],
    [/泄露|诈骗|盗号|安全漏洞|隐私/, "risk", "P0", "立即核查数据与账号安全，并回复用户说明处理进展"],
    [/无法登录|登不上|数据丢失|崩溃|白屏|打不开|扣费|重复扣|无法支付|支付失败|退款/, "bug", "P0", "研发优先排查并回访受影响用户"],
  ];
  for (const [pattern, category, priority, action] of categoryRules) {
    if (pattern.test(lower)) {
      return finishFallbackAnalysis(item, content, { category, priority, important: true, action, sentiment: "negative" });
    }
  }
  if (/bug|报错|错误|失败|不能|无法|卡住|卡顿|太慢|闪退|没反应|加载不出/.test(lower)) {
    return finishFallbackAnalysis(item, content, { category: "bug", priority: "P1", important: true, action: "整理复现步骤，转交对应负责人处理", sentiment: "negative" });
  }
  if (/价格|付费|会员|订阅|点数|收费|太贵|免费|买不了/.test(lower)) {
    return finishFallbackAnalysis(item, content, { category: "pricing", priority: "P1", important: true, action: "记录付费/价格反馈，评估商业化和用户预期", sentiment: "negative" });
  }
  if (/希望|建议|能不能|可以加|增加|需要|想要|支持|最好/.test(lower)) {
    return finishFallbackAnalysis(item, content, { category: "feature", priority: "P2", important: true, action: "归入需求池，评估与当前搭子路线的匹配度", sentiment: "neutral" });
  }
  if (/好用|喜欢|感谢|不错|很棒|有帮助|解决了|爱了|太棒/.test(lower)) {
    return finishFallbackAnalysis(item, content, { category: "praise", priority: "P3", important: false, action: "可作为用户证言素材；征得同意后再公开使用", sentiment: "positive" });
  }
  return finishFallbackAnalysis(item, content, { category: "other", priority: "P3", important: false, action: "归档观察，等待更多同类反馈", sentiment: "neutral" });
}

function guessBuddyId(content) {
  if (/教陪|陪写|作业|番茄|错题|拍照批改/.test(content)) return "tutor";
  if (/心理|情绪|照见|倾诉|内耗|焦虑/.test(content)) return "psychology";
  if (/育儿|宝宝|孩子身高|成长曲线|辅食|发烧/.test(content)) return "parenting";
  if (/家庭健康|血压|血糖|体检|用药|父母健康/.test(content)) return "family_health";
  if (/学习搭子|备考|学习打卡|复盘/.test(content)) return "study";
  if (/旅游|行程|攻略/.test(content)) return "travel";
  if (/读书|阅读|书单|讲书/.test(content)) return "reading";
  if (/早起|起床/.test(content)) return "morning";
  if (/跑步|半马|配速|跑量/.test(content)) return "running";
  if (/命理|八字|紫微|问事|排盘/.test(content)) return "destiny";
  return "";
}

function finishFallbackAnalysis(item, content, { category, priority, important, action, sentiment }) {
  return {
    important,
    priority,
    category,
    sentiment,
    summary: cleanText(content, 90) || "用户反馈",
    action,
    buddyId: cleanText(item?.buddyId, 64) || guessBuddyId(content),
    keyNeeds: [],
    analyzedAt: nowIso(),
    source: "fallback",
  };
}

function sanitizeAiFeedbackAnalysis(raw, item, fallback) {
  const source = objectOf(raw);
  const priority = ["P0", "P1", "P2", "P3"].includes(source.priority) ? source.priority : fallback.priority;
  const category = ["bug", "feature", "pricing", "experience", "content", "risk", "praise", "other"].includes(source.category) ? source.category : fallback.category;
  const sentiment = ["positive", "neutral", "negative", "mixed"].includes(source.sentiment) ? source.sentiment : fallback.sentiment;
  const summary = cleanText(source.summary, 180) || fallback.summary;
  return {
    important: source.important !== undefined ? Boolean(source.important) : fallback.important,
    priority,
    category,
    sentiment,
    summary,
    action: cleanText(source.action, 220) || fallback.action,
    buddyId: cleanText(source.buddy_id || source.buddyId, 64) || guessBuddyId(`${item?.content || ""} ${summary}`),
    keyNeeds: cleanList(source.key_needs || source.keyNeeds, { maxItems: 5, maxLength: 80 }),
    analyzedAt: nowIso(),
    source: "agent",
  };
}

// ---------------- 反馈筛选与推送 ----------------

const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2, P3: 3 };

export function feedbackKey(item) {
  return `${item?.source === "user" ? "user" : "ops"}:${item?.id || ""}`;
}

export async function listUserFeedbackForOps(limit = 100) {
  const rows = await prisma.feedback.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(200, Number(limit) || 100)),
    select: { id: true, userId: true, type: true, status: true, content: true, contactInfo: true, createdAt: true },
  });
  return rows.map((row) => ({
    id: row.id,
    source: "user",
    userId: row.userId || null,
    type: row.type || "other",
    status: row.status || "pending",
    content: row.content || "",
    contact: row.contactInfo || "",
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt || ""),
  }));
}

function storedAnalysis(workspace, key) {
  const value = workspace?.feedbackAnalysis?.[key];
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return Object.keys(value).length > 0 ? value : null;
}

export function mergeFeedbackItems(workspace, userFeedback = []) {
  const userItems = (userFeedback || []).map((item) => ({
    ...item,
    source: "user",
    platform: "产品内反馈",
    key: `user:${item.id}`,
    analysis: storedAnalysis(workspace, `user:${item.id}`),
  }));
  const opsItems = (workspace?.extraFeedback || []).map((item) => ({
    id: item.id,
    source: "ops",
    type: item.type || "other",
    status: "pending",
    content: item.content || "",
    contact: item.contact || "",
    platform: item.platform || "",
    buddyId: item.buddyId || "",
    sourceLeadId: item.sourceLeadId || null,
    createdAt: item.createdAt || nowIso(),
    key: `ops:${item.id}`,
    analysis: storedAnalysis(workspace, `ops:${item.id}`),
  }));
  return [...userItems, ...opsItems].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function analyzeFeedbackWithAgent({ userId, force = false }) {
  const startedAt = Date.now();
  const workspace = await readOpsWorkspace(userId);
  const userFeedback = await listUserFeedbackForOps(120);
  const merged = mergeFeedbackItems(workspace, userFeedback);
  const pending = merged
    .filter((item) => force || !item.analysis)
    .slice(0, 60);
  if (pending.length === 0) {
    return {
      analyzed: 0,
      important: merged.filter((item) => item.analysis?.important).length,
      total: merged.length,
      ai_used: false,
    };
  }
  const aiMap = new Map();
  let aiUsed = false;
  const compact = pending.map((item) => ({
    key: item.key,
    source: item.source,
    platform: item.platform,
    buddyId: item.buddyId || "",
    type: item.type,
    content: String(item.content || "").slice(0, 450),
  }));
  try {
    const prompt = [
      "请对下面用户反馈逐条分类和优先级判断，严格输出 JSON：",
      '{"items":[{"key":"反馈key","important":true,"priority":"P0|P1|P2|P3","category":"bug|feature|pricing|experience|content|risk|praise|other","sentiment":"positive|neutral|negative|mixed","summary":"一句话摘要","action":"建议动作","buddyId":"相关搭子id，可空","keyNeeds":["关键需求"]}]}',
      "优先级口径：P0=安全/隐私/资金/阻断使用；P1=核心功能故障或明确商业信号；P2=有价值的体验/功能建议；P3=一般表扬或低优先信息。只保留真正需要核心团队关注的 important。",
      `反馈列表：${JSON.stringify(compact)}`,
    ].join("\n");
    const data = await invokeKimiText({
      prompt,
      systemPrompt: OPS_SYSTEM,
      responseJsonSchema: true,
      models: FEATURE_TEXT_MODELS,
      maxTokens: 5200,
      fetchTimeout: 50000,
    });
    const items = Array.isArray(data?.items) ? data.items : [];
    for (const item of items) {
      const source = objectOf(item);
      const key = cleanText(source.key, 80);
      if (key) aiMap.set(key, source);
    }
    aiUsed = aiMap.size > 0;
  } catch (error) {
    console.warn("[opsTeam] 反馈分析 AI 失败，使用规则筛选:", error?.message || error);
  }

  const updates = {};
  const importantCount = { count: 0 };
  for (const item of pending) {
    const fallback = classifyFeedbackFallback(item);
    const aiRaw = aiMap.get(item.key);
    const analysis = aiRaw ? sanitizeAiFeedbackAnalysis(aiRaw, item, fallback) : fallback;
    if (analysis.source === "fallback") analysis.analyzedAt = nowIso();
    updates[item.key] = analysis;
    if (analysis.important) importantCount.count += 1;
  }

  const saved = await updateOpsWorkspace(userId, (ws) => {
    ws.feedbackAnalysis = { ...objectOf(ws.feedbackAnalysis), ...updates };
    logAgentRun(ws, {
      agent: "feedback",
      buddyId: "",
      status: aiUsed ? "success" : "degraded",
      summary: `分析 ${pending.length} 条反馈，筛出 ${importantCount.count} 条重要反馈`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });
  const updatedMerged = mergeFeedbackItems(saved, userFeedback);
  return {
    analyzed: pending.length,
    important: updatedMerged.filter((item) => item.analysis?.important).length,
    total: updatedMerged.length,
    ai_used: aiUsed,
  };
}

export async function pushFeedbackDigest({ userId, keys = null }) {
  const startedAt = Date.now();
  const workspace = await readOpsWorkspace(userId);
  const userFeedback = await listUserFeedbackForOps(120);
  const merged = mergeFeedbackItems(workspace, userFeedback);
  const selectedSet = Array.isArray(keys) && keys.length > 0 ? new Set(keys.map((key) => cleanText(key, 100))) : null;
  const important = merged
    .map((item) => {
      const analysis = item.analysis || classifyFeedbackFallback(item);
      return { item, analysis };
    })
    .filter(({ item, analysis }) => analysis.important && (!selectedSet || selectedSet.has(item.key)))
    .sort((a, b) => {
      const priorityDiff = (PRIORITY_ORDER[a.analysis.priority] ?? 3) - (PRIORITY_ORDER[b.analysis.priority] ?? 3);
      if (priorityDiff !== 0) return priorityDiff;
      return String(b.item.createdAt || "").localeCompare(String(a.item.createdAt || ""));
    })
    .slice(0, 15);
  if (important.length === 0) {
    throw httpError(400, "暂时没有重要反馈可推送，请先运行反馈分析 Agent 或选择反馈", "NO_IMPORTANT_FEEDBACK");
  }
  const items = important.map(({ item, analysis }) => ({
    key: item.key,
    priority: analysis.priority,
    category: analysis.category,
    sentiment: analysis.sentiment,
    summary: analysis.summary,
    action: analysis.action,
    content: String(item.content || "").slice(0, 800),
    source: item.source === "user" ? "产品内用户反馈" : "运营沟通反馈",
    platform: item.platform || "",
    contact: item.contact || "",
    buddyId: analysis.buddyId || item.buddyId || "",
    createdAt: item.createdAt,
  }));
  const digest = {
    id: newId("digest"),
    title: `${chinaDate()} 重要反馈摘要`,
    createdAt: nowIso(),
    count: items.length,
    items,
    createdBy: userId,
    email: { sent: false, reason: "pending" },
    notified_admins: 0,
  };
  let email = { sent: false, reason: "not_configured" };
  try {
    email = await sendOpsDigestMail(digest);
  } catch (error) {
    console.error("[opsTeam] 摘要邮件发送失败:", error?.message || error);
    email = { sent: false, reason: "send_failed" };
  }
  digest.email = email;

  let notifiedAdmins = 0;
  try {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    const bodyLines = items.slice(0, 3).map((item) => `[${item.priority}] ${item.summary}`).join("\n");
    for (const admin of admins) {
      try {
        await prisma.notification.create({
          data: {
            userId: admin.id,
            title: `运营反馈摘要 · ${items.length} 条重要反馈`,
            body: bodyLines || "查看运营 Agent 团队反馈中心",
            channel: "in_app",
            status: "SENT",
            payload: {
              type: "ops_feedback_digest",
              link: "/adminops",
              digest_id: digest.id,
              count: items.length,
            },
          },
        });
        notifiedAdmins += 1;
      } catch (error) {
        console.warn("[opsTeam] 创建管理员站内通知失败:", error?.message || error);
      }
    }
  } catch (error) {
    console.warn("[opsTeam] 查询管理员失败:", error?.message || error);
  }
  digest.notified_admins = notifiedAdmins;

  const saved = await updateOpsWorkspace(userId, (ws) => {
    ws.digests = [digest, ...(ws.digests || [])].slice(0, ARRAY_LIMITS.digests);
    logAgentRun(ws, {
      agent: "feedback",
      buddyId: "",
      status: "success",
      summary: `推送 ${items.length} 条重要反馈给核心团队（站内通知 ${notifiedAdmins} 人）`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });
  const savedDigest = (saved.digests || []).find((item) => item.id === digest.id) || digest;
  return {
    digest: savedDigest,
    email_status: email.sent ? "sent" : (email.reason || "not_configured"),
    notified_admins: notifiedAdmins,
  };
}

export async function extractLeadFeedback({ userId, leadId }) {
  const startedAt = Date.now();
  const workspace = await readOpsWorkspace(userId);
  const lead = (workspace.leads || []).find((item) => item.id === leadId);
  if (!lead) throw httpError(404, "线索不存在", "NOT_FOUND");
  const conversation = leadConversationText(lead);
  if (!conversation.trim()) throw httpError(400, "这条线索还没有对话或备注，先记录沟通内容", "EMPTY_CONVERSATION");
  const buddy = getOpsBuddy(lead.buddyId);
  const fallback = classifyFeedbackFallback({ content: conversation, buddyId: lead.buddyId });
  let analysis = { ...fallback, buddyId: lead.buddyId || fallback.buddyId, source: "fallback" };
  let summary = cleanText(conversation, 140);
  let aiUsed = false;
  try {
    const prompt = [
      "请从下面的用户沟通对话中提取可反馈给产品团队的信息，严格输出 JSON：",
      '{"summary":"用户需求/问题摘要（80字内）","important":true,"priority":"P0|P1|P2|P3","category":"bug|feature|pricing|experience|content|risk|praise|other","sentiment":"positive|neutral|negative|mixed","key_needs":["关键需求/顾虑"],"action":"建议动作","buddy_id":"相关搭子id"}',
      `搭子：${buddy ? buddy.name : lead.buddyId || "未知"}`,
      `对话：\n${conversation}`,
      "只提取对方明确表达或强烈暗示的需求；没有明确反馈时 important 设为 false。",
    ].join("\n");
    const data = await invokeKimiText({
      prompt,
      systemPrompt: OPS_SYSTEM,
      responseJsonSchema: true,
      models: FEATURE_TEXT_MODELS,
      maxTokens: 1600,
      fetchTimeout: 30000,
    });
    const raw = objectOf(data);
    if (cleanText(raw.summary, 5)) {
      analysis = sanitizeAiFeedbackAnalysis(raw, { content: conversation, buddyId: lead.buddyId }, fallback);
      analysis.buddyId = cleanText(raw.buddy_id || raw.buddyId, 64) || lead.buddyId || analysis.buddyId;
      summary = analysis.summary;
      aiUsed = true;
    }
  } catch (error) {
    console.warn("[opsTeam] 线索反馈提取 AI 失败，使用规则整理:", error?.message || error);
  }
  const createdAt = nowIso();
  const feedback = {
    id: newId("opsfb"),
    source: "ops",
    type: "other",
    content: `${summary}\n\n来源对话：\n${conversation.slice(0, 900)}`,
    contact: lead.handle || lead.name || "",
    platform: lead.platform || "",
    buddyId: analysis.buddyId || lead.buddyId || "",
    sourceLeadId: lead.id,
    createdAt,
  };
  const key = `ops:${feedback.id}`;
  analysis = { ...analysis, analyzedAt: createdAt };
  await updateOpsWorkspace(userId, (ws) => {
    ws.extraFeedback = [feedback, ...(ws.extraFeedback || [])].slice(0, ARRAY_LIMITS.extraFeedback);
    ws.feedbackAnalysis = { ...objectOf(ws.feedbackAnalysis), [key]: analysis };
    const targetLead = (ws.leads || []).find((item) => item.id === leadId);
    if (targetLead) {
      targetLead.feedbackId = feedback.id;
      targetLead.updatedAt = createdAt;
    }
    logAgentRun(ws, {
      agent: "outreach",
      buddyId: lead.buddyId || "",
      status: aiUsed ? "success" : "degraded",
      summary: `从线索「${lead.name || lead.handle || "未命名"}」沉淀一条反馈`,
      durationMs: Date.now() - startedAt,
    });
    return ws;
  });
  return { feedback: { ...feedback, key, analysis }, ai_used: aiUsed };
}

// ---------------- 页面快照 ----------------

export async function getOpsSnapshot(fallbackUserId) {
  const ownerId = await resolveOpsOwnerId(fallbackUserId);
  const [workspace, stats, userFeedback] = await Promise.all([
    readWorkspaceForOwner(ownerId),
    getOpsProductStats().catch(() => null),
    listUserFeedbackForOps(120).catch(() => []),
  ]);
  const mergedFeedback = mergeFeedbackItems(workspace, userFeedback);
  const analytics = computeOpsAnalytics(workspace);
  return {
    updated_at: workspace.updatedAt,
    autopilot: normalizeAutopilot(workspace.autopilot),
    agents: Object.entries(AGENTS).map(([id, meta]) => ({ id, ...meta })),
    platforms: OPS_PLATFORMS,
    insights: listBuddyInsights(workspace),
    product_stats: stats,
    workspace: {
      ...workspace,
      campaigns: (workspace.campaigns || []).map((campaign) => ({
        ...campaign,
        tracking_path: `/api/ops/r/${campaign.trackingCode}`,
      })),
    },
    feedback: mergedFeedback,
    feedback_summary: {
      total: mergedFeedback.length,
      analyzed: mergedFeedback.filter((item) => item.analysis).length,
      important: mergedFeedback.filter((item) => item.analysis?.important).length,
    },
    analytics,
  };
}
