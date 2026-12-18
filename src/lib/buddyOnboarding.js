// 搭子空间首聊画像：按搭子类型提出最少的问题，允许跳过。
// 回答会写回领域档案，并给育儿/家庭医生/教陪等面板落一份可直接使用的状态。
import { isParentingBuddy } from "./parentingBuddy.js";
import { isFamilyDoctorBuddy } from "./familyDoctor.js";
import { isTutorBuddy } from "./tutorBuddy.js";
import { shanghaiTodayKey } from "./timeCore.js";

const SKIP_ANSWERS = new Set(["先不填", "不想回答", "跳过", "暂时不填", "不回答"]);
const CHINESE_NUMBERS = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
// 自定义搭子没有写问题时会落到这三句默认问法；它们由搭子自己的能力重新生成，避免所有搭子问得一样。
const GENERIC_ASKS = new Set([
  "你最想先解决什么？",
  "你希望它怎么陪你？",
  "一周大概能投入多少时间？",
]);
// 自定义搭子没有写计划模板时，后端会补这两套通用计划；它们不代表用户的真实目标。
const GENERIC_PLAN_LINES = new Set([
  "先按「{time}」的节奏来，不把计划排满",
  "每次只推进一个最小动作，做完就算数",
  "状态不好就降级，不催你",
  "先按自己的节奏来，不把计划排满",
  "每次只推进一个最小动作",
]);

export function isSkipAnswer(value) {
  return SKIP_ANSWERS.has(String(value || "").trim());
}

function parseNumber(value) {
  const text = String(value || "").trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  if (CHINESE_NUMBERS[text] != null) return CHINESE_NUMBERS[text];
  const teen = text.match(/^十([一二三四五六七八九])$/);
  if (teen) return 10 + CHINESE_NUMBERS[teen[1]];
  const twenty = text.match(/^二十([一二三四五六七八九])?$/);
  if (twenty) return 20 + (twenty[1] ? CHINESE_NUMBERS[twenty[1]] : 0);
  const digits = text.match(/(\d+(?:\.\d+)?)/);
  return digits ? Number(digits[1]) : null;
}

/** 从「3岁」「三岁半」「8个月」「2023-05-01」推导出生日期；无法判断时返回空串。 */
export function birthDateFromAge(input) {
  const text = String(input || "").trim();
  if (!text) return "";
  const exact = text.match(/\d{4}-\d{2}-\d{2}/);
  if (exact) return exact[0];
  const yearsMatch = text.match(/([0-9]+|[一二两三四五六七八九十]+)\s*岁(半)?/);
  const monthsMatch = text.match(/([0-9]+|[一二两三四五六七八九十]+)\s*个?月/);
  let years = 0;
  let months = 0;
  if (yearsMatch) {
    years = parseNumber(yearsMatch[1]) || 0;
    if (yearsMatch[2]) months += 6;
  }
  if (monthsMatch) months += parseNumber(monthsMatch[1]) || 0;
  const totalMonths = years * 12 + months;
  if (!totalMonths || totalMonths < 0) return "";
  const [year, month, day] = shanghaiTodayKey().split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCMonth(date.getUTCMonth() - totalMonths);
  return date.toISOString().slice(0, 10);
}

function configuredQuestions(buddy) {
  return (Array.isArray(buddy?.questions) ? buddy.questions : [])
    .map((question, index) => ({
      key: String(question?.key || `focus_${index + 1}`).slice(0, 32),
      ask: String(question?.ask || "").slice(0, 80),
      chips: Array.isArray(question?.chips) ? question.chips.slice(0, 6) : [],
      allowInput: question?.allowInput !== false,
    }))
    .filter((question) => question.ask)
    .slice(0, 5);
}

function compactChip(value, max = 12) {
  const text = String(value || "").replace(/[《》]/g, "").trim();
  if (!text) return "";
  const clause = text.split(/[，,。；;、\n]/)[0].trim() || text;
  return clause.slice(0, max);
}

/** 从搭子的真实能力、场景和动作里取选项，而不是套一句所有搭子通用的话。 */
function buddyChips(buddy, limit = 6) {
  const sources = [
    ...(Array.isArray(buddy?.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy?.home?.scenarios) ? buddy.home.scenarios.map((item) => item?.title) : []),
    ...(Array.isArray(buddy?.actions) ? buddy.actions : []),
  ];
  const seen = new Set();
  const out = [];
  for (const source of sources) {
    const chip = compactChip(source);
    if (!chip || seen.has(chip)) continue;
    seen.add(chip);
    out.push(chip);
    if (out.length >= limit) break;
  }
  return out;
}

function derivedQuestions(buddy) {
  const chips = buddyChips(buddy);
  const scenarios = (Array.isArray(buddy?.home?.scenarios) ? buddy.home.scenarios : [])
    .map((item) => compactChip(item?.title))
    .filter(Boolean)
    .slice(0, 4);
  return [
    {
      key: "goal",
      ask: "这段时间最想让它帮你做到什么？",
      chips: chips.length > 0 ? chips : ["先试试", "养成习惯", "做出成果"],
      allowInput: true,
    },
    ...(scenarios.length > 0
      ? [{ key: "focus", ask: "先从哪个场景开始？", chips: scenarios, allowInput: true }]
      : []),
    { key: "style", ask: "你希望它以什么节奏陪你？", chips: ["先轻一点", "按计划推进", "一起冲一下"], allowInput: true },
  ];
}

function isGenericCustomPlan(buddy) {
  if (!buddy?.custom) return false;
  const title = String(buddy?.plan?.title || "").trim();
  const lines = (Array.isArray(buddy?.plan?.lines) ? buddy.plan.lines : [])
    .map((line) => String(line || "").trim())
    .filter(Boolean);
  const genericTitle = !title || title === "「{goal}」陪伴计划";
  const genericLines = lines.length === 0 || lines.every((line) => GENERIC_PLAN_LINES.has(line));
  return genericTitle && genericLines;
}

/** 首聊卡上展示这颗搭子真正会调用的能力，让用户知道方案不是套模板。 */
export function buddyDesignFocus(buddy) {
  const candidates = [
    buddy?.home?.focus,
    ...(Array.isArray(buddy?.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy?.actions) ? buddy.actions : []),
  ];
  return candidates
    .map((item) => compactChip(item, 18))
    .filter(Boolean)
    .slice(0, 2)
    .join("、");
}

/** 首聊问题：育儿/家庭/教陪用领域问题，其他搭子沿用认领问题。 */
export function onboardingQuestions(buddy) {
  if (isParentingBuddy(buddy)) {
    return [
      { key: "child_age", ask: "孩子现在多大了？", chips: ["1岁", "2岁", "3岁", "4岁", "5岁", "6岁"], allowInput: true },
      { key: "child_focus", ask: "你最想先关注哪方面？", chips: ["生长发育", "喂养与营养", "睡眠", "健康与就医", "亲子互动", "早教"], allowInput: true },
      { key: "child_name", ask: "孩子怎么称呼？", chips: [], allowInput: true },
      { key: "child_gender", ask: "男孩还是女孩？", chips: ["男孩", "女孩", "先不填"], allowInput: false },
    ];
  }
  if (isTutorBuddy(buddy)) {
    return [
      { key: "grade", ask: "孩子现在几年级？", chips: ["一年级", "二年级", "三年级", "四年级", "五年级", "六年级"], allowInput: true },
      { key: "focus", ask: "你最希望孩子先改善什么？", chips: ["主动写作业", "时间观念", "专注力", "错题订正", "表达与思辨"], allowInput: true },
    ];
  }
  if (isFamilyDoctorBuddy(buddy)) {
    return [
      { key: "member_relation", ask: "主要是谁的健康需要照顾？", chips: ["爸爸", "妈妈", "孩子", "老人", "我自己"], allowInput: true },
      { key: "member_age", ask: "TA 大概多大了？", chips: ["3岁", "30岁", "60岁", "70岁以上"], allowInput: true },
      { key: "member_name", ask: "怎么称呼 TA？", chips: [], allowInput: true },
    ];
  }
  const configured = configuredQuestions(buddy);
  // 有真正的领域问题时只用这些；系统补的默认问法会混在末尾，按这颗搭子的
  // 能力、场景和动作重新生成，让每颗搭子问的和用户真正要解决的事对得上。
  const specific = configured.filter((question) => !GENERIC_ASKS.has(question.ask));
  if (specific.length > 0) {
    if (specific.length >= 2) return specific.slice(0, 5);
    const paceQuestion = derivedQuestions(buddy).find((question) => question.key === "style");
    return [...specific, ...(paceQuestion ? [paceQuestion] : [])].slice(0, 5);
  }
  return derivedQuestions(buddy);
}

/** 根据已回答的部分生成计划；跳过的字段使用默认方案。 */
export function buildOnboardingPlan(buddy, answers = {}) {
  if (isParentingBuddy(buddy)) {
    const age = String(answers.child_age || "").slice(0, 12) || "孩子";
    const focus = String(answers.child_focus || "").slice(0, 20) || "生长发育";
    return {
      title: `围绕${age}孩子的养育方案`,
      lines: [
        `先按 ${age} 的年龄阶段，梳理${focus}的重点和观察指标`,
        "成长曲线、健康指导和喂养建议都会按这个年龄段调整",
        "不确定的健康问题先记录，再决定是否就医，不硬扛",
      ],
    };
  }
  if (isTutorBuddy(buddy)) {
    const grade = String(answers.grade || "").slice(0, 12) || "小学";
    const focus = String(answers.focus || "").slice(0, 20) || "主动学习";
    return {
      title: `${grade} · 陪学与${focus}计划`,
      lines: [
        `按 ${grade} 的节奏安排作业、番茄钟和检查`,
        `先围绕「${focus}」设计每天的一小步`,
        "每周回看一次错题和进步，不拿孩子和别人比较",
      ],
    };
  }
  if (isFamilyDoctorBuddy(buddy)) {
    const relation = String(answers.member_relation || "").slice(0, 20) || "家人";
    const age = String(answers.member_age || "").slice(0, 12);
    return {
      title: `${relation}的健康管理${age ? ` · ${age}` : ""}`,
      lines: [
        "先把成员档案、在服药物和最近指标放在一处",
        "按年龄和慢病情况整理观察重点与复查提醒",
        "出现急症信号先按就医红线处理，不替代医生诊断",
      ],
    };
  }
  // 没有任何领域计划模板的自定义搭子：直接用用户这次说的目标、场景和节奏生成，
  // 不把「先按自己的节奏来」这种通用话当成个性化方案。
  if (isGenericCustomPlan(buddy)) {
    const primary = String(answers.goal || answers.focus || answers.topic || "").slice(0, 30);
    const focus = String(answers.focus || answers.task || "").slice(0, 30);
    const style = String(answers.style || "").slice(0, 20);
    const ability = (buddy.abilities || [])
      .map((item) => compactChip(item, 18))
      .find((item) => item && item !== primary) || "";
    return {
      title: primary ? `「${primary}」 · 专属陪伴计划` : `${buddy.name || "我的搭子"} · 专属陪伴计划`,
      lines: [
        primary
          ? `先围绕「${primary}」开始${ability ? `，用「${ability}」帮你` : ""}`
          : (ability ? `先按你的节奏，用「${ability}」帮你` : "先按你的节奏，不把计划排满"),
        focus ? `先解决「${focus}」，每次只推进一件小事` : "每次只推进一件最小的事，做完就记下来",
        style ? `按「${style}」的方式陪你，不催你、也不替你决定` : "按你的节奏调整，状态不好就降级",
      ],
    };
  }
  const titleFn = buddy?.planTitle;
  const linesFn = buddy?.planLines;
  const title = typeof titleFn === "function"
    ? titleFn(answers)
    : `${answers.goal || buddy?.name || "我的目标"} · 陪伴计划`;
  const lines = typeof linesFn === "function" ? linesFn(answers) : [
    "先按自己的节奏来，不把计划排满",
    "每次只推进一个最小动作，做完就算数",
    "状态不好就降级，不催你",
  ];
  // 自定义搭子的计划占位符可能和这次画像的 key 不同，别把「待定」直接露给用户。
  const primary = Object.values(answers).map((value) => String(value || "").trim()).find(Boolean) || "";
  const fill = (value) => String(value || "").replace(/待定/g, primary || "按你的节奏");
  return {
    title: fill(title).slice(0, 80),
    lines: (Array.isArray(lines) ? lines : []).slice(0, 8).map((line) => fill(line).slice(0, 120)),
  };
}

/** 把画像落到具体面板能读取的状态里（育儿孩子年龄、教陪年级、家庭医生成员）。 */
export function buildOnboardingStatePatch(buddy, answers = {}, state = {}) {
  const patch = {};
  if (isParentingBuddy(buddy)) {
    const birthDate = birthDateFromAge(answers.child_age);
    if (birthDate) {
      const current = state.parenting && typeof state.parenting === "object" ? state.parenting : {};
      const child = current.child && typeof current.child === "object" ? current.child : {};
      patch.parenting = {
        ...current,
        child: {
          ...child,
          ...(answers.child_name ? { name: String(answers.child_name).slice(0, 20) } : {}),
          birth_date: birthDate,
          ...(String(answers.child_gender || "") === "男孩" ? { gender: "male" } : {}),
          ...(String(answers.child_gender || "") === "女孩" ? { gender: "female" } : {}),
        },
      };
    }
  } else if (isTutorBuddy(buddy)) {
    if (answers.grade) {
      const current = state.tutor && typeof state.tutor === "object" ? state.tutor : {};
      patch.tutor = { ...current, grade: String(answers.grade).slice(0, 10) };
    }
  } else if (isFamilyDoctorBuddy(buddy)) {
    const birthDate = birthDateFromAge(answers.member_age);
    if (birthDate || answers.member_relation || answers.member_name) {
      const current = state.family_doctor && typeof state.family_doctor === "object" ? state.family_doctor : {};
      const members = Array.isArray(current.members) ? [...current.members] : [];
      const member = {
        id: `member_${Date.now().toString(36)}`,
        name: String(answers.member_name || answers.member_relation || "家人").slice(0, 20),
        relation: String(answers.member_relation || "").slice(0, 20),
        birth_date: birthDate,
        gender: "",
        blood_type: "",
        allergies: "",
        conditions: "",
        medical_history: "",
        created_at: new Date().toISOString(),
      };
      patch.family_doctor = {
        ...current,
        members: [...members, member].slice(0, 12),
        active_member_id: member.id,
      };
    }
  }
  return patch;
}
