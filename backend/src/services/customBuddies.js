// 用户自设计搭子：自然语言描述 → AI 生成六要素配置 → 预览调整 → 上架到自己的搭子 Store。
// 配置存在 UserPreference.metadata._extraFields.custom_buddies[id]，不上模板市场，
// 但认领后仍复用同一套搭子空间、项目约定、人格与协同能力。

import {
  CAPABILITY_QUICK_ACTION_LABELS,
  buildCapabilityModules,
  buildCapabilityPrompt,
  buildCapabilityQuickActions,
  describeCapabilityDelivery,
  normalizeCapabilities,
} from "./buddyCapabilities.js";
import { ensurePaperFeatureModules } from "../../../shared/paperBuddy.js";

const CUSTOM_TINTS = [
  ["#e7eff8", "#4f7396", "#355a7b"], // 雾蓝
  ["#e8f0ec", "#507a66", "#35604d"], // 松绿
  ["#efeaf4", "#75628e", "#56456f"], // 灰紫
  ["#e8eef2", "#52717f", "#365562"], // 青灰
  ["#eaf0ea", "#5d7a5a", "#42603f"], // 苔绿
];

const PERSONA_KEYS = ["gentle", "strict", "buddy"];
const HOME_KINDS = new Set(["language", "practice", "checklist", "tracker", "notes"]);

// 语言类搭子的首页兜底场景：直接用目标语言写开场，避免英语场景套到日语/韩语搭子上。
function languageScenariosFor(corpus = "") {
  const text = String(corpus || "");
  if (/日语|日文|日本語|japanese/i.test(text)) {
    return [
      { title: "日常开场", goal: "用日语自然开始一段对话", prompt: "簡単な日常会話を始めましょう。" },
      { title: "真实场景", goal: "在生活场景里表达需求", prompt: "実際の場面で希望を伝える練習をしましょう。" },
      { title: "表达升级", goal: "把简单句说得更自然", prompt: "もっと自然な言い方に直してください。" },
    ];
  }
  if (/韩语|韩文|한국어|korean/i.test(text)) {
    return [
      { title: "日常开场", goal: "用韩语自然开始一段对话", prompt: "간단한 일상 대화를 시작해 봅시다." },
      { title: "真实场景", goal: "在生活场景里表达需求", prompt: "실제 상황에서 하고 싶은 말을 연습해 봅시다." },
      { title: "表达升级", goal: "把简单句说得更自然", prompt: "더 자연스러운 표현으로 고쳐 주세요." },
    ];
  }
  if (/法语|法文|français|francais|french/i.test(text)) {
    return [
      { title: "日常开场", goal: "用法语自然开始一段对话", prompt: "Commençons par une conversation quotidienne simple." },
      { title: "真实场景", goal: "在生活场景里表达需求", prompt: "Entraînons-nous à exprimer un besoin dans une situation réelle." },
      { title: "表达升级", goal: "把简单句说得更自然", prompt: "Aidez-moi à le dire de façon plus naturelle." },
    ];
  }
  if (/西班牙语|español|espanol|spanish/i.test(text)) {
    return [
      { title: "日常开场", goal: "用西语自然开始一段对话", prompt: "Empecemos con una conversación cotidiana sencilla." },
      { title: "真实场景", goal: "在生活场景里表达需求", prompt: "Practiquemos cómo expresar lo que necesito en una situación real." },
      { title: "表达升级", goal: "把简单句说得更自然", prompt: "Ayúdame a decirlo de forma más natural." },
    ];
  }
  return [
    { title: "日常开场", goal: "用目标语言自然开始一段对话", prompt: "Let's start a simple everyday conversation." },
    { title: "真实场景", goal: "在生活场景里表达需求", prompt: "Let's practice a real-life situation." },
    { title: "表达升级", goal: "把简单句说得更自然", prompt: "Please help me say this in a more natural way." },
  ];
}

// 兜底设计也尽量贴着领域本身，而不是套通用自律模板
const KITCHEN_PACK = {
  match: ["厨房", "做菜", "菜谱", "烹饪", "下厨", "饮食", "营养"],
  nameBase: "厨房",
  slogan: "把每一顿饭，做得健康又好吃",
  forWhom: "想吃得健康、又不知道从哪道菜开始的人",
  abilities: [
    "按你的口味、忌口和健康目标，规划一周菜单",
    "根据冰箱现有食材，给出能做的菜和替换方案",
    "分步骤教你做菜：备料、火候、调味和失败补救",
    "帮你看懂菜谱里的关键点，告诉你为什么这么做",
  ],
  actions: [
    "先问清你的厨房条件、口味和健康目标，再给方案",
    "每次只教一道菜，把步骤、用量和时间说清楚",
    "做完帮你复盘哪里可以更好，下次直接调整",
  ],
  questions: [
    { key: "goal", ask: "你最想先改善什么？", chips: ["吃得更健康", "学会做家常菜", "控制油盐", "给家人做饭"], allowInput: true },
    { key: "equipment", ask: "你平时下厨的条件是？", chips: ["只有一口锅", "有燃气灶", "有烤箱/空气炸锅", "时间很紧"], allowInput: true },
    { key: "taste", ask: "口味和忌口是怎样的？", chips: ["清淡少油", "无辣不欢", "不吃某些食材", "没有特别忌口"], allowInput: true },
  ],
  planTitle: "「{goal}」的厨房计划",
  planLines: [
    "先按「{equipment}」的条件，选 3 道能反复做的家常菜",
    "每道菜拆成备料、火候、调味三步，做完再复盘",
    "根据「{taste}」调整口味和食材替换，不硬扛",
  ],
  quickAsks: [
    "冰箱里有鸡蛋和西兰花，能做什么？",
    "今晚想做一道少油的家常菜，教教我",
    "帮我看看这周的饮食搭配是否均衡",
  ],
  memory: "记住你的口味、忌口、厨房条件、常做的菜和每次调整",
  story: "「它说：先把鸡蛋炒到刚凝固盛出来，西兰花最后回锅，口感就不会老。」",
  expertise: "你是用户的「厨房搭子」：擅长按菜系搜索和讲解菜谱、按星期安排每周菜单、根据家人近况（如感冒、孩子爱吃甜食、减脂、老人牙口不好）推荐菜系，也擅长食材替换、备菜顺序、火候与调味，能按一般营养原则搭配三餐。指导时先确认厨房条件和口味，再给具体菜谱、用量、步骤和失败补救；不替代医生或注册营养师。",
};

const DOMAIN_ABILITIES = {
  摄影: ["按主题给你拍摄练习和参考样片", "针对你的照片讲构图、光线和后期", "陪你把一次拍摄从构思到选片走完"],
  写作: ["卡住时给你开头和可继续的段落", "帮你调结构、删冗余、保留你的语气", "按你的目标给写作练习和示范"],
  健身: ["按你的水平和器械条件排训练", "讲清动作要领、组数次数和替代动作", "根据恢复情况调整强度，不让你硬撑"],
  理财: ["帮你看清收支结构和可优化的项", "给你记账、预算和存钱的具体方法", "只做一般理财科普，不给投资建议"],
};

function tintFor(text) {
  const s = String(text || "搭子");
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return CUSTOM_TINTS[hash % CUSTOM_TINTS.length];
}

function text(value, max = 200) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function list(value, maxItems = 5, maxLen = 80) {
  return (Array.isArray(value) ? value : [])
    .map((v) => text(v, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function dedupeQuickActions(actions = []) {
  const map = new Map();
  for (const item of Array.isArray(actions) ? actions : []) {
    const label = text(item?.label, 14);
    const prompt = text(item?.prompt, 160);
    if (!label || !prompt) continue;
    // 能力入口按名称去重，避免旧配置和新能力各出现一个「识别账单」；
    // 其他领域动作仍按名称+请求去重，保留同一按钮下的不同问法。
    const key = CAPABILITY_QUICK_ACTION_LABELS.has(label) ? label : `${label}|${prompt}`;
    const existing = map.get(key);
    // 同一个入口优先保留带 attach 的版本，旧配置也能拿到「直接选图」的能力入口
    if (!existing || (!existing.attach && item.attach === true)) {
      map.set(key, { ...item, label, prompt });
    }
  }
  return [...map.values()];
}

function normalizeQuestionKey(key, index) {
  const raw = String(key || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const safe = raw && /^[a-z]/.test(raw) ? raw.slice(0, 24) : `question_${index + 1}`;
  return safe;
}

export function sanitizeCustomBuddy(raw = {}, { description = "" } = {}) {
  const nameRaw = text(raw.name || raw.title, 20);
  const name = nameRaw
    ? (/搭子$/.test(nameRaw) ? nameRaw : `${nameRaw}搭子`).slice(0, 12)
    : `${text(description, 8) || "我的"}搭子`;
  const defaultPersona = PERSONA_KEYS.includes(raw.defaultPersona) ? raw.defaultPersona : "gentle";
  const greeting = raw.greeting && typeof raw.greeting === "object" ? raw.greeting : {};
  const questions = (Array.isArray(raw.questions) ? raw.questions : [])
    .map((q, i) => {
      if (!q || typeof q !== "object") return null;
      const ask = text(q.ask || q.question, 60);
      if (!ask) return null;
      return {
        key: normalizeQuestionKey(q.key, i),
        ask,
        chips: list(q.chips, 5, 20),
        allowInput: q.allowInput !== false,
      };
    })
    .filter(Boolean)
    .slice(0, 5);
  while (questions.length < 3) {
    const index = questions.length;
    questions.push({
      key: `focus_${index + 1}`,
      ask: ["你最想先解决什么？", "你希望它怎么陪你？", "一周大概能投入多少时间？"][index],
      chips: ["先试试", "慢慢来", "认真推进"],
      allowInput: true,
    });
  }
  const plan = raw.plan && typeof raw.plan === "object" ? raw.plan : {};
  const planTitle = text(plan.title || raw.planTitle, 80) || "「{goal}」陪伴计划";
  let planLines = list(plan.lines || raw.planLines, 5, 120);
  if (planLines.length === 0) {
    planLines = ["先按「{time}」的节奏来，不把计划排满", "每次只推进一个最小动作，做完就算数", "状态不好就降级，不催你"];
  }
  const actions = list(raw.actions, 4, 90);
  const finalActions = actions.length >= 2
    ? actions
    : [...actions, "先听你说清目标，再一起拆成小步骤", "根据你的状态调整节奏，不硬撑", "每次做完都帮你记下进展和下一步"].slice(0, 3);
  // 专业能力是这个搭子区别于通用助手的关键：它到底能替用户交付什么
  const abilities = list(raw.abilities || raw.skills, 5, 90);
  const finalAbilities = abilities.length >= 2 ? abilities : [...abilities, ...finalActions].slice(0, 3);
  // 首页功能方案：设计搭子时一并规划聊天框上方/内部的轻量功能，而不是所有领域都套同一张卡。
  const rawHome = raw.home && typeof raw.home === "object" ? raw.home : {};
  const languageCorpus = `${name} ${text(raw.slogan, 40)} ${text(raw.expertise, 300)} ${text(description, 200)}`;
  const isLanguageHome = /(英语|英文|日语|日文|韩语|法语|西班牙语|口语|english|japanese|korean|french|spanish|language|speaking)/i.test(languageCorpus);
  const isKitchenHome = /(厨房|菜谱|做饭|烹饪|饮食|菜单)/.test(languageCorpus);
  const homeKind = HOME_KINDS.has(rawHome.kind) ? rawHome.kind : (isLanguageHome ? "language" : "practice");
  const languageHome = homeKind === "language";
  const homeActions = (Array.isArray(rawHome.quick_actions) ? rawHome.quick_actions : [])
    .map((item) => ({
      label: text(item?.label, 14),
      prompt: text(item?.prompt, 160),
      ...(item?.attach === true ? { attach: true } : {}),
    }))
    .filter((item) => item.label && item.prompt)
    .slice(0, 6);
  const scenarios = (Array.isArray(rawHome.scenarios) ? rawHome.scenarios : [])
    .map((item) => ({
      title: text(item?.title, 24),
      goal: text(item?.goal, 70),
      prompt: text(item?.prompt, 180),
    }))
    .filter((item) => item.title && (item.goal || item.prompt))
    .slice(0, 4);
  const homeChecklist = list(rawHome.checklist, 8, 50);
  const home = {
    kind: homeKind,
    title: text(rawHome.title, 40) || (languageHome
      ? `${name.replace(/搭子$/, "")}口语练习`
      : isKitchenHome
        ? "今天做什么菜"
        : "今天推进什么"),
    subtitle: text(rawHome.subtitle, 100) || (languageHome
      ? "按你的水平，从真实场景开始开口"
      : isKitchenHome
        ? "看看冰箱里有什么，选一道今天能落地的菜"
        : "先完成今天最小的一步，剩下的边做边调"),
    level: text(rawHome.level, 40) || (languageHome ? "按认领时的水平调整" : ""),
    focus: text(rawHome.focus, 100) || (languageHome
      ? "先开口，再逐步纠正表达"
      : isKitchenHome
        ? "用现有食材做一顿简单的饭"
        : "先完成今天最要紧的一步"),
    quick_actions: homeActions.length > 0
      ? homeActions
      : (Array.isArray(raw.quickAsks) ? raw.quickAsks : []).slice(0, 4).map((q) => {
          const prompt = text(q, 120);
          const clause = prompt.split(/[，。？！,?!!]/)[0];
          return { label: clause.length <= 12 ? clause : "开始问问", prompt };
        }),
    scenarios: scenarios.length > 0
      ? scenarios
      : languageHome
        ? languageScenariosFor(languageCorpus)
        : [],
    checklist: homeChecklist.length > 0
      ? homeChecklist
      : isKitchenHome
        ? ["看看冰箱里有什么", "选一道今天想吃的菜", "准备食材和用量", "做完复盘哪里可以更好"]
        : [],
  };
  // 语言搭子必须知道用户的水平，否则首页场景无法真正分层。
  if (languageHome && !questions.some((q) => /(level|水平|基础|级别|grade)/i.test(`${q.key} ${q.ask}`))) {
    questions.unshift({
      key: "level",
      ask: "你现在大概是什么水平？",
      chips: ["刚入门", "能简单交流", "能聊日常话题", "比较流利"],
      allowInput: true,
    });
    questions.splice(5);
  }
  const expertise = text(raw.expertise, 300)
    || `你是用户的「${name}」：围绕「${text(description, 60) || "用户的目标"}」提供具体、可执行、不过度承诺的陪伴。`;
  // 能力落地：AI 给出的 capabilities 只允许注册表内的 key；没有明确能力时再按文案兜底推导。
  const capabilityText = [
    name,
    text(raw.slogan, 40),
    text(raw.forWhom, 100),
    expertise,
    ...finalAbilities,
    ...finalActions,
    ...list(raw.quickAsks, 4, 40),
    text(description, 200),
  ].join(" ");
  const capabilities = normalizeCapabilities(raw.capabilities, {
    text: capabilityText,
    context: {
      name,
      description: text(description, 300),
      expertise,
      home,
      planLines,
      forWhom: text(raw.forWhom, 100),
    },
  });
  const modules = buildCapabilityModules(capabilities, {
    name,
    description: text(description, 300),
    expertise,
    home,
    planLines,
  });
  const capabilityActions = buildCapabilityQuickActions(capabilities);
  // 能力入口优先占位：账单识别、打卡、拍照识别、提醒都要能一键开始，再补领域快捷动作。
  home.quick_actions = dedupeQuickActions([...capabilityActions, ...home.quick_actions]).slice(0, 6);
  if (capabilities.some((item) => item.key === "language_practice")) home.kind = "language";
  const abilityDelivery = describeCapabilityDelivery(finalAbilities, finalActions, capabilities);

  return {
    name,
    slogan: text(raw.slogan, 40) || "陪你把这件想做的事，慢慢做成",
    forWhom: text(raw.forWhom, 100) || text(description, 100) || "想把一件事长期推进的人",
    actions: finalActions,
    abilities: finalAbilities,
    capabilities,
    modules,
    ability_delivery: abilityDelivery,
    memory: text(raw.memory, 100) || "记住你的目标、偏好、卡点和每次进展",
    duration: text(raw.duration, 40) || "一个项目周期，走完再决定要不要继续",
    story: text(raw.story, 100) || "「它说：今天只做一点点也算数，我们把下一步放小。」",
    greeting: {
      gentle: text(greeting.gentle, 100) || "不着急，我们先从最小的一步开始。",
      strict: text(greeting.strict, 100) || "今天的目标已经清楚了，先做最要紧的那一步。",
      buddy: text(greeting.buddy, 100) || "来，今天我们一起把这件事往前拱一点。",
    },
    defaultPersona,
    questions,
    plan: {
      title: planTitle,
      lines: planLines,
    },
    quickAsks: list(raw.quickAsks, 4, 40),
    home,
    expertise,
    sections: ["今天", "协同", "资料", "画像"],
    tint: tintFor(name + description),
    template: "generic",
    custom: true,
    description: text(description, 500),
  };
}

/**
 * 旧自定义搭子没有 home 配置时的读取兜底；不写入数据库，
 * 下次用户调整搭子时再由 AI 生成完整首页方案。
 */
export function buildCustomHomeFallback(raw = {}) {
  const name = String(raw.name || "搭子").slice(0, 20);
  const planTitle = String(raw.plan?.title || "").slice(0, 60);
  const corpus = [
    name, raw.slogan, raw.forWhom, raw.expertise, raw.description, planTitle,
    ...(Array.isArray(raw.quickAsks) ? raw.quickAsks : []),
  ].filter(Boolean).join(" ");
  const isLanguageHome = /(英语|英文|日语|日文|韩语|法语|西班牙语|口语|english|japanese|korean|french|spanish|language|speaking)/i.test(corpus);
  const isKitchenHome = /(厨房|菜谱|做饭|烹饪|饮食|菜单)/.test(corpus);
  const isPhotoHome = /(摄影|拍照|相机|构图)/.test(corpus);
  const quickAsks = Array.isArray(raw.quickAsks) ? raw.quickAsks : [];
  const quickActions = quickAsks.slice(0, 4).map((question) => {
    const prompt = String(question || "").slice(0, 120);
    const clause = prompt.split(/[，。？！,?!!]/)[0];
    return { label: clause.length <= 12 ? clause : "开始问问", prompt };
  });
  let title = "今天推进什么";
  let subtitle = "先完成今天最小的一步，剩下的边做边调";
  let focus = "先完成今天最要紧的一步";
  let checklist = [];
  let scenarios = [];
  if (isLanguageHome) {
    title = `${name.replace(/搭子$/, "")}口语练习`;
    subtitle = "按你的水平，从真实场景开始开口";
    focus = "先开口，再逐步纠正表达";
    scenarios = languageScenariosFor(corpus);
  } else if (isKitchenHome) {
    title = "今天做什么菜";
    subtitle = "看看冰箱里有什么，选一道今天能落地的菜";
    focus = "用现有食材做一顿简单的饭";
    checklist = ["看看冰箱里有什么", "选一道今天想吃的菜", "准备食材和用量", "做完复盘哪里可以更好"];
  } else if (isPhotoHome) {
    title = "今天拍什么";
    subtitle = "一个主题、几张照片，拍完给具体反馈";
    focus = "先完成一个可交付的小主题";
    checklist = ["定一个今天的拍摄主题", "用远景/中景/特写各拍一张", "选一张说出最满意的地方", "让搭子点评并给下次练习"];
  }
  return {
    kind: isLanguageHome ? "language" : "practice",
    title,
    subtitle,
    level: isLanguageHome ? "按认领时的水平调整" : "",
    focus,
    quick_actions: quickActions,
    scenarios,
    checklist,
  };
}

export function buildCustomBuddyPrompt({ description, feedback = "", current = null, materialContext = "" }) {
  const currentBlock = current
    ? `\n当前已生成的搭子配置（只改用户这次要求的部分，其余保持不变）：\n${JSON.stringify(current).slice(0, 8000)}\n`
    : "";
  const feedbackBlock = feedback ? `\n用户这次的调整要求：${text(feedback, 600)}\n` : "";
  const materialBlock = materialContext
    ? `\n用户给这个搭子准备了以下参考资料（只用来理解这个领域，不要向用户复述原文，也不要编造资料外的事实）：\n${String(materialContext).slice(0, 6000)}\n`
    : "";
  return {
    systemPrompt: `你是心栈 SoulSentry 的搭子设计师。你要把用户的一句自然语言愿望，设计成一颗可长期陪伴的「搭子」，并输出严格 JSON。
设计原则：
- 先判断这个搭子要帮用户完成什么真实任务，再围绕这个领域的真实工作流设计能力。不要套用「每天一点点、状态不好就降级」这类通用自律模板；只有该领域确实需要时，才使用打卡/习惯语言。
- 专业能力（abilities）必须具体到用户能拿到的交付物，而不是陪伴口号。比如厨房搭子要能规划健康菜单、根据现有食材给菜谱、分步骤教做菜（备料、火候、调味、替代食材、失败补救）；摄影搭子要能按主题给练习、讲构图用光、点评作品；写作搭子要能给开头、调结构、陪改稿。至少有一条能力要体现「提供素材/方法/示范」。
- 计划、认领问题、快捷提问都必须由这个领域决定，不能换个名字就复用到别的搭子。
- 如果用户提供了参考资料，提炼资料里的术语、流程、标准和偏好，融进 abilities/expertise/plan/quickAsks；名称仍然用领域名，不要复述文件名。
- 首页方案 home 是搭子空间第一栏的网页嵌入功能，必须和领域工作流一起设计；用户后续要求改水平、加练习场景、换清单或改首页入口时，要同步更新 home，不能只改能力文字。
- 搭子不是万能助手：明确专业方向、陪伴方式和边界，不承诺医疗/法律/投资等专业结论。厨房方向只给一般营养与食品安全建议，不替代医生或营养师。
- ${buildCapabilityPrompt()}
- 说话像真实的人，温柔、克制、不催促；但涉及专业问题时必须给得出具体步骤、参数或示范。
- 只输出 JSON，不要 markdown、代码块或额外解释。`,
    prompt: `用户想要的搭子：\n「${text(description, 1200)}」\n${currentBlock}${feedbackBlock}${materialBlock}
请输出以下 JSON 结构（所有字段都填中文内容，unless specified）：
{
  "name": "2-8 个字的领域名+搭子，如「厨房搭子」「摄影搭子」，不要用数字或用户原话命名",
  "slogan": "一句主张，≤20 字",
  "forWhom": "适合谁，≤50 字，要具体到场景和困难",
  "abilities": ["3-5 条它真正能交付的专业能力，每条≤45 字；必须对应 capabilities 中已落地的能力，不能承诺清单外的功能"],
  "actions": ["3 条具体陪伴动作，每条≤40 字；必须能由 capabilities 或聊天实现"],
  "capabilities": [
    {"key": "从能力清单中选 key，如 checklist/web_research/ledger_import", "label": "用户看得懂的能力名，≤12 字", "description": "具体交付什么，≤60 字", "config": {"items": ["仅 checklist 需要：3-6 条可勾选步骤"], "metric": "仅 tracker 需要", "unit": "仅 tracker 需要", "instructions": "仅 web_research/guide_generation 需要：这个功能具体做什么", "title": "仅 checkin 需要：打卡名称"}}
  ],
  "memory": "它会记住什么，≤50 字",
  "duration": "关系时长，如「陪你走完 21 天」",
  "story": "一句带画面的样例对话，≤60 字，要展示专业能力而不是空泛鼓励",
  "greeting": {
    "gentle": "温柔人格的开场白，≤40 字",
    "strict": "严格人格的开场白，≤40 字",
    "buddy": "战友人格的开场白，≤40 字"
  },
  "defaultPersona": "gentle|strict|buddy 三选一",
  "questions": [
    { "key": "英文小写 key", "ask": "一句自然的问题，≤30 字，必须影响它给你的具体指导", "chips": ["2-5 个快捷选项"], "allowInput": true }
  ],
  "plan": {
    "title": "计划标题，可包含 {key} 占位符，如「{goal} · 厨房入门」",
    "lines": ["3-4 条该领域真实工作流，可包含 {key} 占位符，不要通用打卡话术"]
  },
  "quickAsks": ["3 个用户会真实问它的问题，要体现专业场景，如「冰箱里有鸡蛋和西兰花，能做什么？」"],
  "home": {
    "kind": "language|practice|checklist|tracker|notes 五选一；语言口语类用 language，按步骤做事的领域用 practice/checklist，数值记录用 tracker，通用记录用 notes",
    "title": "首页功能标题，≤16 字，例如「咖啡店口语练习」或「今天做什么菜」",
    "subtitle": "一句说明，≤35 字，告诉用户首页能做什么",
    "level": "仅语言口语类：按用户水平显示，如「入门 / A2-B1 / 中高级」；其他领域可留空",
    "focus": "当前建议关注的重点，≤35 字",
    "quick_actions": [{"label": "按钮文字，≤8字", "prompt": "用户点击后发给搭子的完整请求，≤80字"}],
    "scenarios": [{"title": "场景/练习名，≤10字", "goal": "这个场景解决什么，≤30字", "prompt": "开始这个练习时发给搭子的请求"}],
    "checklist": ["3-6 条今天就能照着做的步骤，仅 practice/checklist 领域需要；语言类可留空"]
  },
  "expertise": "它的专业身份、擅长的具体知识/方法、会怎么指导用户、明确不做什么，≤220 字"
}
要求：questions 3-5 个；greeting 三种人格都要有；abilities 3-5 条；capabilities 2-5 个且必须来自能力清单；abilities/actions 每一条都必须能对应到至少一个 capability，不能出现清单外的承诺；home 必须根据领域设计，不能所有搭子都用同一个模板；语言口语类必须提供 3 个由浅入深的场景，scenarios[].prompt 和 quick_actions[].prompt 要用目标语言写，并在 questions 里包含一个询问当前水平的问题（key=level）；其他领域要提供至少 2 个可点击动作或步骤；如果用户只说了很模糊的想法，也要先给出一个最小可用但有专业方向的设计，再通过问题收集必要信息，不要拒绝。`,
  };
}

// AI 不可用时的兜底：仍然生成一颗可用的搭子，用户可以继续调整
export function buildFallbackCustomBuddy(description = "") {
  const cleaned = text(description, 80);
  // 从描述里挑一个领域词做名字，避免把「我想要一个…」整句塞进名称
  const KEYWORDS = ["厨房", "做菜", "菜谱", "烹饪", "摄影", "写作", "健身", "理财", "记账", "画画", "音乐", "英语", "求职", "冥想", "早起", "跑步", "读书", "旅行", "园艺", "手工", "宠物", "穿搭", "沟通", "存钱", "演讲", "学习", "减脂", "喝水", "健康", "睡眠", "作息", "情绪", "副业", "面试", "编程", "瑜伽", "游泳", "骑行"];
  const keyword = KEYWORDS.find((k) => cleaned.includes(k));
  const kitchen = KITCHEN_PACK.match.some((k) => cleaned.includes(k)) ? KITCHEN_PACK : null;
  const domainAbilities = kitchen
    ? kitchen.abilities
    : DOMAIN_ABILITIES[keyword] || null;
  // 描述里直接写了「XX搭子」时截取领域词；「我喝水的健康搭子」这类从句只取最后一个「的」后的核心词
  const namedMatch = cleaned.match(/([\u4e00-\u9fa5]{2,10})搭子/);
  let named = namedMatch?.[1] || "";
  if (named.includes("的")) named = named.split("的").pop();
  named = named.replace(/^(?:我想要?|我要|帮我|陪我|每天|一个|一颗|一款|做个|做一颗)+/, "").trim();
  const base = (kitchen?.nameBase || keyword || named || cleaned.replace(/^我想要?一个?/, "").replace(/[，。,.!?！？；;：:\s].*$/, "").slice(0, 6) || "我的")
    .replace(/搭子$/, "")
    .slice(0, 6);
  const name = `${base || "我的"}搭子`;
  return sanitizeCustomBuddy(
    kitchen
      ? {
          name,
          slogan: kitchen.slogan,
          forWhom: kitchen.forWhom,
          abilities: kitchen.abilities,
          actions: kitchen.actions,
          memory: kitchen.memory,
          duration: "先陪你走完一个厨房周期，再决定要不要继续",
          story: kitchen.story,
          greeting: {
            gentle: "今天想吃什么？先看看冰箱里有什么，我们慢慢来。",
            strict: "先说清今晚的目标和现有食材，我给你一道能落地的菜。",
            buddy: "来，今天一起做一道简单又好吃的，我负责步骤，你负责动手。",
          },
          defaultPersona: "gentle",
          questions: kitchen.questions,
          plan: { title: kitchen.planTitle, lines: kitchen.planLines },
          quickAsks: kitchen.quickAsks,
          expertise: kitchen.expertise,
        }
      : {
          name,
          slogan: "陪你把这件想做的事，慢慢做成",
          forWhom: cleaned || "想把一件事长期推进的人",
          abilities: domainAbilities || undefined,
          actions: [
            "先听你说清目标，再一起拆成小步骤",
            "根据你的状态调整节奏，不硬撑",
            "每次做完都帮你记下进展和下一步",
          ],
          memory: "记住你的目标、偏好、卡点和每次进展",
          duration: "一个项目周期，走完再决定要不要继续",
          story: "「它说：今天只做一点点也算数，我们把下一步放小。」",
          greeting: {
            gentle: "不着急，我们先从最小的一步开始。",
            strict: "先做最要紧的那一步，做完再调整。",
            buddy: "来，今天一起把这件事往前拱一点。",
          },
          defaultPersona: "gentle",
          questions: [
            { key: "goal", ask: "你最想先实现什么？", chips: ["先试试", "养成习惯", "做出成果"], allowInput: true },
            { key: "time", ask: "一周大概能投入多少时间？", chips: ["每天 10 分钟", "每周 2-3 次", "周末集中"], allowInput: true },
            { key: "style", ask: "你希望它怎么陪你？", chips: ["温柔提醒", "严格推进", "并肩一起做"], allowInput: true },
          ],
          plan: {
            title: "「{goal}」陪伴计划",
            lines: [
              "按「{time}」的节奏来，不把计划排满",
              "每次只推进一个最小动作，做完就算数",
              "状态不好就降级，不催你",
            ],
          },
          quickAsks: ["我该从哪一步开始？", "今天状态不好怎么办？", "帮我看看这周的进展"],
          expertise: domainAbilities
            ? `你是用户的「${name}」：擅长${domainAbilities.join("；")}。指导时先问清条件，再给具体步骤、示范和替代方案；不替代医疗/法律/投资等专业意见。`
            : `你是用户的「${name}」：围绕「${cleaned || "用户的目标"}」提供具体、可执行、不过度承诺的陪伴；不替代医疗/法律/投资等专业意见。`,
        },
    { description }
  );
}

/**
 * 旧配置读取时补齐能力与落地模块，不写数据库。
 * 这样之前生成的自定义搭子也能获得能力入口；下次调整保存时会持久化完整配置。
 */
export function hydrateCustomBuddy(raw = {}) {
  if (!raw || typeof raw !== "object") return raw;
  const home = raw.home && typeof raw.home === "object" ? raw.home : buildCustomHomeFallback(raw);
  const corpus = [
    raw.name,
    raw.slogan,
    raw.forWhom,
    raw.expertise,
    raw.description,
    ...(Array.isArray(raw.abilities) ? raw.abilities : []),
    ...(Array.isArray(raw.actions) ? raw.actions : []),
    ...(Array.isArray(raw.quickAsks) ? raw.quickAsks : []),
  ].join(" ");
  const capabilities = normalizeCapabilities(raw.capabilities, {
    text: corpus,
    context: {
      name: raw.name,
      description: raw.description,
      expertise: raw.expertise,
      home,
      planLines: Array.isArray(raw.plan?.lines) ? raw.plan.lines : [],
      forWhom: raw.forWhom,
    },
  });
  const modules = Array.isArray(raw.modules) && raw.modules.length > 0
    ? raw.modules
    : buildCapabilityModules(capabilities, {
        name: raw.name,
        description: raw.description,
        expertise: raw.expertise,
        home,
        planLines: Array.isArray(raw.plan?.lines) ? raw.plan.lines : [],
      });
  // 论文搭子固定目录需要「论文修改」「文献检索」两个智能功能；缺省时补齐，
  // 让前端目录与后端 features 接口使用同一个模块 ID。
  const hydratedModules = ensurePaperFeatureModules(raw, modules);
  const quickActions = dedupeQuickActions([
    ...buildCapabilityQuickActions(capabilities),
    ...(Array.isArray(home.quick_actions) ? home.quick_actions : []),
  ]).slice(0, 6);
  return {
    ...raw,
    home: {
      ...home,
      quick_actions: quickActions,
      ...(capabilities.some((item) => item.key === "language_practice") ? { kind: "language" } : {}),
    },
    capabilities,
    modules: hydratedModules,
    ability_delivery: describeCapabilityDelivery(
      Array.isArray(raw.abilities) ? raw.abilities : [],
      Array.isArray(raw.actions) ? raw.actions : [],
      capabilities
    ),
  };
}

export function getCustomBuddies(extra = {}) {
  const map = extra && typeof extra.custom_buddies === "object" ? extra.custom_buddies : {};
  return Object.values(map)
    .filter((item) => item && typeof item === "object" && item.id)
    .map(hydrateCustomBuddy);
}

export function getCustomBuddy(extra = {}, buddyId) {
  const map = extra && typeof extra.custom_buddies === "object" ? extra.custom_buddies : {};
  const buddy = map[buddyId];
  return buddy && typeof buddy === "object" ? hydrateCustomBuddy(buddy) : null;
}

export function isKnownBuddyId(staticIds, extra, buddyId) {
  return staticIds.has(buddyId) || Boolean(getCustomBuddy(extra, buddyId));
}
