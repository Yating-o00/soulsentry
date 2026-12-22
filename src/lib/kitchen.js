// 厨房搭子识别与菜谱纯函数转发：前后端共用 shared/kitchenRecipes.js。
export * from "../../shared/kitchenRecipes.js";

const KITCHEN_TERMS = /(厨房|厨师|菜谱|做菜|做饭|烹饪|下厨|家常菜|厨艺|烘焙|炒菜|炖菜|chef|kitchen|cooking|recipe)/i;
const KITCHEN_MODULE_TYPES = new Set([
  "kitchen_recipes",
  "kitchen_weekly",
  "kitchen_cook",
  "kitchen_ratio",
  "kitchen_insights",
  "kitchen_inventions",
  "kitchen_merchants",
]);

export function isKitchenBuddy(buddy, profile = null) {
  if (!buddy || typeof buddy !== "object") return false;
  const corpus = [
    buddy.name,
    buddy.slogan,
    buddy.forWhom,
    buddy.expertise,
    ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
    ...(Array.isArray(buddy.actions) ? buddy.actions : []),
    ...(Array.isArray(buddy.modules) ? buddy.modules.flatMap((module) => [module?.label, module?.hint, module?.instructions]) : []),
  ].filter(Boolean).join(" ");
  if (KITCHEN_TERMS.test(corpus)) return true;
  const saved = Array.isArray(profile?.layout?.modules) ? profile.layout.modules : [];
  return saved.some((module) => module && KITCHEN_MODULE_TYPES.has(module.type));
}
