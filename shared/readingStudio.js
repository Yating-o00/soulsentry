// 读书搭子「阅读工作台」纯数据层：笔记分类、深度对话识别、AI 结果清洗与用户阅读画像上下文。
// 不依赖 React / 网络 / 浏览器或 Node 特有 API，供前端页面、后端接口与测试共用。

const clean = (value, max = 400) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanMultiline = (value, max = 2000) => String(value ?? "")
  .replace(/\r/g, "")
  .split("\n")
  .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
  .join("\n")
  .trim()
  .slice(0, max);
const isObj = (value) => value && typeof value === "object" && !Array.isArray(value);

export function cleanBookName(value) {
  return clean(value, 40).replace(/[《》]/g, "").trim();
}

/** 笔记分类：写想法 / 存摘抄。旧数据按已有字段兼容归类。 */
export function classifyReadingNote(note) {
  if (!isObj(note)) return "thought";
  const kind = String(note.kind || "").toLowerCase();
  const source = String(note.source || "").toLowerCase();
  if (kind === "excerpt" || source.startsWith("excerpt") || source === "page_image") return "excerpt";
  if (note.image_url) return "excerpt";
  if (String(note.quote || "").trim() && !String(note.reply || "").trim()) {
    const quote = clean(note.quote, 2000);
    const text = clean(note.text, 2000);
    if (!text || text === quote) return "excerpt";
  }
  return "thought";
}

export function readingNoteTypeLabel(note) {
  const category = classifyReadingNote(note);
  if (category === "excerpt") {
    const page = clean(note?.page, 20);
    return page ? `存摘抄 · 第 ${page} 页` : "存摘抄";
  }
  const source = String(note?.source || "");
  if (note?.kind === "deep_dialogue" || source === "deep_dialogue") return "深度共读";
  if (source === "quick_note" || source === "quick_thought" || note?.kind === "quick_note") return "写想法";
  if (source === "chat_thought" || note?.kind === "thought") return "对话随想";
  if (note?.reply) return "共读对话";
  return "写想法";
}

/** 把自由文本拆成页数：用于摘抄表单缺省填页码。 */
export function extractPageFromText(text) {
  const match = String(text || "").match(/(?:第\s*)?(\d{1,5})\s*页/);
  return match ? match[1] : "";
}

export function extractBookFromText(text) {
  const match = String(text || "").match(/《([^》]{1,40})》/);
  return match?.[1] ? cleanBookName(match[1]) : "";
}

/**
 * 判断一轮对话是否属于值得沉淀的「深度共读」：
 * 用户有具体观点/问题，搭子回复足够展开，且不是普通进度记录/操作回执。
 */
export function isDeepReadingExchange({ text, reply, data = null } = {}) {
  const userText = cleanMultiline(text, 1200).replace(/\s+/g, " ").trim();
  const replyText = cleanMultiline(reply, 3000).replace(/\s+/g, " ").trim();
  if (!userText || replyText.length < 100) return false;
  if (data?.buddy_receipt || (data?.capture && data.capture.kind && data.capture.kind !== "none")) return false;
  if (/^(?:你好|您好|嗨|hi|hello|在吗|谢谢|好的|嗯+|哦+|哈哈+)[！!。.\s]*$/i.test(userText)) return false;
  // 纯粹的进度/入架/记笔记操作通常不是深度对话
  const actionOnly = /^(?:请|帮我|麻烦)?(?:把|将)?.*(?:放入书架|放进书架|加入书架|加到书架|想读|记到笔记|记录进度|读到第|看到第|读了\s*\d+)/.test(userText)
    && !/[?？]/.test(userText)
    && !/(我觉得|我认为|我的理解|我突然|让我想到|为什么|怎么理解|作者|书中|书里)/.test(userText);
  if (actionOnly) return false;
  const hasDepth = /(我觉得|我认为|我的理解|我理解|我突然|突然想到|让我想到|让我想起|我在想|书中|书里|作者|观点|概念|隐喻|意义|启发|矛盾|思考|为什么|怎么理解|如何看待|怎么看待|是否|真的|难道|问题|讨论|联系|比较|如果|假设|反驳|同意|反对)/.test(userText)
    || userText.length >= 28;
  if (!hasDepth) return false;
  // 回复必须有真正的展开，而不是一句“已记录”
  const meaningful = replyText.replace(/[（(]?(?:已|已经)?(?:记录|保存|同步)[^。；\n]{0,24}[）)]?/g, "").trim();
  return meaningful.length >= 90;
}

/* ---------- AI 结果清洗 ---------- */

export function sanitizeExcerptReply(raw) {
  const source = isObj(raw) ? raw : {};
  const pick = (key, altKey, max) => clean(source[key] ?? (altKey ? source[altKey] : ""), max);
  const replySource = source.reply ?? source.comment ?? source.feedback ?? "";
  return {
    reply: cleanMultiline(replySource, 1800),
    summary: pick("summary", "brief", 80),
    book_lens: pick("book_lens", "book_view", 260),
    deeper_lens: pick("deeper_lens", "higher_view", 320),
    personal_link: pick("personal_link", "reader_link", 240),
    question: pick("question", "", 120),
  };
}

/** 新格式是一段连贯、有真实书中内容的 reply；旧笔记的五段式字段仍视为有效回应。 */
export function hasReadingReply(response) {
  const safe = sanitizeExcerptReply(response);
  return Boolean(safe.reply || safe.summary || safe.book_lens || safe.deeper_lens || safe.personal_link);
}

export function composeExcerptReplyText(response) {
  const safe = sanitizeExcerptReply(response);
  if (safe.reply) {
    return [safe.reply, safe.question ? `留给你的问题：${safe.question}` : ""].filter(Boolean).join("\n\n").slice(0, 1800);
  }
  const parts = [];
  if (safe.summary) parts.push(`摘抄要点：${safe.summary}`);
  if (safe.book_lens) parts.push(`站在书的角度：${safe.book_lens}`);
  if (safe.deeper_lens) parts.push(`再往深处想：${safe.deeper_lens}`);
  if (safe.personal_link) parts.push(`与你的连接：${safe.personal_link}`);
  if (safe.question) parts.push(`留给你的问题：${safe.question}`);
  return parts.join("\n\n").slice(0, 1800);
}

export function composeThoughtFeedbackText(response) {
  const safe = sanitizeExcerptReply(response);
  if (safe.reply) {
    return [safe.reply, safe.question ? `留给你的问题：${safe.question}` : ""].filter(Boolean).join("\n\n").slice(0, 1800);
  }
  const parts = [];
  if (safe.summary) parts.push(`想法的回声：${safe.summary}`);
  if (safe.book_lens) parts.push(`书会怎样回应：${safe.book_lens}`);
  if (safe.deeper_lens) parts.push(`再往高处想：${safe.deeper_lens}`);
  if (safe.personal_link) parts.push(`与你此刻的连接：${safe.personal_link}`);
  if (safe.question) parts.push(`留给你的问题：${safe.question}`);
  return parts.join("\n\n").slice(0, 1800);
}

// AI 不可用时不再编出「把书放回这句话旁边看」这类放之四海而皆准的形式化论述；
// 返回空回应，由界面如实提示稍后重新请搭子读这本书再回应。
function emptyFeedback() {
  return { reply: "", summary: "", book_lens: "", deeper_lens: "", personal_link: "", question: "" };
}

export function fallbackThoughtFeedback() {
  return emptyFeedback();
}

export function fallbackExcerptReply() {
  return emptyFeedback();
}

export function sanitizeNoteReview(raw) {
  const source = isObj(raw) ? raw : {};
  return {
    reply: cleanMultiline(source.reply ?? source.comment ?? source.text ?? "", 600),
    question: clean(source.question, 120),
  };
}

export function fallbackNoteReview() {
  return { reply: "", question: "" };
}

export function sanitizeBookProfile(raw, book = "") {
  const source = isObj(raw) ? raw : {};
  const title = cleanBookName(book) || cleanBookName(source.title) || "这本书";
  const themes = (Array.isArray(source.themes) ? source.themes : [])
    .map((item) => clean(item, 20))
    .filter(Boolean)
    .slice(0, 6);
  const keyIdeas = (Array.isArray(source.key_ideas) ? source.key_ideas : source.keyIdeas || [])
    .map((item) => {
      if (typeof item === "string") return { title: clean(item, 22), detail: "" };
      if (!isObj(item)) return null;
      const ideaTitle = clean(item.title ?? item.name, 22);
      const detail = clean(item.detail ?? item.desc ?? item.description, 100);
      if (!ideaTitle && !detail) return null;
      return { title: ideaTitle || clean(detail, 22), detail: ideaTitle ? detail : "" };
    })
    .filter(Boolean)
    .slice(0, 5);
  const summary = clean(source.summary, 360);
  const known = source.known === false ? false : Boolean(summary || clean(source.one_line, 80));
  return {
    title,
    author: clean(source.author, 40),
    category: clean(source.category, 20),
    one_line: clean(source.one_line ?? source.oneLine, 90),
    summary,
    themes,
    key_ideas: keyIdeas,
    reader_fit: clean(source.reader_fit ?? source.readerFit, 100),
    known,
    updated_at: clean(source.updated_at, 40) || new Date().toISOString(),
  };
}

export function fallbackBookProfile(book = "") {
  const title = cleanBookName(book) || "这本书";
  const profile = sanitizeBookProfile({
    title,
    one_line: "暂未读到公开简介，可以先从你的想法和摘抄里回看这本书",
    summary: `这本书的简介暂时没有读到。你已经留下的想法与摘抄仍然可以随时回看：它们比标准简介更接近你真正读到了什么。稍后网络或 AI 恢复后，可以再点一次「重新获取简介」。`,
    themes: [],
    key_ideas: [],
    known: false,
  }, title);
  profile.known = false;
  return profile;
}

export function sanitizeReadingComment(raw) {
  const source = isObj(raw) ? raw : {};
  const role = source.role === "buddy" ? "buddy" : "user";
  return {
    id: clean(source.id, 64) || `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    role,
    text: cleanMultiline(source.text ?? source.content, 600),
    at: clean(source.at, 40) || new Date().toISOString(),
    ...(source.kind ? { kind: clean(source.kind, 24) } : {}),
  };
}

/* ---------- 用户阅读画像上下文（给 AI 提示词用） ---------- */

export function summarizeReadingUserContext({ state = {}, answers = {} } = {}) {
  const safeState = isObj(state) ? state : {};
  const safeAnswers = isObj(answers) ? answers : {};
  const lines = [];
  const prefs = Object.entries(safeAnswers)
    .map(([key, value]) => [key, clean(value, 40)])
    .filter(([, value]) => value)
    .slice(0, 8);
  if (prefs.length > 0) {
    const labelled = prefs.map(([key, value]) => {
      if (/book/i.test(key)) return `想读/在读的书：${value}`;
      if (/mins|time/i.test(key)) return `每日阅读时间：${value}`;
      if (/genre|prefer/i.test(key)) return `阅读偏好：${value}`;
      if (/why|goal/i.test(key)) return `阅读动机：${value}`;
      return `${key}：${value}`;
    });
    lines.push(`读者档案：${labelled.join("；")}`);
  }
  const reading = (Array.isArray(safeState.shelf_reading) ? safeState.shelf_reading : [])
    .map(cleanBookName).filter(Boolean).slice(0, 8);
  const current = cleanBookName(safeState.current_book);
  const progress = isObj(safeState.reading_progress) ? safeState.reading_progress : {};
  const totals = isObj(safeState.reading_totals) ? safeState.reading_totals : {};
  const readingParts = (reading.length > 0 ? reading : (current ? [current] : [])).map((title) => {
    const page = Number(progress[title]) || 0;
    const total = Number(totals[title]) || 0;
    return page > 0 ? `《${title}》第 ${page}${total > 0 ? `/${total}` : ""} 页` : `《${title}》`;
  });
  if (readingParts.length > 0) {
    lines.push(`书架在读：${readingParts.join("、")}${current ? `（当前共读：《${current}》）` : ""}`);
  }
  const want = (Array.isArray(safeState.shelf_want) ? safeState.shelf_want : []).map(cleanBookName).filter(Boolean).slice(0, 10);
  if (want.length > 0) lines.push(`书架想读：${want.map((title) => `《${title}》`).join("、")}`);
  const done = (Array.isArray(safeState.shelf_done) ? safeState.shelf_done : [])
    .map((item) => cleanBookName(item?.title || item)).filter(Boolean).slice(0, 8);
  if (done.length > 0) lines.push(`已读完：${done.map((title) => `《${title}》`).join("、")}`);

  const notes = (Array.isArray(safeState.notes) ? safeState.notes : []).filter(isObj);
  const recent = notes.slice(-6).reverse();
  if (recent.length > 0) {
    const noteBits = recent.map((note) => {
      const category = classifyReadingNote(note);
      const book = cleanBookName(note.book) || "在读";
      const body = category === "excerpt"
        ? `摘抄「${clean(note.quote || note.text, 48)}」`
        : `想法「${clean(note.text, 48)}」`;
      const comments = Array.isArray(note.comments) ? note.comments.filter((item) => item?.text).slice(-1) : [];
      const latestComment = comments[0] ? `；最新评论「${clean(comments[0].text, 30)}」` : "";
      const reply = note.reply ? `；当时回应「${clean(note.reply, 32)}」` : "";
      return `《${book}》${body}${latestComment || reply}`;
    });
    lines.push(`最近的想法、摘抄与评论：${noteBits.join("；")}`);
  }
  const bookProfiles = isObj(safeState.book_profiles) ? safeState.book_profiles : {};
  const currentProfile = current ? bookProfiles[current] : null;
  if (isObj(currentProfile) && currentProfile.summary) {
    lines.push(`当前这本书的简介：${clean(currentProfile.summary, 180)}`);
  }
  return lines.join("；").slice(0, 1600);
}

export { clean as readingCleanText, cleanMultiline as readingCleanMultiline };
