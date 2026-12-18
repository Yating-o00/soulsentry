// 心理阅读：专业书籍导读、原创慰藉卡片与匿名生活案例。
// 书籍只提供原创导读，不摘录受版权保护的原文；案例均为合成场景，不对应具体个人。
const READING = [
  {
    id: "book-maybe-talk",
    type: "book",
    category: "成长",
    title: "《也许你该找个人聊聊》",
    author: "洛莉·戈特利布",
    summary: "一位心理咨询师写下自己接受咨询的经历，也写下来访者在关系、失去与改变里的挣扎。它最动人的地方，是让人看到：求助不是脆弱，而是愿意对自己诚实。",
    key_points: [
      "咨询师也会需要咨询师，专业身份不等于没有伤口。",
      "改变往往不是突然想通，而是在反复讲述里慢慢松动。",
      "关系里的痛苦，常常也能在关系里被修复。",
    ],
    prompt: "如果现在可以找一个人聊聊，你最想被听见的是什么？",
    minutes: 8,
    tags: ["求助", "关系", "改变"],
  },
  {
    id: "book-nvc",
    type: "book",
    category: "技能",
    title: "《非暴力沟通》",
    author: "马歇尔·卢森堡",
    summary: "把沟通拆成观察、感受、需要与请求四步，帮助我们少一点指责，多一点真实表达。它不是话术，而是练习把注意力放回自己的需要。",
    key_points: [
      "先描述事实，不急着给对方贴标签。",
      "感受背后通常藏着一个没有被满足的需要。",
      "请求要具体、可执行，而不是要求对方猜。",
    ],
    prompt: "最近一次冲突里，你真正想表达的需要是什么？",
    minutes: 7,
    tags: ["沟通", "冲突", "需要"],
  },
  {
    id: "book-courage",
    type: "book",
    category: "自我觉察",
    title: "《被讨厌的勇气》",
    author: "岸见一郎 / 古贺史健",
    summary: "用对话体讨论自由、课题分离与人际烦恼。它不承诺让所有人喜欢你，而是邀请你分清：哪些是你的课题，哪些是别人的。",
    key_points: [
      "别人的评价是别人的课题，不必全部接住。",
      "自由往往伴随着被一些人讨厌的可能。",
      "改变需要勇气，也需要从当下的一小步开始。",
    ],
    prompt: "哪一件事，你一直在为别人的期待而活？",
    minutes: 7,
    tags: ["课题分离", "自由", "评价", "拒绝", "边界"],
  },
  {
    id: "book-relationships",
    type: "book",
    category: "情感",
    title: "《亲密关系》",
    author: "罗兰·米勒",
    summary: "从心理学研究角度理解吸引、依恋、沟通与冲突。它提醒我们：长久关系不是靠感觉维持，而是靠可重复的回应、边界与修复。",
    key_points: [
      "安全感来自可预期的回应，而不是反复试探。",
      "冲突本身不可怕，修复能力更关键。",
      "把“你总是”换成具体事件，沟通才有落点。",
    ],
    prompt: "在你的关系里，什么信号会让你感到安全？",
    minutes: 9,
    tags: ["依恋", "冲突", "修复"],
  },
  {
    id: "book-emotional-first-aid",
    type: "book",
    category: "情感",
    title: "《情绪急救》",
    author: "盖伊·温奇",
    summary: "把拒绝、失败、孤独、内疚等常见心理伤口当成需要处理的“情绪伤口”，给出可操作的自助步骤。它适合在状态不好时翻一小节。",
    key_points: [
      "情绪伤口也会影响判断，先处理感受再处理问题。",
      "失败不等于自我价值，把事件和自我分开。",
      "孤独时需要主动建立连接，而不是等别人发现。",
    ],
    prompt: "你最近需要的，是安慰、行动，还是有人陪你待一会儿？",
    minutes: 6,
    tags: ["情绪", "恢复", "自助"],
  },
  {
    id: "book-great-self",
    type: "book",
    category: "成长",
    title: "《了不起的我》",
    author: "陈海贤",
    summary: "从改变、关系、职业与人生阶段谈自我发展。它强调改变不是靠意志力硬扛，而是理解自己所在的系统，找到可以撬动的小支点。",
    key_points: [
      "改变需要看见旧模式在保护你什么。",
      "关系里的问题，往往需要回到关系里解决。",
      "先做一点点，新的经验会反过来改变想法。",
    ],
    prompt: "如果只改变一个小动作，你最想从哪里开始？",
    minutes: 7,
    tags: ["改变", "关系", "行动"],
  },
  {
    id: "book-self-compassion",
    type: "book",
    category: "自我觉察",
    title: "《自我关怀的力量》",
    author: "克里斯汀·内夫",
    summary: "自我关怀不是放纵，而是像对待朋友一样对待自己。它帮助我们在失败时减少羞耻，恢复行动力，而不是陷入自我攻击。",
    key_points: [
      "痛苦是共同的人类经验，不是你一个人的缺陷。",
      "自我批评有时能推动人，但代价是持续紧绷。",
      "温和对待自己，反而更容易承担改变。",
    ],
    prompt: "如果是朋友遇到同样的事，你会对 TA 说什么？",
    minutes: 6,
    tags: ["自我关怀", "羞耻", "恢复"],
  },
  {
    id: "book-flow",
    type: "book",
    category: "技能",
    title: "《心流》",
    author: "米哈里·契克森米哈赖",
    summary: "解释人什么时候会进入专注、投入的状态：目标清晰、反馈及时、难度与能力匹配。它适合用来调整工作与学习节奏，而不是强迫自己一直高效。",
    key_points: [
      "太简单会无聊，太难会焦虑，难度略高于能力时最容易投入。",
      "清晰的下一步比宏大的目标更能带来专注。",
      "恢复与投入同样重要，注意力需要节奏。",
    ],
    prompt: "最近哪件事让你忘记时间？它满足了你什么需要？",
    minutes: 6,
    tags: ["专注", "工作", "节奏"],
  },
  {
    id: "comfort-small-step",
    type: "comfort",
    category: "成长",
    title: "今天只做一点点，也算数",
    author: "心栈",
    summary: "你不需要把整个人生都整理好，才能开始今天。洗一个杯子、回一条消息、出门走十分钟，都是在把自己慢慢接回来。",
    key_points: ["先把标准降到可以开始", "完成一件小事，给大脑一个“我能做到”的信号"],
    prompt: "今天最小、最不费力的一步是什么？",
    minutes: 1,
    tags: ["低能量", "开始", "恢复"],
  },
  {
    id: "comfort-worth",
    type: "comfort",
    category: "自我觉察",
    title: "你不需要先变好，才值得被爱",
    author: "心栈",
    summary: "被爱不是奖励，不是你足够优秀、足够稳定、足够懂事之后才发放的东西。你可以带着还没解决的问题，仍然被认真对待。",
    key_points: ["把“我够不够好”换成“这段关系是否让我安全”", "你不需要靠过度付出来换取位置"],
    prompt: "在哪段关系里，你曾经觉得自己需要表现好才配留下？",
    minutes: 1,
    tags: ["自我价值", "关系", "被爱"],
  },
  {
    id: "comfort-needs",
    type: "comfort",
    category: "情感",
    title: "关系里的需要，不是麻烦",
    author: "心栈",
    summary: "需要被回应、需要被看见、需要一点确定感，这些都不是矫情。真正需要练习的，是把需要说清楚，也接受对方有做不到的时候。",
    key_points: ["需要可以被讨论，不必靠试探证明", "对方做不到，不等于你的需要不合理"],
    prompt: "你最想被对方理解的那个需要，可以怎么用一句话说出来？",
    minutes: 1,
    tags: ["需要", "表达", "关系"],
  },
  {
    id: "comfort-refuse",
    type: "comfort",
    category: "社交",
    title: "拒绝不是伤害",
    author: "心栈",
    summary: "你可以不愿意、可以不方便、可以先照顾自己。一个清楚的“不”，有时候比勉强答应更能保护关系。",
    key_points: ["拒绝一件事，不等于拒绝整个人", "不需要用很长的解释换取允许"],
    prompt: "最近哪件事，你其实很想说不？",
    minutes: 1,
    tags: ["边界", "拒绝", "社交"],
  },
  {
    id: "comfort-emotion",
    type: "comfort",
    category: "情感",
    title: "情绪不是敌人",
    author: "心栈",
    summary: "情绪更像一个送信的人。它可能来得很大声，但通常是在提醒你：有些需要被忽略了，有些边界被碰到了，有些东西需要被看见。",
    key_points: ["先命名情绪，再决定怎么做", "情绪的存在不代表你不够成熟"],
    prompt: "如果把此刻的情绪当成一封信，它想告诉你什么？",
    minutes: 1,
    tags: ["情绪", "需要", "觉察"],
  },
  {
    id: "comfort-after-work",
    type: "comfort",
    category: "技能",
    title: "下班后，你不需要马上恢复",
    author: "心栈",
    summary: "工作消耗的不只是时间，还有注意力和情绪。回家后先给自己一段不被要求的时间，比立刻安排下一件事更能恢复。",
    key_points: ["疲惫时先减负，再谈效率", "恢复不是偷懒，是让明天的自己还有余地"],
    prompt: "今晚可以少做哪一件“其实可以不做”的事？",
    minutes: 1,
    tags: ["工作", "耗竭", "边界", "恢复"],
  },
  {
    id: "comfort-slow",
    type: "comfort",
    category: "成长",
    title: "慢一点，也算前进",
    author: "心栈",
    summary: "你不需要一直保持上升曲线。有些阶段的任务不是更快，而是不要把自己弄丢。能停下来照顾自己的人，才有更长的路。",
    key_points: ["恢复不是浪费时间", "把节奏还给自己，而不是交给比较"],
    prompt: "如果允许自己慢一点，你最想先放下什么？",
    minutes: 1,
    tags: ["节奏", "休息", "成长"],
  },
  {
    id: "case-apologize",
    type: "case",
    category: "情感",
    title: "总是先道歉的人",
    author: "匿名案例（合成）",
    summary: "小 A 在每次冲突后都会先道歉，即使错不在自己。她害怕沉默，觉得只要自己先低头，关系就能继续。久而久之，她越来越委屈，也越来越不敢表达真实想法。",
    key_points: ["先道歉可能是在换安全感，而不是在解决问题", "长期压下的不满会以冷暴力或爆发的方式回来"],
    prompt: "如果你是小 A，下一次冲突时，你想先对自己说什么？",
    minutes: 2,
    tags: ["道歉", "委屈", "冲突"],
  },
  {
    id: "case-criticism",
    type: "case",
    category: "技能",
    title: "被领导否定之后",
    author: "匿名案例（合成）",
    summary: "小 B 被领导当众指出方案问题，接下来两天都在反复回想那句话。他把“方案需要改”听成了“我不行”，工作效率明显下降。",
    key_points: ["把具体反馈和自我价值分开", "先处理羞耻感，再处理工作问题"],
    prompt: "如果 feedback 是一件事而不是对你整个人的判决，你会怎么拆解它？",
    minutes: 2,
    tags: ["工作", "否定", "自我价值", "反馈"],
  },
  {
    id: "case-left-on-read",
    type: "case",
    category: "社交",
    title: "朋友已读不回",
    author: "匿名案例（合成）",
    summary: "小 C 给朋友发了一条很长的消息，对方只回了一个“嗯”。她开始反复检查自己是不是说错了话，甚至想撤回整段关系。",
    key_points: ["对方的回应速度不一定等于对你的在意", "把猜测和事实分开，再决定要不要沟通"],
    prompt: "除了“对方不在乎我”，这件事还有哪些可能的解释？",
    minutes: 2,
    tags: ["社交", "已读不回", "猜测"],
  },
  {
    id: "case-marriage-pressure",
    type: "case",
    category: "情感",
    title: "父母催婚",
    author: "匿名案例（合成）",
    summary: "小 D 每次回家都会被问什么时候结婚。她知道父母担心她，但每次解释都变成争吵，最后她选择少回家。",
    key_points: ["理解担心不等于接受安排", "边界需要重复表达，而不是一次说服"],
    prompt: "你可以怎样既回应父母的担心，又不交出自己的人生决定权？",
    minutes: 2,
    tags: ["家庭", "边界", "催婚"],
  },
  {
    id: "case-cold-war",
    type: "case",
    category: "情感",
    title: "伴侣冷战",
    author: "匿名案例（合成）",
    summary: "小 E 和伴侣吵架后，两个人可以几天不说话。她很想和好，但又觉得先开口就输了。沉默让误会越积越多。",
    key_points: ["冷战有时是保护自己，也在惩罚对方", "修复不等于认输，而是把关系放在输赢之前"],
    prompt: "如果先开口不是为了认错，而是为了说清感受，你会怎么说？",
    minutes: 2,
    tags: ["冷战", "修复", "伴侣"],
  },
  {
    id: "case-people-pleaser",
    type: "case",
    category: "自我觉察",
    title: "总是先答应别人",
    author: "匿名案例（合成）",
    summary: "小 I 很少拒绝请求，哪怕自己已经很累。她以为这样能维持关系，却慢慢发现自己越来越不知道想要什么，也开始对别人生出怨气。",
    key_points: ["一直答应，可能是在用付出来换安全感", "边界不是推开别人，而是让关系知道你的真实位置"],
    prompt: "最近一次你其实不想答应、却还是说了“好”的事是什么？",
    minutes: 2,
    tags: ["讨好", "边界", "自我", "觉察"],
  },
  {
    id: "case-habit-collapse",
    type: "case",
    category: "成长",
    title: "立了 flag 又倒下",
    author: "匿名案例（合成）",
    summary: "小 H 给自己定了每天运动一小时的目标，坚持三天后加班中断，之后干脆全部放弃。她觉得自己“就是没有毅力”，却没看到目标本身太大。",
    key_points: ["全有或全无，最容易让人放弃", "把目标缩小到最低可执行，才更可能持续"],
    prompt: "如果把目标缩到小得不可能失败，它会是什么样？",
    minutes: 2,
    tags: ["习惯", "改变", "行动", "拖延"],
  },
  {
    id: "case-anxiety-loop",
    type: "case",
    category: "自我觉察",
    title: "睡前反复想同一件事",
    author: "匿名案例（合成）",
    summary: "小 G 每天躺下后开始回放白天的对话，越想越清醒。她试过强迫自己别想，结果反而更焦虑，第二天又因为没睡好而更难受。",
    key_points: ["越想控制念头，念头越容易反弹", "把担心写下来，比在脑子里循环更容易停下来"],
    prompt: "如果今晚只做一件事，你愿意把最反复的那个担心写成一句话吗？",
    minutes: 2,
    tags: ["焦虑", "内耗", "反刍", "睡眠"],
  },
  {
    id: "case-social-drain",
    type: "case",
    category: "自我觉察",
    title: "社交后耗尽",
    author: "匿名案例（合成）",
    summary: "小 F 每次聚会都很努力地接话、照顾气氛，回家后却累到不想说话。她开始怀疑自己是不是不合群。",
    key_points: ["社交耗竭不等于社交失败", "内向者的恢复方式需要被纳入安排"],
    prompt: "下一次社交前后，你可以怎样为自己预留恢复空间？",
    minutes: 2,
    tags: ["社交", "耗竭", "内向"],
  },
];

const TYPE_LABELS = { book: "专业书籍", comfort: "慰藉话语", case: "生活案例" };
const CATEGORIES = ["情感", "技能", "社交", "成长", "自我觉察"];

export function listPsychologyReading({ category = "", type = "", query = "" } = {}) {
  const keyword = String(query || "").trim();
  return READING
    .filter((item) => (!category || item.category === category))
    .filter((item) => (!type || item.type === type))
    .filter((item) => !keyword || [item.title, item.summary, item.author, ...(item.tags || [])].join(" ").includes(keyword))
    .map((item) => ({
      ...item,
      type_label: TYPE_LABELS[item.type] || "阅读",
    }));
}

export { READING as PSYCHOLOGY_READING, TYPE_LABELS as PSYCHOLOGY_READING_TYPES, CATEGORIES as PSYCHOLOGY_READING_CATEGORIES };


const RECOMMEND_RULES = [
  {
    keys: ["亲密关系", "伴侣", "恋爱", "婚姻", "关系", "沟通", "冲突", "冷战", "分手", "复合"],
    categories: ["情感", "社交"],
    tags: ["依恋", "冲突", "修复", "沟通", "需要", "关系", "边界"],
    summary: "亲密关系不是靠猜和忍维持的。先看清楚自己的需要和边界，再练习把需要说清楚、把冲突修回来。",
  },
  {
    keys: ["工作", "领导", "同事", "职业", "倦怠", "加班", "辞职", "升职", "职场"],
    categories: ["工作", "技能"],
    tags: ["工作", "耗竭", "边界", "反馈", "节奏", "改变"],
    summary: "工作困扰通常不只是“够不够努力”，还包括边界、成就感和恢复节奏。先找到一个能改变的小变量。",
  },
  {
    keys: ["焦虑", "情绪", "难过", "压力", "内耗", "崩溃", "失眠", "委屈", "愤怒"],
    categories: ["情感", "自我觉察"],
    tags: ["情绪", "恢复", "内耗", "自我关怀", "焦虑", "需要"],
    summary: "情绪不是需要被立刻消灭的问题。先让它有名字，再看见它背后的需要，最后只做一个能落地的小动作。",
  },
  {
    keys: ["社交", "朋友", "孤独", "拒绝", "边界", "已读不回", "合群", "讨好"],
    categories: ["社交", "情感"],
    tags: ["社交", "边界", "拒绝", "孤独", "关系", "需要", "沟通", "冲突", "讨好"],
    summary: "社交里的消耗，常常来自边界不清和过度负责。你可以既在意关系，也保留自己的位置。",
  },
  {
    keys: ["成长", "改变", "迷茫", "自律", "拖延", "目标", "习惯"],
    categories: ["成长", "技能"],
    tags: ["改变", "行动", "节奏", "成长", "恢复"],
    summary: "改变不靠一次性用力，而靠一个足够小的起点和可持续的反馈。先做一点点，让新经验反过来推你。",
  },
  {
    keys: ["自我", "自信", "自卑", "价值", "内耗", "自我关怀", "完美主义", "了解自己", "认识自己", "自己", "探索"],
    categories: ["自我觉察", "成长"],
    tags: ["自我关怀", "自我价值", "羞耻", "内耗", "觉察", "成长", "改变"],
    summary: "你对待自己的方式，会直接影响恢复力和行动力。先练习像对待朋友一样对待自己。",
  },
];

function scoreEntry(entry, rule, need) {
  let score = 0;
  if (rule.categories.includes(entry.category)) score += 2;
  const tagHits = rule.tags.filter((tag) => entry.tags.includes(tag)).length;
  score += tagHits * 3;
  if (entry.title.includes(need) || entry.summary.includes(need)) score += 4;
  const keyHits = rule.keys.filter((key) => need.includes(key)).length;
  score += keyHits * 2;
  score += entry.type === "book" ? 1 : entry.type === "case" ? 1 : 0;
  return score;
}

export function recommendPsychologyReading({ need = "" } = {}) {
  const query = String(need || "").trim().slice(0, 200);
  if (!query) throw new Error("先说说你想解决什么");
  const rule = RECOMMEND_RULES.find((item) => item.keys.some((key) => query.includes(key)))
    || { categories: ["成长", "自我觉察"], tags: ["觉察", "成长", "自我关怀", "关系", "改变"], keys: [], summary: "先按你现在的困扰，选几篇容易开始的内容；不需要一次读完。" };
  const scored = READING
    .map((entry) => ({ entry, score: scoreEntry(entry, rule, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  const picked = [];
  for (const type of ["book", "case", "comfort"]) {
    const item = scored.find(({ entry }) => entry.type === type && !picked.some((pickedItem) => pickedItem.id === entry.id));
    if (item) picked.push({ ...item.entry, type_label: TYPE_LABELS[item.entry.type] || "阅读", reason: `适合现在的你：${item.entry.category} · ${item.entry.tags.slice(0, 2).join("、")}` });
  }
  for (const item of scored) {
    if (picked.length >= 6) break;
    if (!picked.some((pickedItem) => pickedItem.id === item.entry.id)) {
      picked.push({ ...item.entry, type_label: TYPE_LABELS[item.entry.type] || "阅读", reason: `和你的需求相关：${item.entry.tags.slice(0, 2).join("、") || item.entry.category}` });
    }
  }
  return {
    need: query,
    summary: rule.summary,
    entries: picked.slice(0, 6),
    plan: [
      "先读一篇案例，看看自己最像哪一个瞬间。",
      "再选一本导读，只带走一个能马上用上的观点。",
      "最后把一句正向文案存成心签，给自己一个可重复的提醒。",
    ],
    disclaimer: "推荐只基于你描述的需求和内容标签，不是心理诊断；如果困扰持续影响生活，请寻求专业帮助。",
  };
}
