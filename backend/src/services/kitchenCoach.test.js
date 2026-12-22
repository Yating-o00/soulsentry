import test from "node:test";
import assert from "node:assert/strict";
import {
  buildKitchenCoachPrompt,
  sanitizeCoachResult,
  sanitizeKitchenRecipe,
} from "./kitchenCoach.js";
import { findKitchenRecipe } from "../../../shared/kitchenRecipes.js";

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
