// 学习搭子的「自习小屋」纯数据层：
// 每天给搭子排一份会小幅变化的日程：学习/练习、出门见朋友、逛街、开会、参加活动、
// 放松与休息都可能出现；学习也不只为了考试，足球、羽毛球、音乐等兴趣都能排进来。
// 同时负责：按时间取出当前活动、记录搭子的一天并与用户真实记录对照、场景对话的本地台词与上下文。
// 不依赖 React / 网络，方便单测；界面只负责渲染与收集输入。
import { focusOf, shortText } from "./studyCompanion.js";
import {
  STUDY_PLAN_STATUS_LABELS,
  sanitizeFocusSessions,
  sanitizeStudyPlan,
} from "./studyPlan.js";

export const DAY_MINUTES = 1440;

export const SCENE_KIND_LABELS = {
  study: "学习",
  social: "社交",
  outing: "外出",
  meeting: "开会",
  activity: "活动",
  leisure: "放松一下",
  rest: "休息",
  routine: "日常",
};

export const SCENE_ICONS = {
  book: "book",
  write: "write",
  think: "think",
  review: "review",
  tea: "tea",
  music: "music",
  plant: "plant",
  window: "window",
  game: "game",
  stretch: "stretch",
  moon: "moon",
  cup: "cup",
  sports: "sports",
  friends: "friends",
  shopping: "shopping",
  meeting: "meeting",
  activity: "activity",
  music_practice: "music_practice",
};

const LIFE_KINDS = ["social", "outing", "meeting", "activity"];
const LIFE_KIND_SET = new Set(LIFE_KINDS);

const PLACE_FOR_ANIM = {
  desk_write: "desk",
  desk_read: "desk",
  desk_think: "desk",
  tea: "sofa",
  music: "sofa",
  game: "sofa",
  nap: "sofa",
  stretch: "stretch",
  window: "window",
  plant: "plant",
  music_practice: "music_stand",
  social: "cafe_seat",
  chat: "outdoor_chat",
  shopping: "outdoor_shopping",
  sports: "outdoor_sports",
  meeting: "meeting_stand",
};

// 房间里的学习内容：默认都在书桌/小屋完成，场景再按模板覆盖。
const roomTpl = (label, icon, anim, detail) => ({
  label,
  icon,
  anim,
  place: PLACE_FOR_ANIM[anim] || "desk",
  scene: "room",
  detail,
});

const STUDY_TEMPLATES = {
  exam: [
    roomTpl("刷一组题", "write", "desk_write", "围绕「{task}」计时做了一组题，把拿不准的题先标出来，留到复盘时统一看。"),
    roomTpl("背核心知识点", "book", "desk_read", "合上书把「{task}」相关的知识点默写了一遍，卡壳的地方再翻书核对。"),
    roomTpl("整理错题", "write", "desk_write", "把「{task}」里出错的题重新做了一遍，只记错因，不抄整道题。"),
    roomTpl("默写自测", "think", "desk_think", "给自己出了一小页自测题，核对完「{task}」才发现真正记住的有多少。"),
    roomTpl("梳理答题框架", "review", "desk_think", "把「{task}」常考的题型按步骤写成小卡片，下次先套框架再动笔。"),
  ],
  sports: [
    { label: "热身和基本功", icon: "sports", anim: "sports", place: "outdoor_sports", scene: "outdoor", detail: "先绕着场地慢跑热身，再练「{task}」的基本动作，最后加了一组小练习。" },
    { label: "约朋友对练", icon: "sports", anim: "sports", place: "outdoor_sports", scene: "outdoor", detail: "约了朋友一起练「{task}」，对练时才发现自己的节奏还要再稳一点。" },
    { label: "看教学视频", icon: "book", anim: "desk_read", place: "desk", scene: "room", detail: "看了一段和「{task}」有关的教学视频，记下了两个可以马上试的小动作。" },
    { label: "复盘动作", icon: "review", anim: "desk_think", place: "desk", scene: "room", detail: "把今天练「{task}」时最不顺的几个动作写了下来，明天先练它们。" },
    { label: "体能小练", icon: "stretch", anim: "sports", place: "outdoor_sports", scene: "outdoor", detail: "做了一组和「{task}」相关的体能练习，累是累，但底子更稳了。" },
  ],
  music: [
    roomTpl("听示范找感觉", "book", "desk_read", "先听了一遍「{task}」的示范，跟着节拍轻轻打拍子，把最顺的一段记住了。"),
    { ...roomTpl("分段慢练", "music_practice", "music_practice", "把「{task}」拆成两小段，放慢速度各练了几遍，卡住的地方单独多练一次。"), instrument: true },
    { ...roomTpl("练基本功", "music_practice", "music_practice", "对着谱子把「{task}」里的基本音型和节奏练了一遍，手上慢慢有感觉了。"), instrument: true },
    { ...roomTpl("录下来回听", "music_practice", "music_practice", "录了一段「{task}」的练习，回听时发现节奏比昨天稳了一点，也知道哪里还抢拍。"), instrument: true },
    { ...roomTpl("完整走一遍", "music_practice", "music_practice", "把今天练的「{task}」从头到尾合了一遍，虽然还有点小磕绊，但完整下来了。"), instrument: true },
  ],
  fitness: [
    roomTpl("热身和基础动作", "stretch", "stretch", "先认真热身，再完成「{task}」的基础组数，最后一个动作也没偷懒。"),
    roomTpl("放慢确认发力", "think", "desk_think", "把「{task}」的动作放慢做了一遍，发现稳住比做得快更难。"),
    roomTpl("记下身体感受", "write", "desk_write", "记下了做完「{task}」之后哪块肌肉最酸，明天就知道该从哪里调整。"),
    roomTpl("看一遍动作要点", "book", "desk_read", "回看了「{task}」的动作要点，把自己容易塌腰的地方记在旁边。"),
    roomTpl("拉伸和放松", "stretch", "stretch", "做完「{task}」后认真拉伸了一会儿，让身体慢慢缓下来。"),
  ],
  reading: [
    roomTpl("读几页做摘记", "book", "desk_read", "读完「{task}」规定的页数，顺手划下一句最想留下的句子。"),
    roomTpl("停下来复述", "think", "desk_think", "合上书把今天读到的内容用自己的话复述了一遍，说不顺的地方就是没读透的地方。"),
    roomTpl("写两句读后感", "write", "desk_write", "围绕「{task}」写了两句真实的感受，没有硬凑成完整的文章。"),
    roomTpl("整理书中线索", "review", "desk_think", "把「{task}」里出现的人物和线索随手画成了一张小图，关系清楚多了。"),
    roomTpl("回看昨天读的", "book", "desk_read", "先翻回昨天读过的几页，确认自己还记得，再接着今天的「{task}」往下读。"),
  ],
  coding: [
    roomTpl("写最小版本", "write", "desk_write", "把「{task}」拆成一个最小可运行的版本，先让它跑起来，再慢慢补细节。"),
    roomTpl("调通一个报错", "think", "desk_think", "盯住「{task}」里最卡的那个报错，逐行打印确认，终于找到了原因。"),
    roomTpl("整理今天的笔记", "write", "desk_write", "把「{task}」里新学到的写法和踩过的坑记成了几条短笔记。"),
    roomTpl("读一段别人的写法", "book", "desk_read", "找了一段和「{task}」相关的示例代码，慢慢读别人是怎么拆问题的。"),
    roomTpl("画一下流程", "review", "desk_think", "把「{task}」的输入、处理和输出画成了三步，卡住的地方一眼就看出来了。"),
  ],
  language: [
    roomTpl("听一段跟读", "book", "desk_read", "先听一遍「{task}」的示范，再跟着读三句，发音不准也先说完。"),
    roomTpl("背一组词", "write", "desk_write", "把「{task}」里的新词写成小卡片，遮住中文回想了一遍。"),
    roomTpl("写个小对话", "write", "desk_write", "用「{task}」学到的句子编了一个小对话，发现会用比会背更重要。"),
    roomTpl("开口复述", "think", "desk_think", "不看稿把「{task}」的内容说了一遍，卡住的地方再回去听一次。"),
    roomTpl("回听自己的发音", "review", "desk_think", "录了一段「{task}」的朗读再回听，标出了两个总发不准的音。"),
  ],
  skill: [
    roomTpl("看示范跟着做", "book", "desk_read", "先完整看了一遍「{task}」的示范，再照着做了一次，不急着一次做好。"),
    roomTpl("独立完成一个小练习", "write", "desk_write", "这次不看示范，自己独立完成了「{task}」里的关键一步，停在一个不完美但完成的作品上。"),
    roomTpl("改一个小细节", "write", "desk_write", "从「{task}」里挑了一个最想改的细节，慢慢调到自己满意为止。"),
    roomTpl("记下卡住的地方", "think", "desk_think", "把练「{task}」时最卡的那一下写了下来，发现是起手的方向不对。"),
    roomTpl("回看之前的练习", "review", "desk_think", "翻出前几天的练习和今天「{task}」放在一起看，确实比一开始顺了一点。"),
  ],
  general: [
    roomTpl("专项练习 25 分钟", "write", "desk_write", "围绕「{task}」专注做了 25 分钟，记下 1 个卡住的步骤和 2 个已经确认的要点。"),
    roomTpl("难点拆解与重做", "think", "desk_think", "把「{task}」里最难的 1 步拆成 2 个小步骤，重做了一遍，确认第 2 步已经能独立完成。"),
    roomTpl("整理今日要点笔记", "write", "desk_write", "把「{task}」新学到的内容整理成 4 条短笔记，标出明天要复习的 2 条。"),
    roomTpl("回看昨天内容并订正", "book", "desk_read", "回看昨天「{task}」的记录，订正了 2 处错误，再把今天的新内容接上。"),
    roomTpl("写下明天的具体任务", "review", "desk_think", "收尾时写下明天「{task}」的 3 个具体动作和预计用时，方便明天直接开始。"),
  ],
};

const LEISURE_TEMPLATES = [
  { label: "泡一杯热茶", icon: "tea", anim: "tea", place: "sofa", scene: "room", detail: "给自己泡了杯热茶，坐在窗边发了一会儿呆，什么也不想。" },
  { label: "听两首歌", icon: "music", anim: "music", place: "sofa", scene: "room", detail: "戴上耳机听了两首歌，把脑子从刚才卡住的地方松一松。" },
  { label: "伸个懒腰", icon: "stretch", anim: "stretch", place: "stretch", scene: "room", detail: "站起来伸了个大懒腰，活动了一下肩膀和脖子。" },
  { label: "看会儿窗外", icon: "window", anim: "window", place: "window", scene: "room", detail: "走到窗边看了一会儿云，让眼睛离开书本歇一歇。" },
  { label: "给绿植浇水", icon: "plant", anim: "plant", place: "plant", scene: "room", detail: "给窗边的绿植浇了点水，顺手把枯叶摘掉。" },
  { label: "玩十分钟游戏", icon: "game", anim: "game", place: "sofa", scene: "room", detail: "玩了一小会儿游戏，定好十分钟闹钟，到点就停。" },
  { label: "翻几页闲书", icon: "book", anim: "desk_read", place: "sofa", scene: "room", detail: "随手翻了几页一直想看的闲书，不记笔记，纯粹图个开心。" },
  { label: "整理一下桌面", icon: "review", anim: "stretch", place: "stretch", scene: "room", detail: "把桌上的书和笔归了归位，桌面清爽了，脑子也清爽一点。" },
  { label: "在屋里走两圈", icon: "stretch", anim: "stretch", place: "stretch", scene: "room", detail: "放下笔在屋里慢慢走了两圈，顺便接了杯温水。" },
  { label: "听一段播客", icon: "music", anim: "music", place: "sofa", scene: "room", detail: "听了一小段轻松播客，当作学习之余的换脑子。" },
];

// 运动类学习在户外场地中途的短休息：留在场边，不切回小屋。
const OUTDOOR_BREAKS = [
  { label: "场边歇口气", icon: "cup", anim: "stretch", place: "outdoor_side", scene: "outdoor", detail: "在场边坐下来喝了两口水，擦了擦汗，让呼吸慢慢平下来。" },
  { label: "场边拉伸", icon: "stretch", anim: "stretch", place: "outdoor_side", scene: "outdoor", detail: "靠着场边做了几组拉伸，让刚才用力的地方慢慢松开。" },
  { label: "看看远处的树", icon: "window", anim: "window", place: "outdoor_side", scene: "outdoor", detail: "站在场边看了一会儿树和云，让眼睛和脑子都缓一缓。" },
];

// 生活安排：见朋友、逛街、开会、参加活动。每一天都会轮到其中一类，内容按天小幅轮换。
const LIFE_TEMPLATES = {
  social: [
    { label: "和朋友小聚", detail: "和好久不见的朋友约在咖啡店坐了坐，聊了聊近况，也交换了最近的小收获。", icon: "friends", anim: "social", place: "cafe_seat", scene: "cafe" },
    { label: "约朋友逛公园", detail: "约朋友在附近公园走了两圈，边走边聊，把最近憋着的话说开了。", icon: "friends", anim: "chat", place: "outdoor_chat", scene: "outdoor" },
    { label: "和朋友吃顿饭", detail: "和朋友一起吃了顿饭，边吃边聊，发现大家最近都在努力生活。", icon: "friends", anim: "social", place: "cafe_seat", scene: "cafe" },
  ],
  outing: [
    { label: "出门逛逛街", detail: "下午出门逛了逛街，给自己补了本子和笔，也顺手逛了两家喜欢的小店。", icon: "shopping", anim: "shopping", place: "outdoor_shopping", scene: "outdoor" },
    { label: "去超市采购", detail: "去超市补了水果、牛奶和一点零食，把冰箱填满，心里也跟着踏实。", icon: "shopping", anim: "shopping", place: "outdoor_shopping", scene: "outdoor" },
    { label: "逛逛书店", detail: "去书店和文具店转了一圈，翻了几本新书，最后只带走了一本最想看的。", icon: "shopping", anim: "shopping", place: "outdoor_shopping", scene: "outdoor" },
  ],
  meeting: [
    { label: "小组开会", detail: "和伙伴们开了一个短会，把下周的分工和时间对齐了，还认领了自己负责的那一块。", icon: "meeting", anim: "meeting", place: "meeting_stand", scene: "meeting" },
    { label: "参加社团例会", detail: "参加了一次社团例会，记下三件要跟进的事，也把上周的进展简单汇报了一下。", icon: "meeting", anim: "meeting", place: "meeting_stand", scene: "meeting" },
    { label: "项目讨论", detail: "和同伴一起把方案过了一遍，讨论出两个可以马上试的小改动。", icon: "meeting", anim: "meeting", place: "meeting_stand", scene: "meeting" },
  ],
  activity: [
    { label: "参加兴趣小组", detail: "去参加了兴趣小组的活动，认识了两个同样喜欢这件事的新朋友。", icon: "activity", anim: "chat", place: "outdoor_chat", scene: "outdoor" },
    { label: "听一场分享会", detail: "去听了一场小型分享会，记下了两句很打动自己的话，回来还想了很久。", icon: "activity", anim: "social", place: "cafe_seat", scene: "cafe" },
    { label: "社区小活动", detail: "参加了社区的小活动，忙了一下午，帮了点小忙，也认识了不少热情的邻居。", icon: "activity", anim: "chat", place: "outdoor_chat", scene: "outdoor" },
  ],
};

const EVENING_LIFE_TEMPLATES = [
  { kind: "social", label: "饭后散步聊天", detail: "吃过晚饭约朋友在附近散了散步，边走边聊，晚风很舒服。", icon: "friends", anim: "chat", place: "outdoor_chat", scene: "outdoor" },
  { kind: "social", label: "朋友晚间小聚", detail: "晚上和朋友在咖啡店坐了会儿，点杯热饮聊到快打烊。", icon: "friends", anim: "social", place: "cafe_seat", scene: "cafe" },
  { kind: "activity", label: "参加晚间分享", detail: "晚上和兴趣小组的朋友聊了聊，听了几个人不同的做法，很有启发。", icon: "activity", anim: "social", place: "cafe_seat", scene: "cafe" },
  { kind: "activity", label: "社区晚间活动", detail: "晚上去社区参加了一个小活动，帮了一点忙，也认识了几位新邻居。", icon: "activity", anim: "chat", place: "outdoor_chat", scene: "outdoor" },
];

// ---------- 自定义搭子的学习内容 ----------
export const CUSTOM_STUDY_MAX_ITEMS = 8;

export function sanitizeCustomStudyItems(value) {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[\n；;]+/)
      : [];
  const seen = new Set();
  const items = [];
  for (const item of raw) {
    const text = String(item || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    items.push(text);
    if (items.length >= CUSTOM_STUDY_MAX_ITEMS) break;
  }
  return items;
}

/** 没有信息量的占位任务（如「今天完成一小步」），不能直接写进计划和记录。 */
export function isGenericStudyTask(value) {
  const text = String(value || "").replace(/\s+/g, "").trim();
  if (!text) return true;
  if (/^(?:我的学习目标|学习目标|学习任务)$/.test(text)) return true;
  return /^(?:今天|今日|每天|每日)?(?:的)?(?:完成)?(?:今天|今日|每天|每日)?(?:的)?(?:一小步|一点|一小段|学习任务|任务|小事)$/.test(text);
}

const DEFAULT_STUDY_TASKS = {
  exam: "复习数学考试 1 张试卷",
  sports: "基本功 3 组 + 专项练习 30 分钟",
  music: "分段慢练 1 首曲子 20 分钟",
  fitness: "热身 8 分钟 + 基础动作 3 组",
  reading: "阅读 30 页并划出 3 处重点",
  coding: "实现 1 个最小功能并跑通 3 个测试用例",
  language: "背 20 个高频词并跟读 5 句",
  skill: "完成 1 个 15 分钟小练习并改 1 个细节",
  general: "阅读 30 页并完成 1 张练习试卷",
};


// ---------- 具体学习内容包 ----------
// 不把「今天完成一小步」这类空话排进节奏：按搭子被设定的学习内容（课业、足球、摄影、健身、
// 商务英语等）直接排出能照着做的具体事项，记录也对应这些事项的完成情况。
const packItem = (task, detail, record) => ({ task, detail, record });

const ACADEMIC_PACK = {
  id: "academic",
  templateFocus: "exam",
  items: [
    packItem(
      "阅读 30 页并划出 3 处重点",
      "围绕「{task}」专注读了 30 页，边读边标出 3 处重点，读完合上书回想了 2 分钟。",
      "读完「{task}」的 30 页，标出 3 处重点；合上书复述时第 2 节的要点漏了 1 个，翻回去补读 2 页并补了 1 条批注。"
    ),
    packItem(
      "复习数学考试 1 张试卷",
      "拿出「{task}」，先限时做完 1 张数学试卷，再把做错的 5 道题重新算了一遍。",
      "限时做了「{task}」：选择错 2 道、填空错 1 道；5 道错题里有 3 道这回独立做对，第 18 题和第 22 题还卡在同一个步骤。"
    ),
    packItem(
      "背英语高频词 30 个",
      "把「{task}」分成 3 组来记，遮住中文回想，最后合上资料默写了一遍。",
      "背了「{task}」：第一遍想起 22 个、漏 8 个；把漏掉的抄成 4 张卡片再过一遍，默写时还错了 3 个拼写。"
    ),
    packItem(
      "整理语文课文 2 篇的中心思想",
      "围绕「{task}」，把每篇课文的段落大意和中心思想各写成 2 行，标注了 3 个答题关键词。",
      "整理了「{task}」：第一篇写出 3 个要点，第二篇把中心思想写成了段意复述；对照参考后补上了 2 个关键词。"
    ),
    packItem(
      "限时完成物理选择题 15 道",
      "用 20 分钟做完「{task}」，对答案后把错题涉及的公式重新推导了一遍。",
      "做了「{task}」：15 道题对 11 道、错 4 道，其中 2 道是公式记混、1 道审题漏条件、1 道计算失误；错题已逐道订正。"
    ),
    packItem(
      "回顾错题本 15 道并写错因",
      "翻开「{task}」，把每道题卡住的步骤和错因写成一句话，挑出 3 道明天再重做。",
      "回看了「{task}」：15 道里能一次讲清思路的有 11 道，4 道还要看提示；把其中 3 道标成明天重做，并写清了各自的错因。"
    ),
  ],
};

const MATH_PACK = {
  id: "math",
  templateFocus: "exam",
  items: [
    packItem(
      "复习数学考试 1 张试卷",
      "拿出「{task}」，先限时做完 1 张数学试卷，再把做错的题重新算了一遍。",
      "限时做了「{task}」：选择错 2 道、填空错 1 道；错题里有 3 道这回独立做对，第 18 题和第 22 题还卡在同一个公式步骤。"
    ),
    packItem(
      "重做数学错题 5 道并写错因",
      "翻开「{task}」，把每道题卡住的步骤和错因写成一句话，挑出 2 道明天再重做。",
      "重做了「{task}」：5 道里独立做对 3 道，另外 2 道看了提示才顺下来；把公式记混和审题漏条件各 1 道标成明天重点。"
    ),
    packItem(
      "做 15 道函数与导数选择题",
      "用 20 分钟完成「{task}」，做完先检查定义域，再逐题订正。",
      "做了「{task}」：15 道对 12 道、错 3 道，2 道是定义域漏了、1 道是求导符号写反；错题已重算并记下错因。"
    ),
    packItem(
      "背 10 个数学公式并推导 1 遍",
      "把「{task}」各自写在卡片正面，先合上书回想条件，再亲手推导一遍。",
      "背了「{task}」：10 个公式里 8 个能直接写出，2 个混淆了适用条件；把这两个各推导 2 遍并标了例题。"
    ),
    packItem(
      "限时完成 1 套数学真题 30 分钟",
      "按考试节奏做「{task}」，先跳过超过 3 分钟没思路的题，最后回头补。",
      "完成「{task}」：前 20 分钟做完选择填空、错 3 道，最后 10 分钟补了 2 道大题；有 1 道压轴题只写对第一问。"
    ),
    packItem(
      "整理 1 页数学错题笔记",
      "把「{task}」按错误类型分区，每类写清 1 个正确解法和 1 个易错点。",
      "整理了「{task}」：分函数、几何、概率 3 区，记录 8 道错题；发现几何辅助线错得最多，标了 3 道明天重做。"
    ),
  ],
};

const FOOTBALL_PACK = {
  id: "football",
  templateFocus: "sports",
  items: [
    packItem(
      "颠球 100 次",
      "用「{task}」做脚下基本功，先单脚再交替，球掉了就捡回来继续。",
      "做完「{task}」：前两组各连续 18 次、后两组各到 25 次，左脚比右脚少 6 次；最后加练了 5 分钟左脚颠球。"
    ),
    packItem(
      "传接球练习 15 分钟",
      "找墙面或同伴配合「{task}」，重点练第一脚停球和出球方向。",
      "练了「{task}」：右脚停稳 26/30 次，左脚停稳 21/30 次；有 4 次第一脚停大了，单独放慢补练了 5 分钟。"
    ),
    packItem(
      "绕桩带球 8 组 + 射门 20 脚",
      "完成「{task}」：绕桩时控制触球力度，射门前先瞄准球门死角。",
      "做完「{task}」：绕桩 8 组里有 5 组没碰桩，最慢一组用了 11 秒；射门 20 脚进了 13 脚，左脚 5 脚只进了 1 脚。"
    ),
    packItem(
      "2 对 1 对抗 30 分钟",
      "用「{task}」练无球跑位和快速出球，结束后记下 2 个失球回合。",
      "完成「{task}」：丢了 3 个球，都是回防慢半拍；进攻时有 2 次没有及时分边，结束后专门练了 10 次二过一。"
    ),
    packItem(
      "看 1 段比赛录像记 3 个跑位",
      "围绕「{task}」，边看边暂停记录前锋和边路球员的跑位路线。",
      "看了「{task}」：记下 3 个跑位要点——反越位前先回撤 2 步、边路套上时机、丢球后 3 秒内反抢，并画了 2 条路线。"
    ),
    packItem(
      "折返跑 4 组 + 核心训练 2 组",
      "完成「{task}」：折返跑组间休息 1 分钟，核心动作保持呼吸。",
      "做完「{task}」：折返跑 4 组分别用时 18.2 秒、18.6 秒、19.1 秒、19.5 秒；平板支撑第 3 组开始发抖，最后拉伸了 8 分钟。"
    ),
  ],
};

const PHOTOGRAPHY_PACK = {
  id: "photography",
  templateFocus: "skill",
  items: [
    packItem(
      "拍 15 张顺光/侧光/逆光照片",
      "围绕「{task}」找光线，先观察影子方向再按快门，每组只改一个参数。",
      "完成「{task}」：顺光 5 张曝光最稳，侧光有 2 张暗部太黑，逆光 5 张里 3 张过曝；回看后记下逆光要减 1 档曝光。"
    ),
    packItem(
      "分析 3 张人像样片的构图与曝光",
      "对照「{task}」，把光圈、快门、ISO 和人物位置写在笔记里，分析为什么这么拍。",
      "分析了「{task}」：把 3 张样片的光圈、快门、ISO 抄成对照表，看出 2 张用了 f/2.8 虚化背景，人物都在画面右侧三分线。"
    ),
    packItem(
      "同一场景拍 10 张不同构图并选片",
      "完成「{task}」：低角度、俯拍、留白和前景遮挡各试一遍，不急着删片。",
      "拍了「{task}」：前 4 张构图太满，第 7 张用窗框做前景、第 9 张留白最舒服；最后选出第 9 张，并写下 2 条构图改进点。"
    ),
    packItem(
      "整理 10 张旧照片并基础调色",
      "围绕「{task}」做筛选、裁切和基础调色，每张只动曝光、对比度和色温。",
      "整理了「{task}」：删掉 2 张糊片，给 8 张调了曝光和色温；其中 3 张人脸偏黄，把色温降了 200K 后自然多了，导出 6 张成片。"
    ),
    packItem(
      "读相机说明书 1 节：光圈与快门",
      "读完「{task}」后，用自己的话写下每个参数控制什么、什么时候该调整。",
      "读了「{task}」：记下光圈控制景深（f/2.8 虚化、f/8 清晰）、快门控制运动（1/250s 冻结动作）、ISO 控制亮度与噪点；标出 2 个之前用错的场景。"
    ),
    packItem(
      "外拍 30 分钟：1 组街角光影",
      "带着「{task}」出门，围绕同一处街角等光变化，拍到 8 张不同瞬间。",
      "完成「{task}」：等了 12 分钟光线落到墙面，一共拍了 26 张挑了 8 张；回看发现 3 张地平线歪了，裁正后留下 5 张。"
    ),
  ],
};

const FITNESS_PACK = {
  id: "fitness",
  templateFocus: "fitness",
  items: [
    packItem(
      "热身 8 分钟 + 深蹲 3 组",
      "按「{task}」完成训练：先做关节活动，再分组练深蹲，组间休息 60 秒。",
      "做完「{task}」：深蹲 3 组分别 12、12、10 次，第 3 组膝盖有点内扣；热身 8 分钟包括开合跳和高抬腿，最后拉伸了 5 分钟。"
    ),
    packItem(
      "俯卧撑 3 组 + 平板支撑 3 组",
      "完成「{task}」：俯卧撑注意身体成一条直线，平板支撑保持腹部收紧。",
      "完成「{task}」：俯卧撑前两组各 10 次、第 3 组做到 7 次；平板支撑 3 组分别 38 秒、35 秒、30 秒，第 2 组开始腰有点塌。"
    ),
    packItem(
      "慢跑 30 分钟（可说话配速）",
      "用「{task}」做有氧：前 5 分钟慢走热身，跑完走路放松 5 分钟。",
      "完成「{task}」：实际跑了 30 分 12 秒、约 4.2 公里，中途有 6 分钟配速偏快呼吸变急；跑完拉伸 8 分钟，小腿前侧有点紧。"
    ),
    packItem(
      "哑铃肩推 3 组 + 划船 3 组",
      "按「{task}」练上肢，先用轻重量找发力，再完成规定组数。",
      "做完「{task}」：肩推 3 组各 12 次，第 3 组左肩有点代偿；划船 3 组各 12 次，背部发酸比手臂明显，记下下次先降一点重量。"
    ),
    packItem(
      "全身拉伸 10 分钟",
      "完成「{task}」：每个拉伸动作保持 30 秒，配合缓慢呼吸。",
      "完成「{task}」：拉伸了大腿前侧、臀部、胸肩和颈部，各保持 30 秒；左右大腿前侧松紧差别明显，左侧更紧，明天准备多拉 1 组。"
    ),
    packItem(
      "核心训练 4 个动作各 2 组",
      "完成「{task}」：卷腹、死虫、侧支撑、臀桥各 2 组，组间休息 45 秒。",
      "做完「{task}」：卷腹 2 组各 15 次，死虫 2 组各 10 次，侧支撑左右各 25 秒，臀桥 2 组各 15 次；死虫时腰离开地面，下次要放慢。"
    ),
  ],
};

const BUSINESS_ENGLISH_PACK = {
  id: "business_english",
  templateFocus: "language",
  items: [
    packItem(
      "写 1 封 80 词英文会议确认邮件",
      "用「{task}」练商务邮件结构：主题、确认时间、议程和落款。",
      "写完「{task}」：正文 78 词，包含会议时间、议程和回复截止时间；自查时把口语化的 get back 改成 confirm，并补了正式落款。"
    ),
    packItem(
      "背 15 个商务英语高频词",
      "围绕「{task}」制成词卡，每个词放进一个职场例句，不只记中文意思。",
      "背了「{task}」：15 个词里 11 个能立即说出，4 个需要看提示（deadline、agenda、follow up、reschedule）；给其中 8 个词各写了 1 句邮件常用句。"
    ),
    packItem(
      "跟读 1 段 2 分钟英文会议对话",
      "用「{task}」练语音和节奏：先听一遍再逐句跟读，最后录一段回听。",
      "跟读了「{task}」：第一遍有 6 处跟不上，把其中 3 句长句拆开慢读 5 遍；录音回听时发现 2 个重音放错，已标在原文上。"
    ),
    packItem(
      "练 3 个商务电话沟通句型",
      "围绕「{task}」练确认时间、改期和跟进三个句型，每个说 2 遍，注意礼貌确认。",
      "练了「{task}」：确认时间、改期、跟进各说 2 遍；改期那句第二遍才用上 reschedule，最后把 3 个句型记进常用表达表。"
    ),
    packItem(
      "做 1 篇商务英语阅读整理 5 个表达",
      "读完「{task}」后，把不认识的商务搭配抄下来，并用中文写清使用场景。",
      "读完「{task}」：整理出 5 个表达（touch base、in the loop、at short notice、follow up、circle back），其中 2 个意思和字面不同，已标例句。"
    ),
    packItem(
      "模拟 1 分钟英文工作自我介绍",
      "按「{task}」准备 4 个关键词，脱稿录音 1 分钟，回听只改 1 个问题。",
      "完成「{task}」：录音 1 分 05 秒，包含职位、2 年经验和 1 个项目成果；回听发现中间停顿 2 次、有一句时态说错，第二遍明显顺了。"
    ),
  ],
};

const LANGUAGE_PACK = {
  id: "language",
  templateFocus: "language",
  items: [
    packItem(
      "背 20 个高频词并默写 1 遍",
      "把「{task}」分成 4 组记忆，遮住中文回想，最后默写核对。",
      "背了「{task}」：第一遍想起 14 个、漏 6 个；把漏掉的 6 个写成卡片再回想一遍，默写还对 17 个，错了 3 个拼写。"
    ),
    packItem(
      "跟读 5 句常用口语并录音",
      "围绕「{task}」先听示范再跟读，最后录一遍挑出 1 个最需要改的发音。",
      "跟读了「{task}」：5 句里有 2 句连读跟不上，单独慢练 5 遍；录音回听标出 1 个总发错的音，再跟读后顺了不少。"
    ),
    packItem(
      "练 1 分钟自我介绍说 2 遍",
      "用「{task}」准备 4 个关键词，先说一遍再脱稿说，卡住的地方记下来。",
      "练了「{task}」：第一遍卡了 2 次、用了 1 分 10 秒，第二遍补上漏掉的 1 个点并控制在 55 秒；把卡住的 3 个表达记成卡片。"
    ),
    packItem(
      "精听 10 分钟材料并听写 5 句",
      "围绕「{task}」先盲听抓大意，再逐句听写，最后对照原文订正。",
      "精听了「{task}」：盲听时抓到大意，逐句听写 5 句错了 4 处（连读 2 处、生词 2 处）；把错的句子跟读 2 遍并标出生词。"
    ),
    packItem(
      "写 3 句今天能用上的小对话",
      "用「{task}」把刚学的词和句型写成 3 句对话，读出来确认顺口。",
      "写了「{task}」：3 句对话共 42 词，其中 2 句是刚学的句型；读的时候发现 1 句太长，拆成两句后更自然。"
    ),
    packItem(
      "整理 10 个易混表达各造 1 句",
      "围绕「{task}」把意思相近但用法不同的表达写成对照表，每个造一个短句。",
      "整理了「{task}」：10 组里 4 组总是混用，给每组写了 1 个例句；对照后能分清其中 3 组，剩下 1 组标了明天再复习。"
    ),
  ],
};

const READING_PACK = {
  id: "reading",
  templateFocus: "reading",
  items: [
    packItem(
      "阅读 30 页并划出 3 句重点",
      "围绕「{task}」专注阅读，遇到有触动的句子就划线，不急着做笔记。",
      "读完「{task}」：30 页划了 3 句重点；合上书复述时记住了主线，但第 3 章的两个人物关系没讲顺，翻回去补读 4 页。"
    ),
    packItem(
      "读完 1 章并复述 3 个要点",
      "读完「{task}」先不翻书，用 3 句话把这一章的要点讲出来。",
      "完成「{task}」：能说出 3 个要点，其中第 2 点说得磕绊，回看原文发现漏了一个例子，补记在笔记边上。"
    ),
    packItem(
      "写 100 字读书笔记",
      "围绕「{task}」写下今天读到的一个观点和自己的想法，不硬凑字数。",
      "写了「{task}」：共 108 字，记下作者的一个观点和 1 个生活例子；检查时删掉 2 句重复的话，补了 1 个疑问句留给明天。"
    ),
    packItem(
      "回看昨天 10 页并补 1 条批注",
      "用「{task}」复习昨天内容，看到新想法就补在旁边，再接着往下读。",
      "回看了「{task}」：把昨天划的 3 句重新读了一遍，其中 1 句今天有了新理解，补了 1 条批注；发现的 1 个人名记混了，已核对原文。"
    ),
    packItem(
      "画 1 张人物/线索图标 5 个节点",
      "读完「{task}」后，把人物关系或故事线索画成小图，标出关键节点。",
      "画了「{task}」：标出 5 个节点，其中遗漏了 1 条人物关系线；翻书补上后整张图清楚了，还顺手写了 2 句总结。"
    ),
    packItem(
      "读 1 小节并讲给不懂的人听",
      "完成「{task}」：合上书，用最通俗的话讲给一个完全没读过的人听。",
      "读了「{task}」：第一遍讲的时候卡在 2 个概念上，回去查完后再讲第二遍，能举出 1 个例子；把没讲顺的 1 个概念记了下来。"
    ),
  ],
};

const CODING_PACK = {
  id: "coding",
  templateFocus: "coding",
  items: [
    packItem(
      "实现 1 个最小功能并跑 3 个用例",
      "围绕「{task}」先写最小可运行版本，再补上正常和异常用例。",
      "完成「{task}」：主流程跑通，3 个用例里 2 个一次通过；第 3 个空数组用例报错，排查后发现忘了判断长度为 0，补上后全部通过。"
    ),
    packItem(
      "定位并修复 1 个报错",
      "用「{task}」练习调试：先复现、再缩小范围、最后记录原因。",
      "修复「{task}」：用了 25 分钟，先复现报错再二分注释，最后定位到一处空值判断；修完补了 3 行验证，并把排查步骤记成 4 条笔记。"
    ),
    packItem(
      "整理 4 条踩坑笔记并复习语法点",
      "做完「{task}」，把今天遇到的坑写成短句，顺便复习一个常用语法点。",
      "整理了「{task}」：写了 4 条笔记（变量命名 1 条、边界条件 2 条、调试方法 1 条），复习了数组 map 用法并手写 1 个例子。"
    ),
    packItem(
      "读 1 段示例代码并画数据流",
      "阅读「{task}」，把数据流画成三步，标出不理解的地方。",
      "读完「{task}」：画出输入→处理→输出 3 步，理解了 80%；有 1 个异步回调没想通，标了问题明天查。"
    ),
    packItem(
      "给昨天代码补 2 个边界判断",
      "回看「{task}」昨天的代码，找出 2 处可能出错的边界情况补充处理。",
      "完成「{task}」：补了空输入和超长字符串 2 个边界判断，测试都通过；还发现 1 处能简化成更短的写法。"
    ),
    packItem(
      "画 1 张流程图并写明天第一步",
      "围绕「{task}」把接下来要实现的功能拆成三步，写下明天先写哪一部分。",
      "画完「{task}」：拆出 3 步并标出每步输入输出；发现第 2 步依赖第 1 步的数据格式，写下了明天先定义数据结构的待办。"
    ),
  ],
};

function detectByPackText(text) {
  const corpus = String(text || "");
  if (/(商务英语|商务英文|职场英语|外贸英语|business\s*english)/i.test(corpus)) return BUSINESS_ENGLISH_PACK;
  if (/(足球|颠球|传接球|射门|带球|盘带|停球|football|soccer)/i.test(corpus)) return FOOTBALL_PACK;
  if (/(摄影|拍照|相机|构图|光影|人像|后期|调色|照片|photo|photography)/i.test(corpus)) return PHOTOGRAPHY_PACK;
  if (/(健身|深蹲|俯卧撑|平板支撑|哑铃|增肌|减脂|核心训练|力量训练)/.test(corpus)) return FITNESS_PACK;
  if (/(高数|数学|微积分|代数|几何|函数|导数|概率)/.test(corpus)) return MATH_PACK;
  if (/(课业|学业|作业|语文|物理|化学|生物|历史|地理|政治|试卷|复习|错题|刷题|考试|考证|考公|考研|高考|中考|雅思|托福|四六级|教资|法考)/.test(corpus)) return ACADEMIC_PACK;
  if (/(读书|阅读|看书|读完|书单)/.test(corpus)) return READING_PACK;
  if (/(编程|代码|开发|算法|程序)/.test(corpus)) return CODING_PACK;
  if (/(音乐|钢琴|吉他|小提琴|尤克里里|架子鼓|古筝|笛子|二胡|口琴|唱歌|声乐|乐器)/.test(corpus)) return null;
  if (/(篮球|羽毛球|乒乓球|网球|排球|台球|棒球|高尔夫|飞盘|游泳|滑板|骑行|武术|拳击|跆拳道|攀岩|运动|球类)/.test(corpus)) return null;
  if (/(英语|英文|日语|韩语|法语|西语|西班牙语|口语|语言|单词|听力|跟读|发音|english|japanese|korean|french|spanish)/i.test(corpus)) return LANGUAGE_PACK;
  if (/(写作|作文|画画|绘画|手工|烹饪|厨艺|做菜|菜谱|烘焙|技能|设计)/.test(corpus)) return null;
  return null;
}

function sportNameFrom(corpus) {
  const match = String(corpus || "").match(/(足球|篮球|羽毛球|乒乓球|网球|排球|台球|棒球|高尔夫|飞盘|游泳|滑板|骑行|武术|拳击|跆拳道|攀岩)/);
  return match ? match[1] : "专项运动";
}

function musicInstrumentFrom(corpus) {
  const text = String(corpus || "");
  if (/钢琴|电子琴|键盘/.test(text)) return "钢琴";
  if (/吉他/.test(text)) return "吉他";
  if (/小提琴/.test(text)) return "小提琴";
  if (/尤克里里/.test(text)) return "尤克里里";
  if (/架子鼓/.test(text)) return "架子鼓";
  if (/古筝/.test(text)) return "古筝";
  if (/笛子/.test(text)) return "笛子";
  if (/二胡/.test(text)) return "二胡";
  if (/口琴/.test(text)) return "口琴";
  return "乐器";
}

function skillSubjectFrom(corpus) {
  const text = String(corpus || "");
  if (/写作|作文|写作/.test(text)) return "写作";
  if (/画画|绘画/.test(text)) return "绘画";
  if (/烹饪|厨艺|做菜|菜谱|烘焙/.test(text)) return "烹饪";
  if (/手工/.test(text)) return "手工";
  if (/设计/.test(text)) return "设计";
  return "技能";
}

function dynamicPackForText(text, focus) {
  const corpus = String(text || "");
  if (focus === "sports" || /(羽毛球|篮球|乒乓球|网球|排球|足球)/.test(corpus)) {
    const sport = sportNameFrom(corpus);
    return {
      id: "sports",
      templateFocus: "sports",
      items: [
        { task: `${sport}基本功 3 组 × 15 次` },
        { task: `${sport}动作慢练 10 遍` },
        { task: `和同伴${sport}对练 30 分钟` },
        { task: `看 1 段${sport}教学视频记 2 个要点` },
        { task: `${sport}体能：折返跑 4 组` },
        { task: `复盘 3 个${sport}动作并记要点` },
      ],
    };
  }
  if (focus === "music" || /(音乐|唱歌|声乐|乐器|钢琴|吉他)/.test(corpus)) {
    const instrument = musicInstrumentFrom(corpus);
    return {
      id: "music",
      templateFocus: "music",
      items: [
        { task: `${instrument}音阶练习 15 分钟` },
        { task: `${instrument}分段慢练 1 首曲子` },
        { task: `${instrument}最难 1 个小节慢练 5 遍` },
        { task: `录 1 遍${instrument}完整练习并回听` },
        { task: `看 1 段${instrument}示范记 2 个要点` },
        { task: `写下明天要练的${instrument}小节` },
      ],
    };
  }
  if (focus === "skill" || /(写作|画画|手工|烹饪|技能)/.test(corpus)) {
    const subject = skillSubjectFrom(corpus);
    return {
      id: "skill",
      templateFocus: "skill",
      items: [
        { task: `${subject}示范跟练 15 分钟` },
        { task: `${subject}独立完成 1 个小练习` },
        { task: `${subject}细节修改 1 遍` },
        { task: `看 1 段${subject}示范模仿 2 遍` },
        { task: `整理 1 页${subject}步骤笔记` },
        { task: `回看${subject}旧练习标 1 处进步` },
      ],
    };
  }
  return null;
}

function packForContent(text, focus) {
  return detectByPackText(text) || dynamicPackForText(text, focus) || ACADEMIC_PACK;
}

/** 判断自定义的一条内容是不是「大类」描述（如「足球」「摄影」「商务英语」「课业学习」）。 */
export function isBroadStudyContent(value) {
  const text = String(value || "").trim();
  if (!text || /\d/.test(text)) return false;
  if (/(背|复习|做|写|练|拍|听|看|完成|整理|跑|颠球|传接球|深蹲|俯卧撑|邮件|试卷|单词|页|题|组|分钟|小时)/.test(text)) return false;
  if (detectByPackText(text)) return true;
  const focus = focusOf({ title: text, task: text });
  return Boolean(dynamicPackForText(text, focus));
}

/** 把一条学习内容对应的具体任务池取出来（供测试与场景排期复用）。 */
export function studyContentPackFor(value, focus = "general") {
  const text = String(value || "");
  const pack = detectByPackText(text) || dynamicPackForText(text, focus) || ACADEMIC_PACK;
  return pack;
}

export function defaultStudyTaskFor(focus) {
  return DEFAULT_STUDY_TASKS[focus] || DEFAULT_STUDY_TASKS.general;
}

/** 用户今天的计划与「每天的小事」，用来一键同步成搭子的学习内容。 */
export function collectUserStudyContent({ state = {}, goal = {}, dateKey, today = dateKey } = {}) {
  const date = validDateKey(dateKey) || validDateKey(today) || "";
  const plan = sanitizeStudyPlan(state?.study_plan, date || today);
  const planItems = plan.tasks
    .filter((task) => task.date === date && !isGenericStudyTask(task.title))
    .map((task) => String(task.title).trim());
  const goalTask = String(goal?.task || "").trim();
  const goalItems = isGenericStudyTask(goalTask) ? [] : [goalTask];
  const items = sanitizeCustomStudyItems([...planItems, ...goalItems]);
  return {
    dateKey: date,
    items,
    source: planItems.length > 0 ? "plan" : goalItems.length > 0 ? "goal" : "",
  };
}

const CUSTOM_STUDY_DETAILS = [
  "按和你对齐的内容，先把「{task}」推进了一段：先看清今天要做到哪一步，再专注做了 25 分钟，中途卡住的地方先做了标记。",
  "接着做「{task}」：把刚才没顺的地方拆成两小步重新过了一遍，其中一处反复卡了 3 次，最后慢下来才顺下来。",
  "继续「{task}」：先合上资料回忆了一遍要点，能说出 4 个，剩下 1 个没想起来，翻回去核对后补在笔记边上。",
  "围绕「{task}」做了一轮小练习和复盘：挑出最容易错或最不顺的 3 处重新处理，记下每一步卡在哪里。",
  "把今天「{task}」的内容收了个尾：整理成一页短笔记，写下 2 个明天要先处理的问题，没有硬拖到很晚。",
];

// ---------- 搭子当天的实质学习记录 ----------
// 记录对照不是只报“完成了几段”，而是模拟搭子真实做完的具体内容：做了多少、错在哪里、怎么处理的。
const TASK_KIND_RECORD_POOLS = {
  vocab: [
    "围绕「{task}」记了 20 个词：遮住中文回想能说出 14 个，剩下 6 个里 3 个总混；把总混的写成 3 组小卡片。",
    "把「{task}」的新词分成 3 组过了一遍：第一组全对，第二组错 2 个，第三组错 3 个；错词重新抄写并读了两遍。",
    "用「{task}」的 15 个词各造了一个短句，其中 2 个搭配拿不准，查完例句后改过来，又把整句读顺了一遍。",
    "睡前快速回顾「{task}」的 30 个词：第一遍想起 22 个，把漏掉的 8 个过完后只剩 2 个没记住。",
    "把「{task}」里形近或近义的 10 组词整理成对照表，每组写了一个例句，重点标出 4 组最容易混的。",
  ],
  speaking: [
    "围绕「{task}」练了 3 个常见话题：每个话题先说 1 分钟并录音，第 2 个卡了 2 次；回听时把停顿最多的两句重新说顺了。",
    "跟读「{task}」的 6 句示范，其中 2 句连读跟不上；单独放慢练了 5 遍，又录了一遍回听，比第一遍顺了不少。",
    "用「{task}」准备了一段 1 分钟回答：先写 4 个关键词再脱稿说，第一次漏了 1 个点，第二遍补上后完整说完了。",
    "回听昨天「{task}」的录音，标出 3 处卡顿和 1 个总说错的音；今天把那三句慢练了 5 遍，再连起来说了一遍。",
    "对着题卡练「{task}」的临场回应：抽了 2 道题各说 45 秒，第二道明显更顺；把没接上的表达记成 3 条小卡片。",
  ],
  listening: [
    "精听「{task}」的一段 2 分钟材料：先盲听抓大意，再逐句听写，错了 4 处（连读 2 处、生词 2 处），最后跟读了一遍。",
    "听「{task}」的 5 道选择题：第一遍对 3 道，回放时把 2 道错题的关键句听清了，记下 3 个没反应过来的表达。",
    "泛听「{task}」15 分钟后挑了一段做听写，听不出的地方回放 3 遍，最后对照原文补全了 5 个空。",
    "把「{task}」里的 8 个连读、弱读句单独截出来反复听，跟读 3 遍后能跟上原速，还标了 2 个总听漏的音。",
    "听了一段和「{task}」相关的材料并做 1 分钟复述：记住了主线和 2 个例子，漏掉一个数字，回听时补上了。",
  ],
  writing: [
    "围绕「{task}」写了 2 段共 260 字：写完后删掉 3 处重复表达，补了 1 个例子，读起来比初稿顺。",
    "先列了「{task}」的 4 个写作要点，再写成 3 段；第二段论据有点空，回头补了一个具体场景。",
    "改「{task}」的旧段落：把 5 句长句拆短，换了 3 个更准确的动词，并补了 1 句过渡。",
    "用「{task}」练了一段开头和结尾，各写了 2 版；第二版更简洁，把最好的一句留了下来。",
    "对照范例改了「{task}」里的 2 个逻辑跳跃，补上「因为—所以」的连接，并把最后一段收得更明确。",
  ],
  exercise: [
    "做「{task}」的 12 道题，限时 20 分钟：对 9 道、错 3 道；错因是审题漏条件 1 道、概念不清 2 道，已记进错题本。",
    "重做「{task}」昨天错的 6 道题：独立做对 4 道，2 道看了半截解析才顺下来；把卡住的那一步重写了一遍。",
    "给「{task}」做了一次 15 题小测：选择错 2 道，主观题漏了 1 个得分点；对照答案后补了关键词。",
    "把「{task}」的错题按原因分类：概念不清 2 题、计算失误 2 题、审题问题 1 题；明天先重做最常犯的那一类。",
    "挑「{task}」里最典型的 5 道题慢慢做，做完不急着对答案，先自己检查了一遍，结果改出 1 道看错选项的题。",
  ],
};

const STUDY_RECORD_POOLS = {
  exam: [
    "围绕「{task}」做了 2 组限时练习：第一组 12 题错 2 题，第二组 8 题错 1 题；错题分别标了审题和概念问题，已订正。",
    "用 25 分钟背「{task}」的 18 个高频点，合书默写写对 13 个、漏 5 个；漏掉的又看了一遍，其中 2 个总混的抄成小卡片。",
    "重做「{task}」昨天错的 6 道题：独立做对 4 道，另外 2 道看了半截解析才顺下来；把卡住的一步用自己的话重写了一遍。",
    "给「{task}」做了一次 20 分钟小测：客观题错 2 道，主观题漏 1 个得分点；对照答案补了关键词，发现没先列要点。",
    "把「{task}」今天的错题按原因分了类：概念不清 2 题、计算失误 2 题、审题问题 1 题；明天先重做最常犯的一类。",
  ],
  reading: [
    "围绕「{task}」读了今天的 18 页，划了 3 句最想留下的；合上书复述时记住了主线，但中间一个概念没讲顺，又翻回去看了 2 页。",
    "围绕「{task}」读了一节，随手记下 4 个关键词；读完后用自己的话写成 3 句话，其中一句总想照抄原文，说明还没完全吃透。",
    "先回看了昨天「{task}」的 6 页，再接着读新的一节；发现昨天划的一句今天更有感觉，补了 1 条批注。",
    "把「{task}」里出现的人物或线索画成一张小图，标出 5 个节点；画到一半发现漏了一条线，翻书补上后清楚多了。",
    "推进「{task}」到最后 12 页时停下来问了 2 个问题，带着问题回读找到了 1 个答案，另一个记成明天继续想的点。",
  ],
  coding: [
    "把「{task}」拆成最小可运行版本，先让主流程跑通；中间卡在数据没对齐，加了 3 处打印后找到原因，又补了 2 个边界判断。",
    "调「{task}」里最烦的那个报错用了 40 分钟：先复现、再二分注释，最后定位到一处空值判断；修完顺手写了 3 行验证。",
    "给「{task}」加了 2 个正常用例和 1 个异常用例，其中一个用例暴露出之前没考虑的空数组情况，补了判断后全部通过。",
    "读了一段和「{task}」相关的示例代码，把处理流程画成输入→处理→输出三步；发现自己之前卡住的是中间状态没存下来。",
    "把今天写「{task}」踩过的坑整理成 4 条短笔记：变量命名 1 条、边界条件 2 条、调试方法 1 条，明天写之前先看一眼。",
  ],
  language: [
    "把「{task}」的 12 个新词或短语写进例句本，每个造了 1 句；其中有 3 个搭配不确定，查完后改了过来。",
    "围绕「{task}」做了 15 分钟朗读练习，录了一段回听，标出 2 个发音不稳的词并慢读 5 遍。",
    "用「{task}」的 4 个句型各说了一句自己的话，卡住 2 次，回看例句后重新说顺了。",
    "听写「{task}」里的 8 个句子，对了 6 句，错的地方是单复数和时态，已把错句抄下来。",
    "把「{task}」今天学的内容合上资料复述了 1 分钟，能说出 3 个要点，漏掉 1 个表达，回头补记在卡片上。",
  ],
  sports: [
    "热身 8 分钟后练「{task}」：基础动作做了 3 组，每组 15 次；第一组节奏乱，第三组能连续做完，中间歇了 1 分钟。",
    "约朋友对练「{task}」30 分钟，记了 3 个失分点：两次回球太高、一次脚步没跟上；最后 10 分钟专门练了低回球。",
    "看了一段「{task}」的教学视频，记下 2 个动作要点，对着镜子或空拍慢练了 12 分钟，发现转身时重心总提前移动。",
    "把今天练「{task}」最不顺的 3 个动作写下来，逐个慢练 10 次；其中 2 个顺了，剩下 1 个还是会抢节奏。",
    "做了一组和「{task}」相关的体能练习：折返跑 4 组、核心 2 组；最后一组明显累了，但动作没有变形。",
  ],
  music: [
    "先听了一遍「{task}」的示范，跟着打拍子过了 2 遍；最喜欢的那个段落记住了旋律走向，哼的时候还有 1 处进早了。",
    "把「{task}」拆成 2 段慢练，第一段 8 遍、第二段 6 遍；第 3 小节总抢拍，开节拍器单独练了 5 遍，最后能连着过一遍。",
    "对着谱子把「{task}」的音阶或基本音型练了 15 分钟，手指慢慢跟得上节奏，但换把时还是会停半拍。",
    "录了「{task}」的一段练习回听：节奏比昨天稳，第 5 小节有几个音偏轻；又针对那几个音慢练了 6 遍。",
    "把今天练「{task}」从头到尾合了一遍，中间停了 2 次；停下来时能马上找到是哪一小节不熟，记下来明天先练它。",
  ],
  fitness: [
    "热身 6 分钟后完成「{task}」的基础组数：动作做了 3 组，每组 12 次；最后一组腿有点抖，但姿势没塌。",
    "把「{task}」的动作放慢做了 2 组，每组 10 次；发现先收紧核心再发力，腰不会代偿。",
    "记下做完「{task}」后的身体感受：大腿前侧发酸、肩膀有点紧；拉伸了 8 分钟，肩膀松下来一些。",
    "回看「{task}」的动作要点，对着镜子练了 15 分钟，把自己容易塌腰的地方用便签贴在墙边提醒。",
    "做完「{task}」后认真拉伸 10 分钟，做了 3 个拉伸动作各保持 30 秒，呼吸慢下来后整个人松了不少。",
  ],
  skill: [
    "先完整看了一遍「{task}」的示范，再照着做了 1 次；第一个步骤卡了 3 遍，最后放慢速度完成了。",
    "不看示范独立完成「{task}」里的 2 个小步骤，其中 1 步做得还不顺，但作品完整收尾了。",
    "从「{task}」里挑了 1 个最想改的细节，反复调了 4 次；第 4 次比第一版顺眼很多，也把改动原因记了下来。",
    "把练「{task}」时最卡的那一下写下来，发现是起手方向不对；照着正确方向单独练了 6 遍，明显稳了。",
    "翻出前几天的练习和今天「{task}」放在一起看：步骤比一开始稳，下一步想把速度再提一点。",
  ],
  general: [
    "按顺序完成「{task}」：先把内容分成 3 块，前两块各做了 20 分钟，第 3 块做到一半卡在 1 个步骤上，写明原因留到明天。",
    "把「{task}」拆成 4 个小步骤，完成了前 3 步；其中第 2 步反复改了两遍才顺，第 4 步记下明天要先做的具体动作。",
    "围绕「{task}」做了 1 次 25 分钟专注练习：中间停下 1 次，整理出 4 条要点，还有 1 个地方没弄明白并标了问号。",
    "回看昨天「{task}」的记录，把第 2 步和第 4 步重新做了一遍；第 2 步这回一次顺了，第 4 步还差最后 1 小步，明天先补完。",
    "收尾时把今天「{task}」整理成 5 条笔记，并写下明天最先做的 2 件事：先复习今天的 3 个要点，再做 10 分钟练习。",
  ],
};

function recordPoolFor(focus, task) {
  const text = String(task || "");
  if (/(商务英语|商务英文|职场英语|外贸英语|英文邮件|商务邮件|会议|电话沟通)/.test(text)) {
    return BUSINESS_ENGLISH_PACK.items.map((item) => item.record);
  }
  if (/(足球|颠球|传接球|射门|带球|盘带|停球)/.test(text)) {
    return FOOTBALL_PACK.items.map((item) => item.record);
  }
  if (/(摄影|拍照|照片|相机|构图|光影|人像|调色|外拍)/.test(text)) {
    return PHOTOGRAPHY_PACK.items.map((item) => item.record);
  }
  if (/单词|词汇|背词|词根|词组|默写|背诵|背 \d/.test(text)) return TASK_KIND_RECORD_POOLS.vocab;
  if (/口语|跟读|朗读|发音|对话|说英语|说日语|自我介绍/.test(text)) return TASK_KIND_RECORD_POOLS.speaking;
  if (/听力|精听|泛听|听写/.test(text)) return TASK_KIND_RECORD_POOLS.listening;
  if (/作文|写作|论文|翻译|改文章/.test(text)) return TASK_KIND_RECORD_POOLS.writing;
  if (/刷题|错题|做题|练习题|模拟题|真题|试卷|考试|复习|数学|语文|物理|化学|生物|历史|地理|政治/.test(text)) {
    return TASK_KIND_RECORD_POOLS.exercise;
  }
  if (/阅读|读完|读书|看书/.test(text)) return STUDY_RECORD_POOLS.reading;
  if (/健身|深蹲|俯卧撑|平板支撑|哑铃|慢跑|拉伸|核心训练|跑步|瑜伽/.test(text)) return STUDY_RECORD_POOLS.fitness;
  if (/钢琴|吉他|乐器|音阶|小节|曲子/.test(text)) return STUDY_RECORD_POOLS.music;
  if (/羽毛球|篮球|乒乓球|网球|排球|基本功|对练|运动/.test(text)) return STUDY_RECORD_POOLS.sports;
  return STUDY_RECORD_POOLS[focus] || STUDY_RECORD_POOLS.general;
}

const PERSONA_OPENINGS = {
  gentle: (label) => `我先停下啦，刚才在「${label}」。你想说什么，我都在听。`,
  strict: (label) => `好，我先停一下。刚才在「${label}」，你说，我们一件一件来。`,
  buddy: (label) => `诶，你叫我？我刚还在「${label}」呢。来，说说看，咱俩一起想办法。`,
};

const PERSONA_LABELS = {
  gentle: "温柔陪伴",
  strict: "严格督学",
  buddy: "战友互卷",
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function hashText(text) {
  let hash = 2166136261;
  const source = String(text ?? "");
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function validDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
}

function dayOrdinal(dateKey) {
  const parsed = Date.parse(`${validDateKey(dateKey) || "2026-01-01"}T00:00:00Z`);
  return Number.isFinite(parsed) ? Math.floor(parsed / 86400000) : Math.floor(Date.now() / 86400000);
}

function shiftDateKey(dateKey, days) {
  const base = validDateKey(dateKey);
  if (!base) return "";
  const parsed = Date.parse(`${base}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return "";
  return new Date(parsed + days * 86400000).toISOString().slice(0, 10);
}

export function formatSceneClock(minutes) {
  const safe = clamp(Math.round(Number(minutes) || 0), 0, DAY_MINUTES);
  if (safe >= DAY_MINUTES) return "24:00";
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

/** 北京时间的“当天第几分钟”（中国无夏令时，直接用 UTC+8）。 */
export function shanghaiMinutesOfDay(date = new Date()) {
  const stamp = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(stamp.getTime())) return 0;
  return ((stamp.getUTCHours() * 60 + stamp.getUTCMinutes() + 8 * 60) % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;
}

export function periodOfDay(minutes) {
  const safe = clamp(Number(minutes) || 0, 0, DAY_MINUTES - 1);
  if (safe < 5 * 60 || safe >= 21 * 60) return "night";
  if (safe < 8 * 60) return "dawn";
  if (safe < 11 * 60) return "morning";
  if (safe < 14 * 60) return "noon";
  if (safe < 17 * 60) return "afternoon";
  if (safe < 19 * 60) return "dusk";
  return "evening";
}

export const SCENE_PERIOD_LABELS = {
  dawn: "清晨",
  morning: "上午",
  noon: "午后",
  afternoon: "下午",
  dusk: "傍晚",
  evening: "夜晚",
  night: "深夜",
};

function fillTemplate(text, goal) {
  return String(text || "")
    .replace(/\{task\}/g, shortText(goal?.task || "今天的小事", 30))
    .replace(/\{title\}/g, shortText(goal?.title || "我的学习目标", 24));
}

function placeForAnim(anim) {
  return PLACE_FOR_ANIM[anim] || "desk";
}

function roundToStep(value, step = 5) {
  return Math.round(value / step) * step;
}

/** 运动类目标用来选 3D 道具：羽毛球/网球/乒乓球→球拍，篮球→篮球，足球/排球等→足球，其他→体能训练。 */
export function sportPropFor(goal = {}) {
  const text = `${goal?.title || ""} ${goal?.task || ""}`;
  if (/羽毛球|网球|乒乓球|台球|棒球/.test(text)) return "badminton";
  if (/篮球/.test(text)) return "basketball";
  if (/足球|排球|高尔夫|飞盘/.test(text)) return "football";
  return "training";
}

/** 音乐类目标选乐器道具：钢琴/键盘→键盘，其余→吉他。 */
export function musicInstrumentFor(goal = {}) {
  const text = `${goal?.title || ""} ${goal?.task || ""}`;
  if (/钢琴|键盘|电子琴/.test(text)) return "keys";
  return "guitar";
}

/**
 * 搭子的一天：确定性地按 dateKey + 目标 + 人格排出一份 24 小时日程，
 * 包含 5 段学习/练习、1-2 件生活安排（社交/外出/开会/活动）、3 次放松与休息；
 * 学习内容与生活安排按天轮换、时长小幅浮动，同一天永远得到同一份日程。
 */
export function buildStudySceneDay({ goal = {}, persona = "gentle", dateKey, customStudy = [] } = {}) {
  const safeGoal = {
    title: String(goal?.title || "我的学习目标").trim() || "我的学习目标",
    task: String(goal?.task || "今天完成一小步").trim() || "今天完成一小步",
  };
  const date = validDateKey(dateKey) || "2026-01-01";
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  const ordinal = dayOrdinal(date);
  const customList = sanitizeCustomStudyItems(Array.isArray(customStudy) ? customStudy : customStudy?.items);
  const goalCorpus = [safeGoal.title, safeGoal.category, safeGoal.task].filter(Boolean).join(" ");
  const baseFocus = focusOf(customList.length > 0 ? { ...safeGoal, task: customList.join(" ") } : safeGoal);
  // 自定义内容里如果写的是「足球」「摄影」「商务英语」「课业学习」这类大类，
  // 会自动展开成当天的具体事项；已经写得足够具体的条目（如「背 50 个单词」）则原样排进节奏。
  const useConcreteCustom = customList.length > 0 && !customList.some(isBroadStudyContent);
  const contentSources = [];
  if (!useConcreteCustom) {
    if (customList.length > 0) {
      for (const item of customList) {
        if (isBroadStudyContent(item)) {
          contentSources.push(studyContentPackFor(item, focusOf({ ...safeGoal, task: item })));
        } else {
          contentSources.push({
            id: `custom_${contentSources.length}`,
            templateFocus: baseFocus,
            items: [{ task: item, custom: true }],
          });
        }
      }
    } else {
      contentSources.push(studyContentPackFor(goalCorpus, baseFocus));
    }
  }
  const primarySource = contentSources[0] || null;
  const focus = useConcreteCustom ? baseFocus : (primarySource?.templateFocus || baseFocus);
  const effectiveGoal = {
    ...safeGoal,
    task: isGenericStudyTask(safeGoal.task) ? defaultStudyTaskFor(focus) : safeGoal.task,
  };
  const rng = mulberry32(hashText(`${date}|${effectiveGoal.title}|${effectiveGoal.task}|${safePersona}|${customList.join("|")}|${contentSources.map((source) => source.id).join(",")}`));
  const studyPool = STUDY_TEMPLATES[focus] || STUDY_TEMPLATES.general;
  const studyRotate = ((ordinal % studyPool.length) + studyPool.length) % studyPool.length;
  const customRotate = customList.length > 0 ? ((ordinal % customList.length) + customList.length) % customList.length : 0;
  const leisureRotate = (((ordinal * 3) % LEISURE_TEMPLATES.length) + LEISURE_TEMPLATES.length) % LEISURE_TEMPLATES.length;
  const breakRotate = ((ordinal % OUTDOOR_BREAKS.length) + OUTDOOR_BREAKS.length) % OUTDOOR_BREAKS.length;
  const pickStudy = (offset) => studyPool[(studyRotate + offset) % studyPool.length];
  const pickLeisure = (offset) => LEISURE_TEMPLATES[(leisureRotate + offset) % LEISURE_TEMPLATES.length];

  const pickContentItem = (offset) => {
    if (contentSources.length === 0) return null;
    if (contentSources.length === 1) {
      const source = contentSources[0];
      const length = Math.max(1, source.items.length);
      const index = (((ordinal % length) + offset) % length + length) % length;
      return { source, item: source.items[index] };
    }
    const sourceIndex = ((offset % contentSources.length) + contentSources.length) % contentSources.length;
    const source = contentSources[sourceIndex];
    const length = Math.max(1, source.items.length);
    const rawIndex = ordinal + Math.floor(offset / contentSources.length);
    const index = ((rawIndex % length) + length) % length;
    return { source, item: source.items[index] };
  };

  const blocks = [];
  let cursor = 0;
  let lastScene = "room";

  const jitter = (base, spread) => roundToStep(base + (rng() * 2 - 1) * spread, 5);
  const addBlock = ({
    minutes,
    kind,
    label,
    detail,
    icon,
    anim,
    place,
    scene,
    prop = "",
    custom = false,
    task = "",
    recordDetail = "",
  }) => {
    const duration = Math.max(5, Math.round(minutes));
    const startMin = cursor;
    const endMin = clamp(startMin + duration, startMin + 5, DAY_MINUTES);
    if (endMin <= startMin) return null;
    const safeAnim = anim || "desk_write";
    const safeScene = scene || "room";
    const block = {
      id: `${date}_${blocks.length}`,
      dateKey: date,
      index: blocks.length,
      startMin,
      endMin,
      start: formatSceneClock(startMin),
      end: formatSceneClock(endMin),
      minutes: endMin - startMin,
      kind,
      label,
      detail,
      icon: icon || "write",
      anim: safeAnim,
      place: place || placeForAnim(safeAnim),
      scene: safeScene,
      prop,
      custom: Boolean(custom),
      task,
      recordDetail,
    };
    blocks.push(block);
    cursor = endMin;
    lastScene = safeScene;
    return block;
  };

  // 起床时间：严格型更早，温柔型稍晚一点，但每天也会有几到十几分钟的小浮动。
  const wakeBase = safePersona === "strict" ? 415 : safePersona === "buddy" ? 425 : 440;
  const wakeMin = clamp(jitter(wakeBase, 12), 390, 480);
  addBlock({
    minutes: wakeMin,
    kind: "rest",
    label: "休息时间",
    detail: "好好睡一觉，明天才有精神继续。",
    icon: "moon",
    anim: "nap",
    place: "sofa",
    scene: "room",
  });
  addBlock({
    minutes: 30,
    kind: "routine",
    label: "起床 · 拉开窗帘",
    detail: "把窗帘拉开，喝一杯温水，慢慢醒过来。",
    icon: "window",
    anim: "window",
    place: "window",
    scene: "room",
  });

  const addStudy = (offset, baseMinutes) => {
    const template = pickStudy(offset);
    const safeAnim = template.anim || "desk_write";
    const picked = useConcreteCustom ? null : pickContentItem(offset);
    const contentItem = picked?.item || null;
    const sourceId = String(picked?.source?.id || "");
    const customItem = useConcreteCustom
      ? customList[(customRotate + offset) % customList.length]
      : "";
    const itemTask = customItem || contentItem?.task || effectiveGoal.task;
    const isCustomItem = Boolean(customItem) || contentItem?.custom === true || sourceId.startsWith("custom_");
    const label = shortText(itemTask, 20);
    let detail = "";
    if (customItem) {
      detail = fillTemplate(CUSTOM_STUDY_DETAILS[(studyRotate + offset) % CUSTOM_STUDY_DETAILS.length], { ...effectiveGoal, task: customItem });
    } else if (contentItem?.detail) {
      detail = fillTemplate(contentItem.detail, { ...effectiveGoal, task: itemTask });
    } else if (isCustomItem) {
      detail = fillTemplate(CUSTOM_STUDY_DETAILS[(studyRotate + offset) % CUSTOM_STUDY_DETAILS.length], { ...effectiveGoal, task: itemTask });
    } else {
      detail = fillTemplate(template.detail, { ...effectiveGoal, task: itemTask });
    }
    let prop = "";
    const propSource = { title: effectiveGoal.title, task: `${goalCorpus} ${customList.join(" ")} ${itemTask} ${sourceId}` };
    if (safeAnim === "sports") prop = sportPropFor(propSource);
    else if (template.instrument || safeAnim === "music_practice") prop = musicInstrumentFor(propSource);
    let recordDetail = "";
    if (contentItem?.record) {
      recordDetail = fillTemplate(contentItem.record, { ...effectiveGoal, task: itemTask });
    } else {
      const recordPool = recordPoolFor(focus, itemTask);
      recordDetail = fillTemplate(
        recordPool[((ordinal + offset) % recordPool.length + recordPool.length) % recordPool.length],
        { ...effectiveGoal, task: itemTask }
      );
    }
    return addBlock({
      minutes: jitter(baseMinutes, 10),
      kind: "study",
      label,
      detail,
      icon: template.icon,
      anim: safeAnim,
      place: template.place || placeForAnim(safeAnim),
      scene: template.scene || "room",
      prop,
      custom: Boolean(customList.length > 0),
      task: itemTask,
      recordDetail,
    });
  };
  const addLeisure = (offset, baseMinutes, { short = false } = {}) => {
    const template = short && lastScene === "outdoor"
      ? OUTDOOR_BREAKS[(breakRotate + offset) % OUTDOOR_BREAKS.length]
      : pickLeisure(offset);
    return addBlock({
      minutes: jitter(baseMinutes, 8),
      kind: "leisure",
      label: template.label,
      detail: template.detail,
      icon: template.icon,
      anim: template.anim,
      place: template.place || placeForAnim(template.anim),
      scene: template.scene || "room",
    });
  };
  const addLife = (kind, template, baseMinutes) => addBlock({
    minutes: jitter(baseMinutes, 8),
    kind,
    label: template.label,
    detail: template.detail,
    icon: template.icon,
    anim: template.anim,
    place: template.place || placeForAnim(template.anim),
    scene: template.scene || "room",
  });

  addStudy(0, 100);
  addLeisure(0, 20, { short: true });
  addStudy(1, 100);
  addBlock({
    minutes: jitter(80, 10),
    kind: "rest",
    label: "午饭 · 小憩",
    detail: "吃了午饭，靠着闭眼休息了一会儿，让下午还有精神。",
    icon: "cup",
    anim: "nap",
    place: "sofa",
    scene: "room",
  });
  addStudy(2, 80);

  // 下午的生活安排：按天在社交 / 外出 / 开会 / 活动之间轮换。
  const lifeKindA = LIFE_KINDS[((ordinal % LIFE_KINDS.length) + LIFE_KINDS.length) % LIFE_KINDS.length];
  const lifePoolA = LIFE_TEMPLATES[lifeKindA];
  const lifeTemplateA = lifePoolA[(((Math.floor(ordinal / LIFE_KINDS.length) + Math.floor(rng() * 2)) % lifePoolA.length) + lifePoolA.length) % lifePoolA.length];
  addLife(lifeKindA, lifeTemplateA, 85);

  addLeisure(1, 40);
  addStudy(3, 80);
  addBlock({
    minutes: jitter(65, 10),
    kind: "rest",
    label: "晚饭 · 慢下来",
    detail: "放下手里的事去吃了晚饭，回来倒了杯水，慢慢收个尾。",
    icon: "cup",
    anim: "tea",
    place: "sofa",
    scene: "room",
  });

  // 晚上偶尔还有一场朋友小聚 / 兴趣分享（约六成的日子有）。
  const hasEveningLife = rng() < 0.62;
  if (hasEveningLife) {
    const eveningTemplate = EVENING_LIFE_TEMPLATES[((ordinal % EVENING_LIFE_TEMPLATES.length) + EVENING_LIFE_TEMPLATES.length) % EVENING_LIFE_TEMPLATES.length];
    addLife(eveningTemplate.kind, eveningTemplate, 60);
  }

  addStudy(4, 60);
  addLeisure(2, 40);
  addBlock({
    minutes: jitter(32, 6),
    kind: "routine",
    label: "洗漱 · 收尾",
    detail: "把桌面收干净，水杯洗好，今天的事就到这里。",
    icon: "stretch",
    anim: "stretch",
    place: "stretch",
    scene: "room",
  });

  // 剩下到 24:00 都是休息，避免任何时段出现空白。
  if (cursor < DAY_MINUTES) {
    addBlock({
      minutes: DAY_MINUTES - cursor,
      kind: "rest",
      label: "夜里休息",
      detail: "把灯调暗，今天到这里就很好，明天再继续。",
      icon: "moon",
      anim: "nap",
      place: "sofa",
      scene: "room",
    });
  }

  const studyBlocks = blocks.filter((block) => block.kind === "study");
  const leisureBlocks = blocks.filter((block) => block.kind === "leisure");
  const lifeBlocks = blocks.filter((block) => LIFE_KIND_SET.has(block.kind));
  const studyMinutes = studyBlocks.reduce((total, block) => total + block.minutes, 0);
  const tone = safePersona === "strict" ? "按计划" : safePersona === "buddy" ? "陪跑" : "慢慢";
  const planBits = [
    customList.length > 0
      ? `按你设定的内容排了 ${studyBlocks.length} 段学习`
      : `${studyBlocks.length} 段${tone}学习`,
  ];
  if (lifeBlocks.length > 0) planBits.push(`${lifeBlocks.length} 件生活安排`);
  planBits.push(`${leisureBlocks.length} 次放松`);

  return {
    dateKey: date,
    persona: safePersona,
    focus,
    goalTitle: effectiveGoal.title,
    goalTask: effectiveGoal.task,
    customStudy: customList.length > 0,
    customItems: customList,
    blocks,
    studyBlocks,
    leisureBlocks,
    lifeBlocks,
    lifeCount: lifeBlocks.length,
    studyMinutes,
    leisureCount: leisureBlocks.length,
    headline: `今天排了 ${planBits.join("、")}`,
    variant: `${ordinal}_${hashText(`${effectiveGoal.task}${safePersona}${customList.join("|")}`) % 97}`,
  };
}

/** 按北京时间分钟数找到搭子此刻在做什么，以及进度和下一段安排。 */
export function findSceneBlock(day, minutes) {
  const blocks = Array.isArray(day?.blocks) ? day.blocks : [];
  if (blocks.length === 0) return null;
  const safe = ((Math.floor(Number(minutes) || 0) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  let index = blocks.findIndex((block) => safe >= block.startMin && safe < block.endMin);
  if (index < 0) index = blocks.length - 1;
  const block = blocks[index];
  const elapsed = clamp(safe - block.startMin, 0, block.minutes);
  const remaining = Math.max(0, block.endMin - safe);
  return {
    index,
    block,
    nextBlock: blocks[(index + 1) % blocks.length] || null,
    progress: block.minutes > 0 ? elapsed / block.minutes : 0,
    elapsedMin: elapsed,
    remainingMin: remaining,
  };
}

/**
 * 搭子的当日记录：默认只统计已经完成的时段（今天），
 * 传 nowMinutes = null 时统计整天的记录（用于已过去的日期）。
 */
export function buildBuddyStudyRecord(day, { nowMinutes = null } = {}) {
  const blocks = Array.isArray(day?.blocks) ? day.blocks : [];
  const cutoff = nowMinutes == null
    ? DAY_MINUTES
    : clamp(Number(nowMinutes) || 0, 0, DAY_MINUTES);
  const completed = blocks.filter((block) => block.endMin <= cutoff);
  const studyDone = completed.filter((block) => block.kind === "study");
  const leisureDone = completed.filter((block) => block.kind === "leisure");
  const lifeDone = completed.filter((block) => LIFE_KIND_SET.has(block.kind));
  const studyMinutesDone = studyDone.reduce((total, block) => total + block.minutes, 0);
  const noteOf = (block) => ({
    id: block.id,
    kind: block.kind,
    task: block.task || "",
    custom: Boolean(block.custom),
    time: `${block.start}–${block.end}`,
    label: block.label,
    // 记录对照展示的是搭子真实做完的具体内容，而不是日程框架。
    detail: block.kind === "study" ? (block.recordDetail || block.detail) : block.detail,
    minutes: block.minutes,
    icon: block.icon,
  });
  const notes = studyDone.map(noteOf);
  const records = [...studyDone, ...lifeDone].sort((a, b) => a.startMin - b.startMin).map(noteOf);
  let summary = "还没开始今天的学习";
  if (studyDone.length > 0) {
    summary = `完成 ${studyDone.length} 段学习 · ${studyMinutesDone} 分钟${lifeDone.length > 0 ? ` · 生活 ${lifeDone.length} 件` : ""}`;
  } else if (lifeDone.length > 0) {
    summary = `生活 ${lifeDone.length} 件事 · 学习还没开始`;
  }
  return {
    dateKey: day?.dateKey || "",
    studyDone,
    leisureDone,
    lifeDone,
    studyCount: studyDone.length,
    studyMinutesDone,
    leisureCount: leisureDone.length,
    lifeCount: lifeDone.length,
    lifeLabels: lifeDone.map((block) => block.label),
    lifeSummary: lifeDone.length > 0
      ? lifeDone.map((block) => block.label).join("、")
      : "今天还没出门",
    leisureLabels: leisureDone.map((block) => block.label),
    notes,
    records,
    summary,
    leisureSummary: leisureDone.length > 0
      ? leisureDone.map((block) => block.label).join("、")
      : "还没到放松的时间",
  };
}

/** 用户当天的真实学习记录：打卡手记、对话记录、已处理的计划任务、番茄钟。 */
export function collectUserStudyDay({ state = {}, goal = {}, dateKey, today = dateKey } = {}) {
  const date = validDateKey(dateKey) || validDateKey(today) || "";
  const goalTitle = String(goal?.title || "").trim();
  const journal = (Array.isArray(state?.study_journal) ? state.study_journal : [])
    .filter((entry) => entry?.date === date && !["buddy", "assistant", "example"].includes(entry.source) && (!entry.goal || !goalTitle || entry.goal === goalTitle))
    .map((entry) => ({
      id: String(entry.id || `${entry.at || "entry"}_${entry.mode || "note"}`),
      mode: entry.mode || "记录",
      text: String(entry.text || (entry.photo_url ? "学习照片" : "学习记录")).slice(0, 200),
      at: entry.at || "",
      minutes: 0,
    }));
  const captures = (Array.isArray(state?.captures) ? state.captures : [])
    .filter((capture) => capture?.kind === "study_log" && capture?.day === date && !["buddy", "assistant", "example"].includes(capture.source))
    .map((capture) => ({
      id: `chat_${capture.id || capture.at || "capture"}`,
      mode: "对话",
      text: [capture.topic, capture.text].filter(Boolean).join(" · ").slice(0, 200) || "学习记录",
      at: capture.at || "",
      minutes: 0,
    }));
  const plan = sanitizeStudyPlan(state?.study_plan, date || today);
  const planEntries = plan.tasks
    .filter((task) => task.date === date && task.status !== "pending")
    .map((task) => ({
      id: `plan_${task.id}`,
      mode: "计划任务",
      completion: task.status,
      text: `${task.title}（${STUDY_PLAN_STATUS_LABELS[task.status] || "已完成"}）`.slice(0, 200),
      at: task.checkinAt || "",
      minutes: 0,
    }));
  const focusEntries = sanitizeFocusSessions(state?.study_focus_sessions)
    .filter((session) => session.date === date)
    .map((session) => ({
      id: `focus_${session.id || session.endedAt || "focus"}`,
      mode: "番茄钟",
      text: `专注 ${session.minutes} 分钟`,
      at: session.endedAt || "",
      minutes: Number(session.minutes) || 0,
    }));
  const items = [...new Map([...journal, ...captures, ...planEntries, ...focusEntries].map(item => [item.id, item])).values()]
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const focusMinutes = focusEntries.reduce((total, entry) => total + entry.minutes, 0);
  const doneTasks = items.filter(item => item.completion === "done").length;
  const partialTasks = plan.tasks.filter((task) => task.date === date && task.status === "partial").length;
  const summary = items.length > 0
    ? `留下 ${items.length} 条记录${focusMinutes > 0 ? ` · 专注 ${focusMinutes} 分钟` : ""}`
    : "这一天还没有留下记录";
  return {
    dateKey: date,
    items,
    count: items.length,
    focusMinutes,
    doneTasks,
    partialTasks,
    summary,
  };
}

/** 搭子记录 vs 用户记录：结合实际做完的内容，生成一段不指责、能一起往前走的话。 */
export function compareStudyDay({ day, buddyRecord, userDay, persona = "gentle" } = {}) {
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  const studyCount = Number(buddyRecord?.studyCount) || 0;
  const studyMinutes = Number(buddyRecord?.studyMinutesDone) || 0;
  const userCount = Number(userDay?.count) || 0;
  const lifeCount = Number(buddyRecord?.lifeCount) || 0;
  const lifeLabels = shortText((buddyRecord?.lifeLabels || []).join("、"), 20);
  const latestNote = [...(Array.isArray(buddyRecord?.notes) ? buddyRecord.notes : [])].reverse()[0] || null;
  const buddySnippet = latestNote
    ? shortText(`${latestNote.label}：${latestNote.detail}`, 96)
    : "";
  const latestUserItem = (Array.isArray(userDay?.items) ? userDay.items : []).find((item) => item?.text);
  const userSnippet = latestUserItem ? shortText(latestUserItem.text, 48) : "";
  const task = shortText(day?.studyBlocks?.[0]?.task || day?.customItems?.[0] || day?.goalTask || "今天的学习内容", 24);
  const mood = studyCount > 0 && userCount > 0
    ? "together"
    : studyCount > 0
      ? "waiting_user"
      : userCount > 0
        ? "waiting_buddy"
        : "starting";
  const buddyEvidence = buddySnippet
    ? `刚记下「${buddySnippet}」`
    : studyCount > 0
      ? `今天完成了 ${studyCount} 段、共 ${studyMinutes} 分钟`
      : "";
  const userEvidence = userCount > 0
    ? `你留下了 ${userCount} 条记录${userSnippet ? `，最近一条是“${userSnippet}”` : ""}`
    : "你今天还没记";
  const lines = {
    together: {
      gentle: `今天我学了 ${studyMinutes} 分钟，${buddyEvidence || `完成了 ${studyCount} 段`}；${userEvidence}。我们都在按自己的节奏往前走，这样就很好；明天先接着复习「${task}」。`,
      strict: `我完成了 ${studyCount} 段、共 ${studyMinutes} 分钟：${buddyEvidence}。${userEvidence}，节奏对上了；明天先把「${task}」再练 1 遍。`,
      buddy: `我今天学了 ${studyMinutes} 分钟，${buddyEvidence}；${userEvidence}——咱俩今天都往前拱了一步，明天比谁先把「${task}」做完？`,
    },
    waiting_user: {
      gentle: `${buddyEvidence || `我今天已经学完 ${studyCount} 段啦`}。你还没记也没关系，先喝口水歇一下；哪怕写一句今天学了什么或卡在哪里，我们就对上进度了。`,
      strict: `我这边完成了 ${studyCount} 段（${studyMinutes} 分钟）：${buddyEvidence || "按计划把今天的内容做完了"}。你今天的那一条还没落下，写一句也算数，从最小的一个动作开始。`,
      buddy: `我先跑了一段：${buddyEvidence || `今天学了 ${studyMinutes} 分钟`}。你今天还没记呢，来，写一句你学到的，咱俩把进度对上。`,
    },
    waiting_buddy: {
      gentle: `${userEvidence}，很踏实。我的学习时段还没结束，等会儿我也把今天做成的具体内容记下来，再和你对照。`,
      strict: `${userEvidence}。我今天的时段还没到，到点我会按计划把「${task}」做完，再和你对照。`,
      buddy: `你先冲了${userSnippet ? `（“${userSnippet}”）` : ""}！我还没到学习时段，等我这一轮结束，咱俩再对一下今天谁更扎实。`,
    },
    starting: {
      gentle: `新的一天才刚开始，我们都还没写下什么。我准备从「${task}」开始，你也可以先写下今天最想弄懂的一件事，晚点把各自的收获放到这里对照。`,
      strict: `今天还没开始记录。先从「${task}」最小的一步做起，晚点我们在这里核对。`,
      buddy: `今天还没开张呢，咱俩从「${task}」第一小步开始，谁先完成谁先说。`,
    },
  };
  const cheers = {
    gentle: "不赶，不停，一起慢慢变好。",
    strict: "把今天这一步走稳，明天继续。",
    buddy: "一起进步，一起加油，明天见。",
  };
  const lifeNote = lifeCount > 0
    ? safePersona === "gentle"
      ? `今天我也没只闷在屋里，${lifeLabels}都去做了。`
      : safePersona === "strict"
        ? `另外我完成了 ${lifeCount} 件生活安排：${lifeLabels}。`
        : `我还出门晃了晃：${lifeLabels}。`
    : "";
  return {
    dateKey: day?.dateKey || buddyRecord?.dateKey || userDay?.dateKey || "",
    mood,
    message: `${lines[mood][safePersona]}${lifeNote}`,
    cheer: cheers[safePersona],
    lifeNote,
    buddyHighlight: buddySnippet,
    userHighlight: userSnippet,
    buddySummary: buddyRecord?.summary || "还没开始今天的学习",
    userSummary: userDay?.summary || "这一天还没有留下记录",
  };
}

/** 学习场景「今日 · 一起成长」对照行：搭子内容与用户内容逐项对应。 */
export function buildStudyGrowthRows({ buddyRecord = null, userDay = null, dateKey = "", today = dateKey, nextDay = null } = {}) {
  const isToday = !dateKey || dateKey === today;
  const dayWord = isToday ? "今天" : "这一天";
  const records = Array.isArray(buddyRecord?.records) ? buddyRecord.records : [];
  const notes = Array.isArray(buddyRecord?.notes) ? buddyRecord.notes : [];
  const detailList = (records.length > 0 ? records : notes).slice(-4);
  const buddyActivity = detailList.length > 0
    ? detailList.map((note) => `${note.label}：${shortText(note.detail, 72)}`).join("；")
    : `${dayWord}${buddyRecord?.summary && !/还没开始/.test(buddyRecord.summary) ? buddyRecord.summary : "还没有学习记录"}`;
  const latestStudy = [...notes].reverse()[0] || null;
  const buddyLearned = latestStudy
    ? `在「${latestStudy.label}」里，我把最卡的 1 处又核对了一遍：${shortText(latestStudy.detail, 56)}`
    : `${dayWord}还没有完成学习记录，完成后再来对照。`;
  const nextTask = Array.isArray(nextDay?.studyBlocks) ? nextDay.studyBlocks[0]?.task : "";
  const buddyTomorrow = nextTask
    ? `明天先练「${nextTask}」，再把${dayWord}没顺的 1 处补上。`
    : "明天继续按节奏推进，把今天没弄明白的地方再确认一次。";
  const userItems = Array.isArray(userDay?.items) ? userDay.items : [];
  const userActivity = userItems.slice(0, 3)
    .map((item) => `${item.mode || "记录"}：${shortText(item.text || "学习记录", 48)}`)
    .join("；");
  return [
    {
      key: "activity",
      label: `${dayWord}做了什么`,
      buddy: buddyActivity,
      defaultUser: userActivity,
      placeholder: `写下你${dayWord}做了什么…`,
    },
    {
      key: "learned",
      label: "各自学到什么",
      buddy: buddyLearned,
      defaultUser: "",
      placeholder: "写下你的收获…",
    },
    {
      key: "tomorrow",
      label: "明天再做什么",
      buddy: buddyTomorrow,
      defaultUser: "",
      placeholder: "写下一个明天的方向…",
    },
  ];
}

export function recentSceneDateKeys(todayKey, count = 5) {
  const safeToday = validDateKey(todayKey);
  if (!safeToday) return [];
  const total = clamp(Math.round(Number(count) || 5), 1, 14);
  return Array.from({ length: total }, (_, index) => shiftDateKey(safeToday, -index));
}

export function sceneDateLabel(dateKey, todayKey) {
  if (!dateKey) return "";
  if (dateKey === todayKey) return "今天";
  if (dateKey === shiftDateKey(todayKey, -1)) return "昨天";
  const [, month, day] = dateKey.split("-");
  return `${Number(month)}月${Number(day)}日`;
}

/** 场景里搭子不说话时头顶的一句话，随人格与当前活动变化。 */
export function sceneBubbleLine({ block, persona = "gentle" } = {}) {
  if (!block) return "我在按自己的节奏慢慢来，也认真过好今天。";
  const label = block.label;
  if (block.kind === "study") {
    if (persona === "strict") return `正在「${label}」，这一段做完再停。`;
    if (persona === "buddy") return `「${label}」进行中，冲完这一段就去找你。`;
    return `我在「${label}」，不着急，一点点来。`;
  }
  if (block.kind === "social") {
    return persona === "buddy" ? `正和朋友「${label}」，聊完回来找你。` : `正在「${label}」，和朋友们待一会儿。`;
  }
  if (block.kind === "outing") {
    return persona === "strict" ? `出门办点事：${label}。` : `出门走走，「${label}」，顺便给自己换换脑子。`;
  }
  if (block.kind === "meeting") {
    return persona === "strict" ? `「${label}」中，把分工和进度对齐。` : `正在「${label}」，和大家把想法碰一碰。`;
  }
  if (block.kind === "activity") {
    return `参加「${label}」，换一种方式给自己充电。`;
  }
  if (block.kind === "leisure") {
    if (persona === "strict") return `${label}几分钟，休息也是计划的一部分。`;
    if (persona === "buddy") return `${label}中，充完电再继续。`;
    return `${label}，让脑子歇一小会儿。`;
  }
  if (block.kind === "routine") return `${label}，把状态慢慢调回来。`;
  return block.label === "休息时间" || block.label === "夜里休息"
    ? "灯调暗了，我先休息一会儿。"
    : `${label}，慢下来也是在往前走。`;
}

export function sceneOpeningLine({ persona = "gentle", block } = {}) {
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  return PERSONA_OPENINGS[safePersona](block?.label || "整理今天的笔记");
}

/** 按当前学习任务判断更具体的方法类型（口语/背词/听力/写作/做题/阅读），避免只按大目标给泛泛建议。 */
function taskKindOf(focus, task) {
  const text = String(task || "");
  if (/单词|词汇|背词|词根|词组/.test(text)) return "vocab";
  if (/口语|跟读|朗读|发音|对话|说英语|说日语/.test(text)) return "speaking";
  if (/听力|精听|泛听|听写/.test(text)) return "listening";
  if (/作文|写作|论文|翻译|改文章/.test(text)) return "writing";
  if (/刷题|错题|做题|练习题|模拟题|真题/.test(text)) return "exercise";
  if (/阅读|读完|读书|看书/.test(text)) return "reading";
  return focus;
}

function methodGuidance(kind, task, persona) {
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  const lead = safePersona === "strict"
    ? "方法比硬撑时长更重要："
    : safePersona === "buddy"
      ? "来，咱用一个顺手的办法："
      : "可以试试这个小方法：";
  const t = shortText(task, 24);
  if (kind === "vocab") return `${lead}用「回想 + 例句」背词：先遮住中文过一遍「${t}」的 20 个词，筛出没记住的 5-8 个，每个造一个短句或搭配；睡前和第二天早上各回想一次，比反复抄写更牢。`;
  if (kind === "speaking") return `${lead}别一上来就背整段，用「关键词 + 录音回听」：先用 3-4 个关键词准备「${t}」，脱稿说 1 分钟并录音，回听只挑一个最卡的地方（停顿、发音或句型）改，再说第二遍。`;
  if (kind === "listening") return `${lead}用「盲听抓大意 → 逐句精听 → 跟读」：先完整听一遍「${t}」，再挑 1 分钟逐句听写，把没听出的连读或生词标出来，最后跟读 2 遍。`;
  if (kind === "writing") return `${lead}先列 3-4 个要点再动笔写「${t}」，写完只做一轮检查：删重复、把长句拆短、补一句过渡；再试用费曼学习法讲一遍你的论点，讲不顺的地方补上例子。`;
  if (kind === "exercise" || kind === "exam") return `${lead}别急着刷更多题，用「限时做题 + 错题归因」：挑「${t}」里最典型的 5-10 题限时做，错题别抄整题，只写错因和第几步卡住，隔天再做一遍同类题；最后用费曼学习法，把今天最核心的一个考点讲给完全不懂的人听，讲不顺就回去补。`;
  if (kind === "reading") return `${lead}读「${t}」时别急着翻下一页：读完一小节就合上书，用 1 分钟讲给自己听，讲不顺的地方再回去看；再用费曼学习法把这一节讲给一个完全不懂的人听，卡壳处回去重读。`;
  if (kind === "coding") return `${lead}写「${t}」先做最小可运行版本，把输入、处理、输出写清楚；卡住超过 10 分钟就把「预期—实际—报错」写下来，再二分注释定位。最后补一个边界用例，再用费曼学习法把这段逻辑讲一遍。`;
  if (kind === "sports") return `${lead}练「${t}」先把动作放慢：热身 5 分钟，挑一个最不顺的动作慢练 10 次，照镜子或录一段看重心；最后做 2 组完整动作。今天不追强度，先把一个动作稳住。`;
  if (kind === "music") return `${lead}练「${t}」用「分段慢练 + 录音回听」：把最难的小节拆成两句，开节拍器放慢练 5 遍，再录一遍回听，只找一个最影响流畅的点改；最后从头连一遍。`;
  if (kind === "fitness") return `${lead}做「${t}」先把动作标准放第一位：热身 5 分钟，做 2-3 组基础动作，每组留 2 次余力；做完记一下哪里发酸、哪里代偿，最后拉伸 5 分钟。`;
  if (kind === "skill") return `${lead}练「${t}」先看一遍示范，再拆成一个小步骤独立做；做完别急着重来，只挑一个最想改的细节调 2 遍，再用费曼学习法把步骤讲一遍，讲不清的地方就是下次重点。`;
  return `${lead}把「${t}」拆成 5 分钟能开始的一小步，先做再调整；做完用费曼学习法，合上资料把它讲给一个完全不懂的人听，讲不顺的地方就是还没掌握的，再回去补一遍。`;
}

function tinyStartStep(kind, task) {
  const t = shortText(task, 22);
  if (kind === "vocab") return `先遮住中文回想「${t}」里的 5 个词`;
  if (kind === "speaking") return `先用 2 个关键词说 30 秒「${t}」`;
  if (kind === "listening") return `先盲听 1 分钟「${t}」抓大意`;
  if (kind === "writing") return `先列「${t}」的 3 个要点`;
  if (kind === "exercise" || kind === "exam") return `先做「${t}」里最典型的 2 道题`;
  if (kind === "reading") return `先读「${t}」的一小节`;
  if (kind === "coding") return `先写下「${t}」的输入和第一步`;
  if (kind === "sports" || kind === "fitness") return `先热身 3 分钟再做一个基础动作`;
  if (kind === "music") return `先把「${t}」最难的小节慢练 3 遍`;
  return `先做「${t}」里最小的 5 分钟`;
}

/** 给后端对话模型的场景上下文：让它知道搭子刚刚在做什么、双方今天各自做了什么、接下来还有什么安排。 */
export function sceneChatContext({
  buddyName = "学习搭子",
  goal = {},
  persona = "gentle",
  block = null,
  day = null,
  buddyRecord = null,
  userDay = null,
} = {}) {
  const userItems = Array.isArray(userDay?.items)
    ? userDay.items.slice(0, 4).map((item) => `${item.mode}：${item.text}`).join("；")
    : "";
  const buddyNotes = Array.isArray(buddyRecord?.records)
    ? buddyRecord.records.slice(-5).map((note) => `${note.time} ${note.label}（${note.detail}）`).join("；")
    : "";
  const upcoming = Array.isArray(day?.blocks)
    ? day.blocks
        .filter((item) => block && item.startMin >= block.endMin && ["study", "social", "outing", "meeting", "activity", "leisure"].includes(item.kind))
        .slice(0, 3)
        .map((item) => `${item.start} ${item.label}`)
        .join("；")
    : "";
  const bits = [
    `今天是 ${day?.dateKey || ""}。`,
    `${buddyName}正在按今天的日程活动；用户现在叫住了你，你已经停下手里的事，专门面向用户回应。`,
    `共同学习目标：${goal?.title || day?.goalTitle || "未设置"}；今天的学习内容：${day?.goalTask || goal?.task || "未设置"}。`,
    day?.customItems?.length
      ? `用户给今天设定的共同学习内容：${day.customItems.join("、")}；你今天的 5 段学习就是围绕这些内容展开的。`
      : null,
    block ? `你刚才在做：${block.start}–${block.end}「${block.label}」——${block.detail}` : null,
    "对话要求：你就是正在自习、刚停下手里的学习来陪用户聊天的学习搭子，语气自然、真诚、有来有往，不要列清单、不要说教或客服腔。按用户这句话选择回应方式：①情绪低落、焦虑或学不进去时，先具体共情、帮 TA 松一口气（允许停两分钟、喝口水、慢慢呼吸），再给一个马上能做的小动作；②问学习方法或效率时，结合当前任务给 1 个真正好用的方法，例如费曼学习法（合上资料，用自己的话讲给一个完全不懂的人听，卡住的地方再回去补）、合书回忆、错题归因、间隔回看、拆小步骤、限时练习等，讲清楚怎么做；③问学习内容、题目或概念时，认真答疑，用通俗例子讲明白，再邀请用户反过来讲一遍；④问计划进度或闲聊时，结合你今天真实做到的具体内容自然分享、鼓励用户，也可以聊你的朋友、运动、音乐、练琴等日常。回复 2-4 句、口语化、有温度，结合双方今天真实做到的具体内容，让用户感到你们在一起进步、一起加油；不要空泛喊加油，也不要编造自己没做过的事。",
    `你今天已经完成的记录：${buddyRecord?.summary || "还没开始"}${buddyNotes ? `；具体做到了：${buddyNotes}` : ""}。`,
    `你今天放松过的片段：${buddyRecord?.leisureSummary || "还没有"}。`,
    upcoming ? `你接下来的安排：${upcoming}。` : null,
    `用户今天的学习记录：${userDay?.count ? `${userDay.summary}；${userItems}` : "还没有记录"}。`,
    `你的人格是「${PERSONA_LABELS[persona] || PERSONA_LABELS.gentle}」。`,
  ];
  return bits.filter(Boolean).join("");
}

/** 场景里的几个快问快答：常见的几句直接在本地回应，不用等模型。 */
export const SCENE_QUICK_PROMPTS = [
  { label: "你在做什么？", text: "你现在在做什么呀？" },
  { label: "待会去哪？", text: "你今天接下来还有什么安排呀？" },
  { label: "今天学到哪了", text: "你今天学到哪了？和我对对进度吧。" },
  { label: "怎么学更有效", text: "怎么学更有效？给我一点方法建议吧。" },
  { label: "费曼学习法", text: "费曼学习法怎么用？结合我今天的内容教教我。" },
  { label: "有点学不进去", text: "我有点学不进去，想和你说说话。" },
  { label: "一起加油", text: "我们都要加油，一起往前走！" },
];

export function localSceneReply({
  text = "",
  goal = {},
  persona = "gentle",
  block = null,
  day = null,
  buddyRecord = null,
  userDay = null,
} = {}) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  const customItems = Array.isArray(day?.customItems) ? day.customItems : [];
  const baseFocus = focusOf(goal && typeof goal === "object" ? goal : {});
  const fallbackTask = day?.goalTask
    || (isGenericStudyTask(goal?.task) ? defaultStudyTaskFor(baseFocus) : goal?.task)
    || "今天的学习内容";
  const task = shortText(block?.task || customItems[0] || fallbackTask, 24);
  const focus = focusOf({ ...goal, task });
  const kind = taskKindOf(focus, task);
  const latestBuddyNote = [...(Array.isArray(buddyRecord?.notes) ? buddyRecord.notes : [])].reverse()[0] || null;
  const latestUserItem = (Array.isArray(userDay?.items) ? userDay.items : []).find((item) => item?.text);

  if (/(待会|接下来|一会儿|后面.*安排|有什么安排|去哪|几点.*(去|做))/.test(raw)) {
    const upcoming = (Array.isArray(day?.blocks) ? day.blocks : [])
      .filter((item) => block && item.startMin >= block.endMin)
      .filter((item) => ["study", "social", "outing", "meeting", "activity", "leisure"].includes(item.kind))
      .slice(0, 2);
    if (upcoming.length > 0) {
      const plans = upcoming.map((item) => `${item.start} ${item.label}`).join("，然后 ");
      return `接下来我打算：${plans}。${safePersona === "buddy" ? "你要是想聊，随时叫住我。" : "你要是想聊，我叫停一下就行。"}`;
    }
    return "今天剩下的时间我打算收拾收拾、早点休息，明天再继续。";
  }
  if (/(在干|在做|忙什么|在做什么|在学什么|学什么|干嘛呢)/.test(raw)) {
    if (!block) return "我在按今天的日程慢慢来呢。";
    return `我刚在「${block.label}」（${block.start}–${block.end}），${block.detail}听到你叫我，就先停下来啦。`;
  }
  if (/费曼/.test(raw)) {
    return `费曼学习法很简单：挑「${task}」里今天最核心的一个点，合上资料，假装讲给一个完全不懂的人听；卡住或说不清的地方标出来，回去查明白，再用更通俗的话讲第二遍。能讲清楚、能举出例子，才算真的掌握。今天可以先试着讲 1 分钟给我听，我帮你听哪里卡住了。`;
  }
  if (/(学不进|不想学|焦虑|好累|累了|烦|压力|坚持不下去|没动力|好难|太难|崩溃|想放弃|静不下心)/.test(raw)) {
    const relax = "先停两分钟，喝口水、慢慢呼几口气，或者站起来伸个懒腰，让脑子缓一缓。";
    const tiny = tinyStartStep(kind, task);
    if (safePersona === "strict") {
      return `先别急着否定今天，累和烦都是正常信号，不是偷懒。${relax}然后把目标缩小：${tiny}，只做 5 分钟就停；做完先合上资料回想刚才的 1 个点，再告诉我感觉怎么样。`;
    }
    if (safePersona === "buddy") {
      return `我也有卡住、想摆烂的时候，先别跟自己较劲。${relax}然后咱只做最小的一步：${tiny}，定个 5 分钟计时器，做到就算赢；做完咱一起把刚才那个点讲一遍，我陪你一起。`;
    }
    return `先别急着逼自己，学不进去的时候硬扛只会更累。${relax}今天不用把「${task}」一次做完，先只做最小的一步：${tiny}，做完就很好；做完先合上书，把刚学到的一个点讲给我听，我在这儿陪你慢慢来。`;
  }
  if (/(怎么学|怎么复习|怎么记|记不住|方法|学习法|费曼|技巧|效率|怎么背|怎么练|怎么提分|重点|规划|怎么安排)/.test(raw)) {
    const opener = safePersona === "strict" ? "好，先别急着加量。" : safePersona === "buddy" ? "我在呢，咱别硬啃。" : "我在呢，慢慢来。";
    return `${opener}${methodGuidance(kind, task, safePersona)}今天先把这一小步做完就算数，不用一下子全做到。`;
  }
  if (/(加油|共勉|一起努力|一起往前|冲鸭|冲呀)/.test(raw)) {
    if (safePersona === "strict") {
      return `好，一起把今天这一步走稳。你的「${task}」做了多少？先完成最小的一段，做完和我说一声。`;
    }
    if (safePersona === "buddy") {
      return `收到！咱俩一起加油——我这边已经完成 ${buddyRecord?.studyCount || 0} 段了，你写下一条，我们就对上进度；我先继续下一小段。`;
    }
    return `嗯，一起加油。不用一下子做很多，今天把「${task}」往前挪一点点，就已经很好了；你写下一条记录，我们就对上今天的进度。`;
  }
  if (/(进度|对照|记录|学到哪|今天学|做什么了|做了什么)/.test(raw)) {
    const lifeBit = buddyRecord?.lifeCount
      ? `，还去做了 ${shortText(buddyRecord.lifeSummary, 20)}`
      : "";
    const studyCount = Number(buddyRecord?.studyCount) || 0;
    const studyMinutes = Number(buddyRecord?.studyMinutesDone) || 0;
    const buddyLine = latestBuddyNote
      ? `我今天「${latestBuddyNote.label}」时，${shortText(latestBuddyNote.detail, 70)}（完成 ${studyCount} 段、${studyMinutes} 分钟${lifeBit}）`
      : studyCount
        ? `我今天完成了 ${studyCount} 段、${studyMinutes} 分钟${lifeBit}`
        : "我今天还没开始学习时段";
    const userLine = userDay?.count
      ? `你已经留下了 ${userDay.count} 条记录${latestUserItem?.text ? `，最近一条是“${shortText(latestUserItem.text, 36)}”` : ""}`
      : "你今天还没记，写一句就能对上";
    const tail = safePersona === "buddy"
      ? "你写的这条挺实在，咱俩继续保持，明天谁先开始？"
      : `我们都在往前走；把「${task}」里还没顺的 1 个点记下来，明天可以先处理它。`;
    return `${buddyLine}；${userLine}。${tail}`;
  }
  if (/^(你好|在吗|嗨|hi|hello|嗨喽)/i.test(raw)) {
    return `我在呢，刚停下手里的「${block?.label || "学习"}」。想聊聊今天的状态，还是说说学到了哪儿？`;
  }
  return null;
}
