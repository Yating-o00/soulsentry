// 塔罗解读的本地深度兜底与问题分析：
// 不把每张牌写成同义反复的牌义辞典，而是判断用户的问题类型（选择、工作、关系、学习等），
// 把牌面象征、牌阵位置与正逆位落到用户的具体处境，并给出可执行指导。
// 不依赖 React / 网络 / 浏览器或 Node 特有 API，前端与后端共用。

import { tarotDeck, spreadPositions, spreadMeta } from "./tarotDeck.js";

const cleanText = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const shortText = (value, max = 36) => {
  const text = cleanText(value, max * 2);
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

const DOMAIN_LABELS = {
  choice: "重要选择",
  relationship: "关系与沟通",
  career: "工作与事业",
  money: "财务与现实",
  study: "学习与成长",
  self: "自我状态",
  general: "当下处境",
};

/** 结合问题文本与主题判断问题类型，供 AI 提示词与本地兜底共用。 */
export function analyzeTarotQuestion(question = "", theme = "", spread = "single") {
  const text = cleanText(question, 400);
  const corpus = `${text} ${cleanText(theme, 30)}`;
  const fallbackByTheme = /工作|事业/.test(corpus) ? "career"
    : /关系|情感/.test(corpus) ? "relationship"
      : /选择/.test(corpus) ? "choice"
        : /成长/.test(corpus) ? "self" : "general";
  let domain = "";
  if (/(要不要|该不该|选哪|选择|二选一|还是|留还是走|去还是留|换不换|接不接|哪个更好|比较)/.test(text)) domain = "choice";
  else if (/(他|她|对方|伴侣|男朋友|女朋友|对象|喜欢|感情|恋爱|分手|复合|婚姻|朋友|家人|父母|孩子|同事关系|合作|沟通|关系)/.test(text)) domain = "relationship";
  else if (/(工作|事业|离职|跳槽|换工作|升职|加薪|面试|项目|创业|职业|老板|业务|岗位|公司)/.test(text)) domain = "career";
  else if (/(钱|收入|财务|投资|存款|理财|预算|花费|负债)/.test(text)) domain = "money";
  else if (/(学习|考试|考研|学业|成绩|课程|专业|证书|备考|论文|留学|练习)/.test(text)) domain = "study";
  else if (/(自己|情绪|状态|成长|迷茫|焦虑|内耗|方向|意义|习惯|改变|疲惫|关系)/.test(text)) domain = "self";
  if (!domain) domain = fallbackByTheme;
  if (domain === "general" && /(工作|事业|项目|任务)/.test(corpus)) domain = "career";
  const questionText = text || "此刻，我有什么值得看见？";
  return {
    questionText,
    short: shortText(questionText, 32),
    domain,
    domainLabel: DOMAIN_LABELS[domain] || DOMAIN_LABELS.general,
    spread: spreadPositions[spread] ? spread : "single",
  };
}

function cardForId(id) {
  const numeric = Number(id);
  return tarotDeck.find((card) => card.id === numeric) || tarotDeck[0];
}

function positionRole(position = {}) {
  const text = `${position.name || ""} ${position.description || ""}`;
  if (/(过去|来处|背景)/.test(text)) return "source";
  if (/(阻碍|代价|隐藏|风险|挑战|消耗|限制)/.test(text)) return "obstacle";
  if (/(资源|助力|外部|对方|环境|支持|借力)/.test(text)) return "external";
  if (/(建议|下一步|行动|新的选择|可能性|走向|方向|复盘)/.test(text)) return "direction";
  if (/(内在|态度|自己|我的状态|感受|情绪)/.test(text)) return "inner";
  if (/(现状|当下|现在|当前|此刻|核心)/.test(text)) return "present";
  return "general";
}

function roleReadingSentence(role, keyword, questionShort, positionName = "这个位置") {
  if (role === "source") {
    return `放在「${positionName}」的位置上，它提醒你先回看与「${keyword}」有关的经历：那段经验曾怎样帮助你，又是否还在影响你对「${questionShort}」的判断。`;
  }
  if (role === "obstacle") {
    return `在这个位置，它把「${keyword}」标成需要正视的阻力或盲点：不是否定你，而是让你先看见「${questionShort}」里最容易被忽略的那一面。`;
  }
  if (role === "external") {
    return `它指向外部条件或对方带来的影响：在「${questionShort}」里，留意「${keyword}」可能通过具体的人、资源或时机出现，而不是只靠你一个人扛。`;
  }
  if (role === "direction") {
    return `在这个位置，它给出下一步的方向：要把「${keyword}」落到「${questionShort}」里一个小而具体的行动上，才算真正读懂这张牌。`;
  }
  if (role === "inner") {
    return `它照见你带入「${questionShort}」的内在态度：围绕「${keyword}」的真实感受和需要，可能比表面的犹豫更值得先被照顾。`;
  }
  if (role === "present") {
    return `它描述「${questionShort}」此刻最核心的动力：「${keyword}」正在影响你的选择与反应，先辨认它在哪件具体事情上最明显。`;
  }
  return `把它放回「${questionShort}」里，它提示你从「${keyword}」这个角度重新核对现实，而不是急着下结论。`;
}

function domainReadingSentence(domain, questionShort, keyword) {
  if (domain === "career") {
    return `放回你的工作处境，「${questionShort}」可能对应具体任务、协作关系或取舍：${keyword}用在正确节点会成为资源，过度则会变成压力。`;
  }
  if (domain === "relationship") {
    return `放回你和对方的关系里，「${questionShort}」的关键不是猜测对方心思，而是${keyword}怎样影响你们的沟通、边界与回应方式。`;
  }
  if (domain === "choice") {
    return `放回你的选择里，「${questionShort}」要比较的不是哪边看起来更好，而是哪个选项更符合你在${keyword}上的真实价值，以及你愿意承担什么代价。`;
  }
  if (domain === "study") {
    return `放回你的学习处境，「${questionShort}」的关键在节奏、方法和自我要求：${keyword}会帮助或阻碍你保持可持续的进步。`;
  }
  if (domain === "money") {
    return `放回财务与现实层面，「${questionShort}」需要先把${keyword}对应到具体数字、时间与风险边界，再决定下一步行动。`;
  }
  if (domain === "self") {
    return `放回你此刻的状态，「${questionShort}」更像是${keyword}在提醒你照顾某个被忽略的需要，而不是给你一个绝对结论。`;
  }
  return `放回「${questionShort}」这件具体的事里，${keyword}提示你从现实互动和自己的真实反应中找证据，再决定下一步。`;
}

function domainWorkLifeSentence(domain, keyword) {
  if (domain === "career") {
    return `工作里可能表现为：面对任务排期、汇报沟通或同事协作时，你更容易被「${keyword}」带动；留意它何时提高效率，何时让你过度消耗。`;
  }
  if (domain === "relationship") {
    return `关系里可能表现为：在表达需求、等待回应或设定边界时，「${keyword}」会放大你的某种反应；先观察一次真实对话，再判断要不要调整。`;
  }
  if (domain === "choice") {
    return `做选择时可能表现为：你反复权衡与「${keyword}」有关的得失，甚至用忙碌掩盖犹豫；把真实感受写下来，再对照可核实的事实。`;
  }
  if (domain === "study") {
    return `学习时可能表现为：面对计划、考试或练习瓶颈时，「${keyword}」影响你能否开始与坚持；留意拖延或过度用力的信号。`;
  }
  if (domain === "money") {
    return `财务上可能表现为：面对收入、支出或投资选择时，「${keyword}」影响你的安全感与判断；先核对数字和风险边界，再做决定。`;
  }
  if (domain === "self") {
    return `日常里可能表现为：情绪起伏、独处或与人相处时，「${keyword}」反复出现；留意身体和情绪给你的提示。`;
  }
  return `工作和生活里，留意「${keyword}」出现在哪些具体场景：它可能是资源，也可能是需要调整的惯性。`;
}

function domainGuidanceLead(domain) {
  if (domain === "career") return "先别急着做大决定，挑一件与工作目标直接相关的小事来验证。";
  if (domain === "relationship") return "先照顾自己的真实感受，再用一句具体、不指责的话和对方核对。";
  if (domain === "choice") return "把两个选项分别写成可验证的一步，而不是只比较想象中的结果。";
  if (domain === "study") return "把目标缩成今天能完成的一段练习，并记录卡点和收获。";
  if (domain === "money") return "先看清事实数字和风险边界，再做下一步安排。";
  if (domain === "self") return "先分辨事实、感受和需要，不急着批评自己。";
  return "选一件与此相关的现实小事，今天先做一次可被观察的尝试。";
}

function roleGuidanceStep(role, keyword) {
  if (role === "source") return `回看过去一次具体经历，辨认可带走与可放下的部分`;
  if (role === "obstacle") return `写下你最担心或最想回避的点，并核对它是否真的已经发生`;
  if (role === "external") return `列出可借力的人、信息或条件，主动提出一个明确请求`;
  if (role === "direction") return `从牌面方向里选一个最小行动，在 48 小时内试一次`;
  if (role === "inner") return `写下此刻真实的感受与需要，分清哪些是外界期待`;
  if (role === "present") return `观察本周哪件具体事情里出现了「${keyword}」这个主题`;
  return `挑一个与你问题最贴近的现实场景做一次小验证`;
}

/** 共享的本地深度解读：每个牌位都结合用户问题、位置角色与正逆位给出解读与指导。 */
export function buildTarotLocalInterpretation({ question = "", theme = "", spread = "single", cards = [] } = {}) {
  const safeSpread = spreadPositions[spread] ? spread : "single";
  const positions = spreadPositions[safeSpread] || spreadPositions.single;
  const analysis = analyzeTarotQuestion(question, theme, safeSpread);
  const questionShort = analysis.short;
  const drawList = (Array.isArray(cards) ? cards : []).map((item, index) => {
    const card = cardForId(item?.cardId);
    const reversed = Boolean(item?.reversed);
    const keywords = reversed ? card.reversed : card.upright;
    const meaning = reversed ? card.reversedText : card.uprightText;
    const position = positions[index] || positions[positions.length - 1] || { name: "当下", description: "这件事此刻的象征" };
    const role = positionRole(position);
    return { index, card, reversed, keywords, meaning, position, role };
  });
  const essences = drawList.map((item) => item.card.essence);
  const spreadName = spreadMeta.find((item) => item.id === safeSpread)?.name || "单张指引";
  const reversedCount = drawList.filter((item) => item.reversed).length;
  const first = drawList[0];
  const second = drawList[1] || drawList[0];
  const domainLabel = analysis.domainLabel;

  const summary = `这次「${spreadName}」围绕「${analysis.questionText}」展开。牌面从「${essences.join(" → ")}」经过，核心主题落在「${essences[0] || "当下"}」与「${essences[1] || essences[0] || "行动"}」之间。${reversedCount > 0 ? `其中有 ${reversedCount} 张逆位牌，提示部分能量可能受阻、过度或转向内在，适合先放慢再看清。` : "牌面均为正位，主题更偏向可以被看见和使用的方向。"}针对你这个${domainLabel}的问题，首要提醒是：${first ? `先从「${first.card.name}」给出的动作开始——${String(first.card.action || "").replace(/[。；;]$/, "")}` : "先用一个小行动验证牌面的假设"}。`;
  const synthesis = `整组牌的线索是「${essences.join(" → ")}」。${drawList.map((item) => `${item.position.name}是${item.card.name}${item.reversed ? "逆位" : "正位"}（${item.keywords.join("、")}）`).join("；")}。这组牌把「${questionShort}」拆成了${drawList.length > 1 ? `${drawList.length} 个观察角度` : "一个观察角度"}：留意「${(first?.keywords?.[0] || "当下")}」与「${(second?.keywords?.[0] || "行动")}」之间是互相支持还是彼此拉扯，再把结论放回现实经验里核对。`;

  const positionsOut = drawList.map((item) => {
    const keyword = item.keywords[0] || item.card.essence;
    const keywordText = item.keywords.slice(0, 2).join(" / ");
    const reading = `${item.position.name}（${item.position.description}）出现${item.card.name}${item.reversed ? "逆位" : "正位"}。${item.meaning} ${roleReadingSentence(item.role, keyword, questionShort, item.position.name)} ${domainReadingSentence(analysis.domain, questionShort, keyword)}`.slice(0, 560);
    const action = String(item.card.action || "").replace(/[。；;]$/, "");
    const guidance = `在「${item.position.name}」这个位置，${roleGuidanceStep(item.role, keyword)}；${domainGuidanceLead(analysis.domain)}同时${action}。做完后记录真实感受和结果，再对照「${questionShort}」决定下一步。`.slice(0, 320);
    const evidence = `牌面：${item.card.name}（${item.card.english}），原型「${item.card.essence}」；${item.reversed ? "逆位" : "正位"}关键词：${item.keywords.join("、")}；牌阵位置：${item.position.name}（${item.position.description}）。`.slice(0, 260);
    const reflection = `结合「${questionShort}」：${item.card.prompt}`.slice(0, 180);
    return {
      index: item.index,
      position: item.position.name,
      card: item.card.name,
      reversed: item.reversed,
      heading: `${item.card.essence} · ${keywordText}`,
      reading,
      guidance,
      evidence,
      work_life: domainWorkLifeSentence(analysis.domain, keyword).slice(0, 280),
      reflection,
    };
  });

  const advice = [...new Set(drawList.map((item) => `围绕「${questionShort}」，${item.card.action}`).filter(Boolean))].slice(0, 4);
  if (advice.length === 0) advice.push(domainGuidanceLead(analysis.domain));
  const verification = `接下来 7 天，围绕「${questionShort}」留意一次与「${essences[0] || "当下"}」有关的具体事件：记录发生了什么、你的感受和下一步行动，再回来看这组牌是否真的帮你看清问题。`;
  const firstAction = String(first?.card?.action || "").replace(/[。；;]$/, "");
  const plain_summary = `这次牌面主要在提醒你关注「${(first?.keywords?.[0]) || "当下的感受"}」和「${(second?.keywords?.[0]) || "下一步行动"}」。先不用急着断定结果，把注意力放回你现在能做的一小步：${firstAction || "选一件本周可以验证的小事"}。`;

  return {
    summary,
    plain_summary,
    synthesis,
    positions: positionsOut,
    advice,
    verification,
    question_domain: analysis.domain,
    question_domain_label: domainLabel,
  };
}
