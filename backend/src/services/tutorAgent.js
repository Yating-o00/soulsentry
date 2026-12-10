// 教陪搭子：小学生作业时间评估、拍照检查、生活化答疑与课后拓展。
// 不替孩子写作业，不做人格/能力诊断；AI 只提供检查、思路和亲子互动建议。
import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";
import { callKimiChat, invokeKimiText, parseModelJson, FAST_TEXT_MODELS } from "../lib/kimi.js";
import { VISION_MODELS } from "./analyzeImage.js";

const DISCLAIMER = "教陪内容用于家庭学习支持，不替代学校老师、教材或专业评估；检查结果可能有识别误差，请以孩子和老师核对为准。";
const SUBJECT_BASE = { 语文: 22, 数学: 22, 英语: 18, 科学: 15, 道法: 12, 其他: 15 };
const TYPE_FACTOR = { 课后作业: 1, 订正: 0.7, 阅读: 0.9, 背诵: 0.8, 实践: 1.2, 预习: 0.6 };

function cleanText(value, max = 400) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1200) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function gradeNumber(grade) {
  const text = String(grade || "");
  const match = text.match(/[一二三四五六1-6]/);
  const map = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
  return map[match?.[0]] || Number(match?.[0]) || 3;
}

export function estimateTutorHomework({ grade = "三年级", assignments = [] } = {}) {
  const level = gradeNumber(grade);
  const items = (Array.isArray(assignments) ? assignments : []).slice(0, 12).map((item, index) => {
    const subject = cleanText(item?.subject, 12) || "其他";
    const type = cleanText(item?.type, 12) || "课后作业";
    const quantity = Math.max(1, Math.min(30, Number(item?.quantity) || 1));
    const difficulty = Math.max(1, Math.min(3, Number(item?.difficulty) || 2));
    const material = cleanText(item?.material, 40);
    const materialFactor = /(奥数|培优|拓展|竞赛)/.test(material) ? 1.2
      : /(试卷|单元卷|期中|期末|模拟)/.test(material) ? 1.25
        : /(作文|日记|阅读理解|阅读|实验|实践)/.test(material) ? 1.1
          : /(抄写|口算|朗读|听写|背诵)/.test(material) ? 0.9
            : 1;
    const base = SUBJECT_BASE[subject] || SUBJECT_BASE.其他;
    const typeFactor = TYPE_FACTOR[type] || 1;
    const gradeFactor = 1 + (level - 1) * 0.14;
    const quantityFactor = 1 + Math.min(2.2, (quantity - 1) * 0.35);
    const difficultyFactor = 0.85 + difficulty * 0.2;
    const minutes = Math.max(8, Math.min(70, Math.round(base * typeFactor * gradeFactor * quantityFactor * difficultyFactor * materialFactor)));
    return {
      id: cleanText(item?.id, 48) || `hw_${index + 1}`,
      subject,
      title: cleanText(item?.title, 60) || `${subject}作业`,
      type,
      material,
      quantity,
      difficulty,
      estimated_minutes: minutes,
      order: index + 1,
    };
  });
  const total = items.reduce((sum, item) => sum + item.estimated_minutes, 0);
  const focusBlock = level <= 2 ? 15 : level <= 4 ? 20 : 25;
  const segments = Math.max(1, Math.ceil(total / focusBlock));
  return {
    grade,
    items,
    total_minutes: total,
    focus_block_minutes: focusBlock,
    break_minutes: level <= 2 ? 5 : 8,
    segments,
    suggestion: `建议按 ${focusBlock} 分钟一段完成，中间休息 ${level <= 2 ? 5 : 8} 分钟；总计约 ${total} 分钟。时间只是预估，孩子状态好时可以提前完成。`,
    disclaimer: DISCLAIMER,
  };
}

function uploadFilePath(url) {
  const text = String(url || "");
  if (!text.startsWith("/uploads/")) return null;
  const name = path.basename(text.split("?")[0]);
  if (!/^[A-Za-z0-9._-]{1,160}$/.test(name)) return null;
  const filePath = path.resolve(process.cwd(), env.UPLOAD_DIR, name);
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
  if (fs.statSync(filePath).size > 8 * 1024 * 1024) return null;
  return filePath;
}

function imageDataUrl(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" }[ext] || "image/jpeg";
  return `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

async function visionJson({ systemPrompt, prompt, imageUrl, maxTokens = 4200 }) {
  const filePath = uploadFilePath(imageUrl);
  if (!filePath) return invokeKimiText({ systemPrompt, prompt, responseJsonSchema: true, withUsage: true, models: FAST_TEXT_MODELS, maxTokens, fetchTimeout: 42000, preferDeepSeek: true });
  let lastError;
  for (const model of VISION_MODELS) {
    try {
      const result = await callKimiChat({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: imageDataUrl(filePath) } }] },
        ],
        model,
        responseJsonSchema: true,
        temperature: 0.2,
        maxTokens,
        fetchTimeout: 45000,
        singleAttempt: true,
      });
      return { data: parseModelJson(result.content), usage: result.raw?.usage || null, model: result.model };
    } catch (error) {
      lastError = error;
      console.warn(`[tutor] vision model ${model} failed:`, error?.message || error);
    }
  }
  throw lastError || new Error("图片识别暂时不可用");
}

function checkFallback({ grade, subject, assignment, text }) {
  const content = cleanMultiline(text, 400);
  return {
    summary: content ? `已收到${grade || ""}${subject || ""}作业的文字内容。这里先给一个自我检查清单，等图片识别可用后可以再看更细的批改。` : "图片识别暂时不可用，先请孩子按检查清单自查一遍。",
    score: null,
    total_count: null,
    correct_count: null,
    wrong_count: null,
    accuracy: null,
    marks: [],
    issues: [
      { index: "自查", type: "习惯", detail: "有没有漏题、抄错数字或单位？", correction: "", hint: "从第一题开始逐题指读一遍。" },
      { index: "自查", type: "审题", detail: "题目要求是选择、计算还是说明？", correction: "", hint: "用笔圈出题目里的关键词。" },
    ],
    encouragement: "愿意检查本身就是主动学习的一部分，先找出一个可以改进的小地方就够了。",
    next_practice: "挑一道错题，用自己的话讲一遍解题思路。",
    disclaimer: DISCLAIMER,
  };
}

export async function runTutorCheck({ grade = "三年级", subject = "", assignment = "", text = "", imageUrl = "" } = {}) {
  const fallback = checkFallback({ grade, subject, assignment, text });
  const prompt = `请检查一份小学${grade}${subject ? ` ${subject}` : ""}作业。
作业名称：${cleanText(assignment, 80) || "未填写"}
孩子/家长补充的文字：${cleanMultiline(text, 1200) || "（无）"}

请先逐题扫描整张照片，再只输出 JSON。下面是字段示例，数值仅作示意，必须按照片实际识别结果填写：
{"summary":"一句话总结这次检查（80字内）","score":100,"total_count":30,"correct_count":30,"wrong_count":0,"marks":[{"index":"1","status":"correct","x":0.06,"y":0.18,"w":0.24,"h":0.05}],"issues":[{"index":"题号","type":"计算","detail":"具体问题","correction":"正确答案或修改建议","hint":"给孩子的提示，不直接代写"}],"encouragement":"具体、正向的鼓励（80字内）","next_practice":"一个下一步练习（60字内）"}

识别与标注要求：
1. 逐题扫描整张照片，包括没有印刷题号的算式和填空；不要漏掉任何一题。按从上到下、从左到右的顺序，用 1..N 给每道题编号；标题、栏目名、说明文字、例题不算题目，不计入 total_count。
2. marks 必须覆盖所有识别出的题目，数量与 total_count 一致。x、y 是题目区域左上角占整张图片宽、高的比例，w、h 是宽、高比例，都用 0-1 的小数；题目区域要覆盖题号、算式和孩子的答案。照片边缘的题也要给出完整坐标。
3. status 用 correct（正确）、wrong（错误）、unclear（看不清）；看不清的字或题标 unclear，不要猜测。correct_count 和 wrong_count 要与 marks 中的判定一致。
4. 只检查作业，不替孩子完成整页作业；错误要指出具体题号和原因，给提示而不是只给答案。issues 只列最需要讲的 5 个问题，但 marks 仍要覆盖全部题目。
5. 先肯定孩子做到的一个具体点，再指出问题；不做人格评价，不制造焦虑。
6. 如果图片不是作业、拍摄模糊或完全无法辨认，total_count 返回 0、marks 返回空数组，summary 说明原因，请提醒重新拍照。`;
  try {
    const result = await visionJson({
      systemPrompt: "你是小学作业检查助手。你耐心、具体、正向，帮助孩子找到错误原因和自查方法；你不代写作业，不评判孩子人格，不做能力诊断。你还会逐题标出每道题在照片中的位置，供家长在照片上查看批改结果。输出严格 JSON。",
      prompt,
      imageUrl,
      maxTokens: 6000,
    });
    return sanitizeCheck(result.data, fallback);
  } catch (error) {
    console.warn("[tutor/check] AI 检查降级:", error?.message || error);
    return fallback;
  }
}

const CHECK_MARK_STATUS = new Set(["correct", "wrong", "unclear"]);
const CHECK_MARK_STATUS_ALIAS = {
  正确: "correct",
  对: "correct",
  错误: "wrong",
  错: "wrong",
  看不清: "unclear",
  无法辨认: "unclear",
};

function unitNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(1, number));
}

function countNumber(value, max = 80) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.min(max, Math.round(number));
}

/** 逐题坐标：把模型返回的 x/y/w/h 压到 0-1，并丢掉无效框。 */
function sanitizeMarks(raw) {
  return (Array.isArray(raw) ? raw : []).slice(0, 80).map((item, index) => {
    if (!item || typeof item !== "object") return null;
    const numbers = [item.x, item.y, item.w ?? item.width, item.h ?? item.height].map(Number);
    if (numbers.some((value) => !Number.isFinite(value))) return null;
    // 兼容模型按 0-100 百分比而不是 0-1 返回坐标
    const scale = Math.max(...numbers) > 1.5 ? 100 : 1;
    const x = unitNumber(numbers[0] / scale);
    const y = unitNumber(numbers[1] / scale);
    const rawW = unitNumber(numbers[2] / scale);
    const rawH = unitNumber(numbers[3] / scale);
    if (x == null || y == null || rawW == null || rawH == null) return null;
    const w = Math.min(rawW, 1 - x);
    const h = Math.min(rawH, 1 - y);
    if (w < 0.004 || h < 0.004) return null;
    const rawStatus = String(item.status || "").trim().toLowerCase();
    const status = CHECK_MARK_STATUS.has(rawStatus)
      ? rawStatus
      : (CHECK_MARK_STATUS_ALIAS[rawStatus] || "unclear");
    return {
      index: cleanText(item.index, 16) || String(index + 1),
      status,
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      w: Number(w.toFixed(4)),
      h: Number(h.toFixed(4)),
    };
  }).filter(Boolean);
}

export function sanitizeCheck(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const marks = sanitizeMarks(data.marks);
  const markCorrect = marks.filter((item) => item.status === "correct").length;
  const markWrong = marks.filter((item) => item.status === "wrong").length;

  let total = countNumber(data.total_count);
  let correctCount = countNumber(data.correct_count);
  let wrongCount = countNumber(data.wrong_count);
  if (correctCount == null && marks.length > 0) correctCount = markCorrect;
  if (wrongCount == null && marks.length > 0) wrongCount = markWrong;
  if (total == null) {
    if (marks.length > 0) total = marks.length;
    else if (correctCount != null && wrongCount != null) total = correctCount + wrongCount;
  }
  if (correctCount == null && total != null && wrongCount != null) correctCount = Math.max(0, total - wrongCount);
  if (wrongCount == null && total != null && correctCount != null) wrongCount = Math.max(0, total - correctCount);
  if (total != null && correctCount != null) correctCount = Math.min(correctCount, total);
  if (total != null && wrongCount != null) wrongCount = Math.min(wrongCount, total);
  const accuracy = total != null && total > 0 && correctCount != null
    ? Math.round((correctCount / total) * 100)
    : null;
  const rawScore = Number(data.score);
  const score = Number.isFinite(rawScore)
    ? Math.max(0, Math.min(100, Math.round(rawScore)))
    : (accuracy ?? fallback.score);

  return {
    summary: cleanText(data.summary, 200) || fallback.summary,
    score,
    total_count: total,
    correct_count: correctCount,
    wrong_count: wrongCount,
    accuracy,
    marks,
    issues: (Array.isArray(data.issues) ? data.issues : []).slice(0, 6).map((item) => ({
      index: cleanText(item?.index, 20),
      type: cleanText(item?.type, 20),
      detail: cleanText(item?.detail, 260),
      correction: cleanText(item?.correction, 300),
      hint: cleanText(item?.hint, 160),
    })).filter((item) => item.detail || item.hint),
    encouragement: cleanText(data.encouragement, 180) || fallback.encouragement,
    next_practice: cleanText(data.next_practice, 120) || fallback.next_practice,
    disclaimer: DISCLAIMER,
  };
}

function askFallback({ grade, subject, question }) {
  return {
    title: "先把题目拆成三步",
    answer: `这是一道${grade || ""}${subject || ""}问题。先把题目读两遍，圈出已知条件和要求，再决定用哪个知识点。`,
    steps: ["读题：圈出已知和要求", "找关系：这道题在问什么", "列式/表达：一步一步写清楚", "回头检查：单位、符号和答案是否合理"],
    life_example: "像做菜先看食谱和食材：知道要做什么、手上有什么，再决定先放哪一样，就不容易手忙脚乱。",
    world_rule: "现实世界的问题通常要先弄清条件和目标，再选择方法；不是一上来就套公式。",
    extension: "把题目里的数字换成生活中的价格或时间，再讲给家人听一遍。",
    parent_prompt: "请孩子用自己的话讲一遍思路，家长只问“你为什么这样想”，不急着给答案。",
    visual: { type: "steps", title: "解题四步", caption: "先读题，再找关系，最后检查。", items: [{ label: "读题", value: "圈已知" }, { label: "找关系", value: "想知识点" }, { label: "列式", value: "一步步写" }, { label: "检查", value: "单位和答案" }] },
    disclaimer: DISCLAIMER,
  };
}

export async function runTutorAsk({ grade = "三年级", subject = "", question = "", text = "", imageUrl = "" } = {}) {
  const fallback = askFallback({ grade, subject, question });
  const material = cleanMultiline(text, 6000);
  const prompt = `小学${grade}${subject ? ` ${subject}` : ""}问题：${cleanMultiline(question, 1000) || "（见图片或附件）"}
${material ? `\n家长/孩子上传的题目或材料（已识别，可能有误）：\n${material}\n` : ""}
请输出严格 JSON：
{"title":"回答标题（30字内）","answer":"先用孩子能懂的话解释题目和答案（150-350字）","steps":["分步骤思路，2-5步，不直接替孩子写完整作业"],"life_example":"一个生活中的类比案例，帮助孩子理解题意（80字内）","world_rule":"这道题背后反映的现实世界运行规则或做事方法（80字内）","extension":"一个拓展思考或亲子讨论问题（60字内）","parent_prompt":"给家长的一句引导提示（50字内）","visual":{"type":"none|steps|bar|number_line","title":"图示标题","caption":"一句说明","items":[{"label":"步骤/类别","value":"短说明或数字"}]}}

要求：
1. 先讲思路，再给答案；步骤要让孩子能自己动手，不直接代写整页作业。
2. 语言适合${grade}孩子，具体、短句；避免成人术语堆砌。
3. 必须包含生活案例和现实世界规则；不做人格评价，不制造焦虑。
4. 如果图片看不清，明确说明看不清的部分，请孩子补拍/补充，不要猜题。`;
  try {
    const result = await visionJson({
      systemPrompt: "你是小学教陪搭子的答疑老师。你擅长把题目讲成孩子能懂的生活场景，先给思路再给答案，不代写整页作业，不评判孩子能力。输出严格 JSON。",
      prompt,
      imageUrl,
      maxTokens: 4200,
    });
    return sanitizeAsk(result.data, fallback);
  } catch (error) {
    console.warn("[tutor/ask] AI 答疑降级:", error?.message || error);
    return fallback;
  }
}

function sanitizeVisual(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const type = ["none", "steps", "bar", "number_line"].includes(data.type) ? data.type : fallback?.type || "none";
  if (type === "none") return fallback || { type: "none" };
  return {
    type,
    title: cleanText(data.title, 40) || fallback?.title || "图示",
    caption: cleanText(data.caption, 120) || fallback?.caption || "",
    items: (Array.isArray(data.items) ? data.items : []).slice(0, 6).map((item) => ({
      label: cleanText(item?.label, 30),
      value: cleanText(item?.value, 40),
    })).filter((item) => item.label) || [],
  };
}

function sanitizeAsk(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    title: cleanText(data.title, 60) || fallback.title,
    answer: cleanMultiline(data.answer, 1000) || fallback.answer,
    steps: cleanList(data.steps, 6, 180).length ? cleanList(data.steps, 6, 180) : fallback.steps,
    life_example: cleanText(data.life_example, 260) || fallback.life_example,
    world_rule: cleanText(data.world_rule, 260) || fallback.world_rule,
    extension: cleanText(data.extension, 220) || fallback.extension,
    parent_prompt: cleanText(data.parent_prompt, 200) || fallback.parent_prompt,
    visual: sanitizeVisual(data.visual, fallback.visual),
    disclaimer: DISCLAIMER,
  };
}

/* ---------- 心灵树洞：孩子的自由表达 + AI 正向回应 ---------- */
const HEART_CRISIS_RE = /(自杀|想死|不想活|自残|伤害自己|活不下去|结束生命|死了算了)/;
const HEART_DISCLAIMER = "树洞回应用于陪伴和表达，不替代家长、老师或专业心理支持；如果孩子持续低落或出现安全风险，请优先联系现实中的大人和专业帮助。";

export function tutorHeartSafety(message) {
  const text = cleanText(message, 600);
  if (!HEART_CRISIS_RE.test(text)) return { level: "normal" };
  return {
    level: "crisis",
    hotline: "12356",
    note: "如果有伤害自己的想法，请马上告诉爸爸妈妈或信任的大人，或拨打 12356（24 小时心理援助热线）；有立即危险时拨打 120/110。你很重要，不用一个人扛。",
  };
}

function heartFallback(message, safety) {
  if (safety.level === "crisis") {
    return {
      reply: "谢谢你愿意写下来，这句话让小琢很心疼。你不需要一个人扛，请马上告诉爸爸妈妈，或任何一个你信任的大人；也可以拨打 12356（24 小时心理援助热线）。有立即危险时拨打 120/110。你很重要，真的。",
      follow_up: "现在能不能去找一个你信任的大人，陪你说说话？",
      mood: "需要支持",
      safety,
      source: "safety",
      disclaimer: HEART_DISCLAIMER,
    };
  }
  const text = cleanText(message, 240);
  const echo = text.length > 42 ? `${text.slice(0, 42)}…` : text;
  if (/(妈妈|爸爸|爷爷|奶奶|家人)/.test(text)) {
    return {
      reply: `你把「${echo}」写下来了，谢谢你信任这个树洞。爱最神奇的地方是：它被你说出来的那一刻，就变得更大了一点。今天可以试试，把这件事亲口告诉家人，说完看看他们的眼睛——那里会有你写的这句话的回声。`,
      follow_up: "你愿意把这句话说给谁听？",
      mood: "温暖",
      safety,
      source: "fallback",
      disclaimer: HEART_DISCLAIMER,
    };
  }
  if (/(朋友|同学|老师)/.test(text)) {
    return {
      reply: `「${echo}」——读到这里，小琢也感到温暖。能记住别人对你好，是一种珍贵的能力，它叫「感恩」。这份温暖不会消失，它会变成你对待别人的方式，传下去。`,
      follow_up: "你想怎样把这份温暖也传给一个人？",
      mood: "温暖",
      safety,
      source: "fallback",
      disclaimer: HEART_DISCLAIMER,
    };
  }
  if (/(孤独|没人|难过|委屈|生气|烦|害怕|紧张)/.test(text)) {
    return {
      reply: `谢谢你把「${echo}」写出来。有点难过还能表达出来，说明你比情绪大，而不是被情绪淹没——这真的很了不起。被爱不只是别人给的，你也可以先给自己一份：今晚睡前，做一件 30 秒的小事，抱抱枕头，跟自己说「今天辛苦了」。`,
      follow_up: "此刻你最希望谁抱抱你，或者听你说一句什么？",
      mood: "需要被接住",
      safety,
      source: "fallback",
      disclaimer: HEART_DISCLAIMER,
    };
  }
  if (/(谢谢|温暖|开心|幸福|喜欢|爱)/.test(text)) {
    return {
      reply: `「${echo}」——真好呀，这句话本身就带着光。幸福的感觉会在「记录它」的时候翻倍，你已经做到了。再进一步：今天把这份开心分给一个人，讲给同学听，或者画下来贴在书桌前。`,
      follow_up: "你打算把这份开心分享给谁？",
      mood: "开心",
      safety,
      source: "fallback",
      disclaimer: HEART_DISCLAIMER,
    };
  }
  return {
    reply: `「${echo}」——写下来了。能说出来的感受，才不会在心里变成疙瘩，这就是「心灵树洞」存在的意义。小琢一直在，如果愿意，明天也可以来坐一坐。`,
    follow_up: "如果给今天的心情画一个符号，你会画什么？",
    mood: "复杂",
    safety,
    source: "fallback",
    disclaimer: HEART_DISCLAIMER,
  };
}

function sanitizeHeart(raw, fallback) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    reply: cleanMultiline(data.reply, 600) || fallback.reply,
    follow_up: cleanText(data.follow_up, 160) || fallback.follow_up,
    mood: cleanText(data.mood, 20) || fallback.mood,
    safety: fallback.safety,
    source: "ai",
    disclaimer: HEART_DISCLAIMER,
  };
}

export async function runTutorHeart({ grade = "三年级", message = "" } = {}) {
  const text = cleanText(message, 600);
  const safety = tutorHeartSafety(text);
  const fallback = heartFallback(text, safety);
  if (safety.level === "crisis") return fallback;
  const prompt = `一名小学${grade}孩子，在「心灵树洞」里写下这段话：
${text || "（没有写具体内容）"}

请只输出 JSON：
{"reply":"写给这个孩子的一封短短回信（80-180字）","follow_up":"一句温和、开放的追问（40字内）","mood":"你感受到的主要情绪（10字内）"}

要求：
1. 先接住情绪，再肯定孩子愿意表达；然后给一个很小、今天就能做的现实动作。
2. 语言适合小学生，短句、具体、有温度；不评判、不说教、不诊断、不贴标签。
3. 不给成人化建议，不涉及政治、宗教、医疗或用药；不索取孩子的真实姓名、学校、住址等隐私。
4. 如果孩子提到被欺负、被伤害或持续低落，鼓励 TA 告诉信任的大人；只有出现自伤/自杀风险时才提示 12356/120/110。
5. 不要假装是心理医生，也不要承诺保密到脱离现实支持。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是小学教陪搭子的心灵树洞回应者。你温柔、克制、有边界，帮助孩子把感受说出来，并给一个很小的现实行动；你不做心理诊断，不评判孩子，不制造恐惧。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 1600,
      fetchTimeout: 30000,
      preferDeepSeek: true,
    });
    return sanitizeHeart(result.data, fallback);
  } catch (error) {
    console.warn("[tutor/heart] 回应降级:", error?.message || error);
    return fallback;
  }
}

const EXPLORE_FALLBACK = {
  theme: "今天从身边的一件小事开始",
  cards: [
    {
      category: "亲近自然",
      title: "给小区里的一棵树做「身份证」",
      why: "观察细节会让孩子对世界保持好奇，也练习描述和记录。",
      activity: "选一棵每天都会经过的树，观察树皮、叶形、叶脉，用绳子量一量树围，做一张自然观察卡。",
      example: "树名（猜）：银杏\n叶子：扇形，叶脉像扇骨\n树皮：灰褐色，有纵向裂纹\n树围：约 45 厘米\n今天的变化：叶子边缘开始变黄",
      parent_tip: "只问「你看到了什么不同」，不急着告诉孩子树名，回家再一起查。",
      minutes: 15,
    },
    {
      category: "亲子互动",
      title: "今晚的「三问一夸」",
      why: "具体的提问和具体的肯定，比「今天怎么样」更能打开孩子。",
      activity: "睡前问孩子三个具体问题，再就一件真实的小事夸他，不评价结果，只描述你看到的行为。",
      example: "问：今天哪件事让你笑了？\n问：哪道题你一开始不会，后来会了？\n问：明天最想先做哪件事？\n夸：你今天自己把书包收好了，这叫「负责」。",
      parent_tip: "夸的时候说具体行为，不说「你真棒」；孩子回答时先听完，不打断。",
      minutes: 10,
    },
    {
      category: "阅读拓展",
      title: "读《龟兔赛跑》，换一个角色讲结局",
      why: "换视角复述，能同时练习阅读理解和表达。",
      activity: "读完后先让孩子用兔子的视角重讲一遍，再改一个结局：如果乌龟在终点前停下来等兔子，会发生什么？",
      example: "兔子视角：我不是输给乌龟，是输给了「反正来得及」的念头。\n新结局：乌龟在终点前停下来，等兔子一起冲线。\n追问：它们最后都赢了什么？谁赢的东西不一样？",
      parent_tip: "把孩子的原话记下来，不纠正「对不对」，只追问「为什么」。",
      minutes: 15,
    },
    {
      category: "双语练习",
      title: "在面包店点早餐：英文对话练习",
      why: "把学过的句子放进真实场景，孩子才敢开口。",
      activity: "家长当店员，孩子当顾客，照着下面的对话完成一次点单；熟练后交换角色，把 sandwich 换成孩子喜欢的食物。",
      example: "店员：Good morning! What would you like?\n孩子：I'd like a sandwich and a glass of milk, please.\n店员：Sure. Anything else?\n孩子：No, thanks. How much is it?\n店员：It's twelve yuan.\n孩子：Here you are.\n中文对照：早上好！您想要什么？/ 我想要一个三明治和一杯牛奶。/ 还要别的吗？/ 不用了，谢谢。多少钱？/ 十二元。/ 给你。",
      parent_tip: "先完整演一遍，再交换角色；发音不准不打断，先让孩子把整句说完。",
      minutes: 10,
    },
    {
      category: "编程思维",
      title: "给「整理书包」写一段顺序程序",
      why: "编程首先是顺序、条件和重复，生活里的步骤就是最好的例子。",
      activity: "让孩子把整理书包写成 5 个步骤，再找出哪一步需要重复、哪一步顺序不能换。",
      example: "1. 打开书包\n2. 拿出今天的作业本\n3. 按课表装入明天要用的书\n4. 放入铅笔盒\n5. 拉上拉链\n哪一步在重复？→ 第 3 步，对每本书重复一次。\n如果交换第 2 步和第 3 步，会发生什么？",
      parent_tip: "问「哪一步可以重复」「哪两步不能换」，让孩子自己找，不直接给答案。",
      minutes: 10,
    },
    {
      category: "AI互动",
      title: "向 AI 提一个能被验证的问题",
      why: "学会提问和验证，比记住答案更重要。",
      activity: "孩子先猜答案，再让 AI 回答，最后一起查一个可靠资料，看谁猜得更接近。",
      example: "孩子问：为什么天空是蓝色的，而日落是红色的？\n先猜：可能是太阳的颜色变了？\n查证：瑞利散射——蓝光波长短，更容易被空气分子散射。\n再问：为什么海水看起来也是蓝色的？",
      parent_tip: "AI 的回答只当线索，最后一定要一起查一个可信来源；允许孩子猜错。",
      minutes: 10,
    },
    {
      category: "感知爱",
      title: "今天谁给过你一点善意？",
      why: "感知被爱和表达感谢，是重要的情感能力。",
      activity: "睡前说出今天被帮助或帮助别人的一件小事，画一个代表它的符号，贴在自己的探索地图上。",
      example: "事件：同桌借我一块橡皮。\n我当时的感受：有点意外，也有点暖。\n我可以怎么回应：明天主动问他需不需要帮助。\n符号：一块橡皮加一颗小星星。",
      parent_tip: "家长也分享一件今天被孩子温暖到的小事，具体到动作和场景。",
      minutes: 10,
    },
    {
      category: "编程辅导",
      title: "猜数字：把比较变成程序",
      why: "顺序、条件和循环，都藏在这个小游戏里。",
      activity: "家长心里想一个 1-10 的数，孩子用「猜—比较—缩小范围」的方法找出来，再把过程写成伪代码或 Scratch 积木。",
      example: "目标数：7（家长先保密）\n第 1 次猜 5 → 小了，范围变成 6-10\n第 2 次猜 8 → 大了，范围变成 6-7\n第 3 次猜 6 → 小了，答案只能是 7\n第 4 次猜 7 → 猜中！\n伪代码：\n重复执行直到猜中：\n  如果 猜的数 < 答案 → 说「再大一点」\n  如果 猜的数 > 答案 → 说「再小一点」",
      parent_tip: "先玩再写；问孩子「哪一步在重复」「猜大了应该把范围改到哪里」。",
      minutes: 15,
    },
    {
      category: "学科拓展",
      title: "用「平均分」解决一个真实问题",
      why: "知识用起来，才会变成真正的理解。",
      activity: "家里有 12 块饼干，3 个人平均分，每人几块？如果再来 1 个人呢？让孩子画一画、算一算，再讲给家长听。",
      example: "12 ÷ 3 = 4（每人 4 块）\n12 ÷ 4 = 3（4 个人时每人 3 块）\n追问：为什么人数变多，每人反而变少？\n生活里还有哪些「平均分」？",
      parent_tip: "只问「你是怎么想的」，让孩子把分的过程画出来，不急着纠正算法。",
      minutes: 15,
    },
    {
      category: "自我学习",
      title: "给明天的自己留一张「启动卡」",
      why: "把开始的动作变小，孩子更容易主动启动。",
      activity: "睡前写下明天第一件要做的事和第一步动作，放在书桌上；第二天只要求完成第一步。",
      example: "明天第一件事：背 5 个英语单词\n第一步：打开单词本，读到第 3 个单词\n启动时间：7:40\n如果不想开始：只读 1 个单词也算启动",
      parent_tip: "第二天只检查「有没有开始」，不追加任务；让完成感停在第一步。",
      minutes: 10,
    },
    {
      category: "国际化视野",
      title: "和另一个国家的小学生换一天",
      why: "看见不同的生活，会打开孩子的世界。",
      activity: "选一个国家，查一查当地小学生的作息、午餐和课间活动，做一张和自己的对比表。",
      example: "日本小学生：8:30 到校，午餐由学生轮流分餐，下午 3 点左右放学后参加社团。\n芬兰小学生：上课时间较短，课间必须到户外活动，作业通常不多。\n我们的相同点：都要上课、都有课间、都有喜欢的科目。",
      parent_tip: "不比较好坏，只描述不同；最后问孩子「你最想体验哪一天，为什么」。",
      minutes: 15,
    },
  ],
  challenge: "今天选一张卡片，完成后在本子里画一个符号，积累成自己的探索地图。",
  deep_questions: [
    { subject: "数学", question: "为什么 0 不能做除数？你能用分东西的例子解释吗？", hint: "先想“把 6 个苹果分给 0 个人”是什么意思。" },
    { subject: "语文", question: "同一个故事，如果换一个角色来讲，会有什么不同？", hint: "试着用配角或反派的视角复述。" },
    { subject: "科学", question: "叶子为什么大多是绿色的？如果没有太阳会怎样？", hint: "从阳光、水和植物需要什么开始想。" },
  ],
  disclaimer: DISCLAIMER,
};

function dayOrdinal(dateKey) {
  const parsed = Date.parse(`${String(dateKey || "")}T00:00:00Z`);
  return Number.isFinite(parsed) ? Math.floor(parsed / 86400000) : Math.floor(Date.now() / 86400000);
}

export function dailyExploreFallback(dateKey = "") {
  const cards = EXPLORE_FALLBACK.cards;
  // 双语和编程是家长最需要看到具体样例的方向：每天固定保留，再轮换其他卡片。
  const fixed = cards.filter((card) => card.category === "双语练习" || /编程/.test(card.category));
  const fixedCategories = new Set(fixed.map((card) => card.category));
  const rest = cards.filter((card) => !fixedCategories.has(card.category));
  const start = ((dayOrdinal(dateKey) % rest.length) + rest.length) % rest.length;
  const rotated = [...rest.slice(start), ...rest.slice(0, start)];
  const picked = [...fixed, ...rotated].slice(0, 6);
  // 固定卡片也随日期换位置，避免每天看到同样的开头
  const offset = ((dayOrdinal(dateKey) % picked.length) + picked.length) % picked.length;
  return {
    ...EXPLORE_FALLBACK,
    theme: "今天换一批身边的小事",
    cards: [...picked.slice(offset), ...picked.slice(0, offset)],
  };
}

export async function runTutorExplore({ grade = "三年级", interest = "", dateKey = "" } = {}) {
  const fallback = dailyExploreFallback(dateKey);
  const prompt = `为一名小学${grade}孩子设计一组课后拓展互动，日期：${cleanText(dateKey, 10) || "今天"}，兴趣关键词：${cleanText(interest, 80) || "广泛探索"}。
请输出与昨天不同的一批新内容，不要重复旧卡片。严格 JSON：
{"theme":"今天的探索主题（20字内）","cards":[{"category":"学科拓展|亲近自然|亲子互动|感知爱|阅读拓展|双语练习|国际视野|编程辅导|编程思维|AI互动|自我学习","title":"活动标题","why":"为什么值得做（50字内）","activity":"孩子能做的具体活动（80字内）","example":"可以直接照着做的具体案例：对话/代码/步骤/话术，可多行，用 \\n 换行","parent_tip":"给家长的一句引导（50字内）","minutes":5-30}],"challenge":"一个今天可完成的小挑战（60字内）","deep_questions":[{"subject":"数学|语文|英语|科学","question":"一个适合该年级的开放性问题，引发深度思考","hint":"给孩子的思考提示"}]}
要求：
1. 至少 6 张卡片，覆盖自然、亲子、阅读、双语、编程/AI 等不同方向；活动要安全、低成本、适合家庭；不布置超纲学科刷题，不制造家长焦虑；语言适合${grade}孩子。
2. example 必须是能直接照着做的明确案例，不要空泛鼓励：
   - 双语练习：给出 4-6 行、A/B 两个角色的真实生活对话（点餐、问路、校园、超市等），每句英文后附中文对照；低年级句子更短。
   - 编程辅导/编程思维：给出具体题目、输入/输出、步骤或伪代码（或 Scratch 积木描述），孩子能照着做出来，不能只写「设计一个游戏」。
   - 阅读拓展：给出具体书名/故事、2-3 个追问或换结局示例。
   - 亲子互动：给出可以直接照着说的 3 句话术。
   - AI互动/自然/学科等：给出具体问题、观察对象、操作步骤或对比素材。
3. example 用 \\n 换行，控制在 260 字内；整份内容像家长今天就能带着孩子做的一份小教案。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是小学教陪搭子的课后拓展设计师。你重视孩子的好奇心、主动性、阅读、双语、编程思维、自然观察、亲子互动和国际化视野；活动具体、安全、低成本，不做学科焦虑营销。每张卡片都必须给出可以直接照着做的具体案例或对话，不能只写活动方向。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 5200,
      fetchTimeout: 40000,
      preferDeepSeek: true,
    });
    return sanitizeExplore(result.data, fallback);
  } catch (error) {
    console.warn("[tutor/explore] AI 拓展降级:", error?.message || error);
    return fallback;
  }
}

const categoryKey = (value) => String(value || "").replace(/\s+/g, "").trim();

export function sanitizeExplore(raw, fallback = EXPLORE_FALLBACK) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  // 模型漏写 example 时，按类别借用内置案例，保证每个方向都能看到具体样例。
  const fallbackExamples = new Map(
    (fallback?.cards || [])
      .map((card) => [categoryKey(card.category), card.example])
      .filter(([, example]) => example)
  );
  const cards = (Array.isArray(data.cards) ? data.cards : []).slice(0, 10).map((item) => {
    const category = cleanText(item?.category, 16) || "拓展";
    return {
      category,
      title: cleanText(item?.title, 40),
      why: cleanText(item?.why, 120),
      activity: cleanText(item?.activity, 220),
      example: cleanMultiline(item?.example, 700) || fallbackExamples.get(categoryKey(category)) || "",
      parent_tip: cleanText(item?.parent_tip, 120),
      minutes: Math.max(5, Math.min(60, Math.round(Number(item?.minutes) || 15))),
    };
  }).filter((item) => item.title && item.activity);
  const deepQuestions = (Array.isArray(data.deep_questions) ? data.deep_questions : []).slice(0, 4).map((item) => ({
    subject: cleanText(item?.subject, 12),
    question: cleanText(item?.question, 180),
    hint: cleanText(item?.hint, 120),
  })).filter((item) => item.question);
  return {
    theme: cleanText(data.theme, 40) || fallback.theme,
    cards: cards.length >= 3 ? cards : fallback.cards,
    challenge: cleanText(data.challenge, 160) || fallback.challenge,
    deep_questions: deepQuestions.length ? deepQuestions : fallback.deep_questions,
    disclaimer: DISCLAIMER,
  };
}

export { DISCLAIMER as TUTOR_DISCLAIMER, HEART_DISCLAIMER as TUTOR_HEART_DISCLAIMER, heartFallback as tutorHeartFallback };
