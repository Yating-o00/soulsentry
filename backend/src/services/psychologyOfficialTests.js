// 心理搭子的权威题库：基于公开量表与权威框架整理，题项用于自我观察，不做诊断。
// PHQ-9 / GAD-7 / WHO-5 为公开筛查工具；IPIP 大五与 RIASEC 使用公开框架；
// 认知小测为原创题，只测一小段认知表现，不是智商测验。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { crisisResponse, detectPsychologyRisk } from "./psychologyListening.js";
import { OFFICIAL_EXTRA_TESTS } from "./psychologyOfficialExtraTests.js";

const DISCLAIMER = "本测试基于公开量表或权威理论框架整理，只用于自我观察与参考，不是临床诊断，不能替代心理咨询、精神科评估或医疗建议。结果会受睡眠、压力、近期事件影响，请不要用一个分数定义自己。";

const LIKERT_0_3 = [
  { label: "完全没有", value: 0 },
  { label: "有几天", value: 1 },
  { label: "一半以上时间", value: 2 },
  { label: "几乎每天", value: 3 },
];
const LIKERT_0_5 = [
  { label: "从未", value: 0 },
  { label: "偶尔", value: 1 },
  { label: "不到一半时间", value: 2 },
  { label: "一半时间", value: 3 },
  { label: "大部分时间", value: 4 },
  { label: "一直", value: 5 },
];
const LIKERT_1_5 = [
  { label: "很不符合", value: 1 },
  { label: "比较不符合", value: 2 },
  { label: "不确定", value: 3 },
  { label: "比较符合", value: 4 },
  { label: "很符合", value: 5 },
];
const SCENARIO_SCALE = [
  { label: "A", value: "A" },
  { label: "B", value: "B" },
  { label: "C", value: "C" },
  { label: "D", value: "D" },
];

const BASE_TESTS = [
  {
    id: "official_phq9",
    title: "PHQ-9 情绪状态自评",
    category: "心理健康与情绪量表",
    group: "权威量表",
    authority: {
      name: "Patient Health Questionnaire-9 (PHQ-9)",
      organization: "Kroenke, Spitzer & Williams",
      url: "https://www.phqscreeners.com/",
      note: "公开的情绪筛查量表，常用于初筛与随访；中文题项为常用译法，非诊断工具。",
    },
    tagline: "过去两周，情绪在哪些地方影响了你",
    minutes: 3,
    description: "9 个题项覆盖情绪、兴趣、睡眠、精力、食欲、自我评价、注意力与行动。分数只作筛查参考，不用于自行诊断。",
    kind: "likert",
    scale: LIKERT_0_3,
    scoring: "total",
    total_multiplier: 1,
    max_total: 27,
    questions: [
      { id: "phq1", text: "做事时提不起劲或没有兴趣", dimension: "兴趣与动力" },
      { id: "phq2", text: "感到心情低落、沮丧或绝望", dimension: "低落情绪" },
      { id: "phq3", text: "入睡困难、睡不安稳或睡得过多", dimension: "睡眠" },
      { id: "phq4", text: "感觉疲倦或没有活力", dimension: "精力" },
      { id: "phq5", text: "食欲不振或吃太多", dimension: "食欲" },
      { id: "phq6", text: "觉得自己很糟，或觉得自己让家人失望", dimension: "自我评价" },
      { id: "phq7", text: "对事物专注有困难，例如阅读或看视频时", dimension: "注意力" },
      { id: "phq8", text: "动作或说话速度明显变慢，或烦躁、坐立不安", dimension: "行动" },
      { id: "phq9", text: "有不如死掉或伤害自己的念头", dimension: "安全" },
    ],
    bands: [
      { max: 4, key: "minimal", label: "很低", summary: "目前情绪困扰的筛查分数较低；继续留意睡眠、压力和恢复节奏。" },
      { max: 9, key: "mild", label: "轻度", summary: "出现了一些情绪困扰的信号，先从睡眠、支持和减负开始观察。" },
      { max: 14, key: "moderate", label: "中度", summary: "情绪困扰已经值得认真对待，建议和信任的人聊聊，并考虑专业评估。" },
      { max: 19, key: "moderately-severe", label: "中重度", summary: "这段时间的负担较重，建议尽快联系心理咨询师或精神科/心理科评估。" },
      { max: 27, key: "severe", label: "重度", summary: "筛查分数较高，请优先寻求专业帮助；如果影响安全，立刻联系身边人和急救资源。" },
    ],
    safety_item: "phq9",
  },
  {
    id: "official_gad7",
    title: "GAD-7 焦虑状态自评",
    category: "心理健康与情绪量表",
    group: "权威量表",
    authority: {
      name: "Generalized Anxiety Disorder-7 (GAD-7)",
      organization: "Spitzer, Kroenke, Williams & Löwe",
      url: "https://www.phqscreeners.com/",
      note: "公开的焦虑筛查量表，适合观察过去两周的担忧与紧张程度。",
    },
    tagline: "过去两周，担忧和紧张占了多大位置",
    minutes: 2,
    description: "7 个题项覆盖紧张、担忧控制、过度担心、放松困难、坐立不安与易怒。分数只作筛查参考。",
    kind: "likert",
    scale: LIKERT_0_3,
    scoring: "total",
    total_multiplier: 1,
    max_total: 21,
    questions: [
      { id: "gad1", text: "感到紧张、焦虑或急切", dimension: "紧张" },
      { id: "gad2", text: "不能停止或控制担忧", dimension: "担忧控制" },
      { id: "gad3", text: "对各种各样的事情担忧过多", dimension: "过度担忧" },
      { id: "gad4", text: "很难放松下来", dimension: "放松" },
      { id: "gad5", text: "由于不安而无法静坐", dimension: "坐立不安" },
      { id: "gad6", text: "变得容易烦恼或急躁", dimension: "易怒" },
      { id: "gad7", text: "感到似乎将有可怕的事情发生而害怕", dimension: "预期恐惧" },
    ],
    bands: [
      { max: 4, key: "minimal", label: "很低", summary: "焦虑筛查分数较低；继续保留让你放松和恢复的日常习惯。" },
      { max: 9, key: "mild", label: "轻度", summary: "有一些焦虑信号，先观察触发场景、睡眠和咖啡因摄入。" },
      { max: 14, key: "moderate", label: "中度", summary: "焦虑已经在影响日常，建议练习呼吸/放松，并考虑专业支持。" },
      { max: 21, key: "severe", label: "重度", summary: "焦虑负担较重，建议尽快联系专业心理或医疗人员；若影响安全，请立即求助。" },
    ],
  },
  {
    id: "official_who5",
    title: "WHO-5 幸福与活力指数",
    category: "心理健康与情绪量表",
    group: "权威量表",
    authority: {
      name: "WHO-5 Well-Being Index",
      organization: "World Health Organization (WHO)",
      url: "https://www.who.int/publications/m/item/who-5-well-being-index",
      note: "世界卫生组织发布的五项幸福感量表；分数越高表示近期幸福与活力越好。",
    },
    tagline: "过去两周，你的活力与好心情有多少",
    minutes: 2,
    description: "5 个正向题项，关注好心情、活力、休息、兴趣与日常充实感；分数越高越好。",
    kind: "likert",
    scale: LIKERT_0_5,
    scoring: "total",
    total_multiplier: 4,
    max_total: 100,
    questions: [
      { id: "who1", text: "我感到心情愉快、精神不错", dimension: "好心情" },
      { id: "who2", text: "我感到平静和放松", dimension: "放松" },
      { id: "who3", text: "我感到有活力、精力充沛", dimension: "活力" },
      { id: "who4", text: "我醒来时感到休息充分、精神恢复", dimension: "恢复" },
      { id: "who5", text: "我的日常生活中有让我感兴趣的事情", dimension: "兴趣" },
    ],
    bands: [
      { max: 28, key: "low", label: "偏低", summary: "近期幸福与活力偏低，建议先减负、增加支持，并考虑专业评估。" },
      { max: 50, key: "reduced", label: "一般", summary: "活力处于中间偏低区间，看看睡眠、关系和恢复空间哪里可以松一点。" },
      { max: 100, key: "good", label: "较好", summary: "近期幸福与活力较好；记录哪些日常习惯在支持你，并继续保持。" },
    ],
  },
  {
    id: "official_bigfive",
    title: "IPIP 大五人格（20 题简版）",
    category: "人格测试",
    group: "权威量表",
    authority: {
      name: "IPIP Big Five (20-item short form)",
      organization: "International Personality Item Pool (IPIP)",
      url: "https://ipip.ori.org/",
      note: "基于公共领域 IPIP 题项框架整理的中文简版，用于观察五种人格倾向，不是类型学判决。",
    },
    tagline: "五种倾向，没有好坏，只看你更习惯怎样使用自己",
    minutes: 4,
    description: "从开放、尽责、外向、宜人、情绪敏感五个维度观察自己。人格是情境化的倾向，不是固定标签。",
    kind: "likert",
    scale: LIKERT_1_5,
    scoring: "dimension",
    questions: [
      { id: "bf1", text: "我喜欢接触新的观点和新的体验", dimension: "openness" },
      { id: "bf2", text: "我常常对抽象或复杂的问题感到好奇", dimension: "openness" },
      { id: "bf3", text: "我不太喜欢改变，熟悉的方式让我更安心", dimension: "openness", reverse: true },
      { id: "bf4", text: "我会主动尝试不同做法，而不是总按老方法", dimension: "openness" },
      { id: "bf5", text: "我习惯把任务拆成步骤并按计划完成", dimension: "conscientiousness" },
      { id: "bf6", text: "即使没人催，我也会把答应的事做完", dimension: "conscientiousness" },
      { id: "bf7", text: "我经常拖到最后一刻才开始", dimension: "conscientiousness", reverse: true },
      { id: "bf8", text: "我会提前准备，尽量减少临时出错", dimension: "conscientiousness" },
      { id: "bf9", text: "和一群人在一起时，我通常更有能量", dimension: "extraversion" },
      { id: "bf10", text: "我倾向于主动开启对话", dimension: "extraversion" },
      { id: "bf11", text: "社交之后我通常需要独处很久才能恢复", dimension: "extraversion", reverse: true },
      { id: "bf12", text: "我喜欢热闹、有互动的场合", dimension: "extraversion" },
      { id: "bf13", text: "发生分歧时，我会先试着理解对方立场", dimension: "agreeableness" },
      { id: "bf14", text: "我愿意帮助别人，但也能守住自己的边界", dimension: "agreeableness" },
      { id: "bf15", text: "为了赢，我不太在意对方的感受", dimension: "agreeableness", reverse: true },
      { id: "bf16", text: "我通常愿意相信别人是善意的", dimension: "agreeableness" },
      { id: "bf17", text: "别人的语气变化，我很容易察觉到", dimension: "sensitivity" },
      { id: "bf18", text: "遇到压力时，我的情绪起伏会比较明显", dimension: "sensitivity" },
      { id: "bf19", text: "我很少感到紧张或担心", dimension: "sensitivity", reverse: true },
      { id: "bf20", text: "我容易把一件小事在心里反复想很久", dimension: "sensitivity" },
    ],
    dimensions: [
      { key: "openness", label: "开放探索", description: "对新经验、想象与复杂问题的好奇程度", high: "你愿意尝试新东西，容易被新的可能性点亮；也要留意想法太多、落地不足。", low: "你更重视熟悉和确定，陌生变化需要更多准备时间；这也是一种稳定资源。", suggestions: ["每周给自己一个小范围的新尝试", "把新想法只落成一个小实验"] },
      { key: "conscientiousness", label: "尽责计划", description: "把目标落成步骤并持续完成的能力", high: "你擅长把想法变成行动，完成度是你的底气；也允许自己偶尔不完美。", low: "你可能更依赖灵感和外部节奏，固定流程会让你觉得束缚；可以从最小步骤开始。", suggestions: ["把大目标拆成 20 分钟能完成的一步", "只设一个今日必须完成的小动作"] },
      { key: "extraversion", label: "外向能量", description: "从人际互动中获得能量的倾向", high: "和人在一起通常能给你充电，你也更容易主动表达；记得给独处留一点空间。", low: "独处更能让你恢复，社交需要提前预留能量；这不是不合群，而是你的节奏。", suggestions: ["给社交安排留出恢复时间", "在人群里给自己一个可以退出的角落"] },
      { key: "agreeableness", label: "关系宜人", description: "理解他人、合作与照顾关系的倾向", high: "你容易看见别人的需要，也愿意为关系多走一步；先确认自己的余量。", low: "你更重视自己的判断和边界，不会为了和谐轻易妥协；表达方式可以更温和。", suggestions: ["帮助别人前先确认自己的余量", "练习在不解释太多的情况下说不"] },
      { key: "sensitivity", label: "情绪敏感", description: "对情绪、语气和环境变化的感受力", high: "你的感受雷达很灵敏，能捕捉很多细节；需要学会筛选和给自己缓冲。", low: "你不太容易被情绪细节牵动，有时可能错过自己或他人的信号；可以主动问一句。", suggestions: ["每天用三个词标记此刻感受", "情绪上来时先区分事实和我的解读"] },
    ],
  },
  {
    id: "official_cognitive",
    title: "认知小测：模式、逻辑与工作记忆",
    category: "智力与认知测验",
    group: "趣味认知",
    authority: {
      name: "CHC 认知能力框架启发",
      organization: "Cattell-Horn-Carroll 理论（原创题项）",
      url: "https://www.iapsych.com/",
      note: "题项为心栈原创，只观察一小段模式识别、逻辑与记忆表现，不是智商测验，也不反映完整认知能力。",
    },
    tagline: "像做一场大脑小游戏，不给你贴 IQ 标签",
    minutes: 4,
    description: "6 道原创小题，覆盖模式识别、逻辑推理与工作记忆。分数只代表这次练习的表现，会受状态影响。",
    kind: "choice",
    scale: [
      { label: "A", value: "A" },
      { label: "B", value: "B" },
      { label: "C", value: "C" },
      { label: "D", value: "D" },
    ],
    scoring: "correct",
    questions: [
      { id: "cog1", text: "数列 2、4、8、16、？ 下一个数是", options: ["24", "30", "32", "36"], answer: "C", dimension: "模式识别" },
      { id: "cog2", text: "如果所有 A 都是 B，有些 B 是 C，那么下列哪项一定成立？", options: ["有些 A 是 C", "所有 B 都是 A", "有些 B 是 A 不成立", "无法确定 A 与 C 的关系"], answer: "D", dimension: "逻辑推理" },
      { id: "cog3", text: "图形序列：圆、方、三角、圆、方、？ 下一个是", options: ["圆", "方", "三角", "无法判断"], answer: "C", dimension: "模式识别" },
      { id: "cog4", text: "请记住这串数字：4 9 2 7 5。下面哪一串与它相同？", options: ["4 9 2 5 7", "4 9 2 7 5", "4 9 7 2 5", "9 4 2 7 5"], answer: "B", dimension: "工作记忆" },
      { id: "cog5", text: "所有喜欢阅读的人都善于思考。小林不善于思考。由此可以推出：", options: ["小林不喜欢阅读", "小林喜欢阅读", "小林善于思考", "无法推出"], answer: "A", dimension: "逻辑推理" },
      { id: "cog6", text: "如果今天是周三，三天后是周六，那么五天后是？", options: ["周日", "周一", "周二", "周三"], answer: "B", dimension: "工作记忆" },
    ],
    bands: [
      { max: 2, key: "warmup", label: "热身中", summary: "这次练习可能受状态影响，先把它当作一次大脑热身，不必据此评价能力。" },
      { max: 4, key: "steady", label: "状态不错", summary: "你在部分题型上表现稳定；可以观察自己更擅长模式识别、逻辑还是记忆。" },
      { max: 6, key: "sharp", label: "今天很专注", summary: "这次练习完成度较高；记住这只是一小段表现，不等于完整智力或能力上限。" },
    ],
  },
  {
    id: "official_riasec",
    title: "RIASEC 职业兴趣探索",
    category: "职业与状态评估",
    group: "权威框架",
    authority: {
      name: "RIASEC / Holland Codes",
      organization: "John L. Holland 职业兴趣理论",
      url: "https://www.onetcenter.org/",
      note: "基于霍兰德六型职业兴趣框架整理；不是能力测评，也不把你固定在某一个职业。",
    },
    tagline: "六种职业兴趣，不是六种人生判决",
    minutes: 4,
    description: "18 道题观察现实型、研究型、艺术型、社会型、企业型、常规型六种兴趣倾向。兴趣可以变化，只用来扩展选择。",
    kind: "likert",
    scale: LIKERT_1_5,
    scoring: "dimension",
    questions: [
      { id: "ri1", text: "我喜欢动手修理、组装或操作工具", dimension: "realistic" },
      { id: "ri2", text: "我愿意在户外或现场完成具体任务", dimension: "realistic" },
      { id: "ri3", text: "看到实际做出来的成果会让我有成就感", dimension: "realistic" },
      { id: "ri4", text: "我喜欢研究事物背后的原理", dimension: "investigative" },
      { id: "ri5", text: "遇到复杂问题，我愿意查资料、做分析", dimension: "investigative" },
      { id: "ri6", text: "我喜欢用数据或实验验证想法", dimension: "investigative" },
      { id: "ri7", text: "我喜欢用文字、图像、音乐或设计表达自己", dimension: "artistic" },
      { id: "ri8", text: "我不喜欢太固定的流程，更愿意尝试新形式", dimension: "artistic" },
      { id: "ri9", text: "我容易被有美感和创意的作品打动", dimension: "artistic" },
      { id: "ri10", text: "我喜欢倾听别人、帮助别人解决问题", dimension: "social" },
      { id: "ri11", text: "我愿意教别人或带别人一起成长", dimension: "social" },
      { id: "ri12", text: "和人建立信任关系会让我有动力", dimension: "social" },
      { id: "ri13", text: "我喜欢说服别人、推动一件事发生", dimension: "enterprising" },
      { id: "ri14", text: "我愿意承担决策和带领团队的责任", dimension: "enterprising" },
      { id: "ri15", text: "竞争和达成目标会让我兴奋", dimension: "enterprising" },
      { id: "ri16", text: "我喜欢把信息整理得清楚、有条理", dimension: "conventional" },
      { id: "ri17", text: "我愿意按明确规则把细节做准确", dimension: "conventional" },
      { id: "ri18", text: "稳定的流程和清晰的标准让我安心", dimension: "conventional" },
    ],
    dimensions: [
      { key: "realistic", label: "现实型 R", description: "动手、工具、户外与具体成果", high: "你更容易被可见、可操作的成果吸引；适合从实践中学习和验证。", low: "你未必偏好动手操作，这不影响你在其他领域的能力。", suggestions: ["找一个能亲手做出成果的小项目", "把抽象目标改成一个可操作步骤"] },
      { key: "investigative", label: "研究型 I", description: "分析、探索原理与验证", high: "你享受理解和验证的过程，适合需要深度思考的任务。", low: "你可能更看重行动或关系，不必强迫自己走研究路线。", suggestions: ["选一个好奇的问题做一次小研究", "把结论写成三行可验证的假设"] },
      { key: "artistic", label: "艺术型 A", description: "表达、创意与自由形式", high: "你需要表达和创造的空间，固定流程太久会消耗你。", low: "你未必依赖创意表达，稳定结构也能让你发挥。", suggestions: ["每周留一段无目标创作时间", "给工作加入一个小的审美变量"] },
      { key: "social", label: "社会型 S", description: "倾听、帮助与共同成长", high: "关系与帮助别人会给你动力；也要留意别把别人的需要都扛走。", low: "你未必以助人为主要动力，独立任务也可能很适合你。", suggestions: ["把帮助别人的时间设一个边界", "找一次真正被倾听的对话"] },
      { key: "enterprising", label: "企业型 E", description: "推动、影响与承担决策", high: "你愿意推动事情和影响他人，适合有决策空间的场景。", low: "你可能更喜欢支持或专业角色，不必强迫自己站到台前。", suggestions: ["主动负责一个小项目", "练习在会议里提出一个明确建议"] },
      { key: "conventional", label: "常规型 C", description: "秩序、细节与稳定流程", high: "你能从秩序和准确性中获得掌控感，适合需要细致与规则的任务。", low: "你可能更讨厌繁琐流程，需要把规则简化成可用的工具。", suggestions: ["给重复任务做一个清单模板", "把大流程拆成三个检查点"] },
    ],
  },
  {
    id: "official_burnout",
    title: "职业状态与倦怠观察",
    category: "职业与状态评估",
    group: "原创参考",
    authority: {
      name: "职业倦怠三维框架启发",
      organization: "Maslach 倦怠理论（原创题项）",
      url: "https://www.mindgarden.com/",
      note: "题项为心栈原创，参考情绪耗竭、去人格化与效能感三维框架，不是 MBI 正式量表，也不做职业诊断。",
    },
    tagline: "工作把你带到哪里：耗竭、抽离，还是仍有掌控",
    minutes: 3,
    description: "9 道题观察工作里的情绪耗竭、心理抽离与效能感。分数只作状态提醒，不评价你的能力。",
    kind: "likert",
    scale: LIKERT_1_5,
    scoring: "dimension",
    questions: [
      { id: "bo1", text: "一想到工作，我就感到疲惫", dimension: "exhaustion" },
      { id: "bo2", text: "下班后我很难恢复精力", dimension: "exhaustion" },
      { id: "bo3", text: "工作让我情绪上越来越空", dimension: "exhaustion" },
      { id: "bo4", text: "我对工作里的人和事越来越冷淡", dimension: "detachment" },
      { id: "bo5", text: "我开始机械地完成任务，不再投入", dimension: "detachment" },
      { id: "bo6", text: "我怀疑自己的工作有没有意义", dimension: "detachment" },
      { id: "bo7", text: "我相信自己能处理工作中的难题", dimension: "efficacy" },
      { id: "bo8", text: "我能感到自己正在产生有价值的成果", dimension: "efficacy" },
      { id: "bo9", text: "遇到阻力时，我通常能找到下一步", dimension: "efficacy" },
    ],
    dimensions: [
      { key: "exhaustion", label: "情绪耗竭", description: "工作对精力和情绪的消耗", high: "你的能量消耗偏高，先减负和恢复，不要靠意志力硬扛。", low: "当前耗竭感不高，继续留意节奏和恢复。", suggestions: ["今天减少一个非必要任务", "给自己安排一段不被打扰的恢复时间"], negative: true },
      { key: "detachment", label: "心理抽离", description: "对工作投入与意义的下降", high: "你可能在用抽离保护自己，值得看看边界、支持和价值感发生了什么。", low: "你仍能保持一定投入，留意别让投入变成过度负责。", suggestions: ["找一个还能让你投入的小任务", "和信任的同事聊一次真实感受"], negative: true },
      { key: "efficacy", label: "效能感", description: "对完成工作和产生成果的信心", high: "你仍能感到自己的能力和成果，这是重要的资源。", low: "效能感偏低时，不要用大目标压自己，先从一个小完成开始。", suggestions: ["记录今天完成的一件小事", "把下一步缩小到 10 分钟"], negative: false },
    ],
  },
];

const TESTS = [...BASE_TESTS, ...OFFICIAL_EXTRA_TESTS];

const TEST_BY_ID = new Map(TESTS.map((test) => [test.id, test]));

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function publicTest(test) {
  return {
    id: test.id,
    title: test.title,
    category: test.category,
    group: test.group,
    authority: test.authority,
    tagline: test.tagline,
    minutes: test.minutes,
    description: test.description,
    kind: test.kind,
    scale: test.scale,
    question_count: test.questions.length,
    disclaimer: DISCLAIMER,
  };
}

export function listOfficialPsychologyTests() {
  const categories = ["心理健康与情绪量表", "人格测试", "智力与认知测验", "职业与状态评估", "趣味测试"];
  return categories.map((category) => ({
    category,
    tests: TESTS.filter((test) => test.category === category).map(publicTest),
  }));
}

export function getOfficialPsychologyTest(id) {
  const test = TEST_BY_ID.get(id);
  if (!test) return null;
  return {
    ...publicTest(test),
    questions: test.questions.map((question) => ({
      id: question.id,
      text: question.text,
      ...(question.options ? { options: question.options.map((option, index) => ({ label: typeof option === "string" ? option : option.label, value: String.fromCharCode(65 + index) })) } : {}),
      ...(question.dimension ? { dimension: question.dimension } : {}),
    })),
  };
}

function bandFor(bands, score) {
  return (bands || []).find((band) => score <= band.max) || bands?.[bands.length - 1] || { key: "unknown", label: "参考", summary: "" };
}

function scoreDimensions(test, answers) {
  const dimensions = (test.dimensions || []).map((dimension) => {
    const questions = test.questions.filter((question) => question.dimension === dimension.key);
    const values = questions.map((question) => {
      const value = Number(answers[question.id]);
      return question.reverse ? 6 - value : value;
    });
    const average = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 3;
    const percent = Math.round(((average - 1) / 4) * 100);
    const band = percent >= 67 ? "high" : percent >= 40 ? "mid" : "low";
    return {
      key: dimension.key,
      label: dimension.label,
      description: dimension.description,
      score: percent,
      band,
      band_label: band === "high" ? "偏高" : band === "low" ? "偏低" : "中等",
      interpretation: band === "high" ? dimension.high : band === "low" ? dimension.low : "在这个维度上你处于中间地带，会随情境和状态变化。",
      suggestions: dimension.suggestions || [],
      negative: Boolean(dimension.negative),
    };
  });
  const sorted = [...dimensions].sort((a, b) => b.score - a.score);
  const strongest = sorted[0];
  const lowest = sorted[sorted.length - 1];
  const overall = Math.round(dimensions.reduce((sum, item) => sum + item.score, 0) / Math.max(1, dimensions.length));
  return {
    dimensions,
    overall,
    summary: `这次结果里，你的「${strongest.label}」相对突出（${strongest.score} 分），「${lowest.label}」相对较低（${lowest.score} 分）。${strongest.interpretation} ${lowest.interpretation}`,
    suggestions: [...new Set(dimensions.flatMap((item) => item.suggestions))].slice(0, 6),
    band: { key: "dimension", label: "倾向观察", summary: "维度结果只代表这次的自我描述，不是人格或能力判决。" },
  };
}

export function scoreOfficialPsychologyTest(id, rawAnswers = {}) {
  const test = TEST_BY_ID.get(id);
  if (!test) throw new Error("测试不存在");
  const answers = rawAnswers && typeof rawAnswers === "object" ? rawAnswers : {};
  if (test.kind === "scenario") {
    const dimensionScores = new Map((test.dimensions || []).map((dimension) => [dimension.key, 0]));
    for (const question of test.questions) {
      const answer = String(answers[question.id] || "");
      const option = question.options?.[answer.charCodeAt(0) - 65];
      if (!option) throw new Error("还有题目没有完成");
      for (const [key, value] of Object.entries(option.scores || {})) {
        if (dimensionScores.has(key)) dimensionScores.set(key, dimensionScores.get(key) + Number(value || 0));
      }
    }
    const maxPerDimension = test.questions.length * 3;
    const dimensions = (test.dimensions || []).map((dimension) => {
      const raw = dimensionScores.get(dimension.key) || 0;
      const score = Math.min(100, Math.round((raw / Math.max(1, maxPerDimension)) * 100));
      return {
        key: dimension.key,
        label: dimension.label,
        description: dimension.description,
        score,
        band: "fun",
        band_label: "娱乐参考",
        interpretation: dimension.high || dimension.description || "这只是一种偏好的描述，不是能力或价值判断。",
        suggestions: dimension.suggestions || [],
        negative: false,
      };
    });
    const sorted = [...dimensions].sort((a, b) => b.score - a.score);
    const top = sorted[0];
    const overall = Math.round(dimensions.reduce((sum, item) => sum + item.score, 0) / Math.max(1, dimensions.length));
    return {
      test_id: test.id, title: test.title, category: test.category, group: test.group, authority: test.authority,
      total: null, max_total: null, overall, band: { key: "fun", label: "娱乐参考", summary: "答案没有标准化正误，只用来开启自我观察和对话。" },
      dimensions, summary: `你这次抽到的主题更接近「${top?.label || "探索"}」。${top?.interpretation || ""}`,
      suggestions: [...new Set(dimensions.flatMap((item) => item.suggestions))].slice(0, 5),
      safety: null, completed_at: new Date().toISOString(), disclaimer: DISCLAIMER,
    };
  }
  if (test.kind === "choice") {
    let correct = 0;
    const allowedChoices = new Set(test.scale.map((item) => String(item.value)));
    const dimensionBuckets = new Map();
    for (const question of test.questions) {
      const answer = String(answers[question.id] || "");
      if (!allowedChoices.has(answer)) throw new Error("还有题目没有完成");
      const hit = answer === question.answer;
      if (hit) correct += 1;
      const bucket = dimensionBuckets.get(question.dimension) || { hit: 0, total: 0 };
      bucket.total += 1;
      if (hit) bucket.hit += 1;
      dimensionBuckets.set(question.dimension, bucket);
    }
    const total = correct;
    const maxTotal = test.questions.length;
    const band = bandFor(test.bands, total);
    const dimensions = [...dimensionBuckets.entries()].map(([label, bucket]) => ({
      key: label, label, score: Math.round((bucket.hit / Math.max(1, bucket.total)) * 100), band: "mid", band_label: `${bucket.hit}/${bucket.total}`, interpretation: `这次${label}答对 ${bucket.hit}/${bucket.total} 题。`, suggestions: [], negative: false,
    }));
    return {
      test_id: test.id, title: test.title, category: test.category, group: test.group, authority: test.authority,
      overall: Math.round((total / maxTotal) * 100), total, max_total: maxTotal, band, dimensions,
      summary: `${band.label}：${band.summary}`,
      suggestions: ["把这当成一次大脑热身，不据此评价能力", "如果状态不佳，换一个休息充分的时刻再试"],
      safety: null, completed_at: new Date().toISOString(), disclaimer: DISCLAIMER,
    };
  }
  const allowedValues = new Set(test.scale.map((item) => Number(item.value)));
  for (const question of test.questions) {
    const value = Number(answers[question.id]);
    if (!allowedValues.has(value)) throw new Error("还有题目没有完成");
  }
  if (test.scoring === "dimension") {
    const result = scoreDimensions(test, answers);
    const typeCode = test.type_code_from_dimensions
      ? (test.dimensions || []).map((dimension) => {
          const scored = result.dimensions.find((item) => item.key === dimension.key);
          return scored && scored.score >= 50 ? dimension.high_code : dimension.low_code;
        }).filter(Boolean).join("")
      : null;
    return {
      test_id: test.id, title: test.title, category: test.category, group: test.group, authority: test.authority,
      total: null, max_total: null, overall: result.overall, band: result.band, dimensions: result.dimensions,
      summary: result.summary, suggestions: result.suggestions, safety: null,
      ...(typeCode ? { type_code: typeCode } : {}),
      completed_at: new Date().toISOString(), disclaimer: DISCLAIMER,
    };
  }
  const rawTotal = test.questions.reduce((sum, question) => {
    const value = Number(answers[question.id] || 0);
    return sum + (question.reverse ? (test.scale.reduce((max, item) => Math.max(max, Number(item.value)), 0) + 1 - value) : value);
  }, 0);
  const total = Math.round(rawTotal * (test.total_multiplier || 1));
  const band = bandFor(test.bands, total);
  const safetyValue = Number(answers[test.safety_item]);
  const safetyMin = Math.min(...test.scale.map((item) => Number(item.value)));
  const safety = test.safety_item && Number.isFinite(safetyValue) && safetyValue > safetyMin
    ? {
        level: "watch",
        title: "先确保你此刻的安全",
        message: "你提到了伤害自己的念头。请优先联系身边可信任的人陪着你，并拨打 12356 心理援助热线；如果有立即危险，请拨打 120 / 110。",
        actions: ["联系一个现实中可以陪你的人", "拨打 12356；有立即风险时拨打 120 / 110", "把可能伤害自己的物品放远，去有人的公共空间"],
      }
    : null;
  return {
    test_id: test.id, title: test.title, category: test.category, group: test.group, authority: test.authority,
    total, max_total: test.max_total, overall: Math.round((total / Math.max(1, test.max_total)) * 100),
    band, dimensions: [], summary: `${band.label}：${band.summary}`,
    suggestions: test.id === "official_phq9" || test.id === "official_gad7"
      ? ["先记录睡眠、压力与支持系统", "分数不能自行诊断，持续困扰时寻求专业评估"]
      : ["记录这周让你有活力的三件小事", "把恢复安排进日程，而不是等耗尽再休息"],
    safety, completed_at: new Date().toISOString(), disclaimer: DISCLAIMER,
  };
}

function fallbackInterpretation(test, result, note) {
  const focus = cleanText(note, 120);
  return {
    title: `${test.title} · 这次结果说明什么`,
    summary: `你的结果是「${result.band?.label || "参考"}」。${result.summary}${focus ? ` 你补充的「${focus}」说明这个分数和你的具体处境有关，不能只看一个数字。` : ""}`,
    interpretation: "量表提供的是一个观察窗口，不是对你的判决。睡眠、压力、近期事件都会影响结果；请把分数和现实处境放在一起看。",
    strengths: ["你愿意停下来观察自己，这是改变的开始", "你已经在寻找更具体的理解，而不是给自己贴标签"],
    growth: ["先选一个最影响生活的点，而不是一次解决全部", "把恢复和支持安排进日程，而不是等耗尽再补救"],
    steps: ["今天记录一次情绪和身体感受", "本周和一个信任的人聊聊你的状态", "如果困扰持续影响生活，预约专业评估"],
    affirmation: "你不需要用一个分数定义自己；愿意看见，已经在为自己争取空间。",
    caveat: "这不是诊断，也不能替代专业帮助。",
  };
}

export async function runOfficialTestInterpret({ test, result, note = "" } = {}) {
  if (!test || !result) throw new Error("先完成测试");
  if (detectPsychologyRisk(note) === "high") return { ...crisisResponse(), safety: crisisResponse() };
  const fallback = fallbackInterpretation(test, result, note);
  const prompt = `用户完成了一份基于权威框架的心理自评：
测试：${test.title}
来源：${test.authority?.name}（${test.authority?.organization}）
分数：${result.total != null ? `${result.total}/${result.max_total}` : `${result.overall}/100`}，区间：${result.band?.label || "参考"}
维度：${(result.dimensions || []).map((item) => `${item.label} ${item.score}（${item.band_label}）`).join("；") || "无分维度"}
用户补充的具体情况：${cleanText(note, 800) || "（未填写）"}

请输出严格 JSON：
{"title":"解读标题（30字内）","summary":"先给 200-350 字的总体解读，结合分数和用户补充的处境；用倾向性表述，不诊断","interpretation":"说明这个量表能看什么、不能看什么（150-300字）","strengths":["2-3 条用户已有的资源或力量"],"growth":["2-3 个可以练习的方向"],"steps":["3 个今天/本周能做的小动作"],"affirmation":"一句具体、不空泛的正向确认","caveat":"一句边界说明"}
要求：量表名和分数必须来自给定数据，不能编造；不贴人格标签、不诊断疾病、不提供用药建议；如果分数提示中重度或出现安全项，优先建议联系专业帮助和身边人。`;
  try {
    const response = await invokeKimiText({
      systemPrompt: "你是心理搭子的量表解读助手。你熟悉公开心理筛查量表与人格/职业/认知框架，擅长把分数翻译成具体、温和、可行动的反馈。你不做诊断、不改写量表题项、不编造常模，不提供医疗或用药建议；对中重度分数与安全风险优先建议专业支持。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 4000,
      fetchTimeout: 35000,
      preferDeepSeek: true,
    });
    const data = response.data && typeof response.data === "object" ? response.data : {};
    return {
      title: cleanText(data.title, 40) || fallback.title,
      summary: cleanText(data.summary, 900) || fallback.summary,
      interpretation: cleanText(data.interpretation, 700) || fallback.interpretation,
      strengths: cleanList(data.strengths, 4, 120).length ? cleanList(data.strengths, 4, 120) : fallback.strengths,
      growth: cleanList(data.growth, 4, 120).length ? cleanList(data.growth, 4, 120) : fallback.growth,
      steps: cleanList(data.steps, 4, 140).length ? cleanList(data.steps, 4, 140) : fallback.steps,
      affirmation: cleanText(data.affirmation, 160) || fallback.affirmation,
      caveat: cleanText(data.caveat, 240) || fallback.caveat,
    };
  } catch (error) {
    console.warn("[psychology/official-test] 解读降级:", error?.message || error);
    return fallback;
  }
}

export { DISCLAIMER as OFFICIAL_TEST_DISCLAIMER, TESTS as OFFICIAL_PSYCHOLOGY_TESTS };
