// 厨房搭子 · 文字 + 动画表达：用克制的 CSS 动效表现翻炒、蒸、煮、切、拌，不依赖图片或视频素材。
import React from "react";
import { cn } from "@/lib/utils";

const ANIMATION_CSS = `
@keyframes kc-sizzle { 0%,100% { transform: translateY(0) rotate(-3deg); } 25% { transform: translateY(-3px) rotate(3deg); } 50% { transform: translateY(1px) rotate(-2deg); } 75% { transform: translateY(-2px) rotate(2deg); } }
@keyframes kc-steam { 0% { transform: translateY(8px) scale(.8); opacity: 0; } 30% { opacity: .75; } 100% { transform: translateY(-18px) scale(1.15); opacity: 0; } }
@keyframes kc-boil { 0% { transform: translateY(6px) scale(.6); opacity: 0; } 35% { opacity: .8; } 100% { transform: translateY(-14px) scale(1.05); opacity: 0; } }
@keyframes kc-chop { 0%,100% { transform: translateY(0) rotate(0deg); } 45% { transform: translateY(3px) rotate(-8deg); } 60% { transform: translateY(-2px) rotate(4deg); } }
@keyframes kc-mix { 0%,100% { transform: rotate(-6deg) translateX(-2px); } 50% { transform: rotate(8deg) translateX(2px); } }
@keyframes kc-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
.kc-sizzle { animation: kc-sizzle .65s ease-in-out infinite; }
.kc-steam-particle { animation: kc-steam 1.8s ease-out infinite; }
.kc-boil-particle { animation: kc-boil 1.5s ease-in infinite; }
.kc-chop { animation: kc-chop .7s ease-in-out infinite; }
.kc-mix { animation: kc-mix 1.2s ease-in-out infinite; }
.kc-float { animation: kc-float 2s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .kc-sizzle, .kc-steam-particle, .kc-boil-particle, .kc-chop, .kc-mix, .kc-float { animation: none !important; opacity: 1 !important; }
}
`;

const BG_BY_ANIMATION = {
  sizzle: "from-[#fff7ed] via-white to-[#fef3c7]",
  steam: "from-[#f0f9ff] via-white to-[#e0f2fe]",
  boil: "from-[#fff7ed] via-white to-[#ffedd5]",
  chop: "from-[#f7f7f5] via-white to-[#eef2ff]",
  mix: "from-[#fefce8] via-white to-[#fce7f3]",
};

export default function KitchenCookAnimation({ animation = "sizzle", emoji = "🍳", label = "", compact = false, paused = false }) {
  const mode = ["sizzle", "steam", "boil", "chop", "mix"].includes(animation) ? animation : "sizzle";
  const particles = mode === "steam" || mode === "boil" ? [0, 1, 2, 3] : [0, 1, 2];
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-br", BG_BY_ANIMATION[mode], compact ? "h-24" : "h-36 sm:h-40")}>
      <style>{ANIMATION_CSS}</style>
      <div className="pointer-events-none absolute inset-0 flex items-end justify-center gap-1.5 pb-3">
        {particles.map((index) => (
          <span
            key={index}
            className={cn(
              "inline-block rounded-full bg-white/75",
              mode === "steam" || mode === "boil" ? "kc-boil-particle" : "kc-steam-particle",
              index % 2 === 0 ? "h-2.5 w-2.5" : "h-1.5 w-1.5"
            )}
            style={{ animationDelay: `${index * 0.32}s`, marginBottom: `${index * 8}px` }}
          />
        ))}
      </div>
      {mode === "chop" && (
        <span className="kc-chop absolute right-[28%] top-4 text-xl sm:text-2xl" aria-hidden="true">🔪</span>
      )}
      <div className="relative flex h-full flex-col items-center justify-center gap-1">
        <span
          className={cn(
            "select-none drop-shadow-sm",
            compact ? "text-3xl" : "text-5xl sm:text-6xl",
            paused ? "" : mode === "sizzle" ? "kc-sizzle" : mode === "mix" ? "kc-mix" : mode === "chop" ? "kc-chop" : "kc-float"
          )}
          aria-hidden="true"
        >
          {emoji || "🍳"}
        </span>
        {label && <span className="max-w-[90%] truncate text-[9px] font-medium text-stone-500">{label}</span>}
      </div>
    </div>
  );
}
