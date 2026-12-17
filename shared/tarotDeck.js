// 心栈 · 秘境塔罗：22 张大阿尔克那原型、牌阵与牌库。
// 牌义用于文化学习与自我反思，不是对未来的确定性预测。
export const TAROT_THEMES = ["自我成长", "工作事业", "关系情感", "重要选择"];

export const spreadPositions = {
  single: [{ name: '此刻提示', description: '这件事最值得你看见的象征' }],
  triple: [
    { name: '来处', description: '过去的经验如何影响此刻' },
    { name: '当下', description: '现在正在发挥作用的主题' },
    { name: '可能性', description: '继续行动时值得关注的新视角' },
  ],
  elements: [
    { name: '火 · 行动', description: '我真正想推动或改变什么' },
    { name: '水 · 感受', description: '哪些情绪与需要正在流动' },
    { name: '风 · 思考', description: '哪些判断与信息需要澄清' },
    { name: '土 · 落地', description: '哪些资源与步骤能够支持我' },
  ],
  relationship: [
    { name: '我的状态', description: '我带入这段关系的期待与反应' },
    { name: '对方与外部', description: '对方或外部环境呈现的主题' },
    { name: '互动模式', description: '双方如何相互影响并形成循环' },
    { name: '新的选择', description: '可以尝试的沟通、边界或行动' },
  ],
  choice: [
    { name: '选择核心', description: '两个选项背后真正重要的价值' },
    { name: '路径 A · 助力', description: '选择 A 可能带来的资源与机会' },
    { name: '路径 A · 代价', description: '选择 A 需要看见的成本与限制' },
    { name: '路径 B · 助力', description: '选择 B 可能带来的资源与机会' },
    { name: '路径 B · 代价', description: '选择 B 需要看见的成本与限制' },
  ],
}

export const spreadMeta = [
  { id: 'single', name: '单张指引', count: 1, tagline: '一个问题 · 一个观察镜头', bestFor: '快速聚焦当下主题' },
  { id: 'triple', name: '时间三张', count: 3, tagline: '来处 · 当下 · 可能性', bestFor: '梳理一件事情的发展脉络' },
  { id: 'elements', name: '四元素', count: 4, tagline: '行动 · 感受 · 思考 · 落地', bestFor: '检查内在与现实的平衡' },
  { id: 'relationship', name: '关系镜像', count: 4, tagline: '自己 · 外部 · 互动 · 新选择', bestFor: '观察关系中的双方与循环' },
  { id: 'choice', name: '二选一', count: 5, tagline: '核心价值 · 两条路径的助力与代价', bestFor: '比较方案，而非替你做决定' },
]

export const spreadLabel = (id) => spreadMeta.find((item) => item.id === id)?.name ?? '自定义牌阵'

export const majorArcana = [
  { id: 0, numeral: '0', name: '愚者', english: 'THE FOOL', symbol: 'foot', essence: '启程', upright: ['开始', '好奇', '自由'], reversed: ['迟疑', '冲动', '准备不足'], uprightText: '你正站在一段新经验的入口。未知并不只意味着风险，也意味着尚未被旧经验限制的可能。', reversedText: '想出发又犹豫，或走得太快而没有看清脚下。先区分谨慎与恐惧，也检查是否遗漏了现实条件。', prompt: '如果不必一次证明选择正确，你最想先探索哪一小步？', action: '为想尝试的事设计一次低成本、可退出的体验。' },
  { id: 1, numeral: 'I', name: '魔术师', english: 'THE MAGICIAN', symbol: 'wand', essence: '创造', upright: ['资源', '意志', '表达'], reversed: ['分散', '空想', '能力未用'], uprightText: '你拥有的能力、工具与表达渠道，比此刻意识到的更多。关键不是继续等待，而是把资源组织成一次具体创造。', reversedText: '想法很多，行动却可能分散；也可能你尚未承认自己的能力。先停止堆叠计划，找回一个真正能用的工具。', prompt: '你已经拥有哪些可以立刻动用的资源？', action: '选一个现有工具，完成一个能在今天展示的小成果。' },
  { id: 2, numeral: 'II', name: '女祭司', english: 'THE HIGH PRIESTESS', symbol: 'priestess', essence: '直觉', upright: ['倾听', '潜意识', '静默'], reversed: ['忽略直觉', '猜测', '信息不明'], uprightText: '有些答案尚未形成清晰语言。安静下来，留意身体感受、反复出现的念头，以及那些没有被说出口的信息。', reversedText: '外界意见可能盖过了内在声音，也可能把猜测误认成直觉。给感受空间，同时保留事实核验。', prompt: '在不急着解释的情况下，你的第一反应是什么？', action: '留十分钟不看消息，写下最先浮现的三个词。' },
  { id: 3, numeral: 'III', name: '皇后', english: 'THE EMPRESS', symbol: 'flower', essence: '滋养', upright: ['丰盛', '照料', '生长'], reversed: ['过度付出', '枯竭', '创造受阻'], uprightText: '生长需要的不只是目标，还有照料。允许自己接收美好、休息与支持，让重要的事情在合适的节奏里自然丰盈。', reversedText: '你可能一直在给予，却很少被滋养；也可能对成果过于着急。先照顾土壤，而不是催促花开。', prompt: '此刻，什么才是真正能滋养你的事物？', action: '安排一段不以产出为目标的休息或创作时间。' },
  { id: 4, numeral: 'IV', name: '皇帝', english: 'THE EMPEROR', symbol: 'crown', essence: '秩序', upright: ['边界', '结构', '担当'], reversed: ['僵化', '控制', '责任失衡'], uprightText: '清晰的结构和边界能够提供安全感。适合明确责任、规则与优先级，让混乱的事情重新拥有可依靠的骨架。', reversedText: '规则可能变成了控制，或责任分配已经失衡。坚定不必等于僵硬，秩序也应该服务于真实生活。', prompt: '哪一条边界被建立后，你会更自由？', action: '写下一项明确的责任范围或不可妥协的时间边界。' },
  { id: 5, numeral: 'V', name: '教皇', english: 'THE HIEROPHANT', symbol: 'book', essence: '传承', upright: ['学习', '传统', '指引'], reversed: ['质疑惯例', '教条', '独立判断'], uprightText: '向可靠的体系、老师或经验学习，可以减少独自摸索的成本。传统提供的是起点，而不是必须停留的终点。', reversedText: '某些“应该如此”的规则可能正在限制你。质疑不等于否定一切，而是辨认哪些价值仍然与你相符。', prompt: '你正在遵循的规则，是你认同的，还是只是熟悉的？', action: '向一位可信赖的人请教，同时保留自己的最终判断。' },
  { id: 6, numeral: 'VI', name: '恋人', english: 'THE LOVERS', symbol: 'heart', essence: '契合', upright: ['连接', '选择', '价值一致'], reversed: ['失衡', '犹疑', '价值冲突'], uprightText: '这张牌关注真诚连接，也关注重要选择。关系或合作的稳固，来自双方能否承认并尊重彼此真正重视的东西。', reversedText: '表面的和谐可能掩盖了价值差异。不要为了维持关系而忽略自己的声音，也不必把分歧等同于失败。', prompt: '这段关系或选择，是否与你的核心价值一致？', action: '用一句清楚而不指责的话，表达一个真实需要。' },
  { id: 7, numeral: 'VII', name: '战车', english: 'THE CHARIOT', symbol: 'navigation', essence: '推进', upright: ['方向', '决心', '掌控节奏'], reversed: ['失控', '内耗', '方向不明'], uprightText: '不同力量正在拉扯，但你可以通过明确方向让它们共同前进。真正的推进不是用力到底，而是持续校准。', reversedText: '速度可能超过了方向感，或两股相反愿望正在消耗你。暂停不是退缩，而是重新握住缰绳。', prompt: '你现在是在朝目标前进，还是只在证明自己很忙？', action: '删掉一项不服务于当前主线的任务。' },
  { id: 8, numeral: 'VIII', name: '力量', english: 'STRENGTH', symbol: 'flame', essence: '柔韧', upright: ['勇气', '温柔坚定', '自我调节'], reversed: ['自我怀疑', '压抑', '用力过度'], uprightText: '温柔并不等于退让。你有能力与强烈情绪相处，不必被它吞没，也不必用粗暴方式征服自己。', reversedText: '也许正因为太想表现坚强，你忽略了疲惫和害怕。承认脆弱，反而能让真实力量重新流动。', prompt: '如果不再批评自己，你会怎样陪自己度过这一刻？', action: '在情绪升高时先放慢三次呼吸，再决定是否回应。' },
  { id: 9, numeral: 'IX', name: '隐士', english: 'THE HERMIT', symbol: 'lamp', essence: '内省', upright: ['沉淀', '独立', '内在灯火'], reversed: ['孤立', '封闭', '拒绝帮助'], uprightText: '暂时从喧闹中退一步，有助于辨认真正重要的方向。你不必借别人的声音确认每一次选择。', reversedText: '独处可能已经从恢复变成孤立。答案不全在外面，但也不必全靠一个人承担。', prompt: '你需要的是安静整理，还是一位可信赖的同行者？', action: '独处半小时整理问题，然后决定是否向一个人求助。' },
  { id: 10, numeral: 'X', name: '命运之轮', english: 'WHEEL OF FORTUNE', symbol: 'wheel', essence: '周期', upright: ['变化', '时机', '循环'], reversed: ['停滞', '抗拒变化', '重复模式'], uprightText: '事情正在进入新的阶段。有些条件并不由你控制，但你仍可以选择如何回应变化，以及如何把握出现的窗口。', reversedText: '旧循环可能正在重复。与其等待运气改变，不如观察自己每次都在哪个节点作出了相同反应。', prompt: '这个反复出现的模式，通常在什么时刻开始？', action: '记录下一次循环的触发点，并提前准备一个新回应。' },
  { id: 11, numeral: 'XI', name: '正义', english: 'JUSTICE', symbol: 'scale', essence: '衡量', upright: ['事实', '公平', '因果'], reversed: ['偏差', '回避责任', '标准不一'], uprightText: '回到事实、规则与后果，减少情绪对判断的遮蔽。公平既包括要求别人，也包括诚实看见自己的部分。', reversedText: '判断可能受到立场、信息不对称或双重标准影响。先补齐事实，再讨论谁该承担什么。', prompt: '如果换成旁观者，你会如何描述双方各自的责任？', action: '列出已确认事实、仍属推测和需要补充的信息。' },
  { id: 12, numeral: 'XII', name: '倒吊人', english: 'THE HANGED MAN', symbol: 'pause', essence: '换位', upright: ['暂停', '换位', '自愿等待'], reversed: ['无效牺牲', '僵持', '拖延'], uprightText: '暂时不推进，也可能是主动选择。换一个角度，原本看似僵持的局面可能显出此前忽略的意义。', reversedText: '等待是否仍在创造价值？如果牺牲没有边界、暂停没有目的，就需要重新评估这段僵持。', prompt: '这次暂停是在帮助你理解，还是只在推迟决定？', action: '为等待设一个复评时间，并写下到那时需要回答的问题。' },
  { id: 13, numeral: 'XIII', name: '死神', english: 'DEATH', symbol: 'feather', essence: '转化', upright: ['结束', '蜕变', '告别'], reversed: ['抗拒结束', '滞留', '难以放手'], uprightText: '它象征结束与转化，而非字面灾祸。某个阶段正在完成使命，腾出的空间才有机会容纳新的经验。', reversedText: '你已经感到某种变化不可避免，却仍试图维持原状。放手可以分步骤进行，不必假装毫无不舍。', prompt: '有什么已经结束，只是你还没有正式承认？', action: '完成一个小型告别动作：归档、清理或写下感谢。' },
  { id: 14, numeral: 'XIV', name: '节制', english: 'TEMPERANCE', symbol: 'waves', essence: '调和', upright: ['平衡', '耐心', '整合'], reversed: ['过量', '失衡', '节奏紊乱'], uprightText: '看似矛盾的部分不必互相消灭。通过试验与调整，你可以找到更适合自己的比例、节奏和组合方式。', reversedText: '生活可能在过多与不足之间摆动。无需追求一次完美平衡，先修正最明显的失衡点。', prompt: '哪两个看似冲突的需要，可以被同时照顾一点？', action: '为工作、休息或关系各保留一个不被侵占的小时段。' },
  { id: 15, numeral: 'XV', name: '恶魔', english: 'THE DEVIL', symbol: 'link', essence: '束缚', upright: ['依附', '欲望', '模式'], reversed: ['松绑', '觉察', '脱离依赖'], uprightText: '某些欲望或依附正在影响你的选择。看见链条是改变的开始，它不必带来羞耻，也不意味着你毫无自由。', reversedText: '你已经开始辨认束缚，并有机会逐步松开。改变不必一次性完成，减少一点依赖也是真实进展。', prompt: '你在这件事中最害怕失去的是什么？', action: '找出一个最小依赖点，为它增加一个替代支持。' },
  { id: 16, numeral: 'XVI', name: '高塔', english: 'THE TOWER', symbol: 'tower', essence: '破茧', upright: ['突变', '揭露', '重建'], reversed: ['延迟改变', '内部震动', '回避风险'], uprightText: '旧有结构可能正在松动。它象征突如其来的真相与重建机会，不等于预言灾难；先照顾安全，再分辨什么值得保留。', reversedText: '问题可能尚未外露，但内部已经感知到不稳。与其假装一切如常，不如检查最脆弱的那一块基础。', prompt: '如果不再维持表面稳定，你最需要先保护什么？', action: '为最重要的现实风险准备一个具体备份方案。' },
  { id: 17, numeral: 'XVII', name: '星星', english: 'THE STAR', symbol: 'star', essence: '希望', upright: ['修复', '希望', '真诚'], reversed: ['失望', '断联', '信心不足'], uprightText: '经历消耗之后，重新与自己连接比强撑乐观更重要。希望不是保证结果，而是仍愿意看见值得投入的方向。', reversedText: '你可能暂时难以感到希望，这并不需要被批评。先寻找一丝真实存在、而非强迫自己相信的微光。', prompt: '最近哪一件小事，曾让你感到稍微松一口气？', action: '重复一件曾被验证有效的自我照顾行为。' },
  { id: 18, numeral: 'XVIII', name: '月亮', english: 'THE MOON', symbol: 'moon', essence: '迷雾', upright: ['不确定', '想象', '潜意识'], reversed: ['迷雾渐散', '恐惧释放', '误读'], uprightText: '信息尚不清晰，想象可能填补空白。允许不确定存在，但不要急着把担忧当成事实，也不要强迫自己立刻看清。', reversedText: '部分误解或恐惧可能正在减弱。随着新信息出现，可以重新检查此前那些最坏的推测。', prompt: '你现在知道的、推测的和最害怕的，分别是什么？', action: '把担心写成三栏，并找出一个可以核实的问题。' },
  { id: 19, numeral: 'XIX', name: '太阳', english: 'THE SUN', symbol: 'sun', essence: '明朗', upright: ['活力', '清晰', '喜悦'], reversed: ['快乐受阻', '过度乐观', '能量下降'], uprightText: '清晰和活力正在回到这件事中。允许自己享受被看见、分享成果和单纯快乐，不必为轻松感到愧疚。', reversedText: '光仍在，只是你可能暂时感受不到。检查是否过度消耗，或对快乐设置了太高的允许条件。', prompt: '如果不要求完美，这件事里已经有什么值得庆祝？', action: '与一个信任的人分享一个具体的小进展。' },
  { id: 20, numeral: 'XX', name: '审判', english: 'JUDGEMENT', symbol: 'bell', essence: '召唤', upright: ['觉醒', '复盘', '回应召唤'], reversed: ['自我批判', '回避复盘', '旧评价'], uprightText: '过去经验正在被重新理解。重要的不是审判自己，而是听见真正想回应的方向，并带着经验作出新的选择。', reversedText: '内在批评可能盖过了诚实复盘。不要只问“我哪里不好”，也问“我学到了什么，接下来想怎样不同”。', prompt: '如果不带羞辱地回看过去，你会保留哪条经验？', action: '写下“过去的自己当时已经尽力做到”的一个部分。' },
  { id: 21, numeral: 'XXI', name: '世界', english: 'THE WORLD', symbol: 'globe', essence: '完成', upright: ['完成', '整合', '新周期'], reversed: ['未闭环', '最后一步', '完整性不足'], uprightText: '一个周期正在走向完整。承认自己的投入与成长，把分散的经验整合起来，再决定下一段旅程要带什么。', reversedText: '距离完成可能只差一个不愿面对的收尾，也可能你不断开始，却很少允许自己真正结束。', prompt: '什么仪式或动作，能让你承认这一阶段已经完成？', action: '整理成果、感谢参与者，并正式关闭一个遗留事项。' },
]

export function shuffleDeck() {
  const order = majorArcana.map((card) => card.id)
  for (let index = order.length - 1; index > 0; index -= 1) {
    let value = 0;
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const random = new Uint32Array(1);
      crypto.getRandomValues(random);
      value = random[0];
    } else {
      value = Math.floor(Math.random() * 0xffffffff);
    }
    const swap = value % (index + 1);
    ;[order[index], order[swap]] = [order[swap], order[index]];
  }
  return order
}

