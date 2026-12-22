// 自定义搭子的资料库检索：
// 用户上传的资料不是只读一遍就结束——聊到相关问题时，从整颗搭子的资料里
// 找出最相关的片段，连同来源名称一起交给模型，让搭子越用越像这个领域的专家。
// 不引入向量库：中文按 2-4 字片段、英文按词做轻量词法匹配，足够在单用户资料量级下工作。

import { prisma } from "../lib/prisma.js";
import { isHiddenMaterialRow } from "./materialScopes.js";
import { looksLikePsychologyBuddy } from "./psychologyBuddy.js";
import { looksLikeDestinyBuddy } from "./destinyKnowledge.js";
import { looksLikeParentingBuddy } from "./parentingGuidance.js";
import { looksLikeFamilyDoctorBuddy } from "./familyHealth.js";

const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 120;
const MAX_CHUNKS_PER_MATERIAL = 2;
const DEFAULT_MAX_CHARS = 7000;
const MATERIAL_PAGE_SIZE = 100;

const STOPWORDS = new Set([
  "的", "了", "和", "与", "及", "或", "是", "在", "有", "我", "你", "他", "她", "它",
  "我们", "你们", "他们", "这个", "那个", "这些", "那些", "一个", "一种", "什么",
  "怎么", "怎样", "如何", "可以", "需要", "应该", "以及", "还是", "已经", "因为",
  "所以", "但是", "如果", "然后", "现在", "请", "帮", "帮我", "一下", "一些",
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "is", "are",
]);

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

/** 把长资料切成带重叠的片段，避免关键句被截断。 */
export function chunkText(text, { size = CHUNK_SIZE, overlap = CHUNK_OVERLAP } = {}) {
  const raw = normalizeText(text);
  if (!raw) return [];
  const safeSize = Math.max(200, Math.min(2000, Number(size) || CHUNK_SIZE));
  const safeOverlap = Math.max(0, Math.min(safeSize - 50, Number(overlap) || 0));
  if (raw.length <= safeSize) return [raw];
  const chunks = [];
  const step = safeSize - safeOverlap;
  for (let start = 0; start < raw.length; start += step) {
    const end = Math.min(raw.length, start + safeSize);
    chunks.push(raw.slice(start, end));
    if (end >= raw.length) break;
  }
  return chunks;
}

/** 中文用 2-4 字片段，英文/数字按词，过滤常见虚词。 */
export function tokenizeQuery(query) {
  const text = normalizeText(query).toLowerCase();
  if (!text) return [];
  const tokens = new Set();
  const segments = text.match(/[一-鿿]+|[a-z0-9][a-z0-9._-]*/g) || [];
  for (const segment of segments) {
    if (/^[a-z0-9]/.test(segment)) {
      if (segment.length >= 2 && !STOPWORDS.has(segment)) tokens.add(segment);
      continue;
    }
    if (segment.length <= 4) {
      if (!STOPWORDS.has(segment)) tokens.add(segment);
      continue;
    }
    for (let size = 2; size <= 4; size += 1) {
      for (let index = 0; index + size <= segment.length; index += 1) {
        const token = segment.slice(index, index + size);
        if (!STOPWORDS.has(token)) tokens.add(token);
      }
    }
  }
  return [...tokens].slice(0, 60);
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index >= 0 && count < 8) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/**
 * 按与问题的相关度挑片段；没有命中时退回最新资料，保证搭子至少有可用上下文。
 * @returns {{ chunks: Array<{name:string,text:string,score:number}>, sources: string[] }}
 */
export function rankMaterialChunks(materials = [], query = "", { limit = 6, featureId = null } = {}) {
  const tokens = tokenizeQuery(query);
  const candidates = [];
  for (const material of Array.isArray(materials) ? materials : []) {
    if (!material || !normalizeText(material.text)) continue;
    const name = normalizeText(material.name).slice(0, 120) || "资料";
    const chunks = chunkText(material.text);
    chunks.forEach((chunk, index) => {
      const lower = chunk.toLowerCase();
      const titleHit = tokens.reduce((sum, token) => sum + countOccurrences(name.toLowerCase(), token) * 3, 0);
      const bodyHit = tokens.reduce((sum, token) => sum + countOccurrences(lower, token) * Math.min(3, token.length), 0);
      const featureBonus = featureId && String(material.buddyId || "").endsWith(`::feature::${featureId}`) ? 8 : 0;
      const relevance = titleHit + bodyHit + featureBonus;
      candidates.push({
        materialId: material.id || "",
        name,
        text: chunk,
        index,
        createdAt: material.createdAt ? new Date(material.createdAt).getTime() || 0 : 0,
        relevance,
        score: relevance + (index === 0 ? 1 : 0),
      });
    });
  }
  if (candidates.length === 0) return { chunks: [], sources: [] };

  const ranked = [...candidates].sort((a, b) => b.score - a.score || b.createdAt - a.createdAt);
  const selected = [];
  const perMaterial = new Map();
  for (const chunk of ranked) {
    if (selected.length >= limit) break;
    if (tokens.length > 0 && chunk.relevance <= 0) break;
    const used = perMaterial.get(chunk.name) || 0;
    if (used >= MAX_CHUNKS_PER_MATERIAL) continue;
    perMaterial.set(chunk.name, used + 1);
    selected.push(chunk);
  }

  // 问题没有命中任何关键词：按最新资料取片段，而不是空手回答。
  if (selected.length === 0) {
    const latest = [...candidates].sort((a, b) => b.createdAt - a.createdAt);
    const byName = new Map();
    for (const chunk of latest) {
      if (selected.length >= limit) break;
      const used = byName.get(chunk.name) || 0;
      if (used >= 1) continue;
      byName.set(chunk.name, 1);
      selected.push(chunk);
    }
  }

  const sources = [...new Set(selected.map((chunk) => chunk.name))];
  return { chunks: selected, sources };
}

function formatChunks(chunks, maxChars = DEFAULT_MAX_CHARS) {
  const parts = [];
  let total = 0;
  for (const chunk of chunks) {
    const block = `【${chunk.name}】\n${chunk.text}`;
    if (total + block.length > maxChars) {
      const room = Math.max(0, maxChars - total - 16);
      if (room < 80) break;
      parts.push(block.slice(0, room));
      break;
    }
    parts.push(block);
    total += block.length;
  }
  return parts.join("\n\n");
}

/**
 * 分页读取一颗搭子（含各智能功能）的全部资料行，不设份数上限；
 * 资料作为数据库使用，每页 100 条按 id 游标翻完。
 */
async function loadAllBuddyMaterialRows(userId, buddyId, select) {
  const where = {
    userId,
    OR: [
      { buddyId },
      { buddyId: { startsWith: `${buddyId}::feature::` } },
    ],
  };
  const rows = [];
  let cursorId = null;
  for (;;) {
    const page = await prisma.buddyMaterial.findMany({
      where,
      orderBy: { id: "desc" },
      ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      take: MATERIAL_PAGE_SIZE,
      select,
    });
    rows.push(...page);
    if (page.length < MATERIAL_PAGE_SIZE) break;
    cursorId = page[page.length - 1].id;
  }
  return rows.sort((a, b) => {
    const left = a.createdAt ? new Date(a.createdAt).getTime() || 0 : 0;
    const right = b.createdAt ? new Date(b.createdAt).getTime() || 0 : 0;
    return right - left;
  });
}

function preserveMaterialText(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * 读取一颗自定义搭子的资料库（含它在各个智能功能里上传的资料），
 * 根据当前问题挑选最相关的片段。资料份数不设上限（分页读取全部）。
 */
export async function loadBuddyKnowledge({
  userId,
  buddyId,
  featureId = null,
  query = "",
  maxChars = DEFAULT_MAX_CHARS,
  limit = 6,
} = {}) {
  if (!userId || !buddyId) return { text: "", sources: [], total: 0 };
  const rows = await loadAllBuddyMaterialRows(userId, buddyId, {
    id: true, name: true, text: true, buddyId: true, fileType: true, createdAt: true,
  });
  // 论文工作稿是用户在左侧编辑的草稿，不应当成「参考资料」混进对话上下文。
  const usableRows = rows.filter((row) => !isHiddenMaterialRow(row));
  if (usableRows.length === 0) return { text: "", sources: [], total: 0 };
  const materials = usableRows.map((row) => ({
    ...row,
    ownerBuddyId: buddyId,
  }));
  const { chunks, sources } = rankMaterialChunks(materials, query, { limit, featureId });
  return {
    text: formatChunks(chunks, maxChars),
    sources,
    total: usableRows.length,
  };
}

/**
 * 论文生成专用的资料库上下文：
 * - 资料库包含搭子「资料」模块和所有论文功能里上传的全部资料，作为数据库使用；
 * - 用户勾选的资料优先放入全文；未勾选时按主题从全部资料中检索相关片段；
 * - 同时返回资料目录与本次实际使用到的资料，前端可展示可追溯的来源。
 */
export async function loadPaperMaterials({
  userId,
  buddyId,
  query = "",
  selectedMaterialIds = [],
  maxChars = 36000,
} = {}) {
  if (!userId || !buddyId) return { text: "", catalog: "", sources: [], used: [], total: 0 };
  const rows = await loadAllBuddyMaterialRows(userId, buddyId, {
    id: true, name: true, text: true, buddyId: true, fileType: true, createdAt: true,
  });
  const usableRows = rows.filter((row) => !isHiddenMaterialRow(row) && normalizeText(row.text));
  const materials = usableRows.map((row) => ({ ...row, ownerBuddyId: buddyId }));
  const budget = Math.max(2000, Math.min(60000, Number(maxChars) || 36000));
  const byId = new Map(materials.map((row) => [row.id, row]));
  const selectedIds = [...new Set((Array.isArray(selectedMaterialIds) ? selectedMaterialIds : []).map(String).filter(Boolean))]
    .filter((id) => byId.has(id));

  const blocks = [];
  let usedChars = 0;
  const used = [];
  const pushBlock = (name, body, { id = "", mode = "excerpt", chars = 0 } = {}) => {
    const header = `【${name}】${mode === "full" ? "（全文）" : "（相关片段）"}\n`;
    const room = budget - usedChars - header.length;
    if (room < 80) return false;
    let text = String(body || "");
    let truncated = false;
    if (text.length > room) {
      text = `${text.slice(0, room)}\n…（资料较长，本次先取前 ${room} 字；可在资料库查看完整原文）`;
      truncated = true;
    }
    blocks.push(`${header}${text}`);
    usedChars += header.length + text.length;
    used.push({ id, name, chars: chars || String(body || "").length, mode, truncated });
    return !truncated;
  };

  // 1) 用户明确勾选的资料：优先完整放入（在上下文预算内尽量给全文）。
  for (const id of selectedIds) {
    const row = byId.get(id);
    if (!row) continue;
    const name = normalizeText(row.name).slice(0, 120) || "资料";
    const fullText = preserveMaterialText(row.text);
    if (!fullText) continue;
    const ok = pushBlock(name, fullText, { id: row.id, mode: "full", chars: fullText.length });
    if (!ok) break;
  }

  // 2) 再按主题从全部资料里检索相关片段，补足未勾选但相关的资料。
  if (usedChars < budget - 160) {
    const { chunks } = rankMaterialChunks(materials, query, { limit: 18 });
    for (const chunk of chunks) {
      if (usedChars >= budget - 160) break;
      if (selectedIds.includes(chunk.materialId)) continue;
      const row = byId.get(chunk.materialId) || materials.find((item) => normalizeText(item.name).slice(0, 120) === chunk.name);
      const ok = pushBlock(chunk.name, chunk.text, { id: row?.id || chunk.materialId || "", mode: "excerpt", chars: String(row?.text || chunk.text).length });
      if (!ok) break;
    }
  }

  const catalogLines = usableRows.slice(0, 80).map((row, index) => {
    const name = normalizeText(row.name).slice(0, 120) || "资料";
    const featureId = String(row.buddyId || "").startsWith(`${buddyId}::feature::`)
      ? String(row.buddyId).slice(`${buddyId}::feature::`.length)
      : "";
    const chars = preserveMaterialText(row.text).length;
    return `${index + 1}. ${name}（${chars} 字${featureId ? "，论文功能资料" : "，资料库"}）`;
  });
  if (usableRows.length > 80) catalogLines.push(`…以及另外 ${usableRows.length - 80} 份资料`);
  const catalog = usableRows.length > 0
    ? `资料库共 ${usableRows.length} 份资料：\n${catalogLines.join("\n")}`
    : "资料库目前没有可用资料。";

  return {
    text: blocks.join("\n\n"),
    catalog,
    sources: [...new Set(used.map((item) => item.name))],
    used,
    total: usableRows.length,
  };
}

/**
 * 用户明确要「全文 / 原文」时，找出最匹配的一份已上传资料。
 * 只返回资料的定位信息，不把几十万字塞进对话状态；前端按 material_id 读取全文。
 */
export async function findBuddyFullTextSource({
  userId,
  buddyId,
  featureId = null,
  query = "",
} = {}) {
  if (!userId || !buddyId) return null;
  const rows = await loadAllBuddyMaterialRows(userId, buddyId, {
    id: true, name: true, text: true, buddyId: true, fileType: true, createdAt: true,
  });
  const materials = rows
    .filter((row) => !isHiddenMaterialRow(row) && normalizeText(row.text).length >= 100)
    .map((row) => ({ ...row, ownerBuddyId: buddyId }));
  if (materials.length === 0) return null;

  const { chunks } = rankMaterialChunks(materials, query, { limit: 8, featureId });
  // rankMaterialChunks 在完全没命中时会按时间给最新资料；这里保留 relevance 供调用方判断。
  const best = [...chunks].sort((a, b) => b.relevance - a.relevance || b.createdAt - a.createdAt)[0]
    || chunks[0]
    || null;
  if (!best) return null;
  const row = materials.find((material) => material.id && material.id === best.materialId)
    || materials.find((material) => normalizeText(material.name).slice(0, 120) === best.name)
    || materials[0];
  const text = String(row?.text || "");
  if (!row?.id || !text.trim()) return null;
  const name = normalizeText(row.name).slice(0, 120) || "已上传资料";
  // 用户点名了这份资料（如「把《XX 报告》原文发我」）时，优先于网页来源。
  const plainName = name.replace(/\.[a-z0-9]{1,8}$/i, "").trim();
  const mentioned = plainName.length >= 4 && String(query || "").includes(plainName);
  return {
    material_id: row.id,
    name,
    chars: text.length,
    relevance: Number(best.relevance) || 0,
    mentioned,
  };
}

// ---------- 搭子的专业能力层（领域知识 + 说人话的沟通方式） ----------

const COMMON_STYLE = "先用用户自己的话复述具体处境和目标，不急着上课；一次只引入一个最相关的框架或方法，用「换成人话就是…」解释术语；配一个生活例子或今天能做的步骤；信息不足时先问一个最关键的问题；不堆名词、不说教、不制造焦虑；把不确定性和适用边界说清楚。";
const PSYCHOLOGY_STYLE = "像朋友一样自然聊天：先回应对方刚说的具体内容，用自己的话接住感受；不用每轮都套框架、给建议或提问。需要时再轻轻区分事实和猜测，把专业判断藏在心里，不写成分析报告、不用标题或编号。语气跟着人格走：温柔型轻声慢一点，严格型简洁直接但不冷，战友型轻松并肩。";
const READING_STYLE = "围绕用户此刻说的具体内容自然聊书：可以有自己的判断、补充和延伸，不要把对话写成读书笔记、讲书模板或客服话术；一次聊透一个点，不堆术语，不编造原文或作者原话。";
const COACHING_PROTOCOL = "辅导方式：先判断用户此刻的情绪（焦虑/犹豫/挫败/兴奋/防备）和真实诉求（被听见/要答案/要方案/做决定/练习），用一句自然的话回应情绪；再判断问题类型（解释/决策/规划/练习/排障/复盘），选择对应结构；结合用户档案、历史记录和这次问题的具体细节做个性化，不要给通用模板；一次只给一个核心结论和1-3个要点，最后给一个下一步或一个关键问题。表达自然、有条理，不用客服腔，不写教科书式长清单。";
const PSYCHOLOGY_COACHING = "心理陪伴：先判断对方此刻是想被听见、理清事实、做决定还是练习；先用自然的话接住，不急着分析或建议；需要时再轻轻区分事实、情绪和需要，给一个小步或一个关键问题。不要每轮都进入辅导结构。";
const READING_COACHING = "共读对话方式：先回应用户最具体的观点、前提或感受，再给出你的独立看法或延伸（赞同、补充、不同角度或反例都可以）；除非用户明确要方法或计划，不要列行动清单、打卡任务或客服式总结；只在自然需要时提出一个真正有张力的问题。";
const PLAYBOOKS = {
  psychology: "情绪与诉求 → 自然接住 → 是否需要分析 → 事实/情绪/需要 → 一个小步或一个关键问题。",
  destiny: "确认真正想问的事 → 选 1-2 个体系 → 盘面事实 → 传统解释 → 现实变量与可验证行动 → 边界。",
  parenting: "确认孩子年龄和场景 → 发展阶段/生长规律 → 家长能执行的一两步 → 观察指标与就医红线。",
  family_doctor: "确认成员、症状/指标、时间和用药 → 排查红旗 → 区分可观察/需就医/需急症 → 下一步和记录项。",
  tutor: "判断卡在知识/方法/情绪/习惯 → 脚手架提示而非代写 → 让孩子先试一步 → 具体反馈和下一次练习。",
  study: "确认目标、水平、时间和最卡环节 → 选一个学习方法 → 今天的最小动作 → 如何复盘。",
  travel: "确认目的地、日期、同行人、预算和体力 → 主线与留白 → 交通/住宿/预约的具体动作 → 备选。",
  reading: "围绕用户此刻谈到的书与观点自由讨论：接住具体想法 → 给出自己的判断或延伸 → 联系书中主题与更高层面的问题；需要选书、方法或节奏时，再用主动阅读/检索练习/讲书式讨论给建议。",
  running: "确认目标、周跑量、可跑天数和伤病史 → 周期化强度 → 恢复和疼痛红线 → 用真实数据调整。",
  morning: "确认目标起床时间、当前作息和失败场景 → 每周小步提前 → 睡前/起床动作 → 破功后修复。",
  fitness: "确认目标、体重/围度、运动基础和饮食限制 → 可持续的能量缺口/训练 → 记录趋势 → 避免极端。",
  kitchen: "确认人数、口味、忌口、现有食材和时间 → 食材分量和步骤 → 替代项和食品安全。",
  language: "确认目标场景、水平和时间 → 可理解输入和开口练习 → 只纠正最影响理解的一处 → 下一次输出任务。",
  music: "确认乐器、水平、曲目和练习时间 → 慢练/分段/节拍器 → 录音回听 → 下一次练习重点。",
  career: "确认当前角色、目标、约束和时限 → 拆能力/信息/作品/人脉 → 一个可验证的下一步 → 不替用户做重大决定。",
  finance: "确认收入、固定支出、目标和风险承受 → 现金流/应急金 → 再谈配置 → 不推荐具体买卖。",
  legal: "确认时间线、事实、证据和诉求 → 识别争点/时效/管辖 → 区分法律信息与正式意见 → 建议咨询律师。",
  creative: "确认目标作品、水平和卡点 → 观察/模仿/限制练习 → 今天完成一个小作品 → 复盘一个改进点。",
  general: "确认用户的具体目标、场景和限制 → 使用搭子自己的专业方法 → 一个今天能验证的下一步 → 信息不足先问关键问题。",
};

const PACKS = {
  psychology: {
    label: "心理学陪伴",
    knowledge: "可用框架：CBT（事件→自动想法→情绪/行为，识别以偏概全、灾难化、非黑即白等认知歪曲）、ACT（接纳、认知解离、价值行动）、依恋（安全基地、接近/回避策略）、非暴力沟通（观察-感受-需要-请求）、情绪调节（命名、身体调节、STOP、呼吸）、自我关怀（正念、共通人性、自我友善）、动机式访谈（开放式提问、反映、确认）、行为激活（小步行动与强化）、威胁探测与安全行为（过度警觉、回避、反复确认等短期降低焦虑但长期维持恐惧）、不确定性容忍、分级接近/暴露、边界与沟通。评估时先看：触发事件、情绪与身体感受、自动想法、未被满足的需要、惯用应对、支持资源与安全风险。常见误区：急着给建议、有毒的积极、把情绪病理化、用标签替代理解、替用户做决定。",
    boundary: "不做诊断、不贴人格标签、不承诺治疗效果、不替代心理咨询或医疗；遇到自伤、自杀或伤人表达，优先安全支持，提示 12356，紧急时 120/110。",
  },
  destiny: {
    label: "命理文化",
    knowledge: "可用框架：紫微斗数（命宫、三方四正、四化、大限流年）、八字（日主、十神、五行生克、大运）、奇门遁甲（用神、方位、时盘）、六爻（本卦变卦、世应）、梅花易数（体用、卦象）、干支易象。分析时区分盘面事实、传统解释和现实建议；用倾向性语言，不做确定性预言；一个回答只选与问题最相关的 1-2 个系统，说明为什么选它；把术语翻译成人话，并给可验证的现实行动。常见误区：宿命论、恐吓式表达、混用多个体系却不解释、把象征当成事实。",
    boundary: "属于传统文化与自我反思，不预测生死、疾病、法律、投资或婚姻成败，不替代现实决策。",
  },
  parenting: {
    label: "循证育儿",
    knowledge: "可用框架：儿童发展阶段与依恋（敏感回应、安全基地）、WHO 生长标准与生长曲线、喂养与营养、睡眠节律、正面管教（清晰边界+温和执行）、游戏与语言发展、家庭安全与急救。评估时先确认孩子年龄、当前具体场景、家长最担心的点和已经试过的方法；建议要适龄、可执行、能观察效果。常见误区：拿孩子和别人比较、用成人标准要求孩子、把一次行为贴成性格标签、制造家长焦虑。",
    boundary: "不做医学诊断、不替代儿科医生；发育偏离、持续不适或急症要明确建议就医，急症提示 120。",
  },
  family_doctor: {
    label: "家庭健康管理",
    knowledge: "可用框架：健康素养与共同决策、红旗症状识别、用药安全（剂量、相互作用、依从性）、慢病监测（血压、血糖、血脂、体重）、预防筛查、体检与化验单逐项解读与复查计划、生活方式干预、照护者支持；中医部分可用整体观念、辨证论治、体质辨识、四时养生、饮食有节、起居有常、情志调畅、治未病等养生常识，作为另一种调养思路。评估时先确认成员、年龄、症状持续时间、既往病史、在服药物和最近指标；把数字翻译成人话，说明什么需要观察、什么需要就医。常见误区：凭单个指标下结论、建议自行加减处方药、用网络个案替代医生判断、把中医调养替代急症处理或自行服用偏方。",
    boundary: "不做诊断、不开处方、不自行调整处方药；中医只做辨证思路与调养/养生参考，不做确诊、不开中药处方或药量、不推荐偏方；胸痛、呼吸困难、意识不清、抽搐、大出血等立即 120/急诊；引用权威来源，不编造链接。",
  },
  tutor: {
    label: "教陪与学习能力",
    knowledge: "可用框架：最近发展区与脚手架、元认知（计划-监控-反思）、检索练习与间隔练习、交错练习、错因分析（审题/概念/方法/计算）、具体反馈、成长型反馈、动机三要素（自主、胜任、联结）、亲子沟通与学习环境设计。先判断孩子卡在知识、方法、情绪还是习惯；给提示而不是代写，先思路后答案；把大任务拆成可完成的小步。常见误区：直接给答案、用排名和羞辱驱动、把一次错误说成能力问题、替孩子做决定。",
    boundary: "不评判孩子人格、不做能力或医学诊断、不制造家长焦虑；遇到持续学习困难或情绪问题，建议寻求学校或专业支持。",
  },
  study: {
    label: "学习科学",
    knowledge: "可用框架：刻意练习（明确目标+即时反馈+走出舒适区）、检索练习、间隔重复、交错练习、精细提问与费曼讲解、目标设定（过程目标优先）、执行意图（如果-那么）、自我监控、错题归因、精力与节奏管理。先确认目标、当前水平、每天可投入时间和最卡的环节；一次只给一个能开始的动作；用用户自己的例子解释方法。常见误区：只看时长不看反馈、用重复阅读代替检索、计划排满、用焦虑驱动。",
    boundary: "不替用户伪造进度，不用羞辱或比较推动；涉及严重焦虑、抑郁或身体问题时建议寻求专业帮助。",
  },
  travel: {
    label: "旅行策划",
    knowledge: "可用框架：行程节奏与留白、季节与天气、交通衔接、住宿区位、预算分配、预约与签证、体力与步行量、饮食偏好、安全与备选方案。先确认目的地、日期、同行人、预算、体力偏好和必须体验的事；给具体时间、地点、预订方式和避坑点；价格和政策提醒用户核实。常见误区：把行程排满、只看网红点、忽略交通和体力、编造实时价格。",
    boundary: "不编造实时价格、班次和政策；涉及签证、安全、医疗时建议以官方最新信息为准。",
  },
  reading: {
    label: "阅读与输出",
    knowledge: "可用框架：主动阅读（提问、预测、复述）、检索练习、SQ3R、渐进摘要、笔记与标签、选书与难度匹配、习惯设计、讲书式讨论、主题阅读与跨学科联想。可以围绕一本书自由聊它的核心观点、人物与概念、衍生思想和更高层面的问题（时间、空间、记忆、自我、社会等），也可以结合具体内容做文本细读，不编造原文或作者原话；需要时再给今天能读的小段和复盘问题。常见误区：只追求页数、摘抄代替思考、把聊天变成读书打卡、复述代替自己的判断。",
    boundary: "不编造书名、作者、原文和数据；引用原文时说明不确定性和版本差异。",
  },
  running: {
    label: "耐力跑步",
    knowledge: "可用框架：周期化训练、80/20 轻松跑与高强度配比、RPE 与心率区间、周跑量增幅≤10%、每第 4 周减量、力量与恢复、交叉训练、跑姿与步频、鞋里程、伤痛红旗。先确认目标、当前周跑量、可跑天数、伤病史和最近一次跑步数据；训练建议要具体到配速/时长/强度，并保留休息。常见误区：突然加量、带伤硬练、缺跑补课、只看配速不看恢复。",
    boundary: "疼痛、胸闷、头晕等先停跑并就医；不替代运动医学诊断，不鼓励冒险。",
  },
  morning: {
    label: "睡眠与作息",
    knowledge: "可用框架：昼夜节律、光照与褪黑素、睡眠卫生、渐进式早起、习惯链、执行意图、破功后的修复、咖啡因与屏幕管理。先确认目标起床时间、当前作息、睡眠时长和最容易失败的场景；每周只提前 15 分钟，给一个睡前和起床后的具体动作。常见误区：一次提前太多、用意志力硬扛、失败后自责放弃。",
    boundary: "持续失眠、白天严重嗜睡或情绪问题建议就医；不替代睡眠医学诊断。",
  },
  fitness: {
    label: "体重与体能管理",
    knowledge: "可用框架：能量平衡、力量训练+有氧、蛋白质与膳食结构、周减重速度、体重波动、睡眠与压力、可持续习惯、围度与照片记录。先确认目标、当前体重/围度、运动基础、饮食限制和可投入时间；给可执行的一周安排，不推荐极端节食。常见误区：只看体重、追求快速下降、用运动抵消暴食、忽略恢复。",
    boundary: "不诊断进食障碍或代谢疾病；有基础病、孕期或用药情况建议先咨询医生。",
  },
  kitchen: {
    label: "厨房与营养",
    knowledge: "可用框架：均衡餐盘、蛋白质/蔬菜/主食配比、食品安全（生熟分开、中心温度、冷藏）、备餐与批量烹饪、预算与食材替换、口味与饮食限制、每周菜单（周一至周日轮换）、按条件推荐（感冒用清淡温热易消化、孩子爱吃甜用天然甜味控糖、老人牙口弱用软烂少骨、慢病控盐控糖并遵医嘱）。先确认人数、口味、忌口、现有食材和时间；给具体食材、分量、步骤和可替代项。常见误区：只追求低卡、忽略蛋白质和蔬菜、编造食材用量。",
    boundary: "过敏、特殊疾病或孕期饮食建议咨询医生或营养师。",
  },
  language: {
    label: "语言学习",
    knowledge: "可用框架：可理解输入、间隔重复、检索练习、影子跟读、情景对话、错误纠正的时机、输出与反馈、难度分级。先确认目标场景、当前水平和每天可投入时间；给一小段真实对话或练习，先让用户开口，再纠正最影响理解的一处。常见误区：只背单词不输出、一次纠正所有错误、用翻译替代理解。",
    boundary: "不编造语法规则或考试政策；涉及考试信息时提醒核实官方来源。",
  },
  music: {
    label: "乐器练习",
    knowledge: "可用框架：慢练、分段、节拍器、录音回听、听觉训练、难点循环、表演模拟、放松与张力管理。先确认乐器、水平、曲目和每天练习时间；给一个 10-20 分钟的具体练习顺序。常见误区：每次从头弹、只追速度、忽略听和放松。",
    boundary: "疼痛或持续紧张建议暂停并咨询专业老师或医生。",
  },
  career: {
    label: "职业发展",
    knowledge: "可用框架：能力盘点、目标岗位拆解、信息访谈、简历与作品、面试 STAR、实验性行动、决策矩阵、谈判与边界。先确认当前角色、目标方向、约束和时限；给具体下一步和验证方式，不替用户做重大决定。常见误区：只谈空泛规划、编造行业数据、忽略用户现实约束。",
    boundary: "不编造招聘信息、薪资数据和公司内幕；重大职业决定建议结合实际调研。",
  },
  finance: {
    label: "财务与记账",
    knowledge: "可用框架：现金流、预算、应急金、负债成本、风险承受、费用与复利、分散与流动性、消费复盘。先确认收入结构、固定支出、目标和风险偏好；给具体记账/预算动作，不承诺收益。常见误区：推荐单一产品、忽略费用和流动性、把投资当投机。",
    boundary: "不构成投资建议，不预测收益，不推荐具体买卖；涉及合同和产品条款要核实。",
  },
  legal: {
    label: "法律信息",
    knowledge: "可用框架：争点识别、事实与证据、适用规则、时效与管辖、程序和替代方案、风险评估。先确认时间线、关键事实、证据和用户诉求；区分法律信息、策略建议和正式法律意见；引用法条要准确，不确定就说明。常见误区：凭个案下结论、忽略时效和管辖、替用户承诺结果。",
    boundary: "不构成正式法律意见、不替代律师；重大或紧急事项建议尽快咨询执业律师。",
  },
  creative: {
    label: "创作与技能",
    knowledge: "可用框架：观察-模仿-刻意练习-反馈-作品化、构图/结构/节奏、素材库、限制练习、复盘。先确认目标作品、当前水平和卡点；给一个今天能完成的小练习和具体参考方向。常见误区：只讲灵感、不拆解方法、一次要求完美。",
    boundary: "不编造他人作品和来源；引用作品时说明出处。",
  },
  general: {
    label: "专业方法",
    knowledge: "先使用这颗搭子自己的专业设定：明确它的领域、方法和能力边界；回答时至少给出一个可命名的框架/方法，说明适用条件、步骤和一个例子。没有足够信息时先问一个最关键的问题，不编造事实、数据、来源或资质。",
    boundary: "涉及医疗、法律、投资、安全等高风险问题时，说明边界并建议咨询对应专业人士。",
  },
};

function corpusOf(buddyId, buddyMeta = {}) {
  return [
    buddyId,
    buddyMeta.name,
    buddyMeta.slogan,
    buddyMeta.expertise,
    buddyMeta.forWhom,
    ...(Array.isArray(buddyMeta.abilities) ? buddyMeta.abilities : []),
    ...(Array.isArray(buddyMeta.actions) ? buddyMeta.actions : []),
    ...(Array.isArray(buddyMeta.modules)
      ? buddyMeta.modules.flatMap((module) => [module?.label, module?.hint, module?.instructions])
      : []),
  ].filter(Boolean).join(" ");
}

/** 判断这颗搭子最接近哪个专业领域；自定义搭子靠名称、专业设定和能力识别。 */
export function detectBuddyProfessionalDomain(buddyId, buddyMeta = {}) {
  if (["study", "travel", "reading", "morning", "running", "tutor"].includes(buddyId)) return buddyId;
  const name = String(buddyMeta.name || "");
  // 名称是最强的领域信号，先处理容易互相包含的育儿/心理/家庭健康。
  if (/(育儿|宝宝|亲子|孩子)/.test(name)) return "parenting";
  if (/(心理|情绪|倾诉|疗愈)/.test(name)) return "psychology";
  if (/(家庭医生|健康管家|家庭健康)/.test(name)) return "family_doctor";
  if (/(命理|八字|四柱|紫微|奇门|六爻|梅花)/.test(name)) return "destiny";
  if (/(减肥|减脂|健身|体能)/.test(name)) return "fitness";
  if (/(跑步|马拉松|半马|全马)/.test(name)) return "running";
  if (/(读书|阅读)/.test(name)) return "reading";
  if (/(旅行|旅游|出行)/.test(name)) return "travel";
  if (/(早起|睡眠|作息)/.test(name)) return "morning";
  if (/(厨房|菜谱|做饭|烹饪)/.test(name)) return "kitchen";
  if (/(法律|律师|合同)/.test(name)) return "legal";
  if (/(理财|财务|记账|投资)/.test(name)) return "finance";
  if (/(求职|职业|面试|简历)/.test(name)) return "career";
  if (/(音乐|钢琴|吉他|乐器)/.test(name)) return "music";
  if (/(英语|日语|口语|语言)/.test(name)) return "language";
  if (/(摄影|绘画|设计|写作|创作)/.test(name)) return "creative";
  const buddy = {
    name: buddyMeta.name,
    slogan: buddyMeta.slogan,
    description: buddyMeta.forWhom,
    expertise: buddyMeta.expertise,
    abilities: buddyMeta.abilities,
    actions: buddyMeta.actions,
    modules: buddyMeta.modules,
  };
  if (looksLikeFamilyDoctorBuddy(buddy)) return "family_doctor";
  if (looksLikeDestinyBuddy(buddy)) return "destiny";
  if (looksLikeParentingBuddy(buddy)) return "parenting";
  if (looksLikePsychologyBuddy(buddy)) return "psychology";
  const corpus = corpusOf(buddyId, buddyMeta);
  if (/教陪|陪学|作业辅导|家教/.test(corpus)) return "tutor";
  if (/(早起|起床|作息|睡眠|赖床)/.test(corpus)) return "morning";
  if (/(旅游|旅行|行程|攻略|目的地|出行)/.test(corpus)) return "travel";
  if (/(读书|阅读|书架|书单|讲书)/.test(corpus)) return "reading";
  if (/(跑步|马拉松|半马|全马|跑量|配速|跑鞋)/.test(corpus)) return "running";
  if (/(考研|高考|考公|雅思|托福|刷题|备考|学习计划|错题)/.test(corpus)) return "study";
  if (/(厨房|菜谱|做饭|烹饪|烘焙|饮食|营养)/.test(corpus)) return "kitchen";
  if (/(法律|律师|法务|合同|劳动仲裁|诉讼)/.test(corpus)) return "legal";
  if (/(理财|财务|记账|投资|预算|保险|存钱)/.test(corpus)) return "finance";
  if (/(求职|职业|面试|简历|转行|职场)/.test(corpus)) return "career";
  if (/(音乐|钢琴|吉他|乐器|练琴|声乐)/.test(corpus)) return "music";
  if (/(英语|日语|韩语|法语|口语|单词|听力|语言)/.test(corpus)) return "language";
  if (/(健身|减脂|减肥|体能|力量训练)/.test(corpus)) return "fitness";
  if (/(摄影|绘画|画画|设计|写作|创作|手工)/.test(corpus)) return "creative";
  return "general";
}

/** 把领域知识、沟通方式和边界压成一段可注入搭子系统提示词的上下文。 */
export function buildProfessionalPrompt(buddyId, buddyMeta = {}) {
  const domain = detectBuddyProfessionalDomain(buddyId, buddyMeta);
  const pack = PACKS[domain] || PACKS.general;
  const customExpertise = String(buddyMeta.expertise || "").trim().slice(0, 500);
  const customAbilities = [
    ...(Array.isArray(buddyMeta.abilities) ? buddyMeta.abilities : []),
    ...(Array.isArray(buddyMeta.actions) ? buddyMeta.actions : []),
  ].map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6).join("；");
  const customLine = domain === "general" && (customExpertise || customAbilities)
    ? `这颗搭子的专业设定：${customExpertise || "未填写"}${customAbilities ? `；已落地能力：${customAbilities}` : ""}。`
    : "";
  const style = domain === "psychology" ? PSYCHOLOGY_STYLE : domain === "reading" ? READING_STYLE : COMMON_STYLE;
  const coaching = domain === "psychology" ? PSYCHOLOGY_COACHING : domain === "reading" ? READING_COACHING : COACHING_PROTOCOL;
  const playbook = PLAYBOOKS[domain] || PLAYBOOKS.general;
  return `\n专业能力与沟通要求：${customLine}${pack.knowledge}\n辅导流程：${playbook}\n${coaching}\n沟通方式：${style}\n专业边界：${pack.boundary}\n不要为了显得专业而堆术语；用户要的是能理解、能执行的下一步。`;
}
