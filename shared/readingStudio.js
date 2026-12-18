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
  return {
    summary: pick("summary", "brief", 80),
    book_lens: pick("book_lens", "book_view", 220),
    deeper_lens: pick("deeper_lens", "higher_view", 260),
    personal_link: pick("personal_link", "reader_link", 220),
    question: pick("question", "", 100),
  };
}

export function composeExcerptReplyText(response) {
  const safe = sanitizeExcerptReply(response);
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
  const parts = [];
  if (safe.summary) parts.push(`想法的回声：${safe.summary}`);
  if (safe.book_lens) parts.push(`书会怎样回应：${safe.book_lens}`);
  if (safe.deeper_lens) parts.push(`再往高处想：${safe.deeper_lens}`);
  if (safe.personal_link) parts.push(`与你此刻的连接：${safe.personal_link}`);
  if (safe.question) parts.push(`留给你的问题：${safe.question}`);
  return parts.join("\n\n").slice(0, 1800);
}

export function fallbackThoughtFeedback({ book = "", thought = "" } = {}) {
  const title = cleanBookName(book) || "这本书";
  const snippet = clean(thought, 34);
  return {
    summary: snippet ? `这个念头里有一个值得停一停的角度：${snippet}${snippet.length >= 34 ? "…" : ""}` : "这个念头值得再停一停。",
    book_lens: `把《${title}》放回这句话旁边看：你的想法已经碰到了书里关心的主题。不妨想想书里会赞同哪一部分，又可能从什么角度补充或提出不同意见；如果具体的章节你还没读到，就把它当作接下来阅读时留意的一条线索，不必急着替书下结论。`,
    deeper_lens: `再往更高处看，这个想法背后还有一个更普遍的问题：我们如何确认自己理解的是作者的意思，而不是自己已有的经验？把个人判断和书里的论证放在一起对照，看看彼此照亮了什么，又漏掉了什么。`,
    personal_link: `你在读《${title}》时愿意把这个念头写下来，说明它和你的真实经验有连接。可以回想是哪一个细节触发了它，再和你之前写下的想法或摘抄放在一起看，也许会连成一条自己的阅读线索。`,
    question: "如果作者听到这个想法，你觉得 ta 会先赞同什么，又会追问什么？",
  };
}

export function fallbackExcerptReply({ book = "", quote = "", page = "" } = {}) {
  const title = cleanBookName(book) || "这本书";
  const snippet = clean(quote, 36);
  const pageLabel = clean(page, 10) ? `第 ${clean(page, 10)} 页` : "这一页";
  return {
    summary: snippet ? `这段摘抄把注意力放在：${snippet}${snippet.length >= 36 ? "…" : ""}` : "这段摘抄值得慢一点再读一遍。",
    book_lens: `把它放回《${title}》的${pageLabel}里看：先别急着判断这句话对不对，可以想想作者是在什么处境、回应什么问题或铺垫什么时才写下它。同一本书里的观点往往互相支撑，这一页也可能在和前后文对话。`,
    deeper_lens: `如果把这段话从书里抽出来，它其实在追问一个更普遍的问题：我们为什么这样理解自己、他人和世界？试着同时看见它的洞见和它的边界——它解释了什么，又可能忽略了什么。`,
    personal_link: `你此刻愿意把这段话摘下来，说明它碰到了你的某个真实经验。可以回想最近一次让你有同感的瞬间，把它写进这条摘抄的评论里，以后再重读这一页时对照看看。`,
    question: "如果作者今天重写这一页，你觉得哪一句会改变？",
  };
}

export function sanitizeNoteReview(raw) {
  const source = isObj(raw) ? raw : {};
  return {
    reply: clean(source.reply ?? source.comment ?? source.text, 360),
    question: clean(source.question, 100),
  };
}

export function fallbackNoteReview({ note = {}, latestComment = "" } = {}) {
  const bookTitle = cleanBookName(note.book) || "这本书";
  const quote = clean(note.quote, 28);
  const thought = clean(note.text && note.text !== note.quote ? note.text : "", 28);
  const anchor = quote ? `「${quote}${quote.length >= 28 ? "…" : ""}」` : thought ? `「${thought}${thought.length >= 28 ? "…" : ""}」` : "这条笔记";
  return {
    reply: `再回看《${bookTitle}》里的${anchor}，你的想法和当时已经不太一样了也可以。${clean(latestComment, 40) ? `你刚才补上的那句「${clean(latestComment, 30)}」把它和现在的生活接了起来。` : ""}读书笔记不是定稿，而是你和这本书来回对照的痕迹；过一阵再读一次，留意哪里仍然成立，哪里已经松动。`,
    question: "如果过一个月再读这条笔记，你最想保留哪一句、又想改写哪一句？",
  };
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
