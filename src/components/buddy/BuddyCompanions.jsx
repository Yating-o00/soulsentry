import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { createPageUrl } from "@/utils";
import { httpRequest } from "@/api/httpClient";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";
import { BUDDY_STYLES, BUDDY_TINTS, DEFAULT_PERSONA } from "@/lib/buddies";
import { getAllBuddies } from "@/lib/customBuddies";
import { preloadPage } from "@/lib/pagePreload";

// PC 端首屏高度有限：在岗搭子超过这个数量时，列表固定高度并直接上下滚动，
// 不再放「展开/收起」按钮，避免把首页撑长。手机端是纵向长页，保持全部展开。
const PC_SCROLL_THRESHOLD = 3;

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
  const scrollOnPc = active.length > PC_SCROLL_THRESHOLD;

  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-base font-semibold text-[#1c1917]">进行中的陪伴</h2>
        <span className="text-xs text-[#a8a29e]">{active.length}</span>
      </div>
      <div className="mt-3 px-1">
        <div
          className={cn(
            "space-y-3",
            scrollOnPc && "lg:max-h-[17rem] lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain lg:pr-1 lg:[scrollbar-width:thin]"
          )}
        >
        {active.length === 0 && (
          <Link
            to={createPageUrl("BuddyStore")}
            className="block rounded-2xl border border-dashed border-[#e7e5e4] p-5 text-center text-sm text-[#a8a29e] transition-colors hover:border-[#384877] hover:text-[#384877]"
          >
            去搭子 Store 挑一颗
          </Link>
        )}
        {active.map((b) => {
          const tint = b.tint || BUDDY_TINTS[b.id] || BUDDY_TINTS.study;
          const style = BUDDY_STYLES[b.id] || BUDDY_STYLES.study;
          const profile = profiles[b.id];
          const cardPersona = profile?.persona || b.defaultPersona || persona;
          const inboxCount = (Array.isArray(profile?.state?.inbox) ? profile.state.inbox : [])
            .filter((item) => item && item.status !== "dismissed")
            .length;
          return (
            <Link
              key={b.id}
              to={`${createPageUrl("BuddySpace")}?buddy=${b.id}`}
              data-buddy-id={b.id}
              onPointerEnter={() => preloadPage("BuddySpace")}
              onTouchStart={() => preloadPage("BuddySpace")}
              onFocus={() => preloadPage("BuddySpace")}
              className="buddy-room-soft flex items-center gap-3.5 rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_3px_rgba(36,36,36,0.05)] transition-transform duration-200 hover:scale-[1.01] active:scale-[0.99]"
              style={{ borderRadius: style.radius }}
            >
              <Orb size={48} tint={tint} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 font-medium text-[#1c1917]">
                  {b.name}
                  {inboxCount > 0 && (
                    <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-normal text-emerald-700">
                      {inboxCount}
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
      </div>
    </section>
  );
}

export default React.memo(BuddyCompanions);
