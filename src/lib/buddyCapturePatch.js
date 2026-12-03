// 搭子对话 capture 的纯数据变换：只处理 state patch，不依赖网络与浏览器环境，便于单测。
// 由 buddyCapture.js 调用；协同 Agent 的书架写回在后端另有等价实现。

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

/** 读书：分钟数 / 笔记 / 书单入架 / 读完 / 换读，一次合并成一个 state patch */
export function buildReadingPatch(state, data, today) {
  const patch = {};
  const details = [];
  const book = cleanBook(data.book);
  const currentBook = book || cleanBook(state.current_book) || "在读的书";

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
    const existing = new Set([cleanBook(state.current_book), ...want, ...done].filter(Boolean));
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
    details.unshift(`《${book}》`);
  }

  const noteText = cleanText(data.summary, 80) || cleanText(data.quote, 120);
  if (noteText) {
    const notes = Array.isArray(state.notes) ? state.notes : [];
    const last = notes[notes.length - 1];
    const duplicated = last && last.day === today && last.text === noteText;
    if (!duplicated) {
      patch.notes = [
        ...notes,
        {
          text: noteText,
          ...(cleanText(data.quote, 120) ? { quote: cleanText(data.quote, 120) } : {}),
          book: currentBook,
          day: today,
          reply: "",
          question: "",
          source: "chat",
        },
      ].slice(-200);
      details.push("已存入读书笔记");
    }
  }

  if (data.finished === true && book) {
    const doneList = Array.isArray(state.shelf_done) ? state.shelf_done : [];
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
    const want = Array.isArray(state.shelf_want) ? state.shelf_want : [];
    const readingSameBook = !state.current_book || cleanBook(state.current_book) === book;
    if (readingSameBook && want[0]) {
      patch.current_book = want[0];
      patch.shelf_want = want.slice(1);
      patch.daily_question = null;
    }
  }

  return { patch, details };
}
