// 塔罗搭子识别与专业模块：只在明确的塔罗/牌阵语境下启用，不抢占通用搭子。
const TAROT_STRONG_RE = /(塔罗|塔羅|tarot|牌阵|大阿尔克那|大阿卡纳|阿尔克那|阿卡纳|韦特|抽牌|翻牌)/i;
const TAROT_EXCLUDE_RE = /(命理|八字|四柱|紫微|斗数|奇门|六壬|梅花|排盘)/i;

export const TAROT_MODULE_DEFS = [
  {
    id: "tarot_reading",
    label: "塔罗",
    type: "tarot",
    icon: "sparkles",
    hint: "静心提问、洗牌抽牌、翻牌动画与专业解读",
  },
  {
    id: "tarot_answer",
    label: "塔罗解答",
    type: "tarot_answer",
    icon: "messages-square",
    hint: "塔罗相关问题都可以在这里沟通解答",
  },
  {
    id: "collab",
    label: "协同",
    type: "collab",
    icon: "users",
    hint: "和搭子、朋友一起推进约定，资料与进展同步",
  },
];

/** 塔罗搭子的固定页面：塔罗、塔罗解答、协同；不保留聊天、资料、画像等旧栏目。 */
export function tarotModules() {
  return TAROT_MODULE_DEFS.map((module) => ({
    ...module,
    builtin: true,
    locked: module.type === "tarot" || module.type === "collab",
  }));
}

export function isTarotBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    buddy.description,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint, module?.instructions]) : []),
  ].filter(Boolean).join(" ");
  if (!TAROT_STRONG_RE.test(corpus)) return false;
  const name = String(buddy.name || "");
  return /(塔罗|塔羅|tarot)/i.test(name)
    || /(塔罗|塔羅|tarot|牌阵|大阿尔克那|阿尔克那|阿卡纳|韦特|牌义)/i.test(corpus)
    && !TAROT_EXCLUDE_RE.test(name);
}

export function tarotModuleTemplates() {
  return TAROT_MODULE_DEFS.map((module) => ({ ...module, builtin: false, locked: false }));
}
