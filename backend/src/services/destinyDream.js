// 解梦：先做确定性的象征与情绪提取，再由解读 Agent 组织成白话。
// 传统梦象只作为文化象征，心理视角只作为自我观察；不做诊断，不把梦当作预言。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import { chinaDate, chinaTime } from "../lib/chinaTime.js";

const DISCLAIMER = "解梦内容把传统梦象与心理学视角当作自我观察的素材，不构成对未来的预测，也不替代睡眠、心理或医疗专业帮助。";

const DREAM_SYMBOLS = [
  {
    key: "water", label: "水", category: "自然",
    keywords: ["水", "河", "海", "湖", "雨", "洪水", "游泳", "溺水", "洗澡", "井"],
    traditional: "传统梦象里，水常与财、情绪流动和生命力联系在一起。清水多被看作心绪较顺，浊水或洪水更多提醒情绪过载，需要给自己留出泄洪的出口。",
    psychological: "水常对应情绪与潜意识。水的清浊、急缓、深浅，可能映射你最近对情绪的控制感和安全感。",
    advice: "回想梦里的水是清是浊、你是靠近还是躲开；它可能对应你最近愿意面对还是想回避的情绪。"
  },
  {
    key: "fire", label: "火", category: "自然",
    keywords: ["火", "火灾", "着火", "烧", "烟", "蜡烛", "爆炸"],
    traditional: "火在传统梦象里常被看作能量、兴旺与表达；火势失控也可能对应口舌、急躁或压力。",
    psychological: "火象征热情、愤怒、欲望与转化。梦里的火是温暖还是危险，往往和你最近被点燃或压住的情绪有关。",
    advice: "先看火是照亮了什么还是烧掉了什么；现实中是否有某件事让你既想投入又有些害怕。"
  },
  {
    key: "falling", label: "坠落", category: "动作",
    keywords: ["坠落", "掉下去", "摔下", "跌落", "悬崖", "失控下坠"],
    traditional: "传统梦象把高处坠落更多看作“失去支撑”或位置变化的担忧，而不是对具体灾祸的预言。",
    psychological: "坠落是常见的压力梦，常与失控感、害怕失败或对支撑系统的不确定有关，也可能只是入睡时的身体抽动。",
    advice: "想想最近有什么让你觉得“脚底不稳”：工作、关系、财务或身体状态，先找出一个可以加固的支点。"
  },
  {
    key: "flying", label: "飞翔", category: "动作",
    keywords: ["飞", "飞翔", "飘起来", "腾空", "翅膀"],
    traditional: "传统梦象里，飞翔常象征志向、自由和离开束缚；飞得稳不稳，也对应掌控感。",
    psychological: "飞翔常与自由、掌控、突破限制有关，也可能出现在压力之后，是心理在给自己寻找出口。",
    advice: "如果梦里飞得轻松，记下那种自由感；如果飞得吃力，看看现实中哪件事让你想挣脱却还没找到方法。"
  },
  {
    key: "chased", label: "被追", category: "动作",
    keywords: ["被追", "追我", "追赶", "逃跑", "躲藏", "逃命"],
    traditional: "传统梦象多把被追看作压力与回避的象征，提醒你有些事情需要正面处理。",
    psychological: "被追常与回避、焦虑和未解决的压力有关。追你的东西不一定是现实中的威胁，也可能是你不想面对的情绪或任务。",
    advice: "问自己：梦里追我的东西像什么？现实中我最近在回避哪件事或哪种感受？"
  },
  {
    key: "teeth", label: "牙齿脱落", category: "身体",
    keywords: ["掉牙", "牙齿", "牙掉", "牙齿脱落", "拔牙"],
    traditional: "传统梦象里，牙齿脱落常与口舌、失去掌控或对家人牵挂有关；它并不是对亲人健康的预言。",
    psychological: "掉牙是常见的焦虑梦，常与形象、表达、控制感或对衰老的担心有关，也可能和磨牙、口腔不适等身体因素有关。",
    advice: "先看最近是否在意外评价、害怕说错话或担心失去掌控；如果牙齿真的不适，优先看牙医。"
  },
  {
    key: "snake", label: "蛇", category: "动物",
    keywords: ["蛇", "蟒蛇", "毒蛇", "蛇咬"],
    traditional: "传统梦象里，蛇常与变化、财、隐藏的力量或隐忧有关；不同情境差异很大，不能只凭蛇判断吉凶。",
    psychological: "蛇常象征本能、恐惧、转化与边界。梦里的蛇是威胁还是安静盘踞，可能对应你对某种力量或关系的感觉。",
    advice: "留意梦里蛇的位置和你的反应：是逃跑、对峙还是观察？它可能对应你最近既被吸引又有点警惕的东西。"
  },
  {
    key: "dog", label: "狗", category: "动物",
    keywords: ["狗", "小狗", "狗叫", "狗咬"],
    traditional: "传统梦象里，狗多与忠诚、朋友、守护和边界有关；被狗咬也可能提示人际边界或口舌。",
    psychological: "狗常象征陪伴、忠诚、信任与防备。梦里的狗亲近还是攻击，可能映射你对关系安全感的感受。",
    advice: "想想最近哪段关系让你感到被支持或被冒犯；边界清楚不一定伤感情。"
  },
  {
    key: "cat", label: "猫", category: "动物",
    keywords: ["猫", "小猫", "猫咪"],
    traditional: "传统梦象里，猫常与灵敏、独立、直觉和家宅有关，不同地区说法差异很大。",
    psychological: "猫常象征独立、直觉、亲密与若即若离。梦里的猫可能对应你对自由和靠近之间的拉扯。",
    advice: "看看梦里猫是亲近还是疏离；现实中你是否也在某段关系里既想靠近又想保留空间。"
  },
  {
    key: "fish", label: "鱼", category: "动物",
    keywords: ["鱼", "钓鱼", "鱼群", "死鱼", "大鱼"],
    traditional: "传统梦象里，鱼常与丰盛、财和潜意识有关；水清鱼活多被看作顺畅，死鱼或浑水则提醒留意状态。",
    psychological: "鱼生活在水中，常象征潜意识里尚未被说清的感受、机会或资源。",
    advice: "记下鱼的状态和水质；它可能对应你最近对某个机会或某段情绪的直觉。"
  },
  {
    key: "dragon", label: "龙", category: "动物",
    keywords: ["龙", "巨龙", "龙飞"],
    traditional: "龙在传统文化里象征力量、抱负、变化与尊贵；梦龙多被看作一种心理激励，而不是身份或命运的证明。",
    psychological: "龙常象征抱负、力量与整合后的自我，也可能对应你想成为更有掌控感的人。",
    advice: "把龙的出现当作一个提问：你最近想把哪部分力量拿回来？先落成一个小动作。"
  },
  {
    key: "bird", label: "鸟", category: "动物",
    keywords: ["鸟", "飞鸟", "鸟叫", "笼中鸟", "鸟飞走"],
    traditional: "传统梦象里，鸟常与自由、消息、远行和心愿有关；笼中鸟也可能提示被束缚感。",
    psychological: "鸟常象征自由、灵感、消息与视角。鸟是飞翔还是被困，可能对应你最近对自由度的感受。",
    advice: "如果梦见鸟飞走，看看最近是否有想抓住却抓不住的事；如果是笼中鸟，先找一个可以松动的边界。"
  },
  {
    key: "house", label: "房屋", category: "场所",
    keywords: ["房子", "家", "房间", "屋子", "老宅", "新房", "搬家"],
    traditional: "传统梦象里，房屋常与家宅、根基和自身状态有关；不同房间可能对应不同生活领域。",
    psychological: "房屋常被看作自我的象征：房间、门窗、地下室和屋顶，可能对应你内在不同层面的状态。",
    advice: "回想梦里最在意的房间或角落；它可能对应你最近最需要整理的生活领域。"
  },
  {
    key: "door", label: "门", category: "场所",
    keywords: ["门", "开门", "关门", "锁门", "门打不开", "钥匙"],
    traditional: "传统梦象里，门常与机会、边界和进入新阶段有关；门开或门关，提示的是选择而不是定论。",
    psychological: "门象征机会、边界与过渡。能不能打开、敢不敢进去，常对应你对变化的态度。",
    advice: "问自己：梦里那扇门后面是什么？现实中是否有某个选择让你停在门口。"
  },
  {
    key: "road", label: "道路与迷路", category: "场所",
    keywords: ["路", "迷路", "找不到路", "岔路", "公路", "小路", "走丢"],
    traditional: "传统梦象里，道路常与人生方向和进程有关；迷路多被看作阶段性不确定，而不是坏事。",
    psychological: "路和迷路常对应方向感、选择与掌控感。梦里的路况可能映射你对当前路径的信心。",
    advice: "先不用逼自己找到唯一正确的路；写下一个最近能确认方向的小决定。"
  },
  {
    key: "mountain", label: "山", category: "自然",
    keywords: ["山", "爬山", "登山", "山顶", "悬崖", "山洞"],
    traditional: "传统梦象里，山常与阻碍、目标、靠山和稳定有关；登山的过程比山顶更重要。",
    psychological: "山常象征挑战、目标与支撑。爬山吃力或站在山顶，可能对应你对压力和成就的感受。",
    advice: "看看梦里你是在山脚、半山腰还是山顶；现实中那件事现在需要的是继续爬，还是先补给。"
  },
  {
    key: "rain", label: "雨", category: "自然",
    keywords: ["下雨", "雨", "暴雨", "淋雨", "雨伞"],
    traditional: "传统梦象里，雨常与滋润、情绪释放和清洗有关；暴雨也可能对应情绪积压。",
    psychological: "雨常与情绪释放、悲伤或洗涤有关。淋雨、避雨、雨停，可能对应你最近处理情绪的方式。",
    advice: "如果梦里一直在躲雨，看看现实中是否也在回避某种感受；如果雨停了，给自己一个释放后的缓冲。"
  },
  {
    key: "snow", label: "雪", category: "自然",
    keywords: ["雪", "下雪", "大雪", "雪地", "结冰"],
    traditional: "传统梦象里，雪常与安静、覆盖、纯洁和暂时的停顿有关；也可能提示寒冷与隔离感。",
    psychological: "雪常象征安静、掩盖、停滞或纯净。雪景让你舒服还是发冷，往往对应你对近期节奏的感受。",
    advice: "想想梦里雪是风景还是阻碍；现实中是否需要给自己一段安静期，或需要打破某种冷处理。"
  },
  {
    key: "storm", label: "风暴与地震", category: "自然",
    keywords: ["风暴", "台风", "地震", "龙卷风", "打雷", "闪电", "海啸"],
    traditional: "传统梦象里，风暴和地震多与剧烈变化、动荡和重整有关；它们描述的是变化感，不是灾祸预言。",
    psychological: "这类梦常出现在压力、冲突或生活变动期，是大脑在整理失控感与不确定性。",
    advice: "先列出最近最让你不安的一件现实问题，把能控制的部分写成下一步，而不是被整个风暴卷着走。"
  },
  {
    key: "sunmoon", label: "日月星", category: "自然",
    keywords: ["太阳", "月亮", "星星", "月光", "日出", "日落", "星空"],
    traditional: "传统梦象里，日月常与光明、父母、权威和生命力有关；星辰常与希望、远志和指引有关。",
    psychological: "日月星常象征清晰、希望、直觉与内在指引。它们的光亮程度可能对应你最近的方向感。",
    advice: "记下梦里最亮的那一处光；它可能对应你最近愿意相信或想要靠近的东西。"
  },
  {
    key: "mirror", label: "镜子", category: "物件",
    keywords: ["镜子", "照镜子", "镜子里", "镜面"],
    traditional: "传统梦象里，镜子常与自我、真相、映照和反思有关；镜子破碎也可能提示形象焦虑。",
    psychological: "镜子常象征自我形象、身份与自我审视。梦里的镜子清晰还是模糊，可能对应你最近怎么看自己。",
    advice: "回想镜子里看到了什么；现实中是否有某个评价让你过度在意，或有一个更真实的自己在等你看见。"
  },
  {
    key: "blood", label: "血", category: "身体",
    keywords: ["血", "流血", "血迹", "献血", "伤口"],
    traditional: "传统梦象里，血常与生命力、亲缘、损耗和强烈情绪有关；它不代表现实中的疾病或灾祸。",
    psychological: "血常象征生命力、受伤、牺牲或强烈情绪。梦里的血量与场景，可能对应你最近的精力与边界感。",
    advice: "如果梦里失血，看看现实中什么在持续消耗你；如果梦见血但不怕，也可能只是身体感觉进入了梦。"
  },
  {
    key: "death", label: "死亡与葬礼", category: "人物",
    keywords: ["死", "死亡", "葬礼", "去世", "坟墓", "鬼"],
    traditional: "传统梦象里，死亡常被理解为结束、转化与新生，不是对现实死亡的预言；梦见逝者也可能与思念和未完成的告别有关。",
    psychological: "梦里的死亡多象征某个阶段、关系或身份的结束，也可能是哀伤与记忆整理的一部分。",
    advice: "先想梦里“结束”的是什么：一段关系、一种状态还是一个旧身份？给这个结束一个现实的告别或总结。"
  },
  {
    key: "baby", label: "婴儿与怀孕", category: "人物",
    keywords: ["婴儿", "宝宝", "怀孕", "孕妇", "生孩子", "新生儿"],
    traditional: "传统梦象里，婴儿和怀孕常与新生、希望、责任和新的开始有关；对未怀孕的人来说，多不是字面预兆。",
    psychological: "这类梦常象征新项目、新身份、创造力或需要被照顾的部分，也可能反映对责任和变化的期待与担忧。",
    advice: "想想最近有什么新计划正在成形；它需要的是更多照顾、更多时间，还是更多现实准备。"
  },
  {
    key: "wedding", label: "婚礼与承诺", category: "关系",
    keywords: ["婚礼", "结婚", "婚纱", "订婚", "承诺", "戒指"],
    traditional: "传统梦象里，婚礼常与结合、承诺、责任和人生阶段变化有关，不等于现实婚讯。",
    psychological: "婚礼常象征承诺、整合与身份转变，也可能对应你对亲密关系或某个长期选择的感受。",
    advice: "看看梦里你是期待、紧张还是想逃；现实中是否有一段关系或承诺需要你更清楚地表达意愿。"
  },
  {
    key: "exam", label: "考试与迟到", category: "评价",
    keywords: ["考试", "考场", "迟到", "来不及", "赶不上", "错过", "找不到教室"],
    traditional: "传统梦象里，考试和迟到多与压力、评价和时机有关，是常见的现实压力投射。",
    psychological: "考试、迟到、赶不上车是典型的焦虑梦，常与被评价、时间压力或害怕错过机会有关。",
    advice: "问自己最近在被谁评价、在赶什么时间表；把“必须一次做好”换成“先完成一个可验证的小步”。"
  },
  {
    key: "vehicle", label: "车与交通工具", category: "物件",
    keywords: ["车", "汽车", "火车", "飞机", "公交", "地铁", "开车", "翻车", "赶车"],
    traditional: "传统梦象里，交通工具常与人生方向、速度和掌控有关；错过车或翻车多提示节奏与掌控感。",
    psychological: "车和交通工具常象征推进方向、掌控感与人生节奏。谁在开车、开向哪里，值得留意。",
    advice: "看看梦里是你在开车还是被动乘车；现实中那件事现在是你掌握方向，还是被外部节奏推着走。"
  },
  {
    key: "stairs", label: "楼梯", category: "场所",
    keywords: ["楼梯", "上楼", "下楼", "台阶", "电梯"],
    traditional: "传统梦象里，楼梯常与上升、下降、进程和阶段转换有关。",
    psychological: "楼梯常象征进度、努力与阶段转换。向上、向下或走不到头，可能对应你对进展的感受。",
    advice: "看看你在上楼还是下楼；如果楼梯没有尽头，先确认目标是否定得太远，能不能拆成下一级台阶。"
  },
  {
    key: "bridge", label: "桥", category: "场所",
    keywords: ["桥", "过桥", "断桥", "吊桥"],
    traditional: "传统梦象里，桥常与过渡、连接、选择和跨越有关；桥的状态提示的是过渡的难易。",
    psychological: "桥常象征过渡、连接与风险。过桥、断桥或停在桥中间，可能对应你正处在某个转变期。",
    advice: "想想桥两边分别是什么；现实中那个转变需要的是更多准备，还是先迈出第一步。"
  },
  {
    key: "forest", label: "森林", category: "自然",
    keywords: ["森林", "树林", "丛林", "迷林", "树林里"],
    traditional: "传统梦象里，森林常与未知、探索、生命力与迷失有关；它既是资源也是试炼。",
    psychological: "森林常象征未知的内心领域、探索与不确定感。你是迷路还是好奇，往往决定这个梦的语气。",
    advice: "如果梦里在森林里迷路，先别急着找出口；写下最近让你既好奇又不安的未知。"
  },
  {
    key: "flower", label: "花与果实", category: "自然",
    keywords: ["花", "开花", "鲜花", "果子", "果实", "丰收"],
    traditional: "传统梦象里，花与果实常与成长、回报、美好和阶段成果有关。",
    psychological: "花与果实常象征成长、创造力与回报感，也可能对应你最近对“值得”和“被看见”的需要。",
    advice: "看看花开得如何、果实是否成熟；现实中有什么正在积累，值得你继续浇水而不是频繁换盆。"
  },
  {
    key: "money", label: "钱与财物", category: "物件",
    keywords: ["钱", "金币", "钞票", "钱包", "丢钱", "捡钱", "发财"],
    traditional: "传统梦象里，钱财常与价值、资源、安全感和自我价值有关；梦见丢钱或捡钱不等于现实财运。",
    psychological: "钱常象征价值感、安全感和资源分配。梦里的得失，可能对应你对自我价值或现实压力的感受。",
    advice: "先看梦里钱带来了什么情绪；现实中是否有某件事让你觉得“投入不值”或“资源不够”。"
  },
  {
    key: "phone", label: "手机与电话", category: "物件",
    keywords: ["手机", "电话", "打电话", "没信号", "关机", "消息"],
    traditional: "传统梦象里，通讯工具常与消息、联系、关系和信息流通有关。",
    psychological: "手机常象征连接、沟通与安全感。没信号、打不通或找不到手机，可能对应你最近对失联或被忽略的担心。",
    advice: "想想梦里最想联系谁；现实中是否有句话一直没说出口，或某段关系让你觉得信号不稳。"
  },
  {
    key: "ex", label: "前任与旧人", category: "关系",
    keywords: ["前任", "前男友", "前女友", "旧爱", "老同学", "故人"],
    traditional: "传统梦象里，旧人多与过去的关系、未完成的情绪和记忆回返有关，不一定代表现实复合。",
    psychological: "梦见旧人常是把过去的感受带进当下，可能对应未完成的告别、熟悉的安全感或某种关系模式。",
    advice: "先别把梦当成复合信号；问自己：这个人代表了我现在缺少的什么，或还没放下的是什么。"
  },
  {
    key: "family", label: "家人", category: "关系",
    keywords: ["爸爸", "妈妈", "父母", "家人", "孩子", "兄弟姐妹", "奶奶", "爷爷"],
    traditional: "传统梦象里，家人常与牵挂、责任、根和家庭关系有关；梦见家人不舒服也不必直接理解为现实预兆。",
    psychological: "家人常象征依恋、责任、支持与早期经验。梦里的互动可能对应你最近在家庭角色中的感受。",
    advice: "注意梦里和家人最强烈的互动是什么；现实中是否需要一次边界沟通或一句迟到的关心。"
  },
  {
    key: "stranger", label: "陌生人", category: "人物",
    keywords: ["陌生人", "不认识的人", "黑衣人", "影子", "神秘人"],
    traditional: "传统梦象里，陌生人常与未知、外部力量或尚未认识的机会与风险有关。",
    psychological: "陌生人常象征尚未整合的自我部分、未知的机会或对不确定的警觉。",
    advice: "描述一下这个陌生人的样子和给你的感觉；它可能对应你最近遇到的某个新情况或不想面对的一面。"
  },
  {
    key: "cry", label: "哭泣", category: "情绪",
    keywords: ["哭", "流泪", "大哭", "哭泣", "眼泪"],
    traditional: "传统梦象里，哭泣常与释放、压抑情绪的出口和清洗有关；梦醒后情绪反而轻松并不少见。",
    psychological: "哭泣常是情绪释放与调节的方式。梦里哭不出或哭得很凶，可能对应现实中压住的悲伤或压力。",
    advice: "留意醒来后的感觉：是轻松还是更沉重？给自己一个安全的出口，不必等到情绪满出来。"
  },
  {
    key: "naked", label: "赤裸与暴露", category: "情绪",
    keywords: ["裸体", "没穿衣服", "赤裸", "暴露", "找不到衣服"],
    traditional: "传统梦象里，赤裸常与暴露、羞耻、真实和被看见有关。",
    psychological: "赤裸梦常与自我暴露、评价焦虑和“别人会不会看穿我”的担心有关，也可能只是身体感觉进入了梦。",
    advice: "问自己最近在谁面前最怕被看穿；真实不等于毫无边界，可以先选择一个安全的人练习表达。"
  }
];

const EMOTIONS = [
  { key: "fear", label: "害怕", note: "梦里的恐惧往往在替现实中的压力找一个出口。", keywords: ["害怕", "恐惧", "吓", "恐怖", "噩梦", "惊醒", "慌", "毛骨悚然"] },
  { key: "anxiety", label: "焦虑", note: "焦虑梦常在提醒你：有件事需要被看见和拆小。", keywords: ["焦虑", "紧张", "担心", "急", "来不及", "考试", "追", "赶不上"] },
  { key: "sadness", label: "悲伤", note: "梦里的悲伤可能与失落、告别或未被表达的委屈有关。", keywords: ["哭", "难过", "悲伤", "失落", "离开", "告别", "眼泪"] },
  { key: "anger", label: "愤怒", note: "愤怒常是边界被碰到的信号，梦里可能替你说了现实中没说的话。", keywords: ["生气", "愤怒", "吵架", "打", "骂", "吼"] },
  { key: "joy", label: "开心", note: "愉快的梦可能反映近期的满足感，也可能是心理在给自己补充资源。", keywords: ["开心", "笑", "快乐", "高兴", "轻松", "温暖", "幸福"] },
  { key: "confusion", label: "困惑", note: "困惑梦常出现在选择、信息不足或方向未明的阶段。", keywords: ["迷路", "找不到", "困惑", "奇怪", "不知道", "分不清"] },
  { key: "calm", label: "平静", note: "平静的梦可能说明你最近在慢慢找到自己的节奏。", keywords: ["平静", "安静", "舒服", "放松", "安心"] }
];

const MOOD_ALIASES = {
  平静: "calm", 放松: "calm", 安心: "calm",
  开心: "joy", 快乐: "joy", 高兴: "joy", 温暖: "joy",
  害怕: "fear", 恐惧: "fear", 恐怖: "fear",
  焦虑: "anxiety", 紧张: "anxiety", 担心: "anxiety",
  悲伤: "sadness", 难过: "sadness", 失落: "sadness",
  生气: "anger", 愤怒: "anger",
  困惑: "confusion", 迷茫: "confusion", 复杂: "confusion"
};

function cleanText(value, max = 2000) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 1600) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems, maxLen) {
  return (Array.isArray(value) ? value : []).map((item) => cleanText(item, maxLen)).filter(Boolean).slice(0, maxItems);
}

function detectEmotion(text, mood = "") {
  const content = String(text || "");
  const counts = EMOTIONS.map((item) => ({
    ...item,
    score: item.keywords.reduce((total, keyword) => total + (content.includes(keyword) ? 1 : 0), 0)
  })).sort((a, b) => b.score - a.score);
  if (counts[0]?.score > 0) return counts[0];
  const moodKey = MOOD_ALIASES[String(mood || "").trim()];
  if (moodKey) {
    const matched = EMOTIONS.find((item) => item.key === moodKey);
    if (matched) return { ...matched, score: 0, from_mood: true };
  }
  return { key: "mixed", label: "复杂", note: "梦里可能同时有几种感受；先不用急着给它一个单一标签。", score: 0 };
}

function detectTone(text, emotion, recurring) {
  const content = String(text || "");
  if (/(噩梦|惊醒|喘不过气|窒息|恐怖|吓醒|鬼压床)/.test(content)) {
    return { key: "distress", label: "强烈不安", note: "这个梦带来的身体或情绪反应比较强，先照顾自己的感受，再谈解释。" };
  }
  if (["fear", "anxiety"].includes(emotion.key)) {
    return { key: "uneasy", label: "有些不安", note: "梦里有明显的压力感；它更适合被当作近期压力的线索，而不是预言。" };
  }
  if (emotion.key === "joy" || emotion.key === "calm") {
    return { key: "positive", label: "整体偏暖", note: "梦的整体氛围偏轻松，可以先享受它带来的资源感。" };
  }
  if (recurring) return { key: "recurring", label: "反复出现", note: "反复出现的梦值得记录触发点，看看它和近期生活节奏的关系。" };
  return { key: "neutral", label: "中性", note: "梦本身没有明显的情绪指向，可以从画面和象征慢慢看。" };
}

/** 确定性梦境分析：匹配象征、情绪、主题与安全提示，不调用 AI。 */
export function analyzeDream({ dream = "", mood = "", recurring = false, date, time } = {}) {
  const text = cleanText(dream, 2000);
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) ? date : chinaDate();
  const timeText = /^\d{1,2}:\d{2}$/.test(String(time || "")) ? time : chinaTime();

  const symbols = DREAM_SYMBOLS
    .map((symbol) => {
      const hits = symbol.keywords.filter((keyword) => text.includes(keyword));
      return { ...symbol, hits, score: hits.length };
    })
    .filter((symbol) => symbol.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const emotion = detectEmotion(text, mood);
  const tone = detectTone(text, emotion, recurring);
  const themes = [...new Set(symbols.map((symbol) => symbol.category))].slice(0, 5);
  const safeRecurring = recurring === true;

  const safetyNotes = [];
  if (tone.key === "distress") {
    safetyNotes.push("如果这种梦反复出现并影响睡眠或白天状态，可以先记录睡眠、压力和触发点；必要时和信任的人或睡眠/心理专业人士聊聊。这不是诊断，也不用一个人硬扛。");
  } else if (safeRecurring) {
    safetyNotes.push("反复出现的梦值得记下发生前的压力、睡眠和身体状态，不用急着解释成某种预兆。");
  }
  if (symbols.some((symbol) => symbol.key === "death")) {
    safetyNotes.push("梦里的死亡、葬礼或逝者多为象征性的结束、思念与转化，不是对现实死亡的预言。");
  }
  if (symbols.some((symbol) => symbol.key === "blood")) {
    safetyNotes.push("血在梦里常象征生命力、消耗或强烈情绪；如果身体有真实不适，优先照顾身体，而不是从梦里找答案。");
  }

  const traditionalSummary = symbols.length > 0
    ? symbols.slice(0, 3).map((symbol) => `「${symbol.label}」：${symbol.traditional}`).join(" ")
    : "没有识别到特别明确的传统象征，先从梦里的情绪和画面看，会比硬套符号更可靠。";
  const psychologicalSummary = symbols.length > 0
    ? symbols.slice(0, 3).map((symbol) => `「${symbol.label}」：${symbol.psychological}`).join(" ")
    : "梦常常是记忆、情绪和身体感觉的重新拼接，不一定每个画面都有深意；先看它带给你的感受。" ;

  return {
    method: "解梦 · 象征与情绪",
    dream: text,
    date: dateText,
    time: timeText,
    mood: cleanText(mood, 20),
    recurring: safeRecurring,
    emotion,
    tone,
    symbols: symbols.map((symbol) => ({
      key: symbol.key,
      label: symbol.label,
      category: symbol.category,
      hits: symbol.hits,
      traditional: symbol.traditional,
      psychological: symbol.psychological,
      advice: symbol.advice
    })),
    themes,
    traditional_summary: traditionalSummary,
    psychological_summary: psychologicalSummary,
    safety_notes: safetyNotes,
    reflection_questions: [
      "梦里最强烈的感受是什么？现实中最近有没有类似的感受？",
      "梦里的哪个画面或某个人，让你联想到现实中的谁或什么？",
      "如果这个梦在提醒你一件现实中的事，它可能是什么？",
      "醒来后身体是什么感觉？最近睡眠、压力或作息有什么变化？"
    ],
    disclaimer: DISCLAIMER
  };
}

export function summarizeDreamForPrompt(analysis) {
  if (!analysis) return "";
  return `梦的描述：${analysis.dream}
情绪：${analysis.emotion.label}${analysis.mood ? `（用户自评：${analysis.mood}）` : ""}；整体氛围：${analysis.tone.label}
是否反复：${analysis.recurring ? "是" : "否/未说明"}
识别到的象征：${analysis.symbols.map((symbol) => `${symbol.label}（${symbol.category}；命中：${symbol.hits.join("、")}）`).join("；") || "未识别到常见象征"}
主题：${analysis.themes.join("、") || "未归纳"}
传统视角：${analysis.traditional_summary}
心理视角：${analysis.psychological_summary}`;
}

function fallbackReading(analysis) {
  const main = analysis.symbols[0];
  const focus = analysis.dream.slice(0, 60);
  return {
    title: main ? `关于「${main.label}」的梦` : "关于这个梦的几条线索",
    plain_summary: `这个梦更像是在整理你最近的情绪和压力，不是对未来的预告。先记住最让你有感觉的那一幕，看看它和最近的生活有没有对应。`,
    summary: `这个梦里有${analysis.symbols.length > 0 ? `「${analysis.symbols.slice(0, 3).map((item) => item.label).join("」「")}」等象征` : "一些还没被命名的画面"}，整体情绪偏「${analysis.emotion.label}」。${analysis.tone.note} 先把它当作近期情绪和生活节奏的一面镜子，而不是对未来的预告。`,
    confidence: "medium",
    sections: [
      {
        title: "先看这个梦的画面",
        content: `你记下的梦：${focus}${analysis.dream.length > 60 ? "……" : ""}。梦里的情绪是「${analysis.emotion.label}」，整体氛围「${analysis.tone.label}」。先不用急着解释每个细节，先抓住最让你有感觉的那一幕。`,
        items: []
      },
      ...analysis.symbols.slice(0, 3).map((symbol) => ({
        title: `象征：${symbol.label}`,
        content: `${symbol.traditional} ${symbol.psychological}`,
        items: [symbol.advice]
      })),
      {
        title: "现实线索",
        content: "梦常把白天的记忆、身体感觉和未处理的情绪重新拼接。看看最近是否有类似的压力、关系变化、睡眠变化或身体不适；这些现实线索比单个符号更值得参考。",
        items: analysis.reflection_questions.slice(0, 3)
      },
      {
        title: "可以怎么做",
        content: analysis.tone.key === "distress"
          ? "先照顾身体和睡眠：把梦写下来、做几次慢呼吸、白天找信任的人聊聊。如果反复出现并影响生活，考虑寻求专业支持。"
          : "把梦当成一次自我观察：记录梦、情绪和当天发生的事，过几天再看，可能会发现重复出现的主题。",
        items: ["把梦和当天压力写在同一页", "记录睡眠时长与醒来感受", "选一个信得过的人聊聊"]
      }
    ],
    actions: ["记录梦与当天情绪", "找出一个现实中的对应线索", "如果反复困扰，考虑睡眠或心理专业支持"],
    sources: [],
    disclaimer: DISCLAIMER
  };
}

function sanitizeReading(raw, analysis) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const fallback = fallbackReading(analysis);
  const sections = (Array.isArray(data.sections) ? data.sections : [])
    .slice(0, 8)
    .map((section) => ({
      title: cleanText(section?.title, 40),
      content: cleanMultiline(section?.content, 1600),
      items: cleanList(section?.items, 6, 180)
    }))
    .filter((section) => section.title && (section.content || section.items.length > 0));
  return {
    title: cleanText(data.title, 60) || fallback.title,
    plain_summary: cleanMultiline(data.plain_summary ?? data.easy_read ?? data.plain, 360) || fallback.plain_summary || "",
    summary: cleanMultiline(data.summary, 1000) || fallback.summary,
    confidence: ["low", "medium", "high"].includes(data.confidence) ? data.confidence : "medium",
    sections: sections.length > 0 ? sections : fallback.sections,
    actions: cleanList(data.actions, 8, 220).length > 0 ? cleanList(data.actions, 8, 220) : fallback.actions,
    sources: [],
    disclaimer: DISCLAIMER
  };
}

export async function runDreamInterpret({ analysis } = {}) {
  if (!analysis) throw new Error("先分析这个梦");
  const prompt = `用户的梦：
${summarizeDreamForPrompt(analysis)}

请只输出 JSON：
{"title":"解读标题（40字内）","plain_summary":"说人话：用 2-3 句日常语言说明这个梦最可能在提醒你什么（80-160字，不带术语）","summary":"先给 200-350 字的总体回应：先接住梦里的情绪，再说明主要象征和现实线索；不要给吉凶断言","confidence":"low|medium|high","sections":[
{"title":"先看这个梦的画面","content":"复述并贴近用户梦里的具体画面和情绪（200-350字）","items":[]},
{"title":"主要象征","content":"逐个解释识别到的象征在传统与心理层面的可能含义（250-450字）","items":["象征线索"]},
{"title":"传统视角","content":"说明传统梦象的说法与边界，不把梦当预言（180-300字）","items":[]},
{"title":"心理视角","content":"从情绪、记忆、压力和关系角度给出现实线索（200-350字）","items":[]},
{"title":"现实中的对应线索","content":"帮用户把梦和最近的生活状态联系起来（180-300字）","items":["可观察的线索"]},
{"title":"可以怎么做","content":"给具体、温和、可执行的下一步（180-300字）","items":["具体行动"]},
{"title":"需要留意的边界","content":"说明解梦的局限；如果是反复噩梦或影响生活，建议寻求专业支持（120-220字）","items":[]}
],"actions":["3-8 条现实可执行动作"]}

要求：
0. 专业分析 + 易懂表达：分析要落到梦里的具体画面、象征和现实线索，同时用日常语言讲清楚，术语第一次出现时顺手解释，plain_summary 完全不带术语。
1. 必须贴着用户梦里的具体画面、人物、情绪和颜色/场景，不要泛泛讲梦的理论。
2. 区分传统梦象、心理视角和现实建议；不预测生死、疾病、投资、法律或婚姻结果，不制造恐惧。
3. 对死亡、血、坠落等常见象征要明确说明它们多是象征性的，不是现实预兆；不做医学诊断。
4. 语气温和、有边界，允许梦没有唯一答案；优先帮助用户看见近期压力和可执行的小动作。`;
  try {
    const result = await invokeKimiText({
      systemPrompt: "你是命理搭子的解梦 Agent。你熟悉传统梦象的常见说法，也知道当代心理学把梦看作记忆、情绪与身体感觉的整合。你擅长贴近用户梦里的具体画面做温和、有边界的解释；不做诊断，不把梦当预言，不制造恐惧。输出严格 JSON。",
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: 6000,
      fetchTimeout: 45000,
      preferDeepSeek: true
    });
    return sanitizeReading(result.data, analysis);
  } catch (error) {
    console.warn("[destiny/dream] 解读降级:", error?.message || error);
    return sanitizeReading(null, analysis);
  }
}

export { DISCLAIMER as DREAM_DISCLAIMER, DREAM_SYMBOLS, EMOTIONS as DREAM_EMOTIONS };
