// 塔罗前台数据与本地兜底解读：牌库来自 shared/tarotDeck.js，与后端保持一致。
import { majorArcana, minorArcana, tarotDeck, TAROT_SUITS, spreadPositions, spreadMeta, spreadLabel, shuffleDeck, TAROT_THEMES } from "../../shared/tarotDeck.js";

export { majorArcana, minorArcana, tarotDeck, TAROT_SUITS, spreadPositions, spreadMeta, spreadLabel, shuffleDeck, TAROT_THEMES };

export function tarotCardForId(id) {
  const numeric = Number(id);
  return tarotDeck.find((card) => card.id === numeric) || tarotDeck[0];
}

export function tarotSuitOf(card) {
  if (!card) return "major";
  if (card.suit) return card.suit;
  const id = Number(card.id);
  if (id <= 21) return "major";
  if (id <= 35) return "wands";
  if (id <= 49) return "cups";
  if (id <= 63) return "swords";
  return "pentacles";
}

export function tarotSuitLabel(card) {
  const suit = tarotSuitOf(card);
  return TAROT_SUITS.find((item) => item.id === suit)?.label || "";
}

export function formatTarotDate(value) {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  } catch (_error) {
    return String(value).slice(0, 16);
  }
}

export function tarotSynthesis(cards = []) {
  return cards.map((item) => tarotCardForId(item?.cardId ?? item).essence).filter(Boolean).join(" → ");
}

/**
 * 本地牌义综合（网络/模型失败时兜底）：仍然按牌阵位置、正逆位与问题组织，
 * 保证用户拿到的是完整、可读、有行动建议的解读，而不是一句报错。
 */
export function buildLocalTarotInterpretation({ question = "", theme = "", spread = "single", cards = [] }) {
  const positions = spreadPositions[spread] || spreadPositions.single;
  const drawList = (Array.isArray(cards) ? cards : []).map((item, index) => {
    const card = tarotCardForId(item?.cardId);
    const reversed = Boolean(item?.reversed);
    const keywords = reversed ? card.reversed : card.upright;
    const meaning = reversed ? card.reversedText : card.uprightText;
    const position = positions[index] || positions[positions.length - 1] || { name: "当下", description: "这件事此刻的象征" };
    return { index, card, reversed, keywords, meaning, position };
  });
  const essences = drawList.map((item) => item.card.essence);
  const questionText = String(question || "").trim() || "此刻，我有什么值得看见？";
  const spreadName = spreadMeta.find((item) => item.id === spread)?.name || "单张指引";
  const reversedCount = drawList.filter((item) => item.reversed).length;
  const summary = `这次「${spreadName}」围绕「${questionText}」展开。牌面从「${essences.join(" → ")}」经过，核心主题是「${essences[0] || "当下"}」与「${essences[1] || essences[0] || "行动"}」。${reversedCount > 0 ? `其中 ${reversedCount} 张牌处于逆位，提示部分能量可能被压抑、过度使用或转向内在，需要先放慢再决定。` : "牌面均为正位，主题更偏向可被看见、可被使用的方向。"}${theme ? `在「${theme}」这个主题下，` : ""}把它当作观察问题的镜头，而不是对结果的定论。`;
  const synthesis = `这组牌的核心线索是「${essences.join(" → ")}」。${drawList.map((item) => `${item.position.name}是${item.card.name}${item.reversed ? "逆位" : "正位"}，关键词为${item.keywords.join("、")}`).join("；")}。可以先看哪些主题在你的工作、关系或生活里重复出现，再选择一件最小、最可验证的事情行动。`;
  const mappedPositions = drawList.map((item) => ({
    index: item.index,
    position: item.position.name,
    card: item.card.name,
    reversed: item.reversed,
    heading: `${item.card.essence} · ${item.keywords.slice(0, 2).join(" / ")}`,
    reading: `${item.position.description}。${item.meaning} 把它放回你的问题「${questionText}」里，可以先观察这种模式最近是否在相似的情境中反复出现，而不是急着把它当成结论。`,
    evidence: `牌面：${item.card.name}（${item.card.english}），原型「${item.card.essence}」；${item.reversed ? "逆位" : "正位"}关键词：${item.keywords.join("、")}。`,
    work_life: `在工作与日常里，这种「${item.card.essence}」的主题可能表现为：面对任务、沟通或独处时，你更容易被「${item.keywords[0] || item.card.essence}」带动。留意它何时在帮你，何时让你付出过多。`,
    reflection: item.card.prompt,
  }));
  const advice = [...new Set(drawList.map((item) => item.card.action).filter(Boolean))].slice(0, 4);
  return {
    summary,
    synthesis,
    positions: mappedPositions,
    advice,
    verification: `接下来 7 天，留意一次与「${essences[0] || "当下"}」有关的真实事件：这件事是否让你更清楚自己的需要？记录事实、你的感受和下一步行动，再回来看这组牌是否有帮助。`,
    source: "local",
  };
}
