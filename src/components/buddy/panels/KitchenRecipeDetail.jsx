// 厨房搭子 · 菜谱详情：食材配比、分步做法与替换提醒，可直接开始跟做或按食材调配比。
import React, { useMemo } from "react";
import { ArrowLeft, Clock3, Play, ShoppingCart, Users } from "lucide-react";
import { PanelCard } from "./shared";
import KitchenCookAnimation from "./KitchenCookAnimation";
import { adjustRecipeIngredients } from "@/lib/kitchen";

export default function KitchenRecipeDetail({
  recipe,
  pantry = [],
  tint,
  onBack,
  onStartCook,
  onOpenRatio,
  backLabel = "返回菜谱",
}) {
  const accent = tint?.[2] || "#384877";
  const detail = recipe;
  const detailAdjusted = useMemo(
    () => (detail ? adjustRecipeIngredients(detail, { available: pantry, servings: detail.servings }) : null),
    [detail, pantry]
  );
  if (!detail) return null;
  return (
    <PanelCard>
      <button type="button" onClick={onBack} className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-stone-200 px-2.5 text-[9.5px] text-stone-500 hover:border-stone-300">
        <ArrowLeft className="h-3 w-3" /> {backLabel}
      </button>
      <div className="mt-2 grid gap-3 sm:grid-cols-[1.05fr_1fr]">
        <KitchenCookAnimation animation={detail.animation} emoji={detail.emoji} label={detail.name} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-[16px] font-semibold text-stone-900">{detail.name}</h3>
            <span className="rounded-full bg-[#eef2fb] px-2 py-0.5 text-[8.5px] text-[#384877]">{detail.cuisine}</span>
            {detail.custom && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[8.5px] text-amber-700">AI 菜谱</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[9px] text-stone-400">
            <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> {detail.time_min} 分钟</span>
            <span>{detail.difficulty}</span>
            <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" /> {detail.servings} 人份</span>
          </div>
          {detail.intro && <p className="mt-1.5 text-[10px] leading-relaxed text-stone-600">{detail.intro}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pantry.length > 0 && (
              <span className={`rounded-full px-2 py-0.5 text-[8.5px] ${detailAdjusted?.canCook ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                {detailAdjusted?.canCook ? "现有食材可完成" : `还缺 ${detailAdjusted?.missing?.map((item) => item.name).join("、")}`}
              </span>
            )}
            {(detail.tags || []).map((tag) => <span key={tag} className="rounded-full border border-stone-200 px-2 py-0.5 text-[8.5px] text-stone-500">{tag}</span>)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={onStartCook} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-[10.5px] font-semibold text-white active:opacity-80" style={{ backgroundColor: accent }}>
              <Play className="h-3.5 w-3.5" /> 开始跟做
            </button>
            <button type="button" onClick={onOpenRatio} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 text-[10.5px] text-stone-600 hover:border-stone-300">
              <ShoppingCart className="h-3.5 w-3.5" /> 按食材调配比
            </button>
          </div>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[0.95fr_1.05fr]">
        <div>
          <div className="text-[10px] font-semibold text-stone-700">食材配比（{detail.servings} 人份）</div>
          <div className="mt-1.5 space-y-1.5">
            {(detail.ingredients || []).map((item) => (
              <div key={item.name} className="flex flex-wrap items-start justify-between gap-1.5 rounded-xl bg-[#FAF9F7] px-2.5 py-1.5">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-medium text-stone-800">{item.name}</span>
                  {item.optional && <span className="ml-1 rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-400">可选</span>}
                  {(item.substitute || item.note) && (
                    <p className="mt-0.5 text-[8.5px] leading-relaxed text-stone-500">{item.substitute || item.note}</p>
                  )}
                </div>
                <span className="shrink-0 text-[10px] font-medium text-stone-600">{item.amount}{item.unit || ""}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold text-stone-700">步骤</div>
          <div className="mt-1.5 space-y-1.5">
            {(detail.steps || []).map((step, index) => (
              <div key={`${step.title}-${index}`} className="rounded-xl border border-stone-100 px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-semibold text-white" style={{ backgroundColor: accent }}>{index + 1}</span>
                  <span className="text-[10px] font-semibold text-stone-800">{step.title}</span>
                  {step.time && <span className="text-[8px] text-stone-400">{step.time}</span>}
                </div>
                <p className="mt-1 text-[9.5px] leading-relaxed text-stone-600">{step.action}</p>
                {step.tip && <p className="mt-0.5 text-[8.5px] leading-relaxed text-[#384877]">小提示：{step.tip}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
      {(detail.tips || []).length > 0 && (
        <div className="mt-3 rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2">
          <div className="text-[9px] font-medium text-[#4d6180]">替换与提醒</div>
          <ul className="mt-1 space-y-0.5">
            {(detail.tips || []).map((tip, index) => <li key={index} className="text-[9.5px] leading-relaxed text-stone-600">· {tip}</li>)}
          </ul>
        </div>
      )}
    </PanelCard>
  );
}
