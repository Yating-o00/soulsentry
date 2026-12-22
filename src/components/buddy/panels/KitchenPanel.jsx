// 厨房搭子：菜谱库、实时跟做（Agent 实时调整步骤）、食材配比（按现有食材调整并提醒替代）、
// 以及心得广场 / 创意发明 / 商家后厨。交互尽量简单：短文字 + 动画 + 一两个按钮。
import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle, ArrowLeft, ArrowRight, CalendarDays, Check, ChefHat, Clock3, Loader2, Minus, Play, Plus, RotateCcw,
  Search, Send, ShoppingCart, Sparkles, Trash2, Users,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, useBuddyState } from "./shared";
import { VoiceTextarea } from "./VoiceInput";
import KitchenCookAnimation from "./KitchenCookAnimation";
import KitchenCommunityPanel from "./KitchenCommunityPanel";
import KitchenRecipeDetail from "./KitchenRecipeDetail";
import KitchenWeeklyPanel from "./KitchenWeeklyPanel";
import KitchenRecommendPanel from "./KitchenRecommendPanel";
import {
  KITCHEN_CUISINES,
  KITCHEN_RECIPES,
  adjustRecipeIngredients,
  findKitchenRecipe,
  findRecipeForQuery,
  localCookCoachReply,
  mergeKitchenCustomRecipes,
  parsePantryInput,
  searchKitchenRecipes,
  suggestRecipesByPantry,
} from "@/lib/kitchen";

const QUICK_PANTRY = ["鸡蛋", "西红柿", "土豆", "青椒", "米饭", "葱", "牛肉", "豆腐", "鸡胸肉", "蒜"];
const QUICK_COOK_ASKS = ["我没有葱怎么办？", "可以少放油吗？", "这一步顺序好像反了", "火候怎么判断？"];
const STEP_ACTION_LABEL = { continue: "继续", retry: "先调整", adjust: "已调整", done: "完成" };

function IngredientLine({ item, tint, onShop }) {
  const accent = tint?.[2] || "#384877";
  const missing = item.status === "missing";
  const optionalMissing = item.status === "optional_missing";
  return (
    <div className={`rounded-xl border px-2.5 py-2 ${missing ? "border-amber-200 bg-amber-50/70" : optionalMissing ? "border-[#dce5f3] bg-[#f7f9fd]" : "border-stone-100 bg-[#FAF9F7]"}`}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-stone-800">{item.name}</span>
          <span className="text-[10px] text-stone-600">{item.amountText}</span>
          {item.optional && <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-400">可选</span>}
          {item.has && !item.assumed && <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8px] text-emerald-700">已有</span>}
          {item.assumed && <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[8px] text-stone-500">基础常备</span>}
          {missing && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[8px] text-amber-800">缺少</span>}
          {optionalMissing && <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-[#384877]">可省略 / 替代</span>}
        </div>
        {!item.has && onShop && (
          <button type="button" onClick={() => onShop(item.name)} className="inline-flex min-h-[24px] items-center gap-0.5 rounded-full border border-stone-200 bg-white px-2 text-[8.5px] text-stone-500 hover:border-stone-300">
            <ShoppingCart className="h-2.5 w-2.5" /> 采购
          </button>
        )}
      </div>
      {(missing || optionalMissing) && item.reminder && (
        <p className={`mt-1 text-[9px] leading-relaxed ${missing ? "text-amber-800" : "text-[#384877]"}`}>{item.reminder}</p>
      )}
      {!item.has && item.optional && !item.reminder && item.note && (
        <p className="mt-1 text-[9px] leading-relaxed text-stone-500">{item.note}</p>
      )}
      {item.note && item.has && <p className="mt-0.5 text-[8.5px] leading-relaxed text-stone-400">{item.note}</p>}
    </div>
  );
}

function RecipeLibrary({ tint, pantry, kitchen, saveKitchen, onOpenModule }) {
  const accent = tint?.[2] || "#384877";
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("all");
  const [view, setView] = useState(() => (kitchen.recipe_view === "recommend" ? "recommend" : "search"));
  const [detailId, setDetailId] = useState(() => String(kitchen.recipe_detail_id || ""));
  const [aiSearching, setAiSearching] = useState(false);
  const customRecipes = useMemo(
    () => (Array.isArray(kitchen.custom_recipes) ? kitchen.custom_recipes : []),
    [kitchen.custom_recipes]
  );
  const allRecipes = useMemo(() => [...customRecipes, ...KITCHEN_RECIPES], [customRecipes]);
  const recipes = useMemo(
    () => searchKitchenRecipes(query, cuisine, allRecipes),
    [allRecipes, query, cuisine]
  );
  const detail = detailId ? allRecipes.find((item) => item.id === detailId) || findKitchenRecipe(detailId) : null;

  useEffect(() => {
    if (kitchen.recipe_detail_id) setDetailId(String(kitchen.recipe_detail_id));
  }, [kitchen.recipe_detail_id]);
  useEffect(() => {
    if (kitchen.recipe_view === "search" || kitchen.recipe_view === "recommend") setView(kitchen.recipe_view);
  }, [kitchen.recipe_view]);

  const openDetail = (id) => {
    setDetailId(id);
    saveKitchen({ recipe_detail_id: id, ...(id ? { recipe_id: id } : {}) });
  };
  const closeDetail = () => {
    setDetailId("");
    saveKitchen({ recipe_detail_id: "" });
  };
  const switchView = (next) => {
    setView(next);
    saveKitchen({ recipe_view: next });
  };
  const startCook = (recipe) => {
    saveKitchen({ cook_recipe_id: recipe.id, recipe_id: recipe.id, cook_step_index: 0 });
    onOpenModule?.("实时跟做");
  };
  const openRatio = (recipe) => {
    saveKitchen({ recipe_id: recipe.id });
    onOpenModule?.("食材配比");
  };

  const searchWithAI = async () => {
    if (aiSearching) return;
    const keyword = query.trim();
    const cuisineLabel = cuisine !== "all" ? cuisine : "";
    const target = keyword || cuisineLabel;
    if (!target) {
      toast.info("先输入想找的菜系或菜名，例如：泰国菜、水煮肉片");
      return;
    }
    setAiSearching(true);
    const ask = `请搜索并给出「${keyword || cuisineLabel}」${keyword && cuisineLabel && !keyword.includes(cuisineLabel) ? `（${cuisineLabel}）` : ""}的完整菜谱做法，包含食材用量和步骤。`;
    try {
      const result = await httpRequest("/api/kitchen/coach", {
        method: "POST",
        body: { mode: "recipe", available_ingredients: pantry, user_message: ask },
      });
      const generated = result?.recipe;
      if (!generated?.id) throw new Error("没有返回菜谱");
      if (findKitchenRecipe(generated.id)) {
        setDetailId(generated.id);
        setView("search");
        saveKitchen({ recipe_detail_id: generated.id, recipe_id: generated.id, recipe_view: "search" });
        toast.success(`找到「${generated.name}」的做法`);
        return;
      }
      const normalized = {
        ...generated,
        custom: true,
        cuisine: generated.cuisine || cuisineLabel || "家常",
      };
      const nextCustom = mergeKitchenCustomRecipes(customRecipes, [normalized]);
      saveKitchen({ custom_recipes: nextCustom, recipe_detail_id: normalized.id, recipe_id: normalized.id, recipe_view: "search" });
      setView("search");
      setDetailId(normalized.id);
      toast.success(`已为你找到「${normalized.name}」的做法`);
    } catch (error) {
      const fallback = findRecipeForQuery(keyword || cuisineLabel);
      if (fallback) {
        setDetailId(fallback.id);
        setView("search");
        saveKitchen({ recipe_detail_id: fallback.id, recipe_id: fallback.id, recipe_view: "search" });
        toast.info(`AI 暂时没返回，先为你打开「${fallback.name}」`);
      } else {
        toast.error(error?.data?.message || error?.message || "暂时没找到这道菜，换个说法再试试");
      }
    } finally {
      setAiSearching(false);
    }
  };

  if (detail) {
    return (
      <KitchenRecipeDetail
        recipe={detail}
        pantry={pantry}
        tint={tint}
        onBack={closeDetail}
        onStartCook={() => startCook(detail)}
        onOpenRatio={() => openRatio(detail)}
      />
    );
  }

  const aiTargetLabel = query.trim() || (cuisine !== "all" ? cuisine : "");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-stone-900">
          <ChefHat className="h-4 w-4" style={{ color: accent }} /> 菜谱
        </div>
        <div className="flex rounded-full border border-stone-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => switchView("search")}
            className={`rounded-full px-3 py-1 text-[9.5px] transition-colors ${view === "search" ? "font-semibold text-white" : "text-stone-500"}`}
            style={view === "search" ? { backgroundColor: accent } : undefined}
          >
            搜菜谱
          </button>
          <button
            type="button"
            onClick={() => switchView("recommend")}
            className={`rounded-full px-3 py-1 text-[9.5px] transition-colors ${view === "recommend" ? "font-semibold text-white" : "text-stone-500"}`}
            style={view === "recommend" ? { backgroundColor: accent } : undefined}
          >
            按条件推荐
          </button>
        </div>
      </div>

      {view === "recommend" ? (
        <KitchenRecommendPanel tint={tint} pantry={pantry} kitchen={kitchen} saveKitchen={saveKitchen} onOpenModule={onOpenModule} />
      ) : (
        <>
          <PanelCard>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11.5px] font-semibold text-stone-800">菜谱库</div>
              <span className="text-[9px] text-stone-400">{recipes.length} 道 · {KITCHEN_CUISINES.length - 1} 类菜系</span>
            </div>
            <div className="mt-2 flex items-center rounded-full border border-stone-200 bg-white px-3">
              <Search className="h-3.5 w-3.5 text-stone-300" />
              <input value={query} onChange={(event) => setQuery(event.target.value.slice(0, 60))} placeholder="搜菜系、菜名或食材，例如：泰国菜、冬阴功、豆腐…" className="min-w-0 flex-1 bg-transparent px-2 py-2 text-[11px] outline-none" />
              {query && <button type="button" onClick={() => setQuery("")} className="text-[9px] text-stone-400">清空</button>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {KITCHEN_CUISINES.map((item) => (
                <button key={item.id} type="button" onClick={() => setCuisine(item.id)} className={`rounded-full border px-2.5 py-1 text-[9px] transition-colors ${cuisine === item.id ? "border-transparent text-white" : "border-stone-200 bg-white text-stone-500 hover:border-stone-300"}`} style={cuisine === item.id ? { backgroundColor: accent } : undefined}>
                  {item.label}
                </button>
              ))}
            </div>
            {aiTargetLabel ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
                <span className="text-[9px] leading-relaxed text-stone-500">库里没有满意的菜系？让搭子按「{aiTargetLabel}」现搜一道完整做法。</span>
                <button
                  type="button"
                  onClick={searchWithAI}
                  disabled={aiSearching}
                  className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-2.5 text-[9px] font-medium text-[#384877] disabled:opacity-50"
                >
                  {aiSearching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} AI 搜「{aiTargetLabel}」菜谱
                </button>
              </div>
            ) : (
              <p className="mt-2 text-[8.5px] leading-relaxed text-stone-400">输入任意菜系或菜名后，可以让搭子现搜并生成可跟做的菜谱。</p>
            )}
          </PanelCard>

          {recipes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-200 bg-white px-4 py-6 text-center">
              <p className="text-[10px] text-stone-400">没有找到匹配的菜谱，换个菜名或食材试试</p>
              <button
                type="button"
                onClick={searchWithAI}
                disabled={aiSearching || !aiTargetLabel}
                className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-full px-3.5 text-[9.5px] font-medium text-white disabled:opacity-40"
                style={{ backgroundColor: accent }}
              >
                {aiSearching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} 让搭子现做「{aiTargetLabel || "这道菜"}」
              </button>
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {recipes.map((recipe) => (
                <button key={recipe.id} type="button" onClick={() => openDetail(recipe.id)} className="group flex gap-2.5 rounded-2xl border border-stone-200 bg-white p-2.5 text-left transition-colors hover:border-[#c9d5ef]">
                  <div className="w-24 shrink-0">
                    <KitchenCookAnimation animation={recipe.animation} emoji={recipe.emoji} compact paused />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="truncate text-[11.5px] font-semibold text-stone-800">{recipe.name}</span>
                      <span className="rounded-full bg-[#eef2fb] px-1.5 py-0.5 text-[8px] text-[#384877]">{recipe.cuisine}</span>
                      {recipe.custom && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] text-amber-700">AI 菜谱</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[8.5px] text-stone-400">
                      <span>{recipe.time_min} 分钟</span>
                      <span>· {recipe.difficulty}</span>
                      <span>· {recipe.servings} 人份</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[9px] leading-relaxed text-stone-500">{recipe.intro}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(recipe.tags || []).slice(0, 2).map((tag) => <span key={tag} className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] text-stone-500">{tag}</span>)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RealtimeCook({ tint, pantry, kitchen, saveKitchen, onOpenModule }) {
  const accent = tint?.[2] || "#384877";
  const customRecipes = Array.isArray(kitchen.custom_recipes) ? kitchen.custom_recipes : [];
  const allRecipes = useMemo(() => [...customRecipes, ...KITCHEN_RECIPES], [customRecipes]);
  const cookRecipeId = kitchen.cook_recipe_id || kitchen.recipe_id || KITCHEN_RECIPES[0].id;
  const recipe = allRecipes.find((item) => item.id === cookRecipeId) || findKitchenRecipe(cookRecipeId) || KITCHEN_RECIPES[0];
  const steps = recipe.steps || [];
  const servings = Number(kitchen.cook_servings) || recipe.servings || 2;
  const adjusted = useMemo(() => adjustRecipeIngredients(recipe, { available: pantry, servings }), [recipe, pantry, servings]);
  const [stepIndex, setStepIndex] = useState(() => Math.max(0, Math.min(steps.length - 1, Number(kitchen.cook_step_index) || 0)));
  const [coach, setCoach] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setStepIndex(Math.max(0, Math.min(steps.length - 1, Number(kitchen.cook_step_index) || 0)));
    setCoach(null);
    setHistory([]);
    setMessage("");
    setDone(false);
  }, [recipe.id, steps.length]);

  const currentStep = steps[Math.max(0, Math.min(steps.length - 1, stepIndex))] || null;

  const finishWithFallback = (action, text) => {
    const local = localCookCoachReply({ recipe, stepIndex, message: text, action });
    const reminders = adjustRecipeIngredients(recipe, { available: pantry, servings }).reminders;
    const result = {
      ...local,
      reminders,
      reply: action === "done" && local.action === "done"
        ? `${local.reply}`
        : /没有|缺/.test(text) && reminders.length > 0
          ? `${reminders[0]}。${local.reply}`
          : local.reply,
      failed: true,
    };
    setCoach(result);
    if (local.action === "done") setDone(true);
    else {
      setStepIndex(local.step_index);
      saveKitchen({ cook_step_index: local.step_index });
    }
    setHistory((current) => [...current, { role: "user", content: text }, { role: "assistant", content: result.reply }].slice(-8));
    setMessage("");
  };

  const sendCoach = async ({ action = "done", text = "" } = {}) => {
    if (loading) return;
    const userText = String(text || message || (action === "back" ? "我想回到上一步" : action === "done" ? "我已经完成当前步骤，下一步怎么做？" : "")).trim();
    if (!userText) {
      toast.info("说说你刚才做了什么，或直接点「我做好了」");
      return;
    }
    if (action === "back") {
      const prev = Math.max(0, stepIndex - 1);
      setStepIndex(prev);
      saveKitchen({ cook_step_index: prev });
      setDone(false);
      setCoach({ action: "retry", reply: `回到第 ${prev + 1} 步：${steps[prev]?.title || ""}`, tip: steps[prev]?.tip || "", reminders: [] });
      return;
    }
    setLoading(true);
    try {
      const result = await httpRequest("/api/kitchen/coach", {
        method: "POST",
        body: {
          mode: "step",
          recipe_id: recipe.id,
          recipe,
          available_ingredients: pantry,
          servings,
          step_index: stepIndex,
          user_message: userText,
          history: history.slice(-6),
        },
      });
      const nextIndex = Number.isFinite(Number(result.step_index))
        ? Math.max(0, Math.min(steps.length - 1, Number(result.step_index)))
        : stepIndex;
      const finished = result.action === "done";
      setCoach(result);
      setDone(finished);
      setStepIndex(nextIndex);
      saveKitchen({ cook_step_index: nextIndex });
      setHistory((current) => [...current, { role: "user", content: userText }, { role: "assistant", content: result.reply }].slice(-8));
      setMessage("");
    } catch (error) {
      console.warn("[kitchen/cook] AI 调整失败，使用本地提示:", error?.message || error);
      finishWithFallback(/下一步|继续|做好|完成/.test(userText) ? "done" : "question", userText);
    } finally {
      setLoading(false);
    }
  };

  const switchRecipe = (id) => {
    const next = allRecipes.find((item) => item.id === id);
    saveKitchen({ cook_recipe_id: id, cook_step_index: 0, ...(next ? { recipe_id: id } : {}) });
    setStepIndex(0);
    setDone(false);
  };

  const resetCook = () => {
    setStepIndex(0);
    setCoach(null);
    setDone(false);
    setHistory([]);
    saveKitchen({ cook_step_index: 0 });
  };

  const stepProgress = steps.length > 0 ? Math.round(((Math.min(stepIndex, steps.length - 1) + 1) / steps.length) * 100) : 0;

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-stone-900">
            <Play className="h-4 w-4" style={{ color: accent }} /> 实时跟做
          </div>
          <select value={recipe.id} onChange={(event) => switchRecipe(event.target.value)} className="max-w-[180px] rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9.5px] text-stone-600 outline-none">
            {allRecipes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>

        <div className="mt-2.5 grid gap-3 sm:grid-cols-[1fr_1.1fr]">
          <div>
            <KitchenCookAnimation
              animation={currentStep?.visual || recipe.animation}
              emoji={recipe.emoji}
              label={currentStep?.title || recipe.name}
              paused={loading}
            />
            <div className="mt-2 flex items-center justify-between gap-2 text-[9px] text-stone-400">
              <span>第 {Math.min(stepIndex + 1, steps.length)} / {steps.length} 步</span>
              <span>{recipe.name} · {servings} 人份</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${done ? 100 : stepProgress}%`, backgroundColor: accent }} />
            </div>
          </div>

          <div className="min-w-0">
            {currentStep ? (
              <div className="rounded-2xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold text-white" style={{ backgroundColor: accent }}>{stepIndex + 1}</span>
                  <span className="text-[12px] font-semibold text-stone-800">{currentStep.title}</span>
                  {currentStep.time && <span className="rounded-full bg-white px-2 py-0.5 text-[8.5px] text-stone-500">{currentStep.time}</span>}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-700">{currentStep.action}</p>
                {currentStep.tip && <p className="mt-1 rounded-xl bg-white px-2.5 py-1.5 text-[9.5px] leading-relaxed text-[#384877]">小提示：{currentStep.tip}</p>}
              </div>
            ) : (
              <div className="rounded-2xl border border-stone-200 bg-[#FAF9F7] px-3 py-3 text-[10px] text-stone-500">这道菜还没有步骤</div>
            )}

            {(adjusted.missing.length > 0 || adjusted.optionalMissing.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {adjusted.optionalMissing.map((item) => (
                  <span key={item.name} className="rounded-full border border-[#dce5f3] bg-white px-2 py-0.5 text-[8.5px] text-[#384877]">
                    {item.name}：{item.substitute || "可省略，直接继续"}
                  </span>
                ))}
                {adjusted.missing.map((item) => (
                  <span key={item.name} className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[8.5px] text-amber-800">
                    缺 {item.name}{item.substitute ? `：${item.substitute}` : ""}
                  </span>
                ))}
              </div>
            )}

            {coach && (
              <div className={`mt-2 rounded-2xl border px-3 py-2 ${coach.failed ? "border-stone-200 bg-[#FAF9F7]" : "border-[#c9d5ef] bg-white"}`}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#eef2fb] px-2 py-0.5 text-[8.5px] font-medium text-[#384877]">
                    <Sparkles className="h-2.5 w-2.5" /> {STEP_ACTION_LABEL[coach.action] || "教练提示"}
                  </span>
                  {coach.failed && <span className="text-[8px] text-stone-400">本地步骤提示</span>}
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-stone-700">{coach.reply}</p>
                {coach.tip && <p className="mt-1 text-[9px] leading-relaxed text-[#384877]">要点：{coach.tip}</p>}
                {(coach.reminders || []).length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {coach.reminders.map((item, index) => <p key={index} className="text-[8.5px] leading-relaxed text-amber-700">· {item}</p>)}
                  </div>
                )}
              </div>
            )}

            {done && (
              <div className="mt-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800"><Check className="h-3.5 w-3.5" /> 这道菜完成啦</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <button type="button" onClick={resetCook} className="rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[9px] text-emerald-700">再做一次</button>
                  <button type="button" onClick={() => { saveKitchen({ recipe_id: recipe.id }); onOpenModule?.("菜谱"); }} className="rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[9px] text-emerald-700">看完整菜谱</button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => sendCoach({ action: "back" })} disabled={loading || stepIndex <= 0} className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-[10px] text-stone-500 disabled:opacity-40">
            <ArrowLeft className="h-3 w-3" /> 上一步
          </button>
          <button type="button" onClick={() => sendCoach({ action: "done", text: "我已经完成当前步骤，下一步怎么做？" })} disabled={loading} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-[10.5px] font-semibold text-white active:opacity-80 disabled:opacity-50" style={{ backgroundColor: accent }}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />} 我做好了 · 下一步
          </button>
          <button type="button" onClick={resetCook} disabled={loading} className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-[10px] text-stone-500">
            <RotateCcw className="h-3 w-3" /> 重新开始
          </button>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_COOK_ASKS.map((item) => (
            <button key={item} type="button" onClick={() => sendCoach({ text: item })} disabled={loading} className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500 hover:border-[#c9d5ef] hover:text-[#384877] disabled:opacity-50">
              {item}
            </button>
          ))}
        </div>
        <div className="mt-2">
          <VoiceTextarea
            value={message}
            onChange={(value) => setMessage(String(value || "").slice(0, 300))}
            rows={2}
            maxLength={300}
            placeholder="告诉我你刚才做了什么，或遇到什么状况（如：我先炒了蛋、没有葱、锅太干…）"
            inputClassName="text-[11px]"
          />
          <div className="mt-1.5 flex justify-end">
            <button type="button" onClick={() => sendCoach({ text: message })} disabled={loading || !message.trim()} className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-3 text-[10px] font-medium text-[#384877] disabled:opacity-40">
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} 问教练调整
            </button>
          </div>
        </div>

        {steps.length > 0 && (
          <div className="mt-3 border-t border-stone-100 pt-2.5">
            <div className="text-[9px] font-medium text-stone-400">全部步骤</div>
            <div className="mt-1.5 space-y-1">
              {steps.map((step, index) => (
                <div key={`${step.title}-${index}`} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-[9.5px] ${index === stepIndex ? "bg-[#f6f8fd] font-medium text-[#384877]" : index < stepIndex ? "text-stone-400" : "text-stone-500"}`}>
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] ${index === stepIndex ? "bg-[#384877] text-white" : index < stepIndex ? "bg-emerald-100 text-emerald-700" : "bg-stone-100 text-stone-400"}`}>
                    {index < stepIndex ? "✓" : index + 1}
                  </span>
                  <span className="truncate">{step.title}</span>
                  {step.time && <span className="ml-auto shrink-0 text-[8px] text-stone-400">{step.time}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </PanelCard>
    </div>
  );
}

function IngredientRatio({ tint, pantry, kitchen, saveKitchen, onOpenModule }) {
  const accent = tint?.[2] || "#384877";
  const customRecipes = Array.isArray(kitchen.custom_recipes) ? kitchen.custom_recipes : [];
  const allRecipes = useMemo(() => [...customRecipes, ...KITCHEN_RECIPES], [customRecipes]);
  const savedRecipeId = kitchen.recipe_id || KITCHEN_RECIPES[0].id;
  const recipe = allRecipes.find((item) => item.id === savedRecipeId) || findKitchenRecipe(savedRecipeId) || KITCHEN_RECIPES[0];
  const [pantryInput, setPantryInput] = useState("");
  const [servings, setServings] = useState(() => Number(kitchen.ratio_servings) || recipe.servings || 2);
  const [coach, setCoach] = useState(null);
  const [asking, setAsking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [proceeded, setProceeded] = useState(false);
  const shoppingList = Array.isArray(kitchen.shopping_list) ? kitchen.shopping_list : [];
  const adjusted = useMemo(() => adjustRecipeIngredients(recipe, { available: pantry, servings }), [recipe, pantry, servings]);
  const suggestions = useMemo(() => suggestRecipesByPantry(pantry, { limit: 4 }), [pantry]);
  const optionalExample = adjusted.optionalMissing[0] || null;

  useEffect(() => {
    setCoach(null);
    setProceeded(false);
  }, [recipe.id, servings]);

  const addPantry = (value) => {
    const items = parsePantryInput(value);
    if (items.length === 0) {
      toast.info("输入一些现有食材，例如：西红柿、鸡蛋");
      return;
    }
    const next = Array.from(new Set([...pantry, ...items])).slice(0, 40);
    saveKitchen({ pantry: next });
    setPantryInput("");
  };
  const removePantry = (name) => saveKitchen({ pantry: pantry.filter((item) => item !== name) });

  const selectRecipe = (id) => {
    const next = allRecipes.find((item) => item.id === id);
    saveKitchen({ recipe_id: id });
    setServings(Number(next?.servings) || 2);
  };
  const changeServings = (next) => {
    const value = Math.max(1, Math.min(8, next));
    setServings(value);
    saveKitchen({ ratio_servings: value });
  };
  const addToShopping = (name) => {
    if (!name) return;
    const next = Array.from(new Set([...shoppingList, name])).slice(0, 30);
    saveKitchen({ shopping_list: next });
    toast.success(`已把「${name}」加入采购清单`);
  };
  const clearShopping = () => saveKitchen({ shopping_list: [] });

  const askRatioCoach = async () => {
    if (asking) return;
    setAsking(true);
    try {
      const result = await httpRequest("/api/kitchen/coach", {
        method: "POST",
        body: {
          mode: "ratio",
          recipe_id: recipe.id,
          recipe,
          available_ingredients: pantry,
          servings,
          user_message: optionalExample ? `我没有${optionalExample.name}，还能怎么做？` : "按现有食材怎么调整配比和替代？",
        },
      });
      setCoach(result);
    } catch (_error) {
      setCoach({ reply: `${adjusted.summary}。${adjusted.reminders[0] ? `${adjusted.reminders[0]}。` : ""}`, reminders: adjusted.reminders, failed: true });
    } finally {
      setAsking(false);
    }
  };

  const generateRecipe = async () => {
    if (pantry.length === 0) {
      toast.info("先在食材配比里加几样你现有的食材");
      return;
    }
    if (generating) return;
    setGenerating(true);
    try {
      const result = await httpRequest("/api/kitchen/coach", {
        method: "POST",
        body: {
          mode: "recipe",
          available_ingredients: pantry,
          user_message: "请按我现有的食材设计一道简单、20 分钟内能完成的菜",
        },
      });
      const generated = result?.recipe;
      if (!generated?.id) throw new Error("没有生成菜谱");
      const nextCustom = mergeKitchenCustomRecipes(customRecipes, [generated]);
      saveKitchen({ custom_recipes: nextCustom, recipe_id: generated.id });
      setServings(Number(generated.servings) || 2);
      toast.success(`根据现有食材生成了「${generated.name}」`);
    } catch (error) {
      const fallback = suggestRecipesByPantry(pantry, { limit: 1 })[0]?.recipe;
      if (fallback) {
        saveKitchen({ recipe_id: fallback.id });
        setServings(fallback.servings || 2);
        toast.info(`AI 暂时没返回，先推荐「${fallback.name}」`);
      } else {
        toast.error(error?.data?.message || error?.message || "暂时没生成出来");
      }
    } finally {
      setGenerating(false);
    }
  };

  const startCook = () => {
    saveKitchen({ cook_recipe_id: recipe.id, cook_step_index: 0 });
    onOpenModule?.("实时跟做");
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-stone-900">
          <Sparkles className="h-4 w-4" style={{ color: accent }} /> 我的食材
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={pantryInput}
            onChange={(event) => setPantryInput(event.target.value.slice(0, 100))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                addPantry(pantryInput);
              }
            }}
            placeholder="输入现有食材，用逗号分隔，例如：西红柿、鸡蛋、葱"
            className="min-w-0 flex-1 rounded-full border border-stone-200 bg-white px-3 py-2 text-[11px] outline-none focus:border-[#384877]"
          />
          <button type="button" onClick={() => addPantry(pantryInput)} disabled={!pantryInput.trim()} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-3.5 text-[10px] font-medium text-white disabled:opacity-40" style={{ backgroundColor: accent }}>
            <Plus className="h-3 w-3" /> 添加
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_PANTRY.filter((item) => !pantry.includes(item)).map((item) => (
            <button key={item} type="button" onClick={() => addPantry(item)} className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500 hover:border-[#c9d5ef] hover:text-[#384877]">+ {item}</button>
          ))}
        </div>
        {pantry.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pantry.map((item) => (
              <span key={item} className="inline-flex items-center gap-1 rounded-full border border-[#d8e2f0] bg-[#f7f9fd] px-2.5 py-1 text-[9.5px] text-[#384877]">
                {item}
                <button type="button" onClick={() => removePantry(item)} aria-label={`移除 ${item}`} className="rounded-full p-0.5 text-stone-400 hover:text-rose-500">×</button>
              </span>
            ))}
          </div>
        )}
        {pantry.length > 0 && suggestions.length > 0 && (
          <div className="mt-3">
            <div className="text-[9px] font-medium text-stone-400">现有食材能做</div>
            <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
              {suggestions.map(({ recipe: item, adjusted: itemAdjusted }) => (
                <button key={item.id} type="button" onClick={() => selectRecipe(item.id)} className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left ${item.id === recipe.id ? "border-[#c9d5ef] bg-[#f7f9fd]" : "border-stone-100 bg-[#FAF9F7] hover:border-stone-200"}`}>
                  <span className="min-w-0">
                    <span className="block truncate text-[10.5px] font-medium text-stone-800">{item.emoji} {item.name}</span>
                    <span className="mt-0.5 block truncate text-[8.5px] text-stone-500">
                      {itemAdjusted.missing.length === 0 ? "现有食材可完成" : `还缺 ${itemAdjusted.missing.map((x) => x.name).join("、")}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-[8px] text-stone-400">{item.cuisine}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={generateRecipe} disabled={generating || pantry.length === 0} className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-3 text-[9.5px] font-medium text-[#384877] disabled:opacity-40">
            {generating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} 按食材出一道菜
          </button>
        </div>
      </PanelCard>

      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold text-stone-800">配比调整</div>
          <select value={recipe.id} onChange={(event) => selectRecipe(event.target.value)} className="max-w-[190px] rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9.5px] text-stone-600 outline-none">
            {allRecipes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF9F7] px-3 py-2">
          <span className="text-[9.5px] text-stone-500">份量</span>
          <button type="button" onClick={() => changeServings(servings - 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500"><Minus className="h-3 w-3" /></button>
          <span className="min-w-[38px] text-center text-[11px] font-semibold text-stone-800">{servings} 人份</span>
          <button type="button" onClick={() => changeServings(servings + 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500"><Plus className="h-3 w-3" /></button>
          <span className="ml-auto text-[8.5px] text-stone-400">原配方 {recipe.servings || 2} 人份</span>
        </div>

        <div className={`mt-2 rounded-xl border px-3 py-2 text-[10px] leading-relaxed ${adjusted.canCook ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          {adjusted.summary}
        </div>

        {optionalExample && (
          <div className="mt-2 rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <AlertCircle className="h-3 w-3 text-[#384877]" />
              <span className="text-[10px] font-medium text-[#384877]">没有{optionalExample.name}也可以完成</span>
            </div>
            <p className="mt-0.5 text-[9.5px] leading-relaxed text-stone-600">{optionalExample.reminder || "可以省略，不影响主体味道"}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => { setProceeded(true); toast.success(`已按现有食材调整，没有${optionalExample.name}也可以继续`); }} className="rounded-full px-2.5 py-1 text-[9px] font-medium text-white" style={{ backgroundColor: accent }}>
                就按现有食材做
              </button>
              <button type="button" onClick={() => addToShopping(optionalExample.name)} className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600">
                加入采购清单
              </button>
            </div>
            {proceeded && <p className="mt-1 text-[9px] text-emerald-700">已选择按现有食材继续，不影响完成。</p>}
          </div>
        )}

        <div className="mt-2 space-y-1.5">
          {adjusted.ingredients.map((item) => (
            <IngredientLine key={item.name} item={item} tint={tint} onShop={addToShopping} />
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={askRatioCoach} disabled={asking} className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-3 text-[9.5px] font-medium text-[#384877] disabled:opacity-50">
            {asking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} 问搭子怎么调整
          </button>
          <button type="button" onClick={startCook} className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-3.5 text-[10px] font-semibold text-white active:opacity-80" style={{ backgroundColor: accent }}>
            <Play className="h-3 w-3" /> 开始跟做
          </button>
        </div>
        {coach && (
          <div className="mt-2 rounded-xl border border-[#c9d5ef] bg-white px-3 py-2">
            <div className="text-[9px] font-medium text-[#4d6180]">搭子建议{coach.failed ? "（本地）" : ""}</div>
            <p className="mt-0.5 text-[10px] leading-relaxed text-stone-700">{coach.reply}</p>
          </div>
        )}

        {shoppingList.length > 0 && (
          <div className="mt-3 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[9.5px] font-medium text-stone-600"><ShoppingCart className="h-3 w-3" /> 采购清单</span>
              <button type="button" onClick={clearShopping} className="inline-flex items-center gap-1 text-[8.5px] text-stone-400 hover:text-rose-500"><Trash2 className="h-2.5 w-2.5" /> 清空</button>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {shoppingList.map((item) => <span key={item} className="rounded-full bg-white px-2 py-0.5 text-[9px] text-stone-600">{item}</span>)}
            </div>
          </div>
        )}
      </PanelCard>
    </div>
  );
}

export default function KitchenPanel({ buddy, profile, tint, section = "recipes", onOpenModule = null }) {
  const { state, patch } = useBuddyState(buddy.id);
  const kitchen = state?.kitchen && typeof state.kitchen === "object" ? state.kitchen : {};
  const pantry = useMemo(() => parsePantryInput(kitchen.pantry), [kitchen.pantry]);
  const saveKitchen = (partial) => {
    patch({
      kitchen: {
        ...kitchen,
        ...partial,
        updated_at: new Date().toISOString(),
      },
    });
  };

  if (section === "weekly") {
    return <KitchenWeeklyPanel tint={tint} saveKitchen={saveKitchen} onOpenModule={onOpenModule} />;
  }
  if (section === "cook") {
    return <RealtimeCook tint={tint} pantry={pantry} kitchen={kitchen} saveKitchen={saveKitchen} onOpenModule={onOpenModule} />;
  }
  if (section === "ratio") {
    return <IngredientRatio tint={tint} pantry={pantry} kitchen={kitchen} saveKitchen={saveKitchen} onOpenModule={onOpenModule} />;
  }
  if (section === "insights") {
    return <KitchenCommunityPanel buddy={buddy} tint={tint} kind="insight" />;
  }
  if (section === "inventions") {
    return <KitchenCommunityPanel buddy={buddy} tint={tint} kind="invention" />;
  }
  if (section === "merchants") {
    return <KitchenCommunityPanel buddy={buddy} tint={tint} kind="merchant" />;
  }
  return <RecipeLibrary tint={tint} pantry={pantry} kitchen={kitchen} saveKitchen={saveKitchen} onOpenModule={onOpenModule} />;
}
