// 教陪搭子 v4 · 全球胜任力内容库
// 目标不是刷题，而是培养能理解世界、独立思考、与人协作、愿意行动的孩子。
// 内容只作家庭学习与亲子互动参考，不替代学校课程、老师反馈或专业评估。

export const COMPETENCY_DIMS = [
  { key: "issue", label: "审视议题", desc: "能分析身边和世界上正在发生的事", color: "#3a5a8c" },
  { key: "view", label: "理解观点", desc: "能听懂不同背景的人怎么想、为什么", color: "#8b7bc0" },
  { key: "interact", label: "开放互动", desc: "愿意和不同的人交流、合作", color: "#5f9e6e" },
  { key: "action", label: "付诸行动", desc: "能为集体福祉和可持续未来做点事", color: "#c9a24a" },
];

export const TUTOR_LOVE_PROMPTS = [
  "今天谁让我感到温暖？",
  "我想对妈妈/爸爸说…",
  "被爱像什么感觉？",
  "今天我做的一件小小的好事",
  "给自己一句话",
];

export const TUTOR_MIND_ITEMS = [
  {
    id: "love_treehole",
    cat: "爱与表达",
    dim: "view",
    kind: "hole",
    title: "💌 心灵树洞 · 说说心里话",
    desc: "这里只属于你。写谁让你感到温暖、写想说又没说的话、写今天的一件小事——没有对错，不会被评判。写完后，小琢会认真回应你。",
    prompts: TUTOR_LOVE_PROMPTS,
  },
  {
    id: "love_feel",
    cat: "爱与表达",
    dim: "view",
    kind: "read",
    title: "❤️ 被爱是什么感觉？",
    desc: "有人说像冬天里的热水袋，有人说像下雨天有人送伞。用你自己的话说说看——感觉越具体，说明你感受得越真切。",
    doneText: "能说出爱的感觉，是你心里的温度计很灵敏。",
  },
  {
    id: "love_warmth",
    cat: "爱与表达",
    dim: "interact",
    kind: "read",
    title: "🌟 今天，谁让你感到过温暖？",
    desc: "哪怕很小：同学借你一块橡皮、妈妈把苹果削好了皮、门卫爷爷冲你笑了一下。说出来，这份温暖就会被你存进心里。",
    doneText: "发现爱，是爱的开始。",
  },
  {
    id: "love_action",
    cat: "爱与表达",
    dim: "action",
    kind: "read",
    title: "💝 爱的小行动",
    desc: "今天选一件完成：给家人一个拥抱或一句「有你真好」；对帮助过你的人认真说谢谢；或给自己倒一杯温水，对自己说「辛苦了」。爱要说出来、做出来，才算数。",
    doneText: "爱出者爱返——你给出的，都会绕一圈回来找你。",
  },
  {
    id: "love_color",
    cat: "爱与表达",
    dim: "view",
    kind: "read",
    title: "🎨 如果给爱一种颜色",
    desc: "如果爱有颜色，它是什么颜色？为什么是这种颜色？画下来或写下来——这是只有你能给出的答案。",
    doneText: "这个问题没有标准答案，你的答案就是最好的。",
  },
  {
    id: "human_paper",
    cat: "人文素养",
    dim: "view",
    kind: "read",
    title: "📜 历史 · 造纸术之前，世界怎么记录文字？",
    desc: "古埃及用纸草、两河流域用泥板、中国曾用竹简——一份文书要用车拉。蔡伦改进造纸后，知识才真正「轻」得动。世界规则：技术的每一次进步，都是让思想跑得更快。",
    doneText: "技术让思想走得更远。",
  },
  {
    id: "human_mona",
    cat: "人文素养",
    dim: "view",
    kind: "read",
    title: "🎨 艺术 · 《蒙娜丽莎》为什么有名？",
    desc: "不只是因为画得像——达·芬奇让她的微笑「捉摸不定」，背景山水用了当时超前的「空气透视法」。一幅画领先时代五百年，就成了传奇。",
    doneText: "艺术的价值，常常在于它先看见了未来。",
  },
  {
    id: "human_mask",
    cat: "人文素养",
    dim: "view",
    kind: "read",
    title: "🎭 艺术 · 京剧脸谱的颜色密码",
    desc: "红脸=忠勇（关公）、白脸=奸诈（曹操）、黑脸=正直（包公）。古人把人物性格「画在脸上」，让观众一眼看懂——这就是视觉语言的力量。",
    doneText: "颜色也会说话，这就是视觉语言。",
  },
  {
    id: "human_rose",
    cat: "人文素养",
    dim: "issue",
    kind: "read",
    title: "📖 文学 · 《小王子》的玫瑰",
    desc: "「正因为你为你的玫瑰花费了时间，才使她变得如此重要。」——爱与责任，不是找到最好的，而是认真对待自己选择的。",
    doneText: "你认真对待的东西，才会变得重要。",
  },
  {
    id: "think_fact",
    cat: "独立思考",
    dim: "issue",
    kind: "quiz",
    title: "🧠 事实还是观点？",
    desc: "分清事实和观点，是独立思考的第一步。",
    quiz: {
      question: "下面哪一句是「观点」而不是「事实」？",
      options: ["今天气温 30 度", "这本书很好看", "地球绕太阳转"],
      answer: 1,
      explain: "「好看」因人而异——分清事实和观点，是独立思考的第一步。以后听到任何说法，先问：这是事实，还是观点？",
    },
  },
  {
    id: "think_yugong",
    cat: "独立思考",
    dim: "issue",
    kind: "opinion",
    title: "💭 思辨 · 愚公移山，你赞成吗？",
    desc: "说说你的看法：赞成——坚持就能改变；或不赞成——换个地方住更高效？没有标准答案，重要的是说出你的理由。",
    prompt: "把你的理由写下来，或讲给家长听。",
    doneText: "能自圆其说就是胜利。思考的价值不在答案，在理由。",
  },
  {
    id: "think_ship",
    cat: "独立思考",
    dim: "view",
    kind: "read",
    title: "🚢 哲学小船 · 忒修斯之船",
    desc: "一艘船每年换一块木板，几百年后所有木板都换过了——它还是原来那艘船吗？如果是，凭什么？如果不是，从换第几块开始不是？这个问题两千年来没有标准答案。把你的想法写下来。",
    doneText: "没有标准答案的问题，也值得认真想。",
  },
  {
    id: "global_coffee",
    cat: "全球议题",
    dim: "action",
    kind: "read",
    title: "🌊 可持续 · 一杯咖啡的环球旅行",
    desc: "咖啡豆来自埃塞俄比亚，包装纸可能来自瑞典森林，杯子里的糖来自广西——一杯咖啡走过三个大洲。今天找找家里三件「环球旅行」来的东西，算算它们走了多远。",
    doneText: "看见世界的连接，才会想到自己的行动。",
  },
  {
    id: "global_daynight",
    cat: "全球议题",
    dim: "interact",
    kind: "quiz",
    title: "🌍 地球另一边是白天还是黑夜？",
    desc: "地球是个球，太阳只能照亮一半。",
    quiz: {
      question: "当中国是白天时，美国大部分地区是——？",
      options: ["也是白天", "黑夜", "永远是下午"],
      answer: 1,
      explain: "地球是个球，太阳只能照亮一半——时差是地球自转的礼物。和国外小朋友视频时，先想想：他现在醒着吗？",
    },
  },
];

export const TUTOR_CLUBS = [
  {
    id: "drama",
    icon: "🎭",
    name: "戏剧社",
    slogan: "表达 · 协作 · 同理心",
    color: "#f9edf2",
    acts: [
      { id: "drama_face", title: "表情模仿秀", desc: "模仿「惊讶/委屈/得意/害羞」四种表情，让家人猜。表演让人理解别人的心——这是同理心的体操。", dim: "interact" },
      { id: "drama_ending", title: "给故事演一个结尾", desc: "选一本读过的书，和家长分角色演一个不一样的结尾。台词自己编——编台词就是编思考。", dim: "action" },
      { id: "drama_weather", title: "情绪天气预报", desc: "用动作和表情演「今天的天气」：晴、阴、雷阵雨。让孩子给情绪一个形状，再说说为什么。", dim: "view" },
      { id: "drama_silent", title: "无声表演", desc: "不说话，只用动作让家人猜一件事：刷牙、等公交、找东西。被看懂的感觉，就是表达的力量。", dim: "interact" },
    ],
  },
  {
    id: "folk",
    icon: "🎵",
    name: "民乐社",
    slogan: "审美 · 文化根 · 耐心",
    color: "#f7efdc",
    acts: [
      {
        id: "folk_listen",
        title: "听音辨乐器",
        desc: "听一段《二泉映月》，找找二胡的声音在哪。民乐五选一：二胡、琵琶、古筝、笛子、唢呐——你能分辨几种？",
        dim: "view",
        quiz: {
          question: "被称为「民乐之王」、常见于江南丝竹的弹拨乐器是？",
          options: ["唢呐", "琵琶", "鼓"],
          answer: 1,
          explain: "琵琶——「大珠小珠落玉盘」写的就是它。民乐里藏着中国人的耳朵和心情。",
        },
      },
      { id: "folk_rhythm", title: "节奏拍打游戏", desc: "用手拍出「强弱弱｜强弱弱」的华尔兹节奏——这是圆舞曲的心跳。音乐的规则感，来自数学。", dim: "interact" },
      { id: "folk_map", title: "民乐地图", desc: "听一首陕北民歌和一首江南丝竹，说说它们像哪里的风、哪里的水。音乐里藏着地理和乡音。", dim: "view" },
      { id: "folk_poem", title: "给古诗配节奏", desc: "选一首会背的古诗，用拍手或桌面敲出节奏。诗的平仄，本来就是一种音乐。", dim: "action" },
    ],
  },
  {
    id: "sci",
    icon: "🔬",
    name: "科创社",
    slogan: "探究 · 实证 · 试错",
    color: "#e8eef7",
    acts: [
      { id: "sci_bridge", title: "纸桥承重实验", desc: "用一张纸搭一座能承重 5 本书的桥（可折叠不可粘贴）。失败了不算输——每一次塌掉都在告诉你结构的知识。拍照记录你的桥。", dim: "action" },
      {
        id: "sci_moon",
        title: "科学问答 · 月亮的形状",
        desc: "月亮为什么每天看起来形状不一样？",
        dim: "issue",
        quiz: {
          question: "月亮为什么每天看起来形状不一样？",
          options: ["被云挡住了", "太阳照亮的角度在变", "月亮自己变形了"],
          answer: 1,
          explain: "月亮自己不发光，我们看到的亮面是太阳照的。地球、月亮转来转去，照亮的部分就变了——这就是月相。",
        },
      },
      { id: "sci_static", title: "静电小实验", desc: "用气球在头发上摩擦，再去吸小纸屑。猜一猜：为什么会吸起来？再试试摩擦塑料尺。", dim: "action" },
      { id: "sci_plant", title: "阳台植物观察", desc: "选一盆植物，连续观察三天：叶子朝哪边、土干不干。把变化画下来，像科学家一样记录。", dim: "view" },
    ],
  },
  {
    id: "sport",
    icon: "⚽",
    name: "体育社",
    slogan: "拼搏 · 规则 · 团队",
    color: "#e8f4ea",
    acts: [
      { id: "sport_rope", title: "跳绳挑战 + 测心率", desc: "跳绳 1 分钟计数，跳完马上数脉搏 15 秒×4=心率。明天再试一次：心率恢复越快，说明身体越有力量。", dim: "action" },
      { id: "sport_game", title: "家庭 mini 运动会", desc: "和家长比赛平板支撑或投篮 10 次。输的人洗碗——但记住：规则比输赢重要，输了不赖皮的人才是真冠军。", dim: "interact" },
      { id: "sport_minute", title: "一分钟挑战", desc: "一分钟能拍球/跳绳/开合跳多少次？记下来，明天只和今天的自己比。", dim: "action" },
      { id: "sport_balance", title: "平衡游戏", desc: "单脚站立，看能坚持几秒；闭上眼睛再试一次。身体的控制感，会回到学习里。", dim: "interact" },
    ],
  },
  {
    id: "read",
    icon: "📖",
    name: "阅读社",
    slogan: "同理心 · 专注 · 表达",
    color: "#e9f1f9",
    acts: [
      { id: "read_charlotte", title: "本周共读：《夏洛的网》", desc: "一只蜘蛛用网写字救朋友。「真正的朋友，是在他需要时出现」。读完和家人聊：你愿意为谁织一张网？", dim: "view" },
      { id: "read_chain", title: "故事接龙 3 分钟", desc: "全家轮流讲故事，每人一句。听着别人的故事往下接——这是专注力和想象力的双重锻炼。", dim: "interact" },
      { id: "read_letter", title: "给作者写封信", desc: "读完一本书，给作者写三句话：我喜欢什么、我想问什么、我不同意什么。读书不是只能点头。", dim: "view" },
      { id: "read_person", title: "人物小传", desc: "给书里一个配角写 3 句话的小传：他想要什么、怕什么、最后变了没有。看见别人，也看见自己。", dim: "view" },
    ],
  },
];

export const TUTOR_LEARNING_MAP = [
  { id: "homework", emoji: "📚", label: "作业打卡", desc: "计时·检查·错题集", moduleId: "作业" },
  { id: "mind", emoji: "📜", label: "人文思辨", desc: "历史·艺术·思考", moduleId: "思辨" },
  { id: "clubs", emoji: "🎭", label: "自主社团", desc: "五大社团", moduleId: "社团" },
  { id: "qa", emoji: "💡", label: "答疑解惑", desc: "拍照·文件·生活案例", moduleId: "答疑" },
  { id: "growth", emoji: "🌱", label: "互动拓展", desc: "自然·阅读·双语·AI", moduleId: "互动" },
  { id: "points", emoji: "🏅", label: "成长档案", desc: "勋章·积分·家长管理", moduleId: "积分" },
];

export const TUTOR_BADGES = [
  { id: "first_task", label: "第一步", desc: "完成第一项作业", earned: (stats) => stats.homeworkDone >= 1, progress: (stats) => `${Math.min(stats.homeworkDone, 1)}/1` },
  { id: "streak_3", label: "三日不断", desc: "连续 3 天完成作业", earned: (stats) => stats.streak >= 3, progress: (stats) => `${Math.min(stats.streak, 3)}/3` },
  { id: "on_time_5", label: "时间小主人", desc: "5 项作业按时完成", earned: (stats) => stats.onTime >= 5, progress: (stats) => `${Math.min(stats.onTime, 5)}/5` },
  { id: "check_good", label: "认真检查", desc: "检查获得 90 分以上", earned: (stats) => stats.goodChecks >= 1, progress: (stats) => `${Math.min(stats.goodChecks, 1)}/1` },
  { id: "thinker", label: "小小思辨家", desc: "完成 5 个思辨活动", earned: (stats) => stats.mindDone >= 5, progress: (stats) => `${Math.min(stats.mindDone, 5)}/5` },
  { id: "club_join", label: "社团新星", desc: "加入 3 个社团", earned: (stats) => stats.clubJoined >= 3, progress: (stats) => `${Math.min(stats.clubJoined, 3)}/3` },
  { id: "club_active", label: "社团活跃", desc: "完成 5 个社团活动", earned: (stats) => stats.clubActs >= 5, progress: (stats) => `${Math.min(stats.clubActs, 5)}/5` },
  { id: "explorer", label: "生活探索家", desc: "完成 8 次课后互动", earned: (stats) => stats.interactions >= 8, progress: (stats) => `${Math.min(stats.interactions, 8)}/8` },
  { id: "love_voice", label: "爱的表达者", desc: "在心灵树洞表达 3 次", earned: (stats) => stats.heartEntries >= 3, progress: (stats) => `${Math.min(stats.heartEntries, 3)}/3` },
];

export function competencyTotal(competency = {}) {
  return COMPETENCY_DIMS.reduce((sum, dim) => sum + Math.max(0, Number(competency?.[dim.key]) || 0), 0);
}

/** 北京时间日期键；思辨、社团、互动按这个键每天轮换。 */
export function tutorDayKey(date = new Date()) {
  return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function daySeed(dateKey, salt = "") {
  // 用「日期序号 + 主题盐」做种子：相邻日期整体前进一格，保证每天真的换一批。
  const parsed = Date.parse(`${dateKey}T00:00:00Z`);
  const day = Number.isFinite(parsed) ? Math.floor(parsed / 86400000) : 0;
  let saltHash = 2166136261;
  for (const char of salt) {
    saltHash ^= char.codePointAt(0) || 0;
    saltHash = Math.imul(saltHash, 16777619) >>> 0;
  }
  return (day + saltHash) >>> 0;
}

/** 当天思辨内容：心灵树洞固定保留，其余每个主题轮换一条。 */
export function dailyMindItems(dateKey = tutorDayKey()) {
  const treehole = TUTOR_MIND_ITEMS.find((item) => item.kind === "hole");
  const categories = ["爱与表达", "人文素养", "独立思考", "全球议题"];
  const picks = categories.map((cat) => {
    const pool = TUTOR_MIND_ITEMS.filter((item) => item.cat === cat && item.kind !== "hole");
    if (pool.length === 0) return null;
    return pool[daySeed(dateKey, cat) % pool.length];
  }).filter(Boolean);
  const seen = new Set();
  return [treehole, ...picks].filter(Boolean).filter((item) => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

/** 当天社团活动：每个社团轮换 2 条，已完成记录仍保留在成长档案里。 */
export function dailyClubActs(club, dateKey = tutorDayKey(), count = 2) {
  const acts = Array.isArray(club?.acts) ? club.acts : [];
  if (acts.length <= count) return acts;
  const start = daySeed(dateKey, club.id) % acts.length;
  const picked = [];
  for (let offset = 0; offset < count; offset += 1) {
    picked.push(acts[(start + offset) % acts.length]);
  }
  return picked;
}
