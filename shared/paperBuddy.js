// 论文搭子识别与固定目录的默认功能模块：
// 前端页面展示与后端功能接口共用同一套 ID / 识别规则，避免「论文修改」「文献检索」对不上。

export const PAPER_BUDDY_RE = /(论文|学术写?作|paper|thesis)/i;
// 旧版「论文修改」功能可能只存了 mode=guide；按名称/说明推断论文模式。
export const PAPER_FEATURE_RE = /论文(修改|润色|编辑|写作|工作稿)|修改论文|论文工作台|(paper|thesis).*(edit|revis|writ)|左侧上传论文|逐句.*(文献|改写)/i;
export const PAPER_SEARCH_RE = /文献(检索|查找|搜索|查询)|查(询)?文献|论文(检索|查找|搜索|查询)|文献综述|(检索|查找|搜索)[^。；;]{0,12}(文献|论文)|literature\s*(search|review)|paper\s*(search|retrieval)/i;

export const PAPER_REVISION_DEFAULT = {
  id: "paper_revision",
  label: "论文修改",
  type: "assistant",
  mode: "paper",
  icon: "book-open",
  hint: "左侧上传或粘贴论文，右侧逐句对照文献、改写并生成下一节框架",
  instructions: "在左侧上传论文，右侧自动检索可引文献；逐句标出已有依据与待补内容，对卡住句子给学术改写，并生成下一节过渡框架。",
  placeholder: "输入检索关键词或点击句子查看文献与改写…",
  web_research: true,
};

export const PAPER_SEARCH_DEFAULT = {
  id: "paper_literature_search",
  label: "文献检索",
  type: "assistant",
  mode: "guide",
  icon: "book-open",
  hint: "按关键词或论文句子检索学术文献，整理可引来源",
  instructions: "根据用户输入的关键词、论文句子或段落论点检索相关学术文献；给出可核验的文献条目、摘要要点与原文链接，优先同行评议期刊和权威来源，不编造文献、作者、年份、结论或链接。",
  placeholder: "输入关键词或粘贴论文句子，检索可引文献…",
  web_research: true,
};

function moduleText(module) {
  return [module?.label, module?.hint, module?.instructions].filter(Boolean).join(" ");
}

/** 识别论文搭子：名称/设定含论文写作语境，或已有论文模式功能。 */
export function isPaperBuddyMeta(buddy) {
  if (!buddy || typeof buddy !== "object") return false;
  const modules = Array.isArray(buddy.modules) ? buddy.modules : [];
  if (modules.some((module) => (
    module?.type === "assistant"
    && (module.mode === "paper" || PAPER_FEATURE_RE.test(moduleText(module)))
  ))) return true;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.expertise,
    buddy.forWhom,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.sections) ? buddy.sections : []),
  ].filter(Boolean).join(" ");
  return PAPER_BUDDY_RE.test(corpus);
}

function revisionScore(module) {
  if (!module || module.type !== "assistant") return -1;
  const label = String(module.label || "");
  const text = moduleText(module);
  if (/文献(检索|查找|搜索|查询)/.test(label) && module.mode !== "paper") return -1;
  if (/(论文修改|修改论文|论文润色|论文编辑|论文工作稿)/.test(label)) return 3;
  if (module.mode === "paper") return 2;
  if (PAPER_FEATURE_RE.test(text)) return 1;
  return -1;
}

function searchScore(module, revisionId) {
  if (!module || module.type !== "assistant") return -1;
  if (revisionId && module.id === revisionId) return -1;
  if (module.mode === "paper") return -1;
  const label = String(module.label || "");
  if (/(论文修改|修改论文)/.test(label)) return -1;
  const text = moduleText(module);
  if (/文献检索/.test(label)) return 3;
  if (/文献/.test(label) && /(检索|查找|搜索|查询)/.test(text)) return 2;
  if (PAPER_SEARCH_RE.test(text)) return 1;
  return -1;
}

export function findPaperRevisionModule(modules = []) {
  let best = null;
  let bestScore = -1;
  for (const module of Array.isArray(modules) ? modules : []) {
    const score = revisionScore(module);
    if (score > bestScore) {
      best = module;
      bestScore = score;
    }
  }
  return best;
}

export function findPaperSearchModule(modules = [], revisionId = "") {
  let best = null;
  let bestScore = -1;
  for (const module of Array.isArray(modules) ? modules : []) {
    const score = searchScore(module, revisionId);
    if (score > bestScore) {
      best = module;
      bestScore = score;
    }
  }
  return best;
}

/** 论文搭子缺少「论文修改」「文献检索」时补上默认功能，保证固定目录完整且接口可调用。 */
export function ensurePaperFeatureModules(buddy, modules = []) {
  const list = Array.isArray(modules) ? [...modules] : [];
  if (!isPaperBuddyMeta({ ...(buddy || {}), modules: list })) return list;
  let revision = findPaperRevisionModule(list);
  if (!revision) {
    revision = { ...PAPER_REVISION_DEFAULT };
    list.push(revision);
  }
  if (!findPaperSearchModule(list, revision.id)) {
    list.push({ ...PAPER_SEARCH_DEFAULT });
  }
  return list;
}
