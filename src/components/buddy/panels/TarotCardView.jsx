// 塔罗牌面：背面为秘境迷宫符号，翻面展示大阿尔克那原型与正逆位动画。
import React from "react";
import {
  Bell, BookOpen, CloudMoon, Coins, Crown, Feather, Flame, Flower2, Footprints, Globe2,
  Heart, Lamp, Link2, MoonStar, Navigation, Pause, RefreshCw, Scale, Star, Sun, Sword,
  TowerControl, WandSparkles, Waves, Wine,
} from "lucide-react";

const ICONS = {
  foot: Footprints,
  wand: WandSparkles,
  priestess: MoonStar,
  flower: Flower2,
  crown: Crown,
  book: BookOpen,
  heart: Heart,
  navigation: Navigation,
  flame: Flame,
  lamp: Lamp,
  wheel: RefreshCw,
  scale: Scale,
  pause: Pause,
  feather: Feather,
  waves: Waves,
  link: Link2,
  tower: TowerControl,
  star: Star,
  moon: CloudMoon,
  sun: Sun,
  bell: Bell,
  globe: Globe2,
  cup: Wine,
  sword: Sword,
  pentacle: Coins,
};

export function TarotBackMark({ className = "" }) {
  return (
    <svg viewBox="0 0 120 180" aria-hidden="true" className={`tarot-labyrinth-mark ${className}`}>
      <path d="M60 16 104 42v72l-44 50-44-50V42Z" />
      <path d="M60 32 90 50v56l-30 34-30-34V50Z" />
      <path d="M60 48 76 58v40l-16 18-16-18V58Z" />
      <path d="M60 16v32m0 68v48M16 42l44 26 44-26M16 114l44-26 44 26" />
      <circle cx="60" cy="82" r="6" />
      <path d="M60 76v-8m0 20v8m-6-14h-8m20 0h8" />
    </svg>
  );
}

export default function TarotCardView({
  card,
  drawn,
  flipped = true,
  onClick,
  selected = false,
  small = false,
  className = "",
  showBack = true,
}) {
  const Icon = card ? ICONS[card.symbol] : null;
  const content = (
    <span className={`tarot-card-inner ${flipped ? "flipped" : ""}`}>
      <span className={`tarot-face tarot-back ${showBack ? "" : "tarot-back-hidden"}`}>
        <span className="tarot-card-corner">心栈 · 秘境</span>
        <TarotBackMark />
        <span className="tarot-card-corner bottom">SELF · SYMBOL · CHOICE</span>
      </span>
      {card && Icon && (
        <span className={`tarot-face tarot-front ${card.id > 21 ? "minor" : ""}`}>
          <span className="tarot-card-topline">
            <span>{card.numeral}</span>
            <span>{card.essence}</span>
          </span>
          <span className={`tarot-card-symbol ${drawn?.reversed ? "reversed" : ""}`}>
            <Icon size={small ? 38 : 58} strokeWidth={1.05} />
          </span>
          <span className="tarot-card-stars" aria-hidden="true">✦&nbsp;&nbsp;·&nbsp;&nbsp;✦</span>
          <span className="tarot-card-name">
            <strong>{card.name}</strong>
            <span>{card.english}</span>
          </span>
          {drawn && <span className="tarot-orientation-badge">{drawn.reversed ? "逆位" : "正位"}</span>}
        </span>
      )}
    </span>
  );
  const shellClass = `tarot-card-shell ${selected ? "selected" : ""} ${small ? "small" : ""} ${className}`.trim();
  if (onClick) {
    return (
      <button
        type="button"
        className={shellClass}
        onClick={onClick}
        aria-label={card ? `${flipped ? "查看" : "抽取"}${card.name}` : "抽取这张牌"}
      >
        {content}
      </button>
    );
  }
  return <span className={shellClass}>{content}</span>;
}
