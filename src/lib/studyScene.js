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
    roomTpl("独立完成一小步", "write", "desk_write", "这次不看示范，自己独立完成了「{task}」里的一小步，停在一个不完美但完成的作品上。"),
    roomTpl("改一个小细节", "write", "desk_write", "从「{task}」里挑了一个最想改的细节，慢慢调到自己满意为止。"),
    roomTpl("记下卡住的地方", "think", "desk_think", "把练「{task}」时最卡的那一下写了下来，发现是起手的方向不对。"),
    roomTpl("回看之前的练习", "review", "desk_think", "翻出前几天的练习和今天「{task}」放在一起看，确实比一开始顺了一点。"),
  ],
  general: [
    roomTpl("完成今天的一小步", "write", "desk_write", "照着约定把「{task}」认真做了一遍，记下最卡的一步，没有追求一次做好。"),
    roomTpl("把最难的一处拆小", "think", "desk_think", "把「{task}」里最难的一处拆成了更小的两步，先只做第一步。"),
    roomTpl("整理今天的笔记", "write", "desk_write", "把「{task}」里新学到的东西写成几条短笔记，方便明天回看。"),
    roomTpl("回看昨天的记录", "book", "desk_read", "先翻回昨天留下的记录，再接着今天「{task}」往下推进。"),
    roomTpl("写下明天的第一步", "review", "desk_think", "收尾时写下了明天「{task}」的第一个动作，让它小到马上就能开始。"),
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
export function buildStudySceneDay({ goal = {}, persona = "gentle", dateKey } = {}) {
  const safeGoal = {
    title: String(goal?.title || "我的学习目标").trim() || "我的学习目标",
    task: String(goal?.task || "今天完成一小步").trim() || "今天完成一小步",
  };
  const date = validDateKey(dateKey) || "2026-01-01";
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  const ordinal = dayOrdinal(date);
  const rng = mulberry32(hashText(`${date}|${safeGoal.title}|${safeGoal.task}|${safePersona}`));
  const focus = focusOf(safeGoal);
  const studyPool = STUDY_TEMPLATES[focus] || STUDY_TEMPLATES.general;
  const studyRotate = ((ordinal % studyPool.length) + studyPool.length) % studyPool.length;
  const leisureRotate = (((ordinal * 3) % LEISURE_TEMPLATES.length) + LEISURE_TEMPLATES.length) % LEISURE_TEMPLATES.length;
  const breakRotate = ((ordinal % OUTDOOR_BREAKS.length) + OUTDOOR_BREAKS.length) % OUTDOOR_BREAKS.length;
  const pickStudy = (offset) => studyPool[(studyRotate + offset) % studyPool.length];
  const pickLeisure = (offset) => LEISURE_TEMPLATES[(leisureRotate + offset) % LEISURE_TEMPLATES.length];

  const blocks = [];
  let cursor = 0;
  let lastScene = "room";

  const jitter = (base, spread) => roundToStep(base + (rng() * 2 - 1) * spread, 5);
  const addBlock = ({ minutes, kind, label, detail, icon, anim, place, scene, prop = "" }) => {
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
    let prop = "";
    if (safeAnim === "sports") prop = sportPropFor(safeGoal);
    else if (template.instrument || safeAnim === "music_practice") prop = musicInstrumentFor(safeGoal);
    return addBlock({
      minutes: jitter(baseMinutes, 10),
      kind: "study",
      label: template.label,
      detail: fillTemplate(template.detail, safeGoal),
      icon: template.icon,
      anim: safeAnim,
      place: template.place || placeForAnim(safeAnim),
      scene: template.scene || "room",
      prop,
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
  const planBits = [`${studyBlocks.length} 段${tone}学习`];
  if (lifeBlocks.length > 0) planBits.push(`${lifeBlocks.length} 件生活安排`);
  planBits.push(`${leisureBlocks.length} 次放松`);

  return {
    dateKey: date,
    persona: safePersona,
    focus,
    goalTitle: safeGoal.title,
    goalTask: safeGoal.task,
    blocks,
    studyBlocks,
    leisureBlocks,
    lifeBlocks,
    lifeCount: lifeBlocks.length,
    studyMinutes,
    leisureCount: leisureBlocks.length,
    headline: `今天排了 ${planBits.join("、")}`,
    variant: `${ordinal}_${hashText(`${safeGoal.task}${safePersona}`) % 97}`,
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
    time: `${block.start}–${block.end}`,
    label: block.label,
    detail: block.detail,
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
    .filter((entry) => entry?.date === date && (!entry.goal || !goalTitle || entry.goal === goalTitle))
    .map((entry) => ({
      id: String(entry.id || `${entry.at || "entry"}_${entry.mode || "note"}`),
      mode: entry.mode || "记录",
      text: String(entry.text || (entry.photo_url ? "学习照片" : "学习记录")).slice(0, 200),
      at: entry.at || "",
      minutes: 0,
    }));
  const captures = (Array.isArray(state?.captures) ? state.captures : [])
    .filter((capture) => capture?.kind === "study_log" && capture?.day === date)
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
  const items = [...journal, ...captures, ...planEntries, ...focusEntries]
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const focusMinutes = focusEntries.reduce((total, entry) => total + entry.minutes, 0);
  const doneTasks = plan.tasks.filter((task) => task.date === date && task.status === "done").length;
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

/** 搭子记录 vs 用户记录：生成一段不指责、能一起往前走的话（也会提到搭子的生活安排）。 */
export function compareStudyDay({ day, buddyRecord, userDay, persona = "gentle" } = {}) {
  const safePersona = PERSONA_OPENINGS[persona] ? persona : "gentle";
  const studyCount = Number(buddyRecord?.studyCount) || 0;
  const studyMinutes = Number(buddyRecord?.studyMinutesDone) || 0;
  const userCount = Number(userDay?.count) || 0;
  const lifeCount = Number(buddyRecord?.lifeCount) || 0;
  const lifeLabels = shortText((buddyRecord?.lifeLabels || []).join("、"), 20);
  const mood = studyCount > 0 && userCount > 0
    ? "together"
    : studyCount > 0
      ? "waiting_user"
      : userCount > 0
        ? "waiting_buddy"
        : "starting";
  const lines = {
    together: {
      gentle: `今天我按自己的节奏学了 ${studyMinutes} 分钟，你也留下了 ${userCount} 条记录。我们都在慢慢往前走，这样就很好。`,
      strict: `我完成了 ${studyCount} 段、共 ${studyMinutes} 分钟；你留下了 ${userCount} 条记录。节奏对上了，明天继续把最卡的一处拿下。`,
      buddy: `我今天学了 ${studyMinutes} 分钟，你也记下了 ${userCount} 条——咱俩今天都往前拱了一步，明天谁先开始？`,
    },
    waiting_user: {
      gentle: `我今天已经学完 ${studyCount} 段啦，你还没记也没关系。等你写下一条，我们就对上今天的进度。`,
      strict: `我这边完成了 ${studyCount} 段（${studyMinutes} 分钟）。你今天的那一条还没落下，哪怕只写一句也算数。`,
      buddy: `我先跑了一段，你今天还没记呢。来，写一句你学到的，咱俩把进度对上。`,
    },
    waiting_buddy: {
      gentle: `你今天已经留下了 ${userCount} 条记录，很踏实。我的学习时段还没结束，等会儿我也把今天的收获写下来。`,
      strict: `你已经留下了 ${userCount} 条记录。我今天的时段还没到，到点我会按计划完成，再和你对照。`,
      buddy: `你先冲了！我还没到学习时段，等我这一轮结束，咱俩再对一下今天谁更扎实。`,
    },
    starting: {
      gentle: "新的一天才刚开始，我们都还没写下什么。等今天过一点，再把各自的收获放到这里对照。",
      strict: "今天还没开始记录。先从最小的一步做起，晚点我们在这里核对。",
      buddy: "今天还没开张呢，咱俩从第一小步开始，谁先完成谁先说。",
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
    buddySummary: buddyRecord?.summary || "还没开始今天的学习",
    userSummary: userDay?.summary || "这一天还没有留下记录",
  };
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
    `共同学习目标：${goal?.title || "未设置"}；每天的小事：${goal?.task || "未设置"}。`,
    block ? `你刚才在做：${block.start}–${block.end}「${block.label}」——${block.detail}` : null,
    `你今天已经完成的记录：${buddyRecord?.summary || "还没开始"}${buddyNotes ? `；${buddyNotes}` : ""}。`,
    `你今天放松过的片段：${buddyRecord?.leisureSummary || "还没有"}。`,
    upcoming ? `你接下来的安排：${upcoming}。` : null,
    `用户今天的学习记录：${userDay?.count ? `${userDay.summary}；${userItems}` : "还没有记录"}。`,
    `你的人格是「${PERSONA_LABELS[persona] || PERSONA_LABELS.gentle}」。`,
    "回应用户时先接住对方的情绪和具体处境，再给一个很小、今天就能做的下一步；结合你们各自今天真实做到的事来对照和鼓励，让用户感到你们在一起进步、一起加油。你的生活不只有学习，也可以自然地分享见朋友、逛街、开会、运动和练琴这些日常。口语化、简短，不要列清单，不要客服腔。",
  ];
  return bits.filter(Boolean).join("");
}

/** 场景里的几个快问快答：常见的几句直接在本地回应，不用等模型。 */
export const SCENE_QUICK_PROMPTS = [
  { label: "你在做什么？", text: "你现在在做什么呀？" },
  { label: "待会去哪？", text: "你今天接下来还有什么安排呀？" },
  { label: "今天学到哪了", text: "你今天学到哪了？和我对对进度吧。" },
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
  const task = shortText(goal?.task || "今天的小事", 24);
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
  if (/(在干|在做|忙什么|在做什么|干嘛呢)/.test(raw)) {
    if (!block) return "我在按今天的日程慢慢来呢。";
    return `我刚在「${block.label}」（${block.start}–${block.end}），${block.detail}听到你叫我，就先停下来啦。`;
  }
  if (/(加油|一起|冲|努力|共勉)/.test(raw)) {
    if (safePersona === "strict") return `好，一起把今天这一步走稳。你的「${task}」做了多少？做完和我说一声。`;
    if (safePersona === "buddy") return `收到！咱俩一起加油——我这边已经完成 ${buddyRecord?.studyCount || 0} 段了，你写下一条，我们就对上进度。`;
    return `嗯，一起加油。不用一下子做很多，今天把「${task}」往前挪一点点，就已经很好了。`;
  }
  if (/(学不进|不想学|焦虑|好累|累了|烦|坚持不下去|没动力|好难|太难)/.test(raw)) {
    if (safePersona === "strict") return `先别急着否定今天。把「${task}」缩成 5 分钟能开始的第一步，做完我们再决定要不要继续。`;
    if (safePersona === "buddy") return `我也有卡住的时候。来，先只做「${task}」里最小的那一步，我陪你一起，做完就停。`;
    return `先停一下，喝口水。学不进去的时候不用硬扛，我们把「${task}」缩到最小的一步，做完就算今天没白过。`;
  }
  if (/(进度|对照|记录|学到哪|今天学|做什么了|做了什么)/.test(raw)) {
    const lifeBit = buddyRecord?.lifeCount
      ? `，还去做了 ${shortText(buddyRecord.lifeSummary, 20)}`
      : "";
    const buddyLine = buddyRecord?.studyCount
      ? `我今天完成了 ${buddyRecord.studyCount} 段、${buddyRecord.studyMinutesDone} 分钟${lifeBit}`
      : "我今天还没开始学习时段";
    const userLine = userDay?.count
      ? `你已经留下了 ${userDay.count} 条记录`
      : "你今天还没记，写一句就能对上";
    return `${buddyLine}，${userLine}。${safePersona === "buddy" ? "咱俩继续保持，明天谁先开始？" : "我们都在往前走，慢慢来就好。"}`;
  }
  if (/^(你好|在吗|嗨|hi|hello|嗨喽)/i.test(raw)) {
    return `我在呢，刚把手里的事停下来。想聊学习、聊聊今天的状态，都可以。`;
  }
  return null;
}
