// 排盘点击解释：宫位、星曜、四柱、五行、运限、奇门方位的通俗说明。
import React from "react";
import { X } from "lucide-react";
import { Badge } from "./destinyUi";

export default function DestinyExplainSheet({ explain, onClose }) {
  if (!explain) return null;
  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-stone-900/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={explain.title}
        className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl border border-stone-200 bg-[#FDFCF9] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl sm:max-w-lg sm:rounded-3xl sm:pb-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {explain.badge && <Badge tone="indigo">{explain.badge}</Badge>}
              {explain.subtitle && <span className="text-[9px] text-stone-400">{explain.subtitle}</span>}
            </div>
            <h3 className="mt-1 text-[16px] font-semibold text-stone-900">{explain.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭解释"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-2">
          {(explain.sections || []).map((section, index) => (
            <div key={`${section.title}-${index}`} className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
              <div className="text-[10px] font-semibold text-stone-800">{section.title}</div>
              {section.content && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-6 text-stone-600">{section.content}</p>}
              {section.items?.length > 0 && (
                <ul className="mt-1.5 space-y-1">
                  {section.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="text-[11px] leading-6 text-stone-600">· {item}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        {explain.disclaimer && (
          <p className="mt-2 rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{explain.disclaimer}</p>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full rounded-full border border-stone-200 py-2.5 text-[11px] text-stone-600"
        >
          知道了
        </button>
      </div>
    </div>
  );
}
