// 四柱扩展展示：神煞、纳音、袁天罡称骨、大运与流年。
import React, { useState } from "react";
import { Badge, SectionTitle } from "./destinyUi";
import { CalendarDays, Sparkles } from "lucide-react";

const PILLAR_LABELS = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
const PILLAR_ORDER = ["year", "month", "day", "hour"];

export function ShenshaSection({ shensha }) {
  if (!shensha || !shensha.by_pillar) return null;
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle icon={Sparkles} extra={<Badge tone="indigo">已收录 {shensha.catalog_size || 50} 种 · 命中 {shensha.count || 0} 项</Badge>}>四柱神煞</SectionTitle>
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {PILLAR_ORDER.map((key) => (
          <div key={key} className="rounded-lg bg-[#FAF9F7] px-2.5 py-2">
            <div className="text-[8px] tracking-widest text-stone-400">{PILLAR_LABELS[key]}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {(shensha.by_pillar[key] || []).length > 0 ? (shensha.by_pillar[key] || []).map((item) => (
                <span key={`${item.name}-${item.pillar}`} title={item.basis} className="rounded-full border border-[#e6dcec] bg-white px-2 py-0.5 text-[8px] text-[#6b5a77]">{item.name}</span>
              )) : <span className="text-[8px] text-stone-300">本节未见常用神煞</span>}
            </div>
          </div>
        ))}
      </div>
      <details className="mt-2 text-[8px] leading-5 text-stone-400">
        <summary className="cursor-pointer">查看起例依据与说明</summary>
        <div className="mt-1 space-y-0.5">
          {(shensha.items || []).map((item) => <p key={`${item.name}-${item.pillar}`}>{item.pillar_label} · {item.name}：{item.basis}</p>)}
        </div>
        <p className="mt-1">{shensha.note}</p>
      </details>
    </div>
  );
}

export function ChengGuSection({ chengGu }) {
  if (!chengGu) return null;
  return (
    <div className="rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle icon={Sparkles} extra={<Badge tone="amber">民俗参考</Badge>}>袁天罡称骨</SectionTitle>
        <span className="text-[18px] font-semibold text-[#5a4868]">{chengGu.total_text}</span>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1">
        {(chengGu.parts || []).map((part) => (
          <div key={part.key} className="rounded-lg bg-white px-1.5 py-1.5 text-center">
            <div className="text-[8px] text-stone-400">{part.label}</div>
            <div className="text-[10px] font-medium text-stone-700">{part.value} 两</div>
            <div className="text-[7px] text-stone-400">{part.detail}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 rounded-lg bg-white px-2.5 py-2">
        <div className="flex items-center gap-1"><Badge tone="indigo">{chengGu.band?.label}</Badge></div>
        <p className="mt-1 text-[9px] leading-5 text-stone-600">{chengGu.band?.summary}</p>
      </div>
      <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">{chengGu.note}</p>
    </div>
  );
}

export function DaYunSection({ daYun = [] }) {
  const [selected, setSelected] = useState(0);
  if (!Array.isArray(daYun) || daYun.length === 0) return null;
  const current = daYun[Math.min(selected, daYun.length - 1)];
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
      <SectionTitle icon={CalendarDays} extra={<Badge tone="indigo">大运 · 流年</Badge>}>大运与流年</SectionTitle>
      <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
        {daYun.map((item, index) => (
          <button key={`${item.start_year}-${item.gan_zhi}`} type="button" onClick={() => setSelected(index)} className={`min-w-[78px] rounded-xl border px-2 py-1.5 text-left ${selected === index ? "border-[#cbbfd6] bg-[#faf7fc]" : "border-stone-100 bg-[#FAF9F7]"}`}>
            <div className="text-[8px] text-stone-400">{item.start_age ?? "?"}–{item.end_age ?? "?"} 岁</div>
            <div className="text-[14px] font-semibold text-stone-800">{item.gan_zhi}</div>
            <div className="text-[8px] text-stone-400">{item.start_year}–{item.end_year}</div>
            <div className="text-[8px] text-[#6b5a77]">{item.ten_god}</div>
          </button>
        ))}
      </div>
      {current && (
        <div className="mt-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1">
            <Badge tone="indigo">{current.gan_zhi}</Badge>
            <Badge>{current.ten_god}</Badge>
            <Badge>{current.na_yin}</Badge>
            <span className="text-[8px] text-stone-400">{current.start_year}–{current.end_year}</span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-5">
            {(current.liu_nian || []).slice(0, 10).map((year) => (
              <div key={`${year.year}-${year.gan_zhi}`} className="rounded-lg bg-white px-1.5 py-1">
                <div className="text-[8px] text-stone-400">{year.year} · {year.age}岁</div>
                <div className="text-[10px] font-medium text-stone-700">{year.gan_zhi}</div>
                <div className="text-[7px] text-stone-400">{year.ten_god} · {year.na_yin}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">大运/流年只描述传统干支关系与节奏，不是对具体事件的预言。</p>
    </div>
  );
}
