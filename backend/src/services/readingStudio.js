// 读书搭子阅读工作台后端：
// - 摘抄/书页上传后的专业回应（站在书的角度 + 更高维度 + 与读者连接）
// - 笔记再次评论后的回顾回应
// - 图书馆每本书的详情与摘要
// AI 输出全部经过白名单清洗；AI 不可用时给出诚实、可用的本地兜底，不编造原文或作者。

import { invokeKimiText, FAST_TEXT_MODELS } from "../lib/kimi.js";
import {
  classifyReadingNote,
  cleanBookName,
  composeExcerptReplyText,
  composeThoughtFeedbackText,
  fallbackBookProfile,
  fallbackExcerptReply,
  fallbackNoteReview,
  fallbackThoughtFeedback,
  readingCleanMultiline,
  readingCleanText,
  sanitizeBookProfile,
  sanitizeExcerptReply,
  sanitizeNoteReview,
  summarizeReadingUserContext,
} from "../../../shared/readingStudio.js";

const SYSTEM_PROMPT = "你是读书搭子的阅读工作台助手。你既懂书，也认真了解眼前这位读者：读过ta的阅读档案、书架、进度、过往想法与摘抄。你只基于可靠常识和用户提供的内容交流，不编造原文、页码、作者或情节；不确定的地方明确说明。你输出严格 JSON，不要 markdown 代码块或解释。";

function recentBookNotes(state, book, limit = 4) {
  const notes = (Array.isArray(state?.notes) ? state.notes : [])
    .filter((note) => note && typeof note === "object" && cleanBookName(note.book) === cleanBookName(book))
    .slice(-limit)
    .reverse();
  return notes
    .map((note) => {
      const category = classifyReadingNote(note);
      const body = category === "excerpt"
        ? `摘抄「${readingCleanText(note.quote || note.text, 60)}」`
        : `想法「${readingCleanText(note.text, 60)}」`;
      return body;
    })
    .join("；");
}

function buildExcerptPrompt({ state, answers, book, quote, page, thought }) {
  const title = cleanBookName(book) || cleanBookName(state?.current_book) || "在读的书";
  const userContext = summarizeReadingUserContext({ state, answers });
  const previousNotes = recentBookNotes(state, title, 4);
  return `读者与阅读档案：${userContext || "（暂无更多档案）"}
${previousNotes ? `读者在《${title}》留下的内容：${previousNotes}\n` : ""}当前书籍：《${title}》
${page ? `读者标注的页码：第 ${readingCleanText(page, 12)} 页\n` : ""}读者上传/摘录的原文：
「${readingCleanMultiline(quote, 2200)}」
${thought ? `读者顺手写下的感受：「${readingCleanText(thought, 300)}」\n` : ""}
请给出一段专业、具体、真正与这位读者相连的回应，按下面四层组织：
1. summary：一句话点出这段摘抄在讲什么、最关键的意味（30字内）。
2. book_lens：站在书的角度——作者为什么在这里这样写？这段在全书主题、论证、人物或结构里可能承担什么作用？它可能在回应什么、又有什么局限？要具体谈到这段话本身；不确定具体章节或情节时就基于文本与通行理解来分析，绝不编造原文、页码或作者原话。
3. deeper_lens：站在更高维度——把这段话抽离出这本书，联系更普遍的问题、跨学科视角、时代背景或反例，指出其中的洞见与张力，把用户的思考往深处推一层。
4. personal_link：结合这位读者的书架、进度、阅读偏好、过往想法/摘抄/评论，说明这段文字为什么可能在此刻与ta有关；如果档案很少，就从这段摘抄可能触动的经验切入，不要硬套或编造用户的经历。
5. question：一个值得用户带走、能继续回味的开放问题（30字内）。
语气像一个真正读过很多书、也认真听用户说话的朋友，不堆术语，不空泛夸奖，不写行动打卡清单。长度：summary 20-35字，book_lens 80-140字，deeper_lens 100-170字，personal_link 70-130字，question 15-30字。

只输出严格 JSON：
{"summary":"...","book_lens":"...","deeper_lens":"...","personal_link":"...","question":"..."}`;
}

export async function respondToReadingExcerpt({
  state = {},
  answers = {},
  book = "",
  quote = "",
  page = "",
  thought = "",
} = {}) {
  const safeQuote = readingCleanMultiline(quote, 2200);
  const safeBook = cleanBookName(book) || cleanBookName(state?.current_book) || "在读的书";
  const safePage = readingCleanText(page, 12);
  const safeThought = readingCleanText(thought, 300);
  const fallback = fallbackExcerptReply({ book: safeBook, quote: safeQuote, page: safePage });
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildExcerptPrompt({ state, answers, book: safeBook, quote: safeQuote, page: safePage, thought: safeThought }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2200,
      fetchTimeout: 30000,
    });
    const response = sanitizeExcerptReply(result);
    if (!response.book_lens && !response.deeper_lens && !response.personal_link) throw new Error("摘抄回应内容为空");
    if (!response.book_lens) response.book_lens = fallback.book_lens;
    if (!response.deeper_lens) response.deeper_lens = fallback.deeper_lens;
    if (!response.personal_link) response.personal_link = fallback.personal_link;
    if (!response.summary) response.summary = fallback.summary;
    if (!response.question) response.question = fallback.question;
    return {
      response,
      reply: composeExcerptReplyText(response),
      source: "ai",
    };
  } catch (error) {
    console.warn("[reading-studio] 摘抄回应降级为本地参考:", error?.message || error);
    return {
      response: fallback,
      reply: composeExcerptReplyText(fallback),
      source: "fallback",
    };
  }
}

function buildThoughtPrompt({ state, answers, book, thought }) {
  const title = cleanBookName(book) || cleanBookName(state?.current_book) || "在读的书";
  const userContext = summarizeReadingUserContext({ state, answers });
  const previousNotes = recentBookNotes(state, title, 4);
  return `读者与阅读档案：${userContext || "（暂无更多档案）"}
${previousNotes ? `读者在《${title}》留下的内容：${previousNotes}\n` : ""}当前书籍：《${title}》
读者刚刚写下的想法：
「${readingCleanMultiline(thought, 1200)}」

请给这条想法一个真诚、有深度、且真正读过这本书的回应。不要空泛夸奖，也不要只复述读者的原话，分五层输出：
1. summary（想法的回声）：用自己的话点出这个念头里最有价值的洞察、隐含前提或还可以再往前推一步的地方（30-45字）。
2. book_lens（书会怎样回应）：站在《${title}》的角度，这个想法和书里的主题、论证、人物或写作语境如何呼应、补充或分歧？如果作者在场，ta 可能赞同什么、补充什么、又会提出什么反问？要具体贴合这条想法；基于可靠常识与文本本身分析，绝不编造原文、页码、情节或作者原话，不确定时明确说这是你的理解。
3. deeper_lens（再往高处想）：把这条想法从书里抽离出来，联系更普遍的问题、另一种视角、反例或跨学科思考，指出其中的洞见与张力，把思考再推深一层（100-170字）。
4. personal_link（与你此刻的连接）：结合这位读者的书架、阅读进度、阅读偏好、过往想法/摘抄/评论，说明这个念头为什么值得继续追、为什么可能在此刻出现；档案不足时从想法本身切入，不要硬套或编造读者的经历。
5. question（留给你的问题）：一个能继续追问、真正有张力的开放问题（30字内）。
语气像一个真正读过很多书、也认真听读者说话的朋友；不堆术语，不写行动打卡清单。长度：summary 30-45字，book_lens 90-150字，deeper_lens 100-170字，personal_link 70-130字，question 15-30字。

只输出严格 JSON：
{"summary":"...","book_lens":"...","deeper_lens":"...","personal_link":"...","question":"..."}`;
}

export async function respondToReadingThought({
  state = {},
  answers = {},
  book = "",
  thought = "",
} = {}) {
  const safeThought = readingCleanMultiline(thought, 1200);
  const safeBook = cleanBookName(book) || cleanBookName(state?.current_book) || "在读的书";
  const fallback = fallbackThoughtFeedback({ book: safeBook, thought: safeThought });
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildThoughtPrompt({ state, answers, book: safeBook, thought: safeThought }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2200,
      fetchTimeout: 30000,
    });
    const response = sanitizeExcerptReply(result);
    if (!response.book_lens && !response.deeper_lens && !response.personal_link) throw new Error("想法回应内容为空");
    if (!response.book_lens) response.book_lens = fallback.book_lens;
    if (!response.deeper_lens) response.deeper_lens = fallback.deeper_lens;
    if (!response.personal_link) response.personal_link = fallback.personal_link;
    if (!response.summary) response.summary = fallback.summary;
    if (!response.question) response.question = fallback.question;
    return {
      response,
      reply: composeThoughtFeedbackText(response),
      source: "ai",
    };
  } catch (error) {
    console.warn("[reading-studio] 想法回应降级为本地参考:", error?.message || error);
    return {
      response: fallback,
      reply: composeThoughtFeedbackText(fallback),
      source: "fallback",
    };
  }
}

function buildNoteReviewPrompt({ state, answers, note }) {
  const userContext = summarizeReadingUserContext({ state, answers });
  const book = cleanBookName(note?.book) || cleanBookName(state?.current_book) || "在读的书";
  const category = classifyReadingNote(note);
  const comments = (Array.isArray(note?.comments) ? note.comments : [])
    .filter((item) => item && item.text)
    .slice(-6)
    .map((item) => `${item.role === "buddy" ? "读书搭子" : "读者"}：${readingCleanText(item.text, 240)}`)
    .join("\n");
  return `读者与阅读档案：${userContext || "（暂无更多档案）"}
书：《${book}》
这条笔记的类型：${category === "excerpt" ? "摘抄" : "想法"}
${category === "excerpt" ? `摘抄原文：「${readingCleanMultiline(note?.quote || note?.text, 1200)}」\n` : `读者当时的想法：「${readingCleanMultiline(note?.text, 1200)}」\n`}
${note?.page ? `页码：第 ${readingCleanText(note.page, 12)} 页\n` : ""}${note?.reply ? `当时留下的回应：「${readingCleanText(note.reply, 600)}」\n` : ""}${comments ? `这条笔记下的评论（按时间顺序）：\n${comments}\n` : ""}
用户现在希望再次回顾这条笔记。请写一段 100-220 字的回顾回应：
- 先具体接住这条笔记或最新评论里最关键的一个点，让用户感到你认真读过；
- 再补一个新的角度：可以回到原书语境，也可以拉到更高维度，或指出用户前后想法之间的一点变化/张力；
- 不要复述整段原文，不要空泛夸奖，不编造作者原话、页码或用户没有说过的经历；
- 语言温和、有思考密度，像共读朋友写下的一段批注。
再给一个简短的开放问题（30字内），帮用户继续往下想。
只输出严格 JSON：{"reply":"...","question":"..."}`;
}

export async function reviewReadingNote({ state = {}, answers = {}, note = {} } = {}) {
  const safeNote = note && typeof note === "object" ? note : {};
  const latestUserComment = [...(Array.isArray(safeNote.comments) ? safeNote.comments : [])]
    .reverse()
    .find((item) => item?.role !== "buddy" && item?.text)?.text || "";
  const fallback = fallbackNoteReview({ note: safeNote, latestComment: latestUserComment });
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildNoteReviewPrompt({ state, answers, note: safeNote }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1200,
      fetchTimeout: 26000,
    });
    const response = sanitizeNoteReview(result);
    if (!response.reply) throw new Error("回顾回应为空");
    if (!response.question) response.question = fallback.question;
    return { ...response, source: "ai" };
  } catch (error) {
    console.warn("[reading-studio] 笔记回顾降级为本地参考:", error?.message || error);
    return { ...fallback, source: "fallback" };
  }
}

function buildBookProfilePrompt({ state, answers, book }) {
  const title = cleanBookName(book);
  const userContext = summarizeReadingUserContext({ state, answers });
  const notes = recentBookNotes(state, title, 4);
  return `请为《${title}》生成一份图书馆卡片式的书籍详情与摘要。
${userContext ? `读者档案（仅用于理解这本书和读者的关系，不要据此编造书的内容）：${userContext}\n` : ""}${notes ? `读者在这本书下留下的内容（仅用于辨认书名，不要当成本书事实）：${notes}\n` : ""}
要求：
- 只写你确定的公开常识；不确定的作者、国别、年代、奖项等留空字符串，不猜测。
- summary 要准确概括这本书讲什么：核心主题、主要内容/叙事或论证结构、读它能获得什么；不要写成空泛推荐语，不要编造具体章节、页码或原文引文。
- 如果你无法可靠辨认这本书（例如不是常见出版物、书名过于模糊），known 设为 false，并在 one_line / summary 中坦诚说明暂时没有可靠简介，可以在用户自己的笔记与摘抄里回顾。
- 语气清晰、具体、有编辑质感，不夸张营销。
只输出严格 JSON：
{
  "known": true 或 false,
  "author": "作者（不确定留空）",
  "category": "文学 / 社科 / 历史 / 商业 / 心理 / 科普 / 哲学 / 其他，选一个（不确定留空）",
  "one_line": "一句话介绍这本书（40字内）",
  "summary": "书籍摘要（150-240字）",
  "themes": ["3-5 个主题或关键词（12字内）"],
  "key_ideas": [{"title": "核心观点或线索（12字内）", "detail": "一句说明（50字内）"}],
  "reader_fit": "适合怎样的读者（40字内）"
}`;
}

export async function generateBookProfile({ state = {}, answers = {}, book = "" } = {}) {
  const title = cleanBookName(book);
  if (!title) {
    const error = new Error("先告诉我书名");
    error.status = 400;
    throw error;
  }
  const fallback = fallbackBookProfile(title);
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildBookProfilePrompt({ state, answers, book: title }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1800,
      fetchTimeout: 28000,
    });
    const profile = sanitizeBookProfile(result, title);
    if (!profile.known || (!profile.one_line && !profile.summary)) {
      return { profile: { ...fallback, ...profile, known: false }, source: "fallback" };
    }
    return { profile, source: "ai" };
  } catch (error) {
    console.warn("[reading-studio] 书籍简介降级为本地参考:", error?.message || error);
    return { profile: fallback, source: "fallback" };
  }
}

export { buildExcerptPrompt, buildNoteReviewPrompt, buildBookProfilePrompt, buildThoughtPrompt };
