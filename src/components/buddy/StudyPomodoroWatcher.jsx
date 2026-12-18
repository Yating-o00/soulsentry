// 学习搭子番茄钟全局推进器：挂在全局 Layout 上，切到别的页面/后台时仍按墙钟计时；
// 到点自动切阶段、写回专注记录并提醒用户（提示音 + 振动 + 系统通知 + toast）。
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { httpRequest } from "@/api/httpClient";
import {
  advanceStudyTimer,
  sanitizeFocusSessions,
  sanitizeStudyTimer,
  sanitizeStudyPlan,
  studyPlanDateKey,
} from "@/lib/studyPlan";
import { notifyStudyTimerAlert } from "@/lib/pomodoroNotify";

export default function StudyPomodoroWatcher() {
  const queryClient = useQueryClient();
  const { data: mine } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine"),
    staleTime: 30 * 1000,
  });
  const profile = mine?.buddies?.study;
  const active = profile?.status === "active";
  const rawTimer = active && profile?.state?.study_timer && typeof profile.state.study_timer === "object"
    ? profile.state.study_timer
    : null;
  const stored = useMemo(() => (rawTimer ? sanitizeStudyTimer(rawTimer) : null), [rawTimer]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const guardRef = useRef("");

  useEffect(() => {
    if (!stored?.running) return undefined;
    const sync = () => setNowTick(Date.now());
    sync();
    const interval = window.setInterval(sync, 500);
    const onVisibility = () => {
      if (!document.hidden) sync();
    };
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stored?.running, stored?.endsAt]);

  const advanced = useMemo(
    () => (stored ? advanceStudyTimer(stored, nowTick) : { timer: null, completed: null }),
    [stored, nowTick]
  );

  useEffect(() => {
    const { timer, completed } = advanced;
    if (!stored || !completed || !timer || !active) return;
    const guardKey = `${completed.id}-${completed.endedAt}`;
    if (guardRef.current === guardKey) return;
    guardRef.current = guardKey;

    const baseState = profile?.state && typeof profile.state === "object" ? profile.state : {};
    const patch = { study_timer: timer };
    if (completed.phase === "focus") {
      const sessions = sanitizeFocusSessions(baseState.study_focus_sessions);
      const session = {
        id: `focus-${completed.endAtMs}`,
        date: studyPlanDateKey(new Date(completed.endedAt)),
        taskId: completed.taskId || null,
        minutes: completed.minutes,
        endedAt: completed.endedAt,
      };
      patch.study_focus_sessions = [session, ...sessions.filter((item) => item.id !== session.id)].slice(0, 200);
    }

    queryClient.setQueryData(["buddies", "mine"], (old) => {
      if (!old?.buddies?.study || old.buddies.study.status !== "active") return old;
      const current = old.buddies.study;
      return {
        ...old,
        buddies: {
          ...old.buddies,
          study: {
            ...current,
            state: { ...(current.state && typeof current.state === "object" ? current.state : {}), ...patch },
          },
        },
      };
    });
    httpRequest("/api/buddies/study/state", { method: "POST", body: { patch } })
      .catch((error) => console.warn("[study/timer] 保存番茄钟状态失败:", error?.message || error))
      .finally(() => queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] }));

    const plan = sanitizeStudyPlan(baseState.study_plan);
    const task = completed.taskId ? plan.tasks.find((item) => item.id === completed.taskId) : null;
    if (completed.phase === "focus") {
      notifyStudyTimerAlert({
        title: "番茄钟到时间了",
        body: `完成 ${completed.minutes} 分钟专注${task ? `「${task.title}」` : ""}，起来活动一下，休息一下吧。`,
        success: true,
      });
    } else {
      notifyStudyTimerAlert({
        title: "休息结束",
        body: `已经休息 ${completed.minutes} 分钟，准备好就回来继续下一段专注。`,
        success: false,
      });
    }
  }, [advanced, stored, active, profile, queryClient]);

  return null;
}
