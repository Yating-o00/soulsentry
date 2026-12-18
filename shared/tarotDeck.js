// 心栈 · 秘境塔罗：完整 78 张韦特体系牌组（22 张大阿尔克那 + 56 张小阿尔克那）、牌阵与牌库。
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
  horseshoe: [
    { name: '过去', description: '形成当前问题的经验与背景' },
    { name: '现在', description: '此刻正在发生的核心状况' },
    { name: '隐藏影响', description: '尚未被看见的因素或情绪' },
    { name: '内在态度', description: '你带着什么心态面对它' },
    { name: '外部环境', description: '他人、资源与客观条件' },
    { name: '建议', description: '此刻更值得尝试的方向' },
    { name: '可能走向', description: '若按当前路径继续的可能发展，并非定论' },
  ],
  week: [
    { name: '第 1 天 · 起步', description: '本周开始时最值得留意的能量' },
    { name: '第 2 天 · 推进', description: '行动与任务推进的提醒' },
    { name: '第 3 天 · 沟通', description: '人际关系与表达上的主题' },
    { name: '第 4 天 · 调整', description: '需要放慢或修正的地方' },
    { name: '第 5 天 · 收束', description: '阶段收尾与成果确认' },
    { name: '第 6 天 · 放松', description: '休息、恢复与生活滋养' },
    { name: '第 7 天 · 复盘', description: '回看这一周并带到下周的经验' },
  ],
  chakra: [
    { name: '海底轮 · 安全感', description: '身体、现实基础与稳定感' },
    { name: '脐轮 · 情绪与创造', description: '感受流动、愉悦与创造力' },
    { name: '太阳神经丛 · 意志', description: '自信、边界与行动力量' },
    { name: '心轮 · 关系与慈悲', description: '连接、接纳与情感流动' },
    { name: '喉轮 · 表达与真实', description: '说出真实、倾听与边界沟通' },
    { name: '眉心轮 · 洞察与直觉', description: '观察、想象与内在看见' },
    { name: '顶轮 · 意义与连接', description: '方向感、意义与更大的视角' },
  ],
  career: [
    { name: '当前处境', description: '工作或事业此刻的主要状态' },
    { name: '核心优势', description: '你已经具备、可以倚靠的能力' },
    { name: '主要挑战', description: '正在消耗或阻碍你的因素' },
    { name: '可借力资源', description: '人、机会与外部支持' },
    { name: '下一步', description: '近期最值得采取的具体行动' },
  ],
  cross: [
    { name: '核心现状', description: '这件事目前最中心的主题' },
    { name: '主要阻碍', description: '让事情卡住或增加难度的因素' },
    { name: '可借力资源', description: '能够帮助你推进的支持与条件' },
    { name: '行动建议', description: '此刻可以采取的方向' },
    { name: '可能走向', description: '按当前选择发展时的可能趋势' },
  ],
}

export const spreadMeta = [
  { id: 'single', name: '单张指引', count: 1, tagline: '一个问题 · 一个观察镜头', bestFor: '快速聚焦当下主题' },
  { id: 'triple', name: '时间三张', count: 3, tagline: '来处 · 当下 · 可能性', bestFor: '梳理一件事情的发展脉络' },
  { id: 'elements', name: '四元素', count: 4, tagline: '行动 · 感受 · 思考 · 落地', bestFor: '检查内在与现实的平衡' },
  { id: 'relationship', name: '关系镜像', count: 4, tagline: '自己 · 外部 · 互动 · 新选择', bestFor: '观察关系中的双方与循环' },
  { id: 'choice', name: '二选一', count: 5, tagline: '核心价值 · 两条路径的助力与代价', bestFor: '比较方案，而非替你做决定' },
  { id: 'horseshoe', name: '马蹄七张', count: 7, tagline: '过去 · 现在 · 隐藏影响 · 建议', bestFor: '较完整地梳理一件重要事情的来龙去脉' },
  { id: 'week', name: '七日指引', count: 7, tagline: '从起步到复盘的一周节奏', bestFor: '规划接下来一周的行动与恢复' },
  { id: 'chakra', name: '七脉轮自省', count: 7, tagline: '安全感 · 情绪 · 意志 · 表达 · 意义', bestFor: '从身心不同层面检查自己的状态' },
  { id: 'career', name: '事业五张', count: 5, tagline: '处境 · 优势 · 挑战 · 资源 · 下一步', bestFor: '梳理工作方向、瓶颈与可借力资源' },
  { id: 'cross', name: '十字五张', count: 5, tagline: '现状 · 阻碍 · 资源 · 建议 · 走向', bestFor: '聚焦一个具体问题的核心结构' },
]

export const TAROT_SUITS = [
  { id: 'major', label: '大阿尔克那', short: '大牌' },
  { id: 'wands', label: '权杖', short: '权杖', element: '火' },
  { id: 'cups', label: '圣杯', short: '圣杯', element: '水' },
  { id: 'swords', label: '宝剑', short: '宝剑', element: '风' },
  { id: 'pentacles', label: '星币', short: '星币', element: '土' },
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

export const minorArcana = [
  {"id": 22, "numeral": "A", "name": "权杖王牌", "english": "ACE OF WANDS", "symbol": "wand", "essence": "火花", "upright": ["新开始", "热情", "行动"], "reversed": ["延迟", "动力不足", "只想不做"], "uprightText": "一束新的行动之火被点燃：你可能遇到值得尝试的机会，或终于想把一个想法付诸实践。先迈出第一步，热情会在行动里变得更具体。", "reversedText": "想法已经出现，但时机、信心或资源还没聚齐，容易停在计划阶段。先检查是外部条件未到，还是你在等一个永远不会完美的时机。", "prompt": "如果只做最小的一步，你愿意从哪里开始？", "action": "把想法写成一个今天就能启动的 15 分钟动作。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 23, "numeral": "II", "name": "权杖二", "english": "TWO OF WANDS", "symbol": "wand", "essence": "远见", "upright": ["规划", "选择方向", "布局"], "reversed": ["犹豫", "害怕未知", "计划落空"], "uprightText": "你站在安全区向外看，已经拥有选择方向的视野与资源。重要的是选定一条路并把计划落到具体步骤，而不是一直比较地图。", "reversedText": "你可能被未知吓住，或把计划写得太大而迟迟不出发。先缩小目标，确认哪一个条件是你真正需要准备的。", "prompt": "你正在比较的两条路，各自最坏和最好的结果是什么？", "action": "选定一个方向，写下未来七天可验证的小步骤。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 24, "numeral": "III", "name": "权杖三", "english": "THREE OF WANDS", "symbol": "wand", "essence": "拓展", "upright": ["远航", "等待成果", "视野打开"], "reversed": ["延误", "准备不足", "目光受限"], "uprightText": "你已经把船推向更远的水域，早期投入开始显现成效。保持耐心，同时继续观察外部环境，为下一阶段调整航线。", "reversedText": "进展可能比预期慢，或计划忽略了现实阻碍。回头检查准备、合作和时间表，不要把延迟直接理解成失败。", "prompt": "你现在等待的成果，需要你继续投入哪件具体的事？", "action": "检查一次长期计划：保留有效动作，补上遗漏的准备。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 25, "numeral": "IV", "name": "权杖四", "english": "FOUR OF WANDS", "symbol": "wand", "essence": "安顿", "upright": ["庆祝", "稳定", "归属"], "reversed": ["过渡期", "不安定", "庆祝延后"], "uprightText": "一个阶段性的安顿与庆祝正在出现，关系、团队或生活基础给你带来安全感。允许自己确认成果，再继续出发。", "reversedText": "表面可能热闹，内里却还在过渡：家庭、团队或居住环境需要重新整理。先找到让你不安的那一块基础。", "prompt": "最近哪一个具体的成果，值得你停下来确认一下？", "action": "安排一次小型庆祝，或整理一个让人安心的生活角落。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 26, "numeral": "V", "name": "权杖五", "english": "FIVE OF WANDS", "symbol": "wand", "essence": "磨合", "upright": ["竞争", "分歧", "练习场"], "reversed": ["回避冲突", "内耗", "无谓争执"], "uprightText": "不同意见正在碰撞，像一场练习赛。它可能带来摩擦，也能帮助你看见盲点；把竞争变成对事不对人的讨论。", "reversedText": "冲突可能转入地下，变成猜疑或消耗，也可能大家为了表面和平而不说真实想法。需要重新约定讨论规则。", "prompt": "这场分歧里，你真正想守住什么，又愿意让出什么？", "action": "把一次争执改成具体问题：「我们希望共同解决什么？」", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 27, "numeral": "VI", "name": "权杖六", "english": "SIX OF WANDS", "symbol": "wand", "essence": "肯定", "upright": ["认可", "胜利", "自信"], "reversed": ["自我怀疑", "渴望认可", "骄傲失控"], "uprightText": "你的努力被看见，阶段性的胜利带来信心。接受肯定，同时把注意力放在真正让你前进的动作上，而不是每一次掌声。", "reversedText": "你可能还没等到外界认可，或把自我价值绑在别人的评价上。先记录自己真实做成的部分，再决定要不要继续证明。", "prompt": "如果没有人鼓掌，你自己知道这件事做得好的地方是什么？", "action": "写下三项自己已经完成的具体进展。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 28, "numeral": "VII", "name": "权杖七", "english": "SEVEN OF WANDS", "symbol": "wand", "essence": "坚守", "upright": ["立场", "防守", "应对压力"], "reversed": ["疲惫", "感到被围攻", "防线松动"], "uprightText": "你站在需要守住的位置，压力真实存在，但你已经具备应对的经验。分清哪一场仗值得打，集中力量守住最重要的边界。", "reversedText": "你可能已经守得太久，开始怀疑自己是不是格格不入；也可能把过多事情都当成必须防御。先休息，再决定哪些值得坚持。", "prompt": "你正在守的这条线，是原则、恐惧，还是习惯？", "action": "划出今天必须守住的一条边界，其他事先放一放。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 29, "numeral": "VIII", "name": "权杖八", "english": "EIGHT OF WANDS", "symbol": "wand", "essence": "加速", "upright": ["迅速进展", "消息", "一气呵成"], "reversed": ["延迟", "信息错位", "急躁"], "uprightText": "事情正在加速，消息、机会或行动像箭一样集中到来。顺着节奏推进，不必反复犹豫；同时留意方向是否一致。", "reversedText": "进度被打断，或沟通出现延迟与误解。与其催促，不如先确认信息是否对齐，给重要环节留出衔接时间。", "prompt": "如果现在加速，你最需要先对齐的是哪件事？", "action": "把接下来的三件事排出先后顺序，只推进最前面的那件。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 30, "numeral": "IX", "name": "权杖九", "english": "NINE OF WANDS", "symbol": "wand", "essence": "韧性", "upright": ["坚持", "警觉", "经验防线"], "reversed": ["精疲力竭", "过度戒备", "需要休息"], "uprightText": "你受过伤，也积累了经验，所以此刻比想象中更有韧性。保持警觉是好的，但不必把所有可能都当成威胁。", "reversedText": "坚持已经变成消耗，身体或情绪在提醒你该停下来。放下过度的防备，向可信赖的人求助，并不意味着失败。", "prompt": "你现在是在坚持，还是在用坚持掩盖疲惫？", "action": "主动安排一次恢复时间，并告诉一个人你最近的真实状态。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 31, "numeral": "X", "name": "权杖十", "english": "TEN OF WANDS", "symbol": "wand", "essence": "重担", "upright": ["责任过载", "坚持完成", "压力"], "reversed": ["放下负担", "重新分配", "过劳"], "uprightText": "你扛着很多责任，可能因为在意结果或不想让别人失望。检查哪些必须亲自做，哪些可以分担、延后或直接放下。", "reversedText": "你已经接近承载上限，继续硬扛只会让质量和情绪一起下降。现在最适合做的是减法，而不是再给自己加一项任务。", "prompt": "这份重担里，哪一项其实可以还给别人或直接不做？", "action": "从任务清单里挑一件授权或延期，给真正重要的事留空间。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 32, "numeral": "侍", "name": "权杖侍从", "english": "PAGE OF WANDS", "symbol": "wand", "essence": "探索", "upright": ["好奇", "新想法", "勇敢尝试"], "reversed": ["三分钟热度", "拖延", "消息延迟"], "uprightText": "你像刚拿到新玩具的探索者，对世界有真实好奇。别急着证明自己很厉害，先享受尝试和学习的过程。", "reversedText": "热情来得快也去得快，或你担心自己不够好而迟迟不开始。把大想法拆成一个可完成的小实验，会比等待灵感更有效。", "prompt": "最近什么新事物让你眼睛一亮？你愿意先试哪一小步？", "action": "用十分钟做一次小尝试，不要求结果，只观察感受。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 33, "numeral": "骑", "name": "权杖骑士", "english": "KNIGHT OF WANDS", "symbol": "wand", "essence": "冲锋", "upright": ["冒险", "热情", "迅速行动"], "reversed": ["鲁莽", "急躁", "中途变卦"], "uprightText": "你充满行动力和冒险精神，愿意为热爱的事情冲出去。速度是你的优势，记得偶尔回头确认方向和身后的人。", "reversedText": "冲动可能让你忽略风险或他人的节奏，也可能三分钟热度后突然失去兴趣。出发前多做一次现实检查。", "prompt": "这股冲劲最想带你去哪？沿途有什么不能忽略？", "action": "行动前花两分钟确认目标、时间和必要资源。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 34, "numeral": "后", "name": "权杖王后", "english": "QUEEN OF WANDS", "symbol": "wand", "essence": "魅力", "upright": ["自信", "独立", "创造感染"], "reversed": ["自我怀疑", "嫉妒", "能量耗竭"], "uprightText": "你身上有温暖而有感染力的创造能量，既能独立做事，也能鼓舞身边的人。允许自己被看见，同时照顾自己的火焰。", "reversedText": "你可能把自己和别人比较，或因付出太多而失去自信与热情。先把注意力收回到自己的生活与需要。", "prompt": "是什么让你重新相信自己的创造力和魅力？", "action": "做一件只为自己开心的小创作，不向任何人证明。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 35, "numeral": "王", "name": "权杖国王", "english": "KING OF WANDS", "symbol": "wand", "essence": "领导", "upright": ["远见", "领导力", "创业精神"], "reversed": ["专断", "冲动", "控制"], "uprightText": "你有能力把愿景变成行动，擅长整合资源、鼓舞人心并承担领导责任。真正的领导力也包括听见别人和承认限制。", "reversedText": "自信可能滑向专断，或你急于推进而忽略团队节奏。把控制换成清晰的共同目标，会更有力量。", "prompt": "你希望带领的方向是什么？你愿意听谁的不同意见？", "action": "向团队或伙伴清楚说明目标，并邀请一条真实反馈。", "arcana": "minor", "suit": "wands", "suit_label": "权杖", "element": "火"},
  {"id": 36, "numeral": "A", "name": "圣杯王牌", "english": "ACE OF CUPS", "symbol": "cup", "essence": "心泉", "upright": ["新感情", "疗愈", "敞开"], "reversed": ["封闭", "失望", "情绪堵塞"], "uprightText": "一股新的情感流动正在打开：可能是新的关系、和解，或你终于愿意承认自己的感受。让心先被接住，再决定如何表达。", "reversedText": "你可能把心关起来保护自己，或对某人某事失望后不愿再投入。先照顾自己的感受，不必强迫自己马上原谅或相信。", "prompt": "最近什么让你心里稍微软了一点？", "action": "对一位可信赖的人说一句真实感受。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 37, "numeral": "II", "name": "圣杯二", "english": "TWO OF CUPS", "symbol": "cup", "essence": "连接", "upright": ["双向连接", "平等", "亲密"], "reversed": ["失衡", "误解", "单方面付出"], "uprightText": "一段双向的连接正在形成，双方都愿意靠近、倾听与回应。保持平等和坦诚，关系会在互相尊重里变得更深。", "reversedText": "关系中的付出或期待可能失衡，沟通出现了裂缝。先确认彼此是否还站在同一个问题上，而不是急着归咎谁。", "prompt": "这段关系里，你真正需要对方听见的是什么？", "action": "用一句不带指责的话说出需要，并邀请对方回应。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 38, "numeral": "III", "name": "圣杯三", "english": "THREE OF CUPS", "symbol": "cup", "essence": "庆祝", "upright": ["友谊", "社群", "互相支持"], "reversed": ["过度社交", "小圈子", "流言"], "uprightText": "你和朋友、同伴之间的连接带来支持与快乐，适合庆祝、分享或一起完成一件事。让快乐成为关系的养分。", "reversedText": "社交可能变得表面或过多，小圈子里的比较和流言消耗着你。选择真正让你放松的人，也给独处留一点位置。", "prompt": "哪些人让你相处之后更有能量？", "action": "约一位让你放松的朋友见面，不安排任何任务。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 39, "numeral": "IV", "name": "圣杯四", "english": "FOUR OF CUPS", "symbol": "cup", "essence": "停滞", "upright": ["倦怠", "拒绝新机会", "内省"], "reversed": ["重新看见", "接受帮助", "愿意尝试"], "uprightText": "你似乎对眼前的选项提不起兴趣，可能因为疲惫或对现状失望。先分清楚是短暂需要休息，还是已经真的不再想要。", "reversedText": "你开始重新看见被忽略的机会，愿意走出停滞。接受一次邀请或尝试一个小变化，可能带来新的流动。", "prompt": "你现在拒绝的，是机会本身，还是不想再被打扰？", "action": "从今天愿意做的一件小事开始，不做任何评价。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 40, "numeral": "V", "name": "圣杯五", "english": "FIVE OF CUPS", "symbol": "cup", "essence": "失落", "upright": ["遗憾", "专注于失去", "悲伤"], "reversed": ["接受失去", "发现剩余", "修复"], "uprightText": "你可能正在为失去或未达成的期待难过，这是真实且需要被允许的。悲伤之外，也看看还留在手边的资源和支持。", "reversedText": "你正慢慢接受已经发生的事，开始把注意力转向还能修复的部分。允许哀悼，同时不用永远停在原地。", "prompt": "除了已经失去的，你现在还拥有什么可以依靠？", "action": "写下三件仍然在支持你的小事或人。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 41, "numeral": "VI", "name": "圣杯六", "english": "SIX OF CUPS", "symbol": "cup", "essence": "怀旧", "upright": ["童年", "温暖回忆", "纯真"], "reversed": ["困在过去", "过度美化记忆", "旧牵绊"], "uprightText": "旧日的温暖、熟悉的人或童年的记忆正在给你安慰。你可以从中汲取力量，但不必把过去当成唯一的安全来源。", "reversedText": "你可能过度沉浸在过去，或者旧关系正在牵绊当下。看见回忆的美，也看见自己已经长大了多少。", "prompt": "这段回忆真正给过你什么，现在还需要怎样继续照顾自己？", "action": "做一件让小时候的自己感到快乐的小事。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 42, "numeral": "VII", "name": "圣杯七", "english": "SEVEN OF CUPS", "symbol": "cup", "essence": "选择", "upright": ["幻想", "选项过多", "白日梦"], "reversed": ["回到现实", "做出选择", "辨别真假"], "uprightText": "很多可能性在头脑里闪烁，容易让人兴奋，也容易让人迷失。把想象写下来，逐一核对哪些是真正想要且可执行的。", "reversedText": "你开始从幻想回到现实，能够缩小选项。别因为害怕错过而反复比较，选择一条先试试看。", "prompt": "这些想象里，哪一个最值得用现实行动验证一次？", "action": "把脑中的选项写成三条，删掉目前最不真实的一条。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 43, "numeral": "VIII", "name": "圣杯八", "english": "EIGHT OF CUPS", "symbol": "cup", "essence": "转身", "upright": ["离开", "寻找意义", "主动放下"], "reversed": ["犹豫离开", "害怕改变", "继续消耗"], "uprightText": "你意识到某种状态已经无法满足内心，即使它看起来还不错。离开不需要完全否定过去，只是承认自己需要更深的意义。", "reversedText": "你知道该转身，却因为习惯、内疚或害怕未知而停下脚步。先允许自己承认不舍，再决定下一步。", "prompt": "你离开或留下的真正理由，分别是什么？", "action": "写下一件你愿意减少投入的事，把时间留给更重要的人或事。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 44, "numeral": "IX", "name": "圣杯九", "english": "NINE OF CUPS", "symbol": "cup", "essence": "满足", "upright": ["满足", "感恩", "享受当下"], "reversed": ["空泛满足", "过度放纵", "不满足"], "uprightText": "一个愿望正在实现，你也有资格享受此刻的满足与丰盛。记得感谢自己和一路支持你的人，让快乐不只停在表面。", "reversedText": "表面好像什么都有了，内心却仍觉得空；也可能用短暂享受掩盖真正的需要。问问自己真正想要的到底是什么。", "prompt": "现在的满足里，哪一部分是真正滋养你的？", "action": "享受一件已经拥有的东西，并把感谢写下来。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 45, "numeral": "X", "name": "圣杯十", "english": "TEN OF CUPS", "symbol": "cup", "essence": "圆满", "upright": ["家庭和谐", "共同价值", "长期幸福"], "reversed": ["表面和谐", "家庭摩擦", "期待落差"], "uprightText": "关系与生活呈现出一种整体的圆满：你被理解、被接纳，也能和别人共享价值。珍惜这份日常的稳定与温暖。", "reversedText": "外表可能和谐，内里却存在未被说出的摩擦或期待落差。不要为了维持完美画面而忽略真实感受。", "prompt": "你理想中的和谐关系，需要大家真的说出哪些话？", "action": "和家人或伙伴聊一件小事，听听彼此真实的感受。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 46, "numeral": "侍", "name": "圣杯侍从", "english": "PAGE OF CUPS", "symbol": "cup", "essence": "敏感", "upright": ["温柔", "灵感", "情感消息"], "reversed": ["情绪化", "逃避", "敏感过度"], "uprightText": "你有一颗柔软、好奇又富有想象力的心，容易捕捉到微妙情绪和创作灵感。允许自己慢慢表达，不必急着变坚强。", "reversedText": "情绪可能来得突然，让你想逃回自己的壳里；也可能你对自己太敏感。先给感受命名，再决定怎么回应。", "prompt": "此刻最想被听见的情绪是什么？", "action": "用三句话写下现在的情绪和它想告诉你的事。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 47, "numeral": "骑", "name": "圣杯骑士", "english": "KNIGHT OF CUPS", "symbol": "cup", "essence": "浪漫", "upright": ["理想主义", "追随内心", "表达情感"], "reversed": ["情绪不稳", "空头承诺", "逃避现实"], "uprightText": "你愿意听从内心，也擅长用浪漫和想象表达情感。让理想落地成真实行动，会让关系更可信。", "reversedText": "你可能被一时情绪带走，或承诺得太快却难以兑现。先确认自己的稳定度，再向别人靠近。", "prompt": "你想要的理想关系里，哪一部分可以先在现实中练习？", "action": "把一句想说的话变成一个具体行动，而不只停在想象。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 48, "numeral": "后", "name": "圣杯王后", "english": "QUEEN OF CUPS", "symbol": "cup", "essence": "共情", "upright": ["直觉", "情绪涵容", "温柔力量"], "reversed": ["情绪淹没", "过度付出", "界限模糊"], "uprightText": "你有很强的共情力和直觉，能够感受到别人的情绪，也能给出温柔的容纳。记住，照顾别人之前也要先照顾自己的杯子。", "reversedText": "你可能吸收了太多别人的情绪，或通过付出来换取被需要。重新建立边界，不意味着你不够善良。", "prompt": "最近你接住了谁的感受，却忽略了自己的？", "action": "今天拒绝一件超出余量的请求，或先问自己愿不愿意。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 49, "numeral": "王", "name": "圣杯国王", "english": "KING OF CUPS", "symbol": "cup", "essence": "稳重", "upright": ["情绪成熟", "包容", "关系智慧"], "reversed": ["压抑情绪", "情绪操控", "冷漠"], "uprightText": "你能在情绪中保持清醒与包容，是关系里的稳定力量。真正的成熟不是没有波动，而是能诚实面对它。", "reversedText": "你可能习惯压住真实感受，或用理性、照顾来掩盖情绪；也可能用情绪影响别人。找一个安全的方式表达，而不是继续装作没事。", "prompt": "你最近压下了什么情绪，希望别人能理解？", "action": "找一个安静的时间，写下最近一次没有说出口的感受。", "arcana": "minor", "suit": "cups", "suit_label": "圣杯", "element": "水"},
  {"id": 50, "numeral": "A", "name": "宝剑王牌", "english": "ACE OF SWORDS", "symbol": "sword", "essence": "清晰", "upright": ["真相", "清晰", "决断"], "reversed": ["混乱", "误判", "表达受阻"], "uprightText": "一把思维之剑切开迷雾：你获得了新的理解、清晰判断或说真话的机会。用事实和明确表达推进，而不是用锋利伤人。", "reversedText": "思绪可能很乱，或信息还不完整，容易做出误判。先停下结论，列出已知与未知，再寻找一个可以核实的点。", "prompt": "如果你只保留一个最重要的事实，那是什么？", "action": "把问题写成三栏：已知事实、我的推测、还需要确认。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 51, "numeral": "II", "name": "宝剑二", "english": "TWO OF SWORDS", "symbol": "sword", "essence": "权衡", "upright": ["两难", "暂缓决定", "回避冲突"], "reversed": ["打破僵局", "被迫选择", "焦虑上升"], "uprightText": "你正处在两难之间，暂时不去看可能是一种自我保护。但长期回避会让选择更难，先承认两边各自在保护什么。", "reversedText": "僵局正在松动，新的信息或压力让你必须面对选择。焦虑会上升，却也意味着你开始靠近真实答案。", "prompt": "你迟迟不决定，最害怕失去的是什么？", "action": "给这个决定设一个明确期限，并写下期限前要确认的两件事。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 52, "numeral": "III", "name": "宝剑三", "english": "THREE OF SWORDS", "symbol": "sword", "essence": "心痛", "upright": ["伤心", "冲突", "痛苦真相"], "reversed": ["修复", "释放悲伤", "伤口愈合"], "uprightText": "一件令人难过的事实或冲突刺痛了你，悲伤和失望是合理的反应。允许自己感受，不必急着假装没事。", "reversedText": "伤口还在，但你开始能够把它说出来、慢慢释放。修复不是忘记，而是让经历不再持续伤害你。", "prompt": "这件事里，最让你难以接受的真相是什么？", "action": "找一个安全的人或纸笔，把难过完整说出来。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 53, "numeral": "IV", "name": "宝剑四", "english": "FOUR OF SWORDS", "symbol": "sword", "essence": "休整", "upright": ["休息", "暂停", "安静恢复"], "reversed": ["难以休息", "焦虑失眠", "过早复出"], "uprightText": "你需要暂时离开战场，让大脑和身体真正休息。暂停不是落后，而是为了重新恢复清晰与力量。", "reversedText": "你可能停不下来，身体在休息，脑子却还在开会；也可能还没恢复就被迫行动。先保证一小段真正的安静。", "prompt": "你现在最需要的是睡眠、独处，还是有人替你分担一会儿？", "action": "安排二十分钟不处理任何问题的休息，关掉通知。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 54, "numeral": "V", "name": "宝剑五", "english": "FIVE OF SWORDS", "symbol": "sword", "essence": "争胜", "upright": ["冲突", "争胜", "自尊受损"], "reversed": ["和解", "放下争执", "反思代价"], "uprightText": "一场争执里可能有输赢，却没有真正的赢家。你可能赢了道理却伤了关系，值得问一问这场胜利是否值得。", "reversedText": "你开始看见冲突的代价，愿意放下一点面子或转向修复。和解不等于否认自己的立场。", "prompt": "如果关系比胜负更重要，你愿意先放下哪一句指责？", "action": "在下一次争执前先问自己：我想要赢，还是想解决问题？", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 55, "numeral": "VI", "name": "宝剑六", "english": "SIX OF SWORDS", "symbol": "sword", "essence": "过渡", "upright": ["迁移", "离开风暴", "平静前行"], "reversed": ["困在旧问题", "过渡受阻", "需要告别"], "uprightText": "你正在从一段动荡走向更平静的水域，虽然还带着行李和疲惫。允许过渡需要时间，不必要求自己立刻轻松。", "reversedText": "旧问题还在拖住你，或你还没有真正告别。先处理一件让你反复回头的小事，过渡才会继续。", "prompt": "你正在离开什么？又想带着什么前行？", "action": "为一件已经结束的事做一个简单的告别动作。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 56, "numeral": "VII", "name": "宝剑七", "english": "SEVEN OF SWORDS", "symbol": "sword", "essence": "策略", "upright": ["策略", "隐瞒", "谨慎行事"], "reversed": ["真相浮现", "自我欺骗", "愿意坦白"], "uprightText": "这张牌提醒你注意策略与诚实之间的边界：有时候需要保留信息保护自己，但捷径或隐瞒可能带来新的麻烦。", "reversedText": "隐藏的部分正在浮现，无论是对别人还是对自己的自欺。坦白可以从小范围开始，重点是停止继续消耗。", "prompt": "有没有一件你一直回避说清楚的事？", "action": "对一个关键问题说出真实情况，哪怕只先对自己诚实。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 57, "numeral": "VIII", "name": "宝剑八", "english": "EIGHT OF SWORDS", "symbol": "sword", "essence": "自困", "upright": ["自我限制", "焦虑", "感觉被困"], "reversed": ["放松限制", "看见选择", "走出困局"], "uprightText": "你感觉被困住，但很多限制来自恐惧和反复的念头，而非现实中的绝路。先分辨哪些绳索其实可以松开。", "reversedText": "你开始看见还有选择，愿意尝试不同的想法或向人求助。第一步不需要很大，能移动一点就已经在改变。", "prompt": "如果恐惧小一点，你最先会做哪一个被推迟的动作？", "action": "写下你现在的三个限制，并标记哪一个其实可以松一点。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 58, "numeral": "IX", "name": "宝剑九", "english": "NINE OF SWORDS", "symbol": "sword", "essence": "忧思", "upright": ["焦虑", "失眠", "过度担忧"], "reversed": ["焦虑缓解", "愿意求助", "区分想象"], "uprightText": "夜里容易把担忧放大，脑中反复预演最坏的结果。先承认焦虑存在，再把担心从头脑里拿到纸上，分清真问题与想象。", "reversedText": "你开始从焦虑的漩涡里出来，愿意向人求助或重新看待担忧。恢复可能不线性，但已经出现出口。", "prompt": "你现在最害怕发生的事，有多少是已经被验证的事实？", "action": "把担心写下来，圈出一件明天可以实际处理的小事。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 59, "numeral": "X", "name": "宝剑十", "english": "TEN OF SWORDS", "symbol": "sword", "essence": "终局", "upright": ["谷底", "结束", "痛苦到尽头"], "reversed": ["恢复", "接受结束", "重新开始"], "uprightText": "事情似乎走到了最低点，但这也意味着一个阶段真正结束。先照顾自己，不必马上振作；天亮之前允许自己躺着。", "reversedText": "最难的时刻正在过去，你开始重新站起来。把这次经历当作信息而不是判决，慢慢重建日常。", "prompt": "这段经历已经结束了什么？你想保留什么教训？", "action": "今天只做一件照顾自己的小事，不要求立刻重启。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 60, "numeral": "侍", "name": "宝剑侍从", "english": "PAGE OF SWORDS", "symbol": "sword", "essence": "求知", "upright": ["好奇心", "敏锐", "学习观察"], "reversed": ["说话冲动", "信息误读", "思虑过度"], "uprightText": "你对信息和真相充满好奇，善于观察、提问和学习。保持提问的开放，别急着用刚学到的词给别人下结论。", "reversedText": "你可能急于表达或传话，造成误解；也可能想得太多而行动不足。先核实信息，再开口。", "prompt": "你想弄清楚的那件事，下一步最值得问谁？", "action": "提出一个具体问题，并认真听完对方回答。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 61, "numeral": "骑", "name": "宝剑骑士", "english": "KNIGHT OF SWORDS", "symbol": "sword", "essence": "直进", "upright": ["迅速决断", "行动力", "直奔真相"], "reversed": ["鲁莽", "言语伤人", "计划不周"], "uprightText": "你有很强的行动力和思辨速度，愿意直奔问题核心。冲出去之前多确认一次方向，可以让速度变成真正的推进。", "reversedText": "急躁可能让你忽略别人的感受或漏掉关键细节，言语也可能太锋利。慢半拍，反而更容易达到目的。", "prompt": "你想立刻解决的事情，是否还有没问清楚的部分？", "action": "发出一条重要消息前，先放一分钟再读一遍。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 62, "numeral": "后", "name": "宝剑王后", "english": "QUEEN OF SWORDS", "symbol": "sword", "essence": "明断", "upright": ["清晰边界", "理性判断", "独立"], "reversed": ["过度苛刻", "冷嘲", "切断感受"], "uprightText": "你头脑清醒，能分清事实与情绪，也敢于设立边界、说出真实判断。理性之外，允许自己保留温度。", "reversedText": "你可能对自己或别人过于严格，或用冷静掩盖受伤。明确边界不等于关闭感受，软一点不会削弱判断。", "prompt": "这条边界是为了保护什么？能不能说得更清楚而不伤人？", "action": "用平静、具体的话表达一条边界，不做攻击也不做退让。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 63, "numeral": "王", "name": "宝剑国王", "english": "KING OF SWORDS", "symbol": "sword", "essence": "理性", "upright": ["公正判断", "策略", "规则清晰"], "reversed": ["独断", "冷漠", "标准过严"], "uprightText": "你具备成熟的理性、判断力和制定规则的能力，适合处理复杂问题与做长期决策。公平需要事实，也需要听见人的部分。", "reversedText": "你可能过度依赖逻辑，显得冷漠或独断；或者对自己和他人要求太苛刻。给感受留一个位置，不会损害你的清醒。", "prompt": "如果这件事要兼顾原则与人的感受，你会怎么处理？", "action": "做决定前分别写下事实、价值和对人的影响三栏。", "arcana": "minor", "suit": "swords", "suit_label": "宝剑", "element": "风"},
  {"id": 64, "numeral": "A", "name": "星币王牌", "english": "ACE OF PENTACLES", "symbol": "pentacle", "essence": "种子", "upright": ["新机会", "务实", "资源起步"], "reversed": ["延迟", "投入不足", "财务焦虑"], "uprightText": "一颗现实世界的种子正在出现：新的工作、收入、健康习惯或可积累的资源。它需要你亲手把它种进日常，而不是只停留在愿望。", "reversedText": "机会可能稍晚，或你还没准备好投入时间与资源。先检查现实基础，不要因为焦虑而盲目行动。", "prompt": "哪一件现实的小事，能让你脚下的基础更稳？", "action": "为这个新机会做一件具体的准备，比如存下一笔预算或完成第一步。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 65, "numeral": "II", "name": "星币二", "english": "TWO OF PENTACLES", "symbol": "pentacle", "essence": "平衡", "upright": ["灵活", "多任务", "收支平衡"], "reversed": ["失衡", "忙乱", "优先级混乱"], "uprightText": "你正在同时应付多件事，需要像杂耍一样调整时间和精力。保持灵活很厉害，但也要确保重要的东西没有掉在地上。", "reversedText": "事情太多让你失去节奏，可能透支了时间、金钱或注意力。现在更适合简化安排，而不是再加一项。", "prompt": "你目前同时在平衡的几件事里，哪一件其实可以暂时放下？", "action": "列出手头所有事情，只留下今天必须平衡的两件。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 66, "numeral": "III", "name": "星币三", "english": "THREE OF PENTACLES", "symbol": "pentacle", "essence": "协作", "upright": ["团队合作", "专业", "按步建设"], "reversed": ["分工不清", "配合不畅", "质量不足"], "uprightText": "你的能力在合作中被看见，适合和他人一起把计划一步步建成。明确分工、尊重专业，会让成果更扎实。", "reversedText": "团队可能沟通不畅，或你独自硬扛没有求助。先确认目标、分工和标准，再继续推进。", "prompt": "这件事里，你最擅长贡献哪一部分？还需要谁的专业？", "action": "把当前任务的分工与下一步写清楚，发给一起做的人确认。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 67, "numeral": "IV", "name": "星币四", "english": "FOUR OF PENTACLES", "symbol": "pentacle", "essence": "守成", "upright": ["稳定", "储蓄", "守住资源"], "reversed": ["过度控制", "吝啬", "害怕失去"], "uprightText": "你正在努力守住安全感和已有资源，稳定的储备很重要。但注意不要把“抓住”变成对生活和关系的过度控制。", "reversedText": "害怕失去可能让你过度节省、控制或不愿分享；也可能你正在学着适度松手。安全感可以来自弹性，而不只是紧握。", "prompt": "你现在最想守住的资源是什么？为此牺牲了什么？", "action": "检查一次自己的时间或金钱分配，留出一点用于真正重要的体验。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 68, "numeral": "V", "name": "星币五", "english": "FIVE OF PENTACLES", "symbol": "pentacle", "essence": "匮乏", "upright": ["经济压力", "被排除", "需要帮助"], "reversed": ["转机", "接受帮助", "走出困境"], "uprightText": "你可能感到资源紧张、被落下或不被理解，尤其在现实和物质层面。不要独自扛着，支持有时就在你以为够不到的地方。", "reversedText": "困境开始松动，接受帮助或重新连接资源会带来转机。你不需要先证明自己值得，才能被支持。", "prompt": "此刻你最需要哪一种实际帮助？你愿意向谁开口？", "action": "向一个可信赖的人或资源渠道发出一个具体求助。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 69, "numeral": "VI", "name": "星币六", "english": "SIX OF PENTACLES", "symbol": "pentacle", "essence": "流动", "upright": ["给予与接受", "公平", "互助"], "reversed": ["关系失衡", "附带条件", "依赖"], "uprightText": "资源正在流动，你有能力给予，也有资格接受。健康的互助建立在尊重和公平上，而不是谁欠谁。", "reversedText": "给予或接受可能失去平衡：一方总在付出，另一方习惯依赖；或者帮助背后带着条件。把规则说清楚，关系会更轻松。", "prompt": "你现在的付出和接受，大致平衡吗？", "action": "接受一次别人真诚的帮助，或明确一次你能提供的支持边界。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 70, "numeral": "VII", "name": "星币七", "english": "SEVEN OF PENTACLES", "symbol": "pentacle", "essence": "评估", "upright": ["耐心", "等待收获", "调整投入"], "reversed": ["急于求成", "投入失衡", "方向调整"], "uprightText": "你已经投入了一段时间，现在是停下来评估成果的时候。成长需要耐心，也值得根据真实反馈调整方法。", "reversedText": "你可能因为结果不够快而沮丧，或发现自己把精力投在了回报很低的地方。及时调整不是浪费，是保护未来。", "prompt": "过去这段时间的投入，最值得保留的是什么？哪里需要改法？", "action": "复盘一项长期投入：继续、调整或结束其中一项。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 71, "numeral": "VIII", "name": "星币八", "english": "EIGHT OF PENTACLES", "symbol": "pentacle", "essence": "精进", "upright": ["专注", "练习", "技能打磨"], "reversed": ["重复空转", "完美主义", "倦怠"], "uprightText": "你正在通过专注练习打磨一项技能，重复的日常会累积成真正的能力。把注意力放在进步，而不是一次做完美。", "reversedText": "练习可能变成机械重复，或你因完美主义迟迟不肯交付。给练习定一个可完成的标准，然后允许自己先做到。", "prompt": "这项练习里，最小的可完成成果是什么？", "action": "安排一段二十分钟不被打扰的练习时间，只专注一个动作。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 72, "numeral": "IX", "name": "星币九", "english": "NINE OF PENTACLES", "symbol": "pentacle", "essence": "独立", "upright": ["自给自足", "生活品质", "独立丰盛"], "reversed": ["过度依赖", "华而不实", "忽略自己"], "uprightText": "你凭自己的努力积累了资源与生活品质，可以安心享受独立的成果。真正的丰盛也包括照顾好身体和内心。", "reversedText": "你可能用外在的体面掩盖不安，或过度依赖某个人、某份收入。先确认自己真正拥有哪些可迁移的能力。", "prompt": "你现在拥有的哪些资源，是真正让你感到自由的？", "action": "为自己安排一次不依赖他人的安静享受，照顾身体。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 73, "numeral": "X", "name": "星币十", "english": "TEN OF PENTACLES", "symbol": "pentacle", "essence": "传承", "upright": ["家族根基", "长期稳定", "共同财富"], "reversed": ["家庭财务压力", "传承冲突", "根基不稳"], "uprightText": "这组牌关注长期积累、家族连接与共同基础。你现在做的选择可能不只影响自己，也在为未来的稳定打底。", "reversedText": "长期目标可能与家庭、财务或价值观发生冲突。先谈清楚共同目标和实际分配，避免短期压力破坏根基。", "prompt": "你希望为未来留下什么样的基础？谁需要参与这个决定？", "action": "和重要的人讨论一次长期财务或生活安排，先沟通目标。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 74, "numeral": "侍", "name": "星币侍从", "english": "PAGE OF PENTACLES", "symbol": "pentacle", "essence": "学习", "upright": ["务实学习", "新计划", "开始积累"], "reversed": ["拖延", "三分钟热度", "缺乏计划"], "uprightText": "你像刚入门的学徒，愿意脚踏实地学习一项有用的技能。小步积累比一时热情更能带来真实改变。", "reversedText": "想法很多但容易拖延，或缺少清晰的学习计划。先把目标缩小到每天能完成的一步。", "prompt": "你想认真开始学习的那件事，第一步是什么？", "action": "为自己定一个十分钟就能完成的入门练习。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 75, "numeral": "骑", "name": "星币骑士", "english": "KNIGHT OF PENTACLES", "symbol": "pentacle", "essence": "稳健", "upright": ["可靠", "按部就班", "长期承诺"], "reversed": ["僵化", "进展缓慢", "过度保守"], "uprightText": "你做事稳妥、可靠，愿意为长期目标持续投入。保持节奏的同时，记得定期确认方向是否仍然适合自己。", "reversedText": "稳定可能变成过于保守或机械，让进展变得缓慢。检查一下哪些规则还在服务你，哪些只是习惯。", "prompt": "你正在坚持的这件事，下一步最值得调整的是什么？", "action": "固定一个每天可完成的动作，并设一个时间点检查方向。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 76, "numeral": "后", "name": "星币王后", "english": "QUEEN OF PENTACLES", "symbol": "pentacle", "essence": "照料", "upright": ["务实照料", "安全感", "生活管理"], "reversed": ["操劳过度", "忽略自己", "资源焦虑"], "uprightText": "你擅长把生活照顾好，也能为身边的人提供踏实的支持。你的安全感来自具体行动，也值得为自己留一份照料。", "reversedText": "你可能太忙于照顾所有人，把自己的需要排在最后；或对资源不足感到焦虑。先把自己也放进照顾清单。", "prompt": "你最近照顾了谁？谁在照顾你？", "action": "为自己做一件具体的生活照料，比如好好吃一顿饭或整理一个角落。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
  {"id": 77, "numeral": "王", "name": "星币国王", "english": "KING OF PENTACLES", "symbol": "pentacle", "essence": "经营", "upright": ["稳健领导", "资源经营", "长期格局"], "reversed": ["固执", "过度看重物质", "管理僵化"], "uprightText": "你具备经营资源、建立长期稳定局面的能力，适合承担现实层面的责任与决策。稳健不等于停滞，也要为变化留出空间。", "reversedText": "你可能过度关注结果和物质安全，而忽略情感或其他可能性；也可能管理方式过于僵硬。试着听听不同的声音。", "prompt": "在现实与长期目标之间，你现在最需要做哪一个权衡？", "action": "检查一项重要资源，写下接下来一个月的具体安排。", "arcana": "minor", "suit": "pentacles", "suit_label": "星币", "element": "土"},
];

export const tarotDeck = [...majorArcana, ...minorArcana];

export function shuffleDeck() {
  const order = tarotDeck.map((card) => card.id)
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

