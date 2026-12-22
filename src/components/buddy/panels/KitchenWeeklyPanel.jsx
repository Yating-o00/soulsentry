// 厨房搭子 · 每周菜单：常见菜单以自然周（周一到周日）为单位更新，周一自动换新的一周。
import React, { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Play } from "lucide-react";
import { PanelCard } from "./shared";
import { buildKitchenWeeklyMenu } from "@/lib/kitchen";

export default function KitchenWeeklyPanel({ tint, saveKitchen, onOpenModule }) {
  const accent = tint?.[2] || "#384877";
  const [offsetWeeks, setOffsetWeeks] = useState(0);
  const menu = useMemo(() => buildKitchenWeeklyMenu(new Date(), { offsetWeeks }), [offsetWeeks]);
  const todayMenu = useMemo(() => buildKitchenWeeklyMenu(new Date(), { offsetWeeks: 0 }), []);
  const todayDishes = todayMenu.days.find((day) => day.is_today)?.recipes || [];

  const viewRecipe = (id) => {
    saveKitchen({ recipe_detail_id: id, recipe_id: id, recipe_view: "search" });
    onOpenModule?.("菜谱");
  };
  const startCook = (id) => {
    saveKitchen({ cook_recipe_id: id, recipe_id: id, cook_step_index: 0 });
    onOpenModule?.("实时跟做");
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-stone-900">
            <CalendarDays className="h-4 w-4" style={{ color: accent }} /> 每周菜单
          </div>
          <span className="rounded-full bg-[#eef2fb] px-2 py-0.5 text-[8.5px] text-[#384877]">
            {menu.year} 年第 {menu.week_no} 周 · 每周一更新
          </span>
        </div>
        <p className="mt-1 text-[9.5px] leading-relaxed text-stone-500">
          常见菜单按星期更新：周一到周日每天一道主菜搭配一道汤羹、主食或配菜，菜系尽量不重复。点开菜谱就能按步骤跟做。
        </p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
          <button
            type="button"
            onClick={() => setOffsetWeeks((value) => Math.max(-52, value - 1))}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[9px] text-stone-600 hover:border-[#c9d5ef]"
          >
            <ArrowLeft className="h-3 w-3" /> 上一周
          </button>
          <div className="text-center">
            <div className="text-[11px] font-semibold text-stone-800">{menu.week_label}</div>
            <div className="text-[8.5px] text-stone-400">{menu.is_current_week ? "本周菜单" : offsetWeeks < 0 ? "历史菜单" : "下周预告"}</div>
          </div>
          <div className="flex items-center gap-1.5">
            {!menu.is_current_week && (
              <button
                type="button"
                onClick={() => setOffsetWeeks(0)}
                className="inline-flex min-h-[30px] items-center rounded-full border border-[#dce5f3] bg-white px-2.5 text-[9px] text-[#384877]"
              >
                回到本周
              </button>
            )}
            <button
              type="button"
              onClick={() => setOffsetWeeks((value) => Math.min(52, value + 1))}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[9px] text-stone-600 hover:border-[#c9d5ef]"
            >
              下一周 <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {offsetWeeks === 0 && todayDishes.length > 0 && (
          <div className="mt-2 rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2">
            <div className="text-[9px] font-medium text-[#4d6180]">今天吃什么</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {todayDishes.map((dish) => (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => viewRecipe(dish.id)}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-white px-2.5 text-[9.5px] text-stone-700 hover:border-[#c9d5ef]"
                >
                  <span aria-hidden="true">{dish.emoji}</span> {dish.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </PanelCard>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {menu.days.map((day) => (
          <div
            key={day.date_key}
            className={`rounded-2xl border bg-white p-2.5 ${day.is_today ? "border-[#c9d5ef] shadow-sm" : "border-stone-200"}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-flex h-6 min-w-[34px] items-center justify-center rounded-full px-2 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: day.is_today ? accent : "#a8a29e" }}
                >
                  {day.weekday}
                </span>
                <span className="text-[9px] text-stone-400">{day.date}</span>
                {day.is_today && <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] text-amber-700">今天</span>}
              </div>
              <span className="rounded-full bg-[#FAF9F7] px-2 py-0.5 text-[8px] text-stone-500">{day.theme}</span>
            </div>
            <div className="mt-2 space-y-1.5">
              {day.recipes.map((recipe) => (
                <div key={`${day.date_key}-${recipe.id}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => viewRecipe(recipe.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex flex-wrap items-center gap-1">
                        <span className="text-[11px] font-medium text-stone-800">{recipe.emoji} {recipe.name}</span>
                        <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-400">{recipe.role}</span>
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[8.5px] text-stone-400">
                        <span>{recipe.cuisine}</span>
                        <span>· {recipe.time_min} 分钟</span>
                        <span>· {recipe.difficulty}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCook(recipe.id)}
                      className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-full px-2.5 text-[8.5px] font-medium text-white active:opacity-80"
                      style={{ backgroundColor: accent }}
                    >
                      <Play className="h-2.5 w-2.5" /> 跟做
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="rounded-2xl border border-dashed border-stone-200 bg-white px-3 py-2 text-[8.5px] leading-relaxed text-stone-400">
        菜单以星期为单位自动轮换：每周一更新为全新一周的搭配，同一周内保持不变。想按自家现有食材调整用量，可以点菜谱里的「按食材调配比」。
      </p>
    </div>
  );
}
