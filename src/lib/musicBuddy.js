// 音乐教学搭子识别与动画课节生成。
// 只在明确的音乐/乐器/乐理语境下启用动画课堂，避免把跑步搭子的「节奏」误判成音乐。

const MUSIC_TERMS = /(音乐|乐理|钢琴|电子琴|吉他|尤克里里|小提琴|大提琴|古筝|二胡|琵琶|架子鼓|声乐|唱歌|视唱|练耳|音阶|和弦|五线谱|简谱|节拍器|音符|曲谱|练琴|弹琴|乐器|music|piano|guitar|ukulele|violin|cello|vocal|sight.?singing|ear training|music theory|metronome)/i;

export function isMusicTeachingBuddy(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const home = buddy.home && typeof buddy.home === "object" ? buddy.home : {};
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules : []).flatMap((module) => [
      module?.label,
      module?.hint,
      module?.instructions,
    ]),
    home.title,
    home.subtitle,
    home.focus,
    ...(Array.isArray(home.scenarios) ? home.scenarios.flatMap((item) => [item?.title, item?.goal, item?.prompt]) : []),
    ...(Array.isArray(home.quick_actions) ? home.quick_actions.flatMap((item) => [item?.label, item?.prompt]) : []),
    ...(Array.isArray(home.checklist) ? home.checklist : []),
    ...(Array.isArray(buddy.plan?.lines) ? buddy.plan.lines : []),
  ].filter(Boolean).join(" ");
  return MUSIC_TERMS.test(corpus);
}

const FALLBACK_LESSONS = [
  ["热身 · 放松身体", "肩颈松一松，手腕转两圈，深呼吸 3 次。", "先带我做一个 1 分钟的音乐热身。"],
  ["节拍 · 数 1-2-3-4", "跟着 4/4 拍轻轻拍手，先把拍子数稳。", "带我练 4/4 拍的节拍，先慢后快。"],
  ["视唱 · 唱准一个音", "挑一个舒服的音，保持 3 秒，听自己唱得稳不稳。", "带我做一个单音视唱练习。"],
  ["练习 · 今天的一小节", "把今天最想练的一小节放慢，连续练 5 遍。", "帮我拆一下今天要练的这一小节。"],
  ["复盘 · 说一句感受", "哪里最顺、哪里最难，记一句给明天的自己。", "带我复盘今天的练习，问我一个问题。"],
];

/** 把搭子首页的内容（场景 / 清单 / 计划）排成动画课节。 */
export function buildMusicSlides(home = {}) {
  const slides = [];
  const seen = new Set();
  const push = (slide) => {
    const title = String(slide?.title || "").trim();
    if (!title) return;
    const key = title.toLowerCase();
    if (seen.has(key) || slides.length >= 10) return;
    seen.add(key);
    slides.push({ ...slide, id: slide.id || `music-${slides.length}`, title });
  };

  const scenarios = Array.isArray(home?.scenarios) ? home.scenarios : [];
  scenarios.forEach((item, index) => {
    push({
      id: `scenario-${index}`,
      title: item?.title,
      detail: String(item?.goal || "").trim(),
      prompt: String(item?.prompt || `请带我练习「${item?.title || ""}」。`).trim(),
      kind: "scenario",
    });
  });

  const checklist = Array.isArray(home?.checklist) ? home.checklist : [];
  checklist.forEach((item, index) => {
    const title = String(item || "").trim();
    push({
      id: `check-${index}`,
      title,
      detail: "跟着做一遍，做完可以在下面打勾。",
      prompt: `请一步一步带我完成：${title}`,
      kind: "check",
      checkItem: title,
    });
  });

  if (slides.length === 0) {
    const planLines = Array.isArray(home?.plan_lines) ? home.plan_lines : [];
    planLines.forEach((line, index) => {
      const title = String(line || "").trim();
      push({
        id: `plan-${index}`,
        title,
        detail: "今天的陪伴计划",
        prompt: `我们从这一步开始：${title}`,
        kind: "plan",
      });
    });
  }

  if (slides.length === 0) {
    FALLBACK_LESSONS.forEach(([title, detail, prompt], index) => {
      push({ id: `fallback-${index}`, title, detail, prompt, kind: "fallback" });
    });
  }

  return slides;
}
