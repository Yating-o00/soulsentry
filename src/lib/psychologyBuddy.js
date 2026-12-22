// 心理搭子识别与专业模块：内置心理搭子已下线，这些能力供用户自建的心理/情绪搭子使用。
const NAME_RE = /(心理|情绪|倾诉|疗愈|自我觉察)/;
const STRONG_RE = /(心理测试|心理阅读|倾诉|情绪陪伴|自我觉察|情绪疏导|心理疏导|焦虑|抑郁)/i;
const EXCLUDE_RE = /(家庭医生|健康管家|命理|八字|紫微|奇门)/;

export const PSYCHOLOGY_MODULE_DEFS = [
  { id: "psych_today", label: "今日", type: "psych_today", icon: "sun", hint: "记录今天的状态、情绪与晚间复盘" },
  { id: "psych_test", label: "心理测试", type: "psych_test", icon: "clipboard-list", hint: "性格、情绪、工作、关系与自我觉察的自评问卷" },
  { id: "psych_reflect", label: "自我照见", type: "psych_reflect", icon: "sparkles", hint: "场景化虚拟人对话：在沉浸场景里完成自我照见与倾诉回应" },
  { id: "psych_listen", label: "倾诉与回应", type: "psych_listen", icon: "messages-square", hint: "私密倾诉、匿名心事墙和回应练习" },
];

export function isPsychologyBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const name = String(buddy.name || "");
  if (EXCLUDE_RE.test(name) && !NAME_RE.test(name)) return false;
  const corpus = [
    name,
    buddy.slogan,
    buddy.forWhom,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint]) : []),
  ].filter(Boolean).join(" ");
  return NAME_RE.test(name) || STRONG_RE.test(corpus);
}

export function psychologyModuleTemplates() {
  return PSYCHOLOGY_MODULE_DEFS.map((module) => ({ ...module, builtin: false, locked: false }));
}
