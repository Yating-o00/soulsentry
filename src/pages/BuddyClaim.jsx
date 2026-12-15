// 认领搭子：不再先填问卷，直接把搭子请进空间并跳到首页。
// 页面只做一次认领请求，不放动画或大面积加载页；用户的情况和目的改在搭子空间首聊里完成。
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPageUrl } from "@/utils";
import { httpRequest } from "@/api/httpClient";
import { getBuddy } from "@/lib/buddies";
import { getBuddyFromMine } from "@/lib/customBuddies";
import { preloadPage } from "@/lib/pagePreload";

export default function BuddyClaim() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const buddyId = new URLSearchParams(location.search).get("buddy") || "";
  const { data: mine, isLoading } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine"),
  });
  const builtinBuddy = getBuddy(buddyId);
  const buddy = builtinBuddy || getBuddyFromMine(buddyId, mine);
  const profile = mine?.buddies?.[buddyId];
  const startedRef = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    preloadPage("BuddySpace");
  }, []);

  useEffect(() => {
    // 内置搭子无需等待 /api/buddies/mine 返回，直接发起认领，少等一个网络往返；
    // 如果其实已经认领过，认领接口会返回 409，再直接进空间。
    if (!buddy || startedRef.current) return;
    if (!builtinBuddy && isLoading) return;
    startedRef.current = true;
    const spaceUrl = `${createPageUrl("BuddySpace")}?buddy=${encodeURIComponent(buddy.id)}`;
    if (profile?.status === "active") {
      navigate(spaceUrl, { replace: true });
      return;
    }
    (async () => {
      try {
        // 取消仍在路上的 mine 请求，避免未认领的旧快照在认领后覆盖缓存
        await queryClient.cancelQueries({ queryKey: ["buddies", "mine"] });
        const claimed = await httpRequest(`/api/buddies/${buddy.id}/claim`, {
          method: "POST",
          body: { answers: {} },
        });
        // 先把认领结果写回缓存，再跳空间；否则空间会先读到旧的「已毕业」档案，
        // 闪一下毕业提示才刷新成陪伴中。
        if (claimed?.profile) {
          queryClient.setQueryData(["buddies", "mine"], (old) => ({
            ...(old || {}),
            buddies: { ...(old?.buddies || {}), [buddy.id]: claimed.profile },
          }));
        }
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
        navigate(`${spaceUrl}&onboarding=1`, { replace: true });
      } catch (requestError) {
        if (requestError?.status === 409 || requestError?.data?.error === "ALREADY_CLAIMED") {
          queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
          navigate(spaceUrl, { replace: true });
          return;
        }
        setError(requestError?.data?.message || requestError?.message || "认领暂时没有完成，再试一次");
      }
    })();
  }, [buddy, builtinBuddy, isLoading, profile?.status, navigate, queryClient]);

  if (!buddy) {
    return (
      <div className="mx-auto flex min-h-[45vh] max-w-xl flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-stone-500">
          {isLoading ? "正在进入搭子空间…" : "这颗搭子还没有来到你的货架。"}
        </p>
        {!isLoading && (
          <Link
            to={createPageUrl("BuddyStore")}
            className="rounded-full bg-[#384877] px-4 py-2 text-xs font-medium text-white"
          >
            回搭子 Store
          </Link>
        )}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto flex min-h-[45vh] max-w-xl flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm leading-6 text-stone-600">{error}</p>
        <Link
          to={createPageUrl("BuddyStore")}
          className="rounded-full bg-[#384877] px-4 py-2 text-xs font-medium text-white"
        >
          回搭子 Store 看看
        </Link>
      </div>
    );
  }

  // 认领请求进行中：保持安静，不渲染会闪动的过渡动画。
  return (
    <div className="mx-auto flex min-h-[45vh] max-w-xl items-center justify-center px-4" aria-live="polite">
      <p className="text-xs text-stone-400">正在进入{buddy.name}的空间…</p>
    </div>
  );
}
