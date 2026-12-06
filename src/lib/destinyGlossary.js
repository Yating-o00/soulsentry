// 命理排盘的点击解释：把盘面术语翻译成日常语言。
// 这些是传统文化里的常见释义，用于帮助看懂盘面，不做确定性判断。

const DISCLAIMER = "这是传统命理里的常见解释，用来帮助你看懂盘面；单颗星、单个宫位不能单独下结论，也不构成对现实结果的判断。";

const PALACE_MEANINGS = {
  命宫: "自我、性格底色和人生主轴。看一个人习惯怎么面对世界，以及这一生最在意什么。",
  兄弟: "同辈、朋友、合作关系和资源竞争。也反映你与平辈相处时的距离感。",
  夫妻: "亲密关系、伴侣互动和长期承诺。看你在关系里的需求、吸引类型和磨合方式。",
  子女: "子女缘、创作表达和带出去的作品。也代表你内在的“孩子气”和创造力。",
  财帛: "收入方式、金钱观和资源调度。重点不是“有多少钱”，而是你怎么赚钱、怎么花钱。",
  疾厄: "身体信号、压力反应和健康习惯。传统上用来提醒容易忽略的消耗，不替代医学判断。",
  迁移: "出行、异地、外部环境和陌生场景。看你在离开熟悉环境后的状态与机会。",
  仆役: "朋友、团队、下属和社交圈。也反映你容易遇到什么样的合作者。",
  交友: "朋友、团队、下属和社交圈。也反映你容易遇到什么样的合作者。",
  官禄: "事业角色、职业路径和社会成就。看你在工作里靠什么立足、适合什么节奏。",
  田宅: "家庭空间、居住环境和资产积累。也代表你需要的安全感和生活底盘。",
  福德: "精神享受、兴趣、休息方式和内在满足。看你怎么恢复能量、什么让你觉得值得。",
  父母: "长辈、权威、文书和制度支持。也反映你与规则、学历、证照之间的关系。",
};

const STAR_MEANINGS = {
  紫微: "尊贵、主导、组织与面子。习惯把事情扛起来，也容易对自己和他人要求高。",
  天机: "思考、策划、变动与灵活。脑子转得快，适合做需要判断和调整的事。",
  太阳: "外放、付出、名誉与公共角色。愿意照亮别人，但也要注意别把自己耗空。",
  武曲: "行动、财务、执行与刚毅。做事直接，适合把资源变成具体成果。",
  天同: "温和、享受、情绪与福气。重视舒服和关系，压力大时容易想躲一躲。",
  廉贞: "欲望、规则、公关与复杂关系。有手腕也有边界课题，适合在规则里发挥。",
  天府: "稳定、资源、包容与守成。擅长积累和调度，喜欢有掌控感的生活。",
  太阴: "内敛、细腻、财务与照顾。重感受和安全感，适合长期经营。",
  贪狼: "欲望、社交、才艺与变化。兴趣广、会来事，需要给自己设一个聚焦点。",
  巨门: "表达、研究、质疑与口舌。适合靠专业和表达吃饭，注意沟通方式。",
  天相: "协调、服务、体面与规则。擅长做连接和辅助，重视分寸感。",
  天梁: "照顾、原则、长辈与化解。容易成为别人的靠山，也要允许自己被照顾。",
  七杀: "决断、压力、开创与竞争。适合打硬仗，但要避免长期绷得太紧。",
  破军: "破旧立新、变动、消耗与突破。人生常有重新开始，关键是别把资源一次用尽。",
  左辅: "助力、贵人和团队支持。代表身边容易出现愿意帮你的人。",
  右弼: "助力、人缘和协调。擅长把关系接起来，也容易得到实际支持。",
  文昌: "学习、文书、考试和条理。适合把想法写清楚、按规则推进。",
  文曲: "表达、才艺、审美和感受力。适合内容、艺术、沟通类的事。",
  天魁: "贵人、机会和被看见。关键时刻容易遇到提携。",
  天钺: "贵人、资源和隐性支持。帮助往往不张扬，需要你主动接住。",
  禄存: "资源、积累和保守。适合稳稳存下东西，但容易过度求安全。",
  天马: "变动、奔波、出行和机会流动。适合动起来，但要给自己留休息。",
  擎羊: "阻力、冲劲和直接。容易硬碰硬，学会借力比硬扛更省劲。",
  陀罗: "拖延、坚持和反复。事情容易磨，但也适合做需要耐心的长期活。",
  火星: "急变、爆发和行动。来得快去得也快，重要决定先降速。",
  铃星: "紧张、警觉和突发。容易想太多，先把事实和猜测分开。",
  地空: "空耗、想象和放下。容易有落差感，适合把想法落到具体。",
  地劫: "消耗、取舍和突破。提醒你别在不对的地方持续投入。",
  红鸾: "喜事、关系和吸引力。容易有情感或合作上的好消息。",
  天喜: "喜庆、人缘和轻松。适合社交、庆祝和表达善意。",
  天姚: "桃花、吸引和审美。有魅力，也要分清短暂心动和长期选择。",
  咸池: "桃花、欲望和吸引。容易被人注意，注意边界和节奏。",
};

const MUTAGEN_MEANINGS = {
  化禄: "资源、机会和顺遂感。代表这件事比较容易得到实际好处或帮助。",
  化权: "掌控、责任和推动力。代表这件事需要你拿主意，也容易带来压力。",
  化科: "名声、学习、贵人和规则。代表适合用专业、文书和口碑来推进。",
  化忌: "执着、压力、缺口和需要留意的地方。不是“坏”，而是提醒你别在这里硬撑或反复消耗。",
};

// 盘面里四化常用「禄/权/科/忌」的简称，统一补上别名。
for (const [short, full] of [["禄", "化禄"], ["权", "化权"], ["科", "化科"], ["忌", "化忌"]]) {
  MUTAGEN_MEANINGS[short] = MUTAGEN_MEANINGS[full];
}

const BRIGHTNESS_MEANINGS = {
  庙: "能量比较能发挥，优点容易被看见。",
  旺: "能量充足，做事比较有底气。",
  得: "状态中上，适合稳步推进。",
  利: "比较顺手，但需要配合现实条件。",
  平: "中性，更多看宫位和四化怎么组合。",
  不: "发挥受限，容易有力使不出。",
  陷: "能量偏弱或容易走偏，适合降低期待、借力而行。",
};

const TEN_GOD_MEANINGS = {
  比肩: "自我、同辈和竞争。强调“我自己来”，也容易和人比较。",
  劫财: "合作、分享和冲动。容易因人情或竞争而分掉资源。",
  食神: "表达、才华、享受和稳定输出。适合把东西做出来、讲清楚。",
  伤官: "突破、批判和不受拘束。有创造力，但要注意表达的分寸。",
  偏财: "流动的资源、机会和人脉。适合抓机会，也要控制风险。",
  正财: "稳定的收入、务实和长期积累。重视可预期的回报。",
  七杀: "压力、竞争、行动和决断。适合打硬仗，但要避免长期紧绷。",
  正官: "规则、责任、职位和秩序。适合在体系里承担责任。",
  偏印: "偏门学习、直觉和保护。容易想得深，也可能过度防备。",
  正印: "学习、支持、资质和安全感。适合通过积累和贵人往前走。",
};

const PILLAR_MEANINGS = {
  year: "年柱代表家族、早年环境和外部大背景。看事情时先看它给你的起点和资源。",
  month: "月柱代表青年阶段、事业环境、父母和社会角色。也是判断季节强弱的重要位置。",
  day: "日柱代表你自己和亲密关系。日干是“日主”，也就是整张八字的核心视角。",
  hour: "时柱代表晚年、子女、成果和内在愿景。看一件事最终想落到哪里。",
};

const ELEMENT_MEANINGS = {
  木: "木代表生长、规划、学习和向外舒展。木旺的人重视方向和成长，木弱时容易犹豫或缺少持续力。",
  火: "火代表表达、热情、被看见和行动。火旺的人有感染力，火弱时容易动力不足或不敢表现。",
  土: "土代表稳定、承载、信任和落地。土旺的人能扛事，土弱时容易缺少安全感和执行力。",
  金: "金代表规则、边界、判断和结果。金旺的人果断、有标准，金弱时容易难以下决定或边界模糊。",
  水: "水代表流动、信息、共情和适应。水旺的人聪明、灵活，水弱时容易缺少变通或休息不足。",
};

const ROLE_MEANINGS = {
  比劫: "比劫代表自我、同辈、竞争和伙伴。用得好是行动力，用过头是内耗。",
  印星: "印星代表学习、支持、资质和恢复。用得好是底气和贵人，用过头是依赖和想太多。",
  食伤: "食伤代表表达、创造、技艺和输出。用得好是作品和影响力，用过头是耗散。",
  财星: "财星代表资源、收入、务实结果和掌控。用得好是成果，用过头是过度追逐。",
  官杀: "官杀代表规则、责任、职位和压力。用得好是担当，用过头是紧绷和压迫感。",
};

const QIMEN_DOOR_MEANINGS = {
  开: "开门：开端、公开、机会和向外拓展。适合启动、沟通、争取资源。",
  休: "休门：休息、恢复、贵人和缓一缓。适合调养、请教、做幕后准备。",
  生: "生门：生长、财源、机会和持续投入。适合谈钱、做长期布局。",
  伤: "伤门：竞争、冲撞、阻力和伤害。适合竞技或处理硬问题，不宜硬碰关系。",
  杜: "杜门：堵塞、隐藏、技术和保密。适合研究、闭门做事、避免张扬。",
  景: "景门：展示、文书、名声和传播。适合发声、做内容、看信息。",
  死: "死门：停滞、结束、旧事和需要收尾。适合清理、止损，不适合强行启动。",
  惊: "惊门：惊扰、口舌、突发和不确定。适合预警和沟通，不宜情绪化决策。",
};

const QIMEN_STAR_MEANINGS = {
  天蓬: "天蓬偏冒险、流动和资源争夺，提醒你别只看眼前利益。",
  天任: "天任偏承载、稳定和长期，适合做基础工作。",
  天冲: "天冲偏行动、速度和冲突，适合快事，注意别太急。",
  天辅: "天辅偏学习、辅助和贵人，适合请教与协作。",
  天英: "天英偏表达、名气和火光，适合展示，注意情绪。",
  天芮: "天芮偏问题、疾病和需要修复的地方，提醒先处理隐患。",
  天柱: "天柱偏规则、阻断和口舌，适合把边界说清。",
  天心: "天心偏管理、医药和核心决策，适合抓主线。",
  天禽: "天禽偏中央、协调和整合，适合做连接和统筹。",
};

const QIMEN_GOD_MEANINGS = {
  值符: "值符是主事之神，代表这件事的核心力量和主导方向。",
  腾蛇: "腾蛇代表变化、缠绕和不安，提醒你别被想象带着走。",
  太阴: "太阴代表隐藏、细腻和暗中助力，适合低调推进。",
  六合: "六合代表合作、连接和撮合，适合谈合作与关系。",
  白虎: "白虎代表压力、冲突和硬碰硬，重要决定先降速。",
  玄武: "玄武代表隐瞒、信息和不确定，提醒你核实事实。",
  九地: "九地代表稳固、守成和向下扎根，适合长期布局。",
  九天: "九天代表高远、外放和机会，适合向上争取。",
};

function normalizeTerm(value) {
  return String(value || "")
    .replace(/開/g, "开")
    .replace(/傷/g, "伤")
    .replace(/驚/g, "惊")
    .replace(/陰/g, "阴")
    .replace(/陽/g, "阳")
    .replace(/門/g, "门")
    .trim();
}

function look(map, name, fallback = "") {
  const raw = String(name || "").trim();
  const normalized = normalizeTerm(raw);
  return map[raw] || map[normalized] || map[normalized.replace(/门$/, "")] || fallback;
}

function starLine(star) {
  const name = String(star?.name || "").trim();
  if (!name) return "";
  const bits = [];
  if (star.brightness) bits.push(star.brightness);
  if (star.mutagen) bits.push(star.mutagen);
  const suffix = bits.length > 0 ? `（${bits.join(" · ")}）` : "";
  return `${name}${suffix}：${look(STAR_MEANINGS, name, "这颗星要结合所在宫位、亮度和四化一起看，单看星名不做结论。")}`;
}

function brightnessLine(brightness) {
  if (!brightness) return "";
  return `${brightness}：${look(BRIGHTNESS_MEANINGS, brightness, "亮度只说明这颗星在当前宫位的发挥状态，不等于吉凶。")}`;
}

export function explainPalace(palace) {
  if (!palace) return null;
  const name = String(palace.name || "");
  const palaceName = name.endsWith("宫") ? name : `${name}宫`;
  const major = Array.isArray(palace.major_stars) ? palace.major_stars : [];
  const minor = Array.isArray(palace.minor_stars) ? palace.minor_stars : [];
  const adjective = Array.isArray(palace.adjective_stars) ? palace.adjective_stars : [];
  const sections = [
    {
      title: "这个宫位看什么",
      content: look(PALACE_MEANINGS, name, "这个宫位代表一个具体的生活领域，需要结合里面的星曜一起看。"),
    },
    {
      title: "主星",
      content: major.length > 0 ? "主星是这个宫位最显眼的力量，但还要看亮度和四化。" : "这个宫位没有主星，传统上会借对宫的星曜来参考，不等于没有内容。",
      items: major.map(starLine).filter(Boolean),
    },
    {
      title: "辅星与杂曜",
      content: minor.length + adjective.length > 0 ? "辅星和杂曜更像细节和触发条件，用来补充主星的表现方式。" : "这个宫位没有明显的辅星或杂曜，重点回到主星和宫位本身。",
      items: [...minor, ...adjective].slice(0, 10).map(starLine).filter(Boolean),
    },
  ];
  const notes = [];
  if (palace.is_body_palace) notes.push("这是身宫：传统上强调后天投入和实际落点，不只是先天性格。");
  if (palace.is_original_palace) notes.push("这是来因宫：常用来观察这件事最初的动因。");
  if (palace.decadal?.range) notes.push(`大限范围：${palace.decadal.range.join("-")} 岁。`);
  if (notes.length > 0) sections.push({ title: "这张盘的补充", content: notes.join(" "), items: [] });
  return {
    title: palaceName,
    subtitle: `${palace.heavenly_stem || ""}${palace.earthly_branch || ""} · ${major.length > 0 ? major.map((star) => star.name).join("、") : "空宫"}`,
    badge: "十二宫",
    sections,
    disclaimer: DISCLAIMER,
  };
}

export function explainBaziPillar(key, pillar) {
  if (!pillar) return null;
  const label = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" }[key] || "柱";
  const sections = [
    {
      title: "柱位含义",
      content: PILLAR_MEANINGS[key] || "四柱各自代表不同的人生层面，需要合在一起看。",
    },
    {
      title: "天干十神",
      content: pillar.shi_shen && pillar.shi_shen !== "日主"
        ? `${pillar.shi_shen}：${look(TEN_GOD_MEANINGS, pillar.shi_shen, "十神描述这个天干与日主的关系，是一种功能角色。")}`
        : "这一柱是日主本身，代表你自己看世界的核心视角。",
      items: [],
    },
    {
      title: "藏干",
      content: Array.isArray(pillar.hidden_stems) && pillar.hidden_stems.length > 0 ? "地支里藏着的天干，代表这个柱位更细的层次。" : "这柱没有额外藏干信息。",
      items: (pillar.hidden_stems || []).map((stem) => `${stem}：${look(ELEMENT_MEANINGS, stemElementOf(stem), "")}`),
    },
    {
      title: "纳音与地势",
      content: [pillar.na_yin ? `纳音：${pillar.na_yin}` : "", pillar.di_shi ? `地势：${pillar.di_shi}` : ""].filter(Boolean).join("；") || "这柱没有额外的纳音/地势信息。",
      items: [],
    },
  ];
  return {
    title: `${label} · ${pillar.gan_zhi}`,
    subtitle: pillar.shi_shen || "",
    badge: "四柱",
    sections,
    disclaimer: DISCLAIMER,
  };
}

function stemElementOf(stem) {
  const stems = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const elements = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"];
  return elements[stems.indexOf(stem)] || "";
}

export function explainElement(item) {
  if (!item) return null;
  const element = String(item.element || "");
  return {
    title: `五行 · ${element}`,
    subtitle: `${item.pct ?? item.score ?? 0}% · ${item.role || ""}`,
    badge: "五行",
    sections: [
      { title: "这个五行代表什么", content: look(ELEMENT_MEANINGS, element, "五行是传统命理用来描述能量和关系的模型。") },
      item.role ? { title: "在你的盘里", content: `${item.role}：${look(ROLE_MEANINGS, item.role, "这个角色描述它与日主的关系。")}` } : null,
      { title: "强弱怎么看", content: `当前占比约 ${item.pct ?? item.score ?? 0}%，状态标记为“${item.level || "—"}”。强弱只是权重模型的结果，代表哪种能量更显眼，不直接等于好坏。` },
    ].filter(Boolean),
    disclaimer: DISCLAIMER,
  };
}

export function explainScope(label, scope) {
  if (!scope) return null;
  const stem = scope.heavenlyStem || scope.heavenly_stem || "";
  const branch = scope.earthlyBranch || scope.earthly_branch || "";
  return {
    title: label,
    subtitle: [stem, branch].filter(Boolean).join("") || scope.name || "",
    badge: "运限",
    sections: [
      {
        title: "这个时间层看什么",
        content: `${label}是传统命理里的时间层级，用来看某一段时间更容易触发哪些主题。它描述的是节奏和结构，不是具体事件预告。`,
      },
      {
        title: "四化",
        content: Array.isArray(scope.mutagen) && scope.mutagen.length > 0 ? "四化是这个时间层落在盘上的四个重点。" : "这个时间层没有额外的四化信息。",
        items: (scope.mutagen || []).map((item) => `${item}：${look(MUTAGEN_MEANINGS, item, "四化用来标记这一段时间的关注点。")}`),
      },
      {
        title: "看盘提醒",
        content: "先看它落在哪个宫位，再看宫里的主星和四化；不要只凭一个时间干支下结论。",
        items: [],
      },
    ],
    disclaimer: DISCLAIMER,
  };
}

export function explainQimenPalace(palace) {
  if (!palace) return null;
  const door = normalizeTerm(palace.door || "");
  const star = String(palace.star || "");
  const god = String(palace.god || "");
  const sections = [
    {
      title: "这个方位",
      content: `${palace.direction || "方位"}对应奇门九宫之一。传统上用来观察某个方向上的气势、阻力和可用资源。`,
    },
    {
      title: "八门",
      content: look(QIMEN_DOOR_MEANINGS, door, "门代表这个方位当前更容易发生什么样的互动。"),
      items: [],
    },
    {
      title: "九星与八神",
      content: "星和神用来补充这个方位的状态与助力。",
      items: [
        star ? `${star}：${look(QIMEN_STAR_MEANINGS, star, "这颗星需要结合落宫和门一起看。")}` : "",
        god ? `${god}：${look(QIMEN_GOD_MEANINGS, god, "八神描述这个方位的力量性质。")}` : "",
      ].filter(Boolean),
    },
  ];
  return {
    title: `${palace.direction || ""} · ${palace.door || "无门"}`,
    subtitle: [palace.star, palace.god].filter(Boolean).join(" · "),
    badge: "奇门",
    sections,
    disclaimer: DISCLAIMER,
  };
}

export function explainStar(star, palaceName = "") {
  if (!star) return null;
  const name = String(star.name || "");
  return {
    title: name,
    subtitle: [palaceName, star.brightness, star.mutagen].filter(Boolean).join(" · "),
    badge: "星曜",
    sections: [
      { title: "这颗星的意思", content: look(STAR_MEANINGS, name, "这颗星要结合所在宫位、亮度和四化一起看，单看星名不做结论。") },
      star.brightness ? { title: "亮度", content: brightnessLine(star.brightness) } : null,
      star.mutagen ? { title: "四化", content: `${star.mutagen}：${look(MUTAGEN_MEANINGS, star.mutagen, "四化用来标记这颗星在当前盘里的重点。")}` } : null,
    ].filter(Boolean),
    disclaimer: DISCLAIMER,
  };
}

export { PALACE_MEANINGS, STAR_MEANINGS, TEN_GOD_MEANINGS, QIMEN_DOOR_MEANINGS, DISCLAIMER as DESTINY_GLOSSARY_DISCLAIMER };
