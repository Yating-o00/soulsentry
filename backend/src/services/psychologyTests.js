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
    dimension_count: dimensions.length,
  }));
}

export function getPsychologyTest(id) {
  const test = TESTS.find((item) => item.id === id);
  if (!test) return null;
  return {
    ...test,
    scale: SCALE,
    disclaimer: DISCLAIMER,
  };
}

export function scorePsychologyTest(id, rawAnswers = {}) {
  const test = getPsychologyTest(id);
  if (!test) throw new Error("测试不存在");
  const answers = rawAnswers && typeof rawAnswers === "object" ? rawAnswers : {};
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
      suggestions: item.suggestions,
      negative: Boolean(item.negative),
    };
  });
  const sorted = [...dimensions].sort((a, b) => b.score - a.score);
  const strongest = sorted[0];
  const lowest = sorted[sorted.length - 1];
  const overall = Math.round(dimensions.reduce((sum, item) => sum + item.score, 0) / Math.max(1, dimensions.length));
  const summary = `这份结果里，你的「${strongest.label}」相对突出（${strongest.score} 分），「${lowest.label}」相对较低（${lowest.score} 分）。${strongest.interpretation} ${lowest.interpretation}`;
  return {
    test_id: test.id,
    title: test.title,
    category: test.category,
    overall,
    summary,
    dimensions,
    suggestions: [...new Set(dimensions.flatMap((item) => item.suggestions))].slice(0, 6),
    completed_at: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

export { TESTS as PSYCHOLOGY_TESTS, DISCLAIMER as PSYCHOLOGY_TEST_DISCLAIMER };
