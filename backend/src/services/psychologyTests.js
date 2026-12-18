// 心理测试：心栈原创的自评问卷，只用于自我观察，不是临床量表，也不做诊断。
const SCALE = ["很不符合", "比较不符合", "不确定", "比较符合", "很符合"];
const DISCLAIMER = "这是一份原创自评问卷，不是临床诊断工具，也不能替代心理咨询或医疗评估。结果只代表你此刻的主观感受；如果情绪持续影响睡眠、工作或人身安全，请尽快联系专业人士。";

function dimension(key, label, description, high, low, suggestions, options = {}) {
  return { key, label, description, high, low, suggestions, ...options };
}

const TESTS = [
  {
    id: "personality",
    title: "性格底色",
    category: "性格",
    tagline: "看看你习惯怎样面对世界",
    minutes: 4,
    description: "从开放、计划、社交、亲和与情绪敏感五个维度，描绘你此刻的性格倾向。",
    dimensions: [
      dimension("openness", "开放探索", "对新经验、新观点的好奇程度", "你愿意尝试新东西，也容易被新的可能性点亮。", "你更重视熟悉和确定，陌生变化需要更多准备时间。", ["每周给自己一个小范围的新尝试", "遇到不同观点时先问一句“你为什么这样想”"]),
      dimension("conscientiousness", "计划执行", "把目标落成步骤并持续完成的能力", "你擅长把想法拆成行动，完成度是你重要的底气。", "你可能更依赖灵感和外部节奏，固定流程会让你觉得束缚。", ["把大目标拆成 20 分钟能完成的一步", "只设一个今日必须完成的小动作"]),
      dimension("extraversion", "社交能量", "与人互动时获得的能量感", "和人在一起通常能给你充电，你也更容易主动表达。", "独处更能让你恢复，社交需要提前预留能量。", ["给社交安排留出恢复时间", "在人群里给自己一个可以退出的角落"]),
      dimension("agreeableness", "关系亲和", "理解他人、合作与照顾关系的倾向", "你容易看见别人的需要，也愿意为关系多走一步。", "你更重视自己的判断和边界，不会为了和谐轻易妥协。", ["帮助别人前先确认自己的余量", "练习在不解释太多的情况下说不"]),
      dimension("sensitivity", "情绪敏感", "对情绪、语气和环境变化的感受力", "你的感受雷达很灵敏，能捕捉到很多细节，也需要学会筛选。", "你不太容易被情绪细节牵动，有时可能错过自己或他人的信号。", ["每天用三个词标记此刻感受", "情绪上来时先区分“事实”和“我的解读”"]),
    ],
    questions: [
      { id: "p1", text: "我喜欢尝试没做过的事，哪怕结果不确定。", dimension: "openness" },
      { id: "p2", text: "面对新观点，我会先好奇，而不是立刻否定。", dimension: "openness" },
      { id: "p3", text: "我习惯把目标拆成步骤，并按计划推进。", dimension: "conscientiousness" },
      { id: "p4", text: "即使没人催，我也会把答应的事做完。", dimension: "conscientiousness" },
      { id: "p5", text: "和一群人待久了，我通常会觉得更有能量。", dimension: "extraversion" },
      { id: "p6", text: "在陌生场合，我更愿意先观察，再主动开口。", dimension: "extraversion", reverse: true },
      { id: "p7", text: "发生分歧时，我会先试着理解对方的立场。", dimension: "agreeableness" },
      { id: "p8", text: "我愿意帮助别人，但也能坦然说不。", dimension: "agreeableness" },
      { id: "p9", text: "别人的语气变化，我很容易察觉到。", dimension: "sensitivity" },
      { id: "p10", text: "遇到压力时，我的情绪起伏会比较明显。", dimension: "sensitivity" },
    ],
  },
  {
    id: "emotion",
    title: "情绪觉察与调节",
    category: "情感",
    tagline: "你和情绪相处的方式",
    minutes: 3,
    description: "看看你能否识别、接纳并调节情绪，以及从波动中恢复的速度。",
    dimensions: [
      dimension("awareness", "情绪觉察", "识别情绪及其身体信号的能力", "你通常能说清自己怎么了，这是调节情绪的第一步。", "你可能习惯用“难受”概括一切，情绪需要更具体的名字。", ["用“我现在感到__，因为__”造句", "情绪强时先扫描身体哪里紧"]),
      dimension("acceptance", "情绪接纳", "允许情绪存在、不急着评判的程度", "你能允许自己有情绪，不会因为难过而二次责怪自己。", "你可能把负面情绪当成需要立刻消灭的问题。", ["对情绪说一句“它现在在这里”", "把“我不该难过”改成“难过是有原因的”"]),
      dimension("regulation", "调节能力", "在情绪中让自己慢下来、做出选择的能力", "你有可用的调节工具，能在冲动前给自己留出空间。", "情绪强时你容易直接被带走，需要提前准备几个缓冲动作。", ["准备两个 90 秒缓冲动作", "情绪高点只做小决定，重要决定留到明天"]),
      dimension("recovery", "恢复力", "从挫折和情绪波动中恢复的速度", "你通常能从低落里慢慢回来，恢复节奏比较稳定。", "一次波动可能消耗你很久，需要更主动地安排恢复。", ["把恢复当成日程的一部分", "低落时不追问大答案，只做一件照顾自己的小事"]),
    ],
    questions: [
      { id: "e1", text: "我能说出自己此刻的具体情绪，而不只是“难受”。", dimension: "awareness" },
      { id: "e2", text: "情绪上来时，我知道它在身体哪个位置。", dimension: "awareness" },
      { id: "e3", text: "我会因为自己有负面情绪而责怪自己。", dimension: "acceptance", reverse: true },
      { id: "e4", text: "我能允许自己难过一会儿，而不是马上压下去。", dimension: "acceptance" },
      { id: "e5", text: "情绪强烈时，我有至少两种让自己慢下来的方法。", dimension: "regulation" },
      { id: "e6", text: "我能在冲动行动前，给自己留一点时间。", dimension: "regulation" },
      { id: "e7", text: "一次不顺心之后，我通常需要很久才能恢复。", dimension: "recovery", reverse: true },
      { id: "e8", text: "我能从日常小事里恢复能量。", dimension: "recovery" },
    ],
  },
  {
    id: "work",
    title: "工作耗竭与边界",
    category: "工作",
    tagline: "工作正在怎样消耗或滋养你",
    minutes: 3,
    description: "看看工作疲惫、成就效能、边界与恢复节奏的现状；不是职业能力测评。",
    dimensions: [
      dimension("exhaustion", "情绪耗竭", "工作带来的疲惫与心理消耗", "工作可能正在持续消耗你，休息也很难真正回血。", "你目前还能从工作中保留一定的心理余量。", ["这周至少留一个完全不处理工作的晚上", "把最耗能的任务拆小并安排恢复"], { negative: true }),
      dimension("efficacy", "成就效能", "完成工作后的掌控感与成就感", "你能感到自己在推进事情，成就感是重要的能量来源。", "你可能很难感到“做成了什么”，需要把成果具体化。", ["每天记一条“今天完成了什么”", "把模糊目标改写成可验收的小结果"]),
      dimension("boundary", "工作边界", "工作与生活之间的分隔能力", "你比较能守住下班后的边界，不轻易被工作消息牵走。", "工作容易侵入生活，你可能需要更明确的回应规则。", ["设一个固定的消息查看窗口", "为“非紧急”准备一句标准回复"]),
      dimension("recovery", "恢复节奏", "主动安排休息与恢复的程度", "你有自己的恢复方式，能把消耗补回来。", "你可能一直在透支，恢复被排在所有事情之后。", ["把恢复写进日程，而不是等有空", "选择一种低门槛的恢复活动，今天做 10 分钟"]),
    ],
    questions: [
      { id: "w1", text: "想到工作，我经常先感到疲惫，而不是期待。", dimension: "exhaustion" },
      { id: "w2", text: "下班后我很难把工作从脑子里关掉。", dimension: "exhaustion" },
      { id: "w3", text: "我清楚自己每天最重要的工作是什么。", dimension: "efficacy" },
      { id: "w4", text: "完成一项工作后，我能感到真实的成就感。", dimension: "efficacy" },
      { id: "w5", text: "我能在非工作时间拒绝不紧急的工作消息。", dimension: "boundary" },
      { id: "w6", text: "我的工作和生活之间有比较清楚的界线。", dimension: "boundary" },
      { id: "w7", text: "我有固定的休息、运动或放空时间。", dimension: "recovery" },
      { id: "w8", text: "压力大时，我知道该先恢复什么再继续。", dimension: "recovery" },
    ],
  },
  {
    id: "relationship",
    title: "关系里的我",
    category: "情感",
    tagline: "靠近、表达、边界与修复",
    minutes: 3,
    description: "从安全感、需求表达、边界与冲突修复四个角度，看看你在亲近关系里的习惯。",
    dimensions: [
      dimension("security", "关系安全感", "在亲近关系里感到被接住的程度", "你大多能在关系里感到安全，也更能相信对方的稳定。", "关系里的不确定容易放大你的担心，需要更多可确认的信号。", ["把担心说成需要，而不是质问", "和对方约定一个稳定的沟通节奏"]),
      dimension("expression", "需求表达", "直接说出需要与不满的程度", "你能比较直接地表达需要，不必让对方一直猜。", "你可能习惯压下需要，等对方自己发现。", ["用“我希望__”代替“你怎么不__”", "每次只说一个最重要的需要"]),
      dimension("boundary", "关系边界", "在关系中保留自我和拒绝的能力", "你能在亲近中保留自己的空间，也能拒绝不愿意的事。", "你可能为了维持关系而过度让步，事后又感到委屈。", ["答应前先问自己“我真的愿意吗”", "练习一次不带长解释的拒绝"]),
      dimension("repair", "冲突修复", "矛盾后重新连接的能力", "你愿意主动修复，也能听对方把话说完。", "冲突后你可能用冷战、逃避或反复翻旧账来保护自己。", ["冲突后先约定一个 20 分钟冷静期", "复述一遍对方的重点，再表达自己"]),
    ],
    questions: [
      { id: "r1", text: "在亲近关系里，我大多时候能感到安全。", dimension: "security" },
      { id: "r2", text: "对方回复慢了，我会很快担心关系出问题。", dimension: "security", reverse: true },
      { id: "r3", text: "我能直接说出自己的需要，而不是等对方猜。", dimension: "expression" },
      { id: "r4", text: "我害怕表达不满，因为担心对方离开。", dimension: "expression", reverse: true },
      { id: "r5", text: "我能拒绝亲近的人，而不觉得必须解释很久。", dimension: "boundary" },
      { id: "r6", text: "我常为了维持关系，答应自己并不愿意的事。", dimension: "boundary", reverse: true },
      { id: "r7", text: "冲突后，我愿意主动修复，也能听对方说。", dimension: "repair" },
      { id: "r8", text: "发生矛盾时，我容易用冷战或逃避处理。", dimension: "repair", reverse: true },
    ],
  },
  {
    id: "selfcare",
    title: "自我关怀与觉察",
    category: "自我觉察",
    tagline: "你怎样对待自己",
    minutes: 3,
    description: "看看你对自己的友善程度、当下觉察、反刍内耗与自我照顾行动。",
    dimensions: [
      dimension("selfKindness", "自我关怀", "犯错或低落时对待自己的方式", "你能像对待朋友一样对待自己，这会让恢复更容易。", "你可能对自己比对外人更苛刻，需要练习更温和的内在语言。", ["写下“如果朋友遇到同样的事，我会怎么说”", "每天对自己说一句不带条件的好话"]),
      dimension("mindfulness", "当下觉察", "注意到当下想法、感受与事实的能力", "你比较能回到当下，也分得清事实和解读。", "你可能经常被想法带走，需要更具体的回到当下的练习。", ["每天做三次 30 秒的呼吸觉察", "给想法加一句“我注意到我在想……”"]),
      dimension("rumination", "反刍内耗", "反复回想和预演担忧的倾向", "你可能花很多时间在回想和担忧上，需要给思考设一个边界。", "你不太会被同一件事反复卷进去，思考比较有收束。", ["给担忧设一个 15 分钟的固定时段", "写下“现在能做的下一步”，然后暂停"], { negative: true }),
      dimension("action", "自我照顾行动", "愿意求助并主动安排恢复的程度", "你会主动为自己做点什么，也愿意开口求助。", "你可能知道该照顾自己，但很难真正排进生活。", ["今天安排一个 10 分钟的恢复动作", "把“我需要帮助”说给一个可信的人"]),
    ],
    questions: [
      { id: "s1", text: "犯错时，我会像对待朋友一样对自己说话。", dimension: "selfKindness" },
      { id: "s2", text: "我对自己比对别人更苛刻。", dimension: "selfKindness", reverse: true },
      { id: "s3", text: "我能注意到自己正在想什么、感受什么。", dimension: "mindfulness" },
      { id: "s4", text: "我经常反复回想已经发生的事，停不下来。", dimension: "rumination" },
      { id: "s5", text: "我会为还没发生的事反复担忧。", dimension: "rumination" },
      { id: "s6", text: "当我需要帮助时，我愿意开口。", dimension: "action" },
      { id: "s7", text: "我会主动安排让自己恢复的活动。", dimension: "action" },
      { id: "s8", text: "我能区分“事实”和“我对事实的解读”。", dimension: "mindfulness" },
    ],
  },  {
    id: "social_battery",
    title: "社交电量还剩几格",
    category: "性格",
    tagline: "你是充电型还是耗电型",
    minutes: 2,
    description: "看看你在人群里的电量变化、独处恢复方式和社交边界。",
    dimensions: [
      dimension("social", "社交充电", "和人互动时获得能量的程度", "人群和对话容易点亮你，你常常在交流里找到感觉。", "独处更能让你恢复，长时间社交会明显耗电。", ["给社交安排留出恢复时间", "在聚会中给自己一个可以退出的角落"]),
      dimension("solitude", "独处恢复", "一个人待着时恢复能量的能力", "你很会和自己相处，独处不是孤单，而是充电。", "你可能不太习惯独处，安静下来反而会不安。", ["每天留 10 分钟不输入任何信息", "把独处变成一件有仪式感的小事"]),
      dimension("socialBoundary", "社交边界", "在社交中保留自己节奏的能力", "你能在热闹里保留自己的节奏，不太容易被裹挟。", "你可能很难中途退出或拒绝邀请，容易把自己耗空。", ["提前设一个离场时间", "练习一句“我今天先到这里”"]),
    ],
    questions: [
      { id: "sb1", text: "和一群人聊完天，我通常觉得被点亮了。", dimension: "social" },
      { id: "sb2", text: "认识新朋友让我兴奋，而不是先感到压力。", dimension: "social" },
      { id: "sb3", text: "一个人待着的时候，我通常能慢慢恢复。", dimension: "solitude" },
      { id: "sb4", text: "长时间没有独处，我会明显烦躁。", dimension: "solitude" },
      { id: "sb5", text: "我能在聚会中途离开，而不觉得抱歉。", dimension: "socialBoundary" },
      { id: "sb6", text: "别人临时加约时，我会先看自己的电量再答应。", dimension: "socialBoundary" },
    ],
  },
  {
    id: "decision_style",
    title: "你的决策脑回路",
    category: "性格",
    tagline: "做决定时，谁在替你拍板",
    minutes: 3,
    description: "看看你更依赖直觉、分析、行动还是谨慎，以及它们各自的代价。",
    dimensions: [
      dimension("intuition", "直觉型", "快速凭感觉做判断的倾向", "你能很快捕捉到不对劲或对劲，直觉是你的重要雷达。", "你可能更依赖具体信息，不太相信第一感觉。", ["重要决定前先记下第一直觉", "再用事实核对一次"]),
      dimension("analysis", "分析型", "收集信息、比较利弊的倾向", "你习惯把信息和变量摆清楚，决定更有依据。", "你可能更容易凭经验快速行动，不太耐烦做长分析。", ["给分析设一个截止时间", "只保留三个最关键变量"]),
      dimension("action", "行动型", "先做再说的倾向", "你倾向于在行动中校准，不容易被犹豫困住。", "你可能更愿意想清楚再动，行动前需要更多确定感。", ["把决定拆成一次小实验", "允许自己在过程中调整"]),
      dimension("caution", "谨慎型", "评估风险、避免后悔的倾向", "你会认真看风险，决定后不容易反复。", "你可能更容易先冲再补，记得给风险留一点位置。", ["列出最坏情况和应对", "给不可逆决定留一晚"]),
    ],
    questions: [
      { id: "ds1", text: "我经常在几秒内就知道自己想不想做。", dimension: "intuition" },
      { id: "ds2", text: "做决定时，身体的反应比道理更早告诉我答案。", dimension: "intuition" },
      { id: "ds3", text: "我会把选项列出来，逐条比较利弊。", dimension: "analysis" },
      { id: "ds4", text: "信息不够时，我会先补资料再决定。", dimension: "analysis" },
      { id: "ds5", text: "与其一直想，不如先做起来再看。", dimension: "action" },
      { id: "ds6", text: "拖太久会让我更焦虑，我宁愿先迈一步。", dimension: "action" },
      { id: "ds7", text: "我会反复想“如果选错了怎么办”。", dimension: "caution" },
      { id: "ds8", text: "不可逆的决定，我通常需要很久才能拍板。", dimension: "caution" },
    ],
  },
  {
    id: "attachment_style",
    title: "关系里的依恋雷达",
    category: "情感",
    tagline: "靠近时，你最怕什么",
    minutes: 3,
    description: "看看你在亲密关系里更常出现安全、焦虑还是回避的反应；不是依恋类型诊断。",
    dimensions: [
      dimension("secure", "安全连接", "在关系里感到被接住的能力", "你比较能相信关系，也能在靠近和独处之间找到平衡。", "关系里的不确定容易放大你的担心，需要更多可确认的信号。", ["把担心说成需要，而不是试探", "和对方约定稳定的沟通节奏"]),
      dimension("anxious", "焦虑靠近", "担心被忽略、反复确认的倾向", "你很在意连接，容易在对方回应变慢时不安。", "你不太容易被回复速度牵动，能给对方空间。", ["焦虑时先区分事实和猜测", "直接说“我需要一个确认”"]),
      dimension("avoidant", "回避保护", "用拉开距离保护自己的倾向", "你习惯自己消化，靠近太快时会想退一步。", "你比较能接受亲密，不太需要用距离保护自己。", ["把“我想静一静”说清楚，而不是消失", "练习小剂量地暴露真实感受"]),
    ],
    questions: [
      { id: "as1", text: "在亲近关系里，我大多时候能感到安全。", dimension: "secure" },
      { id: "as2", text: "我相信对方会在需要时回应我。", dimension: "secure" },
      { id: "as3", text: "对方回复慢了，我会很快担心关系出问题。", dimension: "anxious" },
      { id: "as4", text: "我需要反复确认对方还在不在乎我。", dimension: "anxious" },
      { id: "as5", text: "关系太近时，我会下意识想拉开一点距离。", dimension: "avoidant" },
      { id: "as6", text: "比起说出来，我更习惯自己消化情绪。", dimension: "avoidant" },
      { id: "as7", text: "冲突后，我愿意主动修复，也能听对方说。", dimension: "secure" },
      { id: "as8", text: "我害怕表达不满，因为担心对方离开。", dimension: "anxious" },
    ],
  },
  {
    id: "stress_response",
    title: "压力来了你往哪躲",
    category: "情感",
    tagline: "战斗、逃跑、冻结还是讨好",
    minutes: 3,
    description: "看看压力下你最常用的保护方式；它们曾经保护过你，也可以被重新选择。",
    dimensions: [
      dimension("fight", "战斗", "压力下正面硬刚的倾向", "压力容易把你推向对抗和解决问题，行动力强，也容易紧绷。", "你在压力下不太会正面冲突，更倾向先避开或消化。", ["冲突前先降速 20 分钟", "把“赢”换成“把事情说清”"]),
      dimension("flight", "逃跑", "压力下抽离、转移注意力的倾向", "你会先离开压力源或让自己忙起来，这能短期止痛。", "你比较能在压力现场待住，不太需要马上逃开。", ["离开前告诉自己“我什么时候回来”", "把逃避改成有期限的暂停"]),
      dimension("freeze", "冻结", "压力下僵住、无法行动的倾向", "压力大时你可能脑子空白、动不了，需要外部的小支点。", "你在压力下通常还能行动，不太容易完全僵住。", ["先做一个身体动作，比如站起来喝水", "把任务缩小到 1 分钟能做的版本"]),
      dimension("fawn", "讨好", "压力下优先安抚他人的倾向", "你会先照顾别人的情绪来换安全感，容易忽略自己。", "你在压力下比较能守住自己的立场，不轻易讨好。", ["先问自己“我愿意吗”", "把“都行”换成具体选择"]),
    ],
    questions: [
      { id: "sr1", text: "压力大时，我会立刻想解决问题或正面回应。", dimension: "fight" },
      { id: "sr2", text: "被逼急时，我的语气会变得很硬。", dimension: "fight" },
      { id: "sr3", text: "压力上来时，我会想离开现场或找点别的事做。", dimension: "flight" },
      { id: "sr4", text: "我会用忙碌、刷手机或睡觉来躲开压力。", dimension: "flight" },
      { id: "sr5", text: "压力太大时，我反而会脑子空白、什么都做不了。", dimension: "freeze" },
      { id: "sr6", text: "重要的事拖到最后一刻，我更容易僵住。", dimension: "freeze" },
      { id: "sr7", text: "冲突里，我会先安抚对方，哪怕自己不舒服。", dimension: "fawn" },
      { id: "sr8", text: "我很难在压力下说出自己的不同意见。", dimension: "fawn" },
    ],
  },
  {
    id: "work_motivation",
    title: "工作动力来自哪里",
    category: "工作",
    tagline: "什么真正推着你往前走",
    minutes: 3,
    description: "看看成就、安全、自由和关系，哪一种是你的主要燃料；不是职业测评。",
    dimensions: [
      dimension("achievement", "成就驱动", "被目标和成果推动的程度", "完成难题、看到成果会明显推着你往前走。", "你不太靠成就感驱动，更在意其他回报或节奏。", ["把大目标拆成可验收的小结果", "每周记录一次“我做成了什么”"]),
      dimension("security", "安全驱动", "被稳定和保障推动的程度", "稳定的收入、清晰的规则能让你安心投入。", "你更能承受不确定，不太需要一切先确定。", ["给变化留出缓冲计划", "把最坏情况写出来，降低未知感"]),
      dimension("freedom", "自由驱动", "被自主权和空间推动的程度", "你需要在工作里有选择权和呼吸空间。", "你比较能适应规则和安排，不太强调自主。", ["争取一个可以自主决定的小范围", "把“被安排”改写成“我选择”"]),
      dimension("belonging", "关系驱动", "被团队和连接推动的程度", "和谁一起工作、是否被理解，会明显影响你的投入。", "你更能独立工作，关系不是主要动力来源。", ["主动找一个可以互相支持的同事", "把协作期待说清楚"]),
    ],
    questions: [
      { id: "wm1", text: "完成一个有难度的任务，会让我很有动力。", dimension: "achievement" },
      { id: "wm2", text: "看到自己的成果被认可，我会更愿意投入。", dimension: "achievement" },
      { id: "wm3", text: "稳定的收入和可预期的节奏对我很重要。", dimension: "security" },
      { id: "wm4", text: "规则和流程清楚，我反而更能安心工作。", dimension: "security" },
      { id: "wm5", text: "我需要对自己的工作方式有决定权。", dimension: "freedom" },
      { id: "wm6", text: "被过度管理会迅速消耗我的动力。", dimension: "freedom" },
      { id: "wm7", text: "和喜欢的人一起工作，比做什么更重要。", dimension: "belonging" },
      { id: "wm8", text: "被团队理解和接纳，会让我更愿意留下来。", dimension: "belonging" },
    ],
  },
  {
    id: "team_role",
    title: "团队里的你像谁",
    category: "工作",
    tagline: "推动者、协调者、思考者还是执行者",
    minutes: 2,
    description: "看看你在团队里自然承担的角色，以及如何和别人互补。",
    dimensions: [
      dimension("driver", "推动者", "推动进度和做决定的倾向", "你容易成为把事情往前推的人，节奏感强。", "你不太喜欢主导节奏，更愿意配合或观察。", ["推动前先确认大家真的同意", "把“快点”换成“卡在哪”"]),
      dimension("harmonizer", "协调者", "照顾关系和气氛的倾向", "你会自然关注团队气氛和每个人的感受。", "你更关注事情本身，不太花力气维护气氛。", ["协调时也把自己的需要算进去", "允许冲突存在，不必马上和稀泥"]),
      dimension("thinker", "思考者", "分析问题和提供方案的倾向", "你习惯先想清楚结构和风险，是团队里的脑子。", "你更愿意边做边想，不太依赖事先分析。", ["把分析变成可执行的建议", "给讨论设一个收束时间"]),
      dimension("doer", "执行者", "把想法落成行动的倾向", "你擅长把事情做完，是团队里的稳定输出。", "你可能更享受想和说，执行需要额外结构。", ["接任务前确认优先级", "把大任务拆成今天能完成的一步"]),
    ],
    questions: [
      { id: "tr1", text: "团队停滞时，我通常会跳出来推动下一步。", dimension: "driver" },
      { id: "tr2", text: "我喜欢拍板，也愿意为决定负责。", dimension: "driver" },
      { id: "tr3", text: "我会注意谁被忽略了，并试着把大家拉回来。", dimension: "harmonizer" },
      { id: "tr4", text: "团队气氛不对时，我很难装作没看见。", dimension: "harmonizer" },
      { id: "tr5", text: "我习惯先把问题和方案想清楚再开口。", dimension: "thinker" },
      { id: "tr6", text: "别人讨论很久没结论时，我会开始拆解关键变量。", dimension: "thinker" },
      { id: "tr7", text: "比起讨论，我更愿意直接把事情做完。", dimension: "doer" },
      { id: "tr8", text: "我喜欢清晰的待办清单和完成感。", dimension: "doer" },
    ],
  },
  {
    id: "boundary_sense",
    title: "你的边界感有多稳",
    category: "自我觉察",
    tagline: "拒绝、表达和空间",
    minutes: 2,
    description: "看看你在关系和工作里，能不能守住自己的时间、精力和选择。",
    dimensions: [
      dimension("refuse", "拒绝能力", "在不舒服时说不的能力", "你比较能拒绝，不需要用很长解释换取允许。", "你可能很难拒绝，常常先答应再后悔。", ["答应前先停三秒", "练习一句简短的“这次不方便”"]),
      dimension("express", "表达需要", "把需要和不满说清楚的能力", "你能比较直接地表达需要，不必等对方猜。", "你可能习惯压下需要，等别人自己发现。", ["用“我希望__”代替“你怎么不__”", "一次只说一个最重要的需要"]),
      dimension("space", "保留空间", "为自己留时间与心理空间的能力", "你知道自己需要多少空间，也能把它安排出来。", "你可能很容易被别人的节奏占满，自己的空间总排最后。", ["在日程里先占一块自己的时间", "把“随叫随到”改成“我稍后回复”"]),
    ],
    questions: [
      { id: "bs1", text: "不愿意的事，我通常能直接说不。", dimension: "refuse" },
      { id: "bs2", text: "拒绝别人后，我不会反复自责很久。", dimension: "refuse" },
      { id: "bs3", text: "我能直接说出自己的需要，而不是等对方猜。", dimension: "express" },
      { id: "bs4", text: "不满的时候，我能把具体事情说清楚。", dimension: "express" },
      { id: "bs5", text: "我会主动为自己留出独处或休息的时间。", dimension: "space" },
      { id: "bs6", text: "别人临时占用我的时间时，我会先看自己的安排。", dimension: "space" },
    ],
  },
  {
    id: "rumination_index",
    title: "内耗电量检测",
    category: "自我觉察",
    tagline: "你的脑子有多少电耗在反复想",
    minutes: 2,
    description: "看看反刍、担忧和行动力之间的拉扯；结果只用于观察，不是诊断。",
    dimensions: [
      dimension("rumination", "反刍", "反复回想过去事件的倾向", "你可能花很多时间回放已经发生的事，需要给思考设一个边界。", "你不太会被同一件事反复卷进去，思考比较有收束。", ["给担忧设一个固定时段", "写下“现在能做的下一步”"], { negative: true }),
      dimension("worry", "预演担忧", "反复担心未来、提前消耗的倾向", "你会提前预演很多可能，准备充分，也容易累。", "你比较能待在当时，不太被未来的假设拖走。", ["把担忧分成可控/不可控两栏", "只对可控项做一个小准备"], { negative: true }),
      dimension("action", "行动力", "把注意力转回行动的能力", "你能把焦虑转成下一步，比较容易从内耗里出来。", "你可能知道该做什么，但很难启动；需要更小的动作。", ["把任务缩小到 1 分钟版本", "先做一个不需要动脑的动作"]),
    ],
    questions: [
      { id: "ri1", text: "我经常反复回想已经发生的事，停不下来。", dimension: "rumination" },
      { id: "ri2", text: "一件小事可以在脑子里回放很久。", dimension: "rumination" },
      { id: "ri3", text: "我会为还没发生的事反复担忧。", dimension: "worry" },
      { id: "ri4", text: "做决定前，我会把坏结果预演很多遍。", dimension: "worry" },
      { id: "ri5", text: "内耗时，我能把注意力拉回一个具体动作。", dimension: "action" },
      { id: "ri6", text: "比起继续想，我更愿意先做一点再说。", dimension: "action" },
    ],
  },
  // 趣味原创 · 非标准化答案：组合选择题，每个选项对应一段性格解读。
  {
    id: "island_survival",
    title: "荒岛求生——你的隐藏性格",
    category: "趣味",
    tagline: "你会带哪三样东西上荒岛",
    minutes: 2,
    type: "combo",
    description: "从 6 样物品里选 3 样，看出你面对未知时的优先级和隐藏性格。",
    disclaimer: "这是一份趣味自评，不是临床诊断，结果只代表你此刻的偏好。",
    questions: [
      {
        id: "items",
        text: "你独自漂流到一座荒岛，岛上允许你带 5 样东西，但你只能从以下选项中选择 3 样。你会选哪三样？",
        pick: 3,
        options: [
          { id: "knife", label: "一把瑞士军刀", interpretation: "务实派，遇到问题先想解决方案，朋友眼中“靠谱担当”。", emoji: "🔪" },
          { id: "notebook", label: "一本空白笔记本和笔", interpretation: "内心戏丰富，独处能力极强，可能需要《荒野作家》这个头衔。", emoji: "📓" },
          { id: "lighter", label: "一个打火机", interpretation: "生存本能强，但可能有点“控制欲”——毕竟火种=权力。", emoji: "🔥" },
          { id: "mirror", label: "一面镜子", interpretation: "自恋指数偏高（划掉），其实是注重自我形象和反思的人。", emoji: "🪞" },
          { id: "noodles", label: "一箱泡面", interpretation: "诚实面对欲望，人生信条是“先吃饱再说”。", emoji: "🍜" },
          { id: "parrot", label: "一只会说话的鹦鹉", interpretation: "社交需求极高，宁可饿着也要有人聊天，孤独恐惧症晚期。", emoji: "🦜" },
        ],
      },
    ],
    combos: [
      {
        ids: ["knife", "lighter", "noodles"],
        title: "硬核生存组",
        note: "你选的全是“先活下去”的配置，说明你面对危机时 priorities 非常清晰：先生存，再谈别的。",
      },
      {
        ids: ["notebook", "mirror", "parrot"],
        title: "精神富养组",
        note: "你选了记录、反思和陪伴，说明比起单纯活下来，你更在意“这段日子怎么过才有意义”。",
      },
    ],
  },
  {
    id: "weekend_rain",
    title: "下雨的周末你会怎么过",
    category: "趣味",
    tagline: "你的恢复方式暴露了你的性格",
    minutes: 2,
    type: "combo",
    description: "一个突然下雨、没有任何计划的周末，你会选哪三件事填满它？",
    disclaimer: "这是一份趣味自评，不是临床诊断，结果只代表你此刻的偏好。",
    questions: [
      {
        id: "activities",
        text: "周六早上醒来发现外面在下雨，而且你今天没有任何计划。下面 6 件事里，你会选哪 3 件来度过这一天？",
        pick: 3,
        options: [
          { id: "movie", label: "窝在沙发看一部收藏很久的电影", interpretation: "你需要情绪价值和沉浸式体验，浪漫或剧情片最能给你充电。", emoji: "🎬" },
          { id: "cook", label: "认真做一顿饭或烤点什么", interpretation: "你把照顾自己和创造具体成果当成恢复，动手过程本身就能治愈你。", emoji: "🍳" },
          { id: "clean", label: "趁下雨整理房间、换洗床单", interpretation: "你需要对环境有掌控感，干净和秩序是你恢复的第一步。", emoji: "🧹" },
          { id: "read", label: "翻开一本买了很久的书", interpretation: "你靠输入和思考恢复，独处阅读是你最舒服的充电方式。", emoji: "📖" },
          { id: "friend", label: "约朋友线上或线下聊聊天", interpretation: "社交是你的恢复来源之一，和朋友在一起比独处更能让你回血。", emoji: "☕" },
          { id: "work", label: "处理一些拖了很久的待办事项", interpretation: "你很难真正停下，把“待办”清掉反而能让你松一口气。", emoji: "✅" },
        ],
      },
    ],
    combos: [],
  },
];

function bandOf(score) {
  if (score >= 67) return "high";
  if (score >= 40) return "mid";
  return "low";
}

function bandLabel(band) {
  return band === "high" ? "偏高" : band === "low" ? "偏低" : "中等";
}

export function listPsychologyTests() {
  return TESTS.map(({ questions, dimensions, ...test }) => ({
    ...test,
    question_count: questions.length,
    dimension_count: Array.isArray(dimensions) ? dimensions.length : 0,
  }));
}

export function getPsychologyTest(id) {
  const test = TESTS.find((item) => item.id === id);
  if (!test) return null;
  return {
    ...test,
    scale: test.type === "combo" ? undefined : SCALE,
    disclaimer: test.disclaimer || DISCLAIMER,
  };
}

function scoreScaleTest(test, answers) {
  const buckets = new Map(test.dimensions.map((item) => [item.key, []]));
  for (const question of test.questions) {
    const value = Number(answers[question.id]);
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      throw new Error("还有题目没有完成");
    }
    const scored = question.reverse ? 6 - value : value;
    buckets.get(question.dimension)?.push(scored);
  }
  const dimensions = test.dimensions.map((item) => {
    const values = buckets.get(item.key) || [];
    const average = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 3;
    const score = Math.round(((average - 1) / 4) * 100);
    const band = bandOf(score);
    const interpretation = band === "high" ? item.high : band === "low" ? item.low : `在这个维度上你处于中间地带：既不是明显偏向，也不是完全缺失，会随情境和状态变化。`;
    return {
      key: item.key,
      label: item.label,
      description: item.description,
      score,
      band,
      band_label: bandLabel(band),
      interpretation,
      suggestions: Array.isArray(item.suggestions) ? item.suggestions : [],
      negative: Boolean(item.negative),
    };
  });
  const sorted = [...dimensions].sort((a, b) => b.score - a.score);
  const strongest = sorted[0];
  const lowest = sorted[sorted.length - 1];
  const overall = Math.round(dimensions.reduce((sum, item) => sum + item.score, 0) / Math.max(1, dimensions.length));
  const summary = `这份结果里，你的「${strongest.label}」相对突出（${strongest.score} 分），「${lowest.label}」相对较低（${lowest.score} 分）。${strongest.interpretation}${strongest.interpretation === lowest.interpretation ? "" : ` ${lowest.interpretation}`}`;
  return {
    test_id: test.id,
    title: test.title,
    category: test.category,
    type: "scale",
    overall,
    summary,
    dimensions,
    suggestions: [...new Set(dimensions.flatMap((item) => item.suggestions))].slice(0, 6),
    completed_at: new Date().toISOString(),
    disclaimer: test.disclaimer || DISCLAIMER,
  };
}

function scoreComboTest(test, answers) {
  const question = test.questions[0];
  if (!question || !Array.isArray(question.options)) {
    throw new Error("测试内容不完整");
  }
  const selected = answers[question.id];
  if (!Array.isArray(selected) || selected.length !== question.pick) {
    throw new Error("还有题目没有完成");
  }
  const optionMap = new Map(question.options.map((item) => [item.id, item]));
  const selectedOptions = selected.map((id) => {
    const option = optionMap.get(id);
    if (!option) throw new Error("答案格式不正确");
    return option;
  });
  const combo = (test.combos || []).find((item) => item.ids.length === selected.length && item.ids.every((id) => selected.includes(id)));
  const isChoice = test.type === "choice";
  const summary = combo
    ? `${combo.title}：${combo.note}`
    : isChoice
      ? `你选择了「${selectedOptions.map((item) => item.label).join("、")}」。这个选择背后藏着这样的你。`
      : `你选择了 ${selectedOptions.map((item) => item.label).join("、")}。下面是每个选择背后的隐藏性格线索。`;
  const dimensions = selectedOptions.map((item) => ({
    key: item.id,
    label: `${item.emoji} ${item.label}`,
    score: 100,
    band: "high",
    band_label: isChoice ? "你的选择" : "选中",
    interpretation: item.interpretation,
    ...(item.daily_life ? { daily_life: item.daily_life } : {}),
    ...(item.daily_work ? { daily_work: item.daily_work } : {}),
    ...(item.suggestion ? { suggestion: item.suggestion } : {}),
    suggestions: item.suggestion ? [item.suggestion] : [],
  }));
  const suggestions = [...new Set(selectedOptions.map((item) => item.suggestion).filter(Boolean))].slice(0, 4);
  return {
    test_id: test.id,
    title: test.title,
    category: test.category,
    type: test.type || "combo",
    overall: selected.length,
    summary,
    ...(combo
      ? {
          combo: {
            title: combo.title || "",
            note: combo.note || "",
            ...(combo.daily_life ? { daily_life: combo.daily_life } : {}),
            ...(combo.daily_work ? { daily_work: combo.daily_work } : {}),
            ...(combo.suggestion ? { suggestion: combo.suggestion } : {}),
          },
        }
      : {}),
    dimensions,
    suggestions,
    completed_at: new Date().toISOString(),
    disclaimer: test.disclaimer || DISCLAIMER,
  };
}

export function scoreTestDefinition(test, rawAnswers = {}) {
  if (!test || !Array.isArray(test.questions)) {
    throw new Error("测试内容不完整");
  }
  const answers = rawAnswers && typeof rawAnswers === "object" ? rawAnswers : {};
  if (test.type === "combo" || test.type === "choice") {
    return scoreComboTest(test, answers);
  }
  if (!Array.isArray(test.dimensions)) {
    throw new Error("测试内容不完整");
  }
  return scoreScaleTest(test, answers);
}

export function scorePsychologyTest(id, rawAnswers = {}) {
  const test = getPsychologyTest(id);
  if (!test) throw new Error("测试不存在");
  return scoreTestDefinition(test, rawAnswers);
}

export {
  TESTS as PSYCHOLOGY_TESTS,
  DISCLAIMER as PSYCHOLOGY_TEST_DISCLAIMER,
  SCALE as PSYCHOLOGY_TEST_SCALE,
};
