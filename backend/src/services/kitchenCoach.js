// 厨房搭子 · 实时跟做 / 食材配比 / 临时菜谱生成：
// 交互尽量简单：用短文本 + 动作字段驱动前端文字和动画；AI 超时或失败时用本地规则兜底。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import {
  KITCHEN_RECIPES,
  adjustRecipeIngredients,
  findKitchenRecipe,
  findRecipeForQuery,
  localCookCoachReply,
  recommendRecipesByCondition,
  suggestRecipesByPantry,
} from "../../../shared/kitchenRecipes.js";

function cleanText(value, max = 300) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max = 600) {
  return String(value ?? "").replace(/\r/g, "").trim().slice(0, max);
}

function cleanList(value, maxItems = 8, maxLen = 100) {
  return (Array.isArray(value) ? value : [])
    .map((item) => cleanText(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sanitizeIngredient(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  const name = cleanText(raw.name, 30);
  if (!name) return null;
  const amount = Number(raw.amount);
  return {
    name,
    aliases: cleanList(raw.aliases, 5, 20),
    amount: Number.isFinite(amount) && amount > 0 ? Math.min(9999, amount) : cleanText(raw.amount, 20) || "适量",
    unit: cleanText(raw.unit, 12),
    optional: Boolean(raw.optional),
    substitute: cleanText(raw.substitute, 120),
    note: cleanText(raw.note, 120),
  };
}

function sanitizeStep(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  const action = cleanMultiline(raw.action, 280);
  if (!action) return null;
  return {
    title: cleanText(raw.title, 24) || `第 ${index + 1} 步`,
    action,
    time: cleanText(raw.time, 20),
    tip: cleanText(raw.tip, 140),
    visual: ["chop", "sizzle", "boil", "steam", "mix"].includes(raw.visual) ? raw.visual : "mix",
  };
}

export function sanitizeKitchenRecipe(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const name = cleanText(raw.name, 40);
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).map(sanitizeStep).filter(Boolean).slice(0, 12);
  const ingredients = (Array.isArray(raw.ingredients) ? raw.ingredients : []).map(sanitizeIngredient).filter(Boolean).slice(0, 24);
  if (!name || ingredients.length === 0 || steps.length === 0) return null;
  const rawId = cleanText(raw.id, 48);
  const id = !rawId || findKitchenRecipe(rawId)
    ? `ai_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
    : rawId;
  return {
    id,
    name,
    cuisine: cleanText(raw.cuisine, 16) || "家常",
    emoji: cleanText(raw.emoji, 8) || "🍳",
    animation: ["chop", "sizzle", "boil", "steam", "mix"].includes(raw.animation) ? raw.animation : "sizzle",
    time_min: Math.max(1, Math.min(600, Math.round(Number(raw.time_min) || 20))),
    difficulty: ["入门", "进阶", "挑战"].includes(raw.difficulty) ? raw.difficulty : "入门",
    servings: Math.max(1, Math.min(12, Math.round(Number(raw.servings) || 2))),
    tags: cleanList(raw.tags, 5, 16),
    intro: cleanText(raw.intro, 140),
    ingredients,
    steps,
    tips: cleanList(raw.tips, 5, 120),
    custom: true,
  };
}

export function sanitizeCoachResult(raw, { recipe, stepIndex = 0, action = "done", adjusted = null } = {}) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const steps = Array.isArray(recipe?.steps) ? recipe.steps : [];
  const maxIndex = Math.max(0, steps.length - 1);
  const parsedIndex = Number(data.step_index);
  const fallback = localCookCoachReply({ recipe, stepIndex, message: "", action });
  const allowedActions = ["continue", "retry", "adjust", "done"];
  const hasValidAction = allowedActions.includes(data.action);
  const nextAction = hasValidAction ? data.action : fallback.action;
  const nextIndex = hasValidAction && Number.isFinite(parsedIndex)
    ? Math.max(0, Math.min(maxIndex, Math.round(parsedIndex)))
    : fallback.step_index;
  const reminders = cleanList(data.reminders, 5, 120);
  return {
    action: nextAction,
    reply: cleanMultiline(data.reply, 220) || fallback.reply,
    step_index: nextIndex,
    tip: cleanText(data.tip, 120) || fallback.tip || (steps[nextIndex]?.tip || ""),
    reminders: reminders.length > 0 ? reminders : (adjusted?.reminders || []).slice(0, 4),
    ingredient_reminders: adjusted ? {
      missing: adjusted.missing.map((item) => ({ name: item.name, amountText: item.amountText, reminder: item.reminder })),
      optional_missing: adjusted.optionalMissing.map((item) => ({ name: item.name, amountText: item.amountText, reminder: item.reminder })),
    } : null,
  };
}

function recipeContext(recipe) {
  const ingredients = (recipe?.ingredients || []).map((item) => (
    `- ${item.name} ${item.amount ?? ""}${item.unit || ""}${item.optional ? "（可选）" : ""}${item.substitute ? `，替代：${item.substitute}` : ""}${item.note ? `，备注：${item.note}` : ""}`
  )).join("\n");
  const steps = (recipe?.steps || []).map((step, index) => (
    `${index + 1}. ${step.title}：${step.action}${step.time ? `（${step.time}）` : ""}${step.tip ? ` 提示：${step.tip}` : ""}`
  )).join("\n");
  return `菜名：${recipe?.name || "家常菜"}（${recipe?.cuisine || "家常"}，${recipe?.servings || 2} 人份）\n食材：\n${ingredients}\n步骤：\n${steps}`;
}

export function buildKitchenCoachPrompt({ mode = "step", recipe, availableIngredients = [], servings, stepIndex = 0, userMessage = "", history = [] }) {
  const adjusted = adjustRecipeIngredients(recipe, { available: availableIngredients, servings });
  const step = (recipe?.steps || [])[Math.max(0, Math.min((recipe?.steps || []).length - 1, Number(stepIndex) || 0))];
  const historyLine = (Array.isArray(history) ? history : []).slice(-4)
    .map((item) => `${item?.role === "user" ? "用户" : "教练"}：${cleanText(item?.content, 120)}`)
    .filter(Boolean)
    .join("\n");
  const pantryLine = adjusted.have.length > 0
    ? `用户现有食材：${adjusted.have.map((item) => item.name).join("、")}`
    : "用户没有填写现有食材";
  const missingLine = [
    adjusted.missing.length > 0 ? `缺少主料：${adjusted.missing.map((item) => `${item.name}（${item.reminder}）`).join("；")}` : "",
    adjusted.optionalMissing.length > 0 ? `缺少可选食材：${adjusted.optionalMissing.map((item) => `${item.name}（${item.reminder}）`).join("；")}` : "",
  ].filter(Boolean).join("\n");
  if (mode === "recipe") {
    return `用户现有食材：${availableIngredients.length > 0 ? availableIngredients.join("、") : "未填写"}\n用户想搜索/想做的菜系、菜名或条件：${cleanText(userMessage, 300) || "根据现有食材推荐一道简单可执行的家常菜"}\n已有常见菜谱参考：${KITCHEN_RECIPES.map((item) => `${item.name}（${item.cuisine}）`).join("、")}`;
  }
  if (mode === "ratio") {
    return `${recipeContext(recipe)}\n${pantryLine}\n${missingLine || "现有食材可以完成"}\n当前份量：${adjusted.servings} 人份（原配方 ${adjusted.baseServings} 人份，已等比缩放）\n用户问题：${cleanText(userMessage, 300) || "没有某些食材时怎么调整配比或替代？"}`;
  }
  return `${recipeContext(recipe)}\n${pantryLine}\n${missingLine || "现有食材可以完成"}\n当前份量：${adjusted.servings} 人份\n当前步骤：第 ${Number(stepIndex) + 1}/${(recipe?.steps || []).length} 步「${step?.title || ""}」：${step?.action || ""}${step?.tip ? `（提示：${step.tip}）` : ""}\n${historyLine ? `刚才的互动：\n${historyLine}\n` : ""}用户刚才说/做了：${cleanText(userMessage, 300) || "已完成当前步骤"}`;
}

function fallbackResult({ mode, recipe, availableIngredients, servings, stepIndex, userMessage }) {
  if (mode === "recipe") {
    const query = cleanText(userMessage, 160);
    const found = findRecipeForQuery(query);
    const suggestions = suggestRecipesByPantry(availableIngredients, { limit: 1 });
    const pantryPick = suggestions[0]?.recipe || null;
    const wantsSearch = /搜索|查找|菜系|想吃|来一道|怎么做|做法|推荐/.test(query);
    const picked = (wantsSearch && found) ? found : (pantryPick || found || KITCHEN_RECIPES[0]);
    const fromSearch = Boolean(found && picked === found);
    return {
      action: "done",
      reply: fromSearch
        ? `找到「${picked.name}」（${picked.cuisine}）的做法：${picked.intro}`
        : `根据你现有的食材，先推荐「${picked.name}」：${picked.intro}`,
      step_index: 0,
      tip: picked.tips?.[0] || "",
      reminders: fromSearch ? [] : (suggestions[0]?.adjusted?.reminders?.slice(0, 3) || []),
      recipe: picked,
    };
  }
  const adjusted = adjustRecipeIngredients(recipe, { available: availableIngredients, servings });
  if (mode === "ratio") {
    return sanitizeCoachResult({
      action: "adjust",
      reply: `${adjusted.summary}。${adjusted.reminders[0] ? `${adjusted.reminders[0]}。` : ""}按 ${adjusted.servings} 人份等比调整即可。`,
      step_index: 0,
      tip: adjusted.optionalMissing[0]?.reminder || adjusted.missing[0]?.reminder || "按下方配比准备",
    }, { recipe, stepIndex: 0, action: "done", adjusted });
  }
  const base = localCookCoachReply({ recipe, stepIndex, message: userMessage, action: /下一步|继续|做好|完成/.test(userMessage) ? "done" : "retry" });
  return sanitizeCoachResult({
    ...base,
    reply: adjusted.missing.length > 0 && /没有|缺/.test(userMessage)
      ? `${adjusted.missing[0].reminder}。${base.reply}`
      : /葱|可选|没有/.test(userMessage) && adjusted.optionalMissing.length > 0
        ? `${adjusted.optionalMissing[0].reminder}，可以先按现有食材继续。${base.reply}`
        : base.reply,
  }, { recipe, stepIndex, action: base.action, adjusted });
}

export function buildKitchenConditionPrompt({
  condition = "",
  availableIngredients = [],
  servings = 2,
  localSuggestions = [],
} = {}) {
  const localLine = (Array.isArray(localSuggestions) ? localSuggestions : [])
    .slice(0, 6)
    .map((item) => `- ${item.recipe?.name}（id: ${item.recipe?.id}，${item.recipe?.cuisine}）：${item.reason}`)
    .join("\n");
  return [
    `用户提出的条件/场景：${cleanText(condition, 300) || "未填写"}`,
    `用户现有食材：${availableIngredients.length > 0 ? availableIngredients.join("、") : "未填写"}`,
    `用餐人数：${servings} 人`,
    `本地菜谱库初步匹配（可直接复用这些 id，也可补充更贴合的菜，但不要重复）：\n${localLine || "无"}`,
    "请推荐 3-4 道最贴合这个条件的菜；复用时只填 recipe_id、reason 和 recipe 可省略；需要新菜时在 recipe 里给出完整可执行做法。",
  ].join("\n");
}

export function sanitizeConditionResult(raw, { condition = "", fallback = null } = {}) {
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const list = Array.isArray(data.recommendations) ? data.recommendations : [];
  const recommendations = [];
  const seen = new Set();
  for (const item of list.slice(0, 6)) {
    if (!item || typeof item !== "object") continue;
    const reason = cleanText(item.reason, 140);
    const existingId = cleanText(item.recipe_id, 48);
    const builtin = existingId ? findKitchenRecipe(existingId) : null;
    if (builtin) {
      if (seen.has(builtin.id)) continue;
      seen.add(builtin.id);
      recommendations.push({
        recipe_id: builtin.id,
        name: builtin.name,
        cuisine: builtin.cuisine,
        emoji: builtin.emoji,
        reason: reason || `适合「${cleanText(condition, 20)}」的场景，做法简单好执行。`,
        custom: false,
        recipe: null,
      });
      continue;
    }
    const generated = sanitizeKitchenRecipe(item.recipe || (item.name ? item : null));
    if (!generated || seen.has(generated.id)) continue;
    seen.add(generated.id);
    recommendations.push({
      recipe_id: generated.id,
      name: generated.name,
      cuisine: generated.cuisine,
      emoji: generated.emoji,
      reason: reason || generated.intro || `适合「${cleanText(condition, 20)}」的场景。`,
      custom: true,
      recipe: generated,
    });
    if (recommendations.length >= 4) break;
  }
  if (recommendations.length === 0) return fallback || null;
  return {
    reply: cleanText(data.reply, 220) || fallback?.reply || "",
    recommendations: recommendations.slice(0, 4),
  };
}

function fallbackConditionResult({ condition, availableIngredients = [] }) {
  const local = recommendRecipesByCondition(condition, { available: availableIngredients, limit: 4 });
  return {
    action: "done",
    reply: local.length > 0
      ? `按「${cleanText(condition, 30)}」给你挑了 ${local.length} 道菜：${local.map((item) => item.recipe.name).join("、")}。点开可以看完整做法，也可以直接开始跟做。`
      : "说说家里的情况，比如谁感冒了、孩子最近爱吃什么，我再帮你挑菜。",
    recommendations: local.map(({ recipe, reason }) => ({
      recipe_id: recipe.id,
      name: recipe.name,
      cuisine: recipe.cuisine,
      emoji: recipe.emoji,
      reason,
      custom: false,
      recipe: null,
    })),
    tailored: false,
  };
}

export async function runKitchenCoach({
  mode = "step",
  recipe = null,
  recipeId = "",
  availableIngredients = [],
  servings = null,
  stepIndex = 0,
  userMessage = "",
  history = [],
} = {}) {
  const safeMode = ["step", "ratio", "recipe", "condition"].includes(mode) ? mode : "step";
  const available = Array.isArray(availableIngredients) ? availableIngredients.map((item) => cleanText(item, 20)).filter(Boolean).slice(0, 40) : [];
  if (safeMode === "condition") {
    const condition = cleanText(userMessage, 300);
    const safeServings = Number.isFinite(Number(servings)) ? Math.max(1, Math.min(12, Number(servings))) : 2;
    const localSuggestions = recommendRecipesByCondition(condition, { available, limit: 4 });
    const fallback = fallbackConditionResult({ condition, availableIngredients: available });
    if (!condition) return fallback;
    const systemPrompt = "你是厨房搭子的饮食场景推荐 Agent。根据用户提出的家庭、身体、口味或时间条件，推荐 3-4 道最合适的菜，并说明每道菜为什么适合。优先复用本地菜谱库里的 recipe_id，不要重复同一道菜；本地没有合适的时候给出完整可执行的新菜谱（食材用量按 2 人份、4-7 步做法和关键提示）。涉及过敏、幼儿、孕产或慢病时给出安全提醒，并提示遵医嘱，不使用生食、酒精等不适合的食材。只输出严格 JSON。";
    const schemaLine = `{"reply":"一句总结（60字内）","recommendations":[{"recipe_id":"已有菜谱id（没有就留空）","reason":"推荐理由（50字内）","recipe":{"name":"新菜名（仅新菜填写）","cuisine":"川菜|粤菜|家常等","emoji":"1-2个相关emoji","animation":"chop|sizzle|boil|steam|mix","time_min":20,"difficulty":"入门|进阶|挑战","servings":2,"tags":["标签"],"intro":"一句话介绍","ingredients":[{"name":"食材","amount":2,"unit":"个","optional":false,"substitute":"替代建议","note":""}],"steps":[{"title":"步骤名","action":"具体操作","time":"3 分钟","tip":"关键提示","visual":"chop|sizzle|boil|steam|mix"}],"tips":["小贴士"]}}]}`;
    const prompt = `${buildKitchenConditionPrompt({ condition, availableIngredients: available, servings: safeServings, localSuggestions })}\n\n请只输出 JSON：\n${schemaLine}`;
    try {
      const result = await invokeKimiText({
        systemPrompt,
        prompt,
        responseJsonSchema: true,
        withUsage: true,
        models: FAST_TEXT_MODELS,
        maxTokens: 3000,
        temperature: 0.3,
        fetchTimeout: 16000,
        preferDeepSeek: true,
      });
      const parsed = sanitizeConditionResult(result.data, { condition, fallback });
      if (!parsed) return { ...fallback, failed: true };
      return { action: "done", ...parsed, tailored: parsed !== fallback };
    } catch (error) {
      console.warn("[kitchen/condition] AI 降级:", error?.message || error);
      return { ...fallback, failed: true };
    }
  }
  let targetRecipe = findKitchenRecipe(recipeId) || sanitizeKitchenRecipe(recipe) || null;
  if (safeMode === "recipe" && !targetRecipe) targetRecipe = KITCHEN_RECIPES[0];
  if (!targetRecipe) {
    return {
      action: "retry",
      reply: "先选一道菜或把菜谱发给我，我再陪你一步步做。",
      step_index: 0,
      tip: "",
      reminders: [],
      recipe: null,
    };
  }
  const safeServings = Number.isFinite(Number(servings)) ? Math.max(1, Math.min(12, Number(servings))) : targetRecipe.servings || 2;
  const safeStepIndex = Math.max(0, Math.min((targetRecipe.steps?.length || 1) - 1, Math.round(Number(stepIndex) || 0)));
  const adjusted = adjustRecipeIngredients(targetRecipe, { available, servings: safeServings });
  const fallback = fallbackResult({
    mode: safeMode,
    recipe: targetRecipe,
    availableIngredients: available,
    servings: safeServings,
    stepIndex: safeStepIndex,
    userMessage,
  });
  const systemPrompt = safeMode === "recipe"
    ? "你是厨房搭子的菜谱搜索与设计 Agent。用户要搜索某个菜系、某道菜或某种场景下的菜时，给出一道符合要求的代表性菜谱，cuisine 写清真实菜系；也可以根据用户现有食材、口味和时间设计一道可执行的家常菜或常见菜系做法。食材用量按 2 人份写清，步骤 4-7 步，写清每步动作和关键提示；优先使用用户已有食材，缺少的写替代方案；不吃/过敏食材不要加入。只输出严格 JSON。"
    : "你是厨房搭子的实时跟做教练。交互要简单直接：先判断用户刚才的步骤顺序和做法是否正确，再告诉用户当前/下一步具体怎么做。如果用户步骤顺序错了，直接指出应该先做什么、为什么；如果用户缺少某种食材，可选食材直接提醒可以省略或替代并继续，主料缺失给出可行替代或简化方案，不要卡住用户；每次回复不超过 120 字，口语化，最多两个小动作。只输出严格 JSON。";
  const schemaLine = safeMode === "recipe"
    ? `{"action":"done","reply":"一句简短说明（60字内）","recipe":{"name":"菜名","cuisine":"川菜|粤菜|家常等","emoji":"1-2个相关emoji","animation":"chop|sizzle|boil|steam|mix","time_min":20,"difficulty":"入门|进阶|挑战","servings":2,"tags":["标签"],"intro":"一句话介绍","ingredients":[{"name":"食材","amount":2,"unit":"个","optional":false,"substitute":"替代建议","note":""}],"steps":[{"title":"步骤名","action":"具体操作","time":"3 分钟","tip":"关键提示","visual":"chop|sizzle|boil|steam|mix"}],"tips":["小贴士"]},"step_index":0,"tip":"","reminders":[]}`
    : `{"action":"continue|retry|adjust|done","reply":"给用户的简短回应与下一步（不超过120字，口语化）","step_index":下一步索引数字,"tip":"这一步最关键的小提示（30字内）","reminders":["食材提醒"]}`;
  const prompt = `${buildKitchenCoachPrompt({ mode: safeMode, recipe: targetRecipe, availableIngredients: available, servings: safeServings, stepIndex: safeStepIndex, userMessage, history })}\n\n请只输出 JSON：\n${schemaLine}\n${safeMode === "step" ? `可选步骤索引 0-${Math.max(0, (targetRecipe.steps?.length || 1) - 1)}：0 是「${targetRecipe.steps?.[0]?.title || ""}」，最后一个索引是「${targetRecipe.steps?.[targetRecipe.steps.length - 1]?.title || ""}」。当用户说完成/下一步时，step_index 指向下一步；如果已是最后一步则 action="done"。` : ""}`;
  try {
    const result = await invokeKimiText({
      systemPrompt,
      prompt,
      responseJsonSchema: true,
      withUsage: true,
      models: FAST_TEXT_MODELS,
      maxTokens: safeMode === "recipe" ? 2600 : 900,
      temperature: 0.25,
      fetchTimeout: 14000,
      preferDeepSeek: true,
    });
    if (safeMode === "recipe") {
      const generated = sanitizeKitchenRecipe(result.data?.recipe);
      if (!generated) return fallback;
      return {
        action: "done",
        reply: cleanText(result.data?.reply, 120) || `给你设计了一道「${generated.name}」，可以开始跟做。`,
        step_index: 0,
        tip: cleanText(result.data?.tip, 100) || generated.tips?.[0] || "",
        reminders: cleanList(result.data?.reminders, 4, 100),
        recipe: generated,
      };
    }
    return sanitizeCoachResult(result.data, {
      recipe: targetRecipe,
      stepIndex: safeStepIndex,
      action: /下一步|继续|做好|完成/.test(String(userMessage || "")) ? "done" : "retry",
      adjusted,
    });
  } catch (error) {
    console.warn("[kitchen/coach] AI 降级:", error?.message || error);
    return { ...fallback, failed: true };
  }
}
