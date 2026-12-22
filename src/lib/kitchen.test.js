import test from "node:test";
import assert from "node:assert/strict";
import {
  KITCHEN_CUISINES,
  KITCHEN_RECIPES,
  adjustRecipeIngredients,
  buildKitchenWeeklyMenu,
  findKitchenRecipe,
  findRecipeForQuery,
  getKitchenWeekInfo,
  isKitchenBuddy,
  localCookCoachReply,
  mergeKitchenCustomRecipes,
  parsePantryInput,
  recommendRecipesByCondition,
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

test("菜谱搜索覆盖更多菜系并支持常见叫法，任意菜名可找到或交给 AI 现搜", () => {
  const cuisines = new Set(KITCHEN_RECIPES.map((recipe) => recipe.cuisine));
  for (const name of ["日料", "韩餐", "东南亚", "印度菜", "西北菜", "云南菜", "素食", "早餐", "甜品"]) {
    assert.ok(cuisines.has(name), `缺少菜系：${name}`);
    assert.ok(KITCHEN_CUISINES.some((item) => item.id === name), `菜系筛选项缺少：${name}`);
  }
  assert.ok(KITCHEN_RECIPES.length >= 30);
  assert.ok(searchKitchenRecipes("泰国菜").some((recipe) => recipe.id === "tom-yum"));
  assert.ok(searchKitchenRecipes("", "日本菜").some((recipe) => recipe.id === "teriyaki-chicken"));
  assert.ok(searchKitchenRecipes("", "甜品").every((recipe) => recipe.cuisine === "甜品"));
  assert.equal(findRecipeForQuery("想吃新疆菜")?.id, "da-pan-ji");
  assert.equal(findRecipeForQuery("搜索日式照烧鸡腿的做法")?.id, "teriyaki-chicken");
  assert.equal(findRecipeForQuery("佛跳墙"), null);
});

test("每周菜单以自然周为单位更新，周一到周日齐全且同一周保持稳定", () => {
  const tuesday = new Date("2026-12-22T10:00:00+08:00");
  const sunday = new Date("2026-12-27T22:00:00+08:00");
  const nextMonday = new Date("2026-12-28T08:00:00+08:00");
  const info = getKitchenWeekInfo(tuesday);
  assert.equal(info.start_date, "2026-12-21");
  assert.equal(info.end_date, "2026-12-27");
  assert.equal(info.today_index, 1);

  const menu = buildKitchenWeeklyMenu(tuesday);
  const sameWeek = buildKitchenWeeklyMenu(sunday);
  const nextWeek = buildKitchenWeeklyMenu(nextMonday);
  assert.equal(menu.week_key, "2026-12-21");
  assert.deepEqual(menu.days.map((day) => day.weekday), ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]);
  assert.equal(menu.days.length, 7);
  assert.equal(menu.days[1].is_today, true);
  assert.ok(menu.days.every((day) => day.recipes.length >= 2));
  assert.ok(menu.days.every((day) => day.recipes.every((item) => findKitchenRecipe(item.id))));
  assert.equal(menu.week_key, sameWeek.week_key);
  assert.deepEqual(
    menu.days.map((day) => day.recipes.map((item) => item.id)),
    sameWeek.days.map((day) => day.recipes.map((item) => item.id))
  );
  assert.equal(nextWeek.week_key, "2026-12-28");
  assert.notDeepEqual(
    menu.days.map((day) => day.recipes.map((item) => item.id)),
    nextWeek.days.map((day) => day.recipes.map((item) => item.id))
  );
  const upcoming = buildKitchenWeeklyMenu(tuesday, { offsetWeeks: 1 });
  assert.equal(upcoming.week_key, "2026-12-28");
  assert.equal(upcoming.is_current_week, false);
  assert.equal(upcoming.days.some((day) => day.is_today), false);
  assert.notDeepEqual(
    menu.days.map((day) => day.recipes.map((item) => item.id)),
    upcoming.days.map((day) => day.recipes.map((item) => item.id))
  );
  const lastWeek = buildKitchenWeeklyMenu(tuesday, { offsetWeeks: -1 });
  assert.equal(lastWeek.is_current_week, false);
  assert.equal(lastWeek.offset_weeks, -1);
});

test("按条件推荐菜谱：感冒、小孩爱吃甜食、减脂等场景给出对应菜品和理由", () => {
  const cold = recommendRecipesByCondition("家人感冒了，有点咳嗽没胃口", { limit: 4 });
  assert.ok(cold.length >= 3);
  assert.ok(cold.some(({ recipe }) => ["ginger-scallion-soup", "century-egg-congee", "seaweed-egg-soup"].includes(recipe.id)));
  assert.ok(cold.every((item) => item.reason && item.reason.length > 4));

  const sweet = recommendRecipesByCondition("小孩最近特别爱吃甜食", { limit: 4 });
  assert.ok(sweet.length >= 3);
  assert.ok(sweet.some(({ recipe }) => ["banana-oat-pancake", "pear-snow-fungus", "milk-steamed-egg", "lychee-pork"].includes(recipe.id)));
  assert.ok(sweet.some((item) => /天然甜|不加糖|少放|减半|不加冰糖|少糖/.test(item.reason)));

  const diet = recommendRecipesByCondition("最近在减脂，想少油低脂", { limit: 4 });
  assert.ok(diet.some(({ recipe }) => ["steamed-bass", "white-cut-chicken", "longjing-shrimp", "garlic-broccoli"].includes(recipe.id)));
  assert.ok(diet.every((item) => /减脂|低脂|少油|低油|蛋白|高纤维|热量|脂肪|清蒸|不油炸/.test(item.reason)));

  const general = recommendRecipesByCondition("今天随便吃点什么", { limit: 3 });
  assert.equal(general.length, 3);
  assert.ok(general.every((item) => item.reason));
  assert.deepEqual(recommendRecipesByCondition(""), []);
});

test("自创菜谱合并按 id 去重并限制数量", () => {
  const merged = mergeKitchenCustomRecipes(
    [{ id: "a", name: "旧菜" }, { id: "b", name: "保留菜" }],
    [{ id: "a", name: "新菜" }, { id: "c", name: "新菜二" }],
    5
  );
  assert.deepEqual(merged.map((item) => item.name), ["新菜", "新菜二", "保留菜"]);
  const limited = mergeKitchenCustomRecipes([], Array.from({ length: 15 }, (_, index) => ({ id: `r${index}`, name: `菜${index}` })), 10);
  assert.equal(limited.length, 10);
});
