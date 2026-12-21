// 搭子对话 capture 的纯数据变换：只处理 state patch，不依赖网络与浏览器环境，便于单测。
// 由 buddyCapture.js 调用；协同 Agent 的书架写回在后端另有等价实现。
import { sanitizeExcerptReply, sanitizeReadingComment } from "../../shared/readingStudio.js";

export function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function cleanText(value, max = 120) {
  return String(value ?? "").trim().slice(0, max);
}

export function cleanBook(value) {
  return cleanText(value, 40).replace(/[《》]/g, "").trim();
}

/** 书架在读可以同时有多本；旧数据没有 shelf_reading 时从 current_book / reading_progress 推导。 */
export function readingInProgressBooks(state) {
  const source = state && typeof state === "object" ? state : {};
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
    for (const [key, value] of Object.entries(source.reading_progress && typeof source.reading_progress === "object" ? source.reading_progress : {})) {
      if (value == null) continue;
      add(key);
    }
  }
  add(source.current_book);
  return list;
}

/** 判断读书对话里的一句话是否值得沉淀为「随想笔记」：明确记录指令或用户自己的观点/联想。 */
export function shouldCaptureReadingThought(rawText) {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (/^(?:你好|您好|嗨|hi|hello|在吗|谢谢|好的|嗯+|哦+|哈哈+)[！!。.\s]*$/i.test(text)) return false;
  const explicit = /(记一下|记下这个|记下来|记到笔记|记进笔记|存进笔记|存一下|随手记|帮我记|记录一下我的想法)/.test(text);
  if (explicit) return true;
  if (/(放入书架|放进书架|加入书架|加到书架|放到书架|上架|记到书架|想读)/.test(text)) return false;
  const personalShare = /(我觉得|我认为|我以为|我突然|突然想到|突然意识到|我想到|让我想到|让我想起|我想起|我在想|我在思考|我的理解|我理解|我感觉|我感受|我读到|读到这里|这让我|我有点|我好|我好像|我反而|我希望|我相信|我不认同|我同意|我怀疑|我喜欢|我不喜欢|最打动我|戳中我)/.test(text);
  const reflection = /(其实|或许|也许|好像|像是|像|如同|仿佛|意味着|这说明|这让我|这句话|这段话|书里|书中|作者的|这个观点|这个说法|启发|联想到|感悟|感受|思考|想法|比喻|隐喻|想到|想起|让我想到|让我想起|读到这段|读到这句|看到这段|看到这里)/.test(text);
  const asksQuestion = /[?？]\s*$/.test(text) || /^(?:请问|你|为什么|怎么|如何|什么|哪一?|是否|能不能|可不可以|可以吗|这本书|作者|书里|书中)/.test(text);
  if (asksQuestion && !personalShare) return false;
  const infoRequest = /(帮我|给我|推荐|书单|介绍一下|讲讲|解释一下|是什么意思|怎么理解|怎么看|主要内容|简介|作者是谁|多少页)/.test(text);
  if (infoRequest && !personalShare) return false;
  if (/(\d+\s*(?:分钟|页)|读了|读到第|看完|读完|进度)/.test(text) && !personalShare && !reflection) return false;
  if (personalShare) return true;
  if (reflection && text.length >= 8) return true;
  return text.length >= 18 && !asksQuestion;
}

/** 去掉「记一下：」这类前缀，让笔记正文保留用户真正想留下的想法。 */
export function cleanReadingThoughtText(value) {
  const raw = cleanText(value, 1200);
  const cleaned = raw
    .replace(/^(?:请|麻烦)?(?:你)?(?:帮我)?(?:记一下|记下这个|记下来|记录一下|随手记一下|随手记|存一下|存进笔记|记到笔记|记进笔记)[：:，,\s]*/i, "")
    .trim();
  return cleaned || raw;
}

const cleanNoteMultiline = (value, max = 2400) => String(value ?? "")
  .replace(/\r/g, "")
  .split("\n")
  .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
  .join("\n")
  .trim()
  .slice(0, max);

/** 追加一条读书笔记（写想法 / 存摘抄 / 深度共读），同一天同一本书同一内容不重复写入。 */
export function buildReadingNoteAddPatch(state, note, today = "") {
  const rawText = cleanNoteMultiline(note?.text ?? note?.quote, 2500);
  if (!rawText) return null;
  const book = cleanBook(note?.book) || cleanBook(state?.current_book) || "在读的书";
  const kind = cleanText(note?.kind, 24);
  const source = cleanText(note?.source, 24) || (kind === "excerpt" ? "excerpt_manual" : "chat_thought");
  const isExcerpt = kind === "excerpt" || source.startsWith("excerpt") || source === "page_image";
  const text = isExcerpt ? rawText : cleanReadingThoughtText(rawText).slice(0, 2400);
  if (!text) return null;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(note?.day || "")) ? String(note.day) : (today || "");
  const notes = Array.isArray(state?.notes) ? state.notes : [];
  const duplicated = notes.some((item) => cleanText(item?.text, 2500) === text && cleanBook(item?.book) === book && (!day || item?.day === day));
  if (duplicated) return null;
  const reply = cleanNoteMultiline(note?.reply, 1800);
  const question = cleanText(note?.question, 160);
  const quote = cleanNoteMultiline(note?.quote, 2200);
  const page = cleanText(note?.page, 20);
  const imageUrl = cleanText(note?.image_url, 500);
  const attachmentName = cleanText(note?.attachment_name, 120);
  const aiReply = note?.ai_reply && typeof note.ai_reply === "object" ? sanitizeExcerptReply(note.ai_reply) : null;
  const hasAiReply = aiReply && (aiReply.reply || aiReply.summary || aiReply.book_lens || aiReply.deeper_lens || aiReply.personal_link || aiReply.question);
  const comments = (Array.isArray(note?.comments) ? note.comments : [])
    .map((item) => sanitizeReadingComment(item))
    .filter((item) => item.text)
    .slice(-12);
  const now = new Date().toISOString();
  const record = {
    id: cleanText(note?.id, 64) || `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    text,
    book,
    day,
    source,
    ...(kind ? { kind } : {}),
    ...(reply ? { reply } : {}),
    ...(question ? { question } : {}),
    ...(quote ? { quote } : {}),
    ...(page ? { page } : {}),
    ...(imageUrl ? { image_url: imageUrl } : {}),
    ...(attachmentName ? { attachment_name: attachmentName } : {}),
    ...(hasAiReply ? { ai_reply: aiReply } : {}),
    ...(comments.length > 0 ? { comments } : {}),
    created_at: cleanText(note?.created_at, 40) || now,
    updated_at: now,
  };
  return { patch: { notes: [...notes, record].slice(-200) }, record };
}

/** 给一条笔记追加评论（用户再评论或搭子回顾），保留其他笔记不动。 */
export function buildNoteCommentPatch(state, index, rawComment) {
  const notes = Array.isArray(state?.notes) ? state.notes : [];
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= notes.length) return null;
  const note = notes[i];
  if (!note || typeof note !== "object") return null;
  const comment = sanitizeReadingComment(rawComment);
  if (!comment.text) return null;
  const existing = Array.isArray(note.comments) ? note.comments.filter((item) => item && typeof item === "object") : [];
  const comments = [...existing, comment].slice(-12);
  const nextNote = { ...note, comments, updated_at: comment.at };
  return {
    patch: { notes: notes.map((item, idx) => (idx === i ? nextNote : item)) },
    comment,
    note: nextNote,
  };
}

/** 重写一条笔记的搭子回应（保留笔记原文、评论与其他字段不动）。 */
export function buildNoteReplyPatch(state, index, { reply = "", ai_reply = null } = {}) {
  const notes = Array.isArray(state?.notes) ? state.notes : [];
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= notes.length) return null;
  const note = notes[i];
  if (!note || typeof note !== "object") return null;
  const cleanReply = cleanNoteMultiline(reply, 1800);
  const aiReply = ai_reply && typeof ai_reply === "object" ? sanitizeExcerptReply(ai_reply) : null;
  const hasAiReply = aiReply && (aiReply.reply || aiReply.summary || aiReply.book_lens || aiReply.deeper_lens || aiReply.personal_link || aiReply.question);
  const nextNote = {
    ...note,
    ...(cleanReply ? { reply: cleanReply } : {}),
    ...(hasAiReply ? { ai_reply: aiReply } : {}),
    updated_at: new Date().toISOString(),
  };
  return {
    patch: { notes: notes.map((item, idx) => (idx === i ? nextNote : item)) },
    note: nextNote,
  };
}

/** 删除指定下标的读书笔记（数组整体替换，避免误删其他笔记）。 */
export function buildNoteRemovePatch(state, index) {
  const notes = Array.isArray(state?.notes) ? state.notes : [];
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= notes.length) return null;
  return { notes: notes.filter((_, idx) => idx !== i) };
}

/** 从书架删除一本书：只动指定分区，保留其他在读书、队列、读完记录和读书笔记。 */
export function buildShelfRemovePatch(state, rawTitle, section = "reading") {
  const title = cleanBook(rawTitle);
  if (!title) return null;
  const source = state && typeof state === "object" ? state : {};
  const patch = {};
  const progress = source.reading_progress && typeof source.reading_progress === "object" && !Array.isArray(source.reading_progress)
    ? source.reading_progress
    : null;
  const totals = source.reading_totals && typeof source.reading_totals === "object" && !Array.isArray(source.reading_totals)
    ? source.reading_totals
    : null;
  // state 接口对普通对象是深合并，用 null 覆盖旧页码，避免以后重新加入时复活旧进度。
  const clearProgress = () => {
    if (progress && Object.prototype.hasOwnProperty.call(progress, title)) {
      patch.reading_progress = { ...progress, [title]: null };
    }
    if (totals && Object.prototype.hasOwnProperty.call(totals, title)) {
      patch.reading_totals = { ...totals, [title]: null };
    }
  };

  if (section === "want") {
    const want = (Array.isArray(source.shelf_want) ? source.shelf_want : []).map(cleanBook).filter(Boolean);
    if (!want.includes(title)) return null;
    patch.shelf_want = want.filter((item) => item !== title);
    return patch;
  }

  if (section === "done") {
    const done = Array.isArray(source.shelf_done) ? source.shelf_done.filter(Boolean) : [];
    if (!done.some((item) => cleanBook(item?.title || item) === title)) return null;
    patch.shelf_done = done.filter((item) => cleanBook(item?.title || item) !== title);
    // 把当前在读列表显式落下来，避免旧数据在删除读完记录后从 reading_progress 推导复活。
    patch.shelf_reading = readingInProgressBooks(source);
    clearProgress();
    return patch;
  }

  const reading = readingInProgressBooks(source);
  if (!reading.includes(title)) return null;
  const remaining = reading.filter((item) => item !== title);
  patch.shelf_reading = remaining;
  if (cleanBook(source.current_book) === title) {
    patch.current_book = remaining[0] || null;
    patch.daily_question = null;
  }
  clearProgress();
  return patch;
}

/** 读书：分钟数 / 笔记 / 书单入架 / 读完 / 换读，一次合并成一个 state patch */
export function buildReadingPatch(state, data, today) {
  const patch = {};
  const details = [];
  const book = cleanBook(data.book);
  const currentBook = book || cleanBook(state.current_book) || "在读的书";
  const inProgress = readingInProgressBooks(state);

  // 用户上传书单并要求「加到书架/想读」：把书名排进想读队列，与在读/想读/读完去重。
  const rawWant = Array.isArray(data.want_books)
    ? data.want_books
    : typeof data.want_books === "string"
      ? data.want_books.split(/[、,，;；\n》]/)
      : [];
  const wantBooks = [...new Set(rawWant.map(cleanBook).filter(Boolean))].slice(0, 20);
  if (wantBooks.length > 0) {
    const want = (Array.isArray(state.shelf_want) ? state.shelf_want : []).map(cleanBook).filter(Boolean);
    const done = new Set(
      (Array.isArray(state.shelf_done) ? state.shelf_done : [])
        .map((item) => cleanBook(item?.title || item))
        .filter(Boolean)
    );
    const existing = new Set([cleanBook(state.current_book), ...inProgress, ...want, ...done].filter(Boolean));
    const added = [];
    for (const title of wantBooks) {
      if (existing.has(title) || want.length + added.length >= 100) continue;
      existing.add(title);
      added.push(title);
    }
    if (added.length > 0) {
      patch.shelf_want = [...want, ...added];
      details.push(
        added.length <= 3
          ? `已加入想读：${added.map((title) => `《${title}》`).join("")}`
          : `已加入想读 ${added.length} 本`
      );
    }
  }

  const minutes = Math.max(0, Math.min(600, toNumber(data.minutes) ?? 0));
  const pages = Math.max(0, Math.min(2000, toNumber(data.pages_read) ?? 0));
  const currentPage = Math.max(0, Math.min(100000, toNumber(data.current_page ?? data.currentPage) ?? 0));
  const totalPagesRaw = Math.max(0, Math.min(100000, toNumber(data.total_pages ?? data.totalPages) ?? 0));
  if (minutes > 0) {
    const prev = Math.max(0, toNumber(state.mins?.[today]) ?? 0);
    patch.mins = { [today]: Math.round((prev + minutes) * 10) / 10 };
    details.push(`+${minutes} 分钟`);
  }
  if (pages > 0) details.push(`${pages} 页`);

  if (book) {
    if (book !== cleanBook(state.current_book)) {
      patch.current_book = book;
      patch.daily_question = null;
    }
    const nextReading = inProgress.includes(book) ? inProgress : [...inProgress, book];
    patch.shelf_reading = nextReading;
    const doneBefore = Array.isArray(state.shelf_done) ? state.shelf_done : [];
    if (doneBefore.some((item) => cleanBook(item?.title || item) === book)) {
      patch.shelf_done = doneBefore.filter((item) => cleanBook(item?.title || item) !== book);
    }
    details.unshift(`《${book}》`);
    if (currentPage > 0) {
      patch.reading_progress = {
        ...(state.reading_progress && typeof state.reading_progress === "object" ? state.reading_progress : {}),
        [book]: currentPage,
      };
      if (totalPagesRaw >= currentPage) {
        patch.reading_totals = {
          ...(state.reading_totals && typeof state.reading_totals === "object" ? state.reading_totals : {}),
          [book]: totalPagesRaw,
        };
      }
      const wantBase = (Array.isArray(patch.shelf_want) ? patch.shelf_want : (Array.isArray(state.shelf_want) ? state.shelf_want : []))
        .map(cleanBook)
        .filter(Boolean);
      if (wantBase.includes(book)) patch.shelf_want = wantBase.filter((title) => title !== book);
      details.push(totalPagesRaw >= currentPage ? `读到第 ${currentPage} / ${totalPagesRaw} 页` : `读到第 ${currentPage} 页`);
    }
  }

  const noteText = cleanText(data.note_text ?? data.noteText, 1200) || cleanText(data.summary, 80) || cleanText(data.quote, 120);
  const imageUrl = cleanText(data.image_url ?? data.imageUrl, 500);
  if (noteText) {
    const notes = Array.isArray(state.notes) ? state.notes : [];
    const last = notes[notes.length - 1];
    const duplicated = imageUrl
      ? notes.some((note) => note?.image_url === imageUrl)
      : last && last.day === today && last.text === noteText;
    if (!duplicated) {
      const quote = cleanText(data.quote, 120);
      patch.notes = [
        ...notes,
        {
          text: noteText,
          ...(quote ? { quote } : {}),
          ...(imageUrl ? { image_url: imageUrl } : {}),
          ...(cleanText(data.attachment_name, 120) ? { attachment_name: cleanText(data.attachment_name, 120) } : {}),
          book: currentBook,
          day: today,
          reply: "",
          question: "",
          source: cleanText(data.source, 24) || (imageUrl ? "page_image" : "chat"),
        },
      ].slice(-200);
      details.push("已存入读书笔记");
    }
  }

  if (data.finished === true && book) {
    const doneList = Array.isArray(patch.shelf_done) ? patch.shelf_done : (Array.isArray(state.shelf_done) ? state.shelf_done : []);
    if (!doneList.some((item) => cleanBook(item?.title) === book)) {
      const noteCount = (Array.isArray(state.notes) ? state.notes : []).filter(
        (note) => cleanBook(note?.book) === book
      ).length;
      patch.shelf_done = [
        ...doneList,
        { title: book, finished_at: today, notes: noteCount + (noteText ? 1 : 0) },
      ];
      details.push("已读完");
    }
    const effectiveReading = Array.isArray(patch.shelf_reading) ? patch.shelf_reading : inProgress;
    const remainingReading = effectiveReading.map(cleanBook).filter((title) => title && title !== book);
    patch.shelf_reading = remainingReading;
    const want = (Array.isArray(patch.shelf_want) ? patch.shelf_want : (Array.isArray(state.shelf_want) ? state.shelf_want : []))
      .map(cleanBook)
      .filter(Boolean);
    const readingSameBook = !state.current_book || cleanBook(state.current_book) === book;
    if (readingSameBook) {
      if (remainingReading.length > 0) {
        patch.current_book = remainingReading[0];
        patch.daily_question = null;
      } else if (want[0]) {
        patch.current_book = want[0];
        patch.shelf_reading = [want[0]];
        patch.shelf_want = want.slice(1);
        patch.daily_question = null;
      } else {
        patch.current_book = null;
        patch.daily_question = null;
      }
    }
  }

  return { patch, details };
}

/** 育儿：把对话里的身高体重写进成长曲线；同一天再次记录时覆盖当天，避免重复点。 */
export function buildParentingGrowthPatch(state, data, today) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(data?.date || "")) ? String(data.date) : today;
  const height = Math.max(0, Math.min(250, toNumber(data?.height_cm) ?? 0));
  const weight = Math.max(0, Math.min(200, toNumber(data?.weight_kg) ?? 0));
  if (!height && !weight) return null;
  const parenting = state?.parenting && typeof state.parenting === "object" ? state.parenting : {};
  const records = Array.isArray(parenting.growth) ? parenting.growth : [];
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    height_cm: height > 0 ? Math.round(height * 10) / 10 : null,
    weight_kg: weight > 0 ? Math.round(weight * 10) / 10 : null,
    note: cleanText(data?.note, 120),
    created_at: new Date().toISOString(),
  };
  const growth = [...records.filter((item) => item && item.date !== date), record]
    .sort((a, b) => String(a?.date || "").localeCompare(String(b?.date || "")))
    .slice(-200);
  const detail = [
    date,
    record.height_cm ? `身高 ${record.height_cm} cm` : "",
    record.weight_kg ? `体重 ${record.weight_kg} kg` : "",
  ].filter(Boolean).join(" · ");
  // 只回传 growth，state 端会与 child 等其它育儿字段深合并。
  return { patch: { parenting: { growth } }, detail, record };
}

/** 自定义搭子的数值追踪模块：把对话里明确报出的数值追加成一条记录。 */
export function buildModuleEntryPatch(state, module, data) {
  if (!module || module.type !== "tracker" || !module.id) return null;
  let value = toNumber(data?.value);
  // 模型偶尔会把单位一起写进 value（如「69.5kg」），只取前面的数字。
  if (value == null && typeof data?.value === "string") {
    const match = data.value.match(/-?\d+(?:\.\d+)?/);
    if (match) value = Number(match[0]);
  }
  if (value == null || !Number.isFinite(value)) return null;
  const moduleData = state?.module_data?.[module.id] && typeof state.module_data[module.id] === "object"
    ? state.module_data[module.id]
    : {};
  const entries = Array.isArray(moduleData.entries) ? moduleData.entries : [];
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    value: Math.round(value * 100) / 100,
    note: cleanText(data?.note, 80),
    created_at: new Date().toISOString(),
  };
  return {
    // 只回传这个模块的数据，state 端会与模块里的其它字段深合并。
    patch: { module_data: { [module.id]: { ...moduleData, entries: [...entries, entry].slice(-500) } } },
    detail: `${module.label || module.metric || "数值"} ${entry.value}${module.unit ? ` ${module.unit}` : ""}`,
    entry,
  };
}

/** 家庭医生：把主聊天里报出的家人健康指标记入家庭健康档案。 */
export function buildFamilyHealthPatch(state, data, today) {
  const health = state?.family_doctor && typeof state.family_doctor === "object" ? state.family_doctor : {};
  const members = Array.isArray(health.members) ? health.members.filter(Boolean) : [];
  const records = Array.isArray(health.records) ? health.records.filter(Boolean) : [];
  const metrics = (Array.isArray(data?.metrics) ? data.metrics : [])
    .slice(0, 8)
    .map((metric) => ({
      type: cleanText(metric?.type || "other", 24) || "other",
      label: cleanText(metric?.label || "指标", 20) || "指标",
      value: cleanText(metric?.value, 40),
      unit: cleanText(metric?.unit, 16),
      note: cleanText(metric?.note, 80),
    }))
    .filter((metric) => metric.value);
  if (metrics.length === 0) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(data?.date || "")) ? String(data.date) : today;
  const memberName = cleanText(data?.member_name, 20);
  const match = memberName
    ? members.find((member) => {
        const name = cleanText(member?.name, 20);
        const relation = cleanText(member?.relation, 20);
        return (name && (name.includes(memberName) || memberName.includes(name)))
          || (relation && (relation.includes(memberName) || memberName.includes(relation)));
      })
    : null;
  let nextMembers = members;
  let memberId = match?.id || members[0]?.id || "";
  if (!memberId) {
    memberId = `family_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    nextMembers = [
      ...members,
      {
        id: memberId,
        name: memberName || "家人",
        relation: memberName || "",
        birth_date: "",
        gender: "",
        blood_type: "",
        allergies: "",
        conditions: "",
        medical_history: "",
        created_at: new Date().toISOString(),
      },
    ].slice(-30);
  }
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    member_id: memberId,
    date,
    metrics,
    note: cleanText(data?.note, 200),
    source: "manual",
    created_at: new Date().toISOString(),
  };
  const nextRecords = [...records, record]
    .sort((a, b) => String(a?.date || "").localeCompare(String(b?.date || "")))
    .slice(-150);
  const detail = [
    date,
    ...metrics.map((metric) => `${metric.label} ${metric.value}${metric.unit ? ` ${metric.unit}` : ""}`),
  ].join(" · ");
  const familyPatch = { records: nextRecords };
  if (nextMembers !== members) familyPatch.members = nextMembers;
  return { patch: { family_doctor: familyPatch }, detail, record };
}

/** 家庭健康：把主聊天里明确说出的在服药物写进用药管理。 */
export function buildFamilyHealthMedicationPatch(state, data, today) {
  const health = state?.family_doctor && typeof state.family_doctor === "object" ? state.family_doctor : {};
  const members = Array.isArray(health.members) ? health.members.filter(Boolean) : [];
  const medications = Array.isArray(health.medications) ? health.medications.filter(Boolean) : [];
  const name = cleanText(data?.name, 40);
  if (!name) return null;
  const memberName = cleanText(data?.member_name, 20);
  const match = memberName
    ? members.find((member) => {
        const memberLabel = cleanText(member?.name, 20);
        const relation = cleanText(member?.relation, 20);
        return (memberLabel && (memberLabel.includes(memberName) || memberName.includes(memberLabel)))
          || (relation && (relation.includes(memberName) || memberName.includes(relation)));
      })
    : null;
  let nextMembers = members;
  let memberId = match?.id || members[0]?.id || "";
  if (!memberId) {
    memberId = `family_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    nextMembers = [
      ...members,
      {
        id: memberId,
        name: memberName || "家人",
        relation: memberName || "",
        birth_date: "",
        gender: "",
        blood_type: "",
        allergies: "",
        conditions: "",
        medical_history: "",
        created_at: new Date().toISOString(),
      },
    ].slice(-30);
  }
  const times = (Array.isArray(data?.times) ? data.times : String(data?.times || "").split(/[、,，\s]+/))
    .map((time) => cleanText(time, 5))
    .filter(Boolean)
    .slice(0, 6);
  const status = ["active", "prn", "paused", "stopped"].includes(data?.status) ? data.status : "active";
  const dateOk = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "");
  const med = {
    id: `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    member_id: memberId,
    name,
    dose: cleanText(data?.dose, 40),
    frequency: cleanText(data?.frequency, 40),
    times,
    purpose: cleanText(data?.purpose, 120),
    status,
    start_date: dateOk(data?.start_date) || today,
    end_date: dateOk(data?.end_date),
    notes: cleanText(data?.notes, 200),
    created_at: new Date().toISOString(),
  };
  const familyPatch = { medications: [...medications, med].slice(-80) };
  if (nextMembers !== members) familyPatch.members = nextMembers;
  const detail = [med.name, med.dose, med.frequency].filter(Boolean).join(" · ");
  return { patch: { family_doctor: familyPatch }, detail, med };
}
