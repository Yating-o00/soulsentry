import React, { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { createPageUrl } from "@/utils";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";
import { BUDDY_TINTS, DEFAULT_PERSONA } from "@/lib/buddies";
import { getAllBuddies } from "@/lib/customBuddies";

// PC 端首屏高度有限：在岗搭子超过这个数量时先折叠，避免右列被拉得过长。
// 手机端是纵向长页，保持全部展开。
const PC_COLLAPSE_THRESHOLD = 3;

// 首页「进行中的陪伴」（项目卡）：认领后的搭子住在这里，直到项目走完举行毕业仪式
function BuddyCompanions() {
  const { data: mine } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine"),
  });
  const persona = mine?.persona || DEFAULT_PERSONA;
  const profiles = mine?.buddies || {};
  const allBuddies = useMemo(() => getAllBuddies(mine), [mine]);
  const active = allBuddies.filter((b) => profiles[b.id]?.status === "active");
  const collapsible = active.length > PC_COLLAPSE_THRESHOLD;
  const [expanded, setExpanded] = useState(false);
  const [lockedHeight, setLockedHeight] = useState(0);
  const listRef = useRef(null);

  // PC 端展开后用折叠时的高度做上限，内部滚动而不是把首页撑长。
  const toggleExpanded = () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setLockedHeight(listRef.current?.offsetHeight || 0);
    setExpanded(true);
  };

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-base font-semibold text-[#1c1917]">进行中的陪伴</h2>
        <span className="text-xs text-[#a8a29e]">{active.length} 颗搭子在岗</span>
      </div>
      <div className="mt-3 px-1">
        <div
          ref={listRef}
          className={cn(
            "space-y-3",
            expanded && "lg:max-h-[var(--buddy-list-max)] lg:overflow-y-auto lg:pr-1 lg:[scrollbar-width:thin]"
          )}
          style={{ "--buddy-list-max": `${lockedHeight || 264}px` }}
        >
        {active.length === 0 && (
          <Link
            to={createPageUrl("BuddyStore")}
            className="block rounded-2xl border border-dashed border-[#e7e5e4] p-5 text-center text-sm text-[#a8a29e] transition-colors hover:border-[#384877] hover:text-[#384877]"
          >
            还没有认领搭子 —— 去搭子Store挑一颗
          </Link>
        )}
        {active.map((b, index) => {
          const tint = b.tint || BUDDY_TINTS[b.id] || BUDDY_TINTS.study;
          const profile = profiles[b.id];
          const cardPersona = profile?.persona || b.defaultPersona || persona;
          const inboxCount = (Array.isArray(profile?.state?.inbox) ? profile.state.inbox : [])
            .filter((item) => item && item.status !== "dismissed")
            .length;
          // 折叠只发生在 PC（lg）；手机端不受影响，仍然展示全部搭子
          const foldedOnPc = collapsible && !expanded && index >= PC_COLLAPSE_THRESHOLD;
          return (
            <Link
              key={b.id}
              to={`${createPageUrl("BuddySpace")}?buddy=${b.id}`}
              className={cn(
                "flex items-center gap-3.5 rounded-2xl border border-stone-100 bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(36,36,36,0.04)] transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99]",
                foldedOnPc && "lg:hidden"
              )}
            >
              <Orb size={48} tint={tint} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-medium text-[#1c1917]">
                  {b.name}
                  {inboxCount > 0 && (
                    <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-normal text-emerald-700">
                      {inboxCount} 条接力
                    </span>
                  )}
                </div>
                <div className="mt-0.5 truncate text-sm text-[#57534e]">
                  {profile?.plan_title || b.greeting[cardPersona] || b.greeting.gentle}
                  <span className="ml-1.5 text-[11px] text-[#a8a29e]">{b.duration}</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0 text-[#a8a29e]" />
            </Link>
          );
        })}
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={toggleExpanded}
            aria-expanded={expanded}
            className="mt-3 hidden w-full items-center justify-center gap-1.5 rounded-2xl border border-stone-100 bg-white py-2.5 text-xs text-[#57534e] transition-colors hover:border-[#384877]/40 hover:text-[#384877] lg:flex"
          >
            {expanded ? "收起 · 可上下滑动查看" : `展开另外 ${active.length - PC_COLLAPSE_THRESHOLD} 颗搭子`}
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>
    </section>
  );
}

export default React.memo(BuddyCompanions);
