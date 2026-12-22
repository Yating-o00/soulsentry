// 厨房搭子 · 按条件推荐菜谱：用户描述家人近况或口味条件（感冒、爱吃甜食、减脂…），
// 给出带推荐理由的菜谱，点开即可看做法或直接开始跟做；AI 不可用时用本地规则兜底。
import React, { useState } from "react";
import { Loader2, Play, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard } from "./shared";
import KitchenRecipeDetail from "./KitchenRecipeDetail";
import {
  KITCHEN_CONDITIONS,
  KITCHEN_RECIPES,
  findKitchenRecipe,
  mergeKitchenCustomRecipes,
  recommendRecipesByCondition,
} from "@/lib/kitchen";

const SAFETY_NOTE = "以上为日常饮食参考；如有过敏、慢病、孕期或婴幼儿情况，请按医生建议调整。";

export default function KitchenRecommendPanel({ tint, pantry = [], kitchen, saveKitchen, onOpenModule }) {
  const accent = tint?.[2] || "#384877";
  const savedResult = kitchen.condition_result && typeof kitchen.condition_result === "object" ? kitchen.condition_result : null;
  const [input, setInput] = useState(() => String(savedResult?.query || ""));
  const [reply, setReply] = useState(() => String(savedResult?.reply || ""));
  const [tailored, setTailored] = useState(() => Boolean(savedResult?.tailored));
  const [failed, setFailed] = useState(() => Boolean(savedResult?.failed));
  const [results, setResults] = useState(() => {
    const list = Array.isArray(savedResult?.items) ? savedResult.items : [];
    const custom = Array.isArray(kitchen.custom_recipes) ? kitchen.custom_recipes : [];
    return list
      .map((item) => {
        const recipe = custom.find((entry) => entry.id === item.recipe_id)
          || findKitchenRecipe(item.recipe_id)
          || KITCHEN_RECIPES.find((entry) => entry.id === item.recipe_id);
        return recipe ? { recipe, reason: String(item.reason || "") } : null;
      })
      .filter(Boolean);
  });
  const [loading, setLoading] = useState(false);
  const [detailId, setDetailId] = useState("");

  const detailRecipe = detailId
    ? results.find((item) => item.recipe.id === detailId)?.recipe || findKitchenRecipe(detailId) || null
    : null;

  const applyResponse = (conditionText, data, localOnly = false) => {
    const recommendations = Array.isArray(data?.recommendations) ? data.recommendations : [];
    const generated = [];
    const seen = new Set();
    const nextResults = [];
    for (const rec of recommendations) {
      if (!rec || typeof rec !== "object") continue;
      let recipe = null;
      if (rec.custom && rec.recipe?.id && rec.recipe?.name) {
        recipe = { ...rec.recipe, custom: true };
        generated.push(recipe);
      } else {
        recipe = findKitchenRecipe(rec.recipe_id) || KITCHEN_RECIPES.find((entry) => entry.id === rec.recipe_id) || null;
      }
      if (!recipe || seen.has(recipe.id)) continue;
      seen.add(recipe.id);
      nextResults.push({ recipe, reason: String(rec.reason || recipe.intro || "") });
    }
    const nextReply = String(data?.reply || "");
    const nextTailored = Boolean(data?.tailored);
    const nextFailed = Boolean(data?.failed || localOnly);
    setReply(nextReply);
    setTailored(nextTailored);
    setFailed(nextFailed);
    setResults(nextResults);
    setDetailId("");
    saveKitchen({
      ...(generated.length > 0 ? { custom_recipes: mergeKitchenCustomRecipes(kitchen.custom_recipes, generated) } : {}),
      condition_result: {
        query: conditionText,
        reply: nextReply,
        items: nextResults.map((item) => ({ recipe_id: item.recipe.id, reason: item.reason })),
        tailored: nextTailored,
        failed: nextFailed,
        updated_at: new Date().toISOString(),
      },
    });
  };

  const submitCondition = async (textOverride) => {
    const condition = String(textOverride ?? input).trim().slice(0, 200);
    if (!condition) {
      toast.info("说说家里的情况，例如：家人感冒了、小孩最近爱吃甜食");
      return;
    }
    if (loading) return;
    if (textOverride != null) setInput(condition);
    setLoading(true);
    try {
      const data = await httpRequest("/api/kitchen/coach", {
        method: "POST",
        body: {
          mode: "condition",
          available_ingredients: pantry,
          servings: 2,
          user_message: condition,
        },
      });
      if (!Array.isArray(data?.recommendations) || data.recommendations.length === 0) {
        throw new Error("没有返回推荐菜谱");
      }
      applyResponse(condition, data, Boolean(data.failed));
    } catch (error) {
      console.warn("[kitchen/condition] AI 推荐失败，使用本地规则:", error?.message || error);
      const local = recommendRecipesByCondition(condition, { available: pantry, limit: 4 });
      const fallback = {
        reply: local.length > 0
          ? `按「${condition}」先挑了这几道：${local.map((item) => item.recipe.name).join("、")}。AI 暂时没接上，已先按本地规则推荐。`
          : "暂时没找到合适的菜，换个说法再试试。",
        recommendations: local.map(({ recipe, reason }) => ({ recipe_id: recipe.id, reason, custom: false })),
        failed: true,
        tailored: false,
      };
      applyResponse(condition, fallback, true);
    } finally {
      setLoading(false);
    }
  };

  if (detailRecipe) {
    return (
      <KitchenRecipeDetail
        recipe={detailRecipe}
        pantry={pantry}
        tint={tint}
        backLabel="返回推荐结果"
        onBack={() => setDetailId("")}
        onStartCook={() => {
          saveKitchen({ cook_recipe_id: detailRecipe.id, recipe_id: detailRecipe.id, cook_step_index: 0 });
          onOpenModule?.("实时跟做");
        }}
        onOpenRatio={() => {
          saveKitchen({ recipe_id: detailRecipe.id });
          onOpenModule?.("食材配比");
        }}
      />
    );
  }

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-900">
          <Sparkles className="h-3.5 w-3.5" style={{ color: accent }} /> 按条件推荐菜谱
        </div>
        <p className="mt-1 text-[9.5px] leading-relaxed text-stone-500">
          说说家里人的近况或口味条件，例如家人感冒了、小孩最近爱吃甜食、老人牙口不好、想减脂少油……会给每道菜说明推荐理由，点开就能跟着做。
        </p>
        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value.slice(0, 200))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submitCondition();
              }
            }}
            placeholder="例如：家人感冒了有点咳嗽，想吃清淡一点的"
            className="min-w-0 flex-1 rounded-full border border-stone-200 bg-white px-3 py-2 text-[11px] outline-none focus:border-[#384877]"
          />
          <button
            type="button"
            onClick={() => submitCondition()}
            disabled={loading || !input.trim()}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-3.5 text-[10px] font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: accent }}
          >
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} 推荐
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {KITCHEN_CONDITIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => submitCondition(item.text)}
              disabled={loading}
              className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 transition-colors hover:border-[#c9d5ef] hover:text-[#384877] disabled:opacity-50"
            >
              {item.label}
            </button>
          ))}
        </div>
        {pantry.length > 0 && (
          <p className="mt-2 text-[8.5px] text-stone-400">会结合你录入的 {pantry.length} 种现有食材优先推荐</p>
        )}
      </PanelCard>

      {reply && (
        <PanelCard>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#eef2fb] px-2 py-0.5 text-[8.5px] font-medium text-[#384877]">
              <Sparkles className="h-2.5 w-2.5" /> {tailored ? "搭子按条件定制" : "推荐结果"}
            </span>
            {failed && <span className="text-[8px] text-stone-400">本地推荐规则</span>}
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-stone-700">{reply}</p>
          <div className="mt-2 space-y-2">
            {results.map(({ recipe, reason }) => (
              <div key={recipe.id} className="rounded-2xl border border-stone-200 bg-white p-2.5">
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDetailId(recipe.id)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FAF9F7] text-xl"
                    aria-label={`查看 ${recipe.name} 做法`}
                  >
                    {recipe.emoji || "🍳"}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11.5px] font-semibold text-stone-800">{recipe.name}</span>
                      <span className="rounded-full bg-[#eef2fb] px-1.5 py-0.5 text-[8px] text-[#384877]">{recipe.cuisine}</span>
                      {recipe.custom && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] text-amber-700">AI 菜谱</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[8.5px] text-stone-400">
                      <span>{recipe.time_min} 分钟</span>
                      <span>· {recipe.difficulty}</span>
                      <span>· {recipe.servings} 人份</span>
                    </div>
                    {reason && <p className="mt-1 text-[9.5px] leading-relaxed text-[#4d6180]">推荐理由：{reason}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailId(recipe.id)}
                        className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 hover:border-[#c9d5ef]"
                      >
                        看做法
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveKitchen({ cook_recipe_id: recipe.id, recipe_id: recipe.id, cook_step_index: 0 });
                          onOpenModule?.("实时跟做");
                        }}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium text-white active:opacity-80"
                        style={{ backgroundColor: accent }}
                      >
                        <Play className="h-2.5 w-2.5" /> 开始跟做
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[8.5px] leading-relaxed text-stone-400">{SAFETY_NOTE}</p>
        </PanelCard>
      )}
    </div>
  );
}
