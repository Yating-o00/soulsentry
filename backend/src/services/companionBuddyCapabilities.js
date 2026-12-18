// 主对话框的「搭子能力调度」：
// 1) 给进行中的搭子生成可调用的能力清单（前端 @ / 能力面板用）；
// 2) 在对话里直接执行需要真实数据或工具的能力（塔罗抽牌/问答、心理测试、命理通胜/签/问事/解梦、
//    书架/跑步/学习汇总、旅行行程、教陪检查答疑、自定义搭子清单/笔记/追踪），
//    并把结果组织成自然语言 + 可在消息流里展开展示的结构化卡片。
// 没有命中的消息返回 null，交回原来的搭子聊天（保留 capture / handoff / task 等链路）。
import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { chinaDate, chinaTime } from "../lib/chinaTime.js";
import { invokeKimiText, FAST_TEXT_MODELS } from "../lib/kimi.js";
import { looksLikeTarotBuddy, runTarotInterpret, answerTarotQuestion } from "./tarotReading.js";
import { looksLikeDestinyBuddy } from "./destinyKnowledge.js";
import { looksLikePsychologyBuddy } from "./psychologyBuddy.js";
import { looksLikeFamilyDoctorBuddy, summarizeFamilyHealthState } from "./familyHealth.js";
import { looksLikeParentingBuddy, summarizeParentingState } from "./parentingGuidance.js";
import { readingInProgressBooks } from "./buddyModuleData.js";
import { runTutorAsk, runTutorCheck } from "./tutorAgent.js";
import {
  TAROT_THEMES, tarotDeck, spreadMeta, spreadPositions, shuffleDeck, spreadLabel,
} from "../../../shared/tarotDeck.js";
import {
  getPsychologyTest,
  listPsychologyTests,
  scorePsychologyTest,
  PSYCHOLOGY_TEST_SCALE,
} from "./psychologyTests.js";
import { buildDailyAlmanac } from "./destinyAlmanac.js";
import { drawDailyLot } from "./destinyLot.js";
import { castMaqianke } from "./destinyMaqianke.js";
import { buildSimplifiedBazi } from "./destinyBaziSimplified.js";
import { runQintian } from "./destinyQintian.js";
import { analyzeDream, runDreamInterpret } from "./destinyDream.js";
import { castLiuyao } from "./destinyLiuyao.js";
import { runLiuyaoInterpret } from "./destinyLiuyaoAgent.js";
import { castMeihua } from "./destinyMeihua.js";
import { runMeihuaInterpret } from "./destinyDivinationAgents.js";
import { castDaliuren } from "./destinyDaliuren.js";
import { runDaliurenInterpret as runDaliurenAgentInterpret } from "./destinyDivinationAgents.js";
import { interpretStudyChatCommand } from "../../../shared/studyPlan.js";

const BUILTIN_NAMES = {
  study: "学习搭子",
  travel: "旅游搭子",
  reading: "读书搭子",
  morning: "早起搭子",
  running: "跑步搭子",
  tutor: "教陪搭子",
};

const KIND_LABELS = {
  tarot: "塔罗",
  psychology: "心理",
  destiny: "命理",
  family_doctor: "家庭健康",
  parenting: "育儿",
  reading: "读书",
  study: "学习",
  travel: "旅行",
  running: "跑步",
  morning: "早起",
  tutor: "教陪",
  custom: "自定义",
};

export const PSYCHOLOGY_TEST_SESSION_KIND = "psychology_test";

/* ---------- 通用小工具 ---------- */

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function cleanText(value, max = 200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1200) {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function shiftDateKey(dateKey, days) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

function mergeDeep(base, patch) {
  const source = asObject(base);
  const incoming = asObject(patch);
  const out = { ...source };
  for (const [key, value] of Object.entries(incoming)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const prev = out[key] && typeof out[key] === "object" && !Array.isArray(out[key]) ? out[key] : {};
      out[key] = mergeDeep(prev, value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function uid(prefix = "cap") {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;
}

/* ---------- 搭子类型识别 ---------- */

function isTutorLike(customBuddy, name) {
  const corpus = [
    name,
    customBuddy?.slogan,
    customBuddy?.expertise,
    customBuddy?.forWhom,
    ...(Array.isArray(customBuddy?.abilities) ? customBuddy.abilities : []),
    ...(Array.isArray(customBuddy?.actions) ? customBuddy.actions : []),
    ...(Array.isArray(customBuddy?.modules) ? customBuddy.modules.flatMap((m) => [m?.label, m?.hint]) : []),
  ].filter(Boolean).join(" ");
  return /(教陪|陪学|作业辅导|作业陪伴|陪写作业|小学辅导|小琢)/.test(corpus);
}

export function detectCompanionBuddyKind({ id, custom = null, profile = null, name = "" } = {}) {
  const state = asObject(profile?.state);
  const displayName = cleanText(name || custom?.name || BUILTIN_NAMES[id] || "", 40);
  if (["study", "travel", "reading", "morning", "running", "tutor"].includes(id)) return id;
  if (looksLikeTarotBuddy(custom) || state.tarot || /(塔罗|牌阵)/.test(displayName)) return "tarot";
  if (looksLikeFamilyDoctorBuddy(custom) || state.family_doctor || /(家庭医生|家庭健康)/.test(displayName)) return "family_doctor";
  if (looksLikeParentingBuddy(custom) || state.parenting || /(育儿|宝宝|孩子的)/.test(displayName)) return "parenting";
  if (looksLikePsychologyBuddy(custom) || state.psychology || /(心理|情绪|倾诉)/.test(displayName)) return "psychology";
  if (looksLikeDestinyBuddy(custom) || state.destiny || /(命理|八字|紫微|奇门|占卜)/.test(displayName)) return "destiny";
  if (isTutorLike(custom, displayName)) return "tutor";
  return "custom";
}

function cap(key, label, description, prompt, mode = "send") {
  return { key, label, description, prompt, mode };
}

/** 一颗搭子在主对话里可调用的能力清单（也用于前端能力面板）。 */
export function buildCompanionCapabilitiesForBuddy({ id, custom = null, profile = null, name = "" } = {}) {
  const kind = detectCompanionBuddyKind({ id, custom, profile, name });
  const state = asObject(profile?.state);
  const list = [];

  if (kind === "tarot") {
    list.push(
      cap("tarot_draw", "抽牌解读", "洗牌抽牌，结合你的问题做完整牌阵解读", "帮我抽一张塔罗牌，解读此刻的提示"),
      cap("tarot_three", "时间三张牌阵", "来处 · 当下 · 可能性，梳理一件事的脉络", "用时间三张牌阵帮我看看最近的节奏"),
      cap("tarot_qa", "塔罗问答", "牌义、正逆位、牌阵选择、提问方式都可以问", "塔罗里逆位到底怎么理解？"),
    );
  } else if (kind === "psychology") {
    list.push(
      cap("psychology_test", "心理测试", "趣味小测或情绪、性格、关系、工作等主题自评", "帮我做个心理测试"),
      cap("psychology_reflect", "自我照见", "三步对话练习，把一件卡住的事看得更清楚", "开始自我照见"),
      cap("psychology_listen", "倾诉与回应", "先接住此刻的感受，再一起理一理", "我想说说最近压在心里的这件事"),
      cap("psychology_reading", "心理阅读问答", "把心理概念和你的处境放在一起理解", "我想了解一个心理概念：____", "insert"),
    );
  } else if (kind === "destiny") {
    list.push(
      cap("destiny_today", "今日通胜", "今日干支、宜忌、三运、值日星宿、吉时与穿衣色", "看看今天的通胜、运势和值日星宿"),
      cap("destiny_lot", "每日一签", "按今天与你的用户名落一支签文", "帮我抽今天的每日一签"),
      cap("destiny_maqianke", "马前课", "小六壬掌诀看今日节奏与提醒", "看看今天的马前课"),
      cap("destiny_ask", "命理问事", "围绕一件具体的事，结合黄历与命理做推演", "用命理帮我问一件事：____", "insert"),
      cap("destiny_dream", "解梦", "结合传统梦象与心理视角理解一个梦", "我梦见____，帮我解一下这个梦", "insert"),
      cap("destiny_bazi", "八字排盘", "排出四柱、日主、五行强弱与神煞", "帮我排一下八字：出生日期____，时间____，性别____", "insert"),
      cap("destiny_liuyao", "六爻问事", "六爻摇卦并解读一件具体的事", "用六爻帮我问一件事：____", "insert"),
      cap("destiny_meihua", "梅花易数", "按时间起卦，看一件事情的态势", "用梅花易数帮我看看：____", "insert"),
    );
  } else if (kind === "reading") {
    list.push(
      cap("reading_shelf", "书架与进度", "查看在读多本书、想读队列、读完与阅读进度", "看看我的书架和阅读进度"),
      cap("reading_notes", "读书笔记", "回看最近沉淀的读书随想和摘录", "看看我最近的读书笔记"),
      cap("reading_talk", "共读讨论", "聊聊正在读的书、衍生思想和更高层面的问题", "和我聊聊我正在读的书"),
      cap("reading_progress", "记录阅读进度", "把书名、页码、总页数记进书架", "记录阅读进度：《书名》第 12 页，共 300 页", "insert"),
      cap("reading_thought", "记录读书随想", "把此刻的想法收进读书笔记", "记一下读书随想：____", "insert"),
    );
  } else if (kind === "study") {
    list.push(
      cap("study_today", "今日学习任务", "直接查看今天要完成的学习内容与完成进度", "今天有哪些学习任务？"),
      cap("study_timer", "学习番茄钟", "设定专注或休息计时，到时间自动提醒", "帮我设定一个30分钟的番茄钟"),
      cap("study_progress", "学习进度与周报", "查看目标、本周打卡、连续天数和最近学习记录", "看看我的学习进度和周报"),
      cap("study_solve", "解题与讲题", "发题目文字或拍照，先给思路再逐步讲清", "帮我看看这道题，先给我提示：____", "insert"),
      cap("study_log", "记录学习", "记下今天学了什么、用了多久", "记录今天学习：____ 分钟", "insert"),
      cap("study_plan", "调整学习计划", "进度快了提前、进度慢了一键顺延，或调整具体任务", "进度慢了，把今天的任务顺延"),
    );
  } else if (kind === "travel") {
    list.push(
      cap("travel_itinerary", "规划行程", "按目的地、天数和风格排一版可执行的弹性行程", "帮我规划一次去杭州的 3 天旅行，轻松一点", "insert"),
      cap("travel_checklist", "行前清单", "查看或添加打包、证件、预订等行前事项", "把充电宝加入行前清单", "insert"),
      cap("travel_inspiration", "当地灵感", "推荐目的地值得体验的吃、玩、看", "推荐一些去大理值得体验的地方", "insert"),
    );
  } else if (kind === "running") {
    list.push(
      cap("running_summary", "跑步记录与周跑量", "查看近 7 天跑量、最近跑步与身体状态", "看看我最近的跑步记录和周跑量"),
      cap("running_log", "记录跑步", "把距离、用时、心率记进跑步记录", "记录一次跑步：5 公里，30 分钟", "insert"),
      cap("running_advice", "训练与恢复建议", "结合最近跑量和身体状态给训练建议", "根据我最近的跑步记录，给我接下来一周的训练建议"),
    );
  } else if (kind === "morning") {
    list.push(
      cap("morning_wake", "起床打卡", "说一声起床，立刻记下并完成今日打卡", "我起床了"),
      cap("morning_summary", "早起记录", "查看本周打卡、起床时刻变化", "看看我最近的早起记录和打卡情况"),
    );
  } else if (kind === "tutor") {
    list.push(
      cap("tutor_homework", "作业拍照检查", "拍照标出对错、错因和修改提示，错题进错题集", "帮我检查这份作业（附照片）", "insert"),
      cap("tutor_qa", "拍照/发题答疑", "先给思路，再给答案和生活案例", "这道题我不会，先给我思路（可附照片）：____", "insert"),
      cap("tutor_progress", "陪学与成长", "看看孩子今天的作业、专注和成长进度", "看看孩子今天的陪学记录和成长进度"),
    );
  } else if (kind === "family_doctor") {
    list.push(
      cap("family_summary", "健康档案与指标", "查看家庭成员、最近指标、在服药物和报告", "看看家人的健康档案和最近指标"),
      cap("family_record", "记录健康指标", "把血压、血糖、体温、心率等记进对应成员", "记录一下：妈妈血压 130/85，心率 72", "insert"),
      cap("family_report", "报告/药单解读", "上传体检报告、化验单或药单，标出异常与复查建议", "帮我看看这份体检报告（附照片或 PDF）", "insert"),
      cap("family_consult", "轻问诊", "描述不舒服的情况，梳理居家处理与就医路径", "帮我看看这个情况要不要去医院：____", "insert"),
    );
  } else if (kind === "parenting") {
    list.push(
      cap("parenting_growth", "成长曲线", "查看孩子最近身高体重与成长档案", "看看孩子的成长曲线和最近身高体重"),
      cap("parenting_record", "记录身高体重", "把孩子本次测量值记进成长曲线", "记录一下：孩子身高 105cm，体重 17kg", "insert"),
      cap("parenting_emergency", "发热/突发应急", "分步骤处理并标出必须就医的信号", "孩子发烧了，38.5℃，怎么办？", "insert"),
      cap("parenting_menu", "一周食谱与喂养", "按年龄和情况给食谱与喂养建议", "按孩子现在的情况，给一份一周食谱建议", "insert"),
    );
  } else {
    // 自定义搭子：把已落地能力与真实模块映射成可调用入口。
    const modules = Array.isArray(custom?.modules) ? custom.modules : [];
    const capabilities = Array.isArray(custom?.capabilities) ? custom.capabilities : [];
    const keys = new Set(capabilities.map((item) => (typeof item === "string" ? item : item?.key)).filter(Boolean));
    const homeKind = asObject(custom?.home).kind;
    const labelOf = (value, fallback) => cleanText(value, 12) || fallback;

    if (keys.has("checkin") || modules.some((m) => m?.type === "checkin")) {
      list.push(cap("custom_checkin", "今日打卡", "说一句今天完成了，记成打卡", `完成今天的${labelOf(custom?.name, "搭子").replace(/搭子$/, "")}打卡`, "insert"));
    }
    if (homeKind === "language" || keys.has("language_practice")) {
      list.push(cap("custom_language", "口语练习", "在真实场景里对话、纠错和升级表达", "我们开始练口语吧"));
    }
    if (keys.has("ledger_import")) {
      list.push(cap("custom_ledger", "识别账单", "上传手写或纸面账单，生成可核对账单", "帮我识别这张账单（附照片）", "insert"));
    }
    for (const module of modules) {
      if (!module?.id) continue;
      const label = labelOf(module.label, "模块");
      if (module.type === "checklist") {
        list.push(cap(`custom_checklist_${module.id}`, label, module.hint || "把步骤拆成可勾选的清单", `把___加入「${label}」`, "insert"));
      } else if (module.type === "tracker") {
        const unit = module.unit ? `（${module.unit}）` : "";
        list.push(cap(`custom_tracker_${module.id}`, label, module.hint || `记录${module.metric || "数值"}并回看变化`, `记录「${label}」：___${unit}`, "insert"));
      } else if (module.type === "notes") {
        list.push(cap(`custom_notes_${module.id}`, label, module.hint || "摘录、灵感和要点沉淀", `记一条「${label}」：___`, "insert"));
      } else if (module.type === "assistant") {
        list.push(cap(`custom_assistant_${module.id}`, label, module.hint || "领域智能功能", `帮我${label}：___`, "insert"));
      }
    }
    if (keys.has("web_research") && !modules.some((m) => m?.web_research)) {
      list.push(cap("custom_research", "联网查资料", "检索、比较和整理外部信息", "帮我查资料：___", "insert"));
    }
    if (keys.has("materials") && list.length < 8) {
      list.push(cap("custom_materials", "资料问答", "优先依据你上传的专属资料回答", "根据我的资料回答：___", "insert"));
    }
    if (list.length === 0) {
      const abilities = Array.isArray(custom?.abilities) ? custom.abilities : [];
      list.push(cap("custom_chat", "专业对话", abilities[0] ? String(abilities[0]).slice(0, 40) : "围绕你的目标继续聊", "和你说说我现在最想解决的事", "insert"));
    }
    if (Array.isArray(custom?.quickAsks)) {
      for (const ask of custom.quickAsks.slice(0, 2)) {
        const prompt = cleanText(ask, 160);
        if (!prompt || list.length >= 8) continue;
        list.push(cap(`custom_quick_${list.length}`, `快捷：${prompt.slice(0, 10)}`, "这颗搭子预设的常用问法", prompt));
      }
    }
  }
  return { kind, kind_label: KIND_LABELS[kind] || "陪伴", capabilities: list.slice(0, 10) };
}

function activeEntriesFromExtra(extra) {
  const profiles = asObject(extra.buddy_profiles);
  const customBuddies = asObject(extra.custom_buddies);
  const entries = [];
  for (const [id, profile] of Object.entries(profiles)) {
    if (!profile || profile.status !== "active") continue;
    const custom = customBuddies[id] && typeof customBuddies[id] === "object" ? customBuddies[id] : null;
    const name = custom?.name || BUILTIN_NAMES[id] || "";
    const meta = buildCompanionCapabilitiesForBuddy({ id, custom, profile, name });
    entries.push({
      id,
      name: name || "搭子",
      kind: meta.kind,
      kind_label: meta.kind_label,
      custom: Boolean(custom),
      tint: Array.isArray(custom?.tint) ? custom.tint : null,
      capabilities: meta.capabilities,
    });
  }
  return entries;
}

/** 登录用户所有进行中搭子的能力目录（给主对话的能力面板 / @ 列表）。 */
export async function buildCompanionCapabilityCatalogForUser(userId) {
  try {
    const pref = await prisma.userPreference.findUnique({ where: { userId }, select: { metadata: true } });
    const extra = asObject(asObject(pref?.metadata?._extraFields));
    return activeEntriesFromExtra(extra);
  } catch (error) {
    console.warn("[companion/capabilities] 读取能力目录失败:", error?.message || error);
    return [];
  }
}

export function buildCompanionCapabilityCatalogFromExtra(extra) {
  return activeEntriesFromExtra(asObject(extra));
}

/* ---------- 状态读取/写回（沿用 UserPreference.metadata._extraFields，无需改表） ---------- */

async function loadProfileState(userId, buddyId) {
  if (!userId || !buddyId) return null;
  try {
    const pref = await prisma.userPreference.findUnique({ where: { userId } });
    const extra = asObject(asObject(pref?.metadata?._extraFields));
    const profile = asObject(asObject(extra.buddy_profiles)[buddyId]);
    if (!profile || profile.status !== "active") return null;
    return { pref, extra, profile, state: asObject(profile.state) };
  } catch (error) {
    console.warn("[companion/capabilities] 读取搭子状态失败:", error?.message || error);
    return null;
  }
}

async function saveBuddyStatePatch(userId, buddyId, patch) {
  if (!userId || !buddyId || !patch) return false;
  try {
    const latest = await loadProfileState(userId, buddyId);
    if (!latest?.pref) return false;
    const nextState = mergeDeep(latest.state, patch);
    const profiles = {
      ...asObject(latest.extra.buddy_profiles),
      [buddyId]: { ...latest.profile, state: nextState },
    };
    const metadata = {
      ...(asObject(latest.pref.metadata)),
      _extraFields: { ...latest.extra, buddy_profiles: profiles },
    };
    await prisma.userPreference.update({ where: { id: latest.pref.id }, data: { metadata } });
    return true;
  } catch (error) {
    console.warn("[companion/capabilities] 写入搭子状态失败:", error?.message || error);
    return false;
  }
}

/* ---------- 结果结构 ---------- */

function buildResult({ buddyInfo, projectTaskInfo, reply, capability, receipt = null, updated = false, session = undefined }) {
  const result = {
    reply: String(reply || "").trim(),
    capture: null,
    proposal: null,
    handoff: null,
    task: null,
    buddy: buddyInfo,
    project_task: projectTaskInfo || null,
  };
  if (capability) {
    result.buddy_capability = {
      buddy_id: buddyInfo?.id || "",
      ...capability,
      blocks: Array.isArray(capability.blocks) ? capability.blocks : [],
      choices: Array.isArray(capability.choices) ? capability.choices : [],
    };
  }
  if (receipt) result.buddy_receipt = receipt;
  if (updated && buddyInfo?.id) result.buddy_updated = { id: buddyInfo.id };
  if (session !== undefined) result.buddy_session = session;
  return result;
}

function textBlock(title, text) {
  return { type: "list", title, text, items: [String(text || "").slice(0, 600)] };
}

function sectionsBlock(title, reading) {
  const sections = (Array.isArray(reading?.sections) ? reading.sections : [])
    .map((section) => ({
      title: cleanText(section?.title, 40),
      content: cleanMultiline(section?.content, 900),
      items: (Array.isArray(section?.items) ? section.items : []).map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 6),
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  if (sections.length === 0) return null;
  return { type: "sections", title, items: sections };
}

/* ---------- 塔罗 ---------- */

const TAROT_DRAW_RE = /(抽牌|抽一张|抽几张|抽三张|抽个牌|抽一组|来一组牌|再抽|洗牌|翻牌|占卜一下|帮我占卜|占卜|起牌|抽牌阵|单张指引|时间三张|四元素|关系镜像|二选一|马蹄七张|七日指引|七脉轮|事业五张|十字五张)/;
const TAROT_QA_RE = /(什么意思|代表什么|象征|怎么理解|如何理解|为什么|区别|怎么选|如何选|选哪个牌阵|该问什么|能问什么|准吗|靠谱吗|原理|历史|起源|是什么|有哪些牌阵|牌义|正位|逆位|重复出现|老是抽到)/;

export function resolveTarotSpreadFromText(text) {
  const source = String(text || "");
  const rules = [
    ["cross", /(十字五张|凯尔特|十字牌阵|十字)/],
    ["week", /(七日指引|一周牌阵|一周指引|周运|七天牌阵|7\s*天牌阵)/],
    ["chakra", /(七脉轮|脉轮牌阵|脉轮)/],
    ["career", /(事业五张|事业牌阵|职业牌阵|工作牌阵)/],
    ["horseshoe", /(马蹄七张|马蹄牌阵|马蹄)/],
    ["relationship", /(关系镜像|关系牌阵|感情牌阵|关系.*牌阵)/],
    ["elements", /(四元素|元素牌阵)/],
    ["choice", /(二选一|二择一|选择牌阵|两条路|二选一牌阵)/],
    ["triple", /(时间三张|三张牌阵|抽三张|三张|3\s*张|来处.*当下.*可能)/],
    ["single", /(单张指引|单张|抽一张|一张|1\s*张)/],
  ];
  for (const [id, re] of rules) if (re.test(source)) return id;
  return "single";
}

export function parseTarotCapabilityRequest(rawText) {
  const text = String(rawText || "").replace(/@\S+\s*/g, " ").replace(/\s+/g, " ").trim();
  if (!text || !/(塔罗|牌阵|抽牌|洗牌|翻牌|占卜|牌义|正位|逆位|阿尔克那|阿卡纳|韦特)/.test(text)) return null;
  const tarotUse = /(塔罗|牌阵).{0,10}(看看|看一下|测测|算算|解读|指引|占卜|问一下)/.test(text);
  const draw = TAROT_DRAW_RE.test(text) || tarotUse;
  const explicitSpread = /(单张指引|时间三张|四元素|关系镜像|二选一牌阵|马蹄七张|七日指引|七脉轮|事业五张|十字五张|牌阵)/.test(text);
  const qa = TAROT_QA_RE.test(text);
  if (!draw && qa) return { mode: "answer" };
  if (!draw && !explicitSpread) {
    const cardMentioned = tarotDeck.some((card) => text.includes(card.name) || (card.english && text.toLowerCase().includes(card.english.toLowerCase())));
    if (cardMentioned) return { mode: "answer" };
    return null;
  }
  const spread = resolveTarotSpreadFromText(text);
  const allowReversed = !/(不要逆位|不用逆位|只抽正位|全正位|不抽逆位)/.test(text);
  const commandPrefix = "(?:请|麻烦|你|帮我|替我|给我|用|按|以|关于|塔罗牌|塔罗|牌阵|单张指引|时间三张|四元素|关系镜像|二选一|马蹄七张|七日指引|七脉轮自省|事业五张|十字五张|单张牌阵|三张牌阵|单张|三张|抽一张|抽几张|抽三张|抽牌|洗牌|翻牌|起牌|占卜一下|占卜|来一组牌|抽个牌|再抽一次|再来一次|看看|看一下|解读一下|解读|测测|算算|抽|来)";
  const prefixRe = new RegExp(`^${commandPrefix}[，,：:\\s]*`, "i");
  let question = String(text || "");
  for (let i = 0; i < 8; i += 1) {
    const next = question.replace(prefixRe, "");
    if (next === question) break;
    question = next;
  }
  question = cleanText(
    question.replace(/(帮我)?(再?抽一张|再?抽一次|再?抽三张|抽牌|洗牌|翻牌|占卜|解读一下|解读|看看|看一下)[吧了。！!？?\s]*$/i, ""),
    400,
  );
  if (!question || /^(塔罗牌?|塔罗|一下|这个|这件事|我的问题|牌|占卜|抽牌|此刻的提示|解读此刻的提示|此刻，?我有什么值得看见的?)$/.test(question)) {
    question = "此刻，我有什么值得看见？";
  }
  let theme = "自我成长";
  if (/(工作|事业|职业|职场|跳槽|离职|offer|面试|升职|创业)/i.test(question)) theme = "工作事业";
  else if (/(感情|关系|恋爱|伴侣|喜欢|婚姻|朋友|人际)/.test(question)) theme = "关系情感";
  else if (/(选择|要不要|选哪|哪个|决定|二选一|去不去|换不换)/.test(question)) theme = "重要选择";
  return { mode: "draw", spread, question, theme, allowReversed };
}

function drawTarotCards(spread, allowReversed) {
  const meta = spreadMeta.find((item) => item.id === spread) || spreadMeta[0];
  const order = shuffleDeck();
  const count = meta.count;
  return order.slice(0, count).map((cardId) => ({
    cardId,
    reversed: Boolean(allowReversed) && crypto.randomInt(0, 3) === 0,
  }));
}

async function saveTarotReading(userId, buddyId, reading) {
  if (!userId || !buddyId) return false;
  try {
    const latest = await loadProfileState(userId, buddyId);
    if (!latest) return false;
    const prev = Array.isArray(latest.state.tarot?.readings) ? latest.state.tarot.readings.filter(Boolean) : [];
    const merged = [reading, ...prev.filter((item) => item?.id !== reading.id)];
    const next = [];
    let budget = 0;
    for (const item of merged) {
      if (next.length >= 6) break;
      const size = JSON.stringify(item).length;
      if (next.length > 0 && budget + size > 36000) break;
      next.push(item);
      budget += size;
    }
    return await saveBuddyStatePatch(userId, buddyId, { tarot: { readings: next } });
  } catch (error) {
    console.warn("[companion/capabilities] 保存塔罗记录失败:", error?.message || error);
    return false;
  }
}

async function handleTarotCapability({ userId, buddyId, text, history, buddyInfo, projectTaskInfo }) {
  const parsed = parseTarotCapabilityRequest(text);
  if (!parsed) return null;

  if (parsed.mode === "answer") {
    const cleanQuestion = cleanText(String(text || "").replace(/@\S+\s*/g, ""), 500);
    const result = await answerTarotQuestion({
      question: cleanQuestion,
      history: (Array.isArray(history) ? history : []).slice(-8).map((m) => ({ role: m.role, content: cleanText(m.content, 800) })),
    });
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: result.answer,
      capability: {
        key: "tarot_answer",
        label: "塔罗解答",
        title: "塔罗解答",
        blocks: [],
        choices: [
          { label: "帮我抽一张牌", send: "帮我抽一张塔罗牌，解读此刻的提示" },
          { label: "用三张牌看看近况", send: "用时间三张牌阵帮我看看最近的节奏" },
        ],
      },
    });
  }

  const spread = parsed.spread;
  const cards = drawTarotCards(spread, parsed.allowReversed);
  const { interpretation, source, notice } = await runTarotInterpret({
    question: parsed.question,
    theme: parsed.theme,
    spread,
    cards,
  });
  const positions = Array.isArray(interpretation?.positions) ? interpretation.positions : [];
  const draws = cards.map((item, index) => {
    const card = tarotDeck.find((entry) => entry.id === item.cardId) || tarotDeck[0];
    const pos = spreadPositions[spread]?.[index] || { name: "当下", description: "此刻的象征" };
    const readingPos = positions.find((entry) => Number(entry?.index) === index) || positions[index] || {};
    return { card, reversed: item.reversed, position: pos, readingPos };
  });
  const cardNames = draws.map((item) => `${item.position.name}·${item.card.name}${item.reversed ? "（逆位）" : "（正位）"}`).join("、");
  const spreadName = spreadLabel(spread);
  const summary = cleanMultiline(interpretation?.summary, 500);
  const synthesis = cleanMultiline(interpretation?.synthesis, 500);
  const advice = Array.isArray(interpretation?.advice) ? interpretation.advice.filter(Boolean).slice(0, 5) : [];
  const replyParts = [
    `我替你在 78 张牌里洗好牌，按「${spreadName}」抽出了：${cardNames}。`,
    summary,
    synthesis && synthesis !== summary ? synthesis : "",
    advice[0] ? `可以先带走的一步：${advice[0]}` : "",
    notice ? `（${notice}）` : "",
  ].filter(Boolean);
  const blocks = [
    {
      type: "tarot_cards",
      title: `${spreadName} · ${draws.length} 张牌`,
      items: draws.map((item) => ({
        position: item.position.name,
        name: item.card.name,
        english: item.card.english,
        reversed: item.reversed,
        essence: item.card.essence,
        keywords: (item.reversed ? item.card.reversed : item.card.upright).slice(0, 3),
        heading: cleanText(item.readingPos?.heading, 40),
        reading: cleanMultiline(item.readingPos?.reading, 220),
      })),
    },
    sectionsBlock("逐张解读", {
      sections: draws.map((item) => ({
        title: `${item.position.name} · ${item.card.name}${item.reversed ? "（逆位）" : "（正位）"}`,
        content: [
          item.readingPos?.reading || (item.reversed ? item.card.reversedText : item.card.uprightText),
          item.readingPos?.evidence ? `牌面依据：${item.readingPos.evidence}` : `牌面原型：${item.card.essence}；${item.reversed ? "逆位" : "正位"}关键词：${(item.reversed ? item.card.reversed : item.card.upright).join("、")}`,
          item.readingPos?.work_life ? `日常/工作里：${item.readingPos.work_life}` : "",
          item.readingPos?.reflection ? `可以问问自己：${item.readingPos.reflection}` : `可以问问自己：${item.card.prompt}`,
        ].filter(Boolean).join("\n\n"),
      })),
    }),
    advice.length > 0 ? { type: "list", title: "可以试试", items: advice } : null,
    interpretation?.verification ? { type: "list", title: "接下来一周怎么验证", items: [cleanText(interpretation.verification, 260)] } : null,
  ].filter(Boolean);

  const saved = await saveTarotReading(userId, buddyId, {
    id: uid("tarot"),
    createdAt: new Date().toISOString(),
    question: parsed.question,
    theme: parsed.theme,
    spread,
    cards,
    note: "",
    interpretation: { ...(interpretation || {}), source: source || "ai" },
    interpretation_source: source || "ai",
    interpretation_notice: notice || "",
  });

  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: replyParts.join("\n\n"),
    capability: {
      key: "tarot_draw",
      label: "抽牌解读",
      title: `${spreadName} · ${draws.map((item) => item.card.name).join(" / ")}`,
      blocks,
      choices: [
        { label: "再抽一次", send: "再帮我抽一次塔罗牌" },
        { label: "换个三张牌阵", send: "用时间三张牌阵帮我看看最近的节奏" },
        { label: "继续问牌义", send: "塔罗里逆位怎么理解？" },
      ],
    },
    receipt: saved
      ? { kind: "tarot_reading_saved", title: "已存入塔罗占卜记录", detail: `${spreadName} · ${draws.length} 张牌` }
      : null,
    updated: saved,
  });
}

/* ---------- 心理测试对话 ---------- */

export function parsePsychologyScaleAnswer(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return null;
  const digit = text.match(/(?:^|\s|选|第|答案|是|[：:])([1-5])(?:\s|分|$|[，,。.!！])/);
  if (digit) return Number(digit[1]);
  if (/^[1-5]$/.test(text)) return Number(text);
  const labels = [
    [/很不符合|完全不符合|一点也不/, 1],
    [/比较不符合|不太符合|不符合/, 2],
    [/不确定|一般|说不清/, 3],
    [/比较符合|还算符合/, 4],
    [/很符合|非常符合/, 5],
  ];
  for (const [re, value] of labels) if (re.test(text)) return value;
  return null;
}

export function parsePsychologyComboSelection(rawText, options = [], pick = 1) {
  const text = String(rawText || "");
  const list = Array.isArray(options) ? options : [];
  const picked = [];
  const inputParts = text.split(/[、，,；;\n\s]+/).map((part) => part.trim()).filter((part) => part.length >= 2);
  for (const option of list) {
    const label = String(option?.label || "").replace(/^[^一-龥A-Za-z0-9]+/, "");
    if (!label) continue;
    const core = label
      .replace(/^(?:一把|一本|一个|一面|一箱|一只|一辆|一条|一件|一份|一台|一套|一盒|一瓶|一包|一张|一块|一把)/, "")
      .replace(/^会说话的/, "")
      .trim();
    const matchedPart = inputParts.some((part) => {
      const cleaned = part.replace(/^[^一-龥A-Za-z0-9]+/, "").trim();
      return cleaned.length >= 2 && (core.includes(cleaned) || cleaned.includes(core) || label.includes(cleaned));
    });
    if (text.includes(option.id) || text.includes(label) || (option.emoji && text.includes(`${option.emoji}${label}`)) || matchedPart) {
      if (!picked.includes(option.id)) picked.push(option.id);
    }
  }
  if (picked.length === 0) {
    const numbers = (text.match(/\d+/g) || []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= list.length);
    for (const n of numbers) {
      const id = list[n - 1]?.id;
      if (id && !picked.includes(id)) picked.push(id);
    }
  }
  return { picked: picked.slice(0, pick), rawPicked: picked, needed: pick };
}

function psychologyTopicTestId(text) {
  const source = String(text || "");
  const rules = [
    ["island_survival", /(荒岛|求生)/],
    ["weekend_rain", /(周末|下雨)/],
    ["social_battery", /(社交|社恐|社牛|内向|外向|i人|e人|聚会|电量)/i],
    ["decision_style", /(决策|选择困难|纠结|拍板)/],
    ["attachment_style", /(依恋|亲密关系|安全感)/],
    ["stress_response", /(压力|应激|战斗|逃跑|冻结|讨好)/],
    ["work", /(工作|职场|加班|倦怠|上班|职业)/],
    ["relationship", /(关系|恋爱|感情|伴侣|亲密)/],
    ["selfcare", /(自我关怀|内耗|自责|反刍|照顾自己)/],
    ["emotion", /(情绪|焦虑|难过|烦躁|调节)/],
    ["personality", /(性格|人格|底色)/],
  ];
  for (const [id, re] of ruleEntries(rules)) {
    if (re.test(source)) return id;
  }
  // 先跳过趣味类默认匹配；没提到具体主题时用 1 题趣味组合题，对话里最快有结果。
  return "island_survival";
}

function ruleEntries(rules) {
  return Array.isArray(rules) ? rules.filter((item) => Array.isArray(item) && item.length === 2) : [];
}

function testQuestionChoices() {
  return PSYCHOLOGY_TEST_SCALE.map((label, index) => ({ label: `${index + 1} ${label}`, send: `${index + 1} ${label}` }));
}

function startScaleTestSession({ test, buddyId }) {
  const now = new Date().toISOString();
  const session = {
    kind: PSYCHOLOGY_TEST_SESSION_KIND,
    id: uid("psychtest"),
    buddy_id: buddyId,
    test_id: test.id,
    step: 0,
    answers: {},
    startedAt: now,
    updatedAt: now,
  };
  const question = test.questions[0];
  return {
    session,
    reply: `好呀，我们来做「${test.title}」的小自评，共 ${test.questions.length} 题。它不是诊断，按你此刻的真实感受选就好。\n\n第 1 / ${test.questions.length} 题：${question.text}\n\n1 很不符合 · 2 比较不符合 · 3 不确定 · 4 比较符合 · 5 很符合`,
    capability: {
      key: "psychology_test_question",
      label: "心理测试",
      title: `${test.title} · 第 1 / ${test.questions.length} 题`,
      blocks: [],
      choices: testQuestionChoices(),
    },
  };
}

function startComboTestSession({ test, buddyId }) {
  const now = new Date().toISOString();
  const session = {
    kind: PSYCHOLOGY_TEST_SESSION_KIND,
    id: uid("psychtest"),
    buddy_id: buddyId,
    test_id: test.id,
    step: 0,
    answers: {},
    startedAt: now,
    updatedAt: now,
  };
  const question = test.questions[0];
  return {
    session,
    reply: `来做一个约 2 分钟的趣味小测试：「${test.title}」。${test.description}\n\n从下面 ${question.options.length} 项里选 ${question.pick} 项，选好后点「提交我的选择」，我看看你的组合结果。`,
    capability: {
      key: "psychology_test_question",
      label: "心理测试",
      title: test.title,
      blocks: [{
        type: "multi_choice",
        question: question.text,
        pick: question.pick,
        options: question.options.map((option, index) => ({
          id: option.id,
          index: index + 1,
          label: option.label,
          emoji: option.emoji || "",
        })),
      }],
      choices: [],
    },
  };
}

function psychResultCapability(result, test) {
  const dims = Array.isArray(result?.dimensions) ? result.dimensions : [];
  const combo = result?.combo && typeof result.combo === "object" ? result.combo : null;
  const suggestionList = Array.isArray(result?.suggestions) ? result.suggestions.filter(Boolean).slice(0, 5) : [];
  const blocks = [];
  if (dims.length > 0) {
    blocks.push({
      type: "cards",
      title: result.type === "combo" ? "你的选择解读" : "各维度结果",
      items: dims.map((dim) => ({
        title: String(dim.label || dim.key || "维度"),
        badge: result.type === "combo" ? "" : `${dim.score ?? "-"} 分 · ${dim.band_label || ""}`,
        lines: [
          dim.interpretation,
          dim.daily_life ? `生活里：${dim.daily_life}` : "",
          dim.daily_work ? `工作/学习里：${dim.daily_work}` : "",
          dim.suggestion ? `可以试试：${dim.suggestion}` : "",
        ].filter(Boolean),
      })),
    });
  }
  if (combo && (combo.daily_life || combo.daily_work || combo.suggestion)) {
    blocks.push({
      type: "list",
      title: combo.title || "组合提示",
      items: [combo.note, combo.daily_life ? `生活里：${combo.daily_life}` : "", combo.daily_work ? `工作/学习里：${combo.daily_work}` : "", combo.suggestion ? `可以试试：${combo.suggestion}` : ""].filter(Boolean),
    });
  }
  if (suggestionList.length > 0) blocks.push({ type: "list", title: "可以试试", items: suggestionList });
  if (result?.disclaimer) blocks.push({ type: "note", text: result.disclaimer });
  return {
    key: "psychology_test_result",
    label: "心理测试",
    title: `${test?.title || result?.title || "心理测试"} · 结果`,
    blocks,
    choices: [
      { label: "再测一个", send: "帮我做个心理测试" },
      { label: "聊聊这个结果", send: `我想聊聊刚才「${test?.title || result?.title || "心理测试"}」的结果` },
    ],
  };
}

function composePsychResultReply(result, test) {
  const title = test?.title || result?.title || "心理测试";
  const lines = [`「${title}」做完了。${cleanText(result?.summary, 500)}`];
  const combo = result?.combo && typeof result.combo === "object" ? result.combo : null;
  if (combo?.daily_life) lines.push(`放到日常里看：${cleanText(combo.daily_life, 220)}`);
  if (combo?.daily_work) lines.push(`在工作/学习里：${cleanText(combo.daily_work, 220)}`);
  const firstSuggestion = Array.isArray(result?.suggestions) ? result.suggestions.find(Boolean) : "";
  if (firstSuggestion) lines.push(`可以试试：${cleanText(firstSuggestion, 160)}`);
  lines.push("结果只作自我观察，不是诊断；如果想继续聊，直接跟我说。");
  return lines.join("\n\n");
}

async function finishPsychologyTest({ userId, buddyId, test, answers, buddyInfo, projectTaskInfo }) {
  const result = scorePsychologyTest(test.id, answers);
  const saved = await saveBuddyStatePatch(userId, buddyId, {
    psychology: { test_results: { [test.id]: result } },
  });
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: composePsychResultReply(result, test),
    capability: psychResultCapability(result, test),
    receipt: saved
      ? { kind: "psychology_test", title: "已保存到心理测试记录", detail: `${test.title} · ${result.type === "combo" ? `选了 ${result.overall} 项` : `${result.overall} 分`}` }
      : null,
    updated: saved,
    session: null,
  });
}

async function continuePsychologyTest({ userId, buddyId, session, text, buddyInfo, projectTaskInfo }) {
  const test = getPsychologyTest(session.test_id);
  if (!test) return buildResult({ buddyInfo, projectTaskInfo, reply: "这套测试的内容找不到了，我们重新来一个吧。", session: null });
  const clean = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (/(退出|取消|不测了|不做了|算了|先不测|暂停|结束测试|结束吧)/.test(clean)) {
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: "好，这次测试先停在这里。想继续时跟我说「帮我做个心理测试」就好。",
      capability: {
        key: "psychology_test_cancelled",
        label: "心理测试",
        title: "测试已暂停",
        blocks: [{ type: "note", text: "答案不会保存；随时可以重新开始。" }],
        choices: [{ label: "重新做一个心理测试", send: "帮我做个心理测试" }],
      },
      session: null,
    });
  }

  const isCombo = test.type === "combo" || test.type === "choice";
  if (isCombo) {
    const question = test.questions[0];
    const parsed = parsePsychologyComboSelection(clean, question.options, question.pick);
    if (parsed.rawPicked.length < question.pick) {
      return buildResult({
        buddyInfo,
        projectTaskInfo,
        reply: `还差 ${question.pick - parsed.rawPicked.length} 项：从下面 ${question.options.length} 项里选满 ${question.pick} 项，选好后点提交。`,
        capability: {
          key: "psychology_test_question",
          label: "心理测试",
          title: test.title,
          blocks: [{
            type: "multi_choice",
            question: question.text,
            pick: question.pick,
            options: question.options.map((option, index) => ({ id: option.id, index: index + 1, label: option.label, emoji: option.emoji || "" })),
          }],
          choices: [],
        },
        session: { ...session, updatedAt: new Date().toISOString() },
      });
    }
    if (parsed.rawPicked.length > question.pick) {
      return buildResult({
        buddyInfo,
        projectTaskInfo,
        reply: `你选了 ${parsed.rawPicked.length} 项，这套题只需要选 ${question.pick} 项。留下最符合你的 ${question.pick} 项再提交一次。`,
        capability: {
          key: "psychology_test_question",
          label: "心理测试",
          title: test.title,
          blocks: [{
            type: "multi_choice",
            question: question.text,
            pick: question.pick,
            options: question.options.map((option, index) => ({ id: option.id, index: index + 1, label: option.label, emoji: option.emoji || "" })),
          }],
          choices: [],
        },
        session: { ...session, updatedAt: new Date().toISOString() },
      });
    }
    const answers = { [question.id]: parsed.picked };
    return finishPsychologyTest({ userId, buddyId, test, answers, buddyInfo, projectTaskInfo });
  }

  const step = Math.max(0, Math.min(test.questions.length - 1, Number(session.step) || 0));
  const question = test.questions[step];
  const value = parsePsychologyScaleAnswer(clean);
  if (!value) {
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: `我还没听清你的选择。第 ${step + 1} / ${test.questions.length} 题：${question.text}\n\n可以直接回数字 1–5，或选下面的选项。`,
      capability: {
        key: "psychology_test_question",
        label: "心理测试",
        title: `${test.title} · 第 ${step + 1} / ${test.questions.length} 题`,
        blocks: [],
        choices: testQuestionChoices(),
      },
      session: { ...session, updatedAt: new Date().toISOString() },
    });
  }
  const answers = { ...asObject(session.answers), [question.id]: value };
  if (step + 1 >= test.questions.length) {
    return finishPsychologyTest({ userId, buddyId, test, answers, buddyInfo, projectTaskInfo });
  }
  const nextStep = step + 1;
  const nextQuestion = test.questions[nextStep];
  const nextSession = {
    ...session,
    step: nextStep,
    answers,
    updatedAt: new Date().toISOString(),
  };
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: `第 ${nextStep + 1} / ${test.questions.length} 题：${nextQuestion.text}\n\n1 很不符合 · 2 比较不符合 · 3 不确定 · 4 比较符合 · 5 很符合`,
    capability: {
      key: "psychology_test_question",
      label: "心理测试",
      title: `${test.title} · 第 ${nextStep + 1} / ${test.questions.length} 题`,
      blocks: [],
      choices: testQuestionChoices(),
    },
    session: nextSession,
  });
}

function psychologyTestListResult({ buddyInfo, projectTaskInfo }) {
  const tests = listPsychologyTests();
  const groups = new Map();
  for (const test of tests) {
    const key = test.category || "其他";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(test);
  }
  const lines = [...groups.entries()].map(([category, items]) => `${category}：${items.map((item) => `「${item.title}」`).join("、")}`);
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: `心理测试有两类：趣味组合题（1 题就能出结果）和主题自评（一轮小题，按感受选择）。\n\n${lines.join("\n")}\n\n直接说「做个心理测试」我会给你一套快的；也可以点名主题，比如「测测我的社交电量」或「做一个关于工作的测试」。`,
    capability: {
      key: "psychology_test_list",
      label: "心理测试",
      title: "可选的心理测试",
      blocks: [{
        type: "cards",
        title: "按主题挑一个",
        items: tests.slice(0, 8).map((test) => ({
          title: test.title,
          subtitle: `${test.category} · ${test.minutes ?? 3} 分钟`,
          lines: [test.tagline || test.description || ""],
        })),
      }],
      choices: [
        { label: "趣味：荒岛求生", send: "帮我做个荒岛求生的心理测试" },
        { label: "情绪觉察", send: "帮我做一个关于情绪的心理测试" },
        { label: "社交电量", send: "帮我做一个关于社交的心理测试" },
        { label: "工作边界", send: "帮我做一个关于工作的心理测试" },
      ],
    },
  });
}

async function handlePsychologyCapability({ userId, buddyId, text, buddySession, buddyInfo, projectTaskInfo }) {
  if (buddySession && buddySession.kind === PSYCHOLOGY_TEST_SESSION_KIND) {
    return continuePsychologyTest({ userId, buddyId, session: buddySession, text, buddyInfo, projectTaskInfo });
  }
  const clean = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (!clean) return null;
  if (/(有哪些|有什么|哪些|列表|都有什么).{0,8}(心理测试|测试)|(心理测试|测试).{0,8}(有哪些|有什么|哪些|列表)/.test(clean)) {
    return psychologyTestListResult({ buddyInfo, projectTaskInfo });
  }
  const wantsTest = /((做|来|进行|开始|玩|测)(一个|个|一下|一次)?(心理测试|趣味测试|测试|小测试))|(心理测试|测一测|测测我|测测我的|心理测评)/.test(clean);
  if (!wantsTest) return null;
  if (/(是什么|什么意思|准吗|靠谱吗|有用吗|原理|科学吗|怎么收费)/.test(clean) && !/(做|来|开始|测一测|测测)/.test(clean)) return null;
  const testId = psychologyTopicTestId(clean);
  const test = getPsychologyTest(testId) || getPsychologyTest("island_survival");
  if (!test) return null;
  const isCombo = test.type === "combo" || test.type === "choice";
  const started = isCombo
    ? startComboTestSession({ test, buddyId })
    : startScaleTestSession({ test, buddyId });
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: started.reply,
    capability: started.capability,
    session: started.session,
  });
}

/* ---------- 命理 ---------- */

function parseDestinyDate(text) {
  const source = String(text || "");
  const explicit = source.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (explicit) return `${explicit[1]}-${pad2(Number(explicit[2]))}-${pad2(Number(explicit[3]))}`;
  if (/明天/.test(source)) return shiftDateKey(chinaDate(), 1);
  if (/昨天/.test(source)) return shiftDateKey(chinaDate(), -1);
  return chinaDate();
}

function almanacResult({ almanac, buddyInfo, projectTaskInfo, dateLabel = "今天" }) {
  const scores = Array.isArray(almanac.scores) ? almanac.scores : [];
  const goodHours = (Array.isArray(almanac.shichen) ? almanac.shichen : [])
    .filter((item) => item.luck === "吉")
    .slice(0, 4)
    .map((item) => `${item.label} ${item.range}`);
  const xiu = almanac.xiu || {};
  const reply = [
    `${dateLabel}是公历 ${almanac.date} ${almanac.weekday}，农历${almanac.lunar_short}，${almanac.gan_zhi.year}年 ${almanac.gan_zhi.month}月 ${almanac.gan_zhi.day}日。值日星宿是${xiu.full_name || "—"}（${xiu.luck || "—"}），值神${almanac.tian_shen}（${almanac.tian_shen_type}），冲${almanac.chong}、煞${almanac.sha}。`,
    `今日宜：${almanac.yi?.slice(0, 6).join("、") || "—"}；忌：${almanac.ji?.slice(0, 4).join("、") || "—"}。`,
    scores.length > 0 ? `三运参考：${scores.map((item) => `${item.label} ${item.score} 分`).join("、")}。` : "",
    almanac.colors ? `穿衣配色可以${almanac.colors.primary}为主，次选${almanac.colors.secondary}。` : "",
    goodHours.length > 0 ? `今天较顺的时段：${goodHours.join("、")}。` : "",
    "这些是传统黄历与节律参考，具体安排还是以现实条件为准。",
  ].filter(Boolean).join("\n\n");
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply,
    capability: {
      key: "destiny_today",
      label: "今日通胜",
      title: `${almanac.date} · ${almanac.gan_zhi.day}日`,
      blocks: [
        { type: "list", title: "今日宜 / 忌", items: [`宜：${almanac.yi?.join("、") || "—"}`, `忌：${almanac.ji?.join("、") || "—"}`] },
        scores.length > 0 ? {
          type: "cards",
          title: "三运参考",
          items: scores.map((item) => ({ title: item.label, badge: `${item.score} 分`, lines: [item.note] })),
        } : null,
        {
          type: "list",
          title: "值日星宿与吉时",
          items: [
            `值日星宿：${xiu.full_name || "—"}（${xiu.luck || "—"}）${xiu.gong ? ` · ${xiu.gong}方` : ""}${xiu.shou ? ` · ${xiu.shou}` : ""}`,
            xiu.song ? `宿歌：${xiu.song}` : "",
            almanac.ji_shen?.length ? `吉神：${almanac.ji_shen.slice(0, 5).join("、")}` : "",
            goodHours.length > 0 ? `较顺时段：${goodHours.join("、")}` : "",
            almanac.colors ? `幸运色：${almanac.colors.primary}（次选 ${almanac.colors.secondary}）` : "",
          ].filter(Boolean),
        },
        { type: "note", text: almanac.disclaimer || "黄历与运势属于传统文化参考，不构成确定性判断。" },
      ].filter(Boolean),
      choices: [
        { label: "抽今天的每日一签", send: "帮我抽今天的每日一签" },
        { label: "看看今天的马前课", send: "看看今天的马前课" },
      ],
    },
  });
}

function readingToCapabilityResult({ reading, key, label, methodLabel, buddyInfo, projectTaskInfo, choices = [] }) {
  const title = cleanText(reading?.title, 60) || label;
  const summary = cleanMultiline(reading?.summary, 900);
  const sections = sectionsBlock("详细解读", reading);
  const blocks = [
    sections,
    Array.isArray(reading?.actions) && reading.actions.length > 0
      ? { type: "list", title: "可以怎么做", items: reading.actions.map((item) => cleanText(item, 160)).filter(Boolean).slice(0, 6) }
      : null,
    reading?.disclaimer ? { type: "note", text: cleanText(reading.disclaimer, 260) } : null,
  ].filter(Boolean);
  const reply = [`${methodLabel ? `${methodLabel}：` : ""}${title}。`, summary].filter(Boolean).join("\n\n");
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply,
    capability: {
      key,
      label,
      title,
      blocks,
      choices: choices.length > 0 ? choices : [
        { label: "看看今天的通胜", send: "看看今天的通胜、运势和值日星宿" },
        { label: "抽今天的每日一签", send: "帮我抽今天的每日一签" },
      ],
    },
  });
}

function parseBirthForBazi(text, profile) {
  const source = String(text || "");
  const saved = asObject(asObject(profile?.state?.destiny).birth);
  const dateMatch = source.match(/(19\d{2}|20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (!dateMatch) {
    if (saved.date) return { birth: saved, fromText: false };
    return null;
  }
  const date = `${dateMatch[1]}-${pad2(Number(dateMatch[2]))}-${pad2(Number(dateMatch[3]))}`;
  const timeMatch = source.match(/(?:出生时间|时间|生于)?\s*(\d{1,2})[:：点](\d{2})?/);
  const time = timeMatch ? `${pad2(Math.min(23, Number(timeMatch[1])))}:${timeMatch[2] || "00"}` : (saved.time || "12:00");
  const gender = /(男孩|男生|男命|男性|男)/.test(source) && !/(女)/.test(source.replace(/男女/g, ""))
    ? "male"
    : /(女孩|女生|女命|女性|女)/.test(source)
      ? "female"
      : (saved.gender || "female");
  const calendar = /(农历|阴历)/.test(source) ? "lunar" : "solar";
  return {
    birth: {
      ...(saved.name ? { name: saved.name } : {}),
      gender,
      calendar,
      date,
      time,
    },
    fromText: true,
  };
}

function baziResult({ bazi, birth, dateProvided, buddyInfo, projectTaskInfo }) {
  const five = Array.isArray(bazi.five_elements) ? bazi.five_elements : [];
  const strongest = [...five].sort((a, b) => Number(b.pct) - Number(a.pct))[0];
  const weakest = [...five].sort((a, b) => Number(a.pct) - Number(b.pct))[0];
  const strength = bazi.day_master_strength || {};
  const shensha = bazi.shensha || {};
  const shenshaNames = Array.isArray(shensha.items) ? [...new Set(shensha.items.map((item) => item?.name).filter(Boolean))].slice(0, 8) : [];
  const reply = [
    `排好了：${bazi.year_pillar}年 ${bazi.month_pillar}月 ${bazi.day_pillar}日 ${bazi.hour_pillar}时，日主是${bazi.day_master}${bazi.day_master_element}，整体${strength.label || "—"}${strength.support_pct != null ? `（生扶 ${strength.support_pct}%）` : ""}。`,
    five.length > 0 ? `五行里${strongest?.element}最旺（${strongest?.pct}%），${weakest?.element}相对少（${weakest?.pct}%）。` : "",
    bazi.day_master_personality ? cleanText(bazi.day_master_personality, 260) : "",
    bazi.note ? cleanText(bazi.note, 120) : "",
    !dateProvided ? "" : "",
  ].filter(Boolean).join("\n");
  const blocks = [
    {
      type: "cards",
      title: "四柱",
      items: [
        { title: "年柱", subtitle: bazi.year_pillar, lines: [] },
        { title: "月柱", subtitle: bazi.month_pillar, lines: [] },
        { title: "日柱", subtitle: bazi.day_pillar, lines: [] },
        { title: "时柱", subtitle: bazi.hour_pillar, lines: [] },
      ],
    },
    five.length > 0 ? {
      type: "cards",
      title: "五行分布",
      items: five.map((item) => ({ title: item.element, badge: `${item.pct}%`, lines: [] })),
    } : null,
    {
      type: "list",
      title: "结构与神煞",
      items: [
        `日主：${bazi.day_master}${bazi.day_master_element} · ${strength.label || "—"}`,
        bazi.month_commander ? `月令：${bazi.month_commander}` : "",
        shenshaNames.length > 0 ? `神煞（约 ${shensha.count ?? shenshaNames.length} 项命中）：${shenshaNames.join("、")}` : "",
        ...(Array.isArray(strength.notes) ? strength.notes.slice(0, 2) : []),
      ].filter(Boolean),
    },
    bazi.disclaimer ? { type: "note", text: cleanText(bazi.disclaimer, 260) } : null,
  ].filter(Boolean);
  const genderNote = birth?.gender ? "" : "（没有注明性别，大运暂按女命排；补充男女可以重排大运。）";
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: `${reply}${genderNote}`,
    capability: {
      key: "destiny_bazi",
      label: "八字排盘",
      title: `${bazi.day_pillar}日 · ${bazi.day_master}${bazi.day_master_element}`,
      blocks,
      choices: [
        { label: "看看今天的通胜", send: "看看今天的通胜、运势和值日星宿" },
        { label: "用命理问一件事", send: "用命理帮我问一件事：今年事业怎么走" },
      ],
    },
  });
}

async function saveDestinyHistory(userId, buddyId, entry) {
  if (!userId || !buddyId || !entry) return false;
  try {
    const latest = await loadProfileState(userId, buddyId);
    if (!latest) return false;
    const prev = Array.isArray(latest.state.destiny?.history) ? latest.state.destiny.history.filter(Boolean) : [];
    const next = [entry, ...prev.filter((item) => item?.id !== entry.id)].slice(0, 50);
    return await saveBuddyStatePatch(userId, buddyId, { destiny: { history: next } });
  } catch (error) {
    console.warn("[companion/capabilities] 保存命理记录失败:", error?.message || error);
    return false;
  }
}

async function handleDestinyCapability({ userId, buddyId, text, profile, buddyInfo, projectTaskInfo }) {
  const raw = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (!raw) return null;

  // 今日通胜 / 黄历 / 值日星宿
  if (/(通胜|老黄历|黄历|今日运势|今天的?运势|明天.*运势|今天.*运势|值日星宿|二十八宿|今日宜忌|今天宜忌|今日干支)/.test(raw)
    && !/(是什么|什么意思|解释|原理|怎么算)/.test(raw)) {
    const date = parseDestinyDate(raw);
    const almanac = buildDailyAlmanac(date);
    return almanacResult({ almanac, buddyInfo, projectTaskInfo, dateLabel: /明天/.test(raw) ? "明天" : /昨天/.test(raw) ? "昨天" : "今天" });
  }

  // 每日一签
  if (/(每日一签|今日一签|抽.*签|求签|来一签|落一签)/.test(raw) && !/(抽签原理|签文是什么)/.test(raw)) {
    const date = parseDestinyDate(raw);
    const { lot } = drawDailyLot({ userId: userId || "guest", date });
    const reply = [
      `今天的每日一签是「${lot.title}」（${lot.level}）：${lot.poem.join("，")}。`,
      lot.interpretation,
      lot.advice?.length ? `可以试试：${lot.advice.slice(0, 3).join("；")}。` : "",
      "签文只作今天的一个观察角度，不替你决定具体事情。",
    ].filter(Boolean).join("\n\n");
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply,
      capability: {
        key: "destiny_lot",
        label: "每日一签",
        title: `${lot.title} · ${lot.level}`,
        blocks: [
          { type: "list", title: "签诗", items: [lot.poem.join("，")] },
          { type: "list", title: "关键词", items: [lot.keywords?.join("、") || ""].filter(Boolean) },
          { type: "list", title: "可以试试", items: lot.advice || [] },
          { type: "note", text: "每日一签属于传统文化与自省参考，不是对未来的断言。" },
        ],
        choices: [
          { label: "看看今天的通胜", send: "看看今天的通胜、运势和值日星宿" },
          { label: "看看今天的马前课", send: "看看今天的马前课" },
        ],
      },
    });
  }

  // 马前课
  if (/(马前课|小六壬)/.test(raw) && !/(是什么|原理|历史)/.test(raw)) {
    const date = parseDestinyDate(raw);
    const maqianke = castMaqianke({ date, time: chinaTime() });
    const reply = [
      `今天的马前课落在「${maqianke.name}」宫（${maqianke.element} · ${maqianke.direction}方）。`,
      maqianke.modern,
      `宜：${(maqianke.yi || []).join("、") || "—"}；忌：${(maqianke.ji || []).join("、") || "—"}。`,
    ].join("\n\n");
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply,
      capability: {
        key: "destiny_maqianke",
        label: "马前课",
        title: `${maqianke.name} · ${maqianke.focus || "今日节奏"}`,
        blocks: [
          { type: "list", title: "传统掌诀", items: [maqianke.traditional || ""].filter(Boolean) },
          { type: "list", title: "今日提示", items: [`宜：${(maqianke.yi || []).join("、") || "—"}`, `忌：${(maqianke.ji || []).join("、") || "—"}`, `关注：${maqianke.focus || "—"}`] },
          { type: "note", text: maqianke.disclaimer || "马前课属于传统掌诀文化，仅作节奏参考。" },
        ],
        choices: [
          { label: "看看今天的通胜", send: "看看今天的通胜、运势和值日星宿" },
          { label: "抽今天的每日一签", send: "帮我抽今天的每日一签" },
        ],
      },
    });
  }

  // 解梦
  if (/(梦见|梦到|做了.{0,4}梦|解梦|噩梦)/.test(raw) && !/(解梦是什么|原理)/.test(raw)) {
    const analysis = analyzeDream({ dream: raw });
    const reading = await runDreamInterpret({ analysis });
    const result = readingToCapabilityResult({
      reading,
      key: "destiny_dream",
      label: "解梦",
      methodLabel: "解梦",
      buddyInfo,
      projectTaskInfo,
    });
    const saved = await saveDestinyHistory(userId, buddyId, {
      id: uid("destiny"),
      at: new Date().toISOString(),
      method: "dream",
      method_label: "解梦",
      question: cleanText(raw, 140),
      title: reading.title || "解梦",
      summary: cleanText(reading.summary, 300),
      dimensions: analysis.themes || [],
      sources: [],
    });
    if (saved) {
      result.buddy_receipt = { kind: "destiny_history", title: "已存入问事记录", detail: reading.title || "解梦" };
      result.buddy_updated = { id: buddyInfo?.id };
    }
    return result;
  }

  // 八字排盘
  const hasBaziWord = /(排盘|排一下.*盘|帮我排.*八字|看看我的八字|我的八字|命盘|四柱排盘|八字排盘|排个盘|看一下八字)/.test(raw);
  const hasDate = /(19\d{2}|20\d{2})[-/.年]\d{1,2}[-/.月]\d{1,2}/.test(raw);
  if (hasBaziWord || (hasDate && /(八字|四柱|排盘|命盘)/.test(raw))) {
    const parsed = parseBirthForBazi(raw, profile);
    if (!parsed?.birth) {
      return buildResult({
        buddyInfo,
        projectTaskInfo,
        reply: "排八字需要出生日期；如果知道时辰和性别也一起告诉我，四柱会更完整。比如：帮我排八字，1995-08-18 07:30，女。",
        capability: {
          key: "destiny_bazi_need_birth",
          label: "八字排盘",
          title: "还差出生信息",
          blocks: [{ type: "list", title: "需要这些信息", items: ["出生日期（公历或农历，写明即可）", "出生时间（不确定可以先不填，按 12:00 近似）", "性别（用于排大运）"] }],
          choices: [],
        },
      });
    }
    try {
      const bazi = buildSimplifiedBazi({ birth: parsed.birth });
      const result = baziResult({ bazi, birth: parsed.birth, dateProvided: parsed.fromText, buddyInfo, projectTaskInfo });
      if (parsed.fromText) {
        const saved = await saveBuddyStatePatch(userId, buddyId, { destiny: { birth: parsed.birth } });
        if (saved) {
          result.buddy_receipt = { kind: "destiny_birth_saved", title: "已记住出生信息", detail: `${parsed.birth.date} ${parsed.birth.time}` };
          result.buddy_updated = { id: buddyInfo?.id };
        }
      }
      return result;
    } catch (error) {
      return buildResult({
        buddyInfo,
        projectTaskInfo,
        reply: `这次排盘没成功：${cleanText(error?.message, 80) || "请检查出生日期"}。可以换一种写法再发我，例如 1995-08-18 07:30，女。`,
      });
    }
  }

  // 六爻 / 梅花 / 大六壬 / 命理问事
  const askQuestionFrom = () => {
    const afterColon = raw.split(/[：:]/).slice(1).join("：").trim();
    if (afterColon && afterColon.length >= 2) return cleanText(afterColon, 400);
    const cleaned = raw
      .replace(/^(请|麻烦)?(你)?(帮我|替我|给我)?(用|按|以)?(六爻|梅花易数|梅花|大六壬|六壬|命理|占卜|起卦|摇卦|问事)?(帮我|替我|给我)?(问一件事|问个事|问事|起一卦|起个卦|摇一卦|摇个卦|算一算|看看|看一下|占卜一下|占卜)?[：:，,\s]*/i, "")
      .replace(/(用六爻|用梅花易数|用梅花|用大六壬|用命理|六爻|梅花易数|大六壬|命理)(帮我|替我)?(看看|问一下|问个事)?/g, "")
      .trim();
    return cleanText(cleaned, 400) || "这件事接下来该如何推进";
  };

  if (/(六爻|摇卦|铜钱卦)/.test(raw) && !/(六爻是什么|原理|区别)/.test(raw)) {
    const question = askQuestionFrom();
    const cast = castLiuyao({ question });
    const reading = await runLiuyaoInterpret({ cast, question });
    const result = readingToCapabilityResult({ reading, key: "destiny_liuyao", label: "六爻问事", methodLabel: `六爻 · ${cast.original.name}${cast.changed ? `之${cast.changed.name}` : ""}`, buddyInfo, projectTaskInfo });
    const saved = await saveDestinyHistory(userId, buddyId, {
      id: uid("destiny"), at: new Date().toISOString(), method: "liuyao", method_label: "六爻",
      question, title: reading.title || "六爻问事", summary: cleanText(reading.summary, 300),
      dimensions: [], chart_brief: `${cast.original.name}${cast.changed ? ` → ${cast.changed.name}` : ""}`,
    });
    if (saved) { result.buddy_receipt = { kind: "destiny_history", title: "已存入问事记录", detail: reading.title || "六爻问事" }; result.buddy_updated = { id: buddyInfo?.id }; }
    return result;
  }
  if (/(梅花易数|梅花卦|梅花)/.test(raw) && !/(梅花易数是什么|原理|历史)/.test(raw)) {
    const question = askQuestionFrom();
    const cast = castMeihua({ question });
    const reading = await runMeihuaInterpret({ cast, question });
    const result = readingToCapabilityResult({ reading, key: "destiny_meihua", label: "梅花易数", methodLabel: `梅花易数 · ${cast.original.name}`, buddyInfo, projectTaskInfo });
    const saved = await saveDestinyHistory(userId, buddyId, {
      id: uid("destiny"), at: new Date().toISOString(), method: "meihua", method_label: "梅花易数",
      question, title: reading.title || "梅花易数", summary: cleanText(reading.summary, 300),
      dimensions: [], chart_brief: `${cast.original.name} · ${cast.moving_line?.name || ""}`,
    });
    if (saved) { result.buddy_receipt = { kind: "destiny_history", title: "已存入问事记录", detail: reading.title || "梅花易数" }; result.buddy_updated = { id: buddyInfo?.id }; }
    return result;
  }
  if (/(大六壬|六壬)/.test(raw) && !/(大六壬是什么|原理|历史)/.test(raw)) {
    const question = askQuestionFrom();
    const chart = castDaliuren({ question });
    const reading = await runDaliurenAgentInterpret({ chart, question });
    const result = readingToCapabilityResult({ reading, key: "destiny_daliuren", label: "大六壬", methodLabel: `大六壬 · ${chart.pattern?.name || ""}`, buddyInfo, projectTaskInfo });
    const saved = await saveDestinyHistory(userId, buddyId, {
      id: uid("destiny"), at: new Date().toISOString(), method: "daliuren", method_label: "大六壬",
      question, title: reading.title || "大六壬", summary: cleanText(reading.summary, 300),
      dimensions: [], chart_brief: chart.pattern?.name || "",
    });
    if (saved) { result.buddy_receipt = { kind: "destiny_history", title: "已存入问事记录", detail: reading.title || "大六壬" }; result.buddy_updated = { id: buddyInfo?.id }; }
    return result;
  }

  const wantsAsk = /(问事|起卦|占卜|帮我算|用命理|命理.*看看|命盘问事)/.test(raw)
    && !/(问事是什么|问事记录|占卜是什么|原理|区别|怎么学)/.test(raw);
  if (wantsAsk) {
    const question = askQuestionFrom();
    const savedBirth = asObject(asObject(profile?.state?.destiny).birth);
    const data = await runQintian({
      intent: "ask",
      question,
      birth: savedBirth.date ? savedBirth : undefined,
    });
    const sections = Array.isArray(data.sections) ? data.sections : [];
    const blocks = [
      sectionsBlock("解读", { sections }),
      Array.isArray(data.suggestions) && data.suggestions.length > 0
        ? { type: "list", title: "可以继续做", items: data.suggestions.map((item) => `${item.type === "task" ? "约定" : "心签"}：${item.title}`).filter(Boolean).slice(0, 4) }
        : null,
      data.disclaimer ? { type: "note", text: cleanText(data.disclaimer, 260) } : null,
    ].filter(Boolean);
    const saved = await saveDestinyHistory(userId, buddyId, {
      id: uid("destiny"), at: new Date().toISOString(), method: "bazi", method_label: "命盘问事",
      question, title: data.title || "命理解读", summary: cleanText(data.answer, 300), dimensions: [], sources: [],
    });
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: `${cleanText(data.title, 60) ? `「${cleanText(data.title, 60)}」\n\n` : ""}${cleanMultiline(data.answer, 1000)}`,
      capability: {
        key: "destiny_ask",
        label: "命理问事",
        title: cleanText(data.title, 60) || "命理问事",
        blocks,
        choices: [
          { label: "看看今天的通胜", send: "看看今天的通胜、运势和值日星宿" },
          { label: "抽今天的每日一签", send: "帮我抽今天的每日一签" },
        ],
      },
      receipt: saved ? { kind: "destiny_history", title: "已存入问事记录", detail: cleanText(data.title, 40) || "命理问事" } : null,
      updated: saved,
    });
  }

  return null;
}

/* ---------- 读书 / 跑步 / 学习 的对话式查看 ---------- */

function extractReadingThought(rawText) {
  const text = String(rawText || "").trim();
  const colon = text.match(/[：:]\s*(.+)$/);
  if (colon?.[1]) return cleanText(colon[1], 1200);
  const after = text.match(/(?:记一下|记下|记录一下|记录|存一下|存进|写进|记到|记进)\s*(?:读书随想|读书想法|读书笔记|随想|想法|感悟)\s*(.+)$/);
  if (after?.[1]) return cleanText(after[1], 1200);
  return "";
}

async function handleReadingCapability({ userId, buddyId, profile, buddyInfo, projectTaskInfo, text }) {
  const raw = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (!raw) return null;
  const wantsThought = /(记一下|记下|记录|存一下|存进|写进|记到|记进).{0,12}(读书随想|读书想法|随想|读书笔记|想法|感悟)|(读书随想|读书想法)\s*[：:]/.test(raw);
  if (wantsThought) {
    const thought = extractReadingThought(raw);
    if (!thought) {
      return buildResult({
        buddyInfo,
        projectTaskInfo,
        reply: "想记下哪一段读书想法？可以直接说「记一下读书随想：……」，我会收进这颗搭子的读书笔记。",
        capability: {
          key: "reading_thought_need_text",
          label: "读书随想",
          title: "还差想记下的内容",
          blocks: [],
          choices: [],
        },
      });
    }
    const latest = await loadProfileState(userId, buddyId);
    const state = latest?.state || asObject(profile?.state);
    const quotedBook = raw.match(/《([^》]{1,40})》/)?.[1];
    const book = cleanText(quotedBook || asObject(state).current_book || "", 40) || "在读的书";
    const notes = Array.isArray(state.notes) ? state.notes : [];
    const day = chinaDate();
    const duplicated = notes.some((note) => cleanText(note?.text, 1200) === thought && cleanText(note?.book, 40) === book && note?.day === day);
    const record = {
      id: uid("note"),
      text: thought,
      book,
      day,
      source: "chat_thought",
      created_at: new Date().toISOString(),
    };
    const next = duplicated ? notes : [...notes, record].slice(-200);
    const saved = duplicated ? false : await saveBuddyStatePatch(userId, buddyId, { notes: next });
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: duplicated
        ? `这条想法今天已经记在《${book}》的读书笔记里了，不用重复记。`
        : `记下了，已经沉淀到读书笔记${book && book !== "在读的书" ? `（《${book}》）` : ""}：${thought.length > 80 ? `${thought.slice(0, 80)}…` : thought}`,
      capability: {
        key: "reading_thought_add",
        label: "读书随想",
        title: `《${book}》· 读书笔记`,
        blocks: [{ type: "list", title: "最近笔记", items: [...next].reverse().slice(0, 3).map((note) => `《${note.book || book}》${cleanText(note.text || note.quote, 120)}`) }],
        choices: [
          { label: "和我聊聊这个想法", send: `我刚刚记下一个读书想法：${thought}` },
          { label: "看看书架", send: "看看我的书架和阅读进度" },
        ],
      },
      receipt: saved ? { kind: "reading_add_note", title: "已存入读书笔记", detail: `《${book}》` } : null,
      updated: saved,
    });
  }
  const asksNotes = /(读书笔记|随想|笔记)/.test(raw) && /(看看|查看|最近|我的|有哪些|什么|内容|记录|翻翻|回看)/.test(raw);
  const asksShelf = /(书架|在读|想读|读完|书单|读到哪里|读到哪|阅读进度|读书进度|在看什么|在看哪本|在读什么)/.test(raw);
  if (!asksNotes && !asksShelf) return null;
  // 明确的写回指令（记录/加入/删除）仍然交给原来的写回和聊天链路。
  const hasWrite = (/(记录|记一下|记到|记进|录入|同步|更新|加入|加到|添加|放进|放到|上架|删除|删掉|下架|移除)/.test(raw)
    || /(《[^》]+》|\d+\s*页|\d+\s*\/\s*\d+)/.test(raw));
  const hasView = /(看看|查看|有哪些|有什么|读到哪|进度|最近|我的|什么内容)/.test(raw);
  if (hasWrite && !(hasView && /(书架|笔记|有哪些|读到哪)/.test(raw) && !/(记录|加入|加到|添加|删除|下架)/.test(raw))) return null;

  const state = asObject(profile?.state);
  const books = readingInProgressBooks(state);
  const progress = asObject(state.reading_progress);
  const totals = asObject(state.reading_totals);
  const want = (Array.isArray(state.shelf_want) ? state.shelf_want : []).map((item) => String(item || "").replace(/[《》]/g, "").trim()).filter(Boolean);
  const done = (Array.isArray(state.shelf_done) ? state.shelf_done : []).map((item) => String(item?.title || item || "").replace(/[《》]/g, "").trim()).filter(Boolean);
  const notes = (Array.isArray(state.notes) ? state.notes : []).filter((note) => note && (note.text || note.quote));

  if (asksNotes) {
    const recent = [...notes].reverse().slice(0, 5).map((note) => ({
      title: `《${String(note.book || "在读的书").slice(0, 30)}》`,
      subtitle: String(note.day || note.created_at || "").slice(0, 10),
      lines: [String(note.text || note.quote || "").slice(0, 180)],
    }));
    const reply = recent.length > 0
      ? `最近的读书笔记有 ${notes.length} 条，我先给你看最新的 ${recent.length} 条。想聊哪一条，或者继续记一条新的都可以。`
      : "读书笔记里还没有记录。你读到一段有感觉的内容时，可以说「记一下读书随想：……」，我会帮你收进笔记。";
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply,
      capability: {
        key: "reading_notes",
        label: "读书笔记",
        title: `最近 ${recent.length} 条读书笔记`,
        blocks: recent.length > 0 ? [{ type: "cards", title: "读书随想", items: recent }] : [],
        choices: [
          { label: "看看书架", send: "看看我的书架和阅读进度" },
          { label: "聊聊正在读的书", send: "和我聊聊我正在读的书" },
        ],
      },
    });
  }

  const todayMins = Number(asObject(state.mins)[chinaDate()]) || 0;
  const readingText = books.length > 0
    ? books.slice(0, 8).map((title) => {
      const page = Number(progress[title]) || 0;
      const total = Number(totals[title]) || 0;
      return `《${title}》${page > 0 ? `第 ${page}${total > 0 ? ` / ${total}` : ""} 页` : ""}`;
    }).join("、")
    : "";
  const reply = books.length > 0 || want.length > 0 || done.length > 0
    ? [
      books.length > 0 ? `书架·在读 ${books.length} 本：${readingText}。` : "现在没有标记为在读的书。",
      want.length > 0 ? `想读 ${want.length} 本：${want.slice(0, 6).map((b) => `《${b}》`).join("、")}${want.length > 6 ? " 等" : ""}。` : "",
      done.length > 0 ? `已读完 ${done.length} 本：${done.slice(0, 5).map((b) => `《${b}》`).join("、")}${done.length > 5 ? " 等" : ""}。` : "",
      todayMins > 0 ? `今天已经读了 ${todayMins} 分钟。` : "",
      notes.length > 0 ? `读书笔记累计 ${notes.length} 条。` : "",
    ].filter(Boolean).join("\n")
    : "书架还是空的。可以告诉我你正在读哪本书、读到第几页，或者把想读的书名发我，我帮你排进书架。";
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply,
    capability: {
      key: "reading_shelf",
      label: "书架与进度",
      title: "我的书架",
      blocks: [
        books.length > 0 ? { type: "list", title: "在读", items: books.slice(0, 10).map((title) => {
          const page = Number(progress[title]) || 0;
          const total = Number(totals[title]) || 0;
          return `《${title}》${page > 0 ? ` · 第 ${page}${total > 0 ? ` / ${total}` : ""} 页` : ""}`;
        }) } : null,
        want.length > 0 ? { type: "list", title: "想读", items: want.slice(0, 12).map((b) => `《${b}》`) } : null,
        done.length > 0 ? { type: "list", title: "已读完", items: done.slice(0, 10).map((b) => `《${b}》`) } : null,
      ].filter(Boolean),
      choices: [
        { label: "看看读书笔记", send: "看看我最近的读书笔记" },
        { label: "聊聊正在读的书", send: "和我聊聊我正在读的书" },
      ],
    },
  });
}

function handleRunningCapability({ profile, buddyInfo, projectTaskInfo, text }) {
  const raw = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (!raw) return null;
  const asks = /(跑步记录|跑量|跑步数据|跑步情况|最近跑步|本周跑步|这周跑步|跑了多少|配速|跑步进度|训练记录)/.test(raw);
  if (!asks) return null;
  if (/(记录一下|记一下|记到|记进|录入|同步|帮我记|保存|我刚跑|今天跑完|跑了\s*\d)/.test(raw) && !/(看看|查看|多少|怎么样)/.test(raw)) return null;
  const state = asObject(profile?.state);
  const logs = (Array.isArray(state.logs) ? state.logs : [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => String(b.date || b.created_at || "").localeCompare(String(a.date || a.created_at || "")));
  const since = chinaDate(new Date(), -6);
  const week = logs.filter((log) => String(log.date || "").slice(0, 10) >= since);
  const weekKm = week.reduce((sum, log) => sum + (Number(log.distance_km) || 0), 0);
  const weekMin = week.reduce((sum, log) => sum + (Number(log.duration_min) || 0), 0);
  const latest = logs[0];
  const injuries = (Array.isArray(state.injuries) ? state.injuries : []).filter((item) => item && item.status !== "recovered");
  const reply = logs.length > 0
    ? [
      `近 7 天你跑了 ${week.length} 次，合计 ${Math.round(weekKm * 10) / 10} km${weekMin > 0 ? `、${weekMin} 分钟` : ""}。`,
      latest ? `最近一次是 ${String(latest.date || "").slice(0, 10) || "最近"}：${latest.title || "跑步"} ${latest.distance_km || "?"} km${latest.duration_min ? ` / ${latest.duration_min} 分钟` : ""}。` : "",
      injuries.length > 0 ? `还在跟踪的伤病：${injuries.slice(0, 3).map((item) => item.area || "未注明").join("、")}，训练时先保守一点。` : "",
      "累计记录 " + logs.length + " 次。",
    ].filter(Boolean).join("\n")
    : "跑步记录里还没有数据。跑完后说一句「记录一次跑步：5 公里，30 分钟」，我会帮你记进记录并算配速。";
  const recentCards = logs.slice(0, 5).map((log) => ({
    title: `${log.distance_km || "?"} km${log.date ? ` · ${String(log.date).slice(0, 10)}` : ""}`,
    subtitle: [log.duration_min ? `${log.duration_min} 分钟` : "", log.avg_hr ? `心率 ${log.avg_hr}` : ""].filter(Boolean).join(" · "),
    lines: [log.note || log.title || ""].filter(Boolean),
  }));
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply,
    capability: {
      key: "running_summary",
      label: "跑步记录",
      title: "最近的跑步记录",
      blocks: [
        { type: "list", title: "近 7 天", items: [`${week.length} 次`, `${Math.round(weekKm * 10) / 10} km`, ...(weekMin > 0 ? [`${weekMin} 分钟`] : [])] },
        recentCards.length > 0 ? { type: "cards", title: "最近跑步", items: recentCards } : null,
        injuries.length > 0 ? { type: "list", title: "在跟踪的伤病", items: injuries.slice(0, 3).map((item) => item.area || "未注明") } : null,
      ].filter(Boolean),
      choices: [
        { label: "接下来一周怎么练", send: "根据我最近的跑步记录，给我接下来一周的训练建议" },
      ],
    },
  });
}

async function handleStudyCapability({ userId, buddyId, profile, buddyInfo, projectTaskInfo, text }) {
  const raw = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (!raw) return null;
  const command = interpretStudyChatCommand({
    text: raw,
    state: asObject(profile?.state),
    today: chinaDate(),
    now: Date.now(),
    persona: profile?.persona || "gentle",
  });
  if (command) {
    const isTimer = String(command.kind || "").startsWith("timer");
    const saved = command.patch ? await saveBuddyStatePatch(userId, buddyId, command.patch) : false;
    if (command.patch && userId && !saved) {
      return buildResult({
        buddyInfo,
        projectTaskInfo,
        reply: "刚才没能把这次调整写进学习搭子，可以再发一次，或到学习计划页面手动调整。",
        capability: { key: isTimer ? "study_timer" : "study_plan", label: isTimer ? "番茄钟" : "学习计划", title: command.title || "学习搭子", blocks: [], choices: [] },
        receipt: { kind: command.kind, title: "操作没有保存成功", detail: "请再试一次", failed: true },
      });
    }
    const choices = (Array.isArray(command.choices) ? command.choices : [])
      .map((choice) => {
        const send = String(choice?.send || choice?.prompt || "").trim();
        return send ? { label: String(choice?.label || send).slice(0, 20), send } : null;
      })
      .filter(Boolean);
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: command.reply,
      capability: {
        key: isTimer ? "study_timer" : "study_plan",
        label: isTimer ? "番茄钟" : "学习计划",
        title: command.title || "学习搭子",
        blocks: Array.isArray(command.blocks) ? command.blocks : [],
        choices,
      },
      receipt: saved
        ? { kind: command.kind || "study_plan", title: command.title || "已更新学习计划", detail: cleanText(command.title, 40) }
        : null,
      updated: saved,
    });
  }
  const asks = /(学习进度|学习情况|学习周报|本周学习|这周学习|学了多久|学习数据|学习记录|打卡情况|学习怎么样)/.test(raw);
  if (!asks) return null;
  if (/(\d+\s*(分钟|小时|道题|页|个单词|节))/.test(raw) && /(今天|刚刚|已经|完成|学了|学完|记录)/.test(raw)) return null;
  if (/(调整|安排一下|重新排|下一步)/.test(raw)) return null; // 计划调整交给搭子聊天做个性化建议
  const state = asObject(profile?.state);
  const weekly = asObject(state.weekly);
  const answers = asObject(profile?.answers);
  const captures = (Array.isArray(state.captures) ? state.captures : []).filter((item) => item && (item.kind === "study_log" || item.topic || item.text));
  const recent = captures.slice(-5).reverse();
  const parts = [];
  if (answers.goal) parts.push(`目标：${answers.goal}${answers.task ? `，每天一起做「${answers.task}」` : ""}${answers.mins ? `（约 ${answers.mins}）` : ""}。`);
  if (weekly.done_count != null) parts.push(`本周学习打卡 ${weekly.done_count} 天${weekly.streak ? `，连续 ${weekly.streak} 天` : ""}。`);
  if (recent.length > 0) parts.push(`最近记录：${recent.map((item) => `${String(item.day || "").slice(5)} ${cleanText(item.topic || item.text, 28)}`).join("；")}。`);
  if (parts.length === 0) parts.push("还没有学习记录。今天学完后告诉我学了什么、多久，我会帮你记下来并更新进度。");
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: parts.join("\n"),
    capability: {
      key: "study_progress",
      label: "学习进度",
      title: "学习进度与最近记录",
      blocks: [
        weekly.done_count != null ? { type: "list", title: "本周打卡", items: [`已打卡 ${weekly.done_count} 天`, ...(weekly.streak ? [`连续 ${weekly.streak} 天`] : [])] } : null,
        recent.length > 0 ? { type: "cards", title: "最近学习", items: recent.map((item) => ({ title: cleanText(item.topic || item.text, 40) || "学习记录", subtitle: String(item.day || "").slice(0, 10), lines: [cleanText(item.data?.minutes ? `${item.data.minutes} 分钟` : item.text, 80)].filter(Boolean) })) } : null,
      ].filter(Boolean),
      choices: [
        { label: "和我一起拆今天的任务", send: "帮我把今天的学习任务拆成一个最小步骤" },
      ],
    },
  });
}

/* ---------- 旅行行程 ---------- */

const CN_NUM = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

export function parseTravelItineraryRequest(rawText, profile = null) {
  const raw = String(rawText || "").replace(/@\S+\s*/g, "").trim();
  if (!raw) return null;
  const wants = /(规划|安排|排一版|排一下|做个|生成).{0,8}(行程|旅行|旅游|攻略|路线)|(旅行|旅游|行程).{0,6}(规划|攻略|安排|路线)|(去|到).{0,12}(玩|旅游|旅行|度假|自由行)|(\d+|[一二两三四五六七八九十])\s*天.{0,4}(行程|旅行|旅游|游)/.test(raw);
  if (!wants) return null;
  if (/(加入|加到|添加|放进|打包|清单)/.test(raw) && !/(行程|攻略|规划)/.test(raw)) return null;
  const dayMatch = raw.match(/(\d+|[一二两三四五六七八九十])\s*(天|日)/);
  const daysRaw = dayMatch ? (CN_NUM[dayMatch[1]] || Number(dayMatch[1]) || 0) : 0;
  const days = Math.max(2, Math.min(9, daysRaw || 3));
  let dest = "";
  const destPatterns = [
    /(?:去|到|目的地[是为：:]?|想去|要去)\s*([一-龥A-Za-z·]{2,12}?)(?=\s*(?:\d|[一二两三四五六七八九十]+\s*天|旅行|旅游|玩|度假|自由行|，|,|。|的|$))/,
    /(?:规划|安排|排一版|排一下|排个|做个|生成)(?:一下|一版|一次|一趟|一个|个)?(?:去|到)?\s*([一-龥A-Za-z·]{2,10})(?:的)?\s*(?:行程|旅行|旅游|攻略|路线)/,
    /([一-龥]{2,10})\s*(?:\d|[一二两三四五六七八九十])+\s*天/,
  ];
  for (const re of destPatterns) {
    const match = raw.match(re);
    if (match?.[1] && !/^(旅行|旅游|行程|攻略|路线|一次|一趟|一下|一版|一个|重新|今天|明天|周末|帮我|给我|这个|那个)$/.test(match[1])) {
      dest = match[1];
      break;
    }
  }
  if (!dest) {
    const answerDest = String(profile?.answers?.dest || "").replace(/[\s·-]*\d+\s*(天|日)\s*$/, "").trim();
    if (answerDest) dest = answerDest.slice(0, 12);
  }
  const style = /(躺平|度假|轻松|放松|休闲)/.test(raw)
    ? "躺平度假"
    : /(暴走|打卡|特种兵|紧凑)/.test(raw)
      ? "暴走打卡"
      : /(人文|深度|历史|博物馆)/.test(raw)
        ? "深度人文"
        : /(亲子|孩子|带娃)/.test(raw)
          ? "亲子"
          : (String(profile?.answers?.style || "").trim() || "躺平度假");
  return { dest: cleanText(dest, 30), days, style };
}

function travelItineraryPrompt({ dest, days, style }) {
  return `为「${dest}」规划 ${days} 天弹性行程，旅行风格「${style}」。所有安排必须与「${dest}」严格匹配，不编造不存在的地点或营业信息；地理顺序合理、交通耗时真实、每天 2-3 个主要安排并留白，标注预约门槛，给雨天备选和人均预算。
只输出严格 JSON（不要 Markdown）：
{"summary":"整体节奏一句话（30字内）","area":"主要区域（15字内）","transport":"往返+当地交通（30字内）","stay":"住宿区域/类型（30字内）","budget":"人均预算区间（20字内）","highlights":["亮点1","亮点2","亮点3"],"booking":["预约/注意事项（最多3条）"],"days":[{"day":"D1","title":"当天主题（10字内）","area":"当天区域（10字内）","pace":"轻松|适中|充实","rain_backup":"下雨备选概述（20字内）","activities":[{"time":"09:30","name":"安排（12字内）","detail":"怎么去/玩多久（25字内）","type":"transport|sight|food|stay|rest"}],"food":"餐饮（20字内）","stay":"当晚住宿（20字内）","transport":"当天交通（25字内）","budget":"当天人均（20字内）","tip":"避坑/预约提示（30字内）"}]}`;
}

function normalizeTravelItinerary(data, { dest, days, style }) {
  const source = asObject(data);
  const dayList = Array.isArray(source.days) ? source.days.slice(0, days) : [];
  if (dayList.length === 0) return null;
  const normalizeActivities = (list) => (Array.isArray(list) ? list : [])
    .map((item, index) => {
      if (typeof item === "string") return { time: "", name: cleanText(item, 40), detail: "", type: "activity" };
      return {
        time: cleanText(item?.time, 10),
        name: cleanText(item?.name || item?.title, 40) || `安排 ${index + 1}`,
        detail: cleanText(item?.detail || item?.note, 80),
        type: cleanText(item?.type, 16) || "activity",
      };
    })
    .filter((item) => item.name);
  return {
    dest,
    style,
    summary: cleanText(source.summary, 120),
    area: cleanText(source.area, 60),
    transport: cleanText(source.transport, 120),
    stay: cleanText(source.stay, 120),
    budget: cleanText(source.budget, 80),
    highlights: (Array.isArray(source.highlights) ? source.highlights : []).map((item) => cleanText(item, 30)).filter(Boolean).slice(0, 4),
    booking: (Array.isArray(source.booking) ? source.booking : []).map((item) => cleanText(item, 60)).filter(Boolean).slice(0, 4),
    days: dayList.map((day, index) => ({
      day: cleanText(day?.day, 10) || `D${index + 1}`,
      title: cleanText(day?.title, 40) || `第 ${index + 1} 天`,
      area: cleanText(day?.area, 30),
      pace: cleanText(day?.pace, 10),
      rain_backup: cleanText(day?.rain_backup, 80),
      activities: normalizeActivities(day?.activities),
      food: cleanText(day?.food, 80),
      stay: cleanText(day?.stay, 80),
      transport: cleanText(day?.transport, 80),
      budget: cleanText(day?.budget, 40),
      tip: cleanText(day?.tip, 120),
    })),
    generated_at: new Date().toISOString(),
  };
}

async function handleTravelCapability({ userId, buddyId, profile, buddyInfo, projectTaskInfo, text }) {
  const parsed = parseTravelItineraryRequest(text, profile);
  if (!parsed) return null;
  if (!parsed.dest) {
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: "想去哪里、玩几天、偏什么风格？比如「帮我规划一次去杭州的 3 天旅行，轻松一点」，我就能把每天的安排排出来。",
      capability: {
        key: "travel_itinerary_need_dest",
        label: "规划行程",
        title: "还差目的地",
        blocks: [{ type: "list", title: "告诉我三件事", items: ["目的地", "大概几天", "旅行风格（轻松 / 暴走打卡 / 深度人文 / 亲子）"] }],
        choices: [],
      },
    });
  }
  let itinerary = null;
  try {
    const data = await invokeKimiText({
      systemPrompt: "你是资深自由行定制师，行程必须能直接执行：地理顺序合理、交通耗时真实、每天 2-3 个主要安排并留白、标注预约门槛、给雨天备选和人均预算；不编造不存在的地点或营业信息。只输出严格 JSON。",
      prompt: travelItineraryPrompt(parsed),
      responseJsonSchema: true,
      maxTokens: 4200,
      fetchTimeout: 48000,
    });
    itinerary = normalizeTravelItinerary(data, parsed);
  } catch (error) {
    console.warn("[companion/capabilities] 旅行行程生成降级:", error?.message || error);
  }
  if (!itinerary) {
    // 生成失败时交回普通搭子聊天，由模型用自然语言直接给一版。
    return null;
  }
  const blocks = [
    {
      type: "list",
      title: "行程概览",
      items: [
        itinerary.summary,
        itinerary.area ? `主要区域：${itinerary.area}` : "",
        itinerary.transport ? `交通：${itinerary.transport}` : "",
        itinerary.stay ? `住宿：${itinerary.stay}` : "",
        itinerary.budget ? `人均预算：${itinerary.budget}` : "",
      ].filter(Boolean),
    },
    {
      type: "cards",
      title: `每日安排 · ${itinerary.days.length} 天`,
      items: itinerary.days.map((day) => ({
        title: `${day.day} · ${day.title}`,
        subtitle: [day.area, day.pace].filter(Boolean).join(" · "),
        lines: [
          ...day.activities.slice(0, 4).map((act) => `${act.time ? `${act.time} ` : ""}${act.name}${act.detail ? `：${act.detail}` : ""}`),
          day.food ? `吃：${day.food}` : "",
          day.stay ? `住：${day.stay}` : "",
          day.tip ? `提示：${day.tip}` : "",
          day.rain_backup ? `雨天备选：${day.rain_backup}` : "",
        ].filter(Boolean),
      })),
    },
    itinerary.booking.length > 0 ? { type: "list", title: "需要提前预约 / 注意", items: itinerary.booking } : null,
    itinerary.highlights.length > 0 ? { type: "list", title: "亮点", items: itinerary.highlights } : null,
  ].filter(Boolean);
  const saved = await saveBuddyStatePatch(userId, buddyId, { itinerary });
  const reply = [
    `给你排了一版「${itinerary.dest}」${itinerary.days.length} 天 · ${itinerary.style}的行程：${itinerary.summary || "每天 2-3 个主要安排，留出休息时间。"}`,
    `整体住在${itinerary.stay || "交通方便的区域"}，${itinerary.transport || "当地以公共交通和打车结合"}，${itinerary.budget ? `人均预算${itinerary.budget}` : "预算按实际预订为准"}。`,
    itinerary.booking.length > 0 ? `需要提前留意：${itinerary.booking.slice(0, 3).join("；")}。` : "",
    "想调整某一天、遇到下雨或想省预算，直接跟我说就行。",
  ].filter(Boolean).join("\n\n");
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply,
    capability: {
      key: "travel_itinerary",
      label: "规划行程",
      title: `${itinerary.dest} · ${itinerary.days.length} 天`,
      blocks,
      choices: [
        { label: "行程改轻松一点", send: "把行程改轻松一点，每天少排一个安排，多留休息时间" },
        { label: "推荐当地灵感", send: `推荐一些去${itinerary.dest}值得体验的地方` },
      ],
    },
    receipt: saved ? { kind: "travel_itinerary_saved", title: "已保存到旅行行程", detail: `${itinerary.dest} · ${itinerary.days.length} 天` } : null,
    updated: saved,
  });
}

/* ---------- 教陪：作业检查 / 答疑 ---------- */

function findImageUrl(attachments = []) {
  const list = Array.isArray(attachments) ? attachments : [];
  const image = list.find((att) => String(att?.type || att?.file_type || "").startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(String(att?.name || att?.file_name || "")));
  return image?.url || image?.file_url || "";
}

async function handleTutorCapability({ profile, text, attachments, attachmentText, buddyInfo, projectTaskInfo }) {
  const raw = String(text || "").replace(/@\S+\s*/g, "").trim();
  const imageUrl = findImageUrl(attachments);
  const grade = String(profile?.answers?.grade || "三年级").trim() || "三年级";
  const subjectMatch = raw.match(/(语文|数学|英语|科学|道法|物理|化学)/);
  const subject = subjectMatch?.[1] || "";
  const wantsCheck = /(检查|批改|作业.*(对|错|检查|看看|写完)|帮我看看.*作业)/.test(raw);
  const wantsAsk = /(这道题|这题|怎么做|怎么写|不会做|不会写|讲讲|讲一下|讲一讲|答疑|求解|算式|答案是什么|帮我讲)/.test(raw);
  if (wantsCheck && (imageUrl || attachmentText)) {
    const report = await runTutorCheck({
      grade,
      subject,
      assignment: cleanText(raw, 60),
      text: attachmentText,
      imageUrl,
    });
    const issues = Array.isArray(report.issues) ? report.issues : [];
    const reply = [
      report.summary,
      report.total_count ? `这次共识别 ${report.total_count} 题，${report.correct_count ?? "?"} 题正确${report.wrong_count ? `，${report.wrong_count} 题需要再看` : ""}。` : "",
      issues.length > 0 ? `最需要先讲的是：${issues.slice(0, 3).map((item) => `${item.index ? `第 ${item.index} 题` : "有一题"}：${item.detail || item.hint}`).join("；")}。` : "",
      report.encouragement ? cleanText(report.encouragement, 160) : "",
      report.next_practice ? `下一步可以练：${cleanText(report.next_practice, 100)}` : "",
    ].filter(Boolean).join("\n");
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply,
      capability: {
        key: "tutor_homework_check",
        label: "作业检查",
        title: report.total_count ? `检查了 ${report.total_count} 题` : "作业检查结果",
        blocks: [
          issues.length > 0 ? {
            type: "cards",
            title: "需要看的题",
            items: issues.map((item) => ({
              title: `${item.index ? `第 ${item.index} 题` : "错题"}${item.type ? ` · ${item.type}` : ""}`,
              lines: [item.detail, item.correction ? `修改建议：${item.correction}` : "", item.hint ? `提示：${item.hint}` : ""].filter(Boolean),
            })),
          } : null,
          report.next_practice ? { type: "list", title: "下一步练习", items: [report.next_practice] } : null,
          report.disclaimer ? { type: "note", text: cleanText(report.disclaimer, 240) } : null,
        ].filter(Boolean),
        choices: [
          { label: "把错题讲一遍", send: "帮我把刚才检查出来的错题讲一遍，先给提示" },
        ],
      },
    });
  }
  if ((wantsAsk || imageUrl) && (imageUrl || attachmentText || /(?:题|算式|怎么做|不会)/.test(raw))) {
    const answer = await runTutorAsk({
      grade,
      subject,
      question: cleanText(raw, 1000) || "请根据附件里的题目讲一讲",
      text: attachmentText,
      imageUrl,
    });
    const steps = Array.isArray(answer.steps) ? answer.steps : [];
    const reply = [
      `${answer.title}。${cleanText(answer.answer, 500)}`,
      steps.length > 0 ? `思路：${steps.slice(0, 5).map((step, index) => `${index + 1}. ${step}`).join(" ")}` : "",
      answer.life_example ? `生活里的例子：${cleanText(answer.life_example, 180)}` : "",
      answer.parent_prompt ? `给家长：${cleanText(answer.parent_prompt, 140)}` : "",
    ].filter(Boolean).join("\n\n");
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply,
      capability: {
        key: "tutor_qa",
        label: "答疑",
        title: answer.title || "题目讲解",
        blocks: [
          steps.length > 0 ? { type: "list", title: "分步思路", items: steps } : null,
          answer.life_example ? { type: "list", title: "生活里的例子", items: [cleanText(answer.life_example, 260)] } : null,
          answer.world_rule ? { type: "list", title: "背后的现实规则", items: [cleanText(answer.world_rule, 260)] } : null,
          answer.extension ? { type: "list", title: "可以继续想", items: [cleanText(answer.extension, 220)] } : null,
          answer.disclaimer ? { type: "note", text: cleanText(answer.disclaimer, 240) } : null,
        ].filter(Boolean),
        choices: [],
      },
    });
  }
  return null;
}

/* ---------- 自定义搭子：清单 / 笔记 / 数值追踪 的对话指令 ---------- */

export function extractListItemsForModule(rawText) {
  const text = String(rawText || "").trim();
  let chunk = "";
  const patterns = [
    /(?:把|将)\s*(.+?)\s*(?:加入|加到|放进|放到|添加到?|添加到?清单|加到|记到|写进|记进|存到|放到)/,
    /(?:清单|「[^」]+」|“[^”]+”)\s*(?:里|上)?\s*(?:加上|加进|添加|加入|增加|补充|记上)[：:，,\s]*(.+)$/,
    /(?:加入|加到|添加|加上|放进|放到)\s*(.+)$/,
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match?.[1]) { chunk = match[1]; break; }
  }
  if (!chunk) return [];
  chunk = chunk.replace(/(?:到|进|入)?\s*(?:我的|这个)?\s*(?:[「“][^」”]+[」”])?\s*(?:清单|列表)(?:里|上)?$/g, "");
  return [...new Set(chunk
    .split(/(?:、|，|,|；|;|和|以及|还有|\n)/)
    .map((item) => item.replace(/^[：:，,\s]+|[。！!\s]+$/g, "").replace(/^清单(?:里|上)?/, "").trim())
    .filter((item) => item.length >= 1 && item.length <= 40))].slice(0, 15);
}

export function applyCustomModuleCommand({ customBuddy, profile, text }) {
  const raw = String(text || "").replace(/@\S+\s*/g, "").trim();
  if (!raw) return null;
  const state = asObject(profile?.state);
  const moduleData = asObject(state.module_data);
  const modules = (Array.isArray(customBuddy?.modules) ? customBuddy.modules : []).filter((module) => module && module.id);
  if (modules.length === 0) return null;
  const pickModule = (type, labelHints = []) => {
    const candidates = modules.filter((module) => module.type === type);
    if (candidates.length === 0) return null;
    for (const module of candidates) {
      const labels = [module.label, module.metric, ...labelHints].filter(Boolean).map((label) => String(label).replace(/清单|记录|笔记/g, "").trim()).filter((label) => label.length >= 1);
      if (labels.some((label) => raw.includes(label))) return module;
    }
    return candidates.length === 1 ? candidates[0] : null;
  };

  // 清单：把 X 加入 <清单>
  if (/(加入|加到|添加|加上|放进|放到|写进).*(清单|列表)?|清单.*(加上|加进|添加|加入|增加)/.test(raw)) {
    const module = pickModule("checklist");
    if (module) {
      const items = extractListItemsForModule(raw);
      if (items.length > 0) {
        const data = asObject(moduleData[module.id]);
        const seeded = !Array.isArray(data.items) && Array.isArray(module.items)
          ? module.items.map((text, index) => ({ id: `seed_${index}`, text: String(text || "").slice(0, 60), done: false }))
          : [];
        const current = Array.isArray(data.items) ? data.items : seeded;
        const existing = new Set(current.map((item) => cleanText(item?.text, 60)));
        const added = [];
        for (const item of items) {
          if (existing.has(item)) continue;
          existing.add(item);
          added.push(item);
        }
        if (added.length > 0) {
          const next = [...current, ...added.map((text, index) => ({ id: uid(`item${index}`), text, done: false }))].slice(0, 120);
          const label = cleanText(module.label, 20) || "清单";
          return {
            patch: { module_data: { [module.id]: { ...data, items: next } } },
            reply: `好，已经把「${added.join("」「")}」加进「${label}」了。`,
            receipt: { kind: "custom_checklist_add", title: `已加入${label}`, detail: added.slice(0, 5).join("、") },
            capability: {
              key: "custom_checklist_add",
              label: "清单",
              title: label,
              blocks: [{ type: "list", title: `「${label}」新增`, items: added }],
              choices: [],
            },
          };
        }
        return {
          reply: `这些条目已经在「${cleanText(module.label, 20) || "清单"}」里了，不用重复添加。`,
          capability: {
            key: "custom_checklist_add",
            label: "清单",
            title: cleanText(module.label, 20) || "清单",
            blocks: [{ type: "list", title: "新增", items: [] }],
            choices: [],
          },
        };
      }
    }
  }

  // 数值追踪：记录 <模块> 数值
  if (/(记录|记一下|记一笔|记到|录入|添加|打卡|更新)/.test(raw)) {
    const module = pickModule("tracker");
    if (module) {
      const label = cleanText(module.label || module.metric, 20);
      const numberMatch = raw.match(/(-?\d+(?:\.\d+)?)/);
      if (numberMatch) {
        const value = Number(numberMatch[1]);
        if (Number.isFinite(value)) {
          const data = asObject(moduleData[module.id]);
          const entries = Array.isArray(data.entries) ? data.entries : [];
          const note = cleanText(raw.replace(numberMatch[0], " ").replace(/记录|记一下|记一笔|记到|录入|添加|更新|「|」|：|:/g, " "), 80);
          const entry = { id: uid("entry"), value, note, created_at: new Date().toISOString() };
          const next = [...entries, entry].slice(-200);
          return {
            patch: { module_data: { [module.id]: { ...data, entries: next } } },
            reply: `已记进「${label}」：${value}${module.unit ? ` ${module.unit}` : ""}${note ? `（${note}）` : ""}。`,
            receipt: { kind: "custom_tracker_add", title: `已记入${label}`, detail: `${value}${module.unit ? ` ${module.unit}` : ""}` },
            capability: {
              key: "custom_tracker_add",
              label,
              title: label,
              blocks: [{ type: "cards", title: `最近${label}`, items: [...next].reverse().slice(0, 5).map((item) => ({ title: `${item.value}${module.unit ? ` ${module.unit}` : ""}`, subtitle: String(item.created_at || "").slice(0, 10), lines: [item.note || ""].filter(Boolean) })) }],
              choices: [],
            },
          };
        }
      }
    }
  }

  // 笔记：记一条 <笔记>：内容
  if (/(记一条|记一下|记下|记录|写下|存一条|存进|记进|记到)/.test(raw)) {
    const module = pickModule("notes");
    if (module) {
      let content = "";
      const colon = raw.match(/[：:]\s*(.+)$/);
      if (colon?.[1]) content = colon[1].trim();
      if (!content) {
        content = raw
          .replace(/^(请|麻烦)?(帮我)?/g, "")
          .replace(new RegExp(`(记一条|记一下|记下|记录|写下|存一条|存进|记进|记到)?\\s*[「“]?${String(module.label || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[」”]?\\s*(里|上)?`, "g"), "")
          .replace(/^(记一条|记一下|记下|记录|写下|存一条|存进|记进|记到)\s*/g, "")
          .trim();
      }
      content = cleanText(content, 500);
      if (content.length >= 2) {
        const data = asObject(moduleData[module.id]);
        const entries = Array.isArray(data.entries) ? data.entries : [];
        const entry = { id: uid("note"), text: content, created_at: new Date().toISOString() };
        const next = [...entries, entry].slice(-200);
        const label = cleanText(module.label, 20) || "笔记";
        return {
          patch: { module_data: { [module.id]: { ...data, entries: next } } },
          reply: `已经记进「${label}」了：${content.length > 80 ? `${content.slice(0, 80)}…` : content}`,
          receipt: { kind: "custom_notes_add", title: `已记入${label}`, detail: content.slice(0, 40) },
          capability: {
            key: "custom_notes_add",
            label,
            title: label,
            blocks: [{ type: "list", title: `「${label}」最近记录`, items: [...next].reverse().slice(0, 4).map((item) => String(item.text || "").slice(0, 120)) }],
            choices: [],
          },
        };
      }
    }
  }
  return null;
}

async function handleCustomCapability({ userId, buddyId, customBuddy, profile, text, buddyInfo, projectTaskInfo }) {
  const applied = applyCustomModuleCommand({ customBuddy, profile, text });
  if (!applied) return null;
  const saved = applied.patch ? await saveBuddyStatePatch(userId, buddyId, applied.patch) : false;
  if (applied.patch && userId && !saved) {
    return buildResult({
      buddyInfo,
      projectTaskInfo,
      reply: "刚才没能把这条记录写进搭子空间，可以再发一次，或到搭子空间里手动补一下。",
      capability: applied.capability,
      receipt: { ...(applied.receipt || {}), title: "写入没有成功", detail: "请再试一次", failed: true },
    });
  }
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: applied.reply,
    capability: applied.capability,
    receipt: saved ? applied.receipt : null,
    updated: saved,
  });
}

/* ---------- 能力总览（用户问“你能做什么”） ---------- */

function capabilityOverviewResult({ buddyId, customBuddy, profile, buddyInfo, projectTaskInfo, text }) {
  const raw = String(text || "");
  if (!/(你能做什么|你会什么|有什么能力|能帮我做什么|怎么用你|有哪些功能|能力清单|可以调用.*能力)/.test(raw)) return null;
  const name = buddyInfo?.name || "这颗搭子";
  const meta = buildCompanionCapabilitiesForBuddy({ id: buddyId, custom: customBuddy, profile, name });
  const list = meta.capabilities;
  if (list.length === 0) return null;
  const lines = list.map((item) => `· ${item.label}：${item.description}`).join("\n");
  return buildResult({
    buddyInfo,
    projectTaskInfo,
    reply: `我在主对话里可以直接帮你做这些：\n${lines}\n\n直接说想用哪一项，或者点下面的按钮开始。`,
    capability: {
      key: "capability_overview",
      label: "能力清单",
      title: `${name}能做的事`,
      blocks: [{
        type: "list",
        title: "可调用能力",
        items: list.map((item) => `${item.label}：${item.description}`),
      }],
      choices: list.filter((item) => item.mode === "send").slice(0, 6).map((item) => ({ label: item.label, send: item.prompt })),
    },
  });
}

/* ---------- 总入口 ---------- */

export async function runCompanionCapabilitySkill({
  userId = null,
  buddyId = "",
  customBuddy = null,
  profile = null,
  text = "",
  attachments = [],
  attachmentText = "",
  history = [],
  buddySession = null,
  buddyInfo = null,
  projectTaskInfo = null,
} = {}) {
  if (!buddyId || !profile) return null;
  const name = buddyInfo?.name || customBuddy?.name || BUILTIN_NAMES[buddyId] || "搭子";
  const resolvedBuddyInfo = buddyInfo || { id: buddyId, name, custom: Boolean(customBuddy), tint: Array.isArray(customBuddy?.tint) ? customBuddy.tint : null };
  const kind = detectCompanionBuddyKind({ id: buddyId, custom: customBuddy, profile, name });
  const raw = String(text || "").replace(/@\S+\s*/g, " ").replace(/\s+/g, " ").trim();

  try {
    // 正在进行的对话式心理测试优先续接，不受“必须出现测试关键词”限制。
    if (kind === "psychology" && buddySession?.kind === PSYCHOLOGY_TEST_SESSION_KIND) {
      return await handlePsychologyCapability({ userId, buddyId, text, buddySession, buddyInfo: resolvedBuddyInfo, projectTaskInfo });
    }

    if (raw) {
      const overview = capabilityOverviewResult({
        buddyId, customBuddy, profile, buddyInfo: resolvedBuddyInfo, projectTaskInfo, text: raw,
      });
      if (overview) return overview;
    }

    if (kind === "tarot") {
      return await handleTarotCapability({ userId, buddyId, text: raw, history, buddyInfo: resolvedBuddyInfo, projectTaskInfo });
    }
    if (kind === "psychology") {
      return await handlePsychologyCapability({ userId, buddyId, text: raw, buddySession, buddyInfo: resolvedBuddyInfo, projectTaskInfo });
    }
    if (kind === "destiny") {
      return await handleDestinyCapability({ userId, buddyId, text: raw, profile, buddyInfo: resolvedBuddyInfo, projectTaskInfo });
    }
    if (kind === "reading") {
      return await handleReadingCapability({ userId, buddyId, profile, buddyInfo: resolvedBuddyInfo, projectTaskInfo, text: raw });
    }
    if (kind === "running") {
      return handleRunningCapability({ profile, buddyInfo: resolvedBuddyInfo, projectTaskInfo, text: raw });
    }
    if (kind === "study") {
      return await handleStudyCapability({ userId, buddyId, profile, buddyInfo: resolvedBuddyInfo, projectTaskInfo, text: raw });
    }
    if (kind === "travel") {
      return await handleTravelCapability({ userId, buddyId, profile, buddyInfo: resolvedBuddyInfo, projectTaskInfo, text: raw });
    }
    if (kind === "tutor") {
      return await handleTutorCapability({ profile, text: raw, attachments, attachmentText, buddyInfo: resolvedBuddyInfo, projectTaskInfo });
    }
    if (kind === "custom") {
      return await handleCustomCapability({ userId, buddyId, customBuddy, profile, text: raw, buddyInfo: resolvedBuddyInfo, projectTaskInfo });
    }
    return null;
  } catch (error) {
    console.warn(`[companion/capabilities] ${kind} 能力执行失败:`, error?.message || error);
    return null;
  }
}
