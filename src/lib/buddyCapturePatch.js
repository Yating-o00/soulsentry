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
