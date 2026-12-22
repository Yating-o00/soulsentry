import test from "node:test";
import assert from "node:assert/strict";
import {
  KITCHEN_CUISINES,
  KITCHEN_RECIPES,
  adjustRecipeIngredients,
  findKitchenRecipe,
  isKitchenBuddy,
  localCookCoachReply,
  parsePantryInput,
  searchKitchenRecipes,
  suggestRecipesByPantry,
} from "./kitchen.js";

test("菜谱库覆盖常见菜系并包含完整食材与步骤", () => {
  assert.ok(KITCHEN_RECIPES.length >= 15);
  const cuisines = new Set(KITCHEN_RECIPES.map((recipe) => recipe.cuisine));
  for (const name of ["家常", "川菜", "粤菜", "鲁菜", "湘菜", "苏菜", "浙菜", "闽菜", "徽菜", "东北菜", "主食", "汤羹", "西餐"]) {
    assert.ok(cuisines.has(name), `缺少菜系：${name}`);
  }
  assert.ok(KITCHEN_CUISINES.length >= cuisines.size + 1);
  for (const recipe of KITCHEN_RECIPES) {
    assert.ok(recipe.name && recipe.ingredients.length >= 3 && recipe.steps.length >= 3);
    assert.ok(recipe.steps.every((step) => step.title && step.action && step.visual));
  }
  assert.ok(searchKitchenRecipes("番茄", "家常").some((recipe) => recipe.id === "tomato-egg"));
  assert.ok(searchKitchenRecipes("", "川菜").every((recipe) => recipe.cuisine === "川菜"));
});

test("西红柿炒蛋没有葱时提醒可以省略或替代，并能就现有食材完成", () => {
  const recipe = findKitchenRecipe("tomato-egg");
  const result = adjustRecipeIngredients(recipe, {
    available: ["西红柿", "鸡蛋", "盐", "油"],
    servings: 2,
  });
  assert.equal(result.canCook, true);
  const scallion = result.ingredients.find((item) => item.name === "葱");
  assert.equal(scallion.status, "optional_missing");
  assert.match(scallion.reminder, /没有葱可以不放|蒜末|洋葱碎/);
  assert.ok(result.optionalMissing.some((item) => item.name === "葱"));
  assert.equal(result.missing.length, 0);
  assert.equal(result.ingredients.find((item) => item.name === "鸡蛋").amountText, "3个");

  const doubled = adjustRecipeIngredients(recipe, { available: ["西红柿", "鸡蛋"], servings: 4 });
  assert.equal(doubled.scale, 2);
  assert.equal(doubled.ingredients.find((item) => item.name === "鸡蛋").amountText, "6个");
  assert.equal(doubled.ingredients.find((item) => item.name === "西红柿").amountText, "4个");
  // 缺少基础食材时明确标出，并给出替代建议
  const noEgg = adjustRecipeIngredients(recipe, { available: ["西红柿"] });
  assert.equal(noEgg.canCook, false);
  assert.ok(noEgg.missing.some((item) => item.name === "鸡蛋"));
});

test("按现有食材推荐最匹配的菜谱，并支持解析食材输入", () => {
  assert.deepEqual(parsePantryInput("西红柿，鸡蛋、 葱 鸡蛋"), ["西红柿", "鸡蛋", "葱"]);
  const suggestions = suggestRecipesByPantry(["米饭", "鸡蛋", "葱", "胡萝卜"], { limit: 4 });
  assert.ok(suggestions.length > 0);
  assert.ok(suggestions.some((item) => item.recipe.id === "egg-fried-rice" || item.recipe.id === "tomato-egg"));
});

test("实时跟做本地兜底能推进、回退并判断结束", () => {
  const recipe = findKitchenRecipe("tomato-egg");
  const next = localCookCoachReply({ recipe, stepIndex: 0, message: "做好了，下一步", action: "done" });
  assert.equal(next.action, "continue");
  assert.equal(next.step_index, 1);
  const back = localCookCoachReply({ recipe, stepIndex: 2, action: "back" });
  assert.equal(back.step_index, 1);
  const done = localCookCoachReply({ recipe, stepIndex: recipe.steps.length - 1, action: "done" });
  assert.equal(done.action, "done");
  const repeat = localCookCoachReply({ recipe, stepIndex: 2, message: "我不知道火候够不够", action: "retry" });
  assert.equal(repeat.action, "retry");
  assert.equal(repeat.step_index, 2);
  assert.match(repeat.reply, /当前这一步/);
});

test("厨房搭子识别只命中厨房/烹饪相关搭子", () => {
  assert.equal(isKitchenBuddy({ name: "厨房搭子", slogan: "教你做菜", abilities: ["一周菜谱"] }), true);
  assert.equal(isKitchenBuddy({ name: "家庭医生搭子", abilities: ["健康档案", "轻护理"] }), false);
  assert.equal(isKitchenBuddy({ name: "摄影搭子", abilities: ["构图"] }), false);
});
