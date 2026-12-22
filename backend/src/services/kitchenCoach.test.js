import test from "node:test";
import assert from "node:assert/strict";
import {
  buildKitchenCoachPrompt,
  buildKitchenConditionPrompt,
  sanitizeCoachResult,
  sanitizeConditionResult,
  sanitizeKitchenRecipe,
} from "./kitchenCoach.js";
import { findKitchenRecipe, recommendRecipesByCondition } from "../../../shared/kitchenRecipes.js";

test("AI 生成的临时菜谱会被清洗成可执行结构", () => {
  const recipe = sanitizeKitchenRecipe({
    name: " 番茄鸡蛋盖饭 ",
    cuisine: "家常",
    emoji: "🍅",
    animation: "sizzle",
    time_min: 15,
    difficulty: "入门",
    servings: 2,
    intro: "简单快手",
    ingredients: [
      { name: "西红柿", amount: 2, unit: "个" },
      { name: "鸡蛋", amount: 2, unit: "个", optional: false },
      { name: "", amount: 1, unit: "g" },
    ],
    steps: [
      { title: "炒蛋", action: "鸡蛋打散炒熟盛出", time: "2 分钟", tip: "别炒老", visual: "sizzle" },
      { title: "炒番茄", action: "番茄炒出汁后倒回鸡蛋", time: "3 分钟", visual: "mix" },
    ],
    tips: ["少油也可以"],
  });
  assert.equal(recipe.name, "番茄鸡蛋盖饭");
  assert.equal(recipe.ingredients.length, 2);
  assert.equal(recipe.steps.length, 2);
  assert.equal(recipe.steps[0].visual, "sizzle");
  assert.equal(recipe.custom, true);
  assert.equal(sanitizeKitchenRecipe({ name: "", ingredients: [], steps: [] }), null);
});

test("实时跟做结果会限制步骤范围并回退到本地提醒", () => {
  const recipe = findKitchenRecipe("tomato-egg");
  const result = sanitizeCoachResult({
    action: "continue",
    reply: "很好，接着炒番茄。",
    step_index: 99,
    tip: "番茄炒出汁",
  }, {
    recipe,
    stepIndex: 1,
    action: "done",
    adjusted: {
      reminders: ["没有葱可以不放"],
      missing: [],
      optionalMissing: [{ name: "葱", amountText: "1根", reminder: "没有葱可以不放" }],
    },
  });
  assert.equal(result.action, "continue");
  assert.equal(result.step_index, recipe.steps.length - 1);
  assert.match(result.reply, /接着炒番茄/);
  assert.equal(result.reminders[0], "没有葱可以不放");

  const fallback = sanitizeCoachResult({ action: "invalid", step_index: -3 }, {
    recipe,
    stepIndex: 1,
    action: "done",
    adjusted: null,
  });
  assert.equal(fallback.action, "continue");
  assert.equal(fallback.step_index, 2);
  assert.ok(fallback.reply.length > 0);
});

test("跟做提示词带当前步骤、现有食材与缺失替代提醒", () => {
  const recipe = findKitchenRecipe("tomato-egg");
  const prompt = buildKitchenCoachPrompt({
    mode: "step",
    recipe,
    availableIngredients: ["西红柿", "鸡蛋", "盐", "油"],
    stepIndex: 1,
    userMessage: "我没有葱，可以把蛋炒老一点吗？",
  });
  assert.match(prompt, /当前步骤：第 2\/4 步「炒鸡蛋」/);
  assert.match(prompt, /用户现有食材：西红柿、鸡蛋/);
  assert.match(prompt, /可选食材/);
  assert.match(prompt, /没有葱可以不放/);
  assert.match(prompt, /我没有葱/);

  const ratio = buildKitchenCoachPrompt({ mode: "ratio", recipe, availableIngredients: ["西红柿", "鸡蛋"], servings: 4, userMessage: "没有葱怎么办" });
  assert.match(ratio, /当前份量：4 人份/);
});

test("AI 生成的菜谱 id 不会覆盖内置菜谱", () => {
  const recipe = sanitizeKitchenRecipe({
    id: "tomato-egg",
    name: "升级版番茄炒蛋",
    cuisine: "家常",
    ingredients: [{ name: "西红柿", amount: 2, unit: "个" }, { name: "鸡蛋", amount: 3, unit: "个" }],
    steps: [{ title: "炒蛋", action: "炒熟", visual: "sizzle" }],
  });
  assert.notEqual(recipe.id, "tomato-egg");
  assert.ok(recipe.id.startsWith("ai_"));
  assert.equal(recipe.custom, true);
});

test("菜谱搜索提示词带上菜系/菜名诉求与更多参考菜谱", () => {
  const prompt = buildKitchenCoachPrompt({
    mode: "recipe",
    availableIngredients: ["鸡蛋"],
    userMessage: "请搜索并给出「泰国菜」的完整菜谱做法，包含食材用量和步骤。",
  });
  assert.match(prompt, /泰国菜/);
  assert.match(prompt, /泰式冬阴功汤（东南亚）/);
});

test("按条件推荐会复用内置菜谱、清洗新菜谱并保持可跟做结构", () => {
  const local = recommendRecipesByCondition("家人感冒了", { limit: 4 });
  const prompt = buildKitchenConditionPrompt({
    condition: "家人感冒了",
    availableIngredients: ["鸡蛋", "葱"],
    servings: 2,
    localSuggestions: local,
  });
  assert.match(prompt, /家人感冒了/);
  assert.match(prompt, /现有食材：鸡蛋、葱/);
  assert.match(prompt, /生姜葱白红糖汤/);

  const result = sanitizeConditionResult({
    reply: "感冒时吃点清淡温热的。",
    recommendations: [
      { recipe_id: "ginger-scallion-soup", reason: "暖身发汗" },
      { recipe_id: "ginger-scallion-soup", reason: "重复的会被去掉" },
      {
        reason: "补充蛋白又不油腻",
        recipe: {
          name: "清汤鸡蛋面",
          cuisine: "家常",
          emoji: "🍜",
          time_min: 15,
          ingredients: [{ name: "面条", amount: 150, unit: "g" }, { name: "鸡蛋", amount: 1, unit: "个" }],
          steps: [
            { title: "煮面", action: "面条煮到断生", visual: "boil" },
            { title: "卧蛋", action: "打入鸡蛋煮熟，加少许盐", visual: "boil" },
          ],
        },
      },
    ],
  }, { condition: "家人感冒了" });
  assert.equal(result.reply, "感冒时吃点清淡温热的。");
  assert.equal(result.recommendations.length, 2);
  assert.equal(result.recommendations[0].recipe_id, "ginger-scallion-soup");
  assert.equal(result.recommendations[0].custom, false);
  assert.equal(result.recommendations[1].custom, true);
  assert.equal(result.recommendations[1].recipe.name, "清汤鸡蛋面");
  assert.equal(result.recommendations[1].recipe.steps.length, 2);
  assert.match(result.recommendations[1].reason, /补充蛋白/);

  const empty = sanitizeConditionResult({ recommendations: [] }, { condition: "测试", fallback: { reply: "兜底", recommendations: [] } });
  assert.equal(empty.reply, "兜底");
});
