// 干支易象学：十天干、十二地支的象意词典与关系图谱。
// 内容为传统文化象意整理，用于学习与联想，不做现实吉凶判断。
const DISCLAIMER = "干支易象属于传统文化象意系统，用于理解和联想，不构成对具体事件、健康、投资或关系的确定性判断。";

const STEMS = [
  {
    id: "jia", type: "stem", name: "甲", pinyin: "jiǎ", element: "木", yin_yang: "阳",
    direction: "东", season: "春", body: "胆、头、筋骨", persona: "大树、开创者、负责人",
    imagery: ["参天大树", "栋梁", "破土而出", "向上生长"], places: ["森林", "高楼", "东方"], objects: ["木材", "柱子", "帽子"],
    qualities: ["开创", "正直", "担当", "有主见"], shadow: "容易太直、不肯低头，也可能把责任都揽在自己身上",
    keywords: ["树", "领导", "开始", "担当", "直"],
  },
  {
    id: "yi", type: "stem", name: "乙", pinyin: "yǐ", element: "木", yin_yang: "阴",
    direction: "东", season: "春", body: "肝、颈、神经", persona: "藤蔓、花草、协调者",
    imagery: ["藤蔓攀援", "花草", "春风", "柔韧"], places: ["花园", "窗边", "东方"], objects: ["花草", "纸张", "丝线"],
    qualities: ["柔韧", "适应", "审美", "连接"], shadow: "容易绕路、犹疑，也可能为了适应环境委屈自己",
    keywords: ["花", "藤", "柔", "适应", "审美"],
  },
  {
    id: "bing", type: "stem", name: "丙", pinyin: "bǐng", element: "火", yin_yang: "阳",
    direction: "南", season: "夏", body: "小肠、心、眼", persona: "太阳、舞台、表达者",
    imagery: ["太阳", "火光", "舞台", "照亮"], places: ["广场", "南方", "明亮处"], objects: ["灯", "火", "红色物"],
    qualities: ["热情", "坦率", "感染力", "行动"], shadow: "容易来得快去得也快，注意别用热情盖过细节",
    keywords: ["太阳", "热情", "表达", "舞台", "光"],
  },
  {
    id: "ding", type: "stem", name: "丁", pinyin: "dīng", element: "火", yin_yang: "阴",
    direction: "南", season: "夏", body: "心、舌、血脉", persona: "灯火、烛光、点灯人",
    imagery: ["烛火", "星光", "香火", "微光"], places: ["书房", "庙宇", "灯下"], objects: ["蜡烛", "香", "小灯"],
    qualities: ["专注", "细腻", "灵感", "温暖"], shadow: "容易敏感、想太多，也需要留意情绪消耗",
    keywords: ["灯", "烛", "灵感", "细腻", "温暖"],
  },
  {
    id: "wu", type: "stem", name: "戊", pinyin: "wù", element: "土", yin_yang: "阳",
    direction: "中", season: "四季", body: "胃、肌肉、腹部", persona: "高山、城墙、承载者",
    imagery: ["高山", "城墙", "大地", "堤坝"], places: ["山地", "中心", "仓库"], objects: ["石头", "砖", "陶器"],
    qualities: ["稳定", "包容", "守成", "可靠"], shadow: "容易固执、行动慢，注意别把稳定变成停滞",
    keywords: ["山", "土", "稳定", "承载", "城墙"],
  },
  {
    id: "ji", type: "stem", name: "己", pinyin: "jǐ", element: "土", yin_yang: "阴",
    direction: "中", season: "四季", body: "脾、肌肉、口腔", persona: "田园、土壤、照料者",
    imagery: ["田园", "沃土", "陶土", "滋养"], places: ["田野", "庭院", "厨房"], objects: ["泥土", "瓷器", "粮食"],
    qualities: ["滋养", "务实", "细致", "容纳"], shadow: "容易操心过度、边界模糊，先照顾自己再照顾别人",
    keywords: ["田", "土", "滋养", "务实", "照顾"],
  },
  {
    id: "geng", type: "stem", name: "庚", pinyin: "gēng", element: "金", yin_yang: "阳",
    direction: "西", season: "秋", body: "大肠、肺、皮肤", persona: "刀剑、矿铁、执行者",
    imagery: ["刀剑", "矿石", "金属", "收割"], places: ["工厂", "西方", "金属场"], objects: ["刀", "铁", "钟"],
    qualities: ["果断", "边界", "执行", "正义感"], shadow: "容易过硬、伤人伤己，表达前先确认对方是否能接住",
    keywords: ["刀", "金", "果断", "边界", "执行"],
  },
  {
    id: "xin", type: "stem", name: "辛", pinyin: "xīn", element: "金", yin_yang: "阴",
    direction: "西", season: "秋", body: "肺、鼻、皮肤", persona: "珠玉、首饰、审美者",
    imagery: ["珠玉", "首饰", "霜雪", "精工"], places: ["珠宝店", "工作室", "西方"], objects: ["玉", "银", "针"],
    qualities: ["精致", "审美", "原则", "敏锐"], shadow: "容易挑剔、怕不完美，允许自己和不完美共处",
    keywords: ["玉", "精致", "审美", "原则", "敏锐"],
  },
  {
    id: "ren", type: "stem", name: "壬", pinyin: "rén", element: "水", yin_yang: "阳",
    direction: "北", season: "冬", body: "膀胱、肾、耳", persona: "江河、海洋、远行者",
    imagery: ["江河", "大海", "奔流", "远航"], places: ["水边", "港口", "北方"], objects: ["船", "水", "地图"],
    qualities: ["流动", "远见", "包容", "冒险"], shadow: "容易漂泊、难以定下来，给自己一个可以停靠的岸",
    keywords: ["江", "海", "流动", "远行", "智慧"],
  },
  {
    id: "gui", type: "stem", name: "癸", pinyin: "guǐ", element: "水", yin_yang: "阴",
    direction: "北", season: "冬", body: "肾、耳、生殖", persona: "雨露、泉水、观察者",
    imagery: ["雨露", "泉水", "夜色", "渗透"], places: ["雨夜", "井边", "北方"], objects: ["水", "墨", "药"],
    qualities: ["洞察", "滋养", "安静", "想象力"], shadow: "容易多愁、想得深却说得少，试着把感受说出来",
    keywords: ["雨", "泉", "洞察", "安静", "想象"],
  },
];

const BRANCHES = [
  {
    id: "zi", type: "branch", name: "子", zodiac: "鼠", element: "水", yin_yang: "阳",
    direction: "北", season: "冬", month: "农历十一月", hours: "23:00-00:59", body: "肾、耳、泌尿",
    persona: "机敏、蓄力、夜间行动者", imagery: ["寒泉", "夜行", "种子", "暗流"], places: ["河边", "地下室", "北方"], objects: ["水", "墨", "珠"],
    hidden_stems: ["癸"], qualities: ["机敏", "观察", "蓄力", "适应"], shadow: "容易多思、把话藏在心里，注意别让猜测代替沟通",
    keywords: ["鼠", "水", "夜", "机敏", "蓄力"],
  },
  {
    id: "chou", type: "branch", name: "丑", zodiac: "牛", element: "土", yin_yang: "阴",
    direction: "东北", season: "冬", month: "农历十二月", hours: "01:00-02:59", body: "脾、腹、关节",
    persona: "耕牛、仓库、慢热者", imagery: ["冻土", "仓库", "耕牛", "蓄藏"], places: ["仓库", "田埂", "东北"], objects: ["陶器", "粮食", "石"],
    hidden_stems: ["己", "癸", "辛"], qualities: ["踏实", "耐性", "积累", "守成"], shadow: "容易憋着不说、行动偏慢，给情绪一个出口",
    keywords: ["牛", "土", "仓库", "耐性", "积累"],
  },
  {
    id: "yin", type: "branch", name: "寅", zodiac: "虎", element: "木", yin_yang: "阳",
    direction: "东北", season: "春", month: "农历正月", hours: "03:00-04:59", body: "胆、筋、手足",
    persona: "猛虎、破晓、开创者", imagery: ["破晓", "山林", "虎啸", "新芽"], places: ["山林", "起点", "东北"], objects: ["木", "门", "书"],
    hidden_stems: ["甲", "丙", "戊"], qualities: ["勇气", "开创", "行动", "担当"], shadow: "容易冲得太快、先做后想，重要决定先留一晚",
    keywords: ["虎", "木", "破晓", "开创", "勇气"],
  },
  {
    id: "mao", type: "branch", name: "卯", zodiac: "兔", element: "木", yin_yang: "阴",
    direction: "东", season: "春", month: "农历二月", hours: "05:00-06:59", body: "肝、颈、手指",
    persona: "春草、花园、温和者", imagery: ["花草", "晨光", "花园", "生长"], places: ["花园", "窗前", "东方"], objects: ["花", "纸", "琴"],
    hidden_stems: ["乙"], qualities: ["温和", "审美", "生长", "连接"], shadow: "容易回避冲突、怕破坏关系，练习温和而清楚地表达",
    keywords: ["兔", "木", "花", "温和", "生长"],
  },
  {
    id: "chen", type: "branch", name: "辰", zodiac: "龙", element: "土", yin_yang: "阳",
    direction: "东南", season: "春", month: "农历三月", hours: "07:00-08:59", body: "胃、皮肤、肩背",
    persona: "水库、龙、变化者", imagery: ["水库", "云雾", "龙", "转折"], places: ["水库", "高地", "东南"], objects: ["瓷器", "船", "书"],
    hidden_stems: ["戊", "乙", "癸"], qualities: ["变化", "包容", "想象", "整合"], shadow: "容易想得多、变得快，先确认自己真正想要什么",
    keywords: ["龙", "土", "水库", "变化", "整合"],
  },
  {
    id: "si", type: "branch", name: "巳", zodiac: "蛇", element: "火", yin_yang: "阴",
    direction: "东南", season: "夏", month: "农历四月", hours: "09:00-10:59", body: "心、眼、咽喉",
    persona: "火种、蛇、洞察者", imagery: ["火种", "蛇行", "日光", "灵感"], places: ["厨房", "灯下", "东南"], objects: ["火", "灯", "香料"],
    hidden_stems: ["丙", "戊", "庚"], qualities: ["洞察", "热情", "表达", "转化"], shadow: "容易敏感、话说得急，先确认事实再回应",
    keywords: ["蛇", "火", "灵感", "洞察", "表达"],
  },
  {
    id: "wu", type: "branch", name: "午", zodiac: "马", element: "火", yin_yang: "阳",
    direction: "南", season: "夏", month: "农历五月", hours: "11:00-12:59", body: "心、眼、血脉",
    persona: "烈马、太阳、奔跑者", imagery: ["烈马", "正午", "奔跑", "光热"], places: ["广场", "路", "南方"], objects: ["马", "灯", "红布"],
    hidden_stems: ["丁", "己"], qualities: ["行动", "热情", "自由", "表达"], shadow: "容易冲动、停不下来，给节奏留一点空白",
    keywords: ["马", "火", "奔跑", "热情", "自由"],
  },
  {
    id: "wei", type: "branch", name: "未", zodiac: "羊", element: "土", yin_yang: "阴",
    direction: "西南", season: "夏", month: "农历六月", hours: "13:00-14:59", body: "脾、胃、腹部",
    persona: "草原、羊、照料者", imagery: ["草原", "木库", "羊群", "午后"], places: ["草地", "庭院", "西南"], objects: ["陶器", "木器", "食物"],
    hidden_stems: ["己", "丁", "乙"], qualities: ["温和", "照料", "审美", "容纳"], shadow: "容易委屈自己、过度照顾别人，先问问自己的需要",
    keywords: ["羊", "土", "草原", "照料", "温和"],
  },
  {
    id: "shen", type: "branch", name: "申", zodiac: "猴", element: "金", yin_yang: "阳",
    direction: "西南", season: "秋", month: "农历七月", hours: "15:00-16:59", body: "肺、大肠、骨骼",
    persona: "刀剑、猴、执行者", imagery: ["矿石", "刀剑", "灵猴", "收割"], places: ["工厂", "路口", "西南"], objects: ["铁", "刀", "钟"],
    hidden_stems: ["庚", "壬", "戊"], qualities: ["机敏", "执行", "边界", "变通"], shadow: "容易话锋太利、过度防备，先确认对方真实意图",
    keywords: ["猴", "金", "执行", "机敏", "边界"],
  },
  {
    id: "you", type: "branch", name: "酉", zodiac: "鸡", element: "金", yin_yang: "阴",
    direction: "西", season: "秋", month: "农历八月", hours: "17:00-18:59", body: "肺、鼻、皮肤",
    persona: "珠玉、鸡、审美者", imagery: ["珠玉", "秋月", "精工", "归巢"], places: ["珠宝店", "工作室", "西方"], objects: ["玉", "银", "酒"],
    hidden_stems: ["辛"], qualities: ["精致", "原则", "审美", "收束"], shadow: "容易挑剔、怕出错，允许自己先完成再完善",
    keywords: ["鸡", "金", "珠玉", "审美", "收束"],
  },
  {
    id: "xu", type: "branch", name: "戌", zodiac: "狗", element: "土", yin_yang: "阳",
    direction: "西北", season: "秋", month: "农历九月", hours: "19:00-20:59", body: "胃、皮肤、膝",
    persona: "火库、狗、守护者", imagery: ["火库", "城墙", "守夜", "归藏"], places: ["仓库", "城门", "西北"], objects: ["砖", "灯", "锁"],
    hidden_stems: ["戊", "辛", "丁"], qualities: ["忠诚", "守护", "责任", "收束"], shadow: "容易过度负责、放不下，分清哪些责任真正属于你",
    keywords: ["狗", "土", "火库", "守护", "责任"],
  },
  {
    id: "hai", type: "branch", name: "亥", zodiac: "猪", element: "水", yin_yang: "阴",
    direction: "西北", season: "冬", month: "农历十月", hours: "21:00-22:59", body: "肾、膀胱、足",
    persona: "大海、猪、归藏者", imagery: ["大海", "夜空", "归藏", "远行"], places: ["海边", "港口", "北方"], objects: ["水", "船", "墨"],
    hidden_stems: ["壬", "甲"], qualities: ["包容", "直觉", "远方", "休息"], shadow: "容易逃避、想得太远，先回到今天能做的一步",
    keywords: ["猪", "水", "大海", "包容", "归藏"],
  },
];

const STEM_BY_NAME = new Map(STEMS.map((item) => [item.name, item]));
const BRANCH_BY_NAME = new Map(BRANCHES.map((item) => [item.name, item]));
const ALL = [...STEMS, ...BRANCHES];

const STEM_HE = [["甲", "己", "土"], ["乙", "庚", "金"], ["丙", "辛", "水"], ["丁", "壬", "木"], ["戊", "癸", "火"]];
const STEM_CHONG = [["甲", "庚"], ["乙", "辛"], ["丙", "壬"], ["丁", "癸"]];
const BRANCH_HE = [["子", "丑", "土"], ["寅", "亥", "木"], ["卯", "戌", "火"], ["辰", "酉", "金"], ["巳", "申", "水"], ["午", "未", "土"]];
const BRANCH_CHONG = [["子", "午"], ["丑", "未"], ["寅", "申"], ["卯", "酉"], ["辰", "戌"], ["巳", "亥"]];
const BRANCH_HAI = [["子", "未"], ["丑", "午"], ["寅", "巳"], ["卯", "辰"], ["申", "亥"], ["酉", "戌"]];
const SAN_HE = [["申", "子", "辰", "水"], ["亥", "卯", "未", "木"], ["寅", "午", "戌", "火"], ["巳", "酉", "丑", "金"]];
const SAN_HUI = [["寅", "卯", "辰", "木"], ["巳", "午", "未", "火"], ["申", "酉", "戌", "金"], ["亥", "子", "丑", "水"]];

function pairOf(list, name, index = 0) {
  return list.find((item) => item[index] === name) || null;
}

function relatedBranches(name) {
  const groups = [];
  const he = pairOf(BRANCH_HE, name);
  if (he) groups.push({ relation: "六合", names: [he[1]], note: `${name}与${he[1]}六合，合化${he[2]}，象意上偏向连接、协商与相互补位。` });
  const chong = pairOf(BRANCH_CHONG, name);
  if (chong) groups.push({ relation: "六冲", names: [chong[1]], note: `${name}与${chong[1]}相冲，象意上代表拉扯、变动与重新校准，不等于坏事。` });
  const hai = pairOf(BRANCH_HAI, name);
  if (hai) groups.push({ relation: "六害", names: [hai[1]], note: `${name}与${hai[1]}相害，提醒在关系里留意隐性消耗与未说出口的期待。` });
  const sanhe = SAN_HE.find((item) => item.slice(0, 3).includes(name));
  if (sanhe) groups.push({ relation: "三合", names: sanhe.slice(0, 3).filter((item) => item !== name), note: `${sanhe.slice(0, 3).join("、")}三合${sanhe[3]}，象意上是一种互相成全的合力。` });
  const sanhui = SAN_HUI.find((item) => item.slice(0, 3).includes(name));
  if (sanhui) groups.push({ relation: "三会", names: sanhui.slice(0, 3).filter((item) => item !== name), note: `${sanhui.slice(0, 3).join("、")}三会${sanhui[3]}，象意上偏向同方向、同季节的聚集。` });
  return groups;
}

function relatedStems(name) {
  const groups = [];
  const he = pairOf(STEM_HE, name);
  if (he) groups.push({ relation: "五合", names: [he[1]], note: `${name}与${he[1]}五合化${he[2]}，象意上偏向吸引、合作与互补。` });
  const chong = pairOf(STEM_CHONG, name);
  if (chong) groups.push({ relation: "相冲", names: [chong[1]], note: `${name}与${chong[1]}相冲，象意上代表不同方向的张力，需要沟通与校准。` });
  const element = STEM_BY_NAME.get(name)?.element;
  const same = STEMS.filter((item) => item.element === element && item.name !== name).map((item) => item.name);
  if (same.length > 0) groups.push({ relation: "同类", names: same, note: `${name}与${same.join("、")}同属${element}，象意上共享相似的气质，也会放大同一种倾向。` });
  return groups;
}

function summaryOf(item) {
  return {
    id: item.id,
    type: item.type,
    name: item.name,
    element: item.element,
    yin_yang: item.yin_yang,
    direction: item.direction,
    season: item.season,
    persona: item.persona,
    imagery: item.imagery,
    tags: item.keywords,
  };
}

function combinedEntry(stem, branch) {
  return {
    id: `gz_${stem.id}_${branch.id}`,
    type: "ganzhi",
    name: `${stem.name}${branch.name}`,
    element: stem.element,
    yin_yang: `${stem.yin_yang}干配${branch.yin_yang}支`,
    direction: `${stem.direction} / ${branch.direction}`,
    season: `${stem.season} / ${branch.season}`,
    persona: `${stem.persona}，落在${branch.persona}`,
    imagery: [...stem.imagery.slice(0, 2), ...branch.imagery.slice(0, 2)],
    places: [...new Set([...stem.places, ...branch.places])].slice(0, 5),
    objects: [...new Set([...stem.objects, ...branch.objects])].slice(0, 5),
    qualities: [...new Set([...stem.qualities, ...branch.qualities])].slice(0, 6),
    shadow: `${stem.shadow}；${branch.shadow}`,
    hidden_stems: branch.hidden_stems,
    keywords: [...new Set([...stem.keywords, ...branch.keywords])].slice(0, 8),
    stem: summaryOf(stem),
    branch: summaryOf(branch),
    relations: relatedBranches(branch.name),
    disclaimer: DISCLAIMER,
  };
}

export function listGanzhiImagery({ query = "" } = {}) {
  const keyword = String(query || "").trim();
  const pool = keyword ? ALL.filter((item) => [item.name, item.element, item.persona, item.shadow, ...item.keywords, ...item.imagery, ...item.qualities].join(" ").includes(keyword)) : ALL;
  return {
    stems: (keyword ? STEMS.filter((item) => pool.includes(item) && item.type === "stem") : STEMS).map(summaryOf),
    branches: (keyword ? BRANCHES.filter((item) => pool.includes(item) && item.type === "branch") : BRANCHES).map(summaryOf),
    total: pool.length,
    query: keyword,
    disclaimer: DISCLAIMER,
  };
}

export function getGanzhiEntry(name = "") {
  const text = String(name || "").trim();
  if (!text) return null;
  if (STEM_BY_NAME.has(text)) return { ...STEM_BY_NAME.get(text), relations: relatedStems(text), disclaimer: DISCLAIMER };
  if (BRANCH_BY_NAME.has(text)) return { ...BRANCH_BY_NAME.get(text), relations: relatedBranches(text), disclaimer: DISCLAIMER };
  if (text.length === 2 && STEM_BY_NAME.has(text[0]) && BRANCH_BY_NAME.has(text[1])) {
    return combinedEntry(STEM_BY_NAME.get(text[0]), BRANCH_BY_NAME.get(text[1]));
  }
  return null;
}

export function getGanzhiGraph({ center = "" } = {}) {
  const text = String(center || "").trim();
  const entry = text ? getGanzhiEntry(text) : null;
  const centerNode = entry?.type === "ganzhi"
    ? { id: entry.id, name: entry.name, type: "ganzhi", element: entry.element, note: entry.persona }
    : entry ? { id: entry.id, name: entry.name, type: entry.type, element: entry.element, note: entry.persona } : null;
  const groups = (entry?.relations || []).map((relation) => ({
    relation: relation.relation,
    note: relation.note,
    nodes: relation.names.map((name) => {
      const item = STEM_BY_NAME.get(name) || BRANCH_BY_NAME.get(name);
      return { id: item.id, name: item.name, type: item.type, element: item.element, note: item.persona };
    }),
  }));
  const nodes = [centerNode, ...groups.flatMap((group) => group.nodes)].filter(Boolean);
  const links = centerNode ? groups.flatMap((group) => group.nodes.map((node) => ({ from: centerNode.id, to: node.id, relation: group.relation }))) : [];
  return {
    center: centerNode,
    groups,
    nodes,
    links,
    overview: text ? [] : ALL.map(summaryOf),
    disclaimer: DISCLAIMER,
  };
}

const ELEMENT_GENERATES = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const ELEMENT_CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

function pairMatch(list, a, b) {
  return list.find((item) => (item[0] === a && item[1] === b) || (item[0] === b && item[1] === a)) || null;
}

/** 两个天干之间的关系：五合 / 相冲 / 同类；没有直接关系时回落到五行生克。 */
export function getStemRelation(aName, bName) {
  const a = STEM_BY_NAME.get(aName);
  const b = STEM_BY_NAME.get(bName);
  if (!a || !b) return null;
  const he = pairMatch(STEM_HE, aName, bName);
  if (he) {
    return { key: "he", label: "五合", element: he[2], note: `${aName}与${bName}五合化${he[2]}，象意上偏向吸引、合作与互补。` };
  }
  const chong = pairMatch(STEM_CHONG, aName, bName);
  if (chong) {
    return { key: "chong", label: "相冲", note: `${aName}与${bName}相冲，象意上代表不同方向的张力，需要沟通与校准。` };
  }
  if (a.element === b.element) {
    return { key: "same", label: "同类", note: `${aName}与${bName}同属${a.element}，象意上共享相似气质，也会放大同一种倾向。` };
  }
  return getElementRelation(a.element, b.element);
}

/** 两个地支之间的关系，可能同时命中多个（如既六合又三合）。 */
export function getBranchRelation(aName, bName) {
  const a = BRANCH_BY_NAME.get(aName);
  const b = BRANCH_BY_NAME.get(bName);
  if (!a || !b) return [];
  const out = [];
  const he = pairMatch(BRANCH_HE, aName, bName);
  if (he) {
    out.push({ key: "he", label: "六合", element: he[2], note: `${aName}与${bName}六合，象意上偏向连接、协商与相互补位。` });
  }
  const chong = pairMatch(BRANCH_CHONG, aName, bName);
  if (chong) {
    out.push({ key: "chong", label: "六冲", note: `${aName}与${bName}相冲，象意上代表拉扯、变动与重新校准，不等于坏事。` });
  }
  const hai = pairMatch(BRANCH_HAI, aName, bName);
  if (hai) {
    out.push({ key: "hai", label: "六害", note: `${aName}与${bName}相害，提醒在关系里留意隐性消耗与未说出口的期待。` });
  }
  const sanhe = SAN_HE.find((item) => item.slice(0, 3).includes(aName) && item.slice(0, 3).includes(bName));
  if (sanhe) {
    out.push({ key: "sanhe", label: "三合", element: sanhe[3], note: `${sanhe.slice(0, 3).join("、")}三合${sanhe[3]}，象意上是一种互相成全的合力。` });
  }
  const sanhui = SAN_HUI.find((item) => item.slice(0, 3).includes(aName) && item.slice(0, 3).includes(bName));
  if (sanhui) {
    out.push({ key: "sanhui", label: "三会", element: sanhui[3], note: `${sanhui.slice(0, 3).join("、")}三会${sanhui[3]}，象意上偏向同方向、同季节的聚集。` });
  }
  if (out.length === 0) {
    const element = getElementRelation(a.element, b.element);
    if (element) out.push(element);
  }
  return out;
}

/** 五行关系：同气 / 生 / 被生 / 克 / 被克。 */
export function getElementRelation(aElement, bElement) {
  const a = String(aElement || "");
  const b = String(bElement || "");
  if (!a || !b) return null;
  if (a === b) {
    return { key: "same", label: "同气", note: `${a}与${b}同属一行，气质相近，容易互相放大，也容易缺少外部制衡。` };
  }
  if (ELEMENT_GENERATES[a] === b) {
    return { key: "generate", label: `${a}生${b}`, note: `${a}生${b}，象意上是我在滋养、推动对方，投入感更强。` };
  }
  if (ELEMENT_GENERATES[b] === a) {
    return { key: "generated", label: `${b}生${a}`, note: `${b}生${a}，象意上外部条件在滋养你，可以借力。` };
  }
  if (ELEMENT_CONTROLS[a] === b) {
    return { key: "control", label: `${a}克${b}`, note: `${a}克${b}，象意上你想推动或约束这件事，但会比较耗神。` };
  }
  if (ELEMENT_CONTROLS[b] === a) {
    return { key: "controlled", label: `${b}克${a}`, note: `${b}克${a}，象意上外部压力偏强，先补条件、找支持，再决定推进速度。` };
  }
  return null;
}

export { DISCLAIMER as GANZHI_IMAGERY_DISCLAIMER, STEMS as GANZHI_STEMS, BRANCHES as GANZHI_BRANCHES };
