// 教陪搭子识别：用于给用户自建的小学陪学/作业辅导搭子补上 v4 专业模块。
const TUTOR_NAME_RE = /(教陪|陪学|作业辅导|作业陪伴|陪写作业|小学辅导|学习陪伴|小琢)/;
const TUTOR_CORPUS_RE = /(教陪|陪学|作业辅导|作业检查|作业打卡|时间观念|小学生作业|小学作业|家长管理|全球胜任力)/;

export function isTutorBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  if (buddy.id === "tutor") return true;
  const name = String(buddy.name || "");
  if (TUTOR_NAME_RE.test(name)) return true;
  const corpus = [
    name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint]) : []),
  ].filter(Boolean).join(" ");
  return TUTOR_CORPUS_RE.test(corpus);
}
