// 厨房搭子 · 实时跟做 / 食材配比 / 临时菜谱生成：
// 交互尽量简单：用短文本 + 动作字段驱动前端文字和动画；AI 超时或失败时用本地规则兜底。
import { FAST_TEXT_MODELS, invokeKimiText } from "../lib/kimi.js";
import {
  KITCHEN_RECIPES,
  adjustRecipeIngredients,
  findKitchenRecipe,
  localCookCoachReply,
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
  return {
    id: cleanText(raw.id, 48) || `ai_${Date.now().toString(36)}`,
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
    return `用户现有食材：${availableIngredients.length > 0 ? availableIngredients.join("、") : "未填写"}\n用户偏好/问题：${cleanText(userMessage, 300) || "根据现有食材推荐一道简单可执行的家常菜"}\n已有常见菜谱参考：${KITCHEN_RECIPES.slice(0, 6).map((item) => item.name).join("、")}`;
  }
  if (mode === "ratio") {
    return `${recipeContext(recipe)}\n${pantryLine}\n${missingLine || "现有食材可以完成"}\n当前份量：${adjusted.servings} 人份（原配方 ${adjusted.baseServings} 人份，已等比缩放）\n用户问题：${cleanText(userMessage, 300) || "没有某些食材时怎么调整配比或替代？"}`;
  }
  return `${recipeContext(recipe)}\n${pantryLine}\n${missingLine || "现有食材可以完成"}\n当前份量：${adjusted.servings} 人份\n当前步骤：第 ${Number(stepIndex) + 1}/${(recipe?.steps || []).length} 步「${step?.title || ""}」：${step?.action || ""}${step?.tip ? `（提示：${step.tip}）` : ""}\n${historyLine ? `刚才的互动：\n${historyLine}\n` : ""}用户刚才说/做了：${cleanText(userMessage, 300) || "已完成当前步骤"}`;
}

function fallbackResult({ mode, recipe, availableIngredients, servings, stepIndex, userMessage }) {
  if (mode === "recipe") {
    const suggestions = suggestRecipesByPantry(availableIngredients, { limit: 1 });
    const picked = suggestions[0]?.recipe || KITCHEN_RECIPES[0];
    return {
      action: "done",
      reply: `根据你现有的食材，先推荐「${picked.name}」：${picked.intro}`,
      step_index: 0,
      tip: picked.tips?.[0] || "",
      reminders: suggestions[0]?.adjusted?.reminders?.slice(0, 3) || [],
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
  const safeMode = ["step", "ratio", "recipe"].includes(mode) ? mode : "step";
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
  const available = Array.isArray(availableIngredients) ? availableIngredients.map((item) => cleanText(item, 20)).filter(Boolean).slice(0, 40) : [];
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
    ? "你是厨房搭子的菜谱设计 Agent。请根据用户现有食材、口味和时间，设计一道可执行的家常菜或常见菜系做法；食材用量按 2 人份写清，步骤 4-7 步，写清每步动作和关键提示；优先使用用户已有食材，缺少的写替代方案；不吃/过敏食材不要加入。只输出严格 JSON。"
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
