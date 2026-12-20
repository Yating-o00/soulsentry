// 论文搭子「生成论文」的纯数据辅助：定位论文修改功能、整理结构与正文为可同步文本。
// 不依赖 React / 网络，方便单测。

export function paperFeatureFromModules(modules = []) {
  const list = Array.isArray(modules) ? modules : [];
  return list.find((module) => module?.type === "assistant" && module?.mode === "paper")
    || list.find((module) => (
      module?.type === "assistant"
      && /论文(修改|润色|编辑|写作|工作稿)|修改论文|论文工作台|(paper|thesis).*(edit|revis|writ)|左侧上传论文|逐句.*(文献|改写)/i
        .test(`${module?.label || ""} ${module?.hint || ""} ${module?.instructions || ""}`)
    ))
    || null;
}

/** 只保留生成/编辑结构需要的字段，避免把多余状态发给后端。 */
export function outlineForPayload(outline = []) {
  return (Array.isArray(outline) ? outline : []).slice(0, 24).map((item, index) => ({
    id: String(item?.id || `s${index + 1}`).slice(0, 24),
    title: String(item?.title || "").trim().slice(0, 120),
    purpose: String(item?.purpose || "").trim().slice(0, 400),
    points: (Array.isArray(item?.points) ? item.points : [])
      .map((point) => String(point || "").trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 8),
    evidence: String(item?.evidence || "").trim().slice(0, 400),
    sources: (Array.isArray(item?.sources) ? item.sources : [])
      .map((source) => String(source || "").trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 8),
    word_count: Math.max(0, Math.min(50000, Math.round(Number(item?.word_count) || 0))),
  })).filter((item) => item.title);
}

function referenceLine(ref, index) {
  const authors = String(ref?.authors || "").trim();
  const title = String(ref?.title || "").trim();
  const source = String(ref?.source || "").trim();
  const year = String(ref?.year || "").trim();
  const url = String(ref?.url || "").trim();
  const head = [authors, title].filter(Boolean).join(". ");
  const tail = [source, year].filter(Boolean).join(", ");
  const line = [head, tail, url].filter(Boolean).join(". ").trim();
  return line ? `[${index + 1}] ${line}` : "";
}

/** 把生成结果整理成纯文本，同步到「论文修改」后可逐字编辑。 */
export function formatGeneratedPaperText(result = {}) {
  const title = String(result?.title || "").trim();
  const abstract = String(result?.abstract || "").trim();
  const keywords = (Array.isArray(result?.keywords) ? result.keywords : [])
    .map((keyword) => String(keyword || "").trim())
    .filter(Boolean);
  const sections = Array.isArray(result?.sections) ? result.sections : [];
  const references = Array.isArray(result?.references) ? result.references : [];
  const blocks = [];
  if (title) blocks.push(title);
  if (abstract) blocks.push(`摘要\n${abstract}`);
  if (keywords.length > 0) blocks.push(`关键词：${keywords.join("；")}`);
  let hasBody = Boolean(abstract) || sections.some((section) => String(section?.content || "").trim());
  for (const section of sections) {
    const heading = String(section?.title || "").trim();
    const content = String(section?.content || "").trim();
    if (!heading && !content) continue;
    if (content) hasBody = true;
    blocks.push([heading, content].filter(Boolean).join("\n"));
  }
  if (!hasBody) {
    const outline = Array.isArray(result?.outline) ? result.outline : [];
    for (const item of outline) {
      const heading = String(item?.title || "").trim();
      const purpose = String(item?.purpose || "").trim();
      if (heading || purpose) blocks.push([heading, purpose].filter(Boolean).join("\n"));
    }
  }
  const referenceLines = references.map(referenceLine).filter(Boolean);
  if (referenceLines.length > 0) blocks.push(`参考文献\n${referenceLines.join("\n")}`);
  return blocks.join("\n\n").trim();
}

/** 资料库搜索：按文件名过滤（本地筛选），空关键词返回全部。 */
export function filterPaperMaterials(materials = [], keyword = "") {
  const list = Array.isArray(materials) ? materials : [];
  const text = String(keyword || "").trim().toLowerCase();
  if (!text) return list;
  return list.filter((material) => String(material?.name || "").toLowerCase().includes(text));
}

export function paperTextStats(result = {}) {
  const text = formatGeneratedPaperText(result);
  const chars = text.replace(/\s/g, "").length;
  return {
    chars,
    sections: Array.isArray(result?.sections) ? result.sections.length : 0,
    outline: Array.isArray(result?.outline) ? result.outline.length : 0,
    references: Array.isArray(result?.references) ? result.references.length : 0,
  };
}

/** 关键词/引用列表输入：支持中英文逗号、分号与换行分隔。 */
export function splitPaperKeywords(value, limit = 8) {
  const list = String(value || "")
    .split(/[,，;；\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(list)].slice(0, Math.max(1, Number(limit) || 8));
}

export function joinPaperKeywords(keywords = []) {
  return (Array.isArray(keywords) ? keywords : []).filter(Boolean).join("；");
}

/** 引用/来源列表只用分号或换行分隔，保留「机构，年份」里的逗号。 */
export function splitPaperCitations(value, limit = 10) {
  const list = String(value || "")
    .split(/[;；\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(list)].slice(0, Math.max(1, Number(limit) || 10));
}

/** 用户手动调整过的初稿章节 → 供 AI 按调整说明更新时继续沿用的结构。 */
export function draftSectionsToOutline(draft = {}) {
  const sections = Array.isArray(draft?.sections) ? draft.sections : [];
  return sections.slice(0, 24).map((section, index) => {
    const content = String(section?.content || "").trim();
    return {
      id: `s${index + 1}`,
      title: String(section?.title || `第 ${index + 1} 节`).trim().slice(0, 120),
      purpose: content.replace(/\s+/g, " ").slice(0, 200),
      points: [],
      evidence: "",
      sources: (Array.isArray(section?.citations) ? section.citations : []).filter(Boolean).slice(0, 8),
      word_count: content.replace(/\s/g, "").length,
    };
  }).filter((item) => item.title);
}

/** 生成工作区快照，用于本机保存未同步的草稿与手动调整。 */
export function paperWorkingSnapshot({
  topic = "",
  requirements = "",
  revisionNote = "",
  selectedMaterialIds = [],
  outlineResult = null,
  editedOutline = [],
  draftResult = null,
} = {}) {
  return {
    version: 1,
    topic: String(topic || "").slice(0, 300),
    requirements: String(requirements || "").slice(0, 800),
    revisionNote: String(revisionNote || "").slice(0, 800),
    selectedMaterialIds: (Array.isArray(selectedMaterialIds) ? selectedMaterialIds : []).map(String).slice(0, 500),
    outlineResult: outlineResult && typeof outlineResult === "object" ? outlineResult : null,
    editedOutline: (Array.isArray(editedOutline) ? editedOutline : []).slice(0, 24),
    draftResult: draftResult && typeof draftResult === "object" ? draftResult : null,
  };
}

export function parsePaperWorkingSnapshot(raw) {
  try {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!data || typeof data !== "object") return null;
    return paperWorkingSnapshot(data);
  } catch {
    return null;
  }
}
