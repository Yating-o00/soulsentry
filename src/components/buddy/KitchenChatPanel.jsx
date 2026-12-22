// 厨房搭子「今日」：自由对话 + 厨房各功能快捷入口 + 现有食材概览 + 今日每周菜单。
import React, { useMemo } from "react";
import {
  BookOpen, CalendarDays, ChefHat, Lightbulb, MessagesSquare, Play, ShoppingCart, Sparkles, Utensils,
} from "lucide-react";
import BuddyChatPanel from "./panels/BuddyChatPanel";
import { useBuddyState } from "./panels/shared";
import KitchenCookAnimation from "./panels/KitchenCookAnimation";
import {
  KITCHEN_RECIPES,
  buildKitchenWeeklyMenu,
  parsePantryInput,
  suggestRecipesByPantry,
} from "@/lib/kitchen";

const KITCHEN_LINKS = [
  { label: "菜谱", icon: BookOpen },
  { label: "每周菜单", icon: CalendarDays },
  { label: "条件推荐", icon: Sparkles, recommend: true },
  { label: "实时跟做", icon: Play },
  { label: "食材配比", icon: Utensils },
  { label: "心得广场", icon: MessagesSquare },
  { label: "创意发明", icon: Lightbulb },
  { label: "商家后厨", icon: ShoppingCart },
];

const QUICK_ASKS = [
  "用我现有的食材推荐 3 道菜",
  "家人感冒了，推荐几道清淡好消化的菜",
  "小孩最近爱吃甜食，推荐几道少糖的菜",
  "教我做一道 20 分钟能完成的川菜",
  "今晚吃什么？给我一个简单方案",
];

function KitchenOverview({ buddy, tint, state, patch, onSend, onOpenModule, focusChat }) {
  const kitchen = state?.kitchen && typeof state.kitchen === "object" ? state.kitchen : {};
  const pantry = useMemo(() => parsePantryInput(kitchen.pantry), [kitchen.pantry]);
  const suggestions = useMemo(() => {
    const list = pantry.length > 0 ? suggestRecipesByPantry(pantry, { limit: 3 }).map((item) => item.recipe) : [];
    return list.length > 0 ? list : KITCHEN_RECIPES.slice(0, 3);
  }, [pantry]);
  const weeklyToday = useMemo(() => {
    const menu = buildKitchenWeeklyMenu(new Date());
    return menu.days.find((day) => day.is_today) || menu.days[0];
  }, []);
  const accent = tint?.[2] || "#384877";
  const sendAsk = (text) => {
    if (!text) return;
    onSend?.(text);
    window.setTimeout(() => focusChat?.(), 120);
  };
  const openLink = (item) => {
    if (item.recommend) {
      patch?.({ kitchen: { recipe_view: "recommend", recipe_detail_id: "" } });
      onOpenModule?.("菜谱");
      return;
    }
    onOpenModule?.(item.label);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="px-3.5 pb-3 pt-3" style={{ background: `linear-gradient(135deg, ${tint?.[0] || "#fff7ed"} 0%, #ffffff 82%)` }}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[9px] tracking-widest text-stone-400">
            <ChefHat className="h-3 w-3" /> 厨房搭子
          </span>
          <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] text-stone-500">
            {pantry.length > 0 ? `现有 ${pantry.length} 种食材` : "还没有录入食材"}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <KitchenCookAnimation animation="sizzle" emoji="🍳" compact paused />
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold leading-snug text-stone-900">今天想做什么菜？</h3>
            <p className="mt-0.5 text-[9.5px] text-stone-500">可以搜任意菜系、看每周菜单，或说说家人近况让搭子推荐。</p>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-[#FAF9F7] p-1">
          {KITCHEN_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.label} type="button" onClick={() => openLink(item)} className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[9px] text-stone-600 transition-colors hover:bg-white hover:text-[#384877]">
                <Icon className="h-3 w-3" /> {item.label}
              </button>
            );
          })}
        </div>

        {pantry.length > 0 ? (
          <div>
            <div className="flex items-center justify-between text-[9px] text-stone-400">
              <span>我的食材</span>
              <button type="button" onClick={() => onOpenModule?.("食材配比")} className="text-[9px] text-[#384877] hover:underline">调整食材</button>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {pantry.slice(0, 12).map((item) => <span key={item} className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8.5px] text-stone-600">{item}</span>)}
              {pantry.length > 12 && <span className="text-[8px] text-stone-400">+{pantry.length - 12}</span>}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => onOpenModule?.("食材配比")} className="w-full rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-2 text-left text-[9.5px] text-stone-500">
            录入现有食材，按你的食材调整配比和替代
          </button>
        )}

        <div>
          <div className="flex items-center justify-between text-[9px] text-stone-400">
            <span>本周菜单 · 今天（{weeklyToday.weekday}）</span>
            <button type="button" onClick={() => onOpenModule?.("每周菜单")} className="text-[9px] text-[#384877] hover:underline">查看一周</button>
          </div>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            {weeklyToday.recipes.map((recipe) => (
              <button key={recipe.id} type="button" onClick={() => onOpenModule?.("每周菜单")} className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2 text-left transition-colors hover:border-[#c9d5ef] hover:bg-white">
                <span className="block truncate text-[10px] font-medium text-stone-800">{recipe.emoji} {recipe.name}</span>
                <span className="mt-0.5 block text-[8px] text-stone-400">{recipe.role} · {recipe.cuisine} · {recipe.time_min} 分钟</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[9px] text-stone-400">推荐做法</div>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
            {suggestions.map((recipe) => (
              <button key={recipe.id} type="button" onClick={() => sendAsk(`教我做「${recipe.name}」，按我的现有食材怎么调整？`)} className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2 text-left transition-colors hover:border-[#c9d5ef] hover:bg-white">
                <div className="text-[15px]" aria-hidden="true">{recipe.emoji}</div>
                <div className="mt-0.5 truncate text-[10px] font-medium text-stone-800">{recipe.name}</div>
                <div className="text-[8px] text-stone-400">{recipe.cuisine} · {recipe.time_min} 分钟</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[9px] text-stone-400">快捷提问</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {QUICK_ASKS.map((item) => (
              <button key={item} type="button" onClick={() => sendAsk(item)} className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 transition-colors hover:border-[#384877] hover:text-[#384877]">
                {item}
              </button>
            ))}
          </div>
        </div>

        <p className="flex items-center gap-1 text-[8.5px] text-stone-400">
          <Sparkles className="h-2.5 w-2.5" style={{ color: accent }} /> 现有食材 {pantry.length} 种 · 菜谱 {KITCHEN_RECIPES.length} 道 · 每周菜单每周一更新
        </p>
      </div>
    </section>
  );
}

export default function KitchenChatPanel({ buddy, profile, tint, projectTask = null, onOpenModule = null }) {
  const { state, patch } = useBuddyState(buddy.id);
  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={projectTask}
      artifacts={({ send, focusChat }) => (
        <KitchenOverview
          buddy={buddy}
          tint={tint}
          state={state}
          patch={patch}
          onSend={send}
          onOpenModule={onOpenModule}
          focusChat={focusChat}
        />
      )}
    />
  );
}
