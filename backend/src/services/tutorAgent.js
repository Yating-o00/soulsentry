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
    { category: "亲近自然", title: "找一片叶子的脉络", why: "观察细节会让孩子对世界保持好奇。", activity: "散步时捡一片叶子，回家用纸和铅笔拓印叶脉。", parent_tip: "问孩子：你看到了几种线条？", minutes: 15 },
    { category: "亲子互动", title: "今天谁来当小老师", why: "讲给别人听，是最快的学习方式。", activity: "让孩子挑一道今天学会的题，讲给家长听。", parent_tip: "家长只提问，不纠正，先听完。", minutes: 10 },
    { category: "阅读拓展", title: "读一个短故事，换一个结尾", why: "阅读和想象能拓展孩子看世界的角度。", activity: "读一个短故事，让孩子说说如果是自己会怎么结尾。", parent_tip: "把孩子的结尾记下来。", minutes: 15 },
    { category: "双语练习", title: "用英语说出三样今天看到的东西", why: "把语言放回生活，记忆更牢。", activity: "看到什么就说什么：tree、cloud、bus。", parent_tip: "不纠正发音，先鼓励开口。", minutes: 10 },
    { category: "编程思维", title: "把一件事拆成步骤", why: "编程首先是顺序和条件。", activity: "让孩子写出“刷牙”的 5 个步骤，再找出哪一步可以重复。", parent_tip: "问：如果少了一步会怎样？", minutes: 10 },
    { category: "AI 互动", title: "问 AI 一个好问题", why: "学会提问，比记住答案更重要。", activity: "让孩子想一个“为什么”，和家长一起查证。", parent_tip: "先猜答案，再查资料验证。", minutes: 10 },
    { category: "感知爱", title: "今天谁给过你一点善意？", why: "感知被爱和表达感谢，是重要的情感能力。", activity: "睡前说出今天被帮助或帮助别人的一件小事，画一个代表它的符号。", parent_tip: "家长也分享一件今天被孩子温暖到的小事。", minutes: 10 },
    { category: "编程辅导", title: "设计一个猜数字小游戏", why: "顺序、条件和循环，是编程思维的第一步。", activity: "用纸笔写出猜数字的步骤：先想一个数、猜、比较、再猜，直到猜中。", parent_tip: "问孩子：哪一步在重复？如果猜大了应该怎样？", minutes: 15 },
    { category: "学科拓展", title: "把今天的知识用在一个生活问题上", why: "知识用起来，才会变成深度思维。", activity: "从今天的数学/语文/英语课里挑一个知识点，找一个生活中的例子讲给家长听。", parent_tip: "只问“这个知识在生活中哪里用得到”，不考背诵。", minutes: 15 },
    { category: "自我学习", title: "给自己定一个 10 分钟的小目标", why: "自己定的目标，更容易主动完成。", activity: "让孩子选一件 10 分钟能完成的小事，自己计时，完成后打勾。", parent_tip: "不追加任务，让完成感停下来。", minutes: 10 },
    { category: "国际化视野", title: "世界另一边的孩子今天在做什么？", why: "看见不同的生活，会打开孩子的世界。", activity: "一起看地图，猜一猜另一个国家同龄孩子的一天，再查证一个事实。", parent_tip: "不比较好坏，只描述不同。", minutes: 15 },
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

function dailyExploreFallback(dateKey = "") {
  const cards = EXPLORE_FALLBACK.cards;
  const start = ((dayOrdinal(dateKey) % cards.length) + cards.length) % cards.length;
  return {
    ...EXPLORE_FALLBACK,
    theme: "今天换一批身边的小事",
    cards: [...cards.slice(start), ...cards.slice(0, start)].slice(0, 6),
  };
}

export async function runTutorExplore({ grade = "三年级", interest = "", dateKey = "" } = {}) {
  const fallback = dailyExploreFallback(dateKey);
  const prompt = `为一名小学${grade}孩子设计一组课后拓展互动，日期：${cleanText(dateKey, 10) || "今天"}，兴趣关键词：${cleanText(interest, 80) || "广泛探索"}。
请输出与昨天不同的一批新内容，不要重复旧卡片。严格 JSON：
{"theme":"今天的探索主题（20字内）","cards":[{"category":"学科拓展|亲近自然|亲子互动|感知爱|阅读拓展|双语练习|国际视野|编程辅导|编程思维|AI互动|自我学习","title":"活动标题","why":"为什么值得做（50字内）","activity":"孩子能做的具体活动（80字内）","parent_tip":"给家长的一句引导（50字内）","minutes":5-30}],"challenge":"一个今天可完成的小挑战（60字内）","deep_questions":[{"subject":"数学|语文|英语|科学","question":"一个适合该年级的开放性问题，引发深度思考","hint":"给孩子的思考提示"}]}
要求：至少 6 张卡片，覆盖自然、亲子、阅读、双语、编程/AI 等不同方向；活动要安全、低成本、适合家庭；不布置超纲学科刷题，不制造家长焦虑；语言适合孩子。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是小学教陪搭子的课后拓展设计师。你重视孩子的好奇心、主动性、阅读、双语、编程思维、自然观察、亲子互动和国际化视野；活动具体、安全、低成本，不做学科焦虑营销。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 4200,
      fetchTimeout: 40000,
      preferDeepSeek: true,
    });
    return sanitizeExplore(result.data, fallback);
  } catch (error) {
    console.warn("[tutor/explore] AI 拓展降级:", error?.message || error);
    return fallback;
  }
}

function sanitizeExplore(raw, fallback = EXPLORE_FALLBACK) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const cards = (Array.isArray(data.cards) ? data.cards : []).slice(0, 10).map((item) => ({
    category: cleanText(item?.category, 16) || "拓展",
    title: cleanText(item?.title, 40),
    why: cleanText(item?.why, 120),
    activity: cleanText(item?.activity, 220),
    parent_tip: cleanText(item?.parent_tip, 120),
    minutes: Math.max(5, Math.min(60, Math.round(Number(item?.minutes) || 15))),
  })).filter((item) => item.title && item.activity);
  return {
    theme: cleanText(data.theme, 40) || fallback.theme,
    cards: cards.length >= 3 ? cards : fallback.cards,
    challenge: cleanText(data.challenge, 160) || fallback.challenge,
    deep_questions: (Array.isArray(data.deep_questions) ? data.deep_questions : []).slice(0, 4).map((item) => ({
      subject: cleanText(item?.subject, 12),
      question: cleanText(item?.question, 180),
      hint: cleanText(item?.hint, 120),
    })).filter((item) => item.question).length ? (Array.isArray(data.deep_questions) ? data.deep_questions : []).slice(0, 4).map((item) => ({
      subject: cleanText(item?.subject, 12),
      question: cleanText(item?.question, 180),
      hint: cleanText(item?.hint, 120),
    })).filter((item) => item.question) : fallback.deep_questions,
    disclaimer: DISCLAIMER,
  };
}

export { DISCLAIMER as TUTOR_DISCLAIMER, HEART_DISCLAIMER as TUTOR_HEART_DISCLAIMER, heartFallback as tutorHeartFallback };
