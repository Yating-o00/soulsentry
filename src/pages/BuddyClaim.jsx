// 认领搭子：不再先填问卷，直接把搭子请进空间并跳到首页。
// 用户的情况和目的改在搭子空间首聊里完成，不想回答的问题可以跳过。
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createPageUrl } from "@/utils";
import { httpRequest } from "@/api/httpClient";
import { BUDDY_TINTS } from "@/lib/buddies";
import { getBuddyFromMine } from "@/lib/customBuddies";
import Orb from "@/components/buddy/Orb";

export default function BuddyClaim() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const buddyId = new URLSearchParams(location.search).get("buddy") || "";
  const { data: mine, isLoading, isError } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine"),
  });
  const buddy = getBuddyFromMine(buddyId, mine);
  const profile = mine?.buddies?.[buddyId];
  const tint = buddy?.tint || BUDDY_TINTS[buddyId] || BUDDY_TINTS.study;
  const startedRef = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!buddy || isLoading || startedRef.current) return;
    startedRef.current = true;
    const spaceUrl = `${createPageUrl("BuddySpace")}?buddy=${encodeURIComponent(buddy.id)}`;
    if (profile?.status === "active") {
      navigate(spaceUrl, { replace: true });
      return;
    }
    (async () => {
      try {
        await httpRequest(`/api/buddies/${buddy.id}/claim`, {
          method: "POST",
          body: { answers: {} },
        });
        queryClient.invalidateQueries({ queryKey: ["buddies"] });
        queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
        navigate(`${spaceUrl}&onboarding=1`, { replace: true });
      } catch (requestError) {
        if (requestError?.status === 409 || requestError?.data?.error === "ALREADY_CLAIMED") {
          navigate(spaceUrl, { replace: true });
          return;
        }
        const message = requestError?.data?.message || requestError?.message || "认领暂时没有完成，再试一次";
        setError(message);
        toast.error(message);
      }
    })();
  }, [buddy, isLoading, profile?.status, navigate, queryClient]);

  const notFound = !isLoading && !buddy;

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 py-10 text-center">
      {buddy ? (
        <>
          <Orb size={64} tint={tint} />
          <h1 className="mt-4 text-xl font-semibold text-stone-900">
            {error ? `暂时没能认领${buddy.name}` : `正在进入${buddy.name}的空间`}
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-6 text-stone-500">
            {error
              ? error
              : "认领后直接进入搭子空间。接下来在首页对话里告诉它你的情况和目的，方案会按你的目标定制；不想回答的问题可以跳过。"}
          </p>
          {!error && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs text-stone-500 shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              正在把{buddy.name}请进空间…
            </div>
          )}
          {error && (
            <Link
              to={createPageUrl("BuddyStore")}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#384877] px-5 text-sm font-medium text-white"
            >
              回搭子 Store 看看 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-stone-200 bg-white px-5 py-6">
          <p className="text-sm text-stone-500">
            {isLoading && !isError ? "正在准备搭子…" : notFound ? "这颗搭子还没有来到你的货架。" : "暂时没能加载搭子，请稍后再试。"}
          </p>
          <Link
            to={createPageUrl("BuddyStore")}
            className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#384877] px-5 text-sm font-medium text-white"
          >
            回搭子 Store <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
