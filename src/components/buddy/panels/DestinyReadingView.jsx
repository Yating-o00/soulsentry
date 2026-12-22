// 梅花易数 / 大六壬共用的解读展示：标题、分节、行动建议、出处与免责声明。
import React from "react";
import { Badge } from "./destinyUi";

export default function DestinyReadingView({ reading, entries = [] }) {
  if (!reading) return null;
  const tone = reading.confidence === "high" ? "emerald" : reading.confidence === "low" ? "rose" : "amber";
  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-stone-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="indigo">解读</Badge>
          <Badge tone={tone}>可信度 {reading.confidence === "high" ? "较高" : reading.confidence === "low" ? "有限" : "中等"}</Badge>
        </div>
        <div className="mt-1 text-[13px] font-semibold text-stone-900">{reading.title}</div>
        {reading.plain_summary && (
          <p className="mt-1.5 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2 text-[11.5px] leading-6 text-stone-800">
            <span className="mr-1 text-[9px] font-semibold text-[#384877]">说人话</span>{reading.plain_summary}
          </p>
        )}
        {reading.summary && <p className="mt-1 text-[12px] leading-6 text-stone-700">{reading.summary}</p>}
      </div>
      {(reading.sections || []).map((section, index) => (
        <div key={`${section.title}-${index}`} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[10px] font-semibold text-stone-800">{index + 1}. {section.title}</div>
          {section.content && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-6 text-stone-600">{section.content}</p>}
          {section.items?.length > 0 && (
            <ul className="mt-0.5 space-y-0.5">
              {section.items.map((item, itemIndex) => <li key={itemIndex} className="text-[11px] leading-6 text-stone-600">· {item}</li>)}
            </ul>
          )}
        </div>
      ))}
      {(reading.actions || []).length > 0 && (
        <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
          <div className="text-[9px] tracking-widest text-[#4d6180]">可以怎么做</div>
          <ul className="mt-0.5 space-y-0.5">
            {reading.actions.map((item, index) => <li key={index} className="text-[11px] leading-6 text-stone-600">· {item}</li>)}
          </ul>
        </div>
      )}
      {(reading.sources || []).length > 0 && (
        <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[9px] tracking-widest text-stone-400">出处</div>
          <div className="mt-1 space-y-1.5">
            {reading.sources.map((source, index) => (
              <div key={`${source.source}-${source.chapter}-${index}`} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5">
                <div className="text-[10px] font-medium text-stone-700">{source.source} · {source.chapter}</div>
                {source.quote && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">“{source.quote}”</p>}
                {source.meaning && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{source.meaning}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {(entries || []).length > 0 && (
        <p className="text-[8px] leading-relaxed text-stone-400">本次检索的知识条目：{entries.map((entry) => entry.title).join("、")}</p>
      )}
      {reading.disclaimer && <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{reading.disclaimer}</p>}
    </div>
  );
}
