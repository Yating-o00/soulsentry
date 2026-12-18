// 读书搭子阅读工作台后端：
// - 想法/摘抄回应：基于书的真实内容、更广的知识储备与读者阅读轨迹，写一段具体、非模板化的回应
// - 笔记再次评论后的回顾回应
// - 图书馆每本书的详情与摘要
// AI 输出全部经过白名单清洗；AI 不可用时不再编造形式化论述，由前端提示稍后重新请搭子回应。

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
  hasReadingReply,
  readingCleanMultiline,
  readingCleanText,
  sanitizeBookProfile,
  sanitizeExcerptReply,
  sanitizeNoteReview,
  summarizeReadingUserContext,
} from "../../../shared/readingStudio.js";

const SYSTEM_PROMPT = "你是读书搭子，一位真正博览群书、重视事实的共读伙伴：熟悉中外文学、历史、哲学、社科、科普与商业著作，能准确调动作者、时代背景、核心论证/叙事、关键人物与概念等知识，也认真了解眼前这位读者。你只讲你确知的书中内容，不编造原文、页码、情节、人物或作者原话；不确定时坦诚说明或换用你确定的内容。你输出严格 JSON，不要 markdown 代码块或解释。";

const RESPONSE_STYLE_RULES = `写作要求：
- 像一位真正读过这本书、有见识又认真听读者说话的朋友；直接、具体、自然，不要论文腔、客服腔、讲书模板或作文模板。
- 不要写放到任何书上都能成立的套话，例如“把这本书放回这句话旁边看”“你的想法碰到了书里关心的主题”“我们如何确认自己理解的是作者的意思”“这是一种值得珍视的洞察”。
- 不要用“首先/其次/最后/总之”，不要小标题或条目编号；自然成段，段落之间用 \\n\\n 分隔。
- 调动知识储备时，只在确实相关且确定时引用其他著作、学者、历史或现实案例；不要为了显得博学而堆砌书名或术语。
- 回应中至少要有两处这本书的具体内容或确切知识（作者的核心论点、真实人物/概念/案例、写作背景、与相关著作或思想脉络的关联），不能只谈抽象的阅读方法或泛泛的抒情。
- 绝不编造原文引文、页码、情节、人物或作者原话。你确知的书中内容可以直接讲；只要有一点不确定，就换成你确定的内容，或明确说明这是你的理解。
- 使用简体中文（书名、作者与专名用通行译名）。`;

function recentBookNotes(state, book, limit = 4) {
  const notes = (Array.isArray(state?.notes) ? state.notes : [])
    .filter((note) => note && typeof note === "object" && cleanBookName(note.book) === cleanBookName(book))
    .slice(-limit)
    .reverse();
  return notes
    .map((note) => {
      const category = classifyReadingNote(note);
      const body = category === "excerpt"
        ? `摘抄「${readingCleanText(note.quote || note.text, 80)}」`
        : `想法「${readingCleanText(note.text, 80)}」`;
      const latestComment = (Array.isArray(note.comments) ? note.comments : [])
        .filter((item) => item?.text)
        .slice(-1)[0];
      return latestComment ? `${body}（评论：${readingCleanText(latestComment.text, 50)}）` : body;
    })
    .join("；")
    .slice(0, 900);
}

function findBookProfile(state, book) {
  const profiles = state?.book_profiles && typeof state.book_profiles === "object" && !Array.isArray(state.book_profiles)
    ? state.book_profiles
    : {};
  const target = cleanBookName(book);
  if (!target) return null;
  if (profiles[target] && typeof profiles[target] === "object") return profiles[target];
  const key = Object.keys(profiles).find((item) => cleanBookName(item) === target);
  return key && profiles[key] && typeof profiles[key] === "object" ? profiles[key] : null;
}

function describeBookKnowledge(state, book) {
  const title = cleanBookName(book) || "在读的书";
  const profile = findBookProfile(state, title);
  const bits = [];
  if (profile) {
    if (profile.author) bits.push(`作者：${readingCleanText(profile.author, 40)}`);
    if (profile.category) bits.push(`类别：${readingCleanText(profile.category, 20)}`);
    if (profile.one_line) bits.push(`一句话：${readingCleanText(profile.one_line, 100)}`);
    if (profile.summary) bits.push(`内容摘要：${readingCleanText(profile.summary, 360)}`);
    const themes = (Array.isArray(profile.themes) ? profile.themes : [])
      .map((item) => readingCleanText(item, 20))
      .filter(Boolean)
      .slice(0, 6);
    if (themes.length > 0) bits.push(`主题：${themes.join("、")}`);
    const ideas = (Array.isArray(profile.key_ideas) ? profile.key_ideas : [])
      .map((item) => {
        if (!item || typeof item !== "object") return readingCleanText(item, 40);
        const ideaTitle = readingCleanText(item.title, 30);
        const detail = readingCleanText(item.detail, 60);
        return [ideaTitle, detail].filter(Boolean).join("：");
      })
      .filter(Boolean)
      .slice(0, 5);
    if (ideas.length > 0) bits.push(`核心线索：${ideas.join("；")}`);
  }
  if (bits.length > 0) {
    return `图书馆里关于《${title}》的已知资料（可作为可靠依据，也可结合你自己的真实知识补充）：${bits.join("；")}`;
  }
  return `图书馆里还没有《${title}》的资料。请调动你自己的知识储备来辨认这本书；如果不确定书名或作者，坦诚说明，绝不编造。`;
}

function buildReadingContext({ state, answers, book }) {
  const title = cleanBookName(book) || cleanBookName(state?.current_book) || "在读的书";
  const sections = [];
  const userContext = summarizeReadingUserContext({ state, answers });
  if (userContext) sections.push(`读者与阅读档案：${userContext}`);
  sections.push(describeBookKnowledge(state, title));
  const previousNotes = recentBookNotes(state, title, 5);
  if (previousNotes) sections.push(`读者在《${title}》留下的其他笔记：${previousNotes}`);
  return { title, context: sections.join("\n") };
}

function buildExcerptPrompt({ state, answers, book, quote, page, thought }) {
  const { title, context } = buildReadingContext({ state, answers, book });
  return `你是读书搭子，正在《${title}》下和读者共读。
${context}

${page ? `读者标注的页码：第 ${readingCleanText(page, 12)} 页\n` : ""}读者上传/摘录的原文：
「${readingCleanMultiline(quote, 2200)}」
${thought ? `读者顺手写下的感受：「${readingCleanText(thought, 300)}」\n` : ""}
请给这段摘抄一段真正基于《${title}》实际内容和你的知识储备的回应，而不是形式化的泛泛之谈：
1. 先把这段摘抄放回原书语境：它在说什么，作者为什么这样写，它在全书的主题、论证、叙事或结构里起什么作用；调动你确知的作者、时代背景、核心问题、关键概念、真实人物或案例，具体讲清楚，而不是只复述文字。
2. 指出这段话真正有分量或值得警惕的地方：它的洞见、前提、局限或容易被误读之处，给出你的独立判断。
3. 联系更广的知识储备：在确实相关时，联系作者的其他著作、相关思想传统、其他真实著作或学者、历史或现实中的具体例子、跨学科视角，说明这段话如何与它们呼应、分歧或互补。
4. 如果你无法可靠辨认书名、作者或这段原文的出处：不要编造书里的内容，也不要写通用套话；坦诚说明不确定的地方，只就这段文字本身做具体回应。
5. 若上面的材料里有这位读者的书架、阅读进度、其他想法/摘抄/评论，可自然呼应其中一处真实内容；没有就不提，不要虚构读者经历。
${RESPONSE_STYLE_RULES}
长度：reply 约 220-400 字，通常 2-3 个自然段；question 为 15-35 字，具体、有张力、值得读者带回书里继续想。
只输出严格 JSON：{"reply":"...","question":"..."}`;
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
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildExcerptPrompt({ state, answers, book: safeBook, quote: safeQuote, page: safePage, thought: safeThought }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2600,
      fetchTimeout: 30000,
    });
    const response = sanitizeExcerptReply(result);
    if (!hasReadingReply(response)) throw new Error("摘抄回应内容为空");
    return {
      response,
      reply: composeExcerptReplyText(response),
      source: "ai",
    };
  } catch (error) {
    console.warn("[reading-studio] 摘抄回应暂时不可用:", error?.message || error);
    return {
      response: fallbackExcerptReply(),
      reply: "",
      source: "fallback",
      message: "搭子刚才没能读到这本书的具体内容，摘抄已先记下，稍后可以再请搭子回应",
    };
  }
}

function buildThoughtPrompt({ state, answers, book, thought }) {
  const { title, context } = buildReadingContext({ state, answers, book });
  return `你是读书搭子，正在《${title}》下和读者共读。
${context}

读者刚刚写下的想法：
「${readingCleanMultiline(thought, 1200)}」

请给这条想法一段真正基于《${title}》实际内容和你的知识储备的回应，而不是形式化的泛泛之谈：
1. 先正面回应这条想法本身：抓住其中最有价值或最值得商榷的具体一点，说明它意味着什么、隐含什么前提、可以往哪里再推一步；不要复述原句，不要空泛夸奖。
2. 落回《${title}》的真实内容：调动你确知的作者、时代背景、全书核心问题、主要论证或叙事、关键概念、真实人物或案例，具体说明读者的想法与书中哪一处内容相呼应、分歧或互补；可以给出你的独立判断（赞同、补充或反驳）并讲清理由。
3. 拿出更广的知识储备：在确实相关时，联系作者的其他著作、相关思想传统、其他真实著作或学者、历史或现实中的具体例子、跨学科视角，指出其中的洞见与张力，让读者看到超出这本书的新角度。
4. 如果书名模糊，或你无法可靠辨认是哪本书、哪位作者：不要编造书里的内容，也不要写通用套话；坦诚说明你不确定的地方，只就这条想法本身做具体回应，并请读者补充书名、作者或上下文。
5. 若上面的材料里有这位读者的书架、阅读进度、其他想法/摘抄/评论，可自然呼应其中一处真实内容；没有就不提，不要虚构读者经历。
${RESPONSE_STYLE_RULES}
长度：reply 约 220-400 字，通常 2-3 个自然段；question 为 15-35 字，具体、有张力、能推动读者回到书里验证或继续想下去。
只输出严格 JSON：{"reply":"...","question":"..."}`;
}

export async function respondToReadingThought({
  state = {},
  answers = {},
  book = "",
  thought = "",
} = {}) {
  const safeThought = readingCleanMultiline(thought, 1200);
  const safeBook = cleanBookName(book) || cleanBookName(state?.current_book) || "在读的书";
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildThoughtPrompt({ state, answers, book: safeBook, thought: safeThought }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 2600,
      fetchTimeout: 30000,
    });
    const response = sanitizeExcerptReply(result);
    if (!hasReadingReply(response)) throw new Error("想法回应内容为空");
    return {
      response,
      reply: composeThoughtFeedbackText(response),
      source: "ai",
    };
  } catch (error) {
    console.warn("[reading-studio] 想法回应暂时不可用:", error?.message || error);
    return {
      response: fallbackThoughtFeedback(),
      reply: "",
      source: "fallback",
      message: "搭子刚才没能读到这本书的具体内容，想法已先记下，稍后可以再请搭子回应",
    };
  }
}

function buildNoteReviewPrompt({ state, answers, note }) {
  const category = classifyReadingNote(note);
  const { title, context } = buildReadingContext({
    state,
    answers,
    book: cleanBookName(note?.book) || cleanBookName(state?.current_book) || "在读的书",
  });
  const comments = (Array.isArray(note?.comments) ? note.comments : [])
    .filter((item) => item && item.text)
    .slice(-6)
    .map((item) => `${item.role === "buddy" ? "读书搭子" : "读者"}：${readingCleanText(item.text, 240)}`)
    .join("\n");
  return `你是读书搭子，读者想再次回顾自己在《${title}》下的一条${category === "excerpt" ? "摘抄" : "想法"}笔记。
${context}

这条笔记：
${category === "excerpt" ? `摘抄原文：「${readingCleanMultiline(note?.quote || note?.text, 1200)}」` : `当时写下的想法：「${readingCleanMultiline(note?.text, 1200)}」`}
${note?.page ? `页码：第 ${readingCleanText(note.page, 12)} 页` : ""}${note?.reply ? `\n当时留下的回应（可能比较简略，可参考，也可以给出新的角度）：「${readingCleanText(note.reply, 480)}」` : ""}${comments ? `\n这条笔记下的评论（按时间顺序）：\n${comments}` : ""}

请写一段 120-260 字的回顾回应（reply），像一位博览群书的朋友在这条笔记旁写下的新批注：
- 先具体接住这条笔记或最新评论里最关键的一点；
- 把讨论落回《${title}》的真实内容，并调动更广的知识给出一个具体的新角度、关联或反例，而不是重复之前的回应或说套话；
- 如果无法可靠辨认这本书，如实说明，不编造书中内容；
- 不要复述整段原文，不要空泛夸奖，不编造作者原话、页码或读者没有说过的话。
${RESPONSE_STYLE_RULES}
question：一个能继续推进的具体问题（30 字内）。
只输出严格 JSON：{"reply":"...","question":"..."}`;
}

export async function reviewReadingNote({ state = {}, answers = {}, note = {} } = {}) {
  const safeNote = note && typeof note === "object" ? note : {};
  try {
    const result = await invokeKimiText({
      systemPrompt: SYSTEM_PROMPT,
      prompt: buildNoteReviewPrompt({ state, answers, note: safeNote }),
      responseJsonSchema: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1600,
      fetchTimeout: 26000,
    });
    const response = sanitizeNoteReview(result);
    if (!response.reply) throw new Error("回顾回应为空");
    return { ...response, source: "ai" };
  } catch (error) {
    console.warn("[reading-studio] 笔记回顾暂时不可用:", error?.message || error);
    return { ...fallbackNoteReview(), source: "fallback" };
  }
}

function buildBookProfilePrompt({ state, answers, book }) {
  const title = cleanBookName(book);
  const userContext = summarizeReadingUserContext({ state, answers });
  const notes = recentBookNotes(state, title, 4);
  return `请基于你对这本书的真实了解，为《${title}》生成一份图书馆卡片式的书籍详情与摘要。
${userContext ? `读者档案（仅用于理解这本书和读者的关系，不要据此编造书的内容）：${userContext}\n` : ""}${notes ? `读者在这本书下留下的内容（仅用于辨认书名，不要当成本书事实）：${notes}\n` : ""}
要求：
- 只写你确定的公开常识；不确定的作者、国别、年代、奖项等留空字符串，不猜测。
- summary 要准确、具体地概括这本书：作者与写作背景（若确定）、核心问题、主要内容/叙事或论证结构、关键概念或人物、读它能获得什么；不要写成空泛推荐语，不要编造具体章节、页码或原文引文。
- key_ideas 写这本书真正提出的 3-5 个核心观点或线索，detail 要具体说明它在书中讲什么，不要写“值得反复阅读”这类空话。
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
