// 学习搭子的纯数据层：目标、搭子的同修内容、随手记录回应与自动复盘。
// 不依赖 React / 网络，方便单测；界面只负责展示和收集用户输入。

function clampText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function normalizeGoal(raw, base) {
  const source = raw && typeof raw === "object" ? raw : {};
  const title = clampText(source.title, 40) || base.title;
  return {
    title,
    category: clampText(source.category, 16) || base.category || "我的学习",
    why: clampText(source.why, 120) || base.why || "因为这是我想留给自己的变化。",
    task: clampText(source.task, 80) || base.task || "今天完成一小步",
    target: Math.max(1, Math.min(99, Math.round(Number(source.target) || base.target || 1))),
    unit: clampText(source.unit, 8) || base.unit || "次",
    exploration: clampText(source.exploration, 120) || base.exploration || `从一个和「${title}」有关、但没试过的小方向开始`,
    updated_at: source.updated_at || base.updated_at || null,
  };
}

export function focusOf(goal) {
  const text = `${goal.title} ${goal.category} ${goal.task}`;
  if (/考研|高考|考公|考证|雅思|托福|教资|考试|四六级|证书|法考|CPA|课业|作业|数学|高数|微积分|语文|物理|化学|生物|历史|地理|政治|试卷|复习|错题|刷题/i.test(text)) return "exam";
  // 球类与专项运动放在「健身」之前，避免「羽毛球」被泛化成普通锻炼。
  if (/足球|篮球|羽毛球|乒乓球|网球|排球|台球|棒球|高尔夫|飞盘|游泳|滑板|骑行|武术|拳击|跆拳道|攀岩/.test(text)) return "sports";
  if (/音乐|唱歌|声乐|乐理|编曲|作曲|乐器|钢琴|键盘|吉他|小提琴|尤克里里|架子鼓|古筝|笛子|二胡|口琴/.test(text)) return "music";
  if (/减肥|减脂|健身|运动|跑步|瑜伽|俯卧撑|锻炼/.test(text)) return "fitness";
  if (/读|书/.test(text)) return "reading";
  if (/编程|代码|开发|算法|程序/.test(text)) return "coding";
  if (/英语|日语|口语|语言|单词|听力/.test(text)) return "language";
  if (/写作|画画|摄影|手工|烹饪|厨艺|做菜|菜谱|烘焙|技能|设计/.test(text)) return "skill";
  return "general";
}

function categoryForFocus(focus) {
  return focus === "exam" ? "考试"
    : focus === "sports" ? "运动"
      : focus === "music" ? "音乐"
        : focus === "fitness" ? "健康"
          : focus === "reading" ? "阅读"
            : focus === "coding" ? "技能"
              : focus === "language" ? "语言"
                : focus === "skill" ? "兴趣" : "我的学习";
}

function dayOrdinal(dateKey) {
  const parsed = Date.parse(`${String(dateKey || "")}T00:00:00Z`);
  return Number.isFinite(parsed) ? Math.floor(parsed / 86400000) : Math.floor(Date.now() / 86400000);
}

const FOCUS_TEMPLATES = {
  exam: [
    { note: "我先做了一组小题，把不确定的题标出来，最后统一复盘。先做完再回头，比边做边怀疑更省力。", question: "今天你最有把握的一题，是怎么判断出来的？" },
    { note: "我把今天的知识点合上书讲了一遍，卡住的地方就是还没真正掌握的地方。", question: "如果现在讲给一个同学听，你会先从哪一步讲起？" },
  ],
  sports: [
    { note: "我先热身，再把今天的基本动作练了几组，最后停下来拉伸。今天不追强度，只确认动作稳不稳。", question: "今天哪个动作让你觉得最顺手，哪个还别扭？" },
    { note: "我把节奏放慢练了一遍，才发现稳定比用力更难，也更有用。", question: "如果明天只改一个动作，你会先改哪里？" },
  ],
  music: [
    { note: "我先听了一遍示范，再放慢速度分段练，卡住的那一小节单独多走了几遍。", question: "今天最顺的那一遍，是什么感觉？" },
    { note: "我把自己练的录下来回听，能听出一点比昨天稳了，也听出哪里还抢拍。", question: "如果只把一个小节练到满意，你会选哪一段？" },
  ],
  fitness: [
    { note: "我先做了热身，再完成一组基础动作，最后拉伸。今天不追强度，只确认动作稳不稳。", question: "今天身体给你的信号是什么？" },
    { note: "我把今天的动作放慢做了一遍，发现稳定比数量更难。", question: "哪个动作最需要你慢下来？" },
  ],
  reading: [
    { note: "我读了 10 页，记下一句最有触动的话，再问自己它和今天的生活有什么关系。", question: "如果只留一句话给明天的自己，你会写哪句？" },
    { note: "我读到一半停下来，用自己的话复述了一遍。能讲出来的部分，才是真的读进去了。", question: "今天读到的内容，哪一点最想讲给别人听？" },
  ],
  coding: [
    { note: "我写了一个最小可运行版本，再补了一个边界条件。最卡的不是逻辑，是给变量起名字。", question: "今天卡住的那一步，能不能拆成输入、处理和输出？" },
    { note: "我先把问题拆成三步，只让第一步跑通，没有急着写完整程序。", question: "今天哪一步可以先用最小版本验证？" },
  ],
  language: [
    { note: "我先听了一遍，再跟读三句，最后用自己的话复述。发音不准也先说完。", question: "今天想练的那句话，在什么场景里会用到？" },
    { note: "我把今天学的句子写进了一个小对话，发现会用比会背更重要。", question: "你能用今天的内容编一句自己的话吗？" },
  ],
  skill: [
    { note: "我先看了一遍示范，再照着做一次，最后停在一个不完美但完成的小作品上。", question: "如果明天只改进一个细节，你会选哪里？" },
    { note: "我把练习分成观察、模仿、独立做三步，今天只完成了前两步。", question: "今天哪一步最像在进步，哪一步只是看起来忙？" },
  ],
  general: [
    { note: "我把今天的小事做了一遍，记下最卡的一步，没有追求一次做好。", question: "今天哪一步最难开始？" },
    { note: "我先设了一个 10 分钟计时器，时间到了就停下来记录。", question: "如果只做 5 分钟，你会先做哪一步？" },
  ],
};

export function resolveStudyGoal(state, profile) {
  const answers = profile?.answers && typeof profile.answers === "object" ? profile.answers : {};
  const planTitle = String(profile?.plan_title || "");
  const titleFromPlan = planTitle.split("·")[0].trim();
  const base = {
    title: clampText(answers.goal, 40) || titleFromPlan || "我的学习目标",
    category: clampText(answers.category, 16) || "",
    why: clampText(answers.why, 120) || "因为这是我想留给自己的变化。",
    task: clampText(answers.task, 80) || "今天完成一小步",
    target: 1,
    unit: "次",
    exploration: "",
  };
  base.exploration = `从一个和「${base.title}」有关、但没试过的小方向开始`;
  const normalized = normalizeGoal(state?.study_goal, base);
  // 用户后来改过目标时，分类和探索方向要跟着新目标走，不能停留在最初认领时的领域。
  if (!clampText(state?.study_goal?.category, 16) && !clampText(answers.category, 16)) {
    normalized.category = categoryForFocus(focusOf(normalized));
  }
  if (!clampText(state?.study_goal?.exploration, 120)) {
    normalized.exploration = `从一个和「${normalized.title}」有关、但没试过的小方向开始`;
  }
  return normalized;
}

/** 搭子今天也学同一件事：给自己一份同修记录，交给界面做对照。 */
export function buddyStudyFor(goal, persona, dateKey) {
  const templates = FOCUS_TEMPLATES[focusOf(goal)] || FOCUS_TEMPLATES.general;
  const picked = templates[dayOrdinal(dateKey) % templates.length];
  const tone = persona === "strict" ? "我按计划做完了" : persona === "buddy" ? "我今天也冲了一次" : "我今天慢慢做了一遍";
  const learned = persona === "strict"
    ? "我学到先把方法拆成步骤，再确认哪一步真正有效。"
    : persona === "buddy"
      ? "我学到先动手，答案会在做的过程中变清楚。"
      : "我学到不急着做好，先看清自己停在哪里。";
  return {
    activity: `${tone}「${goal.task}」。${picked.note}`,
    learned,
    tomorrow: `再练一次「${goal.task}」，把最卡的那一步说得更具体。`,
    question: picked.question,
  };
}

export function shortText(value, max = 40) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function buddyReplyFor({ mode, goal, makeup = false, text = "" }) {
  if (makeup) return "补上的不是欠下的任务，只是你想留住的一天。";
  if (mode === "语音") return "这段声音留住了你此刻的想法，不用再转成标准答案。";
  if (mode === "照片") return "这张照片留下了今天的学习片段。";
  if (mode === "讲题") return "能把题讲出来，就已经看清了一半思路。";
  if (mode === "自定义") return "这是你自己定义的记录方式，我照它继续陪你。";
  return text ? `“${shortText(text, 32)}”这句很真实。今天先到这里，也很好。` : `今天留下「${goal.task}」这一点，就很好。`;
}

/** Agent 自动复盘：只根据当天真实记录和用户写下的对照，不虚构收获。 */
export function buildAutoReview({ entries = [], feedback = null, study, goal }) {
  const known = new Set();
  const list = (Array.isArray(entries) ? entries : []).filter(entry => {
    if (!entry || ["buddy", "assistant", "example"].includes(entry.source)) return false;
    if (entry.id && known.has(entry.id)) return false;
    if (entry.id) known.add(entry.id);
    return true;
  });
  const latest = list[0];
  const modes = [...new Set(list.map((entry) => entry?.mode).filter(Boolean))];
  const combined = list.map((entry) => `${entry?.text || ""}`).join(" ");
  const stuck = /错|难|卡|不会|焦虑|没懂|没弄明白|没(?:有)?(?:做完|完成|学完)|尚未|还差/.test(combined);
  const completed = list.some(entry => entry.completion === "done");
  const action = feedback?.activity
    ? `你写下：“${shortText(feedback.activity, 80)}”`
    : list.length > 0
      ? `留下 ${list.length} 条记录${modes.length ? `（${modes.join("、")}）` : ""}${latest?.text ? `。最近一条：“${shortText(latest.text, 50)}”` : "。"}`
      : "这一天没有打卡记录。";
  const insight = feedback?.learned
    ? `你写下：“${shortText(feedback.learned, 50)}”`
    : stuck
      ? "记录里出现了卡点。先找到最具体的一处，不用否定整件事。"
      : completed
        ? "记录里有完成和推进。哪一步真正帮到了你，值得再确认。"
        : "记录还在，哪一点值得带走，由你确认。";
  const direction = feedback?.tomorrow
    ? `你定下：“${shortText(feedback.tomorrow, 50)}”`
    : stuck
      ? "下一步只重做最卡的一处，把动作缩小到能开始。"
      : "下一步不用更大，从今天最真实的一条记录继续。";
  return {
    user: { action, insight, direction, completed: list.filter(entry => entry.completion === "done").length },
    buddy: {
      action: study.activity,
      insight: latest?.text ? `我听见你写下“${shortText(latest.text, 36)}”。${study.learned}` : study.learned,
      direction: study.tomorrow,
    },
    gainPrompt: feedback?.learned ? "这个收获是怎么发生的？下次怎样再用一次？" : study.question,
    nextPrompt: feedback?.tomorrow
      ? "要让这一步更容易开始，需要提前准备什么？"
      : stuck
        ? "最卡的那一处是什么？能缩成哪一个动作？"
        : "接下来，你想继续、调整，还是停一停？",
    task: goal.task,
  };
}

export function displayDateLabel(dateKey) {
  const date = new Date(`${dateKey || ""}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey || "";
  return date.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" });
}
