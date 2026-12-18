import test from "node:test";
import assert from "node:assert/strict";
import {
  bookCoverTheme,
  classifyReadingNote,
  composeExcerptReplyText,
  extractBookFromText,
  extractPageFromText,
  fallbackBookProfile,
  fallbackExcerptReply,
  fallbackNoteReview,
  hasReadingReply,
  isDeepReadingExchange,
  readingNoteTypeLabel,
  readingProgressPct,
  sanitizeBookProfile,
  sanitizeExcerptReply,
  sanitizeNoteReview,
  sanitizeReadingComment,
  summarizeReadingUserContext,
} from "./readingStudio.js";
import { buildNoteCommentPatch, buildNoteReplyPatch, buildReadingNoteAddPatch } from "./buddyCapturePatch.js";

test("读书笔记能区分写想法与存摘抄，并兼容旧笔记字段", () => {
  assert.equal(classifyReadingNote({ kind: "excerpt", quote: "原文", text: "原文" }), "excerpt");
  assert.equal(classifyReadingNote({ source: "page_image", text: "书页" }), "excerpt");
  assert.equal(classifyReadingNote({ text: "想法", quote: "一段原文" }), "thought");
  assert.equal(classifyReadingNote({ quote: "只有摘抄", text: "只有摘抄" }), "excerpt");
  assert.equal(classifyReadingNote({ kind: "thought", text: "我的想法" }), "thought");
  assert.equal(readingNoteTypeLabel({ kind: "excerpt", page: "52" }), "存摘抄 · 第 52 页");
  assert.equal(readingNoteTypeLabel({ kind: "deep_dialogue" }), "深度共读");
  assert.equal(readingNoteTypeLabel({ source: "quick_thought", kind: "thought" }), "写想法");
});

test("从书页文字里提取页码与书名", () => {
  assert.equal(extractPageFromText("这段话出自第 52 页"), "52");
  assert.equal(extractPageFromText("《人类简史》读到 120 页"), "120");
  assert.equal(extractPageFromText("没有页码"), "");
  assert.equal(extractBookFromText("摘自《置身事内》第 12 页"), "置身事内");
  assert.equal(extractBookFromText("没有书名"), "");
});

test("深度共读识别只挑出真正有展开的对话", () => {
  const longReply = "你提到的这个角度很关键。站在书的角度看，作者并不是简单地否定记忆，而是在追问我们如何借助空间安放过去。再往深处想，这其实牵涉到人与时间的关系：当熟悉的空间消失，记忆还能依附在哪里？你在《空间的诗学》里读到的这一段，正好和你之前写下的想法形成呼应。".repeat(2);
  assert.equal(
    isDeepReadingExchange({ text: "为什么家宅会让人感到安心？我觉得它不只是物理空间", reply: longReply }),
    true
  );
  assert.equal(isDeepReadingExchange({ text: "今天读了30分钟", reply: longReply }), false);
  assert.equal(
    isDeepReadingExchange({ text: "为什么家宅会让人感到安心？", reply: "已记录读书进度。" }),
    false
  );
  assert.equal(
    isDeepReadingExchange({ text: "把《人类简史》放到书架", reply: longReply, data: { buddy_receipt: { kind: "reading_update_progress" } } }),
    false
  );
});

test("摘抄回应清洗支持连贯成段的 reply，也兼容旧五段式结构与空兜底", () => {
  const modern = sanitizeExcerptReply({
    reply: "赫拉利在《人类简史》里讨论认知革命时，把八卦与共同相信的故事联系起来。\n\n你的摘抄正落在「想象的秩序」这条主线上。",
    question: "如果公司故事没人再相信，它还剩下什么？",
  });
  assert.equal(hasReadingReply(modern), true);
  assert.match(modern.reply, /认知革命/);
  assert.match(modern.reply, /想象的秩序/);
  const modernText = composeExcerptReplyText(modern);
  assert.match(modernText, /留给你的问题/);

  const legacy = sanitizeExcerptReply({
    summary: "这段在说记忆与空间",
    book_lens: "作者借家宅讨论记忆如何依附空间。",
    higher_view: "更高维度：空间是自我的外延。",
    reader_link: "你之前也写到院子。",
    question: "如果搬家，你会带走什么？",
  });
  assert.equal(legacy.deeper_lens, "更高维度：空间是自我的外延。");
  assert.equal(legacy.personal_link, "你之前也写到院子。");
  const legacyText = composeExcerptReplyText(legacy);
  assert.match(legacyText, /站在书的角度/);
  assert.match(legacyText, /再往深处想/);
  assert.match(legacyText, /与你的连接/);

  const fallback = fallbackExcerptReply({ book: "人类简史", quote: "想象的秩序塑造了我们的欲望。", page: "52" });
  assert.equal(hasReadingReply(fallback), false);
  assert.equal(fallback.reply, "");
});

test("笔记回顾与评论结构清洗可用，AI 不可用时不再编造形式化回应", () => {
  const review = sanitizeNoteReview({ reply: "再读时发现你更在意记忆的载体。", question: "如果搬走，哪个角落最难带走？" });
  assert.match(review.reply, /记忆的载体/);
  assert.match(review.question, /角落/);
  const fallback = fallbackNoteReview({ note: { book: "空间的诗学", quote: "家宅是记忆的容器", text: "家宅是记忆的容器" } });
  assert.equal(fallback.reply, "");
  assert.equal(fallback.question, "");
  const comment = sanitizeReadingComment({ role: "buddy", text: "  一段回顾  ", at: "" });
  assert.equal(comment.role, "buddy");
  assert.equal(comment.text, "一段回顾");
  assert.ok(comment.id.startsWith("cmt_"));
});

test("书籍简介清洗与兜底不会把不确定内容当成事实", () => {
  const profile = sanitizeBookProfile({
    known: true,
    author: "尤瓦尔·赫拉利",
    category: "历史",
    one_line: "从认知革命到科技时代，回看智人如何走到今天。",
    summary: "全书从认知革命、农业革命、人类的融合统一到科学革命展开，讨论想象秩序如何塑造社会，也反思进步的代价。",
    themes: ["认知革命", "想象秩序", "农业革命"],
    key_ideas: [{ title: "想象秩序", detail: "陌生人能协作，是因为共享故事。" }, "进步的代价"],
    reader_fit: "想理解人类社会的长时段读者",
  }, "人类简史");
  assert.equal(profile.known, true);
  assert.equal(profile.title, "人类简史");
  assert.equal(profile.key_ideas.length, 2);
  const fallback = fallbackBookProfile("一本很冷门的书");
  assert.equal(fallback.known, false);
  assert.ok(fallback.summary.includes("简介暂时没有读到"));
  assert.equal(sanitizeBookProfile({ known: false, summary: "" }, "X").known, false);
});

test("读书笔记新增摘抄字段与评论追加可以落进状态", () => {
  const added = buildReadingNoteAddPatch(
    { current_book: "人类简史", notes: [] },
    {
      text: "想象的秩序塑造了我们的欲望。",
      quote: "想象的秩序塑造了我们的欲望。",
      kind: "excerpt",
      source: "excerpt_photo",
      book: "人类简史",
      page: "52",
      image_url: "/uploads/page.png",
      reply: "站在书的角度：……",
      ai_reply: { summary: "要点", book_lens: "书的角度", deeper_lens: "更高维度", personal_link: "与你相关", question: "然后呢？" },
    },
    "2026-12-18"
  );
  assert.ok(added);
  assert.equal(added.record.kind, "excerpt");
  assert.equal(added.record.page, "52");
  assert.equal(added.record.ai_reply.book_lens, "书的角度");
  const state = { notes: added.patch.notes };
  const commented = buildNoteCommentPatch(state, 0, { role: "user", text: "重读时觉得这句话更贴近算法推荐。" });
  assert.ok(commented);
  assert.equal(commented.patch.notes[0].comments.length, 1);
  assert.equal(commented.patch.notes[0].comments[0].text, "重读时觉得这句话更贴近算法推荐。");
  const reviewed = buildNoteCommentPatch({ notes: commented.patch.notes }, 0, { role: "buddy", kind: "review", text: "回看这条笔记，你把它和当下连接起来了。" });
  assert.equal(reviewed.patch.notes[0].comments.length, 2);
  assert.equal(reviewed.patch.notes[0].comments[1].role, "buddy");
});

test("用户阅读画像上下文会带上书架、摘抄、想法与评论", () => {
  const context = summarizeReadingUserContext({
    state: {
      current_book: "人类简史",
      shelf_reading: ["人类简史", "置身事内"],
      shelf_want: ["活着"],
      reading_progress: { 人类简史: 120 },
      reading_totals: { 人类简史: 400 },
      notes: [
        { book: "人类简史", kind: "thought", text: "想象秩序这个概念很有意思" },
        { book: "人类简史", kind: "excerpt", quote: "想象的秩序塑造了我们的欲望", comments: [{ role: "user", text: "原来消费也在故事里" }] },
      ],
      book_profiles: {
        人类简史: { summary: "从认知革命讲到科学革命，讨论智人如何协作。" },
      },
    },
    answers: { book: "人类简史", mins: "30 分钟", genre: "社科历史" },
  });
  assert.match(context, /阅读偏好：社科历史/);
  assert.match(context, /《人类简史》第 120\/400 页/);
  assert.match(context, /想法「想象秩序这个概念很有意思」/);
  assert.match(context, /摘抄「想象的秩序塑造了我们的欲望」/);
  assert.match(context, /最新评论「原来消费也在故事里」/);
  assert.match(context, /当前这本书的简介/);
});

test("图书馆封面与进度辅助保持稳定", () => {
  const a = bookCoverTheme("人类简史");
  const b = bookCoverTheme("人类简史");
  assert.deepEqual(a, b);
  assert.match(a.cover, /^#[0-9a-f]{6}$/i);
  assert.equal(readingProgressPct(120, 400), 30);
  assert.equal(readingProgressPct(0, 0), 0);
  assert.equal(readingProgressPct(500, 400), 100);
});

test("写想法反馈支持新的成段回应并兼容旧五段式，空兜底不会伪装成分析", async () => {
  const mod = await import("./readingStudio.js");
  assert.equal(typeof mod.composeThoughtFeedbackText, "function");
  const response = mod.sanitizeExcerptReply({
    reply: "你在《人类简史》里抓住的「共同相信的故事」，正是赫拉利解释智人为何能跨过血缘规模协作的关键。\n\n不过他随后也追问了这套秩序如何反过来塑造欲望。",
    question: "哪个共同故事最常影响你的选择？",
  });
  assert.equal(mod.hasReadingReply(response), true);
  const text = mod.composeThoughtFeedbackText(response);
  assert.match(text, /人类简史/);
  assert.match(text, /赫拉利/);
  assert.match(text, /留给你的问题/);

  const legacy = mod.sanitizeExcerptReply({
    summary: "你注意到故事塑造了欲望",
    book_lens: "书中把想象秩序与欲望连在一起，作者可能会赞同并补充这一点。",
    deeper_lens: "更高处看，这是自由意志与集体叙事的问题。",
    personal_link: "你正在读这一章，这个念头和你的消费经验有关。",
    question: "哪个故事最常影响你的选择？",
  });
  const legacyText = mod.composeThoughtFeedbackText(legacy);
  assert.match(legacyText, /想法的回声/);
  assert.match(legacyText, /书会怎样回应/);
  assert.match(legacyText, /再往高处想/);
  assert.match(legacyText, /与你此刻的连接/);

  const fallback = mod.fallbackThoughtFeedback({ book: "人类简史", thought: "语言让陌生人合作" });
  assert.equal(mod.hasReadingReply(fallback), false);
  assert.equal(fallback.reply, "");
});

test("笔记回应可以单独重写，并保留原文与评论", () => {
  const state = {
    notes: [
      {
        id: "n1",
        text: "语言让陌生人合作",
        book: "人类简史",
        comments: [{ role: "user", text: "原评论" }],
        reply: "旧的回应",
        ai_reply: { summary: "旧结构" },
      },
    ],
  };
  const result = buildNoteReplyPatch(state, 0, {
    reply: "新的成段回应\n\n留给你的问题：然后呢？",
    ai_reply: { reply: "新的成段回应", question: "然后呢？" },
  });
  assert.ok(result);
  assert.equal(result.patch.notes[0].text, "语言让陌生人合作");
  assert.equal(result.patch.notes[0].comments.length, 1);
  assert.match(result.patch.notes[0].reply, /新的成段回应/);
  assert.equal(result.patch.notes[0].ai_reply.reply, "新的成段回应");
  assert.equal(result.patch.notes[0].ai_reply.question, "然后呢？");
});
