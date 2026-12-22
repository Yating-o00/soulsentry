// 命理问答中心的图形 / 动画解答：把后端返回的 visual 结构渲染成可点击、可重播的动态图解。
import React, { useEffect, useMemo, useState } from "react";
import { Play, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const TONE_STYLES = {
  indigo: { border: "border-[#c9d5ef]", bg: "bg-[#f6f8fd]", text: "text-[#384877]", dot: "#5b6c9e" },
  amber: { border: "border-amber-200", bg: "bg-amber-50", text: "text-amber-700", dot: "#d97706" },
  emerald: { border: "border-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700", dot: "#059669" },
  rose: { border: "border-rose-200", bg: "bg-rose-50", text: "text-rose-700", dot: "#e11d48" },
  stone: { border: "border-stone-200", bg: "bg-[#FAF9F7]", text: "text-stone-600", dot: "#78716c" },
};

const VISUAL_STYLE = `
@keyframes dk-pop { 0% { opacity: 0; transform: translate(-50%, -50%) scale(.82); } 100% { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
@keyframes dk-pop-plain { 0% { opacity: 0; transform: translateY(7px) scale(.97); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes dk-dash { to { stroke-dashoffset: -22; } }
@keyframes dk-float { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes dk-grow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes dk-dot-run { 0% { top: 4%; opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { top: 96%; opacity: 0; } }
.dk-flow-path { stroke-dasharray: 5 5; animation: dk-dash 1.2s linear infinite; }
.dk-line-draw { stroke-dasharray: 5 4; animation: dk-dash 1.5s linear infinite; }
.dk-node-pop { animation: dk-pop .46s cubic-bezier(.2,.8,.2,1) both; }
.dk-step-pop { animation: dk-pop-plain .46s cubic-bezier(.2,.8,.2,1) both; }
.dk-pulse-dot { animation: dk-float 1.8s ease-in-out infinite; }
.dk-title-line { transform-origin: left; animation: dk-grow .55s ease-out both; }
.dk-run-dot { animation: dk-dot-run 2.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .dk-flow-path, .dk-line-draw, .dk-node-pop, .dk-step-pop, .dk-pulse-dot, .dk-title-line, .dk-run-dot { animation: none !important; }
  .dk-flow-path, .dk-line-draw { stroke-dasharray: none; }
}
`;

function toneOf(node) {
  return TONE_STYLES[node?.tone] || TONE_STYLES.indigo;
}

function nodePositions(type, nodes) {
  if (nodes.length === 0) return {};
  if (type === "radial" && nodes.length > 1) {
    const out = { [nodes[0].id]: { x: 50, y: 50 } };
    nodes.slice(1).forEach((node, index, list) => {
      const angle = (-Math.PI / 2) + (index / list.length) * Math.PI * 2;
      out[node.id] = { x: 50 + Math.cos(angle) * 31, y: 50 + Math.sin(angle) * 34 };
    });
    return out;
  }
  if (nodes.length === 1) return { [nodes[0].id]: { x: 50, y: 50 } };
  const out = {};
  nodes.forEach((node, index) => {
    const angle = (-Math.PI / 2) + (index / nodes.length) * Math.PI * 2;
    out[node.id] = { x: 50 + Math.cos(angle) * 31, y: 50 + Math.sin(angle) * 34 };
  });
  return out;
}

function NetworkVisual({ visual, type, tint, onSelect, selectedId }) {
  const nodes = visual.nodes || [];
  const positions = useMemo(() => nodePositions(type, nodes), [type, nodes]);
  const links = useMemo(() => {
    if (visual.links?.length > 0) return visual.links;
    if (nodes.length < 2) return [];
    if (type === "radial" && nodes.length > 2) {
      return nodes.slice(1).map((node) => ({ from: nodes[0].id, to: node.id, label: "" }));
    }
    const ring = nodes.map((node, index) => ({
      from: node.id,
      to: nodes[(index + 1) % nodes.length].id,
      label: "",
    }));
    return ring;
  }, [visual.links, nodes, type]);
  const accent = tint?.[2] || "#384877";
  return (
    <div className="relative mx-auto h-[238px] w-full max-w-[430px] sm:h-[258px]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {links.map((link, index) => {
          const from = positions[link.from];
          const to = positions[link.to];
          if (!from || !to) return null;
          return (
            <g key={`${link.from}-${link.to}-${index}`}>
              <line
                x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                stroke={accent}
                strokeOpacity="0.32"
                strokeWidth="0.55"
                className="dk-line-draw"
                style={{ animationDelay: `${index * 90}ms` }}
              />
              {link.label && (
                <text
                  x={(from.x + to.x) / 2}
                  y={(from.y + to.y) / 2 - 1.2}
                  textAnchor="middle"
                  fontSize="3.2"
                  fill={accent}
                  fillOpacity="0.72"
                >
                  {link.label}
                </text>
              )}
            </g>
          );
        })}
        {type === "cycle" && nodes.length >= 3 && (
          <circle cx="50" cy="50" r="16" fill="none" stroke={accent} strokeOpacity="0.12" strokeWidth="0.6" strokeDasharray="2 2">
            <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="24s" repeatCount="indefinite" />
          </circle>
        )}
      </svg>
      {nodes.map((node, index) => {
        const pos = positions[node.id] || { x: 50, y: 50 };
        const tone = toneOf(node);
        const active = selectedId === node.id;
        const center = type === "radial" && index === 0;
        return (
          <button
            key={node.id}
            type="button"
            onClick={() => onSelect(node.id)}
            title={node.detail}
            className={cn(
              "dk-node-pop absolute -translate-x-1/2 -translate-y-1/2 rounded-xl border px-2 py-1.5 text-center shadow-sm transition-shadow",
              tone.border, tone.bg, tone.text,
              active && "ring-2 ring-offset-1",
              center ? "max-w-[128px] px-2.5 py-2" : "max-w-[108px]",
              node.detail && "hover:shadow-md"
            )}
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              animationDelay: `${index * 100}ms`,
              "--tw-ring-color": accent,
            }}
          >
            <span className={cn("block leading-snug", center ? "text-[10px] font-semibold" : "text-[9px] font-medium")}>{node.label}</span>
            {center && node.detail && <span className="mt-0.5 block line-clamp-2 text-[7.5px] font-normal opacity-70">{node.detail}</span>}
          </button>
        );
      })}
      {nodes.length === 0 && (
        <p className="flex h-full items-center justify-center text-[9px] text-stone-400">这张图还没有节点信息</p>
      )}
    </div>
  );
}

function FlowVisual({ visual, tint, playKey }) {
  const steps = visual.steps?.length > 0
    ? visual.steps
    : (visual.nodes || []).map((node) => ({ label: node.label, detail: node.detail }));
  const accent = tint?.[2] || "#384877";
  if (steps.length === 0) return null;
  return (
    <div className="relative mx-auto max-w-[460px] pl-5">
      <div className="absolute left-[7px] top-2 bottom-2 w-[2px] overflow-hidden rounded-full bg-stone-200">
        <div className="dk-flow-path h-full w-full" style={{ background: `repeating-linear-gradient(to bottom, ${accent} 0 5px, transparent 5px 10px)` }} />
      </div>
      <div key={playKey} className="space-y-2">
        {steps.map((step, index) => (
          <div
            key={`${step.label}-${index}`}
            className="dk-step-pop relative rounded-xl border border-stone-100 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(28,25,23,0.03)]"
            style={{ animationDelay: `${index * 110}ms` }}
          >
            <span
              className="dk-pulse-dot absolute -left-[21px] top-3 flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-semibold text-white"
              style={{ backgroundColor: accent, animationDelay: `${index * 160}ms` }}
            >
              {index + 1}
            </span>
            <div className="text-[10px] font-semibold text-stone-800">{step.label}</div>
            {step.detail && <p className="mt-0.5 text-[9.5px] leading-relaxed text-stone-600">{step.detail}</p>}
          </div>
        ))}
      </div>
      <span className="dk-run-dot pointer-events-none absolute left-[4px] h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
    </div>
  );
}

function CompareVisual({ visual, tint, playKey }) {
  const nodes = visual.nodes || [];
  const sides = visual.sides?.length >= 2
    ? visual.sides
    : [
        { title: nodes[0]?.label || "一侧", items: nodes[0]?.detail ? [nodes[0].detail] : [] },
        { title: nodes[1]?.label || "另一侧", items: nodes[1]?.detail ? [nodes[1].detail] : [] },
      ];
  const accent = tint?.[2] || "#384877";
  return (
    <div key={playKey} className="relative grid grid-cols-2 gap-3">
      <span
        className="dk-pulse-dot absolute left-1/2 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-stone-200 bg-white text-[8px] font-semibold text-stone-500 shadow-sm"
      >
        VS
      </span>
      {sides.slice(0, 2).map((side, index) => (
        <div
          key={`${side.title}-${index}`}
          className={cn(
            "dk-step-pop rounded-xl border px-2.5 py-2",
            index === 0 ? "border-[#c9d5ef] bg-[#f6f8fd]" : "border-amber-200 bg-amber-50/60"
          )}
          style={{ animationDelay: `${index * 140}ms` }}
        >
          <div className="text-[10px] font-semibold" style={{ color: index === 0 ? accent : "#92400e" }}>{side.title}</div>
          <ul className="mt-1 space-y-1">
            {(side.items || []).map((item, itemIndex) => (
              <li key={itemIndex} className="text-[9px] leading-relaxed text-stone-600">· {item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function DestinyKnowledgeVisual({ visual, tint, query = "" }) {
  const [selectedId, setSelectedId] = useState("");
  const [playKey, setPlayKey] = useState(0);
  const type = visual?.type || "diagram";
  const nodes = visual?.nodes || [];
  const selectedNode = nodes.find((node) => node.id === selectedId) || null;
  const accent = tint?.[2] || "#384877";
  const isFlow = type === "flow" || type === "timeline";
  const isCompare = type === "compare";

  useEffect(() => {
    setSelectedId("");
    setPlayKey((current) => current + 1);
  }, [visual?.title, visual?.type, query]);

  if (!visual || (!nodes.length && !visual.steps?.length && !visual.sides?.length)) return null;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#d7e0f0] bg-white">
      <style>{VISUAL_STYLE}</style>
      <div className="flex items-start justify-between gap-2 px-3 pb-2 pt-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#f6f8fd] px-2 py-0.5 text-[8px] font-medium text-[#384877]">
              <Sparkles className="h-2.5 w-2.5" /> 动态图解
            </span>
            <span className="text-[9px] text-stone-400">
              {isFlow ? "步骤动画" : isCompare ? "对照图解" : type === "radial" ? "核心辐射图" : "关系环图"}
            </span>
          </div>
          <div className="mt-1 text-[12px] font-semibold text-stone-900">{visual.title || "问题图解"}</div>
          {visual.caption && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{visual.caption}</p>}
        </div>
        <button
          type="button"
          onClick={() => setPlayKey((current) => current + 1)}
          className="inline-flex min-h-[24px] shrink-0 items-center gap-0.5 rounded-full border border-stone-200 px-2 text-[8px] text-stone-500 transition-colors hover:border-stone-300"
          aria-label="重播图解动画"
        >
          <RotateCcw className="h-2.5 w-2.5" /> 重播
        </button>
      </div>
      <div key={playKey} className="px-3 pb-3">
        {isFlow ? (
          <FlowVisual visual={visual} tint={tint} playKey={playKey} />
        ) : isCompare ? (
          <CompareVisual visual={visual} tint={tint} playKey={playKey} />
        ) : (
          <NetworkVisual
            visual={visual}
            type={type}
            tint={tint}
            selectedId={selectedId}
            onSelect={(id) => setSelectedId((current) => (current === id ? "" : id))}
          />
        )}
      </div>
      {(selectedNode || (!isFlow && !isCompare && nodes.some((node) => node.detail))) && (
        <div className="border-t border-stone-100 bg-[#FAF9F7] px-3 py-2">
          {selectedNode ? (
            <>
              <div className="text-[9px] font-semibold" style={{ color: accent }}>{selectedNode.label}</div>
              {selectedNode.detail && <p className="mt-0.5 text-[9.5px] leading-relaxed text-stone-600">{selectedNode.detail}</p>}
            </>
          ) : (
            <p className="flex items-center gap-1 text-[8.5px] text-stone-400">
              <Play className="h-2.5 w-2.5" /> 点击图中节点，查看这个概念的详细解释
            </p>
          )}
        </div>
      )}
    </div>
  );
}
