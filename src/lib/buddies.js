// 搭子平台配置注册表（L1 底座 · Web 端）：
// 五颗搭子复用同一套底座（认领流 + 领域档案 + 人格引擎 + 项目制绑定），
// 新增一颗搭子 = 在这里新增一份配置。对应《心栈 SoulSentry 产品文档》v7 第 6 章。

// 三种人格（人格引擎）：决定「心栈与所有搭子怎么说话」，切换后全局立即生效
export const PERSONAS = [
  {
    key: "gentle",
    name: "温柔陪伴型",
    short: "温柔",
    desc: "轻声细语，永远先接住你的情绪",
    sample: "没关系，我们慢慢来，今天只完成一点点也很好。",
  },
  {
    key: "strict",
    name: "严格督学型",
    short: "严格",
    desc: "目标导向，盯进度也盯质量",
    sample: "计划就是承诺。今天的任务没完成，我们来找原因。",
  },
  {
    key: "buddy",
    name: "战友互卷型",
    short: "战友",
    desc: "并肩作战，互相卷也互相扛",
    sample: "我也准备好了，今天谁先完成谁请奶茶（记账上）。",
  },
];

export const DEFAULT_PERSONA = "gentle";

export const personaName = (key) =>
  PERSONAS.find((p) => p.key === key)?.name || PERSONAS[0].name;

// 每颗搭子球的配色：每颗搭子保有自己的色相，但统一归入品牌蓝 #384877 的冷调低饱和色系，
// 浅底 ~94% / 中间调 ~48% / 深色 ~34% 的明度节奏保持一致，五颗搭子既一眼可辨又像一家人。
// 新增搭子时请沿用这套节奏（冷色相、低饱和、同明度），不要引入高明度暖色。
export const BUDDY_TINTS = {
  study: ["#e9edf7", "#5b6c9e", "#384877"], // 靛蓝 · 学习（品牌色锚点）
  travel: ["#e6f0f1", "#4f787c", "#35646a"], // 雾青 · 旅游
  reading: ["#efebf5", "#786491", "#5b4a76"], // 灰紫 · 读书
  morning: ["#eaf1eb", "#5c7a66", "#456852"], // 苔绿 · 早起
  running: ["#e5eef6", "#4d7395", "#35597a"], // 雾蓝 · 跑步
  tutor: ["#e8f1ee", "#4f7d70", "#356456"], // 青绿 · 教陪
};

// 北欧极简个性化：每颗搭子像一间有自然采光的房间，只保留一种主色 + 一种辅助纹理
export const BUDDY_STYLES = {
  study: { theme: "fjord", surface: "#f6f7fa", soft: "#e9edf7", accent: "#384877", pattern: "none", radius: "1.25rem" },
  travel: { theme: "mist", surface: "#f2f7f7", soft: "#e6f0f1", accent: "#35646a", pattern: "none", radius: "1rem" },
  reading: { theme: "twilight", surface: "#f7f5fa", soft: "#efebf5", accent: "#5b4a76", pattern: "none", radius: "1.25rem" },
  morning: { theme: "dawn", surface: "#f4f7f5", soft: "#eaf1eb", accent: "#456852", pattern: "none", radius: "1rem" },
  running: { theme: "glacier", surface: "#f2f6f9", soft: "#e5eef6", accent: "#35597a", pattern: "none", radius: "1.25rem" },
  tutor: { theme: "moss", surface: "#f2f7f5", soft: "#e8f1ee", accent: "#356456", pattern: "none", radius: "1rem" },
};

export function buddyStyle(buddyId) {
  return BUDDY_STYLES[buddyId] || BUDDY_STYLES.study;
}

/**
 * BuddyDef 六要素：name / slogan / forWhom / actions / memory / duration + story；
 * greeting 按人格三态；questions 驱动配置化认领流；planTitle/planLines 生成弹性计划卡；
 * projectTask 是「认领即立项目」落到约定体系的模板（后端按同 id 模板创建，防篡改）。
 */
// 心理搭子不再作为内置搭子上架：心理测试/阅读/倾诉能力保留给用户自建的
// 心理或情绪搭子（识别与模块见 psychologyBuddy.js），避免与用户自己设计的搭子重复。
export const BUDDIES = [
  {
    id: "study",
    name: "学习搭子",
    defaultPersona: "strict",
    slogan: "和你共享一个目标，每天一起学一点",
    forWhom: "想长期学会一件事的人：考试、技能、阅读、减脂，或任何生活里的小目标",
    actions: [
      "每天和你学同一份内容，分享自己的进度和最卡的一步",
      "你慢时把第一步拆小，你如期完成时一起向外探索",
      "接住学完、错题和压力，陪你把每一次真实进展记下来",
    ],
    memory: "记住共同目标、每天学的内容、你的错题与情绪、复盘和下一步计划",
    duration: "陪你走完这个目标，再一起定下一个",
    story: "「它说：我今天也卡在同一道题上。我们先只做第一步，做完再决定要不要继续。」",
    greeting: {
      gentle: "今天不用证明什么，我们一起学一点点，留下的每一步都算数。",
      strict: "目标还在，我们今天继续推进同一件事；先完成最小的一步。",
      buddy: "来，今天这一小步，咱们一起做，谁先卡住谁先说。",
    },
    questions: [
      { key: "goal", ask: "这段时间想学会或做到什么？", chips: ["考研", "考公", "雅思", "教资", "减肥", "学一项技能", "读完一本书"], allowInput: true },
      { key: "why", ask: "为什么想学这件事？", chips: ["想换个方向", "想更健康", "想证明自己", "单纯好奇"], allowInput: true },
      { key: "task", ask: "每天能做的一件小事是什么？", chips: ["学 30 分钟", "背 20 个单词", "练 1 组动作", "读 10 页", "写 1 小段代码"], allowInput: true },
      { key: "mins", ask: "每天大概能投入多少时间？", chips: ["15 分钟", "30 分钟", "1 小时", "2 小时以上"], allowInput: true },
    ],
    planTitle: (a) => `${a.goal || "学习目标"} · 每天一起学一点`,
    planLines: (a) => [
      `目标：${a.goal || "学习目标"}${a.why ? `。为什么出发：${a.why}` : ""}`,
      `每天一起做：${a.task || "完成一小步"}${a.mins ? `（约 ${a.mins}）` : ""}`,
      "我会和你学同一份内容：你慢了我拉你一把，你完成得漂亮，我们就一起向外探索",
    ],
    // 学习计划暂时不上架，保留番茄钟与今日学习任务。
    sections: ["今日", "番茄钟", "协同", "学习场景", "解题", "周报", "画像"],
  },
  {
    id: "travel",
    name: "旅游搭子",
    defaultPersona: "gentle",
    slogan: "从「想去」到「出发」，行程我陪你排",
    forWhom: "想做攻略却越看越乱、想要弹性行程而非军训表的人",
    actions: [
      "按你的风格排弹性行程，每天留白 20%",
      "行前清单盯着打包，出发前逐项确认",
      "途中随时调整：累了就砍景点，不内耗",
    ],
    memory: "记住你的出行风格、步数承受度、美食偏好和预算区间",
    duration: "陪一趟旅程，从种草到回家",
    story: "「雪山那天它提前一晚提醒我早睡，还帮我抢了早班索道。」",
    greeting: {
      gentle: "攻略乱成一锅粥了吧？没关系，我们一天只排一件事。",
      strict: "行程有节奏也有留白，强度大的那天我会提前提醒你休息。",
      buddy: "我已经替你激动了。攻略交给我，你只管期待。",
    },
    questions: [
      { key: "dest", ask: "这一趟想去哪儿？", chips: ["云南 5 日", "日本 7 日", "川西 4 日"], allowInput: true },
      { key: "when", ask: "大概什么时候出发？", chips: ["下个月", "最近假期", "还没定"] },
      { key: "style", ask: "你的旅行风格是？", chips: ["躺平度假", "暴走打卡", "深度人文"] },
    ],
    planTitle: (a) => `${a.dest || "目的地"} · 弹性行程`,
    planLines: (a) => [
      `风格：${a.style || "躺平度假"}——每天只排 2 件事，留白 20%`,
      "坑点（高原/温差/索道/预约门槛）我会提前标注",
      "行前清单已生成，出发前一晚我逐项跟你核对",
    ],
    sections: ["行程", "协同", "清单", "灵感", "画像"],
    // 行前参考清单（指导内容，核对动作在项目约定里）
    extras: {
      checklist: [
        "身份证 / 护照",
        "充电宝 + 数据线",
        "防晒霜 SPF50+",
        "薄外套（早晚温差大）",
        "常用药（感冒 / 肠胃 / 创可贴）",
        "舒服的徒步鞋",
      ],
      // 本地灵感库（可一键加进行前清单）
      inspirations: [
        { kind: "体验", name: "洱海生态廊道骑行", desc: "上午 10 点前光线最好，租电动自行车省力，全程 2 小时够了。" },
        { kind: "美食", name: "古城北门菜市场早餐", desc: "本地人的食堂：稀豆粉、烤乳扇，8 点前到不排队。" },
        { kind: "景点", name: "玉龙雪山早班索道", desc: "提前 3 天在「丽江旅游集团」小程序抢 7:30 场次，高反概率最低。" },
        { kind: "体验", name: "沙溪古镇周五集市", desc: "每周五上午，茶马古道上还活着的集市，比古城安静十倍。" },
        { kind: "美食", name: "白族酸辣鱼 + 乳饼", desc: "古城外 2 公里的农家乐才正宗，人均 60 吃撑。" },
      ],
    },
  },
  {
    id: "reading",
    name: "读书搭子",
    defaultPersona: "gentle",
    slogan: "把「想读」变成「读完」",
    forWhom: "买书如山倒、读书如抽丝，想读完还想有输出的人",
    actions: [
      "每天一个小阅读量（20 分钟起，不贪心）",
      "读完后抛一个问题，听你讲讲——讲出来才算读懂",
      "摘抄和想法帮你存成笔记，月底生成读书小报",
    ],
    memory: "记住你的阅读速度、类型偏好、弃书率和被打动的段落",
    duration: "陪完一本书，再接下一本",
    story: "「它问我：为什么陌生人能相信同一个故事？我想了一路地铁。」",
    greeting: {
      gentle: "今天读 20 分钟就好，读到哪算哪，我陪你。",
      strict: "今日阅读量 20 分钟，读完我要提问的，别划水。",
      buddy: "我也在「读」同一本，今天谁先读完谁抛问题！",
    },
    questions: [
      { key: "book", ask: "最近想读（或正在读）哪本书？", chips: ["人类简史", "置身事内", "纳瓦尔宝典"], allowInput: true },
      { key: "mins", ask: "每天能拿出多少时间读？", chips: ["15 分钟", "30 分钟", "1 小时"] },
      { key: "genre", ask: "偏好哪一类？", chips: ["文学小说", "社科历史", "商业成长"] },
    ],
    planTitle: (a) => `《${a.book || "人类简史"}》· 每日 ${a.mins || "20 分钟"}`,
    planLines: (a) => [
      `每天 ${a.mins || "20 分钟"}，不贪心，读完一本再接下一本`,
      "每天读完后我会抛一个问题，等你来「讲书」",
      "摘抄自动进笔记，月底生成你的读书小报",
    ],
    sections: ["在读", "协同", "书架", "笔记", "画像"],
  },
  {
    id: "morning",
    name: "早起搭子",
    defaultPersona: "buddy",
    slogan: "轻量陪伴，帮你赢回早晨",
    forWhom: "想早起却总败给「再睡 5 分钟」的人",
    actions: [
      "起床打卡，连续天数看得见",
      "睡前 1 小时提醒：该收手机了",
      "起床后一条微习惯链：喝水 → 拉伸 → 晨读",
    ],
    memory: "记住你的起床时刻趋势、失败规律（周几最容易赖床）",
    duration: "21 天一个周期，滚动陪跑",
    story: "「第 6 天想放弃，它说：你已经比上周早起 42 分钟了。」",
    greeting: {
      gentle: "早呀。今天能比昨天早 5 分钟，就是胜利。",
      strict: "目标时间到了。现在，放下手机去洗漱。",
      buddy: "我早就醒了（假装需要睡）。你今天几点？",
    },
    questions: [
      { key: "target", ask: "目标起床时间？", chips: ["6:30", "7:00", "7:30"] },
      { key: "current", ask: "现在通常几点起？", chips: ["7 点前", "8 点左右", "9 点以后"] },
      { key: "why", ask: "早起是为了什么？", chips: ["晨跑", "晨读 / 学习", "上班不迟到"] },
    ],
    planTitle: (a) => `${a.target || "7:00"} 起床计划 · 21 天`,
    planLines: (a) => [
      `从「${a.current || "8 点左右"}」渐进到目标，每周提前 15 分钟`,
      `早起后的第一件事：${a.why || "晨读 / 学习"}`,
      "容易赖床的那两天，我会多叫一次",
    ],
    sections: ["打卡", "协同", "习惯", "画像"],
    // 起床微习惯链（做完打卡就算赢）
    extras: {
      habitChain: ["喝一杯温水", "拉伸 3 分钟", "晨读 10 分钟"],
    },
  },
  {
    id: "running",
    name: "跑步搭子",
    defaultPersona: "buddy",
    slogan: "不催你跑快，陪你跑久",
    forWhom: "想开始跑却三分钟热度、备赛半马/全马，或想减脂和管好健康的人",
    actions: [
      "按目标和可跑天数，排周期化课表：轻松跑、间歇、长距离、休息日",
      "状态差自动降级、缺跑不补课；膝盖疼先停跑，给交叉训练替代",
      "跑完记数据或发运动截图，我帮你看配速、跑量和鞋子里程",
    ],
    memory: "记住你的配速、跑量、心率、伤病史和装备（跑步域档案隔离）；精力与作息模式回写主档案",
    duration: "一个计划周期 · 8-16 周，完赛毕业",
    story: "「第 3 周我连续两次没跑，它说：今天没跑也没关系，要我把这课挪到明天吗？」",
    greeting: {
      gentle: "不着急，今天按课表慢慢跑就好，跑完记得告诉我感觉。",
      strict: "今天这一课在课表里，先热身再出门；配速稳住，不用冲。",
      buddy: "今天这课我陪你记着——要不要顺便冲一下最近 5K 的最好配速？",
    },
    questions: [
      {
        key: "goal",
        ask: "这段时间想跑向哪里？",
        chips: ["健康减脂", "首个 5K", "10K 进 50 分钟", "半马完赛", "全马破四"],
      },
      {
        key: "level",
        ask: "最近一次连续跑，大概能跑多久？",
        chips: ["几乎不跑", "能连续跑 15 分钟", "能连续跑 30 分钟", "10 公里没问题"],
      },
      {
        key: "days",
        ask: "每周能拿出几天跑？",
        chips: ["每周 2 天", "每周 3 天", "每周 4 天", "每周 5 天以上"],
      },
      {
        key: "time",
        ask: "更喜欢什么时候跑？",
        chips: ["晨跑", "夜跑", "午休", "不固定"],
      },
      {
        key: "injury",
        ask: "有没有需要我特别留意的旧伤？（膝盖最常见，先说清楚）",
        chips: ["膝盖", "脚踝 / 足底", "没有伤"],
        allowInput: true,
      },
      {
        key: "body",
        ask: "方便的话说下年龄、体重和静息心率（如 32 / 68 / 62），方便我控强度。",
        chips: ["稍后填"],
        allowInput: true,
      },
      {
        key: "device",
        ask: "跑步时用什么记录数据？",
        chips: ["运动手表", "手机 App", "暂时没有"],
      },
      {
        key: "terrain",
        ask: "平时更常在哪里跑？",
        chips: ["操场 / 公园", "路跑", "跑步机", "混合"],
      },
    ],
    planBadge: "周期化课表 · 周跑量增幅 ≤10%",
    planTitle: (a) => `${a.goal || "首个 5K"} · ${runningWeeks(a.goal)} 周陪跑`,
    planLines: (a) => [
      `目标：${a.goal || "首个 5K"}（${runningWeeks(a.goal)} 周），每周 ${runningDays(a.days)} 天，首选${a.time || "晨跑"}`,
      "周跑量增幅不超过 10%，每第 4 周自动减量；缺跑不补课，不补偿性加量",
      `目前${a.injury && !/没有|无伤|暂无/.test(a.injury) ? `注意${a.injury}` : "没有伤病记录"}，疼痛时立即停跑，改交叉训练`,
      "跑完发我截图或报数，配速、跑量、PB 和鞋子里程我替你记",
    ],
    sections: ["课表", "协同", "记录", "身体", "装备与知识", "画像"],
  },
];

function runningWeeks(goal = "") {
  if (String(goal).includes("全马")) return 16;
  if (String(goal).includes("半马")) return 12;
  if (String(goal).includes("10K") || String(goal).includes("10k")) return 10;
  return 8;
}

function runningDays(days = "") {
  const match = String(days).match(/(\d)\s*天/);
  return match ? Number(match[1]) : 3;
}

export const getBuddy = (id) => BUDDIES.find((b) => b.id === id) || null;

// 首页对话轻推荐（路径 2：意图触发 → 递出「认识一下 XX 搭子」）
export const INTENT_RULES = [
  { keys: ["考", "学习", "单词", "六级", "考研", "刷题"], buddy: "study", reply: "这是个需要长期坚持的目标——这种事交给学习搭子最靠谱：拆目标、排计划、每天陪你推进。要认识一下吗？" },
  { keys: ["旅行", "旅游", "云南", "日本", "攻略", "机票", "想去"], buddy: "travel", reply: "想出门玩！攻略越看越乱的话，让旅游搭子来——它按你的风格排弹性行程，每天留白。要认识一下吗？" },
  { keys: ["书", "读完", "小说", "阅读"], buddy: "reading", reply: "想读书却总读不完？读书搭子把「想读」变成「读完」，每天 20 分钟，读完还陪你聊。要认识一下吗？" },
  { keys: ["早起", "起床", "赖床", "早睡"], buddy: "morning", reply: "早起这事硬扛没用，得有人陪。早起搭子用 21 天渐进计划帮你赢回早晨。要认识一下吗？" },
  { keys: ["跑步", "马拉松", "半马", "全马", "配速", "跑量", "夜跑", "晨跑", "减脂", "5公里", "5K", "10K"], buddy: "running", reply: "跑步最怕一上来就冲猛了。跑步搭子会按你的目标排周期课表，状态差自动降级，跑完还帮你看数据。要认识一下吗？" },
];
