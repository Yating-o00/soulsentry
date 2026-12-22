// 心理搭子 · 场景化虚拟人对话（前后端共用）：
// 场景、虚拟人设定、情绪反应画像与两种沟通模式（自我照见 / 倾诉与回应）。

export const PSYCHOLOGY_SCENE_MODES = {
  reflect: {
    key: "reflect",
    label: "自我照见",
    short: "照见",
    hint: "跟着虚拟人把一件事从事实、感受、想法到一小步慢慢看清",
    placeholder: "说说刚刚发生了什么，或此刻心里卡着的那件事…",
    steps: [
      { key: "fact", label: "还原此刻", hint: "发生了什么，身体和情绪是什么感觉" },
      { key: "pattern", label: "看见模式", hint: "当时的想法、最在意的需要是什么" },
      { key: "perspective", label: "换个角度", hint: "还有哪些可能，怎样更准确地描述" },
      { key: "action", label: "小小一步", hint: "今天或本周可以做的一个小动作" },
    ],
  },
  listen: {
    key: "listen",
    label: "倾诉与回应",
    short: "倾诉",
    hint: "说出此刻最压心的事，虚拟人先接住情绪，再给出专业引导",
    placeholder: "想说什么都可以，不用组织得很完整…",
    steps: [],
  },
};

export const PSYCHOLOGY_SCENES = [
  {
    id: "night_window",
    name: "深夜窗边",
    tagline: "雨声很轻，灯还亮着",
    description: "睡不着、脑子停不下来的时候，来这里坐一会儿。",
    mood: "night",
    palette: { from: "#12172f", via: "#252b55", to: "#3c3563", glow: "#8e93ff", warm: "#ffd8a3" },
    figure: { hair: "#2c2748", head: ["#f5e6db", "#c9a99a"], body: ["#b9a8e8", "#5d4f96"], halo: "#a5a8ff" },
    companion: {
      name: "南汐",
      role: "夜间倾听师",
      voice: "语速很慢，声音轻而稳",
      style: "先陪你把呼吸放稳，再慢慢看清心里的事",
    },
    suggestions: ["今晚脑子一直在转，停不下来", "有句话卡在心里很久了", "明明很累，却不敢睡"],
    opening: {
      reflect: "夜深了，窗外的雨还没停。我是南汐。不用急着把事想明白——先说说，刚才发生了什么，让你现在还醒着？",
      listen: "我在这儿，灯也还亮着。你想说什么都可以，不用组织完整，我会慢慢听。",
    },
  },
  {
    id: "rain_park",
    name: "雨后公园长椅",
    tagline: "风把树叶吹干，你可以慢慢说",
    description: "委屈、难过、觉得没人懂的时候，有人坐在你旁边。",
    mood: "rain",
    palette: { from: "#1f3a3a", via: "#3c5f58", to: "#6f8a72", glow: "#c7e6c8", warm: "#ffe2b0" },
    figure: { hair: "#2a3a34", head: ["#f6e8dc", "#cfae9b"], body: ["#a9d6bc", "#4d7f68"], halo: "#d7f0d8" },
    companion: {
      name: "林深",
      role: "陪伴倾听者",
      voice: "温和、耐心，像并肩散步的人",
      style: "不急着给答案，先陪你待在这段情绪里",
    },
    suggestions: ["我明明很用心，却没被看见", "心里堵得慌，想哭又哭不出来", "感觉自己总是一个人"],
    opening: {
      reflect: "雨刚停，风里有树叶的味道。我是林深，坐这儿陪你一会儿。最近有什么事，让你心里一直放不下？",
      listen: "不用急着讲清楚。你想从哪一句开始都可以，我在旁边听着。",
    },
  },
  {
    id: "quiet_room",
    name: "安静咨询室",
    tagline: "一张沙发，一扇透光的窗",
    description: "想认真照见自己、把一件事的来龙去脉理清楚的时候。",
    mood: "room",
    palette: { from: "#3a2f45", via: "#5c4a6b", to: "#8b7894", glow: "#ffe6c9", warm: "#ffd5a8" },
    figure: { hair: "#3d2f43", head: ["#f7e9df", "#d0b09f"], body: ["#d8c9ea", "#6d5a8a"], halo: "#ffe3c4" },
    companion: {
      name: "知微",
      role: "心理照见师",
      voice: "清晰、温和，有边界",
      style: "陪你把事实、想法和需要分开，看见真正的选择",
    },
    suggestions: ["我想认真理一理最近卡住的一件事", "我又因为一句话反复内耗", "我想知道自己在重复什么模式"],
    opening: {
      reflect: "欢迎来到这间安静的房间，我是知微。我们花几分钟，把一件具体的事看清楚。先从最近让你在意的一个小场景说起，只说你看到、听到的。",
      listen: "这里很安全，没有评判。我是知微，你可以把最近压在心里的那件事告诉我，我们慢慢梳理。",
    },
  },
  {
    id: "morning_roof",
    name: "清晨天台",
    tagline: "天刚亮，风很干净",
    description: "累过之后，想找回一点力气、迈出一小步的时候。",
    mood: "dawn",
    palette: { from: "#33436b", via: "#8a6a86", to: "#f2b48b", glow: "#ffe0a8", warm: "#fff0cf" },
    figure: { hair: "#3a3149", head: ["#f9ebdf", "#d4b3a0"], body: ["#ffd6b0", "#c47c67"], halo: "#ffe7bd" },
    companion: {
      name: "向阳",
      role: "成长陪伴者",
      voice: "温暖、有力量，节奏轻快",
      style: "帮你把已经看见的东西，落成一个今天能完成的小动作",
    },
    suggestions: ["我需要一点重新开始的力气", "我知道该做什么，但就是动不了", "想给今天定一个小目标"],
    opening: {
      reflect: "天刚亮，风很干净。我是向阳。今天不要求自己一下子变好，我们先挑一件小事，把它看得清楚一点、往前挪一小步。",
      listen: "早上的风很适合把心里的事吹开一点。我是向阳，你说，我听着，也陪你想想接下来能做什么。",
    },
  },
];

// 每种情绪对应不同的陪伴语气、场景氛围、专业视角、建议与小练习。
export const PSYCHOLOGY_EMOTIONS = [
  {
    label: "焦虑",
    tone: "先陪你把节奏慢下来",
    bodyCue: "把声音放得更轻、更慢，给你留了一点安静",
    ambience: { glow: "#8fb4ff", layer: "rgba(86, 118, 196, 0.32)", soft: "rgba(143, 180, 255, 0.18)", pulse: "5.5s" },
    reaction: "听起来你的脑子一直在提前跑，把还没发生的事都预演了一遍。被这么多“万一”推着走，真的很累。我们不急着把它们全想通，先陪你把呼吸放慢一点。",
    framework: "情绪调节与着陆",
    professionalView: "焦虑时，身体会先进入“战或逃”的警觉状态，把不确定当成威胁，理性思考反而更难工作。这不是你想太多或不够坚强，而是身体在试图保护你；先让身体收到“此刻安全”的信号，思路会一点点回来。",
    guidance: [
      { title: "先让身体落地", detail: "双脚踩实地面，慢慢呼气 1 分钟，或说出眼前看到的 5 样东西，让注意力回到当下。" },
      { title: "把担心写下来", detail: "把每个“万一”写出来，分成“现在能做的”和“现在控制不了的”，只处理第一类。" },
    ],
    technique: { name: "4-6 缓慢呼吸", steps: ["用鼻子慢慢吸气 4 秒", "停 1 秒，再用嘴缓缓呼气 6 秒", "重复 4 轮，只注意气息进出"] },
    need: "确定感与掌控感",
    question: "如果只挑一件最让你悬着心的事，它最坏会怎样？你现在能做的最小的一个动作是什么？",
  },
  {
    label: "委屈",
    tone: "先接住那份没被看见的委屈",
    bodyCue: "往你这边坐了坐，认真地看着你",
    ambience: { glow: "#d7b4ff", layer: "rgba(142, 104, 188, 0.30)", soft: "rgba(215, 180, 255, 0.18)", pulse: "6.5s" },
    reaction: "听起来你已经很努力了，却像一拳打在棉花上——付出了、在意了，却没有被对方接住。这种委屈不是因为你脆弱，而是因为你真的很在乎。",
    framework: "非暴力沟通与依恋需要",
    professionalView: "委屈常常来自“我很在意，但对方没看见”的连接断裂。依恋视角里，人需要被回应、被重视；当表达没有得到回应，我们会先怀疑自己是不是不重要。把感受和需要分开说出来，能帮你既守住自己，也让对方更可能听懂。",
    guidance: [
      { title: "分清事实与解读", detail: "写下对方具体做了什么、你当时的感受和需要，避免把一次没回应等同于“我不重要”。" },
      { title: "用“我”开头表达", detail: "把“你从来不在乎”换成“那时我说话你没回应，我有点难过，我希望被你听见”。" },
    ],
    technique: { name: "观察-感受-需要-请求", steps: ["说出具体观察，不评价", "说出你的感受", "说出背后的需要", "提出一个具体、可执行的请求"] },
    need: "被看见与被重视",
    question: "这件事里，你最希望对方（或你自己）听见你的哪一句话？",
  },
  {
    label: "愤怒",
    tone: "先站在你这边，再一起守住边界",
    bodyCue: "姿态稳了一些，像在替你挡住风",
    ambience: { glow: "#ffb27d", layer: "rgba(190, 96, 58, 0.30)", soft: "rgba(255, 178, 125, 0.18)", pulse: "4.4s" },
    reaction: "听起来有件事越过了你的底线。愤怒不是坏情绪，它在替你提醒：有些东西对你很重要，不该被这样对待。我们先不压住它，也不让它伤到你，一起看看它想守住什么。",
    framework: "情绪功能与边界",
    professionalView: "愤怒是一种有功能的情绪：它在告诉我们边界或价值被侵犯了，同时也会带来肾上腺素上升，让人更想立刻反击。先给自己一点时间降温，再把愤怒翻译成清晰的边界和请求，会比硬忍或爆发都更有力量。",
    guidance: [
      { title: "先降温再表达", detail: "离开现场 5 分钟、用冷水洗把脸或缓慢呼气，等情绪强度从 5 降到 3 再沟通。" },
      { title: "把愤怒翻译成边界", detail: "问自己：我不能接受的具体行为是什么？我希望对方以后怎么做？用一句明确的话说出来。" },
    ],
    technique: { name: "暂停-命名-表达三步", steps: ["先暂停，做 3 次慢呼气", "给情绪命名：“我现在很生气，因为…”", "说出边界和具体请求，不攻击人格"] },
    need: "尊重与边界",
    question: "如果愤怒能替你说话，它最想对谁、说什么？你真正想守住的边界是哪一条？",
  },
  {
    label: "难过",
    tone: "不催你振作，先陪你待一会儿",
    bodyCue: "安静地陪在旁边，没有催促",
    ambience: { glow: "#9fb8e8", layer: "rgba(76, 96, 148, 0.34)", soft: "rgba(159, 184, 232, 0.18)", pulse: "7.2s" },
    reaction: "听起来你正在经历一段不好受的失落。难过不需要马上被修好，它更像是在提醒你：有些东西、有些人、有些期待，对你很重要。你可以在这里慢一点。",
    framework: "接纳与自我关怀",
    professionalView: "面对失去或失望时，难过是一种正常的哀伤反应，情绪需要被允许流动，而不是被“想开点”堵回去。自我关怀研究也发现，对自己温和一点，比苛责自己更快恢复行动力——接纳不等于认输，而是先让自己站稳。",
    guidance: [
      { title: "允许情绪存在", detail: "给自己 10 分钟不被打扰的时间，允许难过、想哭或发一会儿呆，不急着评价自己。" },
      { title: "像安慰朋友一样说话", detail: "写下你会对同样处境的朋友说的一句话，再原样对自己说一遍。" },
    ],
    technique: { name: "自我关怀三句话", steps: ["承认：“这真的很难。”", "共通人性：“很多人也会这样。”", "善意：“我愿意对自己温和一点。”"] },
    need: "被安慰与安全空间",
    question: "如果此刻可以允许自己难过一会儿，你最想对现在的自己说一句什么？",
  },
  {
    label: "孤独",
    tone: "先让你知道，这里有人",
    bodyCue: "把灯光调暖了一点，坐在你旁边",
    ambience: { glow: "#b6c6ff", layer: "rgba(84, 102, 166, 0.32)", soft: "rgba(182, 198, 255, 0.16)", pulse: "6.8s" },
    reaction: "听起来你身边也许有人，但真正被理解的感觉很少。孤独不是你有问题，而是“想被看见、被接住”的需要暂时没有被回应。此刻至少在这里，你不是一个人在扛。",
    framework: "依恋与连接",
    professionalView: "孤独感常常和“连接需要未被满足”有关，而不仅仅是身边有没有人。它会让人更想退缩，但退缩又会让孤独加重。从小处重新建立连接——一个可信的人、一句真实的表达——比强迫自己合群更有效。",
    guidance: [
      { title: "找一个低负担的连接", detail: "给一个相对可信的人发一条简短消息，不必解释全部，只说“最近有点闷，想和你说句话”。" },
      { title: "先和自己连接", detail: "做一件能感到被照顾的小事：热水澡、热饮、整理房间的一角，让自己先收到一点温度。" },
    ],
    technique: { name: "连接小步", steps: ["写下一个让你感到相对安全的人", "想一句今天就能发出的简单问候", "发出后记录对方回应和自己的感受"] },
    need: "被理解与归属感",
    question: "最近一次让你觉得“有人懂我”是什么时候？你身边有哪一个相对可信的人？",
  },
  {
    label: "疲惫",
    tone: "先允许你停下来",
    bodyCue: "把节奏放慢，像陪你一起卸下肩上的包",
    ambience: { glow: "#ffd9a1", layer: "rgba(160, 118, 76, 0.28)", soft: "rgba(255, 217, 161, 0.18)", pulse: "8s" },
    reaction: "听起来你已经撑了很久，身体和心理都在提醒你：电量见底了。现在不一定要更努力，可能更需要被允许停一下。我们先把要求放低一点。",
    framework: "恢复节律与行为激活",
    professionalView: "长期撑着会让神经系统一直处在高消耗状态，注意力、耐心和情绪都会变差。这不是懒或矫情，而是恢复不足。恢复不是等有空才做，而是从很小、今天就能做到的事开始，让身体重新感到一点可控和滋养。",
    guidance: [
      { title: "先减一件非必要的事", detail: "今天挑一件最不紧急的事推迟或请人帮忙，把省下的时间留给休息。" },
      { title: "选一个 5 分钟恢复动作", detail: "闭眼躺一会儿、走到窗边透气、喝杯温水都算；做完只记录“我休息了”，不评价效率。" },
    ],
    technique: { name: "能量盘点三格", steps: ["写下今天最消耗你的两件事", "写下一件能让你稍微回血的小事", "把这件事排进今天剩下的时间"] },
    need: "休息与恢复",
    question: "今天如果只做一件让自己省力一点的事，你会选什么？",
  },
  {
    label: "复杂",
    tone: "允许这些感受同时存在",
    bodyCue: "安静地听，没有打断你的矛盾",
    ambience: { glow: "#d1b8ee", layer: "rgba(112, 92, 146, 0.32)", soft: "rgba(209, 184, 238, 0.18)", pulse: "6s" },
    reaction: "听起来这件事不是一句“好”或“不好”能概括的。你可能同时感到难过、生气、舍不得，甚至有点说不清——这些感受可以同时成立，不需要急着挑一个正确的。",
    framework: "认知行为与接纳",
    professionalView: "当几种情绪同时出现，大脑会更容易陷入反刍，因为每个声音都想被听见。接纳视角不要求你马上解决矛盾，而是先承认“我同时有这些感受”，再分别看见每一种感受背后的需要，选择会慢慢变清楚。",
    guidance: [
      { title: "把感受分栏", detail: "写下这件事里你同时有的两三种感受，以及每一种感受分别想告诉你什么。" },
      { title: "先照顾最响的那个声音", detail: "挑一个此刻最强的感受，只对它做一件小事：写一句、说出来，或先做个稳定身体的动作。" },
    ],
    technique: { name: "情绪分栏", steps: ["左边写我现在的感受", "右边写这个感受背后的需要", "圈出今天最想先照顾的一个"] },
    need: "被理解与清晰感",
    question: "如果把这些感受分开看，哪一种最需要先被照顾？",
  },
  {
    label: "说不清",
    tone: "慢慢来，先不急着命名",
    bodyCue: "不急不催，等你慢慢找词",
    ambience: { glow: "#c5c9d8", layer: "rgba(106, 106, 128, 0.28)", soft: "rgba(197, 201, 216, 0.16)", pulse: "7s" },
    reaction: "说不清也没关系。很多情绪在还没被命名之前，就是一团堵在胸口的东西。我们可以先不找准确的词，只看看它在身体的哪个位置、是重还是轻。",
    framework: "情绪命名与具身觉察",
    professionalView: "心理学里把“给情绪起名字”叫作情绪标记，它能降低情绪的模糊感和强度。说不清往往不是没有感受，而是感受太多或太快；从身体感觉入手，再慢慢找一个最接近的词，会比逼自己“想明白”更容易开始。",
    guidance: [
      { title: "从身体开始找线索", detail: "感受一下胸口、肩膀、胃或喉咙哪里最紧，把注意力放在那里缓慢呼吸 30 秒。" },
      { title: "先选一个接近的词", detail: "不用精确：是“闷”“慌”“堵”还是“空”？写下来，看看说出来后身体有没有一点变化。" },
    ],
    technique: { name: "身体扫描命名", steps: ["从头到脚快速扫一遍身体", "记下最明显的一两个感觉", "给这个感觉选一个最接近的词"] },
    need: "被允许与自我理解",
    question: "如果给此刻的感觉一个形状、温度或颜色，它会是什么样？",
  },
];

export const PSYCHOLOGY_EMOTION_LABELS = PSYCHOLOGY_EMOTIONS.map((item) => item.label);

const EMOTION_ALIASES = {
  紧张: "焦虑", 担心: "焦虑", 害怕: "焦虑", 恐慌: "焦虑", 烦躁: "焦虑", 内耗: "焦虑",
  生气: "愤怒", 气愤: "愤怒", 恼火: "愤怒", 火大: "愤怒",
  伤心: "难过", 低落: "难过", 失落: "难过", 悲伤: "难过", 想哭: "难过",
  孤单: "孤独", 寂寞: "孤独",
  累: "疲惫", 心累: "疲惫", 无力: "疲惫", 撑不住: "疲惫", 耗竭: "疲惫",
  郁闷: "复杂", 矛盾: "复杂", 混乱: "复杂", 纠结: "复杂",
  不知: "说不清", 模糊: "说不清",
};

const EMOTION_KEYWORDS = [
  ["焦虑", /(焦虑|紧张|担心|害怕|恐慌|心慌|失眠|睡不着|万一|停不下来|反复想|内耗|烦躁)/],
  ["委屈", /(委屈|不被理解|没被看见|付出了|被误会|被冤枉|不被重视)/],
  ["愤怒", /(愤怒|生气|气死|火大|恼火|凭什么|过分|忍不了|越想越气)/],
  ["难过", /(难过|伤心|低落|失落|悲伤|想哭|哭了|心里空)/],
  ["孤独", /(孤独|孤单|一个人|没人懂|没人陪|寂寞)/],
  ["疲惫", /(疲惫|好累|很累|心累|累死|没力气|撑不住|耗尽|不想动)/],
  ["复杂", /(复杂|矛盾|纠结|又爱又恨|说不清道不明|不知道该怎么办)/],
];

export const PSYCHOLOGY_EMPTY_REFLECTION = {
  fact: "",
  feeling: "",
  body: "",
  interpretation: "",
  need: "",
  perspective: "",
  action: "",
  insight: "",
};

export function getPsychologyScene(sceneId) {
  return PSYCHOLOGY_SCENES.find((scene) => scene.id === sceneId) || PSYCHOLOGY_SCENES[0];
}

export function getSceneMode(mode) {
  return PSYCHOLOGY_SCENE_MODES[mode] || PSYCHOLOGY_SCENE_MODES.reflect;
}

export function normalizeEmotionLabel(value) {
  const label = String(value || "").trim();
  if (!label) return "";
  if (PSYCHOLOGY_EMOTION_LABELS.includes(label)) return label;
  if (EMOTION_ALIASES[label]) return EMOTION_ALIASES[label];
  const matched = PSYCHOLOGY_EMOTION_LABELS.find((item) => label.includes(item));
  if (matched) return matched;
  const aliasKey = Object.keys(EMOTION_ALIASES).find((key) => label.includes(key));
  return aliasKey ? EMOTION_ALIASES[aliasKey] : "";
}

export function detectSceneEmotion(text) {
  const content = String(text || "");
  for (const [label, pattern] of EMOTION_KEYWORDS) {
    if (pattern.test(content)) return label;
  }
  return "";
}

export function getEmotionProfile(label, fallbackLabel = "复杂") {
  const normalized = normalizeEmotionLabel(label) || normalizeEmotionLabel(fallbackLabel);
  return PSYCHOLOGY_EMOTIONS.find((item) => item.label === normalized)
    || PSYCHOLOGY_EMOTIONS.find((item) => item.label === "复杂");
}

export function sceneOpening(sceneOrId, mode) {
  const scene = typeof sceneOrId === "string" ? getPsychologyScene(sceneOrId) : getPsychologyScene(sceneOrId?.id);
  const key = getSceneMode(mode).key;
  return scene.opening?.[key] || scene.opening?.reflect || "";
}
