import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { chinaDate } from "../lib/chinaTime.js";
import { looksLikeParentingBuddy, summarizeParentingState } from "./parentingGuidance.js";
import { summarizeFamilyHealthState } from "./familyHealth.js";

// 搭子空间里的 Agent 要能像用户一样看到这颗搭子的全部数据，
// 并能在用户明确要求时，把讨论/附件里的内容写回其它功能模块。
// 这里集中维护：模块数据快照（注入提示词）+ 跨模块动作白名单（写回状态）。
// 新增搭子能力时，在 ALLOWED_ACTIONS / buildBuddyActionSpec / applyAction 三处登记即可。

const BUDDY_NAMES = {
  study: "学习搭子",
  travel: "旅游搭子",
  reading: "读书搭子",
  morning: "早起搭子",
  running: "跑步搭子",
  tutor: "教陪搭子",
};

const MAX_CONTEXT_CHARS = 2400;
const MAX_LIST = 100;
const MAX_ACTIONS = 4;
const CAPTURE_KIND = {
  study: "study_log",
  travel: "travel_note",
  reading: "reading_log",
  morning: "wake_log",
  running: "daily_note",
  tutor: "tutor_log",
};
const ALLOWED_ACTIONS = {
  reading: ["reading_update_progress", "reading_add_books", "reading_add_note", "buddy_add_capture"],
  travel: ["travel_add_checklist_items", "buddy_add_capture"],
  running: ["running_log_run", "buddy_add_capture"],
  study: ["buddy_add_capture"],
  morning: ["buddy_add_capture"],
  tutor: ["buddy_add_capture"],
};

const ADD_INTENT_RE = /(加|放|添加|加入|放进|放到|放到|加到|同步|记录|记一下|记下|记进|记到|记在|记入|登记|存进|存到|存入|收录|整理|排进|排在|更新|上架|录入|收进|放进)/;
const MODULE_WORD_RE = {
  reading_update_progress: /(在读|正在读|在看|看到|读到|页|进度|书架)/,
  reading_add_books: /(书架|想读|书单|书目)/,
  reading_add_note: /(笔记|书页|页面|图片|照片|截图|摘录)/,
  travel_add_checklist_items: /(清单|行李|打包)/,
  running_log_run: /(跑步|跑量|公里|km|配速|记录)/i,
  buddy_add_capture: /(记录|记一下|记下|记进|存进|日常|模块)/,
  parenting_add_growth_record: /(成长|身高|体重|曲线|发育)/,
  parenting_add_archive_entry: /(成长|档案|记录|瞬间)/,
};

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function cleanText(value, max = 200) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1800) {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

function cleanBook(value) {
  return String(value ?? "").replace(/[《》]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
}

function safeAttachmentUrl(value) {
  const url = String(value || "").trim().slice(0, 500);
  if (/^\/uploads\/[A-Za-z0-9._-]+$/.test(url) || /^https?:\/\//i.test(url)) return url;
  return "";
}

export function cleanBookTitle(value) {
  return cleanBook(value);
}

/**
 * 书架里「在读」的书可以有多本：优先读取显式的 shelf_reading；
 * 旧数据没有 shelf_reading 时，从 current_book 与 reading_progress 推导，
 * 并且不把已读完的书重新算进在读。
 */
export function readingInProgressBooks(state) {
  const source = asObject(state);
  const done = new Set(
    (Array.isArray(source.shelf_done) ? source.shelf_done : [])
      .map((item) => cleanBook(item?.title || item))
      .filter(Boolean)
  );
  const list = [];
  const add = (value) => {
    const title = cleanBook(value);
    if (!title || done.has(title) || list.includes(title)) return;
    list.push(title);
  };
  if (Array.isArray(source.shelf_reading)) {
    source.shelf_reading.forEach(add);
  } else {
    add(source.current_book);
    Object.keys(asObject(source.reading_progress)).forEach(add);
  }
  add(source.current_book);
  return list;
}

/** 从用户输入或书页识别文字里抽取书名（优先书名号）。 */
export function extractBookTitle(...texts) {
  for (const raw of texts) {
    const text = String(raw || "");
    if (!text) continue;
    const quoted = text.match(/《([^》]{1,40})》/);
    if (quoted?.[1]) {
      const book = cleanBook(quoted[1]);
      if (book) return book;
    }
  }
  return "";
}

/** 把书页图片识别出的文字整理成一条「存入读书笔记」动作；没有可用文字返回 null。 */
export function readingPageNoteAction({ extractedText = "", book = "", imageUrl = "", attachmentName = "" } = {}) {
  const text = cleanMultiline(String(extractedText || "").replace(/^【[^】]{1,120}】\s*/, ""), 1800);
  if (!text) return null;
  const url = safeAttachmentUrl(imageUrl);
  const name = cleanText(attachmentName, 120);
  return {
    type: "reading_add_note",
    text,
    quote: "",
    book: cleanBook(book),
    ...(url ? { image_url: url } : {}),
    ...(name ? { attachment_name: name } : {}),
    source: url ? "page_image" : "chat",
  };
}

function toNumber(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.min(max, Math.max(min, number));
}

function todayKeyBJ() {
  return chinaDate();
}

function extraOf(pref) {
  const metadata = pref?.metadata;
  return asObject(metadata?._extraFields);
}

function profileOf(extra, buddyId) {
  const profiles = asObject(extra.buddy_profiles);
  return profiles[buddyId] && typeof profiles[buddyId] === "object" ? profiles[buddyId] : null;
}

function captureRecords(state) {
  return Array.isArray(state.captures) ? state.captures : [];
}

function resolveBuddy(buddyId, parenting = false) {
  const custom = buddyId && String(buddyId).startsWith("custom_");
  const actions = [...(ALLOWED_ACTIONS[buddyId] || ["buddy_add_capture"])];
  if (parenting) actions.push("parenting_add_growth_record", "parenting_add_archive_entry");
  return { isCustom: custom, actions: [...new Set(actions)] };
}

/** 命理搭子的问事记录摘要：让协同 Agent 能在成员要求时把最近一次推演重点带到聊天里。 */
export function summarizeDestinyState(state) {
  const destiny = asObject(state?.destiny);
  const history = (Array.isArray(destiny.history) ? destiny.history : []).filter(Boolean);
  if (history.length === 0) return "";
  const latest = history[0];
  const recent = history.slice(0, 3).map((entry) => {
    const when = cleanText(entry.target_date || entry.at, 10);
    const method = cleanText(entry.method_label || entry.method, 12);
    const question = cleanText(entry.question, 40);
    const conclusion = cleanText(entry.title || entry.summary, 50);
    return [when, method, question ? `问「${question}」` : "", conclusion ? `→ ${conclusion}` : ""].filter(Boolean).join(" ");
  });
  const dimensions = Array.isArray(latest.dimensions)
    ? latest.dimensions.map((item) => cleanText(item, 16)).filter(Boolean).slice(0, 6)
    : [];
  const detail = [
    latest.question ? `问题「${cleanText(latest.question, 60)}」` : "",
    latest.title ? `结论「${cleanText(latest.title, 40)}」` : "",
    latest.summary ? `要点「${cleanText(latest.summary, 180)}」` : "",
    dimensions.length > 0 ? `关注维度：${dimensions.join("、")}` : "",
  ].filter(Boolean).join("；");
  return [
    `命理问事记录：共 ${history.length} 条`,
    `最近问事：${recent.join("；")}`,
    detail ? `最近一次问事详情：${detail}` : "",
  ].filter(Boolean).join("\n");
}

/* ---------- 模块数据快照：让 Agent 看到搭子的全部数据 ---------- */

/**
 * 把一颗搭子的领域档案、各模块状态、日常记录、相关约定与沉淀压成一段提示词上下文。
 * 只读；任何异常都返回空字符串，不影响协同主流程。
 */
export async function loadBuddyModuleContext(userId, buddyId) {
  if (!userId || !buddyId) return "";
  try {
    const pref = await prisma.userPreference.findUnique({ where: { userId } });
    const extra = extraOf(pref);
    const profile = profileOf(extra, buddyId);
    if (!profile) return "";

    const customBuddy = asObject(asObject(extra.custom_buddies)[buddyId]);
    const name = cleanText(customBuddy.name || BUDDY_NAMES[buddyId] || "搭子", 20);
    const answers = asObject(profile.answers);
    const state = asObject(profile.state);
    const today = todayKeyBJ();
    const lines = [];

    const answerBits = Object.values(answers).map((value) => cleanText(value, 30)).filter(Boolean).slice(0, 8);
    lines.push(`这颗搭子：${name}${answerBits.length ? `（领域档案：${answerBits.join("；")}）` : ""}`);

    if (buddyId === "reading") {
      const current = cleanBook(state.current_book || answers.book);
      if (current) lines.push(`正在读：《${current}》`);
      const progressMap = asObject(state.reading_progress);
      const totalsMap = asObject(state.reading_totals);
      const readingBooks = readingInProgressBooks(state);
      if (readingBooks.length > 0) {
        const readingParts = readingBooks.slice(0, 8).map((title) => {
          const page = Math.max(0, Number(progressMap[title]) || 0);
          const total = Math.max(0, Number(totalsMap[title]) || 0);
          return page > 0
            ? `《${title}》第 ${page}${total > 0 ? ` / ${total}` : ""} 页`
            : `《${title}》`;
        });
        lines.push(`书架·在读（${readingBooks.length} 本）：${readingParts.join("、")}${readingBooks.length > 8 ? "…" : ""}`);
      }
      const want = (Array.isArray(state.shelf_want) ? state.shelf_want : []).map(cleanBook).filter(Boolean);
      if (want.length > 0) {
        lines.push(`书架·想读（${want.length} 本）：${want.slice(0, 20).map((book) => `《${book}》`).join("、")}${want.length > 20 ? "…" : ""}`);
      }
      const done = (Array.isArray(state.shelf_done) ? state.shelf_done : [])
        .map((item) => cleanBook(item?.title || item))
        .filter(Boolean);
      if (done.length > 0) lines.push(`书架·读完：${done.slice(0, 12).map((book) => `《${book}》`).join("、")}`);
      const todayMins = Number(state.mins?.[today]) || 0;
      if (todayMins > 0) lines.push(`今日已读 ${todayMins} 分钟`);
      const notes = (Array.isArray(state.notes) ? state.notes : [])
        .filter((note) => note && (note.text || note.quote))
        .slice(-4)
        .map((note) => `《${cleanBook(note.book) || "在读"}》${cleanText(note.text || note.quote, 36)}`);
      if (notes.length > 0) lines.push(`最近读书笔记：${notes.join("；")}`);
    }

    if (buddyId === "travel") {
      const itinerary = asObject(state.itinerary);
      const dest = cleanText(itinerary.dest || answers.dest, 30);
      if (dest) lines.push(`目的地：${dest}`);
      if (itinerary.summary) lines.push(`行程概要：${cleanText(itinerary.summary, 120)}`);
      const checklist = (Array.isArray(state.checklist_extra) ? state.checklist_extra : []).map((item) => cleanText(item, 40)).filter(Boolean);
      if (checklist.length > 0) lines.push(`行前清单（追加项）：${checklist.slice(0, 20).join("、")}`);
      const ideas = (Array.isArray(state.inspiration?.ideas) ? state.inspiration.ideas : [])
        .map((idea) => cleanText(idea?.name, 30))
        .filter(Boolean);
      if (ideas.length > 0) lines.push(`当地灵感：${ideas.slice(0, 10).join("、")}`);
    }

    if (buddyId === "running") {
      const logs = (Array.isArray(state.logs) ? state.logs : []).slice(0, 5);
      if (logs.length > 0) {
        lines.push(
          `最近跑步记录：${logs
            .map((log) => `${cleanText(log.date || log.created_at, 10)} ${Number(log.distance_km) || 0} km/${Number(log.duration_min) || 0} 分钟${log.note ? `（${cleanText(log.note, 20)}）` : ""}`)
            .join("；")}`
        );
      }
      const injuries = (Array.isArray(state.injuries) ? state.injuries : [])
        .filter((item) => item?.status !== "recovered")
        .map((item) => cleanText(item.area, 20))
        .filter(Boolean);
      if (injuries.length > 0) lines.push(`在跟踪的伤病：${injuries.slice(0, 3).join("、")}`);
      const body = (Array.isArray(state.body) ? [...state.body] : [])
        .sort((a, b) => String(b?.date || "").localeCompare(String(a?.date || "")))[0];
      if (body) lines.push(`最近身体状态：睡眠 ${body.sleep_h || "?"} 小时，疲劳 ${body.fatigue || "?"}/5`);
      const shoes = Array.isArray(state.gear?.shoes) ? state.gear.shoes : [];
      const defaultShoe = shoes.find((shoe) => shoe.id === state.gear?.default_shoe_id) || shoes[0];
      if (defaultShoe) lines.push(`默认跑鞋 ${cleanText(defaultShoe.name, 20) || "未命名"} 已跑 ${Math.round(Number(defaultShoe.km) || 0)} km`);
      if (state.last_feedback?.text) lines.push(`最近一次反馈：${cleanText(state.last_feedback.text, 120)}`);
    }

    if (buddyId === "study" && state.weekly && typeof state.weekly === "object") {
      const weekly = state.weekly;
      if (weekly.done_count != null) {
        lines.push(`本周学习打卡 ${weekly.done_count} 天${weekly.streak ? `，连续 ${weekly.streak} 天` : ""}`);
      }
    }

    // 育儿搭子：孩子信息、最近身高体重、成长档案与本周养育方案
    const parentingBits = summarizeParentingState(profile);
    if (parentingBits) lines.push(`育儿成长数据：${parentingBits}`);

    // 家庭医生搭子：家庭成员、最近指标、在服药物与报告
    const familyHealthBits = summarizeFamilyHealthState(profile);
    if (familyHealthBits) lines.push(`家庭健康数据：${familyHealthBits}`);

    // 命理搭子：问事记录与最近一次推演重点，成员可以让 Agent 带到聊天里讨论
    const destinyBits = summarizeDestinyState(state);
    if (destinyBits) lines.push(destinyBits);

    // 所有搭子通用的日常记录与接力收件箱
    const captures = captureRecords(state).slice(-5);
    if (captures.length > 0) {
      lines.push(
        `最近日常记录：${captures
          .map((capture) => `${cleanText(capture.day, 10)} ${cleanText(capture.topic || capture.text, 30)}`)
          .filter(Boolean)
          .join("；")}`
      );
    }
    const handoffs = (Array.isArray(state.inbox) ? state.inbox : [])
      .filter((item) => item && item.status !== "dismissed")
      .slice(0, 3);
    if (handoffs.length > 0) {
      lines.push(`其他搭子交来的内容：${handoffs.map((item) => cleanText(item.title || item.from_buddy_name, 30)).join("；")}`);
    }

    // 自定义搭子：把模块状态压成 key=value，避免 Agent 看不到用户自己维护的数据
    if (!BUDDY_NAMES[buddyId]) {
      const stateBits = Object.entries(state)
        .filter(([key, value]) => value != null && !["captures", "inbox", "notes", "mins", "shelf_want", "shelf_done", "parenting", "family_doctor", "destiny", "psychology"].includes(key))
        .slice(0, 6)
        .map(([key, value]) => `${key}=${cleanText(typeof value === "string" ? value : JSON.stringify(value), 80)}`);
      if (stateBits.length > 0) lines.push(`模块状态：${stateBits.join("；")}`);
    }

    // 搭子名下的顶层约定：让 Agent 知道哪些内容已经落到约定里
    try {
      const tasks = await prisma.task.findMany({
        where: { userId, deletedAt: null, parentTaskId: null },
        orderBy: { createdAt: "desc" },
        take: 80,
        select: { title: true, status: true, metadata: true },
      });
      const related = tasks
        .filter((task) => task.metadata?._extraFields?.buddy_id === buddyId)
        .slice(0, 5);
      if (related.length > 0) {
        lines.push(`搭子名下的约定：${related.map((task) => `${cleanText(task.title, 30)}（${task.status || "进行中"}）`).join("；")}`);
      }
    } catch (error) {
      console.warn("[buddyModuleData] 读取搭子约定失败:", error?.message || error);
    }

    // 与这颗搭子相关的沉淀笔记
    try {
      const notes = await prisma.note.findMany({
        where: { userId, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 40,
        select: { title: true, plainText: true, content: true, sourceType: true, metadata: true },
      });
      const related = notes
        .filter(
          (note) =>
            note.metadata?._extraFields?.source_buddy === buddyId ||
            (buddyId === "study" && note.sourceType === "buddy_solve") ||
            (buddyId === "reading" && note.sourceType === "buddy_reading")
        )
        .slice(0, 3)
        .map((note) => cleanText(note.title || note.plainText || note.content, 40))
        .filter(Boolean);
      if (related.length > 0) lines.push(`最近沉淀：${related.map((text) => `「${text}」`).join("、")}`);
    } catch (error) {
      console.warn("[buddyModuleData] 读取搭子沉淀失败:", error?.message || error);
    }

    return lines.join("\n").slice(0, MAX_CONTEXT_CHARS);
  } catch (error) {
    console.warn("[buddyModuleData] 读取搭子模块数据失败:", error?.message || error);
    return "";
  }
}

/* ---------- 跨模块动作：白名单 + 状态写回 ---------- */

/** 告诉模型这颗搭子有哪些可写回的动作；非搭子主人时明确禁止写。 */
export function buildBuddyActionSpec(buddyId, { canWrite = false, parenting = false } = {}) {
  const { isCustom, actions } = resolveBuddy(buddyId, parenting);
  if (!buddyId) return "当前协同没有绑定搭子，buddyActions 固定返回空数组。";
  if (!canWrite) return "当前 @ 你的人不是这颗搭子的主人，不能修改搭子数据，buddyActions 固定返回空数组。";

  const lines = [];
  if (actions.includes("parenting_add_growth_record")) {
    lines.push('{"type":"parenting_add_growth_record","date":"YYYY-MM-DD","height_cm":101.2,"weight_kg":16.1,"note":"可选的备注"}：把讨论或附件里明确出现的孩子身高体重记入成长曲线；没有测量值就不要输出');
  }
  if (actions.includes("parenting_add_archive_entry")) {
    lines.push('{"type":"parenting_add_archive_entry","date":"YYYY-MM-DD","title":"成长瞬间标题","text":"发生了什么"}：把讨论里真实的育儿成长瞬间收进成长档案；不要编造');
  }
  if (actions.includes("reading_update_progress")) {
    lines.push('{"type":"reading_update_progress","book":"书名","page":305,"total_pages":546,"note":"可选"}：成员说正在读某本书、看到第几页，或要求把阅读进度记到书架时使用；支持「305/546」这种当前页/总页数（page=305,total_pages=546），不知道总页数时 total_pages 可省略；book 与 page 必须来自成员讨论/附件，优先于 reading_add_books');
  }
  if (actions.includes("reading_add_books")) {
    lines.push('{"type":"reading_add_books","books":["书名1","书名2"]}：把成员明确要求加入书架的书排进「想读」；只收讨论/附件里真实出现的书名，不要编造，已在读、想读或读完的书不要重复加');
  }
  if (actions.includes("reading_add_note")) {
    lines.push('{"type":"reading_add_note","text":"书页图片识别出的文字或笔记内容","quote":"可选原文摘录","book":"书名或空","image_url":"书页图片 url（来自附件）"}：成员上传读书页面图片并要求记录/沉淀到读书笔记时使用；text 必须来自图片识别内容或讨论，不要编造');
  }
  if (actions.includes("travel_add_checklist_items")) {
    lines.push('{"type":"travel_add_checklist_items","items":["清单项1","清单项2"]}：把成员明确要求加入行前清单的准备事项加进「行前清单」；只收讨论/附件里真实出现的条目');
  }
  if (actions.includes("running_log_run")) {
    lines.push('{"type":"running_log_run","distance_km":5.2,"duration_min":32,"date":"YYYY-MM-DD","note":"路线或感受"}：成员明确要求把一次跑步数据记入跑步记录时使用；距离/用时至少一项，数据必须来自成员消息或附件');
  }
  if (actions.includes("buddy_add_capture") || isCustom) {
    lines.push('{"type":"buddy_add_capture","topic":"主题","note":"要记下的内容"}：把成员明确要求记录的讨论要点/日常进展存进这颗搭子的「日常记录」');
  }
  const hint = "只有成员在本次 @ 消息里明确提出「加到/记进/同步到」等要求时才输出动作，内容必须来自讨论或附件，不能编造；同一件事只选一个最具体的动作，不要既写模块又重复记日常记录；没有明确要求就返回空数组。如果写回的是搭子主人的个人阅读进度、书架或书页笔记，这属于个人记录，不需要其他成员参与或确认，也不要把这类个人写回提取成子约定或执行节点。";
  return `${lines.join("；")}。${hint}`;
}

function allowedActionTypes(buddyId, parenting = false) {
  return new Set(resolveBuddy(buddyId, parenting).actions);
}

function hasActionIntent(type, requestText) {
  const text = String(requestText || "");
  if (!text) return false;
  const moduleWords = MODULE_WORD_RE[type];
  return ADD_INTENT_RE.test(text) && (!moduleWords || moduleWords.test(text));
}

/** 把模型输出的动作清洗成只含白名单类型与合法字段的数组。 */
export function sanitizeBuddyActions(rawActions, buddyId, parenting = false) {
  let actions = rawActions;
  if (typeof actions === "string") {
    try {
      actions = JSON.parse(actions);
    } catch (_error) {
      actions = null;
    }
  }
  const allowed = allowedActionTypes(buddyId, parenting);
  const out = [];
  for (const raw of Array.isArray(actions) ? actions.slice(0, MAX_ACTIONS) : []) {
    if (!raw || typeof raw !== "object") continue;
    const type = cleanText(raw.type, 40);
    if (!allowed.has(type)) continue;
    if (type === "reading_update_progress") {
      const book = cleanBook(raw.book);
      const page = Math.round(toNumber(raw.page, 1, 100000) || 0);
      const total = Math.round(toNumber(raw.total_pages ?? raw.totalPages, 0, 100000) || 0);
      if (book && page > 0) {
        out.push({
          type,
          book,
          page,
          ...(total >= page && total > 0 ? { total_pages: total } : {}),
          note: cleanText(raw.note, 80),
        });
      }
    } else if (type === "reading_add_books") {
      const books = Array.from(
        new Set((Array.isArray(raw.books) ? raw.books : []).map(cleanBook).filter(Boolean))
      ).slice(0, 20);
      if (books.length > 0) out.push({ type, books });
    } else if (type === "reading_add_note") {
      const text = cleanMultiline(raw.text ?? raw.note ?? raw.content, 1800);
      const imageUrl = safeAttachmentUrl(raw.image_url ?? raw.imageUrl);
      if (!text) continue;
      const attachmentName = cleanText(raw.attachment_name ?? raw.attachmentName, 120);
      out.push({
        type,
        text,
        quote: cleanMultiline(raw.quote, 300),
        book: cleanBook(raw.book),
        ...(imageUrl ? { image_url: imageUrl } : {}),
        ...(attachmentName ? { attachment_name: attachmentName } : {}),
        source: cleanText(raw.source, 24) || (imageUrl ? "page_image" : "chat"),
      });
    } else if (type === "travel_add_checklist_items") {
      const items = Array.from(
        new Set((Array.isArray(raw.items) ? raw.items : []).map((item) => cleanText(item, 50)).filter(Boolean))
      ).slice(0, 20);
      if (items.length > 0) out.push({ type, items });
    } else if (type === "running_log_run") {
      const distance = toNumber(raw.distance_km, 0, 200);
      const duration = toNumber(raw.duration_min, 0, 1440);
      if (!distance && !duration) continue;
      out.push({
        type,
        distance_km: distance ? Math.round(distance * 100) / 100 : 0,
        duration_min: duration ? Math.round(duration) : 0,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? String(raw.date) : todayKeyBJ(),
        note: cleanText(raw.note, 80),
      });
    } else if (type === "buddy_add_capture") {
      const topic = cleanText(raw.topic, 30);
      const note = cleanText(raw.note, 200);
      if (!topic && !note) continue;
      out.push({ type, topic: topic || note.slice(0, 30), note });
    } else if (type === "parenting_add_growth_record") {
      const height = toNumber(raw.height_cm, 0, 250);
      const weight = toNumber(raw.weight_kg, 0, 200);
      if (!height && !weight) continue;
      out.push({
        type,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? String(raw.date) : todayKeyBJ(),
        height_cm: height ? Math.round(height * 10) / 10 : null,
        weight_kg: weight ? Math.round(weight * 10) / 10 : null,
        note: cleanText(raw.note, 80),
      });
    } else if (type === "parenting_add_archive_entry") {
      const title = cleanText(raw.title, 40);
      const text = cleanText(raw.text, 500);
      if (!title && !text) continue;
      out.push({
        type,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? String(raw.date) : todayKeyBJ(),
        title,
        text,
      });
    }
  }
  return out;
}

/** 规则兜底：成员明确说「在看某书，看到第几页 / 305/546，记到书架」时，不依赖模型也能写回。 */
export function parseReadingProgressRequest(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text || !/(记录|记一下|记到|记进|记在|录入|更新|同步|书架|在读|想读|进度|放入|放进|放到|上架)/.test(text)) return null;
  // 优先解析「305/546」这种当前页/总页数（避免把日期 2026/12/15 误认成页码）
  const fraction = text.match(/(?:^|[^\d/／])(\d{1,5})(?!\d)\s*[/／]\s*(\d{1,5})(?!\d)(?!\s*[/／]\s*\d)/);
  let page = fraction ? Number(fraction[1]) : 0;
  let total = fraction ? Number(fraction[2]) : 0;
  if (!(page > 0)) {
    const currentMatch = text.match(/(?:看到|读到|看到第|读到第|正在看第|在读第|进度(?:是|为|到)?\s*第?|第)\s*(\d{1,5})\s*(?:页|p)?/i)
      || text.match(/(\d{1,5})\s*页/);
    if (currentMatch) page = Number(currentMatch[1]);
  }
  if (!(page > 0)) return null;
  if (!(total > 0)) {
    const totalMatch = text.match(/(?:共|总共|一共|全书|总页数?)\s*(\d{1,5})\s*页/);
    if (totalMatch) total = Number(totalMatch[1]);
  }
  const quoted = text.match(/《([^》]{1,40})》/);
  const unquoted = text.match(/(?:正在|在)看(?:着)?\s*([^，。；,\s]{2,40})/)
    || text.match(/(?:将|把)\s*([^，。；,\s《》]{2,40}?)(?=\s*(?:\d{1,5}\s*[/／]|第?\s*\d{1,5}\s*页))/);
  const book = cleanBook(quoted?.[1] || unquoted?.[1] || "");
  if (!book) return null;
  const normalizedPage = Math.min(100000, Math.round(page));
  const normalizedTotal = total >= page ? Math.min(100000, Math.round(total)) : 0;
  return {
    type: "reading_update_progress",
    book,
    page: normalizedPage,
    ...(normalizedTotal > 0 ? { total_pages: normalizedTotal } : {}),
    note: "",
  };
}

/** 读书：把「正在读 + 读到第几页/总页数」写回在读；支持多本书同时在读，不把其他在读书下架。 */
export function mergeReadingProgress(state, action, currentFallback = "") {
  const book = cleanBook(action?.book) || cleanBook(state.current_book) || cleanBook(currentFallback);
  const page = Math.round(toNumber(action?.page, 1, 100000) || 0);
  if (!book || page <= 0) return null;
  const total = Math.round(toNumber(action?.total_pages ?? action?.totalPages, 0, 100000) || 0);
  const validTotal = total >= page ? total : 0;
  const want = (Array.isArray(state.shelf_want) ? state.shelf_want : [])
    .map(cleanBook)
    .filter(Boolean)
    .filter((title) => title !== book);
  const readingBooks = readingInProgressBooks(state);
  const nextReading = readingBooks.includes(book) ? readingBooks : [...readingBooks, book];
  const done = (Array.isArray(state.shelf_done) ? state.shelf_done : [])
    .filter((item) => cleanBook(item?.title || item) !== book);
  const progress = { ...asObject(state.reading_progress), [book]: page };
  const patch = {
    current_book: book,
    shelf_reading: nextReading,
    shelf_want: want,
    reading_progress: progress,
    daily_question: null,
    ...(validTotal > 0 ? { reading_totals: { ...asObject(state.reading_totals), [book]: validTotal } } : {}),
    ...(done.length !== (Array.isArray(state.shelf_done) ? state.shelf_done.length : 0) ? { shelf_done: done } : {}),
  };
  return {
    patch,
    detail: validTotal > 0
      ? `已记录《${book}》读到第 ${page} / ${validTotal} 页，放进在读`
      : `已记录《${book}》读到第 ${page} 页，放进在读`,
  };
}

/** 读书：加入书架「想读」，与在读/想读/读完去重；想读可以同时有多本。 */
export function mergeReadingBooks(state, books, currentFallback = "") {
  const current = cleanBook(state.current_book || currentFallback);
  const want = (Array.isArray(state.shelf_want) ? state.shelf_want : []).map(cleanBook).filter(Boolean);
  const done = new Set(
    (Array.isArray(state.shelf_done) ? state.shelf_done : [])
      .map((item) => cleanBook(item?.title || item))
      .filter(Boolean)
  );
  const reading = readingInProgressBooks({ ...state, current_book: state.current_book || currentFallback });
  const existing = new Set([current, ...reading, ...want, ...done].filter(Boolean));
  const added = [];
  for (const book of books) {
    const title = cleanBook(book);
    if (!title || existing.has(title) || want.length + added.length >= MAX_LIST) continue;
    existing.add(title);
    added.push(title);
  }
  return {
    added,
    patch: added.length > 0 ? { shelf_want: [...want, ...added] } : null,
  };
}

/** 旅行：追加行前清单项并去重。 */
export function mergeTravelChecklist(state, items) {
  const current = Array.isArray(state.checklist_extra) ? state.checklist_extra : [];
  const existing = new Set(current.map((item) => cleanText(item, 50)).filter(Boolean));
  const added = [];
  for (const item of items) {
    const text = cleanText(item, 50);
    if (!text || existing.has(text) || current.length + added.length >= MAX_LIST) continue;
    existing.add(text);
    added.push(text);
  }
  return {
    added,
    patch: added.length > 0 ? { checklist_extra: [...current, ...added] } : null,
  };
}

/** 跑步：追加一条跑步记录。 */
export function mergeRunningLog(state, action) {
  const log = {
    id: `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    date: action.date || todayKeyBJ(),
    type: "easy",
    title: "跑步",
    distance_km: Number(action.distance_km) || 0,
    duration_min: Number(action.duration_min) || 0,
    rpe: 3,
    feel: "不错",
    avg_hr: null,
    note: cleanText(action.note, 80),
    source: "collab_agent",
    created_at: new Date().toISOString(),
  };
  return {
    log,
    patch: { logs: [log, ...(Array.isArray(state.logs) ? state.logs : [])].slice(0, 150) },
  };
}

/** 通用：追加一条日常记录（学习 / 早起 / 读书 / 旅行 / 自定义搭子共用）。 */
export function mergeCapture(state, buddyId, action) {
  const record = {
    id: `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    day: todayKeyBJ(),
    kind: CAPTURE_KIND[buddyId] || "daily_note",
    topic: cleanText(action.topic, 40),
    text: cleanText(action.note, 200),
    data: { topic: cleanText(action.topic, 40), note: cleanText(action.note, 200) },
    at: new Date().toISOString(),
  };
  return {
    record,
    patch: { captures: [...captureRecords(state), record].slice(-60) },
  };
}

function applyAction(state, buddyId, action, { currentBook = "" } = {}) {
  if (action.type === "reading_update_progress") {
    const result = mergeReadingProgress(state, action, currentBook);
    if (!result) return null;
    Object.assign(state, result.patch);
    return { type: action.type, detail: result.detail };
  }
  if (action.type === "reading_add_books") {
    const result = mergeReadingBooks(state, action.books, currentBook);
    if (!result.patch) return null;
    Object.assign(state, result.patch);
    return { type: action.type, detail: `已加入书架·想读：${result.added.map((book) => `《${book}》`).join("、")}` };
  }
  if (action.type === "reading_add_note") {
    const notes = Array.isArray(state.notes) ? [...state.notes] : [];
    if (action.image_url && notes.some((note) => note?.image_url === action.image_url)) return null;
    const book = cleanBook(action.book) || cleanBook(state.current_book) || "在读的书";
    const note = {
      id: `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      text: cleanMultiline(action.text, 1800),
      ...(action.quote ? { quote: cleanMultiline(action.quote, 300) } : {}),
      book,
      day: todayKeyBJ(),
      reply: "",
      question: "",
      source: action.source || (action.image_url ? "page_image" : "chat"),
      ...(action.image_url ? { image_url: action.image_url } : {}),
      ...(action.attachment_name ? { attachment_name: action.attachment_name } : {}),
      created_at: new Date().toISOString(),
    };
    state.notes = [...notes, note].slice(-200);
    return { type: action.type, detail: `已存入读书笔记${book ? `《${book}》` : ""}` };
  }
  if (action.type === "travel_add_checklist_items") {
    const result = mergeTravelChecklist(state, action.items);
    if (!result.patch) return null;
    Object.assign(state, result.patch);
    return { type: action.type, detail: `已加入行前清单：${result.added.join("、")}` };
  }
  if (action.type === "running_log_run") {
    const result = mergeRunningLog(state, action);
    Object.assign(state, result.patch);
    return {
      type: action.type,
      detail: `已记入跑步记录：${result.log.date} · ${result.log.distance_km || "?"} km · ${result.log.duration_min || "?"} 分钟`,
    };
  }
  if (action.type === "buddy_add_capture") {
    const result = mergeCapture(state, buddyId, action);
    Object.assign(state, result.patch);
    return { type: action.type, detail: `已记入日常记录：${result.record.topic || result.record.text}` };
  }
  if (action.type === "parenting_add_growth_record") {
    const parenting = asObject(state.parenting);
    const growth = Array.isArray(parenting.growth) ? [...parenting.growth] : [];
    const record = {
      id: `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      date: action.date,
      height_cm: action.height_cm,
      weight_kg: action.weight_kg,
      note: action.note || "",
      created_at: new Date().toISOString(),
    };
    const next = [...growth.filter((item) => item?.date !== action.date), record]
      .sort((a, b) => String(a?.date || "").localeCompare(String(b?.date || "")))
      .slice(-200);
    state.parenting = { ...parenting, growth: next };
    return {
      type: action.type,
      detail: `已记入成长曲线：${action.date}${action.height_cm ? ` 身高 ${action.height_cm} cm` : ""}${action.weight_kg ? ` 体重 ${action.weight_kg} kg` : ""}`,
    };
  }
  if (action.type === "parenting_add_archive_entry") {
    const parenting = asObject(state.parenting);
    const archive = Array.isArray(parenting.archive) ? [...parenting.archive] : [];
    const entry = {
      id: `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      date: action.date,
      title: action.title || "",
      text: action.text || "",
      photo_url: "",
      ai_reply: "",
      ai_highlight: "",
      created_at: new Date().toISOString(),
    };
    state.parenting = { ...parenting, archive: [entry, ...archive].slice(0, 50) };
    return { type: action.type, detail: `已收进成长档案：${action.title || action.text.slice(0, 20)}` };
  }
  return null;
}

/**
 * 把 Agent 的动作写入搭子状态。
 * 仅搭子主人可写；动作类型、字段和触发意图都在服务端再校验一遍。
 * 返回 { applied: [{type, detail}] }，供 Agent 回复时附上回执。
 */
export async function applyBuddyModuleActions({ userId, buddyId, actions, requestText = "", parenting = false }) {
  const pref = await prisma.userPreference.findUnique({ where: { userId } });
  const extra = extraOf(pref);
  const profile = profileOf(extra, buddyId);
  if (!profile || profile.status !== "active") return { applied: [] };

  // 育儿动作只有确认是育儿搭子时才开放：搭子设计命中育儿语义词，或已经存在育儿数据。
  const isParenting = parenting === true
    || looksLikeParentingBuddy(asObject(asObject(extra.custom_buddies)[buddyId]))
    || Boolean(profile.state?.parenting);
  const cleanActions = sanitizeBuddyActions(actions, buddyId, isParenting)
    .filter((action) => hasActionIntent(action.type, requestText));
  // 同一批动作里已有更具体的模块写入（书架/清单/跑步/育儿）时，不再重复记一条日常记录。
  const specificActions = cleanActions.filter((action) => action.type !== "buddy_add_capture");
  const finalActions = specificActions.length > 0 ? specificActions : cleanActions;
  if (finalActions.length === 0) return { applied: [] };

  const state = { ...(profile.state && typeof profile.state === "object" ? profile.state : {}) };
  const currentBook = buddyId === "reading" ? asObject(profile.answers).book || "" : "";
  const applied = [];
  for (const action of finalActions) {
    try {
      const receipt = applyAction(state, buddyId, action, { currentBook });
      if (receipt) applied.push(receipt);
    } catch (error) {
      console.warn("[buddyModuleData] 执行搭子动作失败:", action?.type, error?.message || error);
    }
  }
  if (applied.length === 0) return { applied: [] };

  const profiles = { ...asObject(extra.buddy_profiles), [buddyId]: { ...profile, state } };
  const metadata = {
    ...(pref.metadata && typeof pref.metadata === "object" ? pref.metadata : {}),
    _extraFields: { ...extra, buddy_profiles: profiles },
  };
  await prisma.userPreference.update({ where: { id: pref.id }, data: { metadata } });
  return { applied };
}

/** 供协同 Agent 判断是否该执行写回：只有搭子主人发起的 @ 才允许。 */
export function canWriteBuddyData(taskOwnerId, userId) {
  return Boolean(taskOwnerId && userId && taskOwnerId === userId);
}
