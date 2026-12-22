// 搭子空间的页面模块配置：
// 内置板块由 buddy.sections 提供；用户可以在每颗搭子里增减、排序，并加入
// 适合自己场景的专业模块（清单 / 笔记 / 数值追踪）。
// 首页聊天永远第一栏，协同永远第二栏，其余模块由用户安排。

import { isParentingBuddy } from "./parentingBuddy.js";
import { isFamilyDoctorBuddy } from "./familyDoctor.js";
import { isKitchenBuddy } from "./kitchen.js";
import { isDestinyBuddy } from "./destinyBuddy.js";
import { isTarotBuddy, tarotModules, tarotModuleTemplates } from "./tarotBuddy.js";
import { isPsychologyBuddy, psychologyModuleTemplates } from "./psychologyBuddy.js";
import { isTutorBuddy } from "./tutorBuddy.js";
import { isLanguagePracticeBuddy } from "./voiceLanguages.js";
import {
  PAPER_FEATURE_RE, PAPER_REVISION_DEFAULT, PAPER_SEARCH_DEFAULT,
  findPaperRevisionModule, findPaperSearchModule, isPaperBuddyMeta,
} from "../../shared/paperBuddy.js";

export const MAX_BUDDY_MODULES = 8;

const BUILTIN_ICONS = {
  今日: "sun",
  解题: "lightbulb",
  协同: "users",
  周报: "bar-chart",
  画像: "user-circle",
  行程: "map-pin",
  清单: "list-checks",
  灵感: "sparkles",
  在读: "book-open",
  书架: "library",
  笔记: "sticky-note",
  打卡: "check-circle",
  习惯: "calendar-check",
  课表: "calendar-days",
  记录: "clipboard-list",
  身体: "heart-pulse",
  "装备与知识": "backpack",
  学习计划: "calendar-days",
  番茄钟: "timer",
  学习场景: "armchair",
  资料: "folder-open",
  作业: "clipboard-list",
  答疑: "messages-square",
  互动: "sparkles",
  积分: "trophy",
  成长: "trophy",
  目标: "target",
  思辨: "brain",
  社团: "users",
  心理测试: "clipboard-list",
  心理阅读: "book-open",
  阅读与照见: "book-open",
  自我照见: "sparkles",
  倾诉与回应: "messages-square",
  塔罗: "sparkles",
  牌阵方案: "layout-grid",
  塔罗解答: "messages-square",
  口语剧场: "clapperboard",
  实时翻译: "languages",
};

const BUILTIN_RENDER = {
  study: { 今日: "chat", 解题: "solve", 周报: "weekly", 学习计划: "study_plan", 番茄钟: "study_timer", 学习场景: "study_scene" },
  travel: { 清单: "checklist", 灵感: "inspiration" },
  reading: { 书架: "shelf", 笔记: "reading_notes" },
  morning: { 习惯: "habit_chain" },
  running: { 记录: "running_log", 身体: "running_body", "装备与知识": "running_gear" },
  psychology: { 今日: "psych_today", 心理测试: "psych_test", 自我照见: "psych_reflect", 倾诉与回应: "psych_listen" },
  tutor: {
    今天: "tutor_today", 今日: "tutor_today",
    目标: "tutor_goal", 思辨: "tutor_mind", 社团: "tutor_clubs",
    作业: "tutor_homework", 答疑: "tutor_qa", 互动: "tutor_growth",
    积分: "tutor_points", 成长: "tutor_points",
  },
};

const MODULE_TYPES = new Set(["checklist", "notes", "tracker", "assistant", "parenting_growth", "parenting_archive", "family_doctor", "family_health_records", "family_health_care", "family_health_consult", "family_health_medication", "family_health_report", "family_health_tcm", "kitchen_recipes", "kitchen_weekly", "kitchen_cook", "kitchen_ratio", "kitchen_insights", "kitchen_inventions", "kitchen_merchants", "destiny", "psych_test", "psych_reading", "psych_listen", "psych_today", "psych_reflect", "tutor_today", "tutor_goal", "tutor_mind", "tutor_clubs", "tutor_homework", "tutor_qa", "tutor_growth", "tutor_points", "tarot", "tarot_spreads", "tarot_answer", "study_plan", "study_timer", "study_scene", "paper_generate", "language_theater", "language_translate"]);

const TUTOR_MODULES = [
  { id: "目标", label: "目标", type: "tutor_goal", icon: "target", hint: "全球胜任力图谱与今日学习地图" },
  { id: "作业", label: "作业", type: "tutor_homework", icon: "clipboard-list", hint: "录入作业、估时、番茄钟、拍照检查与错题集" },
  { id: "思辨", label: "思辨", type: "tutor_mind", icon: "brain", hint: "每天换一批：人文素养、独立思考、爱与表达、全球议题" },
  { id: "社团", label: "社团", type: "tutor_clubs", icon: "users", hint: "戏剧、民乐、科创、体育、阅读，每天换活动" },
  { id: "答疑", label: "答疑", type: "tutor_qa", icon: "messages-square", hint: "拍照/文件/语音提问，先思路后答案" },
  { id: "互动", label: "互动", type: "tutor_growth", icon: "sparkles", hint: "每天换一批自然、阅读、双语、编程、AI 与亲子互动" },
  { id: "积分", label: "成长", type: "tutor_points", icon: "trophy", hint: "勋章、积分、实际数据与家长管理" },
];

const RETIRED_TUTOR_MODULES = new Set(["今日", "今天", "tutor_today"]);

const TUTOR_MODULE_INDEX = new Map(TUTOR_MODULES.map((module, index) => [module.id, index]));
for (const module of TUTOR_MODULES) TUTOR_MODULE_INDEX.set(module.type, TUTOR_MODULES.indexOf(module));

const PRO_TEMPLATES = {
  travel: [
    {
      id: "pro_travel_budget",
      label: "预算",
      type: "tracker",
      icon: "wallet",
      metric: "花费",
      unit: "元",
      aggregate: "sum",
      hint: "交通、住宿、门票和餐饮，随手记一笔",
    },
    {
      id: "pro_travel_docs",
      label: "证件",
      type: "checklist",
      icon: "badge-check",
      items: ["身份证 / 护照", "签证 / 签注", "机票 / 车票", "酒店确认单", "旅行保险"],
      hint: "出发前逐项核对，不再临门翻包",
    },
    {
      id: "pro_travel_booking",
      label: "预订",
      type: "checklist",
      icon: "calendar-check",
      items: ["往返交通", "住宿", "门票 / 预约", "接送机", "餐厅"],
      hint: "把待订和已订的行程收在一处",
    },
    {
      id: "pro_travel_notes",
      label: "旅行手记",
      type: "notes",
      icon: "notebook-pen",
      hint: "路上的细节、好用的小店，留到下次再看",
    },
    {
      id: "pro_travel_weather",
      label: "天气与备选",
      type: "notes",
      icon: "cloud-sun",
      hint: "把天气变化和室内备选方案放在这里",
    },
  ],
  running: [
    {
      id: "pro_running_race",
      label: "比赛计划",
      type: "notes",
      icon: "trophy",
      hint: "比赛日、目标成绩、配速和补给策略",
    },
    {
      id: "pro_running_shoes",
      label: "跑鞋里程",
      type: "tracker",
      icon: "footprints",
      metric: "跑量",
      unit: "km",
      aggregate: "sum",
      hint: "记录每双鞋的累计里程，及时换鞋",
    },
    {
      id: "pro_running_injury",
      label: "伤病记录",
      type: "notes",
      icon: "heart-pulse",
      hint: "疼痛位置、出现时间和恢复情况",
    },
    {
      id: "pro_running_fuel",
      label: "补给方案",
      type: "notes",
      icon: "fuel",
      hint: "长距离前的碳水、途中的水和能量胶",
    },
  ],
  reading: [
    {
      id: "pro_reading_list",
      label: "书单",
      type: "checklist",
      icon: "library",
      items: [],
      hint: "把想读的下一本排进来，一本一本划掉",
    },
    {
      id: "pro_reading_quotes",
      label: "金句",
      type: "notes",
      icon: "bookmark",
      hint: "存下打动你的句子，月底回看",
    },
    {
      id: "pro_reading_stats",
      label: "阅读统计",
      type: "tracker",
      icon: "bar-chart",
      metric: "阅读",
      unit: "分钟",
      aggregate: "sum",
      hint: "每天记一下读了多少分钟，看见积累",
    },
    {
      id: "pro_reading_plan",
      label: "读书计划",
      type: "notes",
      icon: "target",
      hint: "下一阶段读什么、为什么读",
    },
  ],
  study: [
    {
      id: "pro_study_mistakes",
      label: "错题本",
      type: "notes",
      icon: "notebook-pen",
      hint: "按科目记下错因和正确思路",
    },
    {
      id: "pro_study_resources",
      label: "资料库",
      type: "notes",
      icon: "folder-open",
      hint: "常用讲义、链接和复习范围",
    },
    {
      id: "pro_study_mock",
      label: "模考记录",
      type: "tracker",
      icon: "gauge",
      metric: "得分",
      unit: "分",
      aggregate: "latest",
      hint: "记录每次模考的分数和薄弱项",
    },
    {
      id: "pro_study_progress",
      label: "科目进度",
      type: "checklist",
      icon: "list-checks",
      items: [],
      hint: "把各科章节拆成可勾选的小目标",
    },
  ],
  morning: [
    {
      id: "pro_morning_sleep",
      label: "睡眠记录",
      type: "tracker",
      icon: "moon",
      metric: "睡眠",
      unit: "小时",
      aggregate: "avg",
      hint: "记下昨晚睡了几小时，找出起床困难的原因",
    },
    {
      id: "pro_morning_journal",
      label: "晨间日记",
      type: "notes",
      icon: "pen-line",
      hint: "起床后的第一个念头，或今天最重要的一件事",
    },
    {
      id: "pro_morning_challenge",
      label: "早起挑战",
      type: "checklist",
      icon: "target",
      items: ["连续 7 天按目标起床", "睡前 1 小时放下手机", "起床后完成微习惯链"],
      hint: "给自己设一轮小挑战，逐项完成",
    },
  ],
  custom: [
    {
      id: "pro_custom_checklist",
      label: "清单",
      type: "checklist",
      icon: "list-checks",
      items: [],
      hint: "适合证件、装备、待办这类逐项核对的内容",
    },
    {
      id: "pro_custom_notes",
      label: "笔记",
      type: "notes",
      icon: "sticky-note",
      hint: "适合复盘、计划、灵感和参考资料",
    },
    {
      id: "pro_custom_tracker",
      label: "追踪",
      type: "tracker",
      icon: "gauge",
      metric: "数值",
      aggregate: "latest",
      hint: "适合预算、里程、睡眠、得分这类数值记录",
    },
  ],
};

const TYPE_LABELS = {
  chat: "聊天",
  collab: "协同",
  profile: "画像",
  solve: "解题",
  weekly: "周报",
  running_log: "记录",
  running_body: "身体",
  running_gear: "装备与知识",
  inspiration: "灵感",
  shelf: "书架",
  reading_notes: "笔记",
  checklist: "清单",
  habit_chain: "习惯",
  custom_materials: "资料",
  notes: "笔记",
  tracker: "追踪",
  assistant: "智能功能",
  parenting_growth: "成长曲线",
  parenting_archive: "成长档案",
  family_doctor: "家庭医生",
  family_health_records: "健康档案",
  family_health_care: "轻护理",
  family_health_consult: "轻问诊",
  family_health_medication: "用药管理",
  family_health_report: "报告评估",
  family_health_tcm: "中医问诊",
  kitchen_recipes: "菜谱",
  kitchen_weekly: "每周菜单",
  kitchen_cook: "实时跟做",
  kitchen_ratio: "食材配比",
  kitchen_insights: "心得广场",
  kitchen_inventions: "创意发明",
  kitchen_merchants: "商家后厨",
  destiny: "命理排盘",
  tutor_today: "今日陪学",
  tutor_goal: "目标",
  tutor_mind: "思辨",
  tutor_clubs: "社团",
  tutor_homework: "作业",
  tutor_qa: "答疑",
  tutor_growth: "互动拓展",
  tutor_points: "成长",
  psych_today: "今日状态",
  psych_test: "心理测试",
  psych_reading: "阅读与照见",
  psych_reflect: "自我照见",
  psych_listen: "倾诉与回应",
  tarot: "塔罗占卜",
  tarot_spreads: "牌阵方案",
  tarot_answer: "塔罗解答",
  language_theater: "口语剧场",
  language_translate: "实时翻译",
  study_plan: "学习计划",
  study_timer: "番茄钟",
  study_scene: "学习场景",
  paper_generate: "生成论文",
  upcoming: "预告",
};

export function moduleTypeLabel(type) {
  return TYPE_LABELS[type] || "模块";
}

export function builtinModuleType(buddy, label, index) {
  const renderMap = BUILTIN_RENDER[buddy?.id]
    || (isPsychologyBuddy(buddy) ? BUILTIN_RENDER.psychology : null)
    || (isTutorBuddy(buddy) ? BUILTIN_RENDER.tutor : null);
  const specialized = renderMap?.[label];
  if (specialized) return specialized;
  if (isTarotBuddy(buddy) && /^塔罗/.test(String(label || ""))) return "tarot";
  if (isPsychologyBuddy(buddy) && label === "今天") return "psych_today";
  if (index === 0) return "chat";
  if (label === "协同") return "collab";
  if (label === "画像") return "profile";
  if (label === "资料") return buddy?.custom ? "custom_materials" : "upcoming";
  if (/健康观察|观察清单|健康清单/.test(label)) return "parenting_archive";
  if (/生长曲线|身高体重|成长曲线|发育曲线/.test(label)) return "parenting_growth";
  return renderMap?.[label] || "upcoming";
}

/** 教陪搭子按 v4 七栏补齐：目标、作业、思辨、社团、答疑、互动、成长。 */
function padTutorModules(buddy, modules) {
  if (!isTutorBuddy(buddy)) return modules;
  let out = modules
    .filter((module) => !RETIRED_TUTOR_MODULES.has(module?.id) && !RETIRED_TUTOR_MODULES.has(module?.type))
    .map((module) => {
      if (module?.id === "积分" || module?.type === "tutor_points") return { ...module, label: "成长" };
      return module;
    });
  const has = (def) => out.some((module) => module.id === def.id || module.type === def.type);
  for (const def of TUTOR_MODULES) {
    if (has(def)) continue;
    if (out.length >= MAX_BUDDY_MODULES) break;
    const targetIndex = TUTOR_MODULE_INDEX.get(def.id);
    const insertAt = out.findIndex((module) => {
      const currentIndex = TUTOR_MODULE_INDEX.get(module.id) ?? TUTOR_MODULE_INDEX.get(module.type);
      return currentIndex !== undefined && currentIndex > targetIndex;
    });
    const entry = { ...def, builtin: true, locked: false };
    if (insertAt >= 0) out.splice(insertAt, 0, entry);
    else out.push(entry);
  }
  return out.slice(0, MAX_BUDDY_MODULES);
}

const LANGUAGE_THEATER_MODULE = {
  id: "language_theater",
  label: "口语剧场",
  type: "language_theater",
  icon: "clapperboard",
  hint: "按水平进入 3D 场景，说对意思虚拟人才会继续",
  builtin: false,
  locked: false,
};

const LANGUAGE_TRANSLATE_MODULE = {
  id: "language_translate",
  label: "实时翻译",
  type: "language_translate",
  icon: "languages",
  hint: "遇到任何需要翻译的真实沟通直接说，逐句同声传译；完成后可转为口语剧场再演练",
  builtin: false,
  locked: false,
};

const LANGUAGE_DEFAULT_MODULES = [LANGUAGE_THEATER_MODULE, LANGUAGE_TRANSLATE_MODULE];

const STUDY_MODULES = [
  {
    id: "学习场景",
    label: "学习场景",
    type: "study_scene",
    icon: "armchair",
    hint: "搭子自习小屋：今日节奏、记录对照与自动复盘",
    builtin: true,
    locked: true,
  },
  {
    id: "番茄钟",
    label: "番茄钟",
    type: "study_timer",
    icon: "timer",
    hint: "专注计时，和搭子一起推进今天这一小步",
    builtin: true,
    locked: true,
  },
  {
    id: "解题",
    label: "解题",
    type: "solve",
    icon: "lightbulb",
    hint: "拍照或输入题目，先思路再答案",
    builtin: true,
    locked: true,
  },
  {
    id: "协同",
    label: "协同",
    type: "collab",
    icon: "users",
    hint: "和搭子、朋友一起推进约定，资料与进展同步",
    builtin: true,
    locked: true,
  },
  {
    id: "今日",
    label: "今日",
    type: "chat",
    icon: "sun",
    hint: "和搭子对话，记录今天的想法与进展",
    builtin: true,
    locked: true,
  },
];

/** 学习搭子的固定目录：学习场景、番茄钟、解题、协同、今日。 */
export function studyModules() {
  return STUDY_MODULES.map((module) => ({ ...module }));
}

const PAPER_GENERATE_MODULE = {
  id: "paper_generate",
  label: "生成论文",
  type: "paper_generate",
  icon: "file-pen-line",
  hint: "提出论文主题，结合资料库与联网检索生成结构、初稿，并同步到论文修改",
  builtin: false,
  locked: false,
};

/** 识别论文搭子：名称/设定或已添加的论文修改功能，任意命中即可。 */
export function isPaperBuddy(buddy) {
  return isPaperBuddyMeta(buddy);
}

/** 论文搭子的固定目录：生成论文、论文修改、文献检索、资料、协同；不保留聊天、画像等其它栏目。 */
export function paperModules(buddy, profile = null) {
  const candidates = [];
  const seen = new Set();
  const collect = (entry) => {
    if (!entry || typeof entry !== "object") return;
    const safe = safeCustomModule(entry);
    if (!safe || safe.type !== "assistant" || seen.has(safe.id)) return;
    seen.add(safe.id);
    candidates.push(safe);
  };
  const saved = Array.isArray(profile?.layout?.modules) ? profile.layout.modules : [];
  for (const entry of saved) collect(entry);
  const configured = Array.isArray(buddy?.modules) ? buddy.modules : [];
  for (const entry of configured) collect(entry);

  const existingRevision = findPaperRevisionModule(candidates);
  const revision = existingRevision || { ...PAPER_REVISION_DEFAULT };
  const existingSearch = findPaperSearchModule(candidates, revision.id);
  const search = existingSearch || { ...PAPER_SEARCH_DEFAULT };

  return [
    { ...PAPER_GENERATE_MODULE, label: "生成论文", builtin: false, locked: true },
    {
      ...revision,
      label: "论文修改",
      type: "assistant",
      mode: "paper",
      icon: revision.icon || "book-open",
      builtin: false,
      locked: true,
    },
    {
      ...search,
      label: "文献检索",
      type: "assistant",
      mode: "guide",
      icon: search.icon || "book-open",
      builtin: false,
      locked: true,
    },
    {
      id: "资料",
      label: "资料",
      type: "custom_materials",
      icon: "folder-open",
      hint: "上传论文、笔记、数据或 PDF 等资料，作为论文搭子的统一资料库",
      builtin: true,
      locked: true,
    },
    {
      id: "协同",
      label: "协同",
      type: "collab",
      icon: "users",
      hint: "和搭子、朋友一起推进约定，资料与进展同步",
      builtin: true,
      locked: true,
    },
  ];
}

/** 论文搭子默认带【生成论文】，插在「修改论文」前面；没有修改论文时放在协同之后。 */
function padPaperGenerateModule(buddy, modules, profile = null) {
  if (!isPaperBuddy(buddy)) return modules;
  const archivedEntries = Array.isArray(profile?.layout?.archived) ? profile.layout.archived : [];
  const archived = archivedEntries.some((item) => {
    if (typeof item === "string") return item === "paper_generate" || item === "生成论文";
    if (!item || typeof item !== "object") return false;
    return item.id === "paper_generate" || item.type === "paper_generate" || item.label === "生成论文";
  });
  if (archived) return modules;
  if (modules.some((module) => module?.type === "paper_generate" || module?.id === "paper_generate" || module?.label === "生成论文")) {
    return modules;
  }
  const out = [...modules];
  const paperIndex = out.findIndex((module) => (
    module?.type === "assistant"
    && inferAssistantMode(module, `${module.label || ""} ${module.hint || ""} ${module.instructions || ""}`) === "paper"
  ));
  let insertAt = paperIndex;
  if (insertAt < 0) {
    const collabIndex = out.findIndex((module) => module.type === "collab" || module.id === "协同");
    insertAt = collabIndex >= 0 ? collabIndex + 1 : Math.min(1, out.length);
  }
  out.splice(insertAt, 0, { ...PAPER_GENERATE_MODULE });
  return out.slice(0, MAX_BUDDY_MODULES);
}

function hasLanguageModule(modules, def) {
  return modules.some((module) => (
    module?.type === def.type || module?.id === def.id || module?.label === def.label
  ));
}

function isArchivedLanguageModule(archivedEntries, def) {
  return archivedEntries.some((item) => {
    if (typeof item === "string") return item === def.id || item === def.label;
    if (!item || typeof item !== "object") return false;
    return item.id === def.id || item.id === def.label || item.type === def.type || item.label === def.label;
  });
}

function languageModuleInsertIndex(modules, def) {
  if (def.type === "language_translate") {
    const theaterIndex = modules.findIndex((item) => item.type === "language_theater" || item.id === "language_theater" || item.label === "口语剧场");
    if (theaterIndex >= 0) return theaterIndex + 1;
  }
  const collabIndex = modules.findIndex((item) => item.type === "collab" || item.id === "协同");
  return collabIndex >= 0 ? collabIndex + 1 : Math.min(1, modules.length);
}

/** 口语搭子默认带【口语剧场】和【实时翻译】，放在首页与协同之后、其他资料之前。 */
function withLanguageTheaterDefaults(buddy, modules) {
  if (!isLanguagePracticeBuddy(buddy)) return modules;
  const out = [...modules];
  for (const def of LANGUAGE_DEFAULT_MODULES) {
    if (hasLanguageModule(out, def)) continue;
    out.splice(languageModuleInsertIndex(out, def), 0, { ...def });
  }
  return out.slice(0, MAX_BUDDY_MODULES);
}

/** 口语搭子旧布局里缺少口语剧场/实时翻译时自动补上；用户主动收起的除外。 */
function padLanguageTheaterModule(buddy, modules, profile = null) {
  if (!isLanguagePracticeBuddy(buddy)) return modules;
  const archivedEntries = Array.isArray(profile?.layout?.archived) ? profile.layout.archived : [];
  const out = [...modules];
  for (const def of LANGUAGE_DEFAULT_MODULES) {
    if (isArchivedLanguageModule(archivedEntries, def)) continue;
    if (hasLanguageModule(out, def)) continue;
    out.splice(languageModuleInsertIndex(out, def), 0, { ...def });
  }
  return out.slice(0, MAX_BUDDY_MODULES);
}

/** 当前搭子的默认页面（来自 buddy.sections），首页 / 协同固定在前两栏 */
export function getDefaultModules(buddy) {
  if (isTarotBuddy(buddy)) return tarotModules();
  if (isPaperBuddy(buddy)) return paperModules(buddy, null);
  if (buddy?.id === "study") return studyModules();
  if (isFamilyDoctorBuddy(buddy)) return familyDoctorModules();
  if (isKitchenBuddy(buddy)) return kitchenModules();
  if (isDestinyBuddy(buddy)) return destinyModules();
  if (isTutorBuddy(buddy)) {
    return TUTOR_MODULES.map((module, index) => ({
      ...module,
      builtin: true,
      locked: index < 2,
    }));
  }
  const sections = Array.isArray(buddy?.sections) && buddy.sections.length > 0
    ? buddy.sections
    : ["今天"];
  const seen = new Set();
  const modules = sections
    .map((value, index) => {
      const rawLabel = String(value || "").trim().slice(0, 12);
      if (!rawLabel || seen.has(rawLabel)) return null;
      const legacyPsychologyToday = isPsychologyBuddy(buddy) && rawLabel === "今天";
      const psychologyReading = isPsychologyBuddy(buddy) && (rawLabel === "心理阅读" || rawLabel === "阅读与照见");
      const label = legacyPsychologyToday ? "今日" : psychologyReading ? "阅读与照见" : rawLabel;
      if (seen.has(label)) return null;
      seen.add(label);
      return {
        id: legacyPsychologyToday ? "今天" : rawLabel,
        label,
        type: builtinModuleType(buddy, rawLabel, index),
        icon: BUILTIN_ICONS[label] || "circle",
        builtin: true,
        locked: index < 2,
      };
    })
    .filter(Boolean);
  const base = filterVisibleStudyModules(buddy, isTutorBuddy(buddy) ? padTutorModules(buddy, modules) : modules);
  return withLanguageTheaterDefaults(buddy, base);
}

/** 内置板块 + 该搭子的专业模块目录（不含已经添加的模块，由界面筛选） */
export function moduleCatalogFor(buddy) {
  if (isTarotBuddy(buddy)) return tarotModules().map((item) => ({ ...item, hint: "" }));
  if (isPaperBuddy(buddy)) return paperModules(buddy, null).map((item) => ({ ...item }));
  const defaults = getDefaultModules(buddy);
  const key = buddy?.custom ? "custom" : buddy?.id;
  const existingIds = new Set(defaults.map((item) => item.id));
  const seenLabels = new Set(defaults.map((item) => item.label));
  // 设计阶段生成的能力模块优先于通用模板：同名时保留带真实配置的那个。
  const capabilityModules = (Array.isArray(buddy?.modules) ? buddy.modules : [])
    .map(safeCustomModule)
    .filter((module) => {
      if (!module || existingIds.has(module.id) || seenLabels.has(module.label)) return false;
      seenLabels.add(module.label);
      return true;
    });
  const templates = (PRO_TEMPLATES[key] || [])
    .filter((item) => !seenLabels.has(item.label))
    .map((item) => ({ ...item, items: Array.isArray(item.items) ? [...item.items] : undefined }));
  // 育儿搭子：成长曲线 / 成长档案即使被收起，也能从模块面板重新加回。
  const parentingTemplates = isParentingBuddy(buddy)
    ? PARENTING_MODULE_DEFS
        .filter((def) => !existingIds.has(def.id) && !seenLabels.has(def.label))
        .map((def) => ({ ...def, builtin: false, locked: false }))
    : [];
  const psychologyTemplates = isPsychologyBuddy(buddy)
    ? psychologyModuleTemplates().filter((def) => !existingIds.has(def.id) && !seenLabels.has(def.label))
    : [];
  const paperGenerateTemplates = isPaperBuddy(buddy)
    ? [PAPER_GENERATE_MODULE].filter((def) => !existingIds.has(def.id) && !seenLabels.has(def.label))
    : [];
  return filterVisibleStudyModules(buddy, [
    ...defaults.map((item) => ({ ...item, hint: "" })),
    ...paperGenerateTemplates,
    ...capabilityModules,
    ...parentingTemplates,
    ...psychologyTemplates,
    ...templates,
  ]);
}

function safeCustomModule(entry) {
  if (!entry || typeof entry !== "object") return null;
  const id = String(entry.id || "").trim().slice(0, 48);
  if (!/^[A-Za-z0-9_-]{1,48}$/.test(id)) return null;
  const type = MODULE_TYPES.has(entry.type) ? entry.type : null;
  if (!type) return null;
  const label = String(entry.label || "").trim().slice(0, 12);
  if (!label) return null;
  const items = Array.isArray(entry.items)
    ? entry.items.map((item) => String(item || "").trim().slice(0, 40)).filter(Boolean).slice(0, 20)
    : undefined;
  const examples = Array.isArray(entry.examples)
    ? entry.examples.map((item) => String(item || "").trim().slice(0, 60)).filter(Boolean).slice(0, 4)
    : undefined;
  return {
    id,
    label,
    type,
    icon: String(entry.icon || "sparkles").slice(0, 24),
    hint: String(entry.hint || "").slice(0, 80),
    unit: String(entry.unit || "").slice(0, 6),
    metric: String(entry.metric || "").slice(0, 8),
    aggregate: ["sum", "avg", "latest"].includes(entry.aggregate) ? entry.aggregate : "latest",
    preset: String(entry.preset || "").slice(0, 40),
    instructions: String(entry.instructions || "").slice(0, 800),
    placeholder: String(entry.placeholder || "").slice(0, 60),
    ...(type === "assistant" ? {
      web_research: entry.web_research !== false,
      mode: inferAssistantMode(entry, `${label} ${entry.hint || ""} ${entry.instructions || ""}`),
    } : {}),
    ...(items ? { items } : {}),
    ...(examples ? { examples } : {}),
    builtin: false,
    locked: false,
  };
}

/**
 * 读取用户保存的布局；旧数据 / 未知模块自动回退。
 * 首页和协同无论用户怎么排都固定在前面，避免两个核心入口被误删。
 */
const PARENTING_MODULE_DEFS = [
  {
    id: "parenting_growth",
    label: "成长曲线",
    type: "parenting_growth",
    icon: "ruler",
    hint: "记录身高体重，按趋势生成本周食谱、健康指导与急救要点",
  },
  {
    id: "parenting_archive",
    label: "成长档案",
    type: "parenting_archive",
    icon: "baby",
    hint: "用照片和时间线记录成长，AI 会温暖回应；可分享给协同家长",
  },
];

const PARENTING_GROWTH_RE = /生长曲线|生长|身高体重|成长曲线|发育|growth/i;
const PARENTING_ARCHIVE_RE = /健康观察|观察清单|健康清单|成长档案|成长记录|成长相册|archive/i;

function padParentingModules(buddy, modules, profile) {
  const hasParentingModule = [
    ...(Array.isArray(buddy?.modules) ? buddy.modules : []),
    ...modules,
    ...(Array.isArray(profile?.layout?.modules) ? profile.layout.modules : []),
  ].some((module) => {
    const label = String(module?.label || "");
    return PARENTING_GROWTH_RE.test(label) || PARENTING_ARCHIVE_RE.test(label);
  });
  if (!isParentingBuddy(buddy) && !hasParentingModule && !profile?.state?.parenting) return modules;
  const archivedEntries = Array.isArray(profile?.layout?.archived) ? profile.layout.archived : [];
  const archivedIds = new Set(
    archivedEntries
      .map((item) => (typeof item === "string" ? item : item?.id))
      .filter(Boolean)
  );
  const out = [];
  const seen = new Set();
  for (const module of modules) {
    if (!module?.id) continue;
    let next = module;
    const label = String(module.label || "");
    if (module.type === "checklist" && PARENTING_ARCHIVE_RE.test(label)) {
      next = {
        ...module,
        type: "parenting_archive",
        label: "成长档案",
        icon: "baby",
        hint: PARENTING_MODULE_DEFS[1].hint,
      };
    } else if (module.type === "tracker" && PARENTING_GROWTH_RE.test(label)) {
      next = {
        ...module,
        type: "parenting_growth",
        label: "成长曲线",
        icon: "ruler",
        hint: PARENTING_MODULE_DEFS[0].hint,
      };
    }
    if (seen.has(next.id)) continue;
    seen.add(next.id);
    out.push(next);
  }
  const hasType = (type) => out.some((module) => module.type === type);
  const wasArchived = (def, type) =>
    archivedIds.has(def.id)
    || archivedEntries.some((item) => {
      if (!item || typeof item !== "object") return false;
      return item.type === type || (type === "parenting_growth" ? PARENTING_GROWTH_RE.test(item.label) : PARENTING_ARCHIVE_RE.test(item.label));
    });
  for (const def of PARENTING_MODULE_DEFS) {
    if (hasType(def.type) || wasArchived(def, def.type)) continue;
    // 育儿核心模块固定在协同之后，避免普通用户误删后成长数据入口消失。
    const module = { ...def, builtin: false, locked: true };
    const collabIndex = out.findIndex((item) => item.type === "collab" || item.id === "协同");
    if (collabIndex >= 0) out.splice(collabIndex + 1, 0, module);
    else out.splice(Math.min(1, out.length), 0, module);
  }
  const seenType = new Set();
  const unique = out.filter((module, index, list) => {
    if (list.findIndex((item) => item.id === module.id) !== index) return false;
    if (module.type === "parenting_growth" || module.type === "parenting_archive") {
      if (seenType.has(module.type)) return false;
      seenType.add(module.type);
      // 系统自带的育儿入口固定展示；从原清单升级来的模块保留用户原来的管理权限。
      if (module.id === "parenting_growth" || module.id === "parenting_archive") module.locked = true;
    }
    return true;
  });
  return unique.slice(0, MAX_BUDDY_MODULES);
}

const FAMILY_DOCTOR_MODULE_DEF = {
  id: "family_doctor",
  label: "家庭医生",
  type: "family_doctor",
  icon: "heart-pulse",
  hint: "家庭健康档案、轻护理、轻问诊、用药管理与报告解读",
};
const FAMILY_DOCTOR_RE = /家庭医生|健康管家|健康档案|家庭健康|用药管理|报告评估|体检报告|中医问诊/;
const FAMILY_HEALTH_MODULE_TYPES = new Set([
  "family_doctor",
  "family_health_records",
  "family_health_care",
  "family_health_consult",
  "family_health_medication",
  "family_health_report",
  "family_health_tcm",
]);

const FAMILY_HEALTH_MODULES = [
  {
    id: "今日",
    label: "今日",
    type: "chat",
    icon: "sun",
    hint: "自由对话，也可以直接输入或调取各栏里的健康内容",
    builtin: true,
    locked: true,
  },
  {
    id: "健康档案",
    label: "健康档案",
    type: "family_health_records",
    icon: "clipboard-list",
    hint: "家庭成员、病史、指标记录与设备同步",
    builtin: true,
    locked: true,
  },
  {
    id: "轻护理",
    label: "轻护理",
    type: "family_health_care",
    icon: "heart-pulse",
    hint: "运动、饮食、心理、卫生防护、应急预案与慢病护理",
    builtin: true,
    locked: true,
  },
  {
    id: "轻问诊",
    label: "轻问诊",
    type: "family_health_consult",
    icon: "stethoscope",
    hint: "描述症状，判断紧急程度并给出就医路径",
    builtin: true,
    locked: true,
  },
  {
    id: "用药管理",
    label: "用药管理",
    type: "family_health_medication",
    icon: "pill",
    hint: "在服药物、功效禁忌、相互作用与用药提醒",
    builtin: true,
    locked: true,
  },
  {
    id: "报告评估",
    label: "报告评估",
    type: "family_health_report",
    icon: "file-text",
    hint: "上传真实体检/化验报告，逐项评估并给出具体方案",
    builtin: true,
    locked: true,
  },
  {
    id: "中医问诊",
    label: "中医问诊",
    type: "family_health_tcm",
    icon: "leaf",
    hint: "从中医视角辨证调养，结合食疗、穴位与四时养生",
    builtin: true,
    locked: true,
  },
];

/** 家庭健康搭子固定目录：今日、健康档案、轻护理、轻问诊、用药管理、报告评估、中医问诊。 */
export function familyDoctorModules() {
  return FAMILY_HEALTH_MODULES.map((module) => ({ ...module }));
}

/** 识别需要家庭健康固定目录的搭子（含旧家庭医生模块与已保存状态）。 */
export function isFamilyDoctorHealthBuddy(buddy, profile = null) {
  if (!buddy) return false;
  if (isFamilyDoctorBuddy(buddy)) return true;
  if (profile?.state?.family_doctor && typeof profile.state.family_doctor === "object") return true;
  const saved = Array.isArray(profile?.layout?.modules) ? profile.layout.modules : [];
  const own = Array.isArray(buddy?.modules) ? buddy.modules : [];
  const sections = Array.isArray(buddy?.sections) ? buddy.sections : [];
  return [...saved, ...own].some((module) => (
    module
    && (FAMILY_HEALTH_MODULE_TYPES.has(module.type) || FAMILY_DOCTOR_RE.test(String(module.label || "")))
  )) || sections.some((label) => FAMILY_DOCTOR_RE.test(String(label || "")));
}

/** 旧版家庭医生入口的兼容标记（保留给历史数据升级与测试）。 */
function padFamilyDoctorModule(buddy, modules, profile) {
  const archivedEntries = Array.isArray(profile?.layout?.archived) ? profile.layout.archived : [];
  const archived = archivedEntries.some((item) => {
    if (!item || typeof item !== "object") return false;
    return item.type === "family_doctor" || FAMILY_DOCTOR_RE.test(String(item.label || ""));
  });
  const hasState = Boolean(profile?.state?.family_doctor);
  const detected = isFamilyDoctorBuddy(buddy);
  const hasType = modules.some((module) => module.type === "family_doctor");
  const hasFamilyLabel = modules.some((module) => FAMILY_DOCTOR_RE.test(String(module.label || "")));
  if (!detected && !hasType && !hasState && !hasFamilyLabel) return modules;

  let upgraded = false;
  const out = [];
  for (const module of modules) {
    if (!module?.id) continue;
    let next = module;
    if (!hasType && !upgraded && (detected || hasFamilyLabel) && ["checklist", "notes", "tracker", "upcoming"].includes(module.type) && FAMILY_DOCTOR_RE.test(String(module.label || ""))) {
      next = {
        ...module,
        type: "family_doctor",
        label: "家庭医生",
        icon: "heart-pulse",
        hint: FAMILY_DOCTOR_MODULE_DEF.hint,
      };
      upgraded = true;
    }
    if (next.type === "family_doctor") {
      next = { ...next, builtin: false, locked: true, label: "家庭医生", icon: "heart-pulse", hint: next.hint || FAMILY_DOCTOR_MODULE_DEF.hint };
    }
    out.push(next);
  }

  if (!out.some((module) => module.type === "family_doctor") && !archived) {
    const module = { ...FAMILY_DOCTOR_MODULE_DEF, builtin: false, locked: true };
    const collabIndex = out.findIndex((item) => item.type === "collab" || item.id === "协同");
    if (collabIndex >= 0) out.splice(collabIndex + 1, 0, module);
    else out.splice(Math.min(1, out.length), 0, module);
  }

  const seen = new Set();
  return out.filter((module) => {
    if (!module?.id || seen.has(module.id)) return false;
    seen.add(module.id);
    return true;
  }).slice(0, MAX_BUDDY_MODULES);
}

const KITCHEN_MODULES = [
  {
    id: "今日",
    label: "今日",
    type: "chat",
    icon: "sun",
    hint: "和厨房搭子聊菜谱、食材与做法",
    builtin: true,
    locked: true,
  },
  {
    id: "菜谱",
    label: "菜谱",
    type: "kitchen_recipes",
    icon: "chef-hat",
    hint: "搜索各种菜系菜谱，按条件推荐，步骤清晰可跟做",
    builtin: true,
    locked: true,
  },
  {
    id: "每周菜单",
    label: "每周菜单",
    type: "kitchen_weekly",
    icon: "calendar-days",
    hint: "常见菜单按周更新，周一到周日每天主菜搭配汤羹主食",
    builtin: true,
    locked: true,
  },
  {
    id: "实时跟做",
    label: "实时跟做",
    type: "kitchen_cook",
    icon: "timer",
    hint: "一步一步跟做，实时调整顺序与做法",
    builtin: true,
    locked: true,
  },
  {
    id: "食材配比",
    label: "食材配比",
    type: "kitchen_ratio",
    icon: "utensils",
    hint: "按现有食材调整配比、提醒缺失与替代",
    builtin: true,
    locked: true,
  },
  {
    id: "心得广场",
    label: "心得广场",
    type: "kitchen_insights",
    icon: "messages-square",
    hint: "分享实操心得，互相学习与点赞",
    builtin: true,
    locked: true,
  },
  {
    id: "创意发明",
    label: "创意发明",
    type: "kitchen_inventions",
    icon: "lightbulb",
    hint: "上传自己的创意菜与做法，供大家学习",
    builtin: true,
    locked: true,
  },
  {
    id: "商家后厨",
    label: "商家后厨",
    type: "kitchen_merchants",
    icon: "briefcase",
    hint: "商家展示后厨环境与招牌菜",
    builtin: true,
    locked: true,
  },
];

/** 厨房搭子的固定目录：今日、菜谱、每周菜单、实时跟做、食材配比、心得广场、创意发明、商家后厨。 */
export function kitchenModules() {
  return KITCHEN_MODULES.map((module) => ({ ...module }));
}

const DESTINY_MODULES = [
  {
    id: "destiny_auspicious",
    label: "今日",
    type: "destiny",
    view: "auspicious",
    icon: "calendar-check",
    hint: "通胜、马前课与轻量文化提示",
  },
  {
    id: "destiny_chart",
    label: "命盘",
    type: "destiny",
    view: "chart",
    icon: "compass",
    hint: "出生信息建档、简化四柱、紫微/八字/奇门排盘、流年与合盘",
  },
  {
    id: "destiny_ask",
    label: "问事",
    type: "destiny",
    view: "ask",
    icon: "sparkles",
    hint: "梅花易数、大六壬、命盘问事与六爻金钱卦",
  },
  {
    id: "collab",
    label: "协同",
    type: "collab",
    icon: "users",
    hint: "和搭子、朋友一起推进约定，资料与进展同步",
    builtin: true,
  },
  {
    id: "destiny_knowledge",
    label: "问答中心",
    type: "destiny",
    view: "knowledge",
    icon: "book-open",
    hint: "任意命理问题、京房与管辂象数体系、动态图解与出处",
  },
  {
    id: "destiny_history",
    label: "记录",
    type: "destiny",
    view: "history",
    icon: "history",
    hint: "回看梅花、大六壬、命盘与六爻的问事记录",
  },
];

/** 命理搭子的默认目录顺序：今日、命盘、问事、协同、问答中心、记录。 */
export function destinyModules() {
  // 今日、命盘固定在前两项；其余入口允许用户在「调整页面模块」里增删、排序。
  return DESTINY_MODULES.map((module) => ({
    ...module,
    builtin: true,
    locked: module.id === "destiny_chart" || module.type === "collab",
  }));
}

/** 已保存的自定义布局由 resolveBuddyModules 正常读取。 */
function padDestinyModule(buddy, modules) {
  return modules;
}

/** 心理搭子栏目顺序：倾诉与回应紧跟自我照见，协同固定放在最后。 */
function orderPsychologyModules(modules) {
  const collab = modules.find((module) => module.type === "collab" || module.id === "协同");
  const rest = modules.filter((module) => module !== collab);
  const reflectIndex = rest.findIndex((module) => module.type === "psych_reflect" || module.label === "自我照见");
  const listenIndex = rest.findIndex((module) => module.type === "psych_listen" || module.label === "倾诉与回应");
  if (reflectIndex >= 0 && listenIndex >= 0) {
    const [listen] = rest.splice(listenIndex, 1);
    const nextReflectIndex = rest.findIndex((module) => module.type === "psych_reflect" || module.label === "自我照见");
    rest.splice(nextReflectIndex + 1, 0, listen);
  }
  return collab ? [...rest, collab] : rest;
}

/** 自建心理/情绪搭子补上三件套；用户已经保存过专业布局时不强行改回。 */
function padPsychologyModules(buddy, modules, profile) {
  const deduped = modules
    .filter((module) => module?.type !== "psych_reading" && module?.label !== "心理阅读" && module?.label !== "阅读与照见")
    .filter((module, index, list) => module?.type !== "psych_today" || list.findIndex((item) => item?.type === "psych_today") === index);
  if (!isPsychologyBuddy(buddy)) return deduped;
  modules = deduped;
  const missing = psychologyModuleTemplates().filter((module) => !modules.some((item) => item.type === module.type || item.label === module.label));
  if (missing.length === 0) return orderPsychologyModules(modules).slice(0, MAX_BUDDY_MODULES);
  const out = [...modules];
  const collabIndex = out.findIndex((module) => module.type === "collab" || module.id === "协同");
  const insertAt = collabIndex >= 0 ? collabIndex + 1 : Math.min(1, out.length);
  out.splice(insertAt, 0, ...missing);
  return orderPsychologyModules(out).slice(0, MAX_BUDDY_MODULES);
}

/** 塔罗搭子补上核心塔罗模块；已有聊天/协同/画像等入口保持不动。 */
function padTarotModules(buddy, modules) {
  if (!isTarotBuddy(buddy)) return modules;
  const deduped = modules.filter((module, index, list) => (
    module?.type !== "tarot" || list.findIndex((item) => item?.type === "tarot") === index
  ));
  if (deduped.some((module) => module?.type === "tarot")) return deduped.slice(0, MAX_BUDDY_MODULES);
  const entry = { ...tarotModuleTemplates()[0], builtin: false, locked: false };
  const out = [...deduped];
  const collabIndex = out.findIndex((module) => module.type === "collab" || module.id === "协同");
  const insertAt = collabIndex >= 0 ? collabIndex + 1 : Math.min(1, out.length);
  out.splice(insertAt, 0, entry);
  return out.slice(0, MAX_BUDDY_MODULES);
}

// 学习计划暂时不上架：入口、旧布局里的模块与目录项都先隐藏，底层状态与代码保留，
// 之后重新上架时只需恢复默认 sections 与这个过滤函数即可。
const STUDY_PLAN_LISTED = false;

export function isRetiredStudyModule(buddy, module) {
  if (STUDY_PLAN_LISTED || buddy?.id !== "study" || !module || typeof module !== "object") return false;
  return module.type === "study_plan" || module.id === "study_plan" || module.id === "学习计划" || module.label === "学习计划";
}

function filterVisibleStudyModules(buddy, modules = []) {
  if (STUDY_PLAN_LISTED || buddy?.id !== "study") return modules;
  return modules.filter((module) => !isRetiredStudyModule(buddy, module));
}

/** 学习搭子保留原有布局时补上「番茄钟」和「学习场景」；已下架的学习计划入口会被移除。 */
function padStudyModules(buddy, modules, profile = null) {
  if (buddy?.id !== "study") return modules;
  const archived = Array.isArray(profile?.layout?.archived) ? profile.layout.archived : [];
  const archivedKeys = new Set(archived.flatMap((item) => [
    typeof item === "string" ? item : item?.id,
    typeof item === "object" ? item?.type : "",
  ]).filter(Boolean));
  const allDefaults = getDefaultModules(buddy);
  const defaults = allDefaults.filter((item) => item.type === "study_timer" || item.type === "study_scene");
  const out = filterVisibleStudyModules(buddy, [...modules]);
  for (const item of defaults) {
    if (archivedKeys.has(item.id) || archivedKeys.has(item.type)) continue;
    if (out.some((module) => module.id === item.id || module.type === item.type)) continue;
    // 按默认顺序插回：优先放在它后面第一个默认板块前，保持「今日 → 番茄钟 → 协同 → 学习场景」。
    const defaultIndex = allDefaults.findIndex((entry) => entry.id === item.id);
    const following = allDefaults.slice(defaultIndex + 1);
    let insertAt = out.findIndex((module) => following.some((entry) => entry.id === module.id || entry.type === module.type));
    if (insertAt < 0) {
      const collabIndex = out.findIndex((module) => module.type === "collab" || module.id === "协同");
      insertAt = collabIndex >= 0 ? collabIndex : Math.min(1, out.length);
    }
    out.splice(insertAt, 0, item);
  }
  return out.slice(0, MAX_BUDDY_MODULES);
}

export function resolveBuddyModules(buddy, profile) {
  if (!buddy) return [];
  if (isTarotBuddy(buddy)) return tarotModules();
  if (isPaperBuddy(buddy)) return paperModules(buddy, profile);
  if (buddy?.id === "study") return studyModules();
  if (isFamilyDoctorHealthBuddy(buddy, profile)) return familyDoctorModules();
  if (isKitchenBuddy(buddy, profile)) return kitchenModules();
  const defaults = getDefaultModules(buddy);
  if (defaults.length === 0) return [];
  const saved = Array.isArray(profile?.layout?.modules) ? profile.layout.modules : null;
  // 早期命理搭子保存的是「今天/资料/画像」等旧布局，识别不了新功能项时回到六项默认。
  if (isDestinyBuddy(buddy) && saved && saved.length > 0) {
    const fixedIds = new Set(defaults.map((module) => module.id));
    const isLegacyDestinyModule = (entry) => (
      entry
      && typeof entry === "object"
      && (entry.id === "destiny" || entry.label === "命理排盘" || (entry.type === "destiny" && !entry.view))
    );
    const hasRecognized = saved.some((entry) => {
      const id = typeof entry === "string" ? entry : entry?.id;
      if (isLegacyDestinyModule(entry)) return false;
      return fixedIds.has(id) || Boolean(safeCustomModule(entry));
    });
    if (!hasRecognized) return defaults;
  }
  if (!saved || saved.length === 0) {
    // 还没自定义布局时，把设计阶段生成的能力模块接在「协同」后面：
    // 清单/追踪/笔记/查资料/生成方案等能力一认领就能用，而不是只写在介绍里。
    // 只填进剩余坑位，不挤掉「资料」「画像」等默认入口；没放下的仍可在模块面板里添加。
    const capabilityModules = (Array.isArray(buddy?.modules) ? buddy.modules : [])
      .map(safeCustomModule)
      .filter(Boolean)
      .slice(0, Math.max(0, MAX_BUDDY_MODULES - defaults.length));
    if (capabilityModules.length === 0) return padPaperGenerateModule(buddy, padLanguageTheaterModule(buddy, padStudyModules(buddy, padTarotModules(buddy, padDestinyModule(buddy, padPsychologyModules(buddy, padFamilyDoctorModule(buddy, padParentingModules(buddy, defaults, profile), profile), profile), profile)), profile), profile), profile);
    const result = [];
    let inserted = false;
    for (const item of defaults) {
      result.push(item);
      if (!inserted && (item.type === "collab" || item.id === "协同")) {
        result.push(...capabilityModules);
        inserted = true;
      }
    }
    if (!inserted) result.splice(1, 0, ...capabilityModules);
    const seen = new Set();
    const merged = result.filter((item) => {
      if (!item?.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    return padPaperGenerateModule(buddy, padLanguageTheaterModule(buddy, padStudyModules(buddy, padTarotModules(buddy, padDestinyModule(buddy, padPsychologyModules(buddy, padFamilyDoctorModule(buddy, padParentingModules(buddy, merged, profile), profile), profile), profile)), profile), profile), profile);
  }

  const byId = new Map(defaults.map((item) => [item.id, item]));
  const picked = [];
  const seen = new Set();
  for (const entry of saved) {
    const id = typeof entry === "string" ? entry : String(entry?.id || "").trim();
    if (!id || seen.has(id)) continue;
    if (isTutorBuddy(buddy) && (RETIRED_TUTOR_MODULES.has(id) || entry?.type === "tutor_today")) continue;
    let builtin = byId.get(id);
    if (!builtin && isPsychologyBuddy(buddy) && id === "今天") {
      builtin = defaults.find((module) => module.type === "psych_today");
    }
    if (builtin) {
      picked.push(builtin);
      seen.add(id);
      continue;
    }
    if (entry && typeof entry === "object" && (entry.id === "destiny" || entry.label === "命理排盘" || (entry.type === "destiny" && !entry.view))) {
      continue;
    }
    if (isTarotBuddy(buddy) && entry && typeof entry === "object" && entry.type === "destiny") {
      continue;
    }
    const custom = safeCustomModule(entry);
    if (custom) {
      picked.push(custom);
      seen.add(id);
    }
  }

  // 命理搭子的目录顺序由默认顺序或用户自定义布局决定，不再强制把「命盘/协同」提到最前。
  if (isDestinyBuddy(buddy)) {
    const savedIds = saved.map((entry) => (typeof entry === "string" ? entry : String(entry?.id || ""))).filter(Boolean);
    const legacyOrder = ["destiny_chart", "collab", "destiny_ask", "destiny_auspicious", "destiny_knowledge", "destiny_history"];
    const isLegacyDefault = savedIds.length === legacyOrder.length && savedIds.every((id, index) => id === legacyOrder[index]);
    const ordered = isLegacyDefault ? defaults : (picked.length > 0 ? picked : defaults);
    return ordered.slice(0, MAX_BUDDY_MODULES);
  }
  const home = defaults[0];
  const collab = defaults.find((item) => item.type === "collab");
  const result = [];
  if (home) result.push(home);
  if (collab && collab.id !== home?.id) result.push(collab);
  for (const item of picked) {
    if (result.some((existing) => existing.id === item.id)) continue;
    result.push(item);
    if (result.length >= MAX_BUDDY_MODULES) break;
  }
  const base = result.length > 0 ? result : defaults;
  const withTutor = isTutorBuddy(buddy) ? padTutorModules(buddy, base) : base;
  return padPaperGenerateModule(buddy, padLanguageTheaterModule(buddy, padStudyModules(buddy, padTarotModules(buddy, padDestinyModule(buddy, padPsychologyModules(buddy, padFamilyDoctorModule(buddy, padParentingModules(buddy, withTutor, profile), profile), profile), profile)), profile), profile), profile);
}

// 旧版「论文修改」功能可能只存了 mode=guide；按名称/说明推断出论文或口语模式，
// 让已有搭子也能直接进入双栏论文工作台，而不必让用户重新建功能。
const LANGUAGE_FEATURE_RE = /(口语|陪练|发音|朗读|英语对话|日语对话|韩语对话|法语对话|西语对话|english speaking|pronunciation|language practice)/i;

function inferAssistantMode(entry, text) {
  if (["language", "paper"].includes(entry?.mode)) return entry.mode;
  if (PAPER_FEATURE_RE.test(text)) return "paper";
  if (LANGUAGE_FEATURE_RE.test(text)) return "language";
  return "guide";
}

/** 只把配置发给服务端；内置模块传 id，专业模块保留轻量定义 */
export function serializeBuddyModules(modules = []) {
  return modules.slice(0, MAX_BUDDY_MODULES).map((item) => {
    if (item?.builtin) return { id: item.id };
    const safe = safeCustomModule(item);
    if (!safe) return null;
    const config = { ...safe };
    delete config.builtin;
    delete config.locked;
    return config;
  }).filter(Boolean);
}

/** 用户新建、暂时收起的模块：保留定义，重新加回时还能接上原来的数据 */
export function archivedModulesFromProfile(profile) {
  const archived = Array.isArray(profile?.layout?.archived) ? profile.layout.archived : [];
  return archived.map(safeCustomModule).filter(Boolean).slice(0, 12);
}

export function serializeArchivedModules(modules = []) {
  return modules.slice(0, 12).map((item) => {
    const safe = safeCustomModule(item);
    if (!safe) return null;
    const config = { ...safe };
    delete config.builtin;
    delete config.locked;
    return config;
  }).filter(Boolean);
}

export function createCustomModule({
  label, type, unit = "", hint = "", instructions = "", placeholder = "", icon = "", examples = [],
  webResearch = true, featureMode = "guide",
} = {}) {
  const cleanLabel = String(label || "").trim().slice(0, 12);
  if (!cleanLabel || !MODULE_TYPES.has(type)) return null;
  const cleanExamples = (Array.isArray(examples) ? examples : [])
    .map((item) => String(item || "").trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 4);
  const defaultIcon = type === "checklist" ? "list-checks"
    : type === "notes" ? "notebook-pen"
      : type === "assistant" ? "sparkles"
        : "gauge";
  return {
    id: type === "assistant"
      ? `ft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
      : `pm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    label: cleanLabel,
    type,
    icon: String(icon || defaultIcon).slice(0, 24),
    hint: String(hint || "").trim().slice(0, 80),
    unit: type === "tracker" ? String(unit || "").trim().slice(0, 6) : "",
    metric: type === "tracker" ? cleanLabel : "",
    aggregate: "latest",
    instructions: type === "assistant" ? String(instructions || "").trim().slice(0, 800) : "",
    placeholder: type === "assistant" ? String(placeholder || "").trim().slice(0, 60) : "",
    items: type === "checklist" ? [] : undefined,
    ...(type === "assistant" ? {
      web_research: webResearch !== false,
      mode: ["language", "paper"].includes(featureMode) ? featureMode : "guide",
    } : {}),
    ...(type === "assistant" && cleanExamples.length > 0 ? { examples: cleanExamples } : {}),
    builtin: false,
    locked: false,
  };
}

