// 心理搭子 · 场景化虚拟人舞台：场景背景、氛围装饰与虚拟人形象。
import React, { useId } from "react";
import { ArrowLeft } from "lucide-react";

function hexToRgba(hex, alpha) {
  const raw = String(hex || "#ffffff").replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((char) => char + char).join("") : raw;
  const value = parseInt(full, 16);
  if (Number.isNaN(value)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
}

const RAIN_LINES = Array.from({ length: 18 }, (_, index) => ({
  left: `${4 + ((index * 37) % 90)}%`,
  height: 22 + ((index * 13) % 34),
  delay: `${((index * 0.23) % 1.9).toFixed(2)}s`,
  duration: `${(1.25 + ((index * 7) % 10) / 10).toFixed(2)}s`,
  opacity: 0.22 + ((index * 11) % 5) / 10,
}));

const STARS = Array.from({ length: 14 }, (_, index) => ({
  left: `${8 + ((index * 29) % 82)}%`,
  top: `${8 + ((index * 17) % 48)}%`,
  size: index % 4 === 0 ? 2.4 : 1.6,
  delay: `${((index * 0.7) % 3.6).toFixed(2)}s`,
}));

const SKYLINE = [44, 62, 38, 74, 52, 88, 46, 68, 34, 58, 78, 42, 56];

function Rain({ count = 18, className = "" }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      {RAIN_LINES.slice(0, count).map((line, index) => (
        <span
          key={index}
          className="psy-rain-line"
          style={{
            left: line.left,
            height: line.height,
            animationDelay: line.delay,
            animationDuration: line.duration,
            opacity: line.opacity,
          }}
        />
      ))}
    </div>
  );
}

function Stars() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {STARS.map((star, index) => (
        <span
          key={index}
          className="psy-star absolute rounded-full bg-white"
          style={{ left: star.left, top: star.top, width: star.size, height: star.size, animationDelay: star.delay }}
        />
      ))}
    </div>
  );
}

function NightDecor() {
  return (
    <>
      <div className="absolute right-[7%] top-[7%] h-[64%] w-[32%] max-w-[210px] overflow-hidden rounded-t-full rounded-b-xl border border-white/20 bg-white/[0.05] shadow-[inset_0_0_40px_rgba(255,255,255,0.08)]">
        <Stars />
        <div className="absolute right-[18%] top-[14%] h-8 w-8 rounded-full bg-[#fff3d1] shadow-[0_0_28px_10px_rgba(255,236,190,0.35)]" />
        <Rain count={9} />
        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/10" />
        <span className="absolute left-0 top-[58%] h-px w-full bg-white/10" />
      </div>
      <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-[#ffd8a3]/15 blur-3xl" />
    </>
  );
}

function RainParkDecor() {
  return (
    <>
      <div className="pointer-events-none absolute -left-12 top-6 h-44 w-44 rounded-full bg-[#8fc7a4]/25 blur-2xl" />
      <div className="pointer-events-none absolute right-[-8%] top-[-10%] h-56 w-56 rounded-full bg-[#a5d7b4]/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[14%] right-[12%] h-28 w-28 rounded-full bg-white/10 blur-2xl" />
      <div className="absolute bottom-[8%] left-[16%] h-[7px] w-[38%] max-w-[220px] rounded-full bg-[#16241f]/55" />
      <div className="absolute bottom-[12%] left-[16%] h-[8%] w-[38%] max-w-[220px] rounded-t-2xl bg-[#16241f]/45" />
      <span className="absolute bottom-0 left-[19%] h-[14%] w-1.5 rounded-t bg-[#16241f]/55" />
      <span className="absolute bottom-0 left-[49%] h-[14%] w-1.5 rounded-t bg-[#16241f]/55" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-2/5 w-full bg-gradient-to-t from-[#10201c]/55 to-transparent" />
      <Rain count={14} className="opacity-70" />
    </>
  );
}

function QuietRoomDecor() {
  return (
    <>
      <div className="pointer-events-none absolute -left-24 top-[-12%] h-[130%] w-[58%] rotate-[18deg] bg-gradient-to-r from-[#ffe4c2]/25 via-[#ffe4c2]/10 to-transparent blur-md" />
      <div className="absolute right-[9%] top-[10%] h-[46%] w-[24%] max-w-[150px] rounded-2xl border border-white/25 bg-gradient-to-b from-[#ffe9cc]/45 to-[#ffd8a8]/10 shadow-[inset_0_0_24px_rgba(255,236,208,0.25)]">
        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/25" />
        <span className="absolute left-0 top-1/2 h-px w-full bg-white/25" />
      </div>
      <div className="pointer-events-none absolute right-[13%] top-[56%] h-14 w-14 rounded-full bg-[#ffdda6]/40 blur-xl" />
      <div className="absolute left-[8%] bottom-[10%] flex items-end gap-1 opacity-55">
        {[36, 44, 30, 48, 38].map((height, index) => (
          <span key={index} className="w-2.5 rounded-t-sm bg-[#2c2236]/70" style={{ height }} />
        ))}
        <span className="ml-1 h-1 w-14 self-end rounded-full bg-[#2c2236]/70" />
      </div>
      <div className="pointer-events-none absolute bottom-0 right-[10%] h-[26%] w-[30%] max-w-[200px] rounded-t-[36px] bg-[#2c2236]/45" />
      <div className="pointer-events-none absolute bottom-0 left-0 h-2/5 w-full bg-gradient-to-t from-[#1d1626]/50 to-transparent" />
    </>
  );
}

function DawnDecor() {
  return (
    <>
      <div className="pointer-events-none absolute right-[18%] top-[16%] h-24 w-24 rounded-full bg-[#ffe7b0] shadow-[0_0_80px_30px_rgba(255,214,150,0.45)]" />
      <div className="pointer-events-none absolute -left-10 top-[30%] h-16 w-52 rounded-full bg-white/10 blur-2xl" />
      <div className="pointer-events-none absolute right-[28%] top-[48%] h-10 w-36 rounded-full bg-white/15 blur-xl" />
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[26%] bg-gradient-to-t from-[#221a33]/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-[8%] flex items-end justify-center gap-[3px] opacity-60" aria-hidden="true">
        {SKYLINE.map((height, index) => (
          <span key={index} className="w-[6%] max-w-[26px] rounded-t-sm bg-[#241b36]" style={{ height }} />
        ))}
      </div>
    </>
  );
}

function SceneDecor({ mood }) {
  if (mood === "night") return <NightDecor />;
  if (mood === "rain") return <RainParkDecor />;
  if (mood === "room") return <QuietRoomDecor />;
  return <DawnDecor />;
}

export function VirtualHuman({ scene, profile, size = 104, speaking = false }) {
  const uid = useId().replace(/:/g, "");
  const figure = scene.figure || { hair: "#2c2748", head: ["#f5e6db", "#c9a99a"], body: ["#b9a8e8", "#5d4f96"], halo: "#a5a8ff" };
  const glow = profile?.ambience?.glow || figure.halo;
  const pulse = profile?.ambience?.pulse || "6s";
  const headId = `psy-head-${uid}`;
  const bodyId = `psy-body-${uid}`;
  const shortHair = scene.id === "rain_park" || scene.id === "morning_roof";
  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <span
        className="psy-avatar-glow pointer-events-none absolute rounded-full"
        style={{
          width: size * 1.65,
          height: size * 1.65,
          background: `radial-gradient(circle, ${hexToRgba(glow, 0.6)} 0%, ${hexToRgba(glow, 0)} 68%)`,
          animationDuration: pulse,
        }}
      />
      {speaking && (
        <span
          className="psy-speak-ring pointer-events-none absolute rounded-full border-2"
          style={{ width: size * 1.02, height: size * 1.02, borderColor: hexToRgba(glow, 0.75) }}
        />
      )}
      <div className="psy-scene-avatar relative" style={{ animationDuration: pulse }}>
        <svg viewBox="0 0 96 96" width={size} height={size} role="img" aria-label={`${scene.companion.name}，${scene.companion.role}`}>
          <defs>
            <radialGradient id={headId} cx="38%" cy="30%" r="80%">
              <stop offset="0%" stopColor={figure.head[0]} />
              <stop offset="100%" stopColor={figure.head[1]} />
            </radialGradient>
            <linearGradient id={bodyId} x1="18%" y1="0%" x2="82%" y2="100%">
              <stop offset="0%" stopColor={figure.body[0]} />
              <stop offset="100%" stopColor={figure.body[1]} />
            </linearGradient>
          </defs>
          <path d="M10 96C12 76 27 65 48 65C69 65 84 76 86 96Z" fill={`url(#${bodyId})`} />
          <path d="M35 68C40 76 56 76 61 68" stroke="rgba(255,255,255,0.5)" strokeWidth="2" fill="none" strokeLinecap="round" />
          <rect x="42.5" y="53" width="11" height="15" rx="5" fill={figure.head[1]} opacity="0.92" />
          <ellipse cx="48" cy="40" rx="16.5" ry="18.5" fill={`url(#${headId})`} />
          {shortHair ? (
            <path d="M30.5 39C29 24 37 16 48 16C59 16 67 24 65.5 39C62.5 30 56 26 48 26C40 26 33.5 30 30.5 39Z" fill={figure.hair} opacity="0.94" />
          ) : (
            <>
              <path d="M29 46C26 25 36 15 48 15C61 15 70 26 66 48C64 36 58 28 48 28C38 28 32 35 31 46Z" fill={figure.hair} opacity="0.94" />
              <path d="M30 38C27 48 27 58 31 64C30 54 31 46 34 40Z" fill={figure.hair} opacity="0.88" />
              <path d="M66 38C69 48 69 58 65 64C66 54 65 46 62 40Z" fill={figure.hair} opacity="0.88" />
            </>
          )}
          <ellipse cx="40.5" cy="41" rx="1.4" ry="1.8" fill="rgba(60,44,58,0.75)" />
          <ellipse cx="55.5" cy="41" rx="1.4" ry="1.8" fill="rgba(60,44,58,0.75)" />
          <path d="M44 49C46.5 51 49.5 51 52 49" stroke="rgba(122,82,90,0.65)" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

export function SceneBackdrop({ scene, profile }) {
  const palette = scene.palette;
  const glow = profile?.ambience?.glow || palette.glow;
  const layer = profile?.ambience?.layer || "rgba(255,255,255,0.12)";
  return (
    <div
      className="absolute inset-0 transition-[background] duration-700"
      style={{
        background: `linear-gradient(165deg, ${palette.from} 0%, ${palette.via} 46%, ${palette.to} 100%)`,
      }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(circle at 72% 18%, ${hexToRgba(glow, 0.34)} 0%, transparent 56%), radial-gradient(circle at 20% 86%, ${layer} 0%, transparent 62%)`,
        }}
      />
      <SceneDecor mood={scene.mood} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/20" />
    </div>
  );
}

export function SceneStage({ scene, profile, speaking = false, statusText = "", onBack = null, children = null }) {
  const glow = profile?.ambience?.glow || scene.figure?.halo || scene.palette.glow;
  return (
    <section className="relative overflow-hidden rounded-[26px] border border-white/15 shadow-[0_18px_44px_-26px_rgba(32,22,52,0.6)]">
      <div className="relative h-[310px] sm:h-[350px]">
        <SceneBackdrop scene={scene} profile={profile} />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/25 bg-black/20 px-2.5 py-1.5 text-[10px] text-white/90 backdrop-blur transition-colors hover:bg-black/35"
            >
              <ArrowLeft className="h-3 w-3 shrink-0" /> 换个场景
            </button>
          ) : <span />}
          <span className="max-w-[62%] truncate rounded-full border border-white/20 bg-black/15 px-3 py-1.5 text-[9px] tracking-wide text-white/80 backdrop-blur">
            {scene.name} · {scene.tagline}
          </span>
        </div>

        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 pb-9 pt-10 text-center">
          <VirtualHuman scene={scene} profile={profile} size={108} speaking={speaking} />
          <div className="mt-2.5 text-[14px] font-semibold tracking-wide text-white drop-shadow-sm">
            {scene.companion.name}
          </div>
          <div className="mt-0.5 text-[9px] text-white/70">{scene.companion.role} · {scene.companion.voice}</div>
          {statusText && (
            <div className="mt-2.5 max-w-[86%] truncate rounded-full border border-white/20 bg-black/25 px-3 py-1 text-[9.5px] text-white/90 backdrop-blur-sm">
              {statusText}
            </div>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[9px] text-white/85 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: glow }} />
            {profile.tone} · {profile.label}
          </div>
          <span className="hidden rounded-full border border-white/15 bg-black/20 px-2.5 py-1 text-[8.5px] text-white/70 backdrop-blur sm:inline-flex">
            {scene.description}
          </span>
        </div>
      </div>
      {children}
    </section>
  );
}

export function SceneMini({ scene, profile }) {
  const palette = scene.palette;
  const glow = profile?.ambience?.glow || palette.glow;
  return (
    <div
      className="relative h-[88px] overflow-hidden rounded-xl"
      style={{ background: `linear-gradient(155deg, ${palette.from} 0%, ${palette.via} 52%, ${palette.to} 100%)` }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(circle at 76% 24%, ${hexToRgba(glow, 0.55)} 0%, transparent 58%)` }}
      />
      {scene.mood === "night" && <Stars />}
      {scene.mood === "night" && (
        <div className="absolute right-4 top-3 h-6 w-6 rounded-full bg-[#fff3d1] shadow-[0_0_18px_6px_rgba(255,236,190,0.4)]" />
      )}
      {scene.mood === "rain" && (
        <>
          <span className="absolute -left-4 top-2 h-16 w-16 rounded-full bg-[#8fc7a4]/35 blur-xl" />
          <span className="absolute right-3 top-1 h-14 w-14 rounded-full bg-[#a5d7b4]/25 blur-xl" />
          <Rain count={7} />
        </>
      )}
      {scene.mood === "room" && (
        <>
          <span className="absolute right-3 top-2 h-12 w-8 rounded-t-xl border border-white/25 bg-white/15" />
          <span className="absolute -left-3 top-4 h-full w-24 rotate-[18deg] bg-gradient-to-r from-[#ffe4c2]/25 to-transparent" />
        </>
      )}
      {scene.mood === "dawn" && (
        <>
          <span className="absolute right-5 top-3 h-8 w-8 rounded-full bg-[#ffe7b0] shadow-[0_0_24px_10px_rgba(255,214,150,0.4)]" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-center gap-[2px] opacity-55">
            {SKYLINE.slice(0, 9).map((height, index) => (
              <span key={index} className="w-[9%] rounded-t-sm bg-[#241b36]" style={{ height: height * 0.36 }} />
            ))}
          </div>
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-2">
        <span className="rounded-full bg-black/25 px-2 py-0.5 text-[8px] text-white/80 backdrop-blur">{scene.companion.name} · {scene.companion.role}</span>
      </div>
    </div>
  );
}

export { hexToRgba };
