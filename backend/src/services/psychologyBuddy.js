// 心理搭子识别：只在明确的情绪/心理语境下启用心理安全规则。
const PSYCHOLOGY_RE = /(心理|情绪|倾诉|疗愈|焦虑|抑郁|自我觉察|关系咨询|内心|压力|创伤|counsel|therapy|mental)/i;
const PSYCHOLOGY_STRONG_RE = /(心理|情绪|倾诉|疗愈|自我觉察|焦虑|抑郁|mental)/i;

export function looksLikePsychologyBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const home = buddy.home && typeof buddy.home === "object" ? buddy.home : {};
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules : []).flatMap((module) => [module?.label, module?.hint, module?.instructions]),
    home.title,
    home.subtitle,
    home.focus,
  ].filter(Boolean).join(" ");
  if (!PSYCHOLOGY_RE.test(corpus)) return false;
  return PSYCHOLOGY_STRONG_RE.test(corpus) || /心理|情绪|倾诉/.test(String(buddy.name || ""));
}

export { PSYCHOLOGY_RE };
