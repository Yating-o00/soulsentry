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
  { id: "主食", label: "主食" },
  { id: "汤羹", label: "汤羹" },
  { id: "西餐", label: "西餐" },
];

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
];

const RECIPE_BY_ID = new Map(KITCHEN_RECIPES.map((recipe) => [recipe.id, recipe]));
const ASSUMED_STAPLES = new Set(["盐", "食用油", "油", "白糖", "糖", "生抽", "老抽", "香醋", "醋", "料酒", "淀粉", "清水", "水"]);
const STOP_WORDS = new Set(["我", "有", "没有", "和", "还有", "一些", "少量", "适量", "食材", "现有", "可以", "做", "什么", "怎么", "还有啥", "冰箱", "里"]);

export function findKitchenRecipe(id) {
  return RECIPE_BY_ID.get(String(id || "")) || null;
}

export function searchKitchenRecipes(query = "", cuisine = "all") {
  const cuisineId = cuisine && cuisine !== "all" ? cuisine : "";
  const text = String(query || "").trim().toLowerCase();
  return KITCHEN_RECIPES.filter((recipe) => {
    if (cuisineId && recipe.cuisine !== cuisineId) return false;
    if (!text) return true;
    const haystack = [
      recipe.name,
      recipe.cuisine,
      recipe.intro,
      ...(recipe.tags || []),
      ...(recipe.ingredients || []).flatMap((item) => [item.name, ...(item.aliases || [])]),
    ].join(" ").toLowerCase();
    return haystack.includes(text);
  });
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
