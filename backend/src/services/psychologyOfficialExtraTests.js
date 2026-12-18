// 权威题库扩展：SDS、SAS、PHQ-2、SCL-90 简化版、MMPI/EPQ/MBTI/九型风格自评、
// 韦氏/瑞文风格原创认知任务，以及五套非标准化趣味测试。
// 受版权或施测限制的正式量表不复制原题；仅提供原创/框架性自评，页面会明确标注。
const SCALE_0_3 = [
  { label: "完全没有", value: 0 },
  { label: "有几天", value: 1 },
  { label: "一半以上时间", value: 2 },
  { label: "几乎每天", value: 3 },
];
const SCALE_1_4 = [
  { label: "没有或很少", value: 1 },
  { label: "有时", value: 2 },
  { label: "经常", value: 3 },
  { label: "总是", value: 4 },
];
const SCALE_1_5 = [
  { label: "很不符合", value: 1 },
  { label: "比较不符合", value: 2 },
  { label: "不确定", value: 3 },
  { label: "比较符合", value: 4 },
  { label: "很符合", value: 5 },
];
const CHOICE = [
  { label: "A", value: "A" },
  { label: "B", value: "B" },
  { label: "C", value: "C" },
  { label: "D", value: "D" },
];

const sdsQuestions = [
  ["sds1", "我觉得闷闷不乐，情绪低沉"],
  ["sds2", "我觉得一天之中早晨最好", true],
  ["sds3", "我一阵阵哭出来或想哭"],
  ["sds4", "我晚上睡眠不好"],
  ["sds5", "我吃得跟平常一样多", true],
  ["sds6", "我与异性接触时和以往一样感到愉快", true],
  ["sds7", "我发觉我的体重在下降"],
  ["sds8", "我有便秘的苦恼"],
  ["sds9", "我心跳比平时快"],
  ["sds10", "我无缘无故地感到疲乏"],
  ["sds11", "我的头脑跟平常一样清楚", true],
  ["sds12", "我觉得经常做的事情并没有困难", true],
  ["sds13", "我觉得不安而平静不下来"],
  ["sds14", "我对将来抱有希望", true],
  ["sds15", "我比平常容易生气激动"],
  ["sds16", "我觉得作出决定是容易的", true],
  ["sds17", "我觉得自己是个有用的人，有人需要我", true],
  ["sds18", "我的生活过得很有意思", true],
  ["sds19", "我认为如果我死了别人会生活得好些"],
  ["sds20", "平常感兴趣的事我仍然照样感兴趣", true],
].map(([id, text, reverse]) => ({ id, text, dimension: "抑郁体验", ...(reverse ? { reverse: true } : {}) }));

const sasQuestions = [
  ["sas1", "我觉得比平常容易紧张和着急"],
  ["sas2", "我无缘无故地感到害怕"],
  ["sas3", "我容易心里烦乱或觉得惊恐"],
  ["sas4", "我觉得我可能将要发疯"],
  ["sas5", "我觉得一切都很好，也不会发生什么不幸", true],
  ["sas6", "我手脚发抖打颤"],
  ["sas7", "我因为头痛、颈痛和背痛而苦恼"],
  ["sas8", "我感觉容易衰弱和疲乏"],
  ["sas9", "我觉得心平气和，并且容易安静坐着", true],
  ["sas10", "我觉得心跳得很快"],
  ["sas11", "我因为一阵阵头晕而苦恼"],
  ["sas12", "我有晕倒发作，或觉得要晕倒似的"],
  ["sas13", "我呼气吸气都感到很容易", true],
  ["sas14", "我手脚麻木和刺痛"],
  ["sas15", "我因为胃痛和消化不良而苦恼"],
  ["sas16", "我常常要小便"],
  ["sas17", "我的手常常是干燥温暖的", true],
  ["sas18", "我脸红发热"],
  ["sas19", "我容易入睡并且一夜睡得很好", true],
  ["sas20", "我做噩梦"],
].map(([id, text, reverse]) => ({ id, text, dimension: "焦虑体验", ...(reverse ? { reverse: true } : {}) }));

const sclDimensions = [
  ["somatization", "躯体化", "身体紧张与不适感", "你可能把压力更多放在身体上，先照顾睡眠、呼吸和肌肉放松。", "身体状态相对平稳，继续留意压力和休息。"],
  ["obsessive", "强迫倾向", "反复检查、反复想的倾向", "你对自己要求较高，容易反复确认；给检查设一个截止点。", "你比较能从反复确认里抽身。"],
  ["interpersonal", "人际敏感", "在意评价与关系信号", "你对关系信号很敏锐，先区分事实和猜测，再决定要不要回应。", "你不太容易被他人评价牵动。"],
  ["depression", "抑郁体验", "低落、兴趣与动力", "近期低落感值得认真照顾；如果持续影响生活，寻求专业支持。", "低落感不突出，继续保留恢复和支持。"],
  ["anxiety", "焦虑体验", "紧张、担忧与身体警觉", "先减少刺激、规律睡眠，给自己几个可用的缓冲动作。", "焦虑感相对可控。"],
  ["hostility", "敌对体验", "易怒、想争执或防御", "愤怒可能在保护边界；把事实和情绪分开说，能减少误伤。", "你不太容易被敌对感带走。"],
  ["phobic", "恐怖回避", "对特定场景的害怕与回避", "先从小剂量接触或有人陪同开始，不强迫自己一次面对。", "目前回避感不明显。"],
  ["paranoid", "偏执体验", "对被针对、难以信任的感受", "先收集可验证的信息，再决定信任程度；不要用猜测替代沟通。", "你比较能保持信任与核实之间的平衡。"],
  ["alienation", "疏离体验", "与现实、他人或自己的距离感", "如果疏离感持续或让你害怕，建议尽快联系专业心理/医疗人员。", "你目前与现实的连接感较稳定。"],
];

const mmpiDimensions = [
  ["stability", "情绪稳定", "压力下的情绪波动与恢复", "你近期情绪起伏可能较大，先减负和建立恢复节奏。", "你比较能在压力下保持稳定。"],
  ["adjustment", "社会适应", "在人际与环境中的适应感", "你可能在一些场合感到不适应；先找一个安全的小环境练习表达。", "你比较能适应不同环境。"],
  ["trust", "信任合作", "对他人的信任与合作意愿", "你可能比较谨慎；先从小范围、可验证的合作开始。", "你较愿意相信合作。"],
  ["control", "冲动控制", "行动前的停顿与自我约束", "你可能容易先行动后后悔；重要决定先留一晚。", "你比较能控制冲动。"],
];
const epqDimensions = [
  ["extraversion", "外向 E", "社交活力与表达", "你更偏外向，容易从互动中获得能量。", "你更偏内向，独处能帮你恢复。"],
  ["neuroticism", "神经质 N", "情绪波动与敏感", "你对压力和情绪变化较敏感，需要稳定的恢复方式。", "你情绪起伏相对平稳。"],
  ["psychoticism", "精神质 P", "独立、冒险与人际距离", "你可能更独立、直接，注意表达方式别误伤关系。", "你较温和、愿意贴近关系。"],
  ["lie", "社会赞许 L", "按社会期待作答的倾向", "你可能很在意呈现一个“好”的自己；允许自己有不完美。", "你回答时比较直接、少掩饰。"],
];
const mbtiDimensions = [
  ["EI", "外倾 E / 内倾 I", "能量来源", "E", "I", "你更偏外倾，互动会给你充电。", "你更偏内倾，独处会帮你恢复。"],
  ["SN", "感觉 S / 直觉 N", "信息偏好", "S", "N", "你更关注具体事实与经验。", "你更关注可能性与整体模式。"],
  ["TF", "思考 T / 情感 F", "决策偏好", "T", "F", "你更偏逻辑与原则。", "你更关注关系与价值。"],
  ["JP", "判断 J / 感知 P", "生活节奏", "J", "P", "你更喜欢计划与确定。", "你更喜欢弹性与开放。"],
];
const enneagramDimensions = [
  ["type1", "1号 · 完美型", "原则、标准与改进", "你重视标准和正确，容易对自己要求高。", "你较能放松标准。"],
  ["type2", "2号 · 助人型", "关系、照顾与被需要", "你容易先照顾别人，记得也把自己算进去。", "你较能优先照顾自己。"],
  ["type3", "3号 · 成就型", "目标、效率与形象", "你重视成果和被看见，留意别用成就定义自己。", "你较能放下表现压力。"],
  ["type4", "4号 · 自我型", "感受、独特与意义", "你重视真实和独特，情绪需要被温柔承接。", "你较能稳定地表达感受。"],
  ["type5", "5号 · 思考型", "观察、理解与边界", "你需要空间理解世界，留意别用抽离代替连接。", "你较愿意靠近关系。"],
  ["type6", "6号 · 忠诚型", "安全、准备与信任", "你会提前评估风险，试着区分担心和事实。", "你较能信任当下。"],
  ["type7", "7号 · 活跃型", "可能、体验与自由", "你喜欢新的可能，留意别用忙碌逃开不舒服。", "你较能停下来面对当下。"],
  ["type8", "8号 · 领袖型", "力量、边界与掌控", "你有力量保护自己和他人，表达时留意力度。", "你较能柔软地表达需要。"],
  ["type9", "9号 · 和平型", "和谐、稳定与融合", "你重视和平，留意别为了和谐忽略自己的立场。", "你较能表达不同意见。"],
];

function dims(list, prefix) {
  return list.map(([key, label, description, high, low]) => ({
    key: `${prefix}${key}`,
    label,
    description,
    high,
    low,
    suggestions: ["先记录一个具体场景", "把观察和评价分开", "选一个今天能做的小动作"],
  }));
}

const sclQuestions = sclDimensions.flatMap(([key, label], index) => [
  { id: `scl${index * 2 + 1}`, text: index === 0 ? "最近我容易头痛或身体发紧" : `最近我在「${label}」上感到困扰`, dimension: `scl_${key}` },
  { id: `scl${index * 2 + 2}`, text: index === 0 ? "我容易因为压力出现身体不适" : `「${label}」会影响我的日常状态`, dimension: `scl_${key}` },
]);
const MMPI_ITEMS = {
  stability: ["遇到压力时，我能保持相对稳定", "我能从挫折中慢慢恢复", "我的情绪起伏通常不会持续太久"],
  adjustment: ["我能适应新的环境或节奏", "我在陌生场合能找到自己的位置", "我愿意根据现实调整做法"],
  trust: ["我愿意先给人基本的信任", "我通常能和别人合作", "我较少一开始就怀疑别人的动机"],
  control: ["我能在冲动前停一下", "我做决定时会考虑后果", "我定了计划后通常能坚持一段"],
};
const EPQ_ITEMS = {
  extraversion: ["我通常愿意主动和人互动", "我在人群里比较容易开口", "我喜欢有互动的场合"],
  neuroticism: ["我的情绪容易被外界影响", "遇到压力时我容易紧张", "我会反复担心还没发生的事"],
  psychoticism: ["我做决定时更看重自己的判断", "我不太在意别人怎么看我", "我愿意冒一点风险"],
  lie: ["我很少做错事", "我总是遵守规则", "我从没对别人有过不满"],
};
const MBTI_ITEMS = {
  EI: ["和人互动之后，我通常更有能量", "我喜欢主动开启对话", "独处太久会让我想找人说话", "在人群里我更容易找到状态"],
  SN: ["我更相信具体事实和经验", "我喜欢先看细节再谈整体", "学习时，例子比抽象概念更有帮助", "我做事喜欢按已验证的方法"],
  TF: ["做决定时，我更看重逻辑和一致性", "我能比较直接地指出问题", "我更容易被事实说服，而不是情绪", "冲突里，我倾向先讲清原则"],
  JP: ["我喜欢提前计划", "未完成的事会让我挂心", "我喜欢明确的截止时间", "临时改变计划会让我不太舒服"],
};
const ENNEAGRAM_ITEMS = {
  type1: ["我很容易注意到哪里还不够好", "我对自己有很高的标准"],
  type2: ["我常常先照顾别人的需要", "被需要会让我觉得自己有价值"],
  type3: ["我很在意目标有没有达成", "我希望别人看到我的成果"],
  type4: ["我很在意自己是不是真实", "我的情绪和感受比较细腻"],
  type5: ["我需要空间去理解事情", "我习惯先观察再参与"],
  type6: ["我会提前想好可能的风险", "我需要确定感才比较安心"],
  type7: ["我喜欢新的可能和体验", "我不太喜欢被固定安排"],
  type8: ["我愿意站出来保护自己和别人", "我说话通常比较直接"],
  type9: ["我重视和谐，不喜欢冲突", "我容易顺着别人的安排走"],
};
const mmpiQuestions = Object.entries(MMPI_ITEMS).flatMap(([key, texts], dimensionIndex) =>
  texts.map((text, index) => ({ id: `mmpi${dimensionIndex * 3 + index + 1}`, text, dimension: `mmpi_${key}` }))
);
const epqQuestions = Object.entries(EPQ_ITEMS).flatMap(([key, texts], dimensionIndex) =>
  texts.map((text, index) => ({ id: `epq${dimensionIndex * 3 + index + 1}`, text, dimension: `epq_${key}` }))
);
const mbtiQuestions = Object.entries(MBTI_ITEMS).flatMap(([key, texts], dimensionIndex) =>
  texts.map((text, index) => ({ id: `mbti${dimensionIndex * 4 + index + 1}`, text, dimension: `mbti_${key}` }))
);
const enneagramQuestions = Object.entries(ENNEAGRAM_ITEMS).flatMap(([key, texts], dimensionIndex) =>
  texts.map((text, index) => ({ id: `enn${dimensionIndex * 2 + index + 1}`, text, dimension: `enn_${key}` }))
);

const FUN_DIMENSIONS = {
  social: [
    ["alone", "独处充电", "一个人待着时恢复能量", "你需要独处来整理自己，独处不是孤单。", ["给自己留不被安排的时间"]],
    ["crowd", "人群充电", "和人在一起时被点亮", "互动会给你能量，也记得留一点安静。", ["把社交和恢复交替安排"]],
    ["deep", "深度连接", "少数深入关系", "你更看重被真正理解，而不是认识很多人。", ["约一个能深聊的人"]],
    ["light", "轻量互动", "轻松、低负担的交流", "你需要轻量的陪伴，不必每次都深入。", ["发一条不用回复压力的小消息"]],
  ],
  joy: [
    ["achieve", "成就", "完成目标带来的快乐", "完成感会点亮你，记得把目标拆小。", ["记录今天完成的一件小事"]],
    ["connect", "连接", "被理解和陪伴", "关系会给你能量，也记得先照顾自己。", ["主动约一次真诚的对话"]],
    ["explore", "探索", "新鲜感与好奇心", "新体验会点亮你，给探索留一点空间。", ["尝试一条新的回家路线"]],
    ["calm", "安稳", "秩序、休息与确定感", "安稳会滋养你，不必逼自己一直新鲜。", ["给自己安排一段无输入的休息"]],
    ["create", "创造", "表达和做出东西", "创造会给你能量，允许自己先做一点。", ["用十分钟做一个不完美的小东西"]],
  ],
  decision: [
    ["intuition", "直觉型", "先凭感觉判断", "你的第一感觉是重要雷达，重要决定再用事实核对。", ["先记下第一直觉"]],
    ["analysis", "分析型", "收集信息、比较利弊", "你习惯想清楚再动，给分析设一个截止时间。", ["只保留三个关键变量"]],
    ["action", "行动型", "先做再调整", "你在行动中校准，允许自己边做边改。", ["把决定拆成一次小实验"]],
    ["caution", "谨慎型", "先看风险与最坏情况", "你会认真评估风险，别让谨慎变成不行动。", ["写下最坏情况和应对"]],
  ],
  weather: [
    ["sunny", "晴朗", "能量和心情都比较明亮", "今天的光线不错，适合把一件想做的事往前推一点。", ["把好状态用在一件重要的小事上"]],
    ["cloudy", "多云", "有点闷，但没有下雨", "今天可能不算明亮，也不需要强行开心；先保持节奏。", ["给自己一个低标准的完成"]],
    ["rain", "小雨", "情绪有点低，需要被照顾", "今天适合减负和靠近支持，不必把所有事都做完。", ["允许自己少做一件事"]],
    ["storm", "雷阵雨", "情绪很满，容易爆发", "先离开冲突现场，等身体慢下来再沟通。", ["先做三次慢呼吸"]],
    ["fog", "起雾", "看不清方向，有点迷茫", "今天不急着定论，先收集一条新信息。", ["把担心写下来，再写一个可验证的问题"]],
  ],
  study: [
    ["structure", "结构化", "清晰计划和步骤", "你需要明确的路径，先列一个最小清单。", ["只列三个步骤"]],
    ["explore", "自由探索", "兴趣驱动、边看边学", "你容易被兴趣带走，给探索设一个收束点。", ["先学十分钟，再决定要不要继续"]],
    ["accountability", "同伴监督", "有人一起更容易开始", "找一个同伴约定一个小目标，会比独自硬撑更有效。", ["约一个学习搭子"]],
    ["quiet", "安静独处", "不被打扰的环境", "你需要安静的空间，提前告诉别人你的专注时段。", ["关掉一个通知"]],
    ["feedback", "即时反馈", "看到进展才有动力", "把任务拆成能立刻看到反馈的小块。", ["做一个五分钟能完成的小题"]],
  ],
};

function funTest({ id, title, tagline, category = "趣味测试", dimensions, questions, note }) {
  return {
    id,
    title,
    category,
    group: "趣味娱乐",
    authority: { name: "心栈趣味测试", organization: "非标准化娱乐自评", url: "", note },
    tagline,
    minutes: 2,
    description: "这是一份非标准化趣味测试，答案没有正误，也不作为权威评价；只用来开启自我观察和对话。",
    kind: "scenario",
    scale: CHOICE,
    scoring: "scenario",
    dimensions: dimensions.map(([key, label, description, high, suggestions]) => ({ key, label, description, high, suggestions })),
    questions,
  };
}

const socialQuestions = [
  { id: "soc1", text: "忙完一周，你更想怎么恢复？", options: [{ label: "一个人待着，谁也不见", scores: { alone: 3 } }, { label: "约一群朋友热闹一下", scores: { crowd: 3 } }, { label: "找一个懂我的人深聊", scores: { deep: 3 } }, { label: "刷刷消息，轻松互动就好", scores: { light: 3 } }] },
  { id: "soc2", text: "在聚会上待久了，你通常会？", options: [{ label: "找个角落安静一会儿", scores: { alone: 2, light: 1 } }, { label: "越聊越有精神", scores: { crowd: 3 } }, { label: "和一个人聊到很深", scores: { deep: 3 } }, { label: "和不同的人轻松寒暄", scores: { light: 3 } }] },
  { id: "soc3", text: "你理想中的周末更接近？", options: [{ label: "一个人看书、散步", scores: { alone: 3 } }, { label: "参加一个有活力的活动", scores: { crowd: 3 } }, { label: "和挚友吃一顿慢饭", scores: { deep: 3 } }, { label: "临时约人，轻松走走", scores: { light: 3 } }] },
  { id: "soc4", text: "什么时候你最觉得自己被充电？", options: [{ label: "独处后想清楚了一件事", scores: { alone: 3 } }, { label: "在人群里被气氛点亮", scores: { crowd: 3 } }, { label: "被一个人真正听懂", scores: { deep: 3 } }, { label: "收到一条轻松的小问候", scores: { light: 3 } }] },
];
const joyQuestions = [
  { id: "joy1", text: "最近哪件小事最容易让你开心？", options: [{ label: "完成一个拖了很久的任务", scores: { achieve: 3 } }, { label: "和喜欢的人待在一起", scores: { connect: 3 } }, { label: "发现一个新地方或新想法", scores: { explore: 3 } }, { label: "一个人在熟悉的角落休息", scores: { calm: 3 } }] },
  { id: "joy2", text: "如果有一小时完全属于你，你会？", options: [{ label: "推进一个目标", scores: { achieve: 3 } }, { label: "约人聊聊天", scores: { connect: 3 } }, { label: "去没去过的地方", scores: { explore: 3 } }, { label: "做点手工、写点东西", scores: { create: 3 } }] },
  { id: "joy3", text: "什么最容易让你恢复能量？", options: [{ label: "看到进度条往前走", scores: { achieve: 3 } }, { label: "被理解、被回应", scores: { connect: 3 } }, { label: "新鲜感和好奇心", scores: { explore: 3 } }, { label: "秩序和安静的休息", scores: { calm: 3 } }] },
  { id: "joy4", text: "你更愿意把周末花在？", options: [{ label: "完成一个计划", scores: { achieve: 3 } }, { label: "和重要的人相处", scores: { connect: 3 } }, { label: "尝试没做过的事", scores: { explore: 3 } }, { label: "做一件有创造感的小东西", scores: { create: 3 } }] },
];
const decisionQuestions = [
  { id: "dec1", text: "面对一个选择，你通常会？", options: [{ label: "先凭第一感觉", scores: { intuition: 3 } }, { label: "列清单比较利弊", scores: { analysis: 3 } }, { label: "先做起来再看", scores: { action: 3 } }, { label: "先想最坏情况", scores: { caution: 3 } }] },
  { id: "dec2", text: "信息不够时，你更可能？", options: [{ label: "相信身体的反应", scores: { intuition: 3 } }, { label: "继续查资料", scores: { analysis: 3 } }, { label: "先试一个小步", scores: { action: 3 } }, { label: "等更多确定感", scores: { caution: 3 } }] },
  { id: "dec3", text: "做完决定后，你常会？", options: [{ label: "回想当时的感觉", scores: { intuition: 3 } }, { label: "复盘分析是否合理", scores: { analysis: 3 } }, { label: "直接进入执行", scores: { action: 3 } }, { label: "担心有没有漏掉风险", scores: { caution: 3 } }] },
  { id: "dec4", text: "别人说你做决定时？", options: [{ label: "很快，像有雷达", scores: { intuition: 3 } }, { label: "想得很细", scores: { analysis: 3 } }, { label: "说做就做", scores: { action: 3 } }, { label: "很谨慎", scores: { caution: 3 } }] },
];
const weatherQuestions = [
  { id: "wea1", text: "如果今天的心情是一种天气，更像？", options: [{ label: "晴朗", scores: { sunny: 3 } }, { label: "多云", scores: { cloudy: 3 } }, { label: "小雨", scores: { rain: 3 } }, { label: "雷阵雨", scores: { storm: 3 } }] },
  { id: "wea2", text: "今天身体的感受更像？", options: [{ label: "轻快、有劲", scores: { sunny: 3 } }, { label: "有点闷、提不起劲", scores: { cloudy: 3 } }, { label: "想缩起来、需要照顾", scores: { rain: 3 } }, { label: "紧绷、容易炸", scores: { storm: 3 } }] },
  { id: "wea3", text: "今天脑子里更常出现？", options: [{ label: "可以，我能应付", scores: { sunny: 3 } }, { label: "有点模糊，说不清", scores: { fog: 3 } }, { label: "反复想同一件事", scores: { rain: 3 } }, { label: "想争辩或逃离", scores: { storm: 3 } }] },
  { id: "wea4", text: "今晚你最需要的是？", options: [{ label: "庆祝一下今天的好状态", scores: { sunny: 3 } }, { label: "安静地缓一缓", scores: { cloudy: 3 } }, { label: "被温柔地接住", scores: { rain: 3 } }, { label: "先离开压力现场", scores: { storm: 3 } }] },
];
const studyQuestions = [
  { id: "stu1", text: "开始学习前，你更需要？", options: [{ label: "一份清晰计划", scores: { structure: 3 } }, { label: "一个感兴趣的问题", scores: { explore: 3 } }, { label: "有人一起开始", scores: { accountability: 3 } }, { label: "不被打扰的空间", scores: { quiet: 3 } }] },
  { id: "stu2", text: "学不进去时，什么最有用？", options: [{ label: "把任务拆成步骤", scores: { structure: 3 } }, { label: "换个有趣的角度", scores: { explore: 3 } }, { label: "找人监督一下", scores: { accountability: 3 } }, { label: "关掉通知，安静十分钟", scores: { quiet: 3 } }] },
  { id: "stu3", text: "你更喜欢哪种反馈？", options: [{ label: "完成清单打勾", scores: { structure: 3 } }, { label: "发现新的理解", scores: { explore: 3 } }, { label: "有人陪我复盘", scores: { accountability: 3 } }, { label: "马上看到结果", scores: { feedback: 3 } }] },
  { id: "stu4", text: "理想的学习搭子会？", options: [{ label: "帮我排计划", scores: { structure: 3 } }, { label: "陪我探索兴趣", scores: { explore: 3 } }, { label: "提醒我别拖延", scores: { accountability: 3 } }, { label: "安静地各学各的", scores: { quiet: 3 } }] },
];

export const OFFICIAL_EXTRA_TESTS = [
  {
    id: "official_phq2", title: "PHQ-2 情绪快速筛查", category: "心理健康与情绪量表", group: "权威量表",
    authority: { name: "Patient Health Questionnaire-2 (PHQ-2)", organization: "Kroenke, Spitzer & Williams", url: "https://www.phqscreeners.com/", note: "公开的两题情绪快速筛查，只用于初筛，不用于诊断。" },
    tagline: "两句话，快速看看最近的情绪", minutes: 1,
    description: "过去两周，低落和兴趣下降出现的频率。分数只作初筛参考。",
    kind: "likert", scale: SCALE_0_3, scoring: "total", max_total: 6,
    questions: [
      { id: "phq2a", text: "做事时提不起劲或没有兴趣", dimension: "兴趣" },
      { id: "phq2b", text: "感到心情低落、沮丧或绝望", dimension: "低落" },
    ],
    bands: [
      { max: 2, key: "low", label: "较低", summary: "快速筛查分数较低；继续留意睡眠、压力和恢复。" },
      { max: 6, key: "watch", label: "值得关注", summary: "出现了情绪困扰信号，建议用完整量表或和专业人士进一步评估。" },
    ],
  },
  {
    id: "official_sds", title: "SDS 抑郁自评量表", category: "心理健康与情绪量表", group: "权威量表",
    authority: { name: "Zung Self-Rating Depression Scale (SDS)", organization: "William W. K. Zung", url: "https://www.apa.org/", note: "公开自评量表框架；本页采用常用中文题项，正式解释请由专业人员完成。" },
    tagline: "过去一周，抑郁体验影响了多少", minutes: 5,
    description: "20 个题项覆盖情绪、睡眠、食欲、精力、自我评价与兴趣；分数不是诊断。",
    kind: "likert", scale: SCALE_1_4, scoring: "total", total_multiplier: 1.25, max_total: 100,
    questions: sdsQuestions, safety_item: "sds19",
    bands: [
      { max: 49, key: "normal", label: "正常范围", summary: "当前自评分数在常见范围内；继续照顾睡眠、支持和恢复。" },
      { max: 59, key: "mild", label: "轻度", summary: "出现了一些抑郁体验，建议观察并增加支持。" },
      { max: 69, key: "moderate", label: "中度", summary: "困扰已经比较明显，建议联系心理咨询或医疗专业人员评估。" },
      { max: 100, key: "severe", label: "重度", summary: "分数较高，请优先寻求专业帮助；如果影响安全，立即联系身边人和急救资源。" },
    ],
  },
  {
    id: "official_sas", title: "SAS 焦虑自评量表", category: "心理健康与情绪量表", group: "权威量表",
    authority: { name: "Zung Self-Rating Anxiety Scale (SAS)", organization: "William W. K. Zung", url: "https://www.apa.org/", note: "公开自评量表框架；本页采用常用中文题项，正式解释请由专业人员完成。" },
    tagline: "过去一周，焦虑在身体和心里占了多少", minutes: 5,
    description: "20 个题项覆盖紧张、害怕、心慌、头晕、睡眠与身体不适；分数不是诊断。",
    kind: "likert", scale: SCALE_1_4, scoring: "total", total_multiplier: 1.25, max_total: 100,
    questions: sasQuestions,
    bands: [
      { max: 49, key: "normal", label: "正常范围", summary: "当前自评分数在常见范围内；继续保留放松和恢复习惯。" },
      { max: 59, key: "mild", label: "轻度", summary: "有一些焦虑信号，先观察触发场景与睡眠。" },
      { max: 69, key: "moderate", label: "中度", summary: "焦虑已影响日常，建议练习放松并考虑专业支持。" },
      { max: 100, key: "severe", label: "重度", summary: "焦虑负担较重，建议尽快联系专业心理或医疗人员。" },
    ],
  },
  {
    id: "official_scl90", title: "SCL-90 九维简化自评", category: "心理健康与情绪量表", group: "权威量表",
    authority: { name: "SCL-90 九维框架（简化原创）", organization: "Derogatis SCL-90 框架启发", url: "https://www.pearsonassessments.com/", note: "完整 SCL-90 为受版权/施测限制的 90 项量表；本页仅保留九维框架的简化原创题，不是完整官方版本。" },
    tagline: "九个维度，看看最近哪里更紧", minutes: 4,
    description: "用 18 道原创简化题观察躯体、强迫、人际、抑郁、焦虑、敌对、恐怖、偏执与疏离体验；不是 90 项完整版，也不做诊断。",
    kind: "likert", scale: SCALE_1_5, scoring: "dimension",
    questions: sclQuestions, dimensions: dims(sclDimensions, "scl_"),
  },
  {
    id: "official_mmpi", title: "MMPI 风格人格剖面（非临床简版）", category: "人格测试", group: "权威框架",
    authority: { name: "MMPI 多维人格框架（非临床原创）", organization: "Minnesota Multiphasic Personality Inventory 框架启发", url: "https://www.pearsonassessments.com/", note: "MMPI 为受版权和施测限制的正式测验；本页不复制原题，只用原创题观察情绪稳定、社会适应、信任与冲动控制，不是临床评估。" },
    tagline: "多维度看看自己在压力下的样子", minutes: 4,
    description: "12 道原创题观察四个日常维度；不是 MMPI 正式题本，也不能用于临床判断。",
    kind: "likert", scale: SCALE_1_5, scoring: "dimension",
    questions: mmpiQuestions, dimensions: dims(mmpiDimensions, "mmpi_"),
  },
  {
    id: "official_epq", title: "EPQ 人格问卷（简版参考）", category: "人格测试", group: "权威框架",
    authority: { name: "Eysenck Personality Questionnaire 框架（原创简版）", organization: "Hans Eysenck 人格理论启发", url: "https://www.psychometrica.org/", note: "EPQ 正式题本受版权限制；本页为原创简版参考，不是官方 EPQ，也不做临床判断。" },
    tagline: "外向、情绪敏感、独立与作答风格", minutes: 3,
    description: "12 道原创题观察 E/N/P/L 四个维度；只用于自我观察。",
    kind: "likert", scale: SCALE_1_5, scoring: "dimension",
    questions: epqQuestions, dimensions: dims(epqDimensions, "epq_"),
  },
  {
    id: "official_mbti", title: "MBTI 风格四维偏好（非官方简版）", category: "人格测试", group: "权威框架",
    authority: { name: "四维偏好框架（非官方原创）", organization: "MBTI 风格框架启发", url: "https://www.myersbriggs.org/", note: "MBTI 为商标化测评；本页不复制官方题本，只提供原创四维偏好自评，不作为职业或人格判决。" },
    tagline: "四个维度，看看你更习惯怎样使用自己", minutes: 4,
    description: "16 道原创题观察 E/I、S/N、T/F、J/P 四个偏好维度；结果只作娱乐与自我观察。",
    kind: "likert", scale: SCALE_1_5, scoring: "dimension", type_code_from_dimensions: true,
    questions: mbtiQuestions,
    dimensions: mbtiDimensions.map(([key, label, , highCode, lowCode, high, low]) => ({
      key: `mbti_${key}`, label, description: "四维偏好之一", high, low, high_code: highCode, low_code: lowCode, suggestions: ["记录一个具体场景", "把偏好当作倾向，不当作限制"],
    })),
  },
  {
    id: "official_enneagram", title: "九型人格偏好探索（非官方）", category: "人格测试", group: "权威框架",
    authority: { name: "九型人格框架（非官方原创）", organization: "Enneagram 传统框架启发", url: "", note: "九型人格版本众多、缺乏统一官方题本；本页为原创偏好探索，不作类型判决。" },
    tagline: "九种动机，不是九个标签", minutes: 4,
    description: "18 道原创题观察九种动机倾向；结果只作自我观察和对话起点。",
    kind: "likert", scale: SCALE_1_5, scoring: "dimension",
    questions: enneagramQuestions, dimensions: dims(enneagramDimensions, "enn_"),
  },
  {
    id: "official_wechsler", title: "韦氏认知框架小测（原创）", category: "智力与认知测验", group: "趣味认知",
    authority: { name: "Wechsler 认知框架启发（原创题项）", organization: "David Wechsler 认知评估框架", url: "https://www.pearsonassessments.com/", note: "韦氏智力量表为受版权和施测限制的专业工具；本页为原创小题，不是 IQ 测验，也不能替代专业评估。" },
    tagline: "语言、数量、知觉与记忆的小练习", minutes: 3,
    description: "6 道原创题观察语言理解、数量、知觉推理与工作记忆的一小段表现。",
    kind: "choice", scale: CHOICE, scoring: "correct",
    questions: [
      { id: "wch1", text: "下面哪个词与「谨慎」最接近？", options: ["小心", "快速", "热闹", "随意"], answer: "A", dimension: "语言理解" },
      { id: "wch2", text: "一件商品原价 80 元，打七五折后是多少？", options: ["60 元", "65 元", "70 元", "75 元"], answer: "A", dimension: "数量" },
      { id: "wch3", text: "请记住这串数字：3 8 1 5 9。下面哪一串相同？", options: ["3 8 1 9 5", "3 8 1 5 9", "3 1 8 5 9", "8 3 1 5 9"], answer: "B", dimension: "工作记忆" },
      { id: "wch4", text: "图形序列：圆、方、三角、圆、方、？", options: ["圆", "方", "三角", "无法判断"], answer: "C", dimension: "知觉推理" },
      { id: "wch5", text: "苹果和香蕉都属于？", options: ["水果", "蔬菜", "坚果", "主食"], answer: "A", dimension: "语言理解" },
      { id: "wch6", text: "如果 A=1、B=2、C=3，那么 C+A=？", options: ["3", "4", "5", "6"], answer: "B", dimension: "数量" },
    ],
    bands: [
      { max: 2, key: "warmup", label: "热身中", summary: "这次表现可能受状态影响，只当一次大脑热身。" },
      { max: 4, key: "steady", label: "状态不错", summary: "你在部分题型上表现稳定，可以观察自己的强项。" },
      { max: 6, key: "sharp", label: "今天很专注", summary: "这次完成度较高；这不等于 IQ，也不代表能力上限。" },
    ],
  },
  {
    id: "official_raven", title: "瑞文推理风格小测（原创矩阵）", category: "智力与认知测验", group: "趣味认知",
    authority: { name: "Raven 推理框架启发（原创题项）", organization: "Raven Progressive Matrices 框架", url: "https://www.pearsonassessments.com/", note: "瑞文推理测验为受版权保护的专业工具；本页为原创数字/图形推理题，不复制原题，不是 IQ 诊断。" },
    tagline: "找规律、看关系、做一次大脑体操", minutes: 4,
    description: "6 道原创模式与推理题，观察模式识别、序列推理和空间关系；不是瑞文标准测验。",
    kind: "choice", scale: CHOICE, scoring: "correct",
    questions: [
      { id: "rav1", text: "1、4、9、16、？", options: ["20", "25", "30", "36"], answer: "B", dimension: "模式识别" },
      { id: "rav2", text: "A、C、F、J、？", options: ["M", "N", "O", "P"], answer: "C", dimension: "序列推理" },
      { id: "rav3", text: "3、6、11、18、？", options: ["24", "25", "27", "30"], answer: "C", dimension: "序列推理" },
      { id: "rav4", text: "手 : 手套 :: 脚 : ？", options: ["袜子", "鞋子", "桌子", "地板"], answer: "B", dimension: "关系推理" },
      { id: "rav5", text: "2、3、5、8、13、？", options: ["18", "20", "21", "24"], answer: "C", dimension: "模式识别" },
      { id: "rav6", text: "一个正方形顺时针旋转 90° 后，上下边会变成？", options: ["左右边", "仍然上下边", "对角线", "无法判断"], answer: "A", dimension: "空间关系" },
    ],
    bands: [
      { max: 2, key: "warmup", label: "热身中", summary: "这次可能受状态影响，不据此评价能力。" },
      { max: 4, key: "steady", label: "状态不错", summary: "你在部分题型上找到了规律。" },
      { max: 6, key: "sharp", label: "今天很专注", summary: "这次完成度较高；只是一次小练习。" },
    ],
  },
  funTest({
    id: "fun_social_battery", title: "你的社交充电方式", tagline: "人群、独处、深聊还是轻互动",
    dimensions: FUN_DIMENSIONS.social,
    questions: socialQuestions,
    note: "社交充电方式没有好坏；它只描述你在什么互动里更容易恢复。",
  }),
  funTest({
    id: "fun_joy_source", title: "你的快乐能量来源", tagline: "成就、连接、探索、安稳还是创造",
    dimensions: FUN_DIMENSIONS.joy,
    questions: joyQuestions,
    note: "快乐来源不是固定答案，会随阶段变化；用来自我观察和安排生活。",
  }),
  funTest({
    id: "fun_decision_style", title: "你的决策风格", tagline: "直觉、分析、行动还是谨慎",
    dimensions: FUN_DIMENSIONS.decision,
    questions: decisionQuestions,
    note: "决策风格没有最优解；不同情境需要不同节奏。",
  }),
  funTest({
    id: "fun_emotion_weather", title: "你的今日情绪天气", tagline: "晴朗、多云、小雨、雷阵雨还是雾",
    dimensions: FUN_DIMENSIONS.weather,
    questions: weatherQuestions,
    note: "情绪天气只代表今天，不代表你这个人；先照顾当下。",
  }),
  funTest({
    id: "fun_study_style", title: "你的学习陪伴偏好", tagline: "结构、探索、监督、安静还是反馈",
    dimensions: FUN_DIMENSIONS.study,
    questions: studyQuestions,
    note: "学习偏好只作娱乐与自我观察，不是能力或成绩评价。",
  }),
];
