// 厨房搭子 · 常见菜系食谱与食材配比数据：前后端共用。
// 做法与用量用于家常参考，可按人数、口味和现有食材等比调整；涉及过敏或慢病请遵医嘱。

export const KITCHEN_CUISINES = [
  { id: "all", label: "全部菜系" },
  { id: "家常", label: "家常菜" },
  { id: "川菜", label: "川菜" },
  { id: "粤菜", label: "粤菜" },
  { id: "鲁菜", label: "鲁菜" },
  { id: "湘菜", label: "湘菜" },
  { id: "苏菜", label: "苏菜" },
  { id: "浙菜", label: "浙菜" },
  { id: "闽菜", label: "闽菜" },
  { id: "徽菜", label: "徽菜" },
  { id: "东北菜", label: "东北菜" },
  { id: "西北菜", label: "西北菜" },
  { id: "云南菜", label: "云南菜" },
  { id: "日料", label: "日料" },
  { id: "韩餐", label: "韩餐" },
  { id: "东南亚", label: "东南亚菜" },
  { id: "印度菜", label: "印度菜" },
  { id: "西餐", label: "西餐" },
  { id: "素食", label: "素食" },
  { id: "主食", label: "主食" },
  { id: "早餐", label: "早餐" },
  { id: "汤羹", label: "汤羹" },
  { id: "甜品", label: "甜品" },
];

/** 常见叫法映射到菜系 id，用户搜「泰国菜」「日本菜」也能命中对应菜系。 */
const CUISINE_ALIASES = {
  泰国菜: "东南亚", 泰餐: "东南亚", 泰式: "东南亚", 越南菜: "东南亚", 东南亚菜: "东南亚",
  日本菜: "日料", 日式: "日料", 日本料理: "日料",
  韩国菜: "韩餐", 韩式: "韩餐", 韩国料理: "韩餐",
  印度: "印度菜",
  新疆菜: "西北菜", 新疆: "西北菜", 陕西菜: "西北菜", 西北: "西北菜",
  云南: "云南菜", 滇菜: "云南菜",
  广东菜: "粤菜", 粤式: "粤菜", 四川菜: "川菜", 四川: "川菜", 湖南菜: "湘菜", 湖南: "湘菜",
  山东菜: "鲁菜", 江苏菜: "苏菜", 浙江菜: "浙菜", 福建菜: "闽菜", 安徽菜: "徽菜", 东北: "东北菜",
  素菜: "素食", 吃素: "素食", 蔬菜: "素食", 甜品: "甜品", 甜点: "甜品", 早点: "早餐", 早饭: "早餐",
  家常菜: "家常", 西式: "西餐", 意大利菜: "西餐",
};

export const KITCHEN_RECIPES = [
  {
    id: "tomato-egg",
    name: "西红柿炒蛋",
    cuisine: "家常",
    emoji: "🍅🥚",
    animation: "sizzle",
    time_min: 12,
    difficulty: "入门",
    servings: 2,
    tags: ["快手", "下饭", "少油可选"],
    intro: "酸甜家常第一名，关键是把蛋炒嫩、番茄炒出汁，再合炒收味。",
    ingredients: [
      { name: "西红柿", aliases: ["番茄"], amount: 2, unit: "个", note: "约 400g，熟透的更出汁" },
      { name: "鸡蛋", amount: 3, unit: "个" },
      { name: "葱", amount: 1, unit: "根", optional: true, substitute: "没有葱可以不放，或换蒜末、洋葱碎增香", note: "葱花用于增香和点缀，不影响完成" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "白糖", aliases: ["糖"], amount: 3, unit: "g", optional: true, note: "番茄偏酸时加一点更柔和" },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "备料", action: "西红柿切滚刀块，鸡蛋加一小撮盐打散；葱切葱花（没有可省略）。", time: "3 分钟", tip: "番茄皮厚可先用开水烫 20 秒再去皮。", visual: "chop" },
      { title: "炒鸡蛋", action: "热锅倒一半油，油温六成热倒入蛋液，快速滑散到刚凝固立刻盛出。", time: "1 分钟", tip: "蛋不要炒老，后面还要回锅。", visual: "sizzle" },
      { title: "炒番茄", action: "原锅补少许油，下番茄中火翻炒出汁，加盐和少许糖。", time: "3 分钟", tip: "用锅铲压一压番茄更容易出汁。", visual: "sizzle" },
      { title: "合炒出锅", action: "倒回鸡蛋快速翻炒均匀，撒葱花（可选）即可出锅。", time: "1 分钟", tip: "鸡蛋回锅后不要久炒，裹上番茄汁就关火。", visual: "mix" },
    ],
    tips: ["没有葱：可以不放，或加一点蒜末/洋葱碎；想补色可撒黑芝麻或白芝麻。", "想更嫩：蛋液里加 1 勺清水打匀。"],
  },
  {
    id: "mapo-tofu",
    name: "麻婆豆腐",
    cuisine: "川菜",
    emoji: "🌶️🧈",
    animation: "sizzle",
    time_min: 20,
    difficulty: "进阶",
    servings: 2,
    tags: ["麻辣", "下饭"],
    intro: "麻、辣、烫、香、酥、嫩、鲜、活的经典川味，豆腐先焯水更不易碎。",
    ingredients: [
      { name: "嫩豆腐", aliases: ["豆腐", "南豆腐"], amount: 400, unit: "g" },
      { name: "牛肉末", aliases: ["牛肉", "肉末"], amount: 100, unit: "g", optional: true, substitute: "可用猪肉末或香菇末替代" },
      { name: "郫县豆瓣酱", aliases: ["豆瓣酱"], amount: 20, unit: "g" },
      { name: "花椒粉", aliases: ["花椒"], amount: 2, unit: "g" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "姜", amount: 5, unit: "g" },
      { name: "葱", amount: 1, unit: "根", optional: true, substitute: "可省略" },
      { name: "生抽", amount: 10, unit: "ml" },
      { name: "淀粉", aliases: ["玉米淀粉"], amount: 8, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "豆腐焯水", action: "豆腐切 2cm 方块，放入加少许盐的温水中焯 1 分钟捞出。", time: "3 分钟", tip: "水微开即可，不要大火滚煮，豆腐更不易碎。", visual: "boil" },
      { title: "炒肉末", action: "热锅下油，放肉末炒散至微焦，加姜蒜末炒香。", time: "2 分钟", tip: "肉末炒干一点更香。", visual: "sizzle" },
      { title: "炒酱上色", action: "转小火下豆瓣酱炒出红油，加生抽和一碗热水煮开。", time: "2 分钟", tip: "豆瓣酱小火炒，避免糊锅发苦。", visual: "sizzle" },
      { title: "烧豆腐", action: "下豆腐轻推均匀，中小火煮 5 分钟让豆腐入味。", time: "5 分钟", tip: "用锅铲背面推动，别来回翻。", visual: "boil" },
      { title: "勾芡出锅", action: "淀粉加 2 勺水调匀，分两次淋入勾芡，撒花椒粉和葱花。", time: "2 分钟", tip: "芡汁薄薄裹住豆腐即可。", visual: "mix" },
    ],
    tips: ["不吃辣可减半豆瓣酱。", "花椒粉最后撒，麻香更明显。"],
  },
  {
    id: "kung-pao-chicken",
    name: "宫保鸡丁",
    cuisine: "川菜",
    emoji: "🥜🍗",
    animation: "sizzle",
    time_min: 20,
    difficulty: "进阶",
    servings: 2,
    tags: ["酸甜微辣", "下饭"],
    intro: "糊辣荔枝味型：鸡丁滑嫩、花生酥脆，关键是提前调好碗汁。",
    ingredients: [
      { name: "鸡胸肉", aliases: ["鸡肉", "鸡腿肉"], amount: 250, unit: "g" },
      { name: "花生米", aliases: ["花生"], amount: 50, unit: "g" },
      { name: "干辣椒", aliases: ["辣椒"], amount: 8, unit: "个" },
      { name: "花椒", amount: 2, unit: "g" },
      { name: "葱白", aliases: ["葱"], amount: 30, unit: "g" },
      { name: "姜", amount: 5, unit: "g" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "生抽", amount: 12, unit: "ml" },
      { name: "香醋", aliases: ["醋"], amount: 12, unit: "ml" },
      { name: "白糖", aliases: ["糖"], amount: 10, unit: "g" },
      { name: "淀粉", amount: 10, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "腌制鸡丁", action: "鸡肉切 1.5cm 丁，加 5ml 生抽、5g 淀粉和少许水抓匀腌 10 分钟。", time: "10 分钟", tip: "抓到鸡肉发黏，炒出来更嫩。", visual: "mix" },
      { title: "调碗汁", action: "剩余生抽、香醋、白糖、5g 淀粉加 3 勺水调成碗汁。", time: "1 分钟", tip: "糖醋比例约 1:1，可按口味微调。", visual: "mix" },
      { title: "炒香辛料", action: "热油小火炒香干辣椒和花椒，下葱姜蒜爆香。", time: "1 分钟", tip: "辣椒颜色变深即可，别炒黑。", visual: "sizzle" },
      { title: "滑炒鸡丁", action: "转大火下鸡丁快速炒到变色断生。", time: "2 分钟", tip: "大火快炒保持嫩度。", visual: "sizzle" },
      { title: "淋汁收味", action: "倒入碗汁翻炒到浓稠裹匀，最后拌入花生米出锅。", time: "1 分钟", tip: "花生最后放才酥脆。", visual: "mix" },
    ],
    tips: ["花生过敏可省略，或换腰果。", "没有香醋可用米醋代替。"],
  },
  {
    id: "hot-sour-potato",
    name: "酸辣土豆丝",
    cuisine: "川菜",
    emoji: "🥔🌶️",
    animation: "chop",
    time_min: 15,
    difficulty: "入门",
    servings: 2,
    tags: ["酸辣", "爽脆"],
    intro: "土豆丝要脆，切好后一定要洗去淀粉，大火快炒。",
    ingredients: [
      { name: "土豆", amount: 2, unit: "个" },
      { name: "青椒", amount: 1, unit: "个", optional: true, substitute: "可省略或换彩椒" },
      { name: "干辣椒", aliases: ["辣椒"], amount: 4, unit: "个" },
      { name: "花椒", amount: 1, unit: "g", optional: true },
      { name: "蒜", amount: 2, unit: "瓣" },
      { name: "香醋", aliases: ["醋"], amount: 15, unit: "ml" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "切丝泡洗", action: "土豆去皮切细丝，用清水冲洗两遍后再泡 5 分钟，沥干。", time: "6 分钟", tip: "洗掉表面淀粉，炒出来才爽脆不粘。", visual: "chop" },
      { title: "爆香", action: "热锅倒油，小火放花椒、干辣椒和蒜末炒香。", time: "1 分钟", tip: "辣椒微微变色就有香味了。", visual: "sizzle" },
      { title: "大火快炒", action: "转大火下土豆丝和青椒丝翻炒，沿锅边淋入香醋。", time: "2 分钟", tip: "醋分两次放，第一次增香，出锅前再补一点更酸爽。", visual: "sizzle" },
      { title: "调味出锅", action: "加盐翻炒均匀，土豆丝断生仍脆时即可出锅。", time: "1 分钟", tip: "可以夹一根尝，透明但仍脆最好。", visual: "mix" },
    ],
    tips: ["没有青椒可不放。", "刀工不稳可用擦丝器。"],
  },
  {
    id: "steamed-bass",
    name: "清蒸鲈鱼",
    cuisine: "粤菜",
    emoji: "🐟🫚",
    animation: "steam",
    time_min: 20,
    difficulty: "进阶",
    servings: 2,
    tags: ["清淡", "高蛋白"],
    intro: "清蒸的关键是水开再上锅、按重量控时、蒸好倒掉腥水再淋热油。",
    ingredients: [
      { name: "鲈鱼", amount: 1, unit: "条", note: "约 500g，处理干净" },
      { name: "葱", amount: 2, unit: "根" },
      { name: "姜", amount: 15, unit: "g" },
      { name: "蒸鱼豉油", aliases: ["生抽"], amount: 20, unit: "ml", substitute: "没有蒸鱼豉油可用生抽加少许糖和温水调匀" },
      { name: "料酒", amount: 10, unit: "ml", optional: true },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "处理鱼", action: "鱼身两面划两刀，抹少许料酒和盐，鱼腹和刀口塞姜片、葱段。", time: "4 分钟", tip: "鱼身擦干，蒸的时候腥水更少。", visual: "chop" },
      { title: "大火蒸制", action: "锅中水烧开后再放鱼，大火蒸 8 分钟，关火焖 2 分钟。", time: "10 分钟", tip: "500g 左右蒸 8 分钟；每增 100g 加约 1 分钟。", visual: "steam" },
      { title: "倒腥水淋汁", action: "取出倒掉盘中腥水，去掉旧葱姜，铺上新的葱丝和姜丝，淋蒸鱼豉油。", time: "1 分钟", tip: "腥水一定要倒掉，味道更清。", visual: "mix" },
      { title: "泼热油", action: "烧热油到微微冒烟，均匀淋在葱姜丝上激香即可。", time: "1 分钟", tip: "油要够热，听到滋啦声就对了。", visual: "sizzle" },
    ],
    tips: ["没有葱可用姜丝和少许香菜替代。", "给孩子吃注意去净鱼刺。"],
  },
  {
    id: "white-cut-chicken",
    name: "白切鸡",
    cuisine: "粤菜",
    emoji: "🍗🫚",
    animation: "boil",
    time_min: 35,
    difficulty: "进阶",
    servings: 2,
    tags: ["清淡", "粤式"],
    intro: "皮爽肉滑的白切鸡，用浸煮加冰水锁皮，姜葱蘸料是灵魂。",
    ingredients: [
      { name: "三黄鸡", aliases: ["鸡", "鸡腿"], amount: 600, unit: "g" },
      { name: "姜", amount: 30, unit: "g" },
      { name: "葱", amount: 3, unit: "根" },
      { name: "盐", amount: 3, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 25, unit: "ml" },
      { name: "冰水", amount: 800, unit: "ml", optional: true, note: "没有冰水可用凉白开多次换水" },
    ],
    steps: [
      { title: "浸煮鸡", action: "锅中加没过鸡的清水、姜片和葱段烧开，放鸡转小火保持微沸浸煮 18 分钟。", time: "20 分钟", tip: "水不要大滚，保持虾眼泡状态，鸡肉更嫩。", visual: "boil" },
      { title: "冰水锁皮", action: "捞出立刻放进冰水浸 5 分钟，捞出沥干。", time: "5 分钟", tip: "冰水让鸡皮更爽脆。", visual: "boil" },
      { title: "调姜葱蘸料", action: "姜末、葱花加盐拌匀，淋入烧热的食用油激香。", time: "2 分钟", tip: "油要热，淋下去能闻到葱姜香。", visual: "mix" },
      { title: "斩件装盘", action: "鸡剁成均匀块状摆盘，配姜葱蘸料食用。", time: "3 分钟", tip: "刀要快，趁温热斩件不易散。", visual: "chop" },
    ],
    tips: ["没有葱可只用姜末蘸料。", "鸡腿也可用同样方法，浸煮时间缩短到 12 分钟。"],
  },
  {
    id: "tomato-beef",
    name: "番茄炖牛腩",
    cuisine: "粤菜",
    emoji: "🍅🥩",
    animation: "boil",
    time_min: 80,
    difficulty: "进阶",
    servings: 2,
    tags: ["炖菜", "酸甜"],
    intro: "番茄先炒出沙，再和牛腩小火慢炖，汤汁浓郁拌饭一流。",
    ingredients: [
      { name: "牛腩", amount: 400, unit: "g" },
      { name: "西红柿", aliases: ["番茄"], amount: 3, unit: "个" },
      { name: "洋葱", amount: 0.5, unit: "个", optional: true, substitute: "可省略" },
      { name: "姜", amount: 10, unit: "g" },
      { name: "番茄酱", amount: 20, unit: "g", optional: true, note: "增加番茄浓度" },
      { name: "盐", amount: 3, unit: "g" },
      { name: "冰糖", aliases: ["糖"], amount: 5, unit: "g", optional: true },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "焯牛腩", action: "牛腩切块冷水下锅，加姜片煮开撇去浮沫，捞出洗净。", time: "8 分钟", tip: "冷水下锅更容易逼出血沫。", visual: "boil" },
      { title: "炒番茄出沙", action: "热油下洋葱和一半番茄块炒软出沙，加番茄酱炒匀。", time: "5 分钟", tip: "番茄炒到软烂，汤色才浓。", visual: "sizzle" },
      { title: "慢炖", action: "下牛腩加热水没过食材，小火盖盖炖 50 分钟。", time: "50 分钟", tip: "加热水，冷水会让肉质收紧。", visual: "boil" },
      { title: "加剩余番茄收汁", action: "放入剩下一半番茄块，加盐和冰糖再炖 10 分钟，汤汁略浓即可。", time: "10 分钟", tip: "后放的番茄保留一点果肉口感。", visual: "boil" },
    ],
    tips: ["没有洋葱可以省略。", "高压锅上汽后压 20 分钟更省时。"],
  },
  {
    id: "scallion-lamb",
    name: "葱爆羊肉",
    cuisine: "鲁菜",
    emoji: "🐑🧅",
    animation: "sizzle",
    time_min: 15,
    difficulty: "进阶",
    servings: 2,
    tags: ["大火快炒", "下饭"],
    intro: "鲁菜经典急火短炒，羊肉滑嫩、大葱清甜，关键是大火和提前调汁。",
    ingredients: [
      { name: "羊肉片", aliases: ["羊肉"], amount: 250, unit: "g" },
      { name: "大葱", aliases: ["葱"], amount: 2, unit: "根" },
      { name: "姜", amount: 5, unit: "g" },
      { name: "蒜", amount: 2, unit: "瓣" },
      { name: "生抽", amount: 12, unit: "ml" },
      { name: "香醋", aliases: ["醋"], amount: 8, unit: "ml" },
      { name: "料酒", amount: 10, unit: "ml" },
      { name: "淀粉", amount: 5, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "腌羊肉", action: "羊肉片加料酒、少许生抽和淀粉抓匀腌 8 分钟。", time: "8 分钟", tip: "加一点油封住水分更嫩。", visual: "mix" },
      { title: "调汁", action: "剩余生抽、香醋加 2 勺清水调成汁。", time: "1 分钟", tip: "提前调好，炒的时候不手忙脚乱。", visual: "mix" },
      { title: "大火爆炒", action: "锅烧到冒烟倒油，下姜蒜末和羊肉大火炒到变色，立刻放入大葱段。", time: "2 分钟", tip: "全程大火，锅气足才香。", visual: "sizzle" },
      { title: "淋汁出锅", action: "沿锅边淋入调好的汁，快速翻炒 20 秒即可出锅。", time: "1 分钟", tip: "羊肉断生即可，炒久会老。", visual: "sizzle" },
    ],
    tips: ["没有大葱可用洋葱替代，但香味略有不同。", "羊肉膻味重可多加姜和料酒。"],
  },
  {
    id: "vinegar-cabbage",
    name: "醋溜白菜",
    cuisine: "鲁菜",
    emoji: "🥬🌶️",
    animation: "sizzle",
    time_min: 12,
    difficulty: "入门",
    servings: 2,
    tags: ["酸甜脆爽", "快手"],
    intro: "白菜帮斜刀切片更易入味，醋分两次放，酸香有层次。",
    ingredients: [
      { name: "白菜", amount: 400, unit: "g" },
      { name: "干辣椒", aliases: ["辣椒"], amount: 3, unit: "个", optional: true },
      { name: "蒜", amount: 2, unit: "瓣" },
      { name: "香醋", aliases: ["醋"], amount: 15, unit: "ml" },
      { name: "生抽", amount: 8, unit: "ml" },
      { name: "白糖", aliases: ["糖"], amount: 5, unit: "g" },
      { name: "盐", amount: 1, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "切白菜", action: "白菜帮斜刀切片，菜叶撕小块，帮和叶分开放。", time: "3 分钟", tip: "斜刀切帮更薄更入味。", visual: "chop" },
      { title: "爆香", action: "热锅倒油，小火炒香蒜末和干辣椒。", time: "1 分钟", tip: "不吃辣可不放辣椒。", visual: "sizzle" },
      { title: "炒白菜帮", action: "先下白菜帮大火翻炒，沿锅边淋一半香醋和生抽。", time: "2 分钟", tip: "先炒帮后炒叶，熟度一致。", visual: "sizzle" },
      { title: "下菜叶收味", action: "放白菜叶和糖、盐，大火炒软，出锅前淋剩余香醋。", time: "2 分钟", tip: "最后补醋，酸香更明显。", visual: "mix" },
    ],
    tips: ["喜欢更酸可以增加醋量。", "白菜帮水分大，全程大火减少出水。"],
  },
  {
    id: "pepper-pork",
    name: "青椒肉丝",
    cuisine: "湘菜",
    emoji: "🌶️🥩",
    animation: "sizzle",
    time_min: 15,
    difficulty: "入门",
    servings: 2,
    tags: ["下饭", "快手"],
    intro: "肉丝滑嫩、青椒脆香，肉丝先腌再快炒是关键。",
    ingredients: [
      { name: "猪里脊", aliases: ["猪肉", "瘦肉"], amount: 200, unit: "g" },
      { name: "青椒", amount: 2, unit: "个" },
      { name: "姜", amount: 5, unit: "g" },
      { name: "蒜", amount: 2, unit: "瓣" },
      { name: "生抽", amount: 12, unit: "ml" },
      { name: "淀粉", amount: 6, unit: "g" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "切配腌制", action: "里脊切丝，加 5ml 生抽、淀粉和少许水抓匀腌 8 分钟；青椒切丝。", time: "8 分钟", tip: "肉丝逆纹切更嫩。", visual: "chop" },
      { title: "滑炒肉丝", action: "热锅倒油，下肉丝快速滑散到变色盛出。", time: "1 分钟", tip: "油稍多一点不粘锅。", visual: "sizzle" },
      { title: "炒青椒", action: "原锅下姜蒜末和青椒丝大火翻炒到断生。", time: "1 分钟", tip: "青椒断生即可，保持脆感。", visual: "sizzle" },
      { title: "合炒调味", action: "倒回肉丝，加剩余生抽和盐翻炒均匀出锅。", time: "1 分钟", tip: "肉丝回锅后炒匀就关火。", visual: "mix" },
    ],
    tips: ["不吃辣可用甜椒。", "猪肉可换鸡胸肉。"],
  },
  {
    id: "stir-fried-beef",
    name: "小炒黄牛肉",
    cuisine: "湘菜",
    emoji: "🥩🌿",
    animation: "sizzle",
    time_min: 15,
    difficulty: "进阶",
    servings: 2,
    tags: ["香辣", "下饭"],
    intro: "湘式小炒讲究猛火快炒，牛肉切薄片，香菜和辣椒最后放。",
    ingredients: [
      { name: "黄牛肉", aliases: ["牛肉"], amount: 250, unit: "g" },
      { name: "香菜", amount: 1, unit: "把", optional: true, substitute: "可省略或换小葱" },
      { name: "小米辣", aliases: ["辣椒"], amount: 3, unit: "个", optional: true },
      { name: "青椒", amount: 1, unit: "个", optional: true },
      { name: "姜", amount: 5, unit: "g" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "生抽", amount: 12, unit: "ml" },
      { name: "料酒", amount: 8, unit: "ml" },
      { name: "淀粉", amount: 5, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "切牛肉腌制", action: "牛肉逆纹切薄片，加料酒、5ml 生抽和淀粉抓匀腌 8 分钟。", time: "8 分钟", tip: "逆纹切断纤维，口感更嫩。", visual: "chop" },
      { title: "大火炒牛肉", action: "热锅热油，下牛肉大火快速炒到七成熟盛出。", time: "1 分钟", tip: "不要频繁翻动，让表面快速焦香。", visual: "sizzle" },
      { title: "炒香配料", action: "原锅下姜蒜、辣椒和青椒炒香。", time: "1 分钟", tip: "辣椒量按吃辣程度调整。", visual: "sizzle" },
      { title: "回锅合炒", action: "倒回牛肉，加剩余生抽和香菜段，大火翻炒 20 秒出锅。", time: "1 分钟", tip: "香菜最后放保持香气。", visual: "mix" },
    ],
    tips: ["没有香菜可以不放。", "不吃辣可省略小米辣。"],
  },
  {
    id: "braised-pork",
    name: "红烧肉",
    cuisine: "苏菜",
    emoji: "🥓🍯",
    animation: "boil",
    time_min: 75,
    difficulty: "进阶",
    servings: 3,
    tags: ["浓油赤酱", "宴客"],
    intro: "苏式红烧肉重糖色与小火慢炖，肥而不腻，最后大火收汁。",
    ingredients: [
      { name: "五花肉", amount: 500, unit: "g" },
      { name: "冰糖", aliases: ["糖"], amount: 25, unit: "g" },
      { name: "生抽", amount: 20, unit: "ml" },
      { name: "老抽", amount: 8, unit: "ml", optional: true },
      { name: "料酒", amount: 20, unit: "ml" },
      { name: "姜", amount: 15, unit: "g" },
      { name: "葱", amount: 2, unit: "根" },
      { name: "八角", amount: 1, unit: "个", optional: true },
      { name: "食用油", aliases: ["油"], amount: 10, unit: "ml" },
    ],
    steps: [
      { title: "焯肉", action: "五花肉切 3cm 方块，冷水下锅加姜片和料酒煮开，撇沫捞出洗净。", time: "8 分钟", tip: "焯水后肉块更紧实。", visual: "boil" },
      { title: "炒糖色", action: "锅内少许油和冰糖小火炒到枣红色起小泡，下肉块翻炒上色。", time: "4 分钟", tip: "糖色起细密小泡就下肉，炒过头会苦。", visual: "sizzle" },
      { title: "慢炖", action: "加葱姜、八角、生抽、老抽和热水没过肉，小火盖盖炖 50 分钟。", time: "50 分钟", tip: "中小火保持微沸，肉才软糯。", visual: "boil" },
      { title: "大火收汁", action: "开盖转中大火收汁，不断翻动到汤汁浓稠发亮。", time: "6 分钟", tip: "收汁时守着锅，避免糊底。", visual: "mix" },
    ],
    tips: ["没有葱姜可用葱姜粉少许代替，但新鲜更香。", "想少油可延长焯水并撇去表面浮油。"],
  },
  {
    id: "longjing-shrimp",
    name: "龙井虾仁",
    cuisine: "浙菜",
    emoji: "🍤🍵",
    animation: "sizzle",
    time_min: 20,
    difficulty: "进阶",
    servings: 2,
    tags: ["清鲜", "茶香"],
    intro: "浙菜清鲜代表，虾仁滑嫩带茶香，茶汤不要泡太浓。",
    ingredients: [
      { name: "虾仁", amount: 250, unit: "g" },
      { name: "龙井茶", aliases: ["绿茶", "茶叶"], amount: 3, unit: "g" },
      { name: "蛋清", aliases: ["鸡蛋清"], amount: 1, unit: "个", optional: true, substitute: "可用少许淀粉水替代" },
      { name: "淀粉", amount: 8, unit: "g" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "料酒", amount: 5, unit: "ml", optional: true },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "泡茶", action: "茶叶用 80℃ 左右热水泡 2 分钟，留茶汤和少许茶叶。", time: "3 分钟", tip: "水温不要过烫，茶汤不苦。", visual: "steam" },
      { title: "腌虾仁", action: "虾仁擦干，加蛋清、淀粉和少许盐抓匀腌 10 分钟。", time: "10 分钟", tip: "虾仁擦干更容易上浆。", visual: "mix" },
      { title: "滑炒虾仁", action: "热锅温油下虾仁滑炒到变色卷曲，盛出。", time: "1 分钟", tip: "油温不宜太高，虾仁更嫩。", visual: "sizzle" },
      { title: "茶汤合炒", action: "原锅倒入虾仁、少许茶汤和茶叶，快速翻炒调味出锅。", time: "1 分钟", tip: "茶汤 2 勺即可，太多会稀。", visual: "mix" },
    ],
    tips: ["没有龙井可用其他清香绿茶。", "对虾过敏者不要食用。"],
  },
  {
    id: "lychee-pork",
    name: "荔枝肉",
    cuisine: "闽菜",
    emoji: "🍖🍍",
    animation: "sizzle",
    time_min: 30,
    difficulty: "进阶",
    servings: 2,
    tags: ["酸甜", "闽味"],
    intro: "闽菜经典酸甜口，肉块划花刀炸后形似荔枝，搭配酸甜酱汁。",
    ingredients: [
      { name: "猪里脊", aliases: ["猪肉", "瘦肉"], amount: 250, unit: "g" },
      { name: "荸荠", aliases: ["马蹄"], amount: 100, unit: "g", optional: true, substitute: "可用土豆或菠萝替代" },
      { name: "番茄酱", amount: 25, unit: "g" },
      { name: "白糖", aliases: ["糖"], amount: 15, unit: "g" },
      { name: "香醋", aliases: ["醋"], amount: 12, unit: "ml" },
      { name: "淀粉", amount: 30, unit: "g" },
      { name: "蒜", amount: 2, unit: "瓣" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 300, unit: "ml", note: "炸用，可回收" },
    ],
    steps: [
      { title: "切肉划花刀", action: "里脊切厚片，表面划十字花刀再切小块，加盐和少许淀粉腌 8 分钟。", time: "8 分钟", tip: "花刀别切断，炸后会卷成荔枝形。", visual: "chop" },
      { title: "裹粉油炸", action: "肉块均匀裹干淀粉，下六成热油炸到金黄捞出；荸荠也略炸。", time: "6 分钟", tip: "下锅先别翻动，定型后再翻。", visual: "sizzle" },
      { title: "调酸甜汁", action: "锅留底油炒香蒜末，加番茄酱、糖、醋和半碗水煮到浓稠。", time: "2 分钟", tip: "糖醋比例约 1:1，酸甜平衡。", visual: "mix" },
      { title: "裹汁出锅", action: "倒入肉块和荸荠快速翻匀，让每块都裹上酱汁即可。", time: "1 分钟", tip: "动作要快，保持外酥里嫩。", visual: "mix" },
    ],
    tips: ["没有番茄酱可用番茄沙司。", "空气炸锅 200℃ 约 12 分钟也可减少用油。"],
  },
  {
    id: "mushroom-chestnut-chicken",
    name: "香菇板栗炖鸡",
    cuisine: "徽菜",
    emoji: "🍄🌰",
    animation: "boil",
    time_min: 60,
    difficulty: "进阶",
    servings: 2,
    tags: ["炖菜", "咸鲜"],
    intro: "香菇和板栗吸饱鸡汁，咸鲜带一点回甜，适合秋冬。",
    ingredients: [
      { name: "鸡腿", aliases: ["鸡"], amount: 400, unit: "g" },
      { name: "干香菇", aliases: ["香菇"], amount: 6, unit: "朵" },
      { name: "板栗仁", aliases: ["板栗"], amount: 150, unit: "g" },
      { name: "姜", amount: 10, unit: "g" },
      { name: "葱", amount: 1, unit: "根", optional: true, substitute: "可省略" },
      { name: "生抽", amount: 15, unit: "ml" },
      { name: "老抽", amount: 5, unit: "ml", optional: true },
      { name: "冰糖", aliases: ["糖"], amount: 6, unit: "g", optional: true },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "泡香菇", action: "干香菇温水泡发 20 分钟，香菇水留用；鸡腿剁块。", time: "20 分钟", tip: "香菇水过滤后当高汤更鲜。", visual: "boil" },
      { title: "炒鸡块", action: "热锅倒油，下姜片和鸡块煸炒到表面微黄。", time: "4 分钟", tip: "煸出鸡油，汤更香不腻。", visual: "sizzle" },
      { title: "加料炖煮", action: "加入香菇、板栗、生抽、老抽、冰糖和香菇水，小火盖盖炖 35 分钟。", time: "35 分钟", tip: "水量刚好没过食材即可。", visual: "boil" },
      { title: "收汁", action: "开盖中火收汁到浓稠，按需加盐，撒葱段出锅。", time: "4 分钟", tip: "板栗变软糯就差不多了。", visual: "mix" },
    ],
    tips: ["没有干香菇可用鲜香菇 150g，减少泡发时间。", "没有板栗可换土豆块。"],
  },
  {
    id: "di-san-xian",
    name: "地三鲜",
    cuisine: "东北菜",
    emoji: "🍆🥔",
    animation: "sizzle",
    time_min: 20,
    difficulty: "入门",
    servings: 2,
    tags: ["咸香", "下饭"],
    intro: "茄子、土豆、青椒三样家常菜，先煎后合炒，少油版也能好吃。",
    ingredients: [
      { name: "茄子", amount: 1, unit: "根" },
      { name: "土豆", amount: 1, unit: "个" },
      { name: "青椒", amount: 1, unit: "个", optional: true, substitute: "没有青椒可省略" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "生抽", amount: 12, unit: "ml" },
      { name: "蚝油", amount: 8, unit: "g", optional: true },
      { name: "白糖", aliases: ["糖"], amount: 4, unit: "g" },
      { name: "淀粉", amount: 6, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "切块备料", action: "茄子、土豆切滚刀块，青椒切片；茄子撒少许盐静置 5 分钟挤出水。", time: "6 分钟", tip: "茄子挤水后更少吸油。", visual: "chop" },
      { title: "煎土豆茄子", action: "平底锅少油，先把土豆煎到金黄熟透，再煎茄子到软。", time: "6 分钟", tip: "分开煎，熟度更好控制。", visual: "sizzle" },
      { title: "调汁", action: "生抽、蚝油、糖、淀粉加半碗水调匀。", time: "1 分钟", tip: "提前调好避免手忙脚乱。", visual: "mix" },
      { title: "合炒收汁", action: "锅留底油炒香蒜末和青椒，倒回土豆茄子，淋汁翻炒浓稠出锅。", time: "2 分钟", tip: "汁裹住食材就关火。", visual: "mix" },
    ],
    tips: ["没有青椒可不放。", "空气炸锅可先 180℃ 烤土豆茄子 12 分钟。"],
  },
  {
    id: "egg-fried-rice",
    name: "蛋炒饭",
    cuisine: "主食",
    emoji: "🍚🥚",
    animation: "sizzle",
    time_min: 10,
    difficulty: "入门",
    servings: 2,
    tags: ["快手", "剩饭改造"],
    intro: "粒粒分明的关键：隔夜饭、热锅、蛋液裹饭或先炒蛋后炒饭都可以。",
    ingredients: [
      { name: "米饭", aliases: ["隔夜饭", "剩饭"], amount: 2, unit: "碗", note: "隔夜饭更干爽" },
      { name: "鸡蛋", amount: 2, unit: "个" },
      { name: "葱", amount: 1, unit: "根", optional: true, substitute: "可省略或换洋葱碎" },
      { name: "胡萝卜", amount: 0.5, unit: "根", optional: true, substitute: "可省略" },
      { name: "生抽", amount: 10, unit: "ml" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "打蛋备料", action: "鸡蛋打散，葱切葱花，胡萝卜切小丁（可选）。", time: "2 分钟", tip: "米饭用手抓散更易炒匀。", visual: "chop" },
      { title: "炒蛋", action: "热锅倒油，下蛋液快速炒成小块盛出。", time: "1 分钟", tip: "蛋炒到半凝固就盛出。", visual: "sizzle" },
      { title: "炒饭", action: "原锅下米饭大火翻炒到粒粒松散，加入胡萝卜和鸡蛋。", time: "2 分钟", tip: "用锅铲压散结块，大火逼出水分。", visual: "sizzle" },
      { title: "调味出锅", action: "沿锅边淋生抽，加盐和葱花翻炒均匀即可。", time: "1 分钟", tip: "生抽沿热锅边淋更香。", visual: "mix" },
    ],
    tips: ["没有葱可不放。", "加一勺玉米粒或火腿丁也很好吃。"],
  },
  {
    id: "seaweed-egg-soup",
    name: "紫菜蛋花汤",
    cuisine: "汤羹",
    emoji: "🥣🥚",
    animation: "steam",
    time_min: 10,
    difficulty: "入门",
    servings: 2,
    tags: ["快手", "清淡"],
    intro: "五分钟家常汤，蛋花要细，关火前淋蛋液最嫩。",
    ingredients: [
      { name: "紫菜", amount: 5, unit: "g" },
      { name: "鸡蛋", amount: 1, unit: "个" },
      { name: "葱", amount: 1, unit: "根", optional: true, substitute: "可省略或滴香油" },
      { name: "虾皮", amount: 5, unit: "g", optional: true, substitute: "可省略" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "香油", aliases: ["芝麻油"], amount: 3, unit: "ml", optional: true },
    ],
    steps: [
      { title: "备料", action: "紫菜撕小片，鸡蛋打散，葱切葱花。", time: "2 分钟", tip: "紫菜不用泡太久，避免口感烂。", visual: "chop" },
      { title: "煮汤底", action: "锅中加 500ml 水烧开，放紫菜和虾皮煮 1 分钟。", time: "2 分钟", tip: "水开后转小火再淋蛋液。", visual: "boil" },
      { title: "淋蛋花", action: "关小火，沿筷子缓慢淋入蛋液，静置 3 秒再轻推成蛋花。", time: "1 分钟", tip: "火大蛋花会老，小火更嫩。", visual: "mix" },
      { title: "调味", action: "加盐、葱花和几滴香油即可出锅。", time: "1 分钟", tip: "虾皮有咸味，盐先少放后尝。", visual: "steam" },
    ],
    tips: ["没有葱可不放。", "紫菜含碘，甲状腺疾病患者按医嘱食用。"],
  },
  {
    id: "tomato-pasta",
    name: "番茄肉酱意面",
    cuisine: "西餐",
    emoji: "🍝🍅",
    animation: "boil",
    time_min: 30,
    difficulty: "入门",
    servings: 2,
    tags: ["西式", "番茄"],
    intro: "番茄肉酱可以多做一些冷冻，工作日煮面拌上很快。",
    ingredients: [
      { name: "意大利面", aliases: ["意面"], amount: 180, unit: "g" },
      { name: "牛肉末", aliases: ["牛肉", "肉末"], amount: 200, unit: "g", optional: true, substitute: "可用猪肉末或蘑菇碎替代" },
      { name: "西红柿", aliases: ["番茄"], amount: 3, unit: "个" },
      { name: "洋葱", amount: 0.5, unit: "个" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "番茄酱", amount: 25, unit: "g" },
      { name: "黑胡椒", amount: 2, unit: "g", optional: true },
      { name: "盐", amount: 3, unit: "g" },
      { name: "橄榄油", aliases: ["食用油", "油"], amount: 15, unit: "ml" },
    ],
    steps: [
      { title: "煮意面", action: "大锅水烧开加盐，下意面按包装时间少煮 1 分钟，留一杯面汤后捞出。", time: "10 分钟", tip: "留面汤，乳化酱汁更好吃。", visual: "boil" },
      { title: "炒肉末", action: "热锅下橄榄油，炒香蒜末和洋葱碎，下肉末炒散变色。", time: "4 分钟", tip: "肉末炒干一点更香。", visual: "sizzle" },
      { title: "熬番茄酱", action: "加番茄块和番茄酱炒软，加盐和黑胡椒，小火煮 10 分钟。", time: "10 分钟", tip: "太干可加几勺面汤或清水。", visual: "boil" },
      { title: "拌面", action: "放入意面和少量面汤翻炒，让酱汁均匀裹住面条即可。", time: "1 分钟", tip: "关火再拌，口感更弹。", visual: "mix" },
    ],
    tips: ["没有洋葱可不放，但香味略少。", "素食版可用蘑菇碎替代肉末。"],
  },
  {
    id: "teriyaki-chicken",
    name: "日式照烧鸡腿",
    cuisine: "日料",
    emoji: "🍗🍯",
    animation: "sizzle",
    time_min: 25,
    difficulty: "入门",
    servings: 2,
    tags: ["咸甜", "下饭", "孩子爱"],
    intro: "去骨鸡腿煎到金黄，用酱油和蜂蜜调出照烧汁，咸甜拌饭很好吃。",
    ingredients: [
      { name: "鸡腿", aliases: ["鸡腿肉", "鸡"], amount: 2, unit: "个", note: "去骨，约 400g" },
      { name: "生抽", amount: 15, unit: "ml" },
      { name: "蜂蜜", aliases: ["糖"], amount: 15, unit: "g", substitute: "可用白糖 10g 代替" },
      { name: "料酒", amount: 10, unit: "ml" },
      { name: "姜", amount: 5, unit: "g" },
      { name: "蒜", amount: 2, unit: "瓣", optional: true },
      { name: "西兰花", amount: 100, unit: "g", optional: true, substitute: "可省略或换其他青菜" },
      { name: "白芝麻", amount: 2, unit: "g", optional: true },
      { name: "食用油", aliases: ["油"], amount: 10, unit: "ml" },
    ],
    steps: [
      { title: "处理鸡腿", action: "鸡腿去骨，用刀背轻拍松，加料酒和姜片腌 10 分钟。", time: "10 分钟", tip: "鸡皮擦干，煎出来更脆不粘锅。", visual: "chop" },
      { title: "煎鸡腿", action: "平底锅少油，鸡皮朝下中小火煎到金黄出油，翻面再煎 3 分钟。", time: "6 分钟", tip: "先煎鸡皮，把油脂逼出来更香。", visual: "sizzle" },
      { title: "调照烧汁", action: "生抽、蜂蜜加 3 勺清水调匀，倒入锅中煮到冒泡浓稠。", time: "2 分钟", tip: "蜂蜜容易焦，小火收汁。", visual: "mix" },
      { title: "切块装盘", action: "鸡腿切条摆盘，淋上锅里剩余的照烧汁，撒白芝麻，搭配焯熟的西兰花。", time: "2 分钟", tip: "给孩子吃注意去净骨头。", visual: "mix" },
    ],
    tips: ["想少糖可把蜂蜜减半。", "没有蜂蜜可用白糖加少许清水代替。"],
  },
  {
    id: "bibimbap",
    name: "韩式拌饭",
    cuisine: "韩餐",
    emoji: "🍚🥬",
    animation: "mix",
    time_min: 25,
    difficulty: "入门",
    servings: 2,
    tags: ["蔬菜多", "拌饭", "少油"],
    intro: "一碗里有肉有菜有蛋，酱汁按自己口味加，蔬菜多营养均衡。",
    ingredients: [
      { name: "米饭", amount: 2, unit: "碗" },
      { name: "鸡蛋", amount: 2, unit: "个" },
      { name: "牛肉末", aliases: ["牛肉", "肉末"], amount: 100, unit: "g", optional: true, substitute: "可用猪肉末或豆腐碎替代" },
      { name: "菠菜", amount: 100, unit: "g", optional: true, substitute: "可用生菜或小白菜" },
      { name: "胡萝卜", amount: 1, unit: "根" },
      { name: "香菇", aliases: ["干香菇"], amount: 4, unit: "朵", optional: true },
      { name: "韩式辣酱", aliases: ["辣酱"], amount: 20, unit: "g", optional: true, substitute: "不吃辣可用生抽加少许糖代替" },
      { name: "香油", aliases: ["芝麻油"], amount: 10, unit: "ml" },
      { name: "生抽", amount: 10, unit: "ml" },
      { name: "食用油", aliases: ["油"], amount: 10, unit: "ml" },
    ],
    steps: [
      { title: "备菜", action: "胡萝卜、香菇切丝，菠菜切段，分别焯水或少油炒熟，加少许盐调味。", time: "8 分钟", tip: "分开处理更能保留各自口感。", visual: "chop" },
      { title: "炒肉末", action: "热锅少油，下牛肉末炒散，加生抽炒到变色出香。", time: "3 分钟", tip: "肉末炒干一点更香。", visual: "sizzle" },
      { title: "煎蛋", action: "平底锅煎两个溏心或全熟鸡蛋。", time: "3 分钟", tip: "给孩子吃建议煎全熟。", visual: "sizzle" },
      { title: "摆盘拌饭", action: "米饭装碗，码上蔬菜、肉末和鸡蛋，淋香油和辣酱，吃前拌匀。", time: "2 分钟", tip: "辣酱单独放，按个人口味添加。", visual: "mix" },
    ],
    tips: ["不吃辣可不放辣酱，用生抽加少许糖调味。", "家里有什么蔬菜都可以替换。"],
  },
  {
    id: "kimchi-tofu-pot",
    name: "韩式泡菜豆腐锅",
    cuisine: "韩餐",
    emoji: "🍲🌶️",
    animation: "boil",
    time_min: 20,
    difficulty: "入门",
    servings: 2,
    tags: ["暖胃", "下饭", "微辣"],
    intro: "泡菜和豆腐煮成一锅酸辣热汤，暖身又开胃，配米饭很满足。",
    ingredients: [
      { name: "韩式泡菜", aliases: ["泡菜"], amount: 150, unit: "g" },
      { name: "嫩豆腐", aliases: ["豆腐"], amount: 300, unit: "g" },
      { name: "洋葱", amount: 0.5, unit: "个", optional: true },
      { name: "金针菇", amount: 100, unit: "g", optional: true, substitute: "可用其他蘑菇" },
      { name: "鸡蛋", amount: 1, unit: "个", optional: true },
      { name: "生抽", amount: 8, unit: "ml" },
      { name: "香油", aliases: ["芝麻油"], amount: 5, unit: "ml" },
      { name: "葱", amount: 1, unit: "根", optional: true },
      { name: "清水", aliases: ["水"], amount: 600, unit: "ml" },
    ],
    steps: [
      { title: "炒泡菜", action: "锅中放香油，下洋葱和泡菜中火炒 2 分钟出香味。", time: "3 分钟", tip: "泡菜先炒一下，汤底更香。", visual: "sizzle" },
      { title: "煮汤底", action: "加清水煮开，放入切块的嫩豆腐和金针菇，中火煮 5 分钟。", time: "6 分钟", tip: "豆腐用勺背轻推，别搅碎。", visual: "boil" },
      { title: "调味淋蛋", action: "加生抽调味，转小火淋入蛋液，静置几秒推成蛋花。", time: "2 分钟", tip: "泡菜有咸味，生抽先少放。", visual: "mix" },
      { title: "出锅", action: "撒葱花，趁热配米饭吃。", time: "1 分钟", tip: "喜欢更酸可以多煮一会儿泡菜。", visual: "steam" },
    ],
    tips: ["泡菜本身有咸味，盐和生抽要少放。", "胃酸多或给小孩吃可减少泡菜用量。"],
  },
  {
    id: "tom-yum",
    name: "泰式冬阴功汤",
    cuisine: "东南亚",
    emoji: "🍤🍋",
    animation: "boil",
    time_min: 25,
    difficulty: "进阶",
    servings: 2,
    tags: ["酸辣", "泰式", "开胃"],
    intro: "香茅、柠檬叶和青柠组成东南亚经典酸辣汤，先煮香料再下虾更出味。",
    ingredients: [
      { name: "大虾", aliases: ["虾", "虾仁"], amount: 8, unit: "只" },
      { name: "香茅", amount: 2, unit: "根", optional: true, substitute: "可用柠檬皮少许代替" },
      { name: "姜", amount: 10, unit: "g", optional: true },
      { name: "柠檬叶", aliases: ["青柠叶"], amount: 4, unit: "片", optional: true },
      { name: "小米辣", aliases: ["辣椒"], amount: 2, unit: "个", optional: true },
      { name: "青柠", aliases: ["柠檬"], amount: 1, unit: "个", substitute: "可用香醋 10ml 代替" },
      { name: "鱼露", amount: 15, unit: "ml", optional: true, substitute: "可用生抽 12ml 代替" },
      { name: "口蘑", aliases: ["蘑菇", "香菇"], amount: 100, unit: "g", optional: true },
      { name: "椰奶", amount: 100, unit: "ml", optional: true, substitute: "可省略，汤更清爽" },
      { name: "香菜", amount: 1, unit: "把", optional: true },
      { name: "清水", aliases: ["水"], amount: 600, unit: "ml" },
    ],
    steps: [
      { title: "处理食材", action: "虾去虾线洗净，香茅拍扁切段，姜切片，口蘑切片。", time: "5 分钟", tip: "虾头可以留着煸香再煮汤，更鲜。", visual: "chop" },
      { title: "煮香料汤底", action: "锅中加水、香茅、姜片、柠檬叶和小米辣，煮开 5 分钟出香味。", time: "6 分钟", tip: "香料先煮出味再下虾。", visual: "boil" },
      { title: "煮虾和蘑菇", action: "下口蘑和虾煮到虾变色卷曲，约 3 分钟。", time: "3 分钟", tip: "虾变色就差不多，煮久会老。", visual: "boil" },
      { title: "调味出锅", action: "关火后加鱼露、椰奶和青柠汁，撒香菜即可。", time: "1 分钟", tip: "青柠汁关火再放，酸香更清。", visual: "mix" },
    ],
    tips: ["对海鲜过敏者不要食用。", "椰奶关火前加入，避免煮出油水分离。"],
  },
  {
    id: "curry-chicken",
    name: "印度咖喱鸡",
    cuisine: "印度菜",
    emoji: "🍛🍗",
    animation: "boil",
    time_min: 35,
    difficulty: "进阶",
    servings: 2,
    tags: ["浓郁", "下饭", "微辣"],
    intro: "洋葱炒软出甜味，加咖喱粉和椰奶炖出浓郁酱汁，配米饭或饼都好吃。",
    ingredients: [
      { name: "鸡腿肉", aliases: ["鸡腿", "鸡肉"], amount: 300, unit: "g" },
      { name: "洋葱", amount: 1, unit: "个" },
      { name: "番茄", aliases: ["西红柿"], amount: 1, unit: "个" },
      { name: "咖喱粉", aliases: ["咖喱"], amount: 12, unit: "g" },
      { name: "椰奶", amount: 200, unit: "ml", optional: true, substitute: "可用牛奶 180ml 代替" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "姜", amount: 8, unit: "g" },
      { name: "盐", amount: 2, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 15, unit: "ml" },
      { name: "米饭", amount: 2, unit: "碗", optional: true },
    ],
    steps: [
      { title: "腌鸡块", action: "鸡腿肉切块，加少许盐和一半咖喱粉抓匀腌 10 分钟。", time: "10 分钟", tip: "提前腌可以让鸡肉更入味。", visual: "mix" },
      { title: "炒香底料", action: "热锅倒油，下洋葱碎、姜蒜末小火炒到洋葱变软出甜味。", time: "5 分钟", tip: "洋葱炒透是咖喱香浓的关键。", visual: "sizzle" },
      { title: "炒咖喱", action: "加番茄块和剩余咖喱粉炒出香味，倒入鸡块翻炒上色。", time: "3 分钟", tip: "咖喱粉用油炒过更香。", visual: "sizzle" },
      { title: "炖煮收汁", action: "加椰奶和半碗热水，小火炖 15 分钟到鸡肉熟透、酱汁浓稠，加盐调味。", time: "15 分钟", tip: "中途搅动几下避免糊底。", visual: "boil" },
    ],
    tips: ["改用牛奶更清淡，按口味选原味或微辣咖喱粉。", "配米饭、面条或饼都合适。"],
  },
  {
    id: "da-pan-ji",
    name: "新疆大盘鸡",
    cuisine: "西北菜",
    emoji: "🍗🥔",
    animation: "boil",
    time_min: 50,
    difficulty: "进阶",
    servings: 3,
    tags: ["浓郁", "下饭", "炖菜"],
    intro: "鸡肉和土豆同炖，最后拌入宽面吸满汤汁，西北馆子里的经典一锅。",
    ingredients: [
      { name: "鸡腿", aliases: ["鸡"], amount: 500, unit: "g" },
      { name: "土豆", amount: 2, unit: "个" },
      { name: "青椒", amount: 1, unit: "个", optional: true },
      { name: "洋葱", amount: 1, unit: "个" },
      { name: "干辣椒", aliases: ["辣椒"], amount: 6, unit: "个", optional: true },
      { name: "花椒", amount: 2, unit: "g", optional: true },
      { name: "姜", amount: 10, unit: "g" },
      { name: "蒜", amount: 4, unit: "瓣" },
      { name: "生抽", amount: 20, unit: "ml" },
      { name: "老抽", amount: 5, unit: "ml", optional: true },
      { name: "冰糖", aliases: ["糖"], amount: 8, unit: "g" },
      { name: "啤酒", amount: 200, unit: "ml", optional: true, substitute: "可用清水加少许料酒代替" },
      { name: "宽面", aliases: ["面条", "皮带面"], amount: 150, unit: "g", optional: true, substitute: "可省略，配米饭也好吃" },
      { name: "食用油", aliases: ["油"], amount: 20, unit: "ml" },
    ],
    steps: [
      { title: "处理鸡块", action: "鸡腿剁块冷水下锅焯水 3 分钟，捞出洗净；土豆切滚刀块。", time: "8 分钟", tip: "焯水后炖汤更清不腥。", visual: "boil" },
      { title: "炒糖色香料", action: "热锅下油和冰糖小火炒出糖色，下鸡块翻炒上色，加姜蒜、花椒、干辣椒和洋葱炒香。", time: "5 分钟", tip: "糖色变琥珀色就下鸡块，别炒糊。", visual: "sizzle" },
      { title: "炖鸡", action: "加生抽、老抽和啤酒没过鸡块，大火烧开转小火炖 20 分钟。", time: "22 分钟", tip: "没有啤酒就加热水。", visual: "boil" },
      { title: "加土豆", action: "放入土豆块继续炖 15 分钟到土豆软糯。", time: "15 分钟", tip: "土豆切大块一点不容易炖散。", visual: "boil" },
      { title: "收汁拌面", action: "加青椒块大火收汁，另起锅把宽面煮熟捞出，铺在盘底，浇上大盘鸡即可。", time: "5 分钟", tip: "面吸收汤汁更好吃。", visual: "mix" },
    ],
    tips: ["不吃辣可少放或不放干辣椒、花椒。", "土豆和鸡肉先炖后拌面，汤汁别收太干。"],
  },
  {
    id: "lemon-chicken",
    name: "傣式柠檬手撕鸡",
    cuisine: "云南菜",
    emoji: "🍋🍗",
    animation: "mix",
    time_min: 25,
    difficulty: "入门",
    servings: 2,
    tags: ["酸辣", "清爽", "开胃"],
    intro: "鸡胸肉煮熟撕条，用柠檬和小米辣拌出清爽酸辣，低油又开胃。",
    ingredients: [
      { name: "鸡胸肉", aliases: ["鸡胸", "鸡肉"], amount: 250, unit: "g" },
      { name: "柠檬", aliases: ["青柠"], amount: 1, unit: "个", substitute: "可用香醋 12ml 代替" },
      { name: "小米辣", aliases: ["辣椒"], amount: 2, unit: "个", optional: true },
      { name: "香菜", amount: 1, unit: "把", optional: true, substitute: "可省略或换小葱" },
      { name: "蒜", amount: 2, unit: "瓣" },
      { name: "生抽", amount: 12, unit: "ml" },
      { name: "香油", aliases: ["芝麻油"], amount: 5, unit: "ml" },
      { name: "白糖", aliases: ["糖"], amount: 3, unit: "g", optional: true },
      { name: "花生碎", aliases: ["花生"], amount: 15, unit: "g", optional: true },
    ],
    steps: [
      { title: "煮鸡胸", action: "鸡胸肉加姜片和少许料酒冷水下锅，水开后煮 10 分钟，捞出放凉。", time: "12 分钟", tip: "关火后焖 3 分钟更嫩。", visual: "boil" },
      { title: "撕鸡肉", action: "放凉后顺着纹理撕成细条。", time: "3 分钟", tip: "放凉再撕更整齐。", visual: "chop" },
      { title: "调柠檬汁", action: "柠檬挤汁，加蒜末、小米辣、生抽、香油和少许糖拌匀。", time: "2 分钟", tip: "柠檬汁现挤更清香。", visual: "mix" },
      { title: "拌匀出锅", action: "把料汁倒入鸡丝，加香菜段和花生碎拌匀即可。", time: "2 分钟", tip: "冷藏 10 分钟更入味。", visual: "mix" },
    ],
    tips: ["不吃辣不放小米辣。", "对花生过敏可省略花生碎。"],
  },
  {
    id: "garlic-broccoli",
    name: "蒜蓉西兰花",
    cuisine: "素食",
    emoji: "🥦🧄",
    animation: "sizzle",
    time_min: 10,
    difficulty: "入门",
    servings: 2,
    tags: ["快手", "低脂", "高纤维", "素食"],
    intro: "焯水再快炒，西兰花翠绿爽脆，少油少盐也很有味道。",
    ingredients: [
      { name: "西兰花", amount: 300, unit: "g", note: "约 1 颗" },
      { name: "蒜", amount: 3, unit: "瓣" },
      { name: "蚝油", amount: 8, unit: "g", optional: true, substitute: "可用生抽 8ml 代替" },
      { name: "盐", amount: 1, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 10, unit: "ml" },
    ],
    steps: [
      { title: "切泡西兰花", action: "西兰花掰成小朵，用淡盐水泡 5 分钟后冲洗干净。", time: "4 分钟", tip: "盐水泡掉缝隙里的小虫。", visual: "chop" },
      { title: "焯水", action: "锅中水烧开加少许盐，下西兰花焯 1 分钟捞出沥干。", time: "2 分钟", tip: "加一点油颜色更翠绿。", visual: "boil" },
      { title: "爆香蒜末", action: "热锅倒油，下蒜末小火炒出香味。", time: "1 分钟", tip: "蒜末别炒焦，发黄就下菜。", visual: "sizzle" },
      { title: "大火快炒", action: "倒入西兰花大火翻炒，加蚝油和盐炒匀即可出锅。", time: "2 分钟", tip: "焯过水已断生，炒匀就好。", visual: "sizzle" },
    ],
    tips: ["想更清淡可以只放盐和蒜末。", "西兰花梗去皮切片也能一起炒。"],
  },
  {
    id: "ginger-scallion-soup",
    name: "生姜葱白红糖汤",
    cuisine: "汤羹",
    emoji: "🫚🍵",
    animation: "steam",
    time_min: 10,
    difficulty: "入门",
    servings: 2,
    tags: ["驱寒", "感冒友好", "暖胃"],
    intro: "受凉感冒初期喝一碗，姜和葱白帮助发汗暖身，趁热小口喝。",
    ingredients: [
      { name: "生姜", aliases: ["姜"], amount: 15, unit: "g", note: "约 4 片" },
      { name: "葱白", aliases: ["葱"], amount: 2, unit: "根" },
      { name: "红糖", amount: 10, unit: "g", optional: true, substitute: "可省略，糖尿病患者不加" },
      { name: "清水", aliases: ["水"], amount: 500, unit: "ml" },
    ],
    steps: [
      { title: "备料", action: "生姜切片，葱白洗净切段。", time: "2 分钟", tip: "葱白是葱靠近根部发白的部分。", visual: "chop" },
      { title: "煮汤", action: "锅中加清水、姜片和葱白，大火煮开后转小火煮 8 分钟。", time: "8 分钟", tip: "盖盖煮，姜味更浓。", visual: "boil" },
      { title: "调味趁热喝", action: "关火前加红糖搅匀，趁温热小口喝。", time: "1 分钟", tip: "喝完注意避风保暖，别马上吹冷风。", visual: "steam" },
    ],
    tips: ["喉咙肿痛明显或高烧时姜少放，并及时就医。", "儿童减半，糖尿病不加红糖。"],
  },
  {
    id: "pear-snow-fungus",
    name: "冰糖雪梨银耳羹",
    cuisine: "甜品",
    emoji: "🍐🍮",
    animation: "boil",
    time_min: 45,
    difficulty: "入门",
    servings: 2,
    tags: ["润喉", "清甜", "甜食友好"],
    intro: "雪梨和银耳炖出自然清甜，喉咙干痒或想吃甜时来一碗，比糖果更温和。",
    ingredients: [
      { name: "雪梨", aliases: ["梨"], amount: 1, unit: "个" },
      { name: "银耳", aliases: ["干银耳"], amount: 10, unit: "g" },
      { name: "冰糖", aliases: ["糖"], amount: 10, unit: "g", optional: true, substitute: "给小孩或控糖可不加，梨本身有甜味" },
      { name: "枸杞", amount: 5, unit: "g", optional: true },
      { name: "清水", aliases: ["水"], amount: 800, unit: "ml" },
    ],
    steps: [
      { title: "泡发银耳", action: "银耳温水泡发 15 分钟，去掉黄蒂撕成小朵。", time: "15 分钟", tip: "撕得越小越容易出胶。", visual: "chop" },
      { title: "炖银耳", action: "锅中加水放银耳，大火煮开后转小火炖 20 分钟。", time: "22 分钟", tip: "小火慢炖更容易煮出胶质。", visual: "boil" },
      { title: "加梨", action: "雪梨去核切块放入锅中，继续炖 10 分钟。", time: "10 分钟", tip: "梨皮可以一起去炖，更清润。", visual: "boil" },
      { title: "调味出锅", action: "加冰糖和枸杞再煮 3 分钟即可。", time: "3 分钟", tip: "想少糖就不放冰糖，靠梨的清甜。", visual: "mix" },
    ],
    tips: ["银耳羹冷藏后口感也清爽，但不要隔夜常温放置。", "给小孩吃可以把梨切小块，注意温度。"],
  },
  {
    id: "milk-steamed-egg",
    name: "牛奶炖蛋",
    cuisine: "甜品",
    emoji: "🥚🥛",
    animation: "steam",
    time_min: 20,
    difficulty: "入门",
    servings: 2,
    tags: ["少糖", "孩子爱", "软嫩", "甜食友好"],
    intro: "蛋香裹着奶香，口感像布丁，糖可以少放，小孩和牙口不好的长辈都爱吃。",
    ingredients: [
      { name: "鸡蛋", amount: 2, unit: "个" },
      { name: "牛奶", amount: 200, unit: "ml", substitute: "对牛奶过敏可用豆奶或配方奶替代" },
      { name: "白糖", aliases: ["糖"], amount: 8, unit: "g", optional: true, substitute: "可省略或减少到 3g" },
      { name: "水果丁", aliases: ["水果"], amount: "适量", unit: "", optional: true, note: "草莓、蓝莓、芒果等都可以" },
    ],
    steps: [
      { title: "温奶调糖", action: "牛奶加热到微温（不烫手），加入白糖搅到融化。", time: "2 分钟", tip: "牛奶不要煮沸，表面不起皮最好。", visual: "mix" },
      { title: "打蛋混合", action: "鸡蛋打散，慢慢倒入温牛奶搅匀，过筛去浮沫。", time: "3 分钟", tip: "过筛后蒸出来更细腻滑嫩。", visual: "mix" },
      { title: "盖膜蒸制", action: "蛋奶液倒入碗中盖保鲜膜，用牙签戳几个小孔，水开后中小火蒸 12 分钟。", time: "14 分钟", tip: "火别太大，避免表面起蜂窝。", visual: "steam" },
      { title: "焖制定型", action: "关火焖 2 分钟取出，放上水果丁即可。", time: "2 分钟", tip: "给小孩吃放温再入口。", visual: "steam" },
    ],
    tips: ["控糖或糖尿病不加白糖即可。", "没有保鲜膜可盖一个盘子。"],
  },
  {
    id: "banana-oat-pancake",
    name: "香蕉燕麦松饼",
    cuisine: "早餐",
    emoji: "🍌🥞",
    animation: "mix",
    time_min: 15,
    difficulty: "入门",
    servings: 2,
    tags: ["少糖", "孩子爱", "早餐", "甜食友好"],
    intro: "只靠香蕉的天然甜味，不用加糖，松软好嚼，适合小孩当早餐或加餐。",
    ingredients: [
      { name: "香蕉", amount: 2, unit: "根", note: "越熟越甜" },
      { name: "鸡蛋", amount: 1, unit: "个" },
      { name: "燕麦片", aliases: ["燕麦"], amount: 40, unit: "g" },
      { name: "牛奶", amount: 50, unit: "ml", optional: true, substitute: "可用清水代替" },
      { name: "泡打粉", amount: 2, unit: "g", optional: true },
      { name: "食用油", aliases: ["油"], amount: 5, unit: "ml" },
    ],
    steps: [
      { title: "压香蕉泥", action: "香蕉去皮用叉子压成泥，加鸡蛋和牛奶搅匀。", time: "3 分钟", tip: "用熟透带斑点的香蕉，天然甜味更足。", visual: "mix" },
      { title: "拌燕麦", action: "加入燕麦片和泡打粉，拌匀后静置 3 分钟让燕麦吸水。", time: "4 分钟", tip: "燕麦片可以稍微压碎一点，口感更细。", visual: "mix" },
      { title: "小火煎饼", action: "平底锅刷薄油，舀一勺面糊摊成小圆饼，表面冒小泡后翻面。", time: "5 分钟", tip: "全程小火，避免外面焦里面没熟。", visual: "sizzle" },
      { title: "装盘", action: "煎到两面金黄即可出锅，可搭配几片水果。", time: "1 分钟", tip: "不需要额外淋糖浆，香蕉本身就甜。", visual: "mix" },
    ],
    tips: ["想更低糖可以不加泡打粉，直接煎也松软。", "对鸡蛋过敏可省略鸡蛋，加少许水调整稀稠。"],
  },
  {
    id: "century-egg-congee",
    name: "皮蛋瘦肉粥",
    cuisine: "主食",
    emoji: "🥣🥚",
    animation: "boil",
    time_min: 40,
    difficulty: "入门",
    servings: 2,
    tags: ["清淡", "养胃", "软烂", "感冒友好"],
    intro: "米粒煮开花，配皮蛋和瘦肉，清淡暖胃，生病没胃口或老人早餐都合适。",
    ingredients: [
      { name: "大米", amount: 100, unit: "g", note: "提前泡 20 分钟更好煮" },
      { name: "皮蛋", amount: 1, unit: "个" },
      { name: "猪里脊", aliases: ["瘦肉", "猪肉"], amount: 80, unit: "g" },
      { name: "姜", amount: 5, unit: "g" },
      { name: "葱", amount: 1, unit: "根", optional: true },
      { name: "盐", amount: 2, unit: "g" },
      { name: "食用油", aliases: ["油"], amount: 5, unit: "ml" },
      { name: "清水", aliases: ["水"], amount: 1200, unit: "ml" },
    ],
    steps: [
      { title: "泡米腌肉", action: "大米淘洗后加几滴油泡 15 分钟；里脊切丝加少许盐和姜丝抓匀。", time: "15 分钟", tip: "米泡过更容易煮开花。", visual: "mix" },
      { title: "煮粥", action: "锅中加清水烧开，下大米和一半姜丝，转小火煮 20 分钟，其间搅动防粘底。", time: "22 分钟", tip: "水开下米不容易糊底。", visual: "boil" },
      { title: "加皮蛋和肉丝", action: "放入切块的皮蛋和肉丝，继续煮 5 分钟到肉丝变色。", time: "6 分钟", tip: "肉丝最后放，保持嫩滑。", visual: "boil" },
      { title: "调味出锅", action: "加盐调味，撒葱花即可。", time: "1 分钟", tip: "皮蛋本身有味道，盐少放。", visual: "steam" },
    ],
    tips: ["老人或消化弱的人可以多煮 5 分钟更软烂。", "皮蛋含钠，血压偏高者少放。"],
  },
];

const RECIPE_BY_ID = new Map(KITCHEN_RECIPES.map((recipe) => [recipe.id, recipe]));
const ASSUMED_STAPLES = new Set(["盐", "食用油", "油", "白糖", "糖", "生抽", "老抽", "香醋", "醋", "料酒", "淀粉", "清水", "水"]);
const STOP_WORDS = new Set(["我", "有", "没有", "和", "还有", "一些", "少量", "适量", "食材", "现有", "可以", "做", "什么", "怎么", "还有啥", "冰箱", "里"]);

export function findKitchenRecipe(id) {
  return RECIPE_BY_ID.get(String(id || "")) || null;
}

/** 把菜系名称或常见叫法（如「泰国菜」「日料」）解析成菜系 id。 */
export function resolveKitchenCuisineId(value = "") {
  const raw = String(value || "").trim();
  if (!raw || raw === "all") return "";
  const direct = KITCHEN_CUISINES.find((item) => item.id === raw || item.label === raw);
  if (direct && direct.id !== "all") return direct.id;
  if (CUISINE_ALIASES[raw]) return CUISINE_ALIASES[raw];
  for (const [alias, id] of Object.entries(CUISINE_ALIASES)) {
    if (raw.includes(alias)) return id;
  }
  const matchedCuisine = KITCHEN_CUISINES
    .filter((item) => item.id !== "all")
    .sort((a, b) => b.id.length - a.id.length)
    .find((item) => raw.includes(item.id) || raw.includes(item.label));
  return matchedCuisine?.id || "";
}

function recipeCuisineTerms(cuisine) {
  return Object.entries(CUISINE_ALIASES).filter(([, id]) => id === cuisine).map(([alias]) => alias);
}

export function searchKitchenRecipes(query = "", cuisine = "all", recipes = KITCHEN_RECIPES) {
  const list = Array.isArray(recipes) && recipes.length > 0 ? recipes : KITCHEN_RECIPES;
  const rawCuisine = String(cuisine || "").trim();
  let cuisineId = resolveKitchenCuisineId(rawCuisine);
  if (!cuisineId && rawCuisine && rawCuisine !== "all") cuisineId = rawCuisine;
  const text = String(query || "").trim().toLowerCase();
  if (!cuisineId && text) {
    const aliasCuisine = resolveKitchenCuisineId(text);
    if (aliasCuisine) cuisineId = aliasCuisine;
  }
  return list.filter((recipe) => {
    if (cuisineId && recipe.cuisine !== cuisineId) return false;
    if (!text) return true;
    const haystack = [
      recipe.name,
      recipe.cuisine,
      ...recipeCuisineTerms(recipe.cuisine),
      recipe.intro,
      ...(recipe.tags || []),
      ...(recipe.ingredients || []).flatMap((item) => [item.name, ...(item.aliases || [])]),
      ...(recipe.steps || []).map((step) => step.title || ""),
    ].join(" ").toLowerCase();
    return haystack.includes(text);
  });
}

/** 从一句搜索词里找最贴近的本地菜谱，AI 不可用时也能给出可跟做的结果。 */
export function findRecipeForQuery(query = "") {
  const text = String(query || "").trim();
  if (!text) return null;
  const direct = searchKitchenRecipes(text)[0];
  if (direct) return direct;
  const cleaned = text
    .replace(/请|搜索|查找|推荐|菜谱|食谱|做法|家常|怎么|做|想吃|想学|教我做|来一道|给我|一下|的|[，。！？,.!?：:\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned && cleaned !== text) {
    const found = searchKitchenRecipes(cleaned)[0];
    if (found) return found;
    for (const alias of Object.keys(CUISINE_ALIASES)) {
      if (!cleaned.includes(alias)) continue;
      const remainder = cleaned.replace(alias, " ").trim();
      if (remainder.length < 2) continue;
      const foundWithoutAlias = searchKitchenRecipes(remainder)[0];
      if (foundWithoutAlias) return foundWithoutAlias;
    }
  }
  const cuisineId = resolveKitchenCuisineId(text);
  if (cuisineId) return KITCHEN_RECIPES.find((recipe) => recipe.cuisine === cuisineId) || null;
  return null;
}

/** 把用户输入或冰箱清单拆成食材名数组。 */
export function parsePantryInput(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(/[\s，,、;；]+/);
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const item = String(raw || "").trim().replace(/^\d+\s*(个|克|g|kg|根|只|斤)?$/i, "").trim();
    if (!item || STOP_WORDS.has(item) || item.length > 20) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= 40) break;
  }
  return out;
}

function ingredientMatches(ingredient, available) {
  const candidates = [ingredient.name, ...(ingredient.aliases || [])].map((item) => String(item || "").toLowerCase()).filter(Boolean);
  return available.some((item) => candidates.some((candidate) => item.includes(candidate) || candidate.includes(item)));
}

function formatAmount(value) {
  if (!Number.isFinite(value)) return "";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/\.0$/, "");
}

/**
 * 按人数缩放配比，并结合用户现有食材标出：已有 / 缺少 / 可选缺少（可省略或替代）。
 */
export function adjustRecipeIngredients(recipe, { available = [], servings = null } = {}) {
  const baseServings = Math.max(1, Number(recipe?.servings) || 2);
  const targetServings = Math.max(1, Math.min(12, Number(servings) || baseServings));
  const pantry = parsePantryInput(available).map((item) => item.toLowerCase());
  const scale = targetServings / baseServings;
  const ingredients = (recipe?.ingredients || []).map((item) => {
    const directHas = ingredientMatches(item, pantry);
    const assumedStaple = !directHas && ASSUMED_STAPLES.has(item.name);
    const has = directHas || assumedStaple;
    const scaled = Number.isFinite(Number(item.amount)) ? Number((Number(item.amount) * scale).toFixed(2)) : item.amount;
    const amountText = Number.isFinite(Number(scaled))
      ? `${formatAmount(scaled)}${item.unit || ""}`
      : `${scaled || ""}${item.unit || ""}`;
    let status = has ? "have" : item.optional ? "optional_missing" : "missing";
    return {
      name: item.name,
      amount: scaled,
      amountText,
      unit: item.unit || "",
      optional: Boolean(item.optional),
      has,
      assumed: assumedStaple,
      status,
      substitute: item.substitute || "",
      note: item.note || "",
      reminder: !has && item.optional
        ? (item.substitute || `没有${item.name}可以省略，不影响完成`)
        : !has
          ? `缺少${item.name}${item.substitute ? `：${item.substitute}` : ""}`
          : "",
    };
  });
  const missing = ingredients.filter((item) => item.status === "missing");
  const optionalMissing = ingredients.filter((item) => item.status === "optional_missing");
  const have = ingredients.filter((item) => item.has);
  return {
    recipeId: recipe?.id || "",
    recipeName: recipe?.name || "",
    baseServings,
    servings: targetServings,
    scale,
    ingredients,
    have,
    missing,
    optionalMissing,
    canCook: missing.length === 0,
    summary: missing.length === 0
      ? `现有食材可以完成，${optionalMissing.length > 0 ? `${optionalMissing.map((item) => item.name).join("、")}没有也能做` : "按下方配比准备即可"}`
      : `还缺 ${missing.map((item) => item.name).join("、")}，可按替代建议调整或就现有食材简化`,
    reminders: [...missing, ...optionalMissing].map((item) => item.reminder).filter(Boolean),
  };
}

/** 根据现有食材推荐最匹配的菜谱，先看能完成度，再看缺失主料数量。 */
export function suggestRecipesByPantry(available = [], { limit = 4 } = {}) {
  const pantry = parsePantryInput(available);
  if (pantry.length === 0) return [];
  return KITCHEN_RECIPES
    .map((recipe) => {
      const adjusted = adjustRecipeIngredients(recipe, { available: pantry });
      const total = adjusted.ingredients.length || 1;
      const score = adjusted.have.length / total - adjusted.missing.length * 0.16;
      return { recipe, adjusted, score };
    })
    .sort((a, b) => b.score - a.score || a.adjusted.missing.length - b.adjusted.missing.length)
    .slice(0, limit);
}

/** 给实时跟做生成一份本地兜底提示（AI 不可用时仍可继续操作）。 */
export function localCookCoachReply({ recipe, stepIndex = 0, message = "", action = "done" } = {}) {
  const steps = Array.isArray(recipe?.steps) ? recipe.steps : [];
  const currentIndex = Math.max(0, Math.min(steps.length - 1, Number(stepIndex) || 0));
  const current = steps[currentIndex] || null;
  const next = steps[currentIndex + 1] || null;
  const text = String(message || "").trim();
  if (action === "done" || /做好|完成|好了|下一步|继续/i.test(text)) {
    if (!next) return { action: "done", reply: `最后一步完成，${recipe?.name || "这道菜"}可以出锅啦。`, step_index: currentIndex, tip: current?.tip || "" };
    return {
      action: "continue",
      reply: `很好，下一步是「${next.title}」：${next.action}`,
      step_index: currentIndex + 1,
      tip: next.tip || "",
    };
  }
  if (action === "back") {
    const prevIndex = Math.max(0, currentIndex - 1);
    const prev = steps[prevIndex];
    return { action: "retry", reply: `回到「${prev?.title || "上一步"}」：${prev?.action || ""}`, step_index: prevIndex, tip: prev?.tip || "" };
  }
  if (current) {
    return {
      action: "retry",
      reply: `先看当前这一步「${current.title}」：${current.action}${current.tip ? ` 小提示：${current.tip}` : ""}`,
      step_index: currentIndex,
      tip: current.tip || "",
    };
  }
  return { action: "continue", reply: "从第一步开始，先准备好食材。", step_index: 0, tip: "" };
}

/* ---------------- 每周菜单（以星期为单位更新） ---------------- */

export const KITCHEN_WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const BEIJING_OFFSET_MS = 8 * 3600 * 1000;
const DAY_MS = 86400000;
const SIDE_COURSES = new Set(["汤羹", "主食", "早餐", "甜品", "素食"]);
const ROLE_BY_COURSE = { 汤羹: "汤羹", 主食: "主食", 早餐: "早餐", 甜品: "甜品", 素食: "配菜" };

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatUtcDateKey(utcMs) {
  const date = new Date(utcMs);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** 按北京时间计算某一周的信息（周一到周日），作为每周菜单的更新单位。 */
export function getKitchenWeekInfo(date = new Date()) {
  const input = date instanceof Date ? date : new Date(date);
  const baseMs = Number.isFinite(input.getTime()) ? input.getTime() : Date.now();
  const shifted = new Date(baseMs + BEIJING_OFFSET_MS);
  const todayUtc = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  const dayOfWeek = (new Date(todayUtc).getUTCDay() + 6) % 7; // 周一 = 0
  const mondayUtc = todayUtc - dayOfWeek * DAY_MS;
  const sundayUtc = mondayUtc + 6 * DAY_MS;
  const monday = new Date(mondayUtc);
  const sunday = new Date(sundayUtc);
  const thursday = new Date(mondayUtc + 3 * DAY_MS);
  const yearStartUtc = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const weekNo = Math.ceil(((thursday.getTime() - yearStartUtc) / DAY_MS + 1) / 7);
  return {
    week_key: formatUtcDateKey(mondayUtc),
    week_index: Math.floor(mondayUtc / (7 * DAY_MS)),
    week_no: weekNo,
    year: monday.getUTCFullYear(),
    start_date: formatUtcDateKey(mondayUtc),
    end_date: formatUtcDateKey(sundayUtc),
    today_date: formatUtcDateKey(todayUtc),
    today_index: dayOfWeek,
    range_label: `${monday.getUTCMonth() + 1}月${monday.getUTCDate()}日 - ${sunday.getUTCMonth() + 1}月${sunday.getUTCDate()}日`,
  };
}

function pickDiverseRecipes(pool, startIndex, count) {
  if (!pool.length) return [];
  const picked = [];
  const usedCuisines = new Set();
  const cursor = ((startIndex % pool.length) + pool.length) % pool.length;
  for (let scan = 0; scan < pool.length && picked.length < count; scan += 1) {
    const candidate = pool[(cursor + scan) % pool.length];
    if (usedCuisines.has(candidate.cuisine)) continue;
    picked.push(candidate);
    usedCuisines.add(candidate.cuisine);
  }
  for (let scan = 0; picked.length < count && scan < pool.length; scan += 1) {
    const candidate = pool[(cursor + scan) % pool.length];
    if (!picked.includes(candidate)) picked.push(candidate);
  }
  return picked;
}

function menuRecipeEntry(recipe, role) {
  return {
    id: recipe.id,
    name: recipe.name,
    cuisine: recipe.cuisine,
    emoji: recipe.emoji,
    animation: recipe.animation,
    time_min: recipe.time_min,
    difficulty: recipe.difficulty,
    servings: recipe.servings,
    role,
  };
}

/**
 * 常见菜单：以自然周（周一到周日）为单位轮换，同一周内保持稳定，下一周自动更新。
 * 每天安排一道主菜 + 一道汤羹/主食/配菜，菜系尽量不重复。
 */
export function buildKitchenWeeklyMenu(date = new Date(), { offsetWeeks = 0 } = {}) {
  const base = date instanceof Date ? date : new Date(date);
  const baseMs = Number.isFinite(base.getTime()) ? base.getTime() : Date.now();
  const offset = Math.max(-52, Math.min(52, Math.round(Number(offsetWeeks) || 0)));
  const todayInfo = getKitchenWeekInfo(new Date(baseMs));
  const info = getKitchenWeekInfo(new Date(baseMs + offset * 7 * DAY_MS));
  const startMs = Date.parse(`${info.start_date}T00:00:00Z`);
  const mainPool = KITCHEN_RECIPES.filter((recipe) => !SIDE_COURSES.has(recipe.cuisine));
  const sidePool = KITCHEN_RECIPES.filter((recipe) => SIDE_COURSES.has(recipe.cuisine));
  const seed = ((info.week_index % 100003) + 100003) % 100003;
  const mains = pickDiverseRecipes(mainPool, (seed * 7) % Math.max(1, mainPool.length), 7);
  const sideStart = (seed * 3) % Math.max(1, sidePool.length);
  const days = KITCHEN_WEEKDAYS.map((weekday, index) => {
    const dateKey = formatUtcDateKey(startMs + index * DAY_MS);
    const main = mains[index % Math.max(1, mains.length)] || KITCHEN_RECIPES[0];
    const side = sidePool.length > 0 ? sidePool[(sideStart + index) % sidePool.length] : null;
    const entries = [menuRecipeEntry(main, "主菜")];
    if (side && side.id !== main.id) {
      entries.push(menuRecipeEntry(side, ROLE_BY_COURSE[side.cuisine] || "配菜"));
    }
    return {
      weekday,
      short: weekday.slice(1),
      date: dateKey.slice(5),
      date_key: dateKey,
      is_today: offset === 0 && dateKey === todayInfo.today_date,
      theme: main.cuisine,
      recipes: entries,
    };
  });
  return {
    week_key: info.week_key,
    week_label: info.range_label,
    week_no: info.week_no,
    year: info.year,
    start_date: info.start_date,
    end_date: info.end_date,
    offset_weeks: offset,
    is_current_week: offset === 0,
    update_note: "常见菜单每周一更新",
    days,
  };
}

/* ---------------- 按条件推荐菜谱 ---------------- */

export const KITCHEN_CONDITIONS = [
  { id: "cold", label: "家人感冒了", text: "家人感冒了，有点咳嗽没胃口，推荐几道清淡好消化的菜" },
  { id: "sweet", label: "小孩爱吃甜食", text: "小孩最近特别爱吃甜食，推荐几道少糖又讨孩子喜欢的菜" },
  { id: "diet", label: "减脂少油", text: "最近在减脂，想吃少油低脂又顶饱的菜" },
  { id: "elderly", label: "老人牙口不好", text: "家里老人牙口不好、消化弱，推荐软烂易嚼的菜" },
  { id: "chronic", label: "三高控盐控糖", text: "家里有三高，想吃得清淡、控盐控糖" },
  { id: "quick", label: "加班快手菜", text: "经常加班，想要 15 分钟内能搞定的快手家常菜" },
  { id: "vegetarian", label: "吃素一顿", text: "想少吃点肉，来一顿素食家常菜" },
  { id: "warm", label: "天冷暖身", text: "最近降温，想煮点暖身的炖菜或汤" },
];

const CONDITION_RULES = [
  {
    id: "cold",
    label: "感冒/喉咙不适",
    pattern: /感冒|发烧|低烧|咳嗽|喉咙|嗓子|咽痛|鼻塞|流鼻涕|受凉|着凉|流感|生病/,
    recipeIds: ["ginger-scallion-soup", "century-egg-congee", "seaweed-egg-soup", "pear-snow-fungus", "steamed-bass", "tomato-egg"],
    reason: "温热清淡、好消化，注意多补水；发烧或症状重请及时就医。",
    reasons: {
      "ginger-scallion-soup": "受凉初期来一碗热汤帮助发汗暖身；喉咙肿痛或发烧时姜少放。",
      "century-egg-congee": "粥软烂暖胃，生病没胃口时也吃得下，好消化。",
      "seaweed-egg-soup": "清淡热汤补水分和蛋白，几分钟就能做好。",
      "pear-snow-fungus": "润喉清甜，喉咙干痒时适合，控糖可不加冰糖。",
      "steamed-bass": "清蒸少油、优质蛋白，恢复期补营养不油腻。",
      "tomato-egg": "酸甜开胃、软嫩好嚼，没胃口时也能吃下饭。",
    },
  },
  {
    id: "sweet",
    label: "甜食偏好（少糖）",
    pattern: /甜食|爱吃甜|嗜甜|甜品|糖果|糖分|蛋糕|巧克力|喝饮料|糖瘾/,
    recipeIds: ["banana-oat-pancake", "pear-snow-fungus", "milk-steamed-egg", "lychee-pork", "teriyaki-chicken", "tomato-egg"],
    reason: "用水果和食材本身的甜味替代精制糖，控制添加糖，孩子吃得更安心。",
    reasons: {
      "banana-oat-pancake": "只靠熟香蕉的天然甜味，不用加糖，松软好嚼，适合当早餐或加餐。",
      "pear-snow-fungus": "雪梨和银耳自带清甜，糖可减半或不放，润喉又满足甜口。",
      "milk-steamed-egg": "口感像布丁，糖只放一点点，孩子会喜欢，也能控制糖量。",
      "lychee-pork": "酸甜口很讨孩子喜欢，做的时候糖减半、用空气炸锅少油更健康。",
      "teriyaki-chicken": "咸甜酱汁很下饭，蜂蜜可以减半，再搭配一份蔬菜更均衡。",
      "tomato-egg": "番茄天然的酸甜就能满足甜口，少糖也有滋味。",
    },
  },
  {
    id: "diet",
    label: "减脂/低脂",
    pattern: /减脂|减肥|控卡|低脂|低卡|瘦身|健身|轻食|少油|热量/,
    recipeIds: ["steamed-bass", "white-cut-chicken", "longjing-shrimp", "garlic-broccoli", "seaweed-egg-soup", "lemon-chicken"],
    reason: "优先清蒸、白灼和凉拌，少油高蛋白，搭配蔬菜更顶饱；控制总量比单纯不吃更重要。",
    reasons: {
      "steamed-bass": "清蒸几乎不用油，优质蛋白高，饱腹感强。",
      "white-cut-chicken": "水煮浸熟不油炸，去皮吃脂肪更低。",
      "longjing-shrimp": "虾仁高蛋白低脂，滑炒用油少。",
      "garlic-broccoli": "高纤维低热量，少油快炒能增加饱腹感。",
      "seaweed-egg-soup": "热量低又能补充水分和蛋白，饭前喝一碗不容易吃多。",
      "lemon-chicken": "水煮鸡胸加柠檬汁凉拌，低油清爽又开胃。",
    },
  },
  {
    id: "chronic",
    label: "三高/控盐控糖",
    pattern: /三高|高血压|高血糖|糖尿病|控糖|控盐|少盐|血脂|胆固醇|痛风/,
    recipeIds: ["steamed-bass", "white-cut-chicken", "garlic-broccoli", "vinegar-cabbage", "seaweed-egg-soup", "milk-steamed-egg"],
    reason: "少盐少糖、少油烹调，多吃蔬菜和优质蛋白；有慢病请按医嘱调整饮食和用药。",
    reasons: {
      "steamed-bass": "清蒸少盐少油，优质蛋白，调味靠葱姜和少量蒸鱼豉油。",
      "white-cut-chicken": "原味水煮，去皮吃，蘸料少放盐即可。",
      "garlic-broccoli": "高纤维蔬菜，少油少盐快炒，有助控制餐后血糖。",
      "vinegar-cabbage": "白菜纤维多、热量低，醋溜开胃，盐要少放。",
      "seaweed-egg-soup": "清淡补蛋白，不放虾皮或少放盐即可。",
      "milk-steamed-egg": "不加糖就是很好的蛋白质来源，口感软嫩。",
    },
  },
  {
    id: "pregnancy",
    label: "孕期/月子",
    pattern: /孕|怀孕|孕妇|备孕|坐月子|月子|哺乳/,
    recipeIds: ["steamed-bass", "tomato-beef", "white-cut-chicken", "longjing-shrimp", "garlic-broccoli", "pear-snow-fungus"],
    reason: "保证优质蛋白和蔬果，食材要彻底煮熟，避免生冷、酒精和过多调味；特殊体质请遵医嘱。",
    reasons: {
      "steamed-bass": "鱼肉优质蛋白和 DHA 丰富，注意彻底蒸熟、去净鱼刺。",
      "tomato-beef": "牛肉补铁、番茄开胃，炖到软烂好消化。",
      "white-cut-chicken": "优质蛋白易吸收，务必完全煮熟再吃。",
      "longjing-shrimp": "虾仁高蛋白低脂，对虾过敏者不要食用。",
      "garlic-broccoli": "补充叶酸和膳食纤维，清爽不油腻。",
      "pear-snow-fungus": "润喉清甜，控糖者少放或不放冰糖。",
    },
  },
  {
    id: "elderly",
    label: "老人/牙口不好",
    pattern: /老人|长辈|爷爷|奶奶|外公|外婆|牙口|咀嚼|消化|养胃|胃不好|软烂/,
    recipeIds: ["century-egg-congee", "milk-steamed-egg", "steamed-bass", "mushroom-chestnut-chicken", "tomato-beef", "pear-snow-fungus"],
    reason: "选软烂、易咀嚼、少油的菜，肉类炖久一点，注意去刺去骨。",
    reasons: {
      "century-egg-congee": "粥煮开花、配肉丝软烂好吞咽，养胃暖身。",
      "milk-steamed-egg": "口感像布丁，不费牙，富含蛋白，不加糖或少糖。",
      "steamed-bass": "鱼肉细嫩好消化，吃的时候注意帮老人去净鱼刺。",
      "mushroom-chestnut-chicken": "鸡肉和板栗炖到软糯，咸鲜不辣，适合牙口弱的长辈。",
      "tomato-beef": "牛腩炖足时间后软烂，番茄酸甜开胃。",
      "pear-snow-fungus": "清润软滑，喉咙干或秋冬干燥时来一碗。",
    },
  },
  {
    id: "warm",
    label: "暖身/滋补",
    pattern: /怕冷|暖身|手脚冰凉|秋冬|降温|滋补|补一补|体寒|天冷/,
    recipeIds: ["tomato-beef", "mushroom-chestnut-chicken", "braised-pork", "scallion-lamb", "ginger-scallion-soup", "da-pan-ji"],
    reason: "天冷适合炖菜、汤羹和温补肉类，趁热吃，搭配蔬菜解腻。",
    reasons: {
      "tomato-beef": "热腾腾的番茄牛腩汤，拌饭暖胃又补铁。",
      "mushroom-chestnut-chicken": "香菇板栗炖鸡咸鲜回甜，秋冬吃正当时。",
      "braised-pork": "红烧肉肥而不腻，配青菜解腻，注意控制分量。",
      "scallion-lamb": "羊肉温补，大火快炒葱香足，冷天吃暖身。",
      "ginger-scallion-soup": "受凉时喝一碗热汤发汗暖身。",
      "da-pan-ji": "一锅炖鸡配土豆和面，热乎满足。",
    },
  },
  {
    id: "vegetarian",
    label: "素食/少肉",
    pattern: /素食|吃素|不吃肉|斋|素菜|蔬菜为主|少肉/,
    recipeIds: ["garlic-broccoli", "di-san-xian", "vinegar-cabbage", "hot-sour-potato", "mapo-tofu", "tomato-egg"],
    reason: "蔬菜和豆制品搭配，注意补足蛋白质，可以用鸡蛋、豆腐或菌菇增加饱腹感。",
    reasons: {
      "garlic-broccoli": "纯素快手菜，高纤维、低脂，蒜香开胃。",
      "di-san-xian": "茄子土豆青椒三样蔬菜，咸香下饭。",
      "vinegar-cabbage": "白菜脆爽，醋溜做法快手又开胃。",
      "hot-sour-potato": "土豆丝酸辣爽脆，全素也能很下饭。",
      "mapo-tofu": "去掉肉末就是素麻婆豆腐，豆腐补充植物蛋白。",
      "tomato-egg": "蛋奶素首选，酸甜软嫩，蛋白质也够。",
    },
  },
  {
    id: "appetite",
    label: "没胃口/开胃",
    pattern: /没胃口|开胃|不想吃|食欲|吃不下/,
    recipeIds: ["hot-sour-potato", "vinegar-cabbage", "tomato-egg", "kung-pao-chicken", "lychee-pork", "lemon-chicken"],
    reason: "酸辣、酸甜口更容易打开胃口，少油少份、少量多次更合适。",
    reasons: {
      "hot-sour-potato": "酸辣爽脆，很开胃，配粥配饭都合适。",
      "vinegar-cabbage": "醋香脆爽，清爽解腻。",
      "tomato-egg": "酸甜柔和，软嫩好入口。",
      "kung-pao-chicken": "酸甜微辣、鸡肉滑嫩，很下饭。",
      "lychee-pork": "酸甜口孩子也爱吃，可以减糖少油做。",
      "lemon-chicken": "柠檬酸香清爽，低油不腻。",
    },
  },
  {
    id: "quick",
    label: "快手/省时",
    pattern: /加班|快手|没时间|懒人|十分钟|10分钟|15分钟|赶时间|简单|省事/,
    recipeIds: ["tomato-egg", "hot-sour-potato", "egg-fried-rice", "vinegar-cabbage", "garlic-broccoli", "seaweed-egg-soup"],
    reason: "选 15 分钟内能完成、食材好准备的家常菜，一荤一素一汤更省心。",
    reasons: {
      "tomato-egg": "12 分钟出锅，食材家家都有，酸甜下饭。",
      "hot-sour-potato": "15 分钟酸辣快炒，配米饭就很满足。",
      "egg-fried-rice": "10 分钟搞定一餐，还能顺手清理剩饭。",
      "vinegar-cabbage": "12 分钟快手素菜，脆爽解腻。",
      "garlic-broccoli": "10 分钟焯水快炒，少油也健康。",
      "seaweed-egg-soup": "5 分钟就能做好的快手汤，搭配主菜刚好。",
    },
  },
  {
    id: "party",
    label: "宴客/聚餐",
    pattern: /宴客|请客|招待|聚餐|过年|过节|硬菜|来客人/,
    recipeIds: ["braised-pork", "steamed-bass", "white-cut-chicken", "kung-pao-chicken", "tomato-beef", "da-pan-ji"],
    reason: "选卖相好、分量足的硬菜，提前备料更从容，荤素搭配不腻。",
    reasons: {
      "braised-pork": "浓油赤酱的宴客经典，提前炖好更入味。",
      "steamed-bass": "清蒸鱼卖相清爽，寓意好，蒸的时间要准。",
      "white-cut-chicken": "原汁原味，蘸姜葱料很体面。",
      "kung-pao-chicken": "酸甜微辣、颜色好看，大人小孩都爱吃。",
      "tomato-beef": "番茄牛腩汤汁浓郁，一锅端上桌很大气。",
      "da-pan-ji": "一锅有肉有菜有面，聚餐分享很热闹。",
    },
  },
  {
    id: "kid",
    label: "孩子/儿童",
    pattern: /小孩|孩子|儿童|小朋友|宝宝|娃|幼儿园|小学|幼儿/,
    recipeIds: ["tomato-egg", "lychee-pork", "banana-oat-pancake", "milk-steamed-egg", "egg-fried-rice", "teriyaki-chicken"],
    reason: "口味酸甜温和、少刺少骨、软嫩好嚼，少糖少盐，营养搭配更均衡。",
    reasons: {
      "tomato-egg": "酸甜软嫩好入口，是孩子最容易接受的家常菜。",
      "lychee-pork": "酸甜口讨喜，可以减糖并用空气炸锅少油做。",
      "banana-oat-pancake": "香蕉天然甜味，不用加糖，松软好嚼。",
      "milk-steamed-egg": "像布丁一样滑嫩，糖少放，补充蛋白和钙。",
      "egg-fried-rice": "一碗有饭有蛋，加些蔬菜丁营养更全。",
      "teriyaki-chicken": "咸甜下饭，蜂蜜减半，去骨方便孩子吃。",
    },
  },
];

const DEFAULT_CONDITION_RECIPES = ["tomato-egg", "steamed-bass", "mushroom-chestnut-chicken", "seaweed-egg-soup"];

/**
 * 按用户描述的条件（如「家人感冒了」「小孩最近爱吃甜食」）从菜谱库挑出合适的菜，
 * 并给出每道菜的推荐理由；后续由 AI 补充或替换更贴合的菜谱。
 */
export function recommendRecipesByCondition(condition = "", { available = [], limit = 4 } = {}) {
  const text = String(condition || "").trim();
  if (!text) return [];
  const max = Math.max(1, Math.min(6, Number(limit) || 4));
  const pantry = parsePantryInput(available);
  const matchedRules = CONDITION_RULES.filter((rule) => rule.pattern.test(text));
  const scored = new Map();
  const addCandidate = (recipe, score, reason, ruleId) => {
    if (!recipe) return;
    const current = scored.get(recipe.id);
    if (!current || score > current.score) {
      scored.set(recipe.id, { recipe, score, reason, matched_condition: ruleId });
    }
  };
  matchedRules.forEach((rule, ruleIndex) => {
    rule.recipeIds.forEach((id, index) => {
      const recipe = findKitchenRecipe(id);
      if (!recipe) return;
      const reason = rule.reasons?.[id] || rule.reason;
      addCandidate(recipe, 100 - ruleIndex * 4 - index, reason, rule.id);
    });
  });
  // 条件里直接提到菜名、菜系或口味时也纳入候选
  const directMatches = searchKitchenRecipes(text).slice(0, 4);
  directMatches.forEach((recipe, index) => {
    addCandidate(recipe, 90 - index, `和你提到的「${text.slice(0, 14)}」相关：${recipe.intro}`, "text");
  });
  let results = Array.from(scored.values());
  if (results.length === 0) {
    DEFAULT_CONDITION_RECIPES.forEach((id, index) => {
      const recipe = findKitchenRecipe(id);
      if (recipe) {
        results.push({
          recipe,
          score: 20 - index,
          reason: "家常好上手、营养搭配均衡，适合日常换着吃。",
          matched_condition: "general",
        });
      }
    });
  }
  if (pantry.length > 0) {
    results = results.map((item) => {
      const adjusted = adjustRecipeIngredients(item.recipe, { available: pantry });
      const bonus = adjusted.canCook ? 3 : -Math.min(2, adjusted.missing.length) * 0.5;
      return {
        ...item,
        score: item.score + bonus,
        reason: adjusted.canCook ? `${item.reason}（现有食材基本能做）` : item.reason,
        adjusted,
      };
    });
  }
  results.sort((a, b) => b.score - a.score || String(a.recipe.id).localeCompare(String(b.recipe.id)));
  return results.slice(0, max).map((item) => ({
    recipe: item.recipe,
    reason: item.reason,
    matched_condition: item.matched_condition,
    ...(item.adjusted ? { can_cook: item.adjusted.canCook, missing: item.adjusted.missing.map((entry) => entry.name) } : {}),
  }));
}

export const MAX_KITCHEN_CUSTOM_RECIPES = 8;

/** 合并 AI 生成/搜索到的菜谱：新的排前面、按 id 去重并限制数量，避免板块状态过大。 */
export function mergeKitchenCustomRecipes(existing = [], incoming = [], limit = MAX_KITCHEN_CUSTOM_RECIPES) {
  const seen = new Set();
  const out = [];
  for (const item of [...(Array.isArray(incoming) ? incoming : []), ...(Array.isArray(existing) ? existing : [])]) {
    if (!item?.id || !item?.name || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
