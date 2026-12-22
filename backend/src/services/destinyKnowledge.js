import { looksLikeTarotBuddy } from "./tarotReading.js";

// 命理搭子的 RAG 知识库：
// 只收传统文化中可公开引用的概念性条目，解释文字为本项目整理；
// 经典原文仅在能确认时摘录，找不到可靠原文就在 quote 留空，绝不编造。
const DESTINY_BUDDY_RE = /(命理|八字|四柱|紫微|斗数|排盘|奇门|遁甲|六壬|梅花|马前课|马钱课|通胜|干支易象|象意|流年|大运|十神|占卜|术数|玄学|bazi|ziwei|qimen|liuren|meihua)/i;

/** 聊天场景识别命理搭子，给聊天加上传统文化边界与“去面板排盘”的引导。 */
export function looksLikeDestinyBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.description,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint, module?.instructions]) : []),
  ].filter(Boolean).join(" ");
  if (looksLikeTarotBuddy(buddy) && !/(命理|八字|四柱|紫微|斗数|排盘|奇门|遁甲|六壬|梅花|马前课|通胜|干支|流年|大运|十神|风水|择日)/i.test(corpus)) {
    return false;
  }
  return DESTINY_BUDDY_RE.test(corpus);
}

export const DESTINY_SOURCES = [
  { name: "《紫微斗数全书》", note: "明代紫微斗数典籍，托名陈希夷" },
  { name: "《渊海子平》", note: "宋代子平八字重要典籍" },
  { name: "《滴天髓》", note: "八字命理经典，传为京图撰、刘基注" },
  { name: "《三命通会》", note: "明代万民英编纂的命理总集" },
  { name: "《奇门遁甲统宗》", note: "奇门遁甲传统汇编" },
  { name: "《协纪辨方书》", note: "清代官修择日与术数文献" },
  { name: "《梅花易数》", note: "传为邵雍所传的梅花易数文献" },
  { name: "《六壬大全》", note: "明代六壬术数汇编" },
  { name: "《大六壬指南》", note: "六壬课体与断法参考" },
  { name: "《京氏易传》", note: "旧题西汉京房撰，后世传本，是了解京氏八宫纳甲的重要文献" },
  { name: "《汉书·艺文志》", note: "东汉班固撰，著录京房易学著作篇目" },
  { name: "《三国志·魏书·方技传》", note: "西晋陈寿撰，载管辂生平与占验事迹" },
  { name: "《辂别传》", note: "裴松之注《三国志》所引管辂别传" },
];

export const DESTINY_KNOWLEDGE = [
  {
    id: "ziwei-minggong",
    category: "紫微斗数",
    title: "命宫：性格与人生主轴",
    source: "《紫微斗数全书》",
    chapter: "安命身宫诀",
    quote: "",
    meaning: "命宫是紫微盘的核心，用来看一个人的性格底色、行为习惯与人生主轴。命宫只说明倾向，不等于固定结局；还要结合身宫、三方四正与大限流年一起看。",
    keywords: ["命宫", "性格", "格局", "人生", "自我"],
  },
  {
    id: "ziwei-shengong",
    category: "紫微斗数",
    title: "身宫：后天投入与行动落点",
    source: "《紫微斗数全书》",
    chapter: "安命身宫诀",
    quote: "",
    meaning: "身宫代表后天更愿意投入、容易被现实事件牵动的领域。命宫偏先天倾向，身宫偏后天行动；两者同宫或相对时，性格与行动会更集中。",
    keywords: ["身宫", "行动", "后天", "投入", "现实"],
  },
  {
    id: "ziwei-twelve-palaces",
    category: "紫微斗数",
    title: "十二宫：把人生问题分域",
    source: "《紫微斗数全书》",
    chapter: "十二宫问答",
    quote: "",
    meaning: "十二宫把人生分成命宫、兄弟、夫妻、子女、财帛、疾厄、迁移、仆役、官禄、田宅、福德、父母等主题。问事业先看官禄，问关系先看夫妻，问财务先看财帛；但每个主题都要回到命宫与三方四正综合判断。",
    keywords: ["十二宫", "官禄", "财帛", "夫妻", "疾厄", "迁移", "福德", "事业", "感情", "财运", "健康"],
  },
  {
    id: "ziwei-major-stars",
    category: "紫微斗数",
    title: "十四主星：性格的原型，不是判决",
    source: "《紫微斗数全书》",
    chapter: "诸星问答论",
    quote: "",
    meaning: "紫微、天机、太阳、武曲、天同、廉贞、天府、太阴、贪狼、巨门、天相、天梁、七杀、破军是十四主星，像十四种性格与行动原型。主星要看庙旺平陷、同宫辅星和四化，不能只看星名下结论。",
    keywords: ["主星", "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴", "贪狼", "巨门", "天相", "天梁", "七杀", "破军"],
  },
  {
    id: "ziwei-zihui",
    category: "紫微斗数",
    title: "紫微星：统筹与尊严感",
    source: "《紫微斗数全书》",
    chapter: "诸星问答论",
    quote: "",
    meaning: "紫微常被比作帝座，重视统筹、体面与被尊重。落在不同宫位，会把这种“要主导、要体面”的需求投射到相应领域；遇到辅弼、魁钺会更愿意借力，遇到煞忌则要留意固执与面子压力。",
    keywords: ["紫微星", "帝座", "领导", "尊严", "统筹", "辅弼"],
  },
  {
    id: "ziwei-sihua",
    category: "紫微斗数",
    title: "四化：让静态星盘动起来",
    source: "《紫微斗数全书》",
    chapter: "四化诀",
    quote: "",
    meaning: "化禄偏向资源与机会，化权偏向掌控与推动，化科偏向名誉、学习与被看见，化忌偏向执着、缺口与反复。四化落在哪一宫，就会把该主题的“得到、推动、被看见、卡住”放大。",
    keywords: ["四化", "化禄", "化权", "化科", "化忌", "禄权科忌", "机会", "压力"],
  },
  {
    id: "ziwei-sanfang",
    category: "紫微斗数",
    title: "三方四正：看一个宫位的支持系统",
    source: "《紫微斗数全书》",
    chapter: "三方四正诀",
    quote: "",
    meaning: "三方四正是把目标宫位、对宫以及三合宫位放在一起看，用来判断这件事有多少助力、阻力与外部呼应。只看单宫容易片面，三方四正合看才更接近完整结构。",
    keywords: ["三方四正", "对宫", "三合", "支持", "阻力", "外部"],
  },
  {
    id: "ziwei-daxian",
    category: "紫微斗数",
    title: "大限：十年主题，不是十年判决",
    source: "《紫微斗数全书》",
    chapter: "大限诀",
    quote: "",
    meaning: "大限每十年换一宫，代表这十年更容易被哪类主题推动。大限吉凶要看宫位、星曜、四化与流年触发；它描述的是环境与课题，不是不可改变的结果。",
    keywords: ["大限", "十年", "阶段", "流年", "运势"],
  },
  {
    id: "ziwei-liunian",
    category: "紫微斗数",
    title: "流年、流月、流日：把时间切细",
    source: "《紫微斗数全书》",
    chapter: "流年流月流日诀",
    quote: "",
    meaning: "流年看一年主题，流月看月度节奏，流日看当天触发。层级越细，越适合用来选行动时机与观察情绪波动，不适合拿来替代长期判断。",
    keywords: ["流年", "流月", "流日", "流时", "时机", "节奏", "今天"],
  },
  {
    id: "ziwei-empty-palace",
    category: "紫微斗数",
    title: "空宫与借星：没有主星不等于没有主题",
    source: "《紫微斗数全书》",
    chapter: "安星诀",
    quote: "",
    meaning: "宫位没有十四主星时称为空宫，通常借对宫主星参考，但仍要结合本宫辅星、四化与三方四正。空宫常表示该主题更受外部环境影响，或需要后天主动填补。",
    keywords: ["空宫", "借星", "无主星", "对宫", "外部环境"],
  },
  {
    id: "bazi-day-master",
    category: "八字",
    title: "日主：八字里的“我”",
    source: "《渊海子平》",
    chapter: "论日为主",
    quote: "日干为主，专论财官。",
    meaning: "日干代表命主自身，是八字分析的中心。看日主先看它出生在什么季节、得到多少生扶与克泄，再看它与财官印食等十神的关系；日主强弱只是结构描述，不是好坏标签。",
    keywords: ["日主", "日干", "身强", "身弱", "八字", "我"],
  },
  {
    id: "bazi-ten-gods",
    category: "八字",
    title: "十神：把关系翻译成角色",
    source: "《渊海子平》",
    chapter: "十神论",
    quote: "",
    meaning: "十神是比肩、劫财、食神、伤官、偏财、正财、七杀、正官、偏印、正印，用来描述日主与其他干支的关系。十神不是好坏等级，而是“同类、输出、资源、约束、支持”等关系角色；要结合位置、旺衰与组合。",
    keywords: ["十神", "比肩", "劫财", "食神", "伤官", "偏财", "正财", "七杀", "正官", "偏印", "正印"],
  },
  {
    id: "bazi-guan-sha",
    category: "八字",
    title: "正官与七杀：规则、责任与压力",
    source: "《三命通会》",
    chapter: "论官杀",
    quote: "",
    meaning: "正官偏向规则、名分与稳定责任，七杀偏向压力、竞争与突破。官杀得宜时能形成执行力与担当；过旺或被制化不当，则容易变成紧绷、焦虑或过度自我要求。",
    keywords: ["正官", "七杀", "官杀", "事业", "压力", "责任", "规则"],
  },
  {
    id: "bazi-cai",
    category: "八字",
    title: "正财与偏财：资源的不同来路",
    source: "《三命通会》",
    chapter: "论财",
    quote: "",
    meaning: "正财多对应稳定、可预期的收入与责任型资源，偏财多对应流动、机会型资源。财星不是“一定有钱”，还要看日主能否承载、财星是否得地，以及是否有比劫争夺。",
    keywords: ["正财", "偏财", "财星", "财运", "收入", "投资", "资源"],
  },
  {
    id: "bazi-shishen-shangguan",
    category: "八字",
    title: "食神与伤官：表达、创造与输出",
    source: "《三命通会》",
    chapter: "论食伤",
    quote: "",
    meaning: "食神偏向温和、持续的创造与享受，伤官偏向锋利、突破与表达欲。食伤旺的人通常有输出需求；若表达没有出口，容易变成内耗或对规则的不满。",
    keywords: ["食神", "伤官", "食伤", "表达", "创造", "输出", "才华"],
  },
  {
    id: "bazi-yin",
    category: "八字",
    title: "正印与偏印：学习、保护与安全感",
    source: "《三命通会》",
    chapter: "论印",
    quote: "",
    meaning: "正印偏向正规学习、庇护与稳定支持，偏印偏向非标准知识、直觉与独立钻研。印星过旺可能想得多做得少；印星受制时则要留意安全感与学习资源不足。",
    keywords: ["正印", "偏印", "印星", "学习", "安全感", "支持", "直觉"],
  },
  {
    id: "bazi-bijie",
    category: "八字",
    title: "比肩与劫财：同辈、竞争与自我边界",
    source: "《三命通会》",
    chapter: "论比劫",
    quote: "",
    meaning: "比肩偏向同类支持与自我坚持，劫财偏向竞争、分享与资源分配。比劫旺时要看团队协作与财务边界；比劫弱时可能更需要同伴支持。",
    keywords: ["比肩", "劫财", "比劫", "朋友", "竞争", "合作", "边界"],
  },
  {
    id: "bazi-wuxing",
    category: "八字",
    title: "五行生克：描述关系，不是贴标签",
    source: "《滴天髓》",
    chapter: "五行生克",
    quote: "",
    meaning: "木生火、火生土、土生金、金生水、水生木；木克土、土克水、水克火、火克金、金克木。五行生克用来描述结构中的支持与制约，不能简单等同于“缺什么补什么”。",
    keywords: ["五行", "生克", "木", "火", "土", "金", "水", "缺什么"],
  },
  {
    id: "bazi-canggan",
    category: "八字",
    title: "藏干：地支里没有说出口的部分",
    source: "《渊海子平》",
    chapter: "地支藏干",
    quote: "",
    meaning: "每个地支藏有一到三个天干，代表该地支内部的复杂成分。藏干能补充表面四柱看不到的力量与关系，常用来判断一个人的内在动机与潜在资源。",
    keywords: ["藏干", "地支", "内在", "潜力", "动机"],
  },
  {
    id: "bazi-dayun",
    category: "八字",
    title: "大运：十年一段的环境主题",
    source: "《渊海子平》",
    chapter: "论大运",
    quote: "",
    meaning: "大运从月柱顺逆排出，每十年换一组干支，描述阶段性的环境与资源主题。大运本身不分好坏，要结合原局喜忌与流年触发；换运前后常有节奏变化。",
    keywords: ["大运", "十年", "阶段", "环境", "换运"],
  },
  {
    id: "bazi-liunian",
    category: "八字",
    title: "流年：一年之中的触发点",
    source: "《三命通会》",
    chapter: "论流年",
    quote: "",
    meaning: "流年是当年的干支，用来观察哪类关系被激活。流年与原局、大运形成合冲刑害时，常对应具体事件或情绪波动；单看一个流年不足以断定吉凶。",
    keywords: ["流年", "太岁", "冲合", "刑害", "今年", "触发"],
  },
  {
    id: "qimen-nine-palaces",
    category: "奇门遁甲",
    title: "九宫：把时空铺成一张地图",
    source: "《奇门遁甲统宗》",
    chapter: "九宫布局",
    quote: "",
    meaning: "奇门用洛书九宫承载方位与时间信息，把天盘、地盘、八门、九星、八神叠在同一张图上。看盘先定位用神落在哪一宫，再看该宫的门的吉凶、星的旺衰与神的助力。",
    keywords: ["九宫", "洛书", "方位", "用神", "宫位", "奇门"],
  },
  {
    id: "qimen-eight-doors",
    category: "奇门遁甲",
    title: "八门：事情的通道与阻力",
    source: "《奇门遁甲统宗》",
    chapter: "八门",
    quote: "",
    meaning: "开、休、生通常被视为较顺的通道，死、惊、伤偏向阻力与风险，杜门主隐藏与阻塞，景门主信息与曝光。八门要结合落宫、旺衰与用神关系，不能只看门名。",
    keywords: ["八门", "开门", "休门", "生门", "死门", "惊门", "伤门", "杜门", "景门", "阻力", "方向"],
  },
  {
    id: "qimen-nine-stars",
    category: "奇门遁甲",
    title: "九星：事情的主导气质",
    source: "《奇门遁甲统宗》",
    chapter: "九星",
    quote: "",
    meaning: "天蓬、天任、天冲、天辅、天英、天芮、天柱、天心、天禽各有气质。九星提供事情的“主导力量”与背景氛围，需与门、神、宫位合看，不能单星断事。",
    keywords: ["九星", "天蓬", "天任", "天冲", "天辅", "天英", "天芮", "天柱", "天心", "天禽"],
  },
  {
    id: "qimen-eight-gods",
    category: "奇门遁甲",
    title: "八神：事情的隐性力量",
    source: "《奇门遁甲统宗》",
    chapter: "八神",
    quote: "",
    meaning: "值符、腾蛇、太阴、六合、白虎、玄武、九地、九天（阳遁另有勾陈、朱雀）用来描述隐性助力、干扰与信息状态。八神更像“背景变量”，不能替代对现实条件的判断。",
    keywords: ["八神", "值符", "腾蛇", "太阴", "六合", "白虎", "玄武", "九地", "九天"],
  },
  {
    id: "qimen-zhifu-zhishi",
    category: "奇门遁甲",
    title: "值符与值使：一局的主帅和通道",
    source: "《奇门遁甲统宗》",
    chapter: "值符值使",
    quote: "",
    meaning: "值符是当前主事的九星，像一局的主帅；值使是当前主事的八门，像事情实际推进的通道。看值符落宫可知主导力量在哪，看值使落宫可知事情从哪条路径走。",
    keywords: ["值符", "值使", "主帅", "通道", "主事", "落宫"],
  },
  {
    id: "qimen-yongshen",
    category: "奇门遁甲",
    title: "用神：先确定你问的是谁、什么事",
    source: "《奇门遁甲统宗》",
    chapter: "用神",
    quote: "",
    meaning: "奇门不是拿起一局就泛泛而谈，先要按问题取用神：问事业看开门/值符，问求财看生门/财星，问关系看乙庚或六合，问出行看方向与开门。用神取错，后面看得再细也会偏。",
    keywords: ["用神", "取用", "事业", "求财", "关系", "出行", "问事"],
  },
  {
    id: "qimen-direction",
    category: "奇门遁甲",
    title: "方位与应期：只给候选窗口",
    source: "《奇门遁甲统宗》",
    chapter: "方位应期",
    quote: "急则从神，缓从门。",
    meaning: "奇门方位常以开门、休门、生门所在方位为优先参考，避开死、惊、伤门；应期则结合值符值使、旬空与冲合给出候选时间窗口。它是决策参考，不是“必然发生”的保证。",
    keywords: ["方位", "应期", "时间", "开门", "生门", "休门", "窗口", "决策"],
  },
  {
    id: "meihua-time",
    category: "梅花易数",
    title: "梅花易数：时间起卦与体用",
    source: "《梅花易数》",
    chapter: "时间起卦",
    quote: "",
    meaning: "梅花易数常用农历年支、月、日、时起上下卦与动爻。起出本卦后，动爻所在卦为用，另一卦为体；再结合互卦看内部结构、变卦看变化落点。体用生克只提示投入、助力、消耗或压力，不等于事情成败。",
    keywords: ["梅花易数", "时间起卦", "体用", "本卦", "互卦", "变卦", "动爻", "梅花"],
  },
  {
    id: "meihua-reading",
    category: "梅花易数",
    title: "梅花易数：卦象是问题的一面镜子",
    source: "《梅花易数》",
    chapter: "心易",
    quote: "",
    meaning: "梅花易数重视“心易”：同一卦象放在不同问题里，重点不同。问事业看推进与阻力，问关系看互动与边界，问决策看体用与变卦落点。它适合帮助提问者整理处境，不适合替代事实调查。",
    keywords: ["梅花易数", "心易", "问事", "关系", "事业", "决策", "镜子"],
  },
  {
    id: "daliuren-plate",
    category: "大六壬",
    title: "大六壬：月将加时与天地盘",
    source: "《六壬大全》",
    chapter: "月将加时",
    quote: "",
    meaning: "大六壬以月将加占时，形成天地盘；再从日干寄宫、日支起出四课，按贼克、比用、遥克等规则取三传，最后配贵人天将。它适合问题复杂、涉及多方关系与时间推进的推演；本页为简化专业盘，不覆盖九宗门全部细节。",
    keywords: ["大六壬", "六壬", "月将", "加时", "天地盘", "四课", "三传", "贵人", "天将"],
  },
  {
    id: "daliuren-transmissions",
    category: "大六壬",
    title: "大六壬：三传看事情的起、承、转",
    source: "《大六壬指南》",
    chapter: "三传",
    quote: "",
    meaning: "三传通常被理解为事情的发生、发展与落点：初传像触发点，中传像过程，末传像结果或收束。课体与天将提供语气和场景，但仍要结合现实条件；不要把三传直接等同于必然发生的事件。",
    keywords: ["大六壬", "三传", "初传", "中传", "末传", "课体", "触发点", "过程"],
  },
  {
    id: "maqianke-six",
    category: "马前课",
    title: "马前课：小六壬六宫的轻量提示",
    source: "《诸葛武侯马前课》",
    chapter: "小六壬",
    quote: "",
    meaning: "马前课常用农历月、日、时在六宫（大安、留连、速喜、赤口、小吉、空亡）上顺数，给当下节奏一个象征性提示。它适合做一天的心态提醒，不适合预测具体事件或替代现实决策；不同传承的起法与口诀会有差异。",
    keywords: ["马前课", "马钱课", "小六壬", "大安", "留连", "速喜", "赤口", "小吉", "空亡"],
  },
  {
    id: "ganzhi-imagery",
    category: "干支易象",
    title: "干支易象：把干支当作象意词典",
    source: "《三命通会》",
    chapter: "天干地支",
    quote: "",
    meaning: "干支易象把十天干、十二地支理解为自然、人物、身体、场所和性情的一组象征。比如甲像大树与开创，子像寒泉与蓄力。象意用于联想和理解关系，不等于固定性格或命运；要看组合、位置和现实语境。",
    keywords: ["干支", "天干", "地支", "象意", "干支象意", "干支易象", "甲", "乙", "子", "丑", "词典", "象意词典"],
  },
  {
    id: "ganzhi-graph",
    category: "干支易象",
    title: "干支关系：合、冲、害、三合、三会",
    source: "《三命通会》",
    chapter: "生克合冲",
    quote: "",
    meaning: "干支之间有五合、六合、六冲、六害、三合、三会等关系。合偏向连接与协商，冲偏向拉扯与变动，害偏向隐性消耗，三合三会偏向同向聚集。关系本身不分绝对吉凶，要看它在具体问题里如何被使用。",
    keywords: ["干支", "六合", "六冲", "六害", "三合", "三会", "关系", "知识图谱"],
  },
  {
    id: "jingfang-books",
    category: "京氏易学",
    title: "京房著作与传承：汉志著录与《京氏易传》",
    source: "《汉书·艺文志》",
    chapter: "六艺略·易",
    quote: "",
    meaning: "京房（前 77—前 37，字君明）是西汉今文易学“京氏易”的代表，受易于焦延寿。据《汉书·艺文志》著录，有《孟氏京房》十一篇、《灾异孟氏京房》六十六篇、《京氏段嘉》十二篇等；今传旧题京房撰《京氏易传》三卷，是后世了解八宫、纳甲、世应、飞伏的主要传本，但其成书与辑传过程有后世整理成分，研读时应区分史志著录、传本与后世转述。",
    keywords: ["京房", "京氏", "京氏易", "京氏易传", "汉书艺文志", "孟氏京房", "灾异孟氏京房", "易学", "著作", "传承", "西汉"],
  },
  {
    id: "jingfang-bagong",
    category: "京氏易学",
    title: "京房八宫卦：六十四卦的八个宫系",
    source: "《京氏易传》",
    chapter: "八宫卦次",
    quote: "",
    meaning: "八宫以乾、震、坎、艮、坤、巽、离、兑为八宫，每宫从本宫卦起，依一世、二世、三世、四世、五世、游魂、归魂排成八卦，八宫合为六十四卦。宫有五行属性，世爻位置标示一卦的主次与变化阶段；看卦时先定宫、再定世应，才能把卦爻关系放回完整结构中。",
    keywords: ["八宫", "八宫卦", "京房", "京氏易", "本宫卦", "一世", "游魂", "归魂", "六十四卦", "宫位", "世爻", "象数"],
  },
  {
    id: "jingfang-najia",
    category: "京氏易学",
    title: "京房纳甲：把天干地支配入六爻",
    source: "《京氏易传》",
    chapter: "纳甲法",
    quote: "",
    meaning: "纳甲把十天干与十二地支配入八卦六爻，使每一爻都有干支五行：传统口诀如乾纳甲壬、坤纳乙癸、震纳庚、巽纳辛、坎纳戊、离纳己、艮纳丙、兑纳丁，地支再按内外卦配置。纳甲是京氏易连接卦象与五行、六亲、世应、飞伏的桥梁，也是后世纳甲筮法与六爻体系的根基。",
    keywords: ["纳甲", "京房", "京氏易", "纳甲筮法", "六爻", "天干", "地支", "乾纳甲", "坤纳乙", "五行", "六亲"],
  },
  {
    id: "jingfang-shisheng-fufu",
    category: "京氏易学",
    title: "世应、飞伏与六亲：京氏易的占断骨架",
    source: "《京氏易传》",
    chapter: "世应飞伏",
    quote: "",
    meaning: "世爻代表卦的主体或求测者，应爻代表对方、外部环境或所问之事；世应关系看主客呼应。飞伏指本卦飞爻与伏藏之爻的隐显关系，用来观察未显现的力量与潜在变量。六亲以宫五行为“我”，按五行生克分为父母、兄弟、子孙、妻财、官鬼，把卦爻关系翻译成资源、同伴、输出、所控与压力等人事角色；三者合看，才不至于见爻论爻。",
    keywords: ["世应", "世爻", "应爻", "飞伏", "伏神", "六亲", "父母", "兄弟", "子孙", "妻财", "官鬼", "六爻", "京房", "五行生克"],
  },
  {
    id: "jingfang-guaqi",
    category: "京氏易学",
    title: "卦气与六日七分：京房易的时间节律",
    source: "《京氏易传》",
    chapter: "卦气",
    quote: "",
    meaning: "卦气说把六十四卦与四时、二十四节气、七十二候相配，以卦爻值日观察阴阳消长；六日七分说把一年约三百六十五又四分之一日分配给诸卦值日。它强调时间、卦象与气候人事之间的同步节律，适合理解阶段起伏与时机，但不能当作精确天气预报表，也不能把象征直接说成必然事件。",
    keywords: ["卦气", "六日七分", "候气", "节气", "四时", "京房", "京氏易", "时间", "节律", "值日", "阴阳消长"],
  },
  {
    id: "jingfang-method",
    category: "京氏易学",
    title: "京氏象数方法：由象推类，以类及事",
    source: "《京氏易传》",
    chapter: "占验",
    quote: "",
    meaning: "京氏易以卦爻、干支、五行、四时、方位与具体人事相连，以“象”为中介，由象推类、由类及事；占验时会说明取象依据、所对应的人事层次与现实条件。它的价值在于提供一套有条理的关系分析框架，而不是替代事实调查；引用时要把“卦象结构”“传统解释”“现实建议”分开。",
    keywords: ["京房", "京氏易", "象数", "取象", "占验", "灾异", "易学方法", "五行", "方位", "关系分析"],
  },
  {
    id: "guanlu-books",
    category: "管辂易学",
    title: "管辂的文献与传承：史传记载与后世依托",
    source: "《三国志·魏书·方技传》",
    chapter: "管辂传",
    quote: "",
    meaning: "管辂（209—256，字公明，三国魏平原人）没有完整易学专著传世，其术数与占验事迹主要见于陈寿《三国志·魏书·方技传》本传，以及裴松之注所引《辂别传》。后世书目与民间术数中常见托名或转述管辂的内容，研读时应以史传为基本依据，区分“管辂本人事迹”与“后世依托的方法”。",
    keywords: ["管辂", "管公明", "三国志", "方技传", "辂别传", "著作", "文献", "传承", "三国", "易学"],
  },
  {
    id: "guanlu-system",
    category: "管辂易学",
    title: "管辂易学体系：以易理贯通象数与人事",
    source: "《三国志·魏书·方技传》",
    chapter: "管辂传",
    quote: "",
    meaning: "管辂治《易》不专守章句，而把《周易》卦爻、阴阳五行、干支方位与当下所问之事相参，因事起占、随机取象；兼通风角、占候、射覆、相人、梦占与灾异占验。其方法特点是“占随事起、象由机发、以理推验”，强调占验要落到具体人事与可验证的结果，不故弄玄虚，也不把术数当作宿命判决。",
    keywords: ["管辂", "管公明", "易学体系", "易理", "象数", "占验", "随机取象", "因事起占", "三国易学", "人事"],
  },
  {
    id: "guanlu-fengjiao",
    category: "管辂易学",
    title: "风角与占候：管辂从自然征兆取象",
    source: "《三国志·魏书·方技传》",
    chapter: "管辂传",
    quote: "",
    meaning: "风角、占候是古代观察风向、风声、云气、天时等自然变化以推人事的传统。管辂的占验故事常把天时、方位与所问事件互相参验，形成“卦象—环境—人事”的联动观察。现代可把它理解为提醒同时留意环境信号、时机与多方条件，但自然现象不等于必然预兆，仍要回到事实与验证。",
    keywords: ["风角", "占候", "管辂", "天时", "风向", "云气", "自然征兆", "外应", "时机", "环境信号", "象数"],
  },
  {
    id: "guanlu-shefu",
    category: "管辂易学",
    title: "射覆与取象：从卦象猜物与分类联想",
    source: "《三国志·魏书·方技传》",
    chapter: "管辂传",
    quote: "",
    meaning: "射覆是古人把物件覆盖让人依据卦象推测的游戏。管辂射覆故事重在本卦、变卦、爻位与物象属性的对应：形状、材质、用途、颜色、动静都是取象线索。它训练的是“由象到类”的联想与分类能力，不是神秘读心术；解读时要说明取象依据，并保留不确定性。",
    keywords: ["射覆", "管辂", "取象", "卦象", "物象", "分类", "联想", "变卦", "爻位", "象数"],
  },
  {
    id: "guanlu-xiangren",
    category: "管辂易学",
    title: "相人与外应：把人和场景一起读",
    source: "《辂别传》",
    chapter: "管辂占验",
    quote: "",
    meaning: "管辂相人重神气、言行与当下卦象互参，也常借来人神色、鸟鸣、风声等“外应”辅助判断。传统上外应不是独立证据，而是提醒把注意力放到现场细节；现代使用时应把观察落到真实言行与事实核对，不能凭一次印象或一个征兆给他人定性。",
    keywords: ["管辂", "相人", "外应", "神气", "言行", "辂别传", "观察", "细节", "占验"],
  },
  {
    id: "guanlu-reading",
    category: "管辂易学",
    title: "管辂占验方法与边界：易理、象数、人事三合",
    source: "《三国志·魏书·方技传》",
    chapter: "管辂传",
    quote: "",
    meaning: "管辂占验通常先明所问，再由卦象、卦爻关系与干支方位立象，结合时势、人物处境与外应作推演，最后用实际结果验证并修正。其精神是“决疑”而不是制造确定论：同一卦象在不同问题与现实条件下可以有不同落点，必须把传统解释和现实事实分开，重要事项仍以现实证据和专业意见为准。",
    keywords: ["管辂", "占验方法", "易理", "象数", "人事", "决疑", "验证", "边界", "外应", "随机取象", "三国"],
  },
  {
    id: "xiangshu-compare",
    category: "象数易学",
    title: "京房与管辂：两种象数传统的侧重与互补",
    source: "《京氏易传》",
    chapter: "学术源流",
    quote: "",
    meaning: "京房重“体系化”：八宫、纳甲、世应、飞伏、六亲与卦气构成可重复的占筮框架，后世纳甲筮法与六爻多奉其为宗；管辂重“因事取象”：以易理为体，灵活结合风角、占候、射覆、相人与外应，强调临事机变与事后验证。两者同属象数传统而侧重不同，可以互补：用京氏框架定结构，用管辂思路看现场时机与外应，但不要把两套方法硬拼成同一体系。",
    keywords: ["京房", "管辂", "象数", "比较", "区别", "京氏易", "六爻", "外应", "占验", "体系", "纳甲", "风角"],
  },
  {
    id: "destiny-boundary",
    category: "命理边界",
    title: "命理是文化模型，不是确定性预言",
    source: "《协纪辨方书》",
    chapter: "术数之用",
    quote: "",
    meaning: "命理和择日属于传统文化中的模型与象征系统，适合用来整理自我观察、理解关系与反思行动节奏。它不能替代医疗、法律、投资或安全决策，也不应被用来给他人贴标签或制造恐惧。",
    keywords: ["边界", "科学", "决定论", "医疗", "法律", "投资", "焦虑", " disclaimer"],
  },
  {
    id: "destiny-action",
    category: "命理边界",
    title: "把解读落成可执行的小行动",
    source: "《协纪辨方书》",
    chapter: "择日与行动",
    quote: "",
    meaning: "好的命理解读不是给一个吉凶标签，而是把盘面倾向翻译成可验证的小行动：这周先观察什么、沟通时注意什么、什么条件下暂停。行动之后再用现实反馈修正判断。",
    keywords: ["行动", "建议", "复盘", "验证", "择日", "节奏"],
  },
];

const STOPWORDS = new Set(["的", "了", "和", "与", "及", "或", "是", "在", "有", "我", "你", "他", "她", "它", "我们", "这个", "那个", "什么", "怎么", "怎样", "如何", "可以", "需要", "应该", "以及", "还是", "已经", "因为", "所以", "但是", "如果", "然后", "现在", "请", "帮", "一下", "一些", "看看", "想问", "问题"]);

const QUESTION_STOPWORDS = new Set([
  "是谁", "什么", "什么意思", "怎么", "怎样", "如何", "为什么", "介绍", "解释", "区别", "主要",
  "著作", "体系", "内容", "哪些", "哪个", "关系", "理解", "知道", "一下", "请问", "告诉",
]);

const ALIAS_GROUPS = [
  ["京房", "京氏", "君明"],
  ["管辂", "管公明", "公明"],
  ["纳甲", "纳甲筮法"],
  ["八宫", "八宫卦"],
  ["世应", "世爻", "应爻"],
  ["飞伏", "伏神", "飞神"],
  ["风角", "占候", "外应"],
  ["射覆", "射覆取象"],
  ["卦气", "六日七分", "候气"],
  ["六亲", "父母", "兄弟", "子孙", "妻财", "官鬼"],
  ["梅花", "梅花易数"],
  ["六壬", "大六壬"],
  ["奇门", "奇门遁甲"],
  ["紫微", "紫微斗数"],
  ["八字", "四柱", "子平"],
];

function expandTokens(text) {
  const tokens = tokenize(text);
  const value = String(text || "").toLowerCase();
  for (const group of ALIAS_GROUPS) {
    if (!group.some((term) => value.includes(term.toLowerCase()))) continue;
    for (const term of group) {
      if (term.length >= 2) tokens.push(term.toLowerCase());
    }
  }
  return [...new Set(tokens)].slice(0, 80);
}

function tokenize(text) {
  const value = String(text || "").toLowerCase();
  const tokens = new Set();
  for (const segment of value.match(/[一-鿿]+|[a-z0-9][a-z0-9._-]*/g) || []) {
    if (/^[a-z0-9]/.test(segment)) {
      if (segment.length >= 2 && !STOPWORDS.has(segment)) tokens.add(segment);
      continue;
    }
    if (segment.length <= 4) {
      if (!STOPWORDS.has(segment) && !QUESTION_STOPWORDS.has(segment)) tokens.add(segment);
      continue;
    }
    for (let size = 2; size <= 4; size += 1) {
      for (let index = 0; index + size <= segment.length; index += 1) {
        const token = segment.slice(index, index + size);
        if (!STOPWORDS.has(token) && !QUESTION_STOPWORDS.has(token)) tokens.add(token);
      }
    }
  }
  return [...tokens].slice(0, 60);
}

function count(value, token) {
  if (!token) return 0;
  let total = 0;
  let index = String(value || "").indexOf(token);
  while (index >= 0 && total < 5) {
    total += 1;
    index = String(value).indexOf(token, index + token.length);
  }
  return total;
}

/** 词法 + 别名/出处加权检索；没有命中时返回基础条目，保证问答中心始终可用。 */
export function searchDestinyKnowledge(query, { limit = 5 } = {}) {
  const queryText = String(query || "").toLowerCase().trim();
  const tokens = expandTokens(queryText);
  const scored = DESTINY_KNOWLEDGE.map((entry) => {
    const title = entry.title.toLowerCase();
    const keywords = entry.keywords.join(" ").toLowerCase();
    const source = `${entry.source} ${entry.chapter} ${entry.category}`.toLowerCase();
    const text = `${title} ${keywords} ${entry.meaning}`.toLowerCase();
    let score = 0;
    let matched = 0;
    for (const token of tokens) {
      const weight = /^[a-z0-9]/.test(token) ? 1 : Math.max(1, Math.min(1.8, token.length / 2.2));
      const titleHits = count(title, token);
      const keywordHits = count(keywords, token);
      const sourceHits = count(source, token);
      const textHits = count(text, token);
      const hit = titleHits * 6 + keywordHits * 4 + sourceHits * 2.5 + textHits;
      if (hit > 0) matched += 1;
      score += hit * weight;
    }
    const matchedKeywords = entry.keywords.filter((keyword) => (
      keyword.length >= 2 && queryText.includes(keyword.toLowerCase())
    )).length;
    score += matchedKeywords * 6;
    if (matchedKeywords >= 2) score += matchedKeywords * 4;
    if (queryText.includes(title)) score += 12;
    if (queryText.includes(entry.category.toLowerCase())) score += 5;
    if (matched >= 2) score += matched * 2.2;
    if (queryText.length >= 3 && entry.title.toLowerCase().includes(queryText)) score += 20;
    return { entry, score };
  }).sort((a, b) => b.score - a.score);
  const picked = scored.filter((item) => item.score > 0).slice(0, limit).map((item) => item.entry);
  if (picked.length > 0) return picked;
  return DESTINY_KNOWLEDGE
    .filter((entry) => ["京氏易学", "管辂易学", "紫微斗数", "八字", "奇门遁甲", "命理边界"].includes(entry.category))
    .slice(0, limit);
}

/** 基于关键词与分类为命理问答提供相关条目，供界面继续追问。 */
export function relatedDestinyEntries(entries, { limit = 4 } = {}) {
  const picked = Array.isArray(entries) ? entries.filter(Boolean) : [];
  if (picked.length === 0) return [];
  const ids = new Set(picked.map((entry) => entry.id));
  const keywordSet = new Set(picked.flatMap((entry) => entry.keywords || []));
  const categories = new Set(picked.map((entry) => entry.category));
  return DESTINY_KNOWLEDGE
    .filter((entry) => !ids.has(entry.id))
    .map((entry) => {
      let score = 0;
      for (const keyword of entry.keywords || []) {
        if (keywordSet.has(keyword)) score += 2;
      }
      if (categories.has(entry.category)) score += 1;
      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
}

export function destinyKnowledgePrompt(entries) {
  return (Array.isArray(entries) ? entries : [])
    .map((entry, index) => `[${index + 1}] ${entry.title}\n分类：${entry.category || "命理"}\n关键词：${(entry.keywords || []).join("、")}\n出处：${entry.source} · ${entry.chapter}\n${entry.quote ? `原文：${entry.quote}\n` : ""}释义：${entry.meaning}`)
    .join("\n\n");
}
