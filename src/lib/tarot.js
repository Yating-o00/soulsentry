// 塔罗前台数据与本地兜底解读：牌库来自 shared/tarotDeck.js，与后端保持一致。
import { majorArcana, minorArcana, tarotDeck, TAROT_SUITS, spreadPositions, spreadMeta, spreadLabel, shuffleDeck, TAROT_THEMES } from "../../shared/tarotDeck.js";
import { buildTarotLocalInterpretation } from "../../shared/tarotGuidance.js";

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
 * 本地牌义综合（网络/模型失败时兜底）：与后端共用问题分析与深度解读，
 * 每张牌结合用户问题、牌阵位置与正逆位给出具体解读和可执行指导。
 */
export function buildLocalTarotInterpretation({ question = "", theme = "", spread = "single", cards = [] } = {}) {
  return { ...buildTarotLocalInterpretation({ question, theme, spread, cards }), source: "local" };
}
