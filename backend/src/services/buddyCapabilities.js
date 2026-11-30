// 自定义搭子的「可执行能力」注册表：
// 设计阶段只允许生成这里已有的能力，并为每项能力生成真实的页面模块、快捷入口或任务形态，
// 避免搭子只在文案里承诺「能做什么」，认领后却没有对应功能。

export const CAPABILITY_REGISTRY = {
  chat: {
    label: "专业对话",
    description: "围绕领域目标追问、拆解和复盘",
    entry: "搭子聊天框",
    baseline: true,
    keywords: [],
  },
  materials: {
    label: "专属资料",
    description: "上传教材、文档或参考素材，回答优先依据资料",
    entry: "「资料」栏目",
    baseline: true,
    keywords: ["资料", "教材", "文档", "参考", "素材"],
  },
  image_input: {
    label: "拍照识别",
    description: "上传照片或截图，识别其中文字、物品或表格",
    entry: "聊天框上传图片",
    keywords: ["拍照", "照片", "图片", "截图", "书页", "冰箱", "仪表", "单据", "扫描"],
  },
  ledger_import: {
    label: "账单识别",
    description: "识别手写/纸面记账单，生成可核对、可保存的账单",
    entry: "聊天框上传账单，生成账单卡并保存到账本",
    keywords: ["记账", "账单", "账本", "收支", "流水", "小票", "发票", "开销", "消费明细"],
  },
  checkin: {
    label: "每日打卡",
    description: "把今天完成的事记成打卡，连续推进",
    entry: "首页打卡卡 + 约定页",
    keywords: ["打卡", "每天", "每日", "坚持", "习惯", "连续", "早起", "晨间"],
  },
  checklist: {
    label: "可执行清单",
    description: "把流程拆成可勾选、可复用的步骤",
    entry: "「清单」模块",
    keywords: ["清单", "步骤", "流程", "准备", "核对", "检查", "备料", "逐项"],
  },
  tracker: {
    label: "数值追踪",
    description: "记录数值并回看变化",
    entry: "「追踪」模块",
    keywords: ["追踪", "统计", "数据", "体重", "花费", "跑量", "次数", "时长", "预算", "记录数值"],
  },
  notes: {
    label: "随手笔记",
    description: "摘录、灵感和要点沉淀",
    entry: "「笔记」模块",
    keywords: ["笔记", "摘录", "灵感", "心得", "复盘", "记录想法"],
  },
  web_research: {
    label: "联网查资料",
    description: "联网检索、比较和整理外部信息",
    entry: "「查资料」智能功能",
    keywords: ["联网", "查资料", "搜索", "最新", "行情", "攻略", "参考链接", "外部信息"],
  },
  guide_generation: {
    label: "方案生成",
    description: "按领域生成可执行的方案、步骤或模板",
    entry: "「生成方案」智能功能",
    keywords: ["方案", "模板", "指南", "菜谱", "菜单", "训练", "写法"],
  },
  language_practice: {
    label: "口语练习",
    description: "按场景用目标语言对话、纠错和升级表达",
    entry: "口语练习首页 + 语音输入",
    keywords: ["口语", "英语", "日语", "韩语", "法语", "西班牙语", "语言", "外语", "发音", "对话练习", "语音陪练"],
  },
  reminder: {
    label: "定时提醒",
    description: "把承诺创建成带时间的约定和提醒",
    entry: "对话生成约定 + 消息通知",
    keywords: ["提醒", "日程", "截止", "定时", "预约"],
  },
  handoff: {
    label: "搭子接力",
    description: "把内容交给其他已认领的搭子继续跟进",
    entry: "回复下方「交给搭子」（需要已有其他搭子）",
    keywords: ["交给", "接力", "同步给", "转给"],
  },
};

function clean(value, max = 80) {
  // 模块里的条目会在认领前就渲染，不能把 {goal} 这类计划占位符直接露给用户
  return String(value ?? "")
    .replace(/\{([a-z0-9_]+)\}/gi, "待定")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanList(value, maxItems = 8, maxLen = 40) {
  return (Array.isArray(value) ? value : [])
    .map((item) => clean(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function defaultInstructions(key, context = {}) {
  const domain = clean(context.expertise || context.description || context.name || "这个领域", 200);
  if (key === "web_research") {
    return `围绕用户的具体问题联网检索、比较和整理信息，优先给出可执行结论、候选方案和来源；不要编造未检索到的价格、地址或链接。领域背景：${domain}`;
  }
  if (key === "guide_generation") {
    return `根据用户需求和专业领域，生成可直接执行的方案、步骤、模板或对照表。先给结论，再给步骤和关键提醒；不确定的信息明确标注，不编造。领域背景：${domain}`;
  }
  return "";
}

function normalizeCapabilityConfig(key, rawConfig, context = {}) {
  const config = rawConfig && typeof rawConfig === "object" && !Array.isArray(rawConfig) ? rawConfig : {};
  if (key === "checklist") {
    const items = cleanList(
      Array.isArray(config.items) && config.items.length > 0
        ? config.items
        : (context.home?.checklist?.length ? context.home.checklist : context.planLines),
      8,
      40
    );
    return { items };
  }
  if (key === "tracker") {
    return {
      metric: clean(config.metric, 8) || "记录",
      unit: clean(config.unit, 6),
      aggregate: ["sum", "avg", "latest"].includes(config.aggregate) ? config.aggregate : "latest",
    };
  }
  if (key === "web_research" || key === "guide_generation") {
    return {
      instructions: clean(config.instructions, 800) || defaultInstructions(key, context),
    };
  }
  if (key === "checkin") {
    return { title: clean(config.title, 30) || `${clean(context.name, 12) || "搭子"}每日打卡` };
  }
  return {};
}

/** 归并 AI 给出的 capabilities 与文案推导；固定带 chat/materials 两个基础能力。 */
export function normalizeCapabilities(rawCapabilities = [], { text = "", context = {} } = {}) {
  const requested = Array.isArray(rawCapabilities) ? rawCapabilities : [];
  const keys = new Set();
  const configByKey = new Map();
  for (const raw of requested) {
    const key = typeof raw === "string" ? raw : raw?.key;
    if (!CAPABILITY_REGISTRY[key]) continue;
    keys.add(key);
    if (raw && typeof raw === "object" && raw.config && typeof raw.config === "object") {
      configByKey.set(key, raw.config);
    }
  }
  // 旧搭子没有 capabilities 字段，或模型没给出有效能力时，再用文案兜底推导。
  // 已有明确能力时尊重模型/用户的取舍，避免用户说「不要每天打卡」后又被关键词加回来。
  const meaningful = [...keys].filter((key) => key !== "chat" && key !== "materials");
  if (meaningful.length === 0) {
    const corpus = `${text} ${context.name || ""} ${context.description || ""} ${context.expertise || ""}`;
    for (const [key, meta] of Object.entries(CAPABILITY_REGISTRY)) {
      if (meta.keywords?.some((keyword) => corpus.includes(keyword))) keys.add(key);
    }
  }
  keys.add("chat");
  keys.add("materials");
  if (context.home?.kind === "language") keys.add("language_practice");

  return [...keys].map((key) => {
    const meta = CAPABILITY_REGISTRY[key];
    const raw = requested.find((item) => (typeof item === "string" ? item : item?.key) === key);
    return {
      key,
      label: clean(raw?.label, 12) || meta.label,
      description: clean(raw?.description, 60) || meta.description,
      entry: meta.entry,
      baseline: meta.baseline === true,
      config: normalizeCapabilityConfig(key, configByKey.get(key) || raw?.config, context),
    };
  });
}

/** 能力 → 页面模块：清单、追踪、笔记、联网查资料、方案生成。 */
export function buildCapabilityModules(capabilities = [], context = {}) {
  const modules = [];
  const name = clean(context.name, 12) || "搭子";
  for (const capability of capabilities) {
    const config = capability.config || {};
    if (capability.key === "checklist") {
      modules.push({
        id: "cap_checklist",
        label: clean(capability.label, 12) || "清单",
        type: "checklist",
        icon: "list-checks",
        hint: clean(capability.description, 80),
        items: config.items || [],
      });
    } else if (capability.key === "tracker") {
      modules.push({
        id: "cap_tracker",
        label: clean(capability.label, 12) || "记录",
        type: "tracker",
        icon: "bar-chart",
        hint: clean(capability.description, 80),
        metric: config.metric || "记录",
        unit: config.unit || "",
        aggregate: config.aggregate || "latest",
      });
    } else if (capability.key === "notes") {
      modules.push({
        id: "cap_notes",
        label: clean(capability.label, 12) || "笔记",
        type: "notes",
        icon: "notebook-pen",
        hint: clean(capability.description, 80),
      });
    } else if (capability.key === "web_research") {
      modules.push({
        id: "cap_research",
        label: clean(capability.label, 12) || "查资料",
        type: "assistant",
        icon: "globe",
        hint: "联网查资料、比较和整理",
        instructions: config.instructions || defaultInstructions("web_research", context),
        web_research: true,
        mode: "guide",
        placeholder: "说说你想查什么、比较什么…",
      });
    } else if (capability.key === "guide_generation") {
      modules.push({
        id: "cap_guide",
        label: clean(capability.label, 12) || "生成方案",
        type: "assistant",
        icon: "sparkles",
        hint: "按领域生成方案、步骤或模板",
        instructions: config.instructions || defaultInstructions("guide_generation", context),
        web_research: true,
        mode: "guide",
        placeholder: "说说你现在想要的结果…",
      });
    }
  }
  // 最多 6 个页面坑位；同一 id 只保留一个
  const seen = new Set();
  return modules.filter((module) => {
    if (seen.has(module.id)) return false;
    seen.add(module.id);
    return true;
  }).slice(0, 6);
}

export const CAPABILITY_QUICK_ACTION_LABELS = new Set(["识别账单", "今日打卡", "拍照识别", "设个提醒"]);

/** 能力 → 首页快捷动作；只补必要入口，不覆盖 AI 生成的领域动作。 */
export function buildCapabilityQuickActions(capabilities = []) {
  const actions = [];
  const keys = new Set(capabilities.map((item) => item.key));
  // attach 表示这个入口的第一步是选图片，而不是发一句话。
  if (keys.has("ledger_import")) actions.push({ label: "识别账单", prompt: "我发一张记账单照片，帮我识别成账单", attach: true });
  if (keys.has("checkin")) actions.push({ label: "今日打卡", prompt: "今天这件事我完成了，帮我打卡" });
  if (keys.has("image_input")) actions.push({ label: "拍照识别", prompt: "我发一张照片，帮我看看图里的内容", attach: true });
  if (keys.has("reminder")) actions.push({ label: "设个提醒", prompt: "帮我建一条提醒，时间我来定" });
  return actions;
}

function matchesCapability(text, capabilityKey) {
  const keywords = CAPABILITY_REGISTRY[capabilityKey]?.keywords || [];
  return keywords.some((keyword) => String(text || "").includes(keyword));
}

/** 每条 abilities/actions 的落地方式：命中的能力，或退回专业对话。 */
export function describeCapabilityDelivery(abilities = [], actions = [], capabilities = []) {
  return [...abilities, ...actions]
    .map((text) => clean(text, 120))
    .filter(Boolean)
    .map((text) => {
      const keys = capabilities
        .map((item) => item.key)
        .filter((key) => key !== "chat" && key !== "materials" && matchesCapability(text, key));
      return {
        text,
        capabilities: keys.length > 0 ? keys : ["chat"],
        delivery: keys.length > 0 ? "capability" : "chat",
      };
    });
}

/** 给设计提示词的能力清单：必须和注册表保持一致。 */
export function buildCapabilityPrompt() {
  const lines = Object.entries(CAPABILITY_REGISTRY).map(([key, meta]) => {
    const configHint =
      key === "checklist" ? "config.items 给 3-6 条可勾选步骤"
        : key === "tracker" ? "config.metric/unit/aggregate 说明记录什么数值"
          : key === "web_research" || key === "guide_generation" ? "config.instructions 写清这个功能具体帮用户产出什么"
            : key === "checkin" ? "config.title 写打卡名称"
              : "config 可省略";
    return `- ${key}：${meta.label} — ${meta.description}（落地：${meta.entry}；${configHint}）`;
  });
  return [
    "可执行能力清单（abilities/actions 只能描述以下能力，不能承诺清单之外的功能）：",
    ...lines,
    "要求：",
    "1. capabilities 必须从上面的 key 中选 2-5 个，并给出 label、description、config；不要只选 chat。",
    "2. abilities 和 actions 的每一条都必须能对应到至少一个 capability；如果不能落地，改写或删除，不要写成空泛承诺。",
    "3. 需要清单/步骤时选 checklist 并给出 config.items；需要记录数值时选 tracker 并给出 metric/unit；需要联网或生成方案时选 web_research / guide_generation 并给出 instructions；记账/账单类必须选 ledger_import；每日习惯类必须选 checkin。",
    "4. 口语/语言类必须选 language_practice；有明确时间提醒的必须选 reminder；需要查看用户上传图片的选 image_input。",
    "5. 一个领域有多个专业工作流时，要拆成多个能力，label 用领域里真实的功能名（如「案例检索」「案情分析」「合同审查」），并分别写清 instructions；不要只给一个泛泛的「查资料」。",
  ].join("\n");
}

export function hasCapability(customBuddy, key) {
  return Array.isArray(customBuddy?.capabilities)
    && customBuddy.capabilities.some((item) => (typeof item === "string" ? item : item?.key) === key);
}
