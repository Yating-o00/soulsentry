// 教陪搭子的番茄钟后台推进器：挂在搭子空间层，用户切到其它板块时计时仍按墙钟走，
// 到点自动切换阶段、写回服务器，并给出提醒。
import { useEffect, useMemo, useRef, useState } from "react";
import { normalizePomodoro } from "@/lib/pomodoro";
import { notifyPomodoroTransition } from "@/lib/pomodoroNotify";
import { todayAssignments, useTutorState } from "@/components/buddy/panels/useTutorState";

export default function TutorPomodoroWatcher({ buddyId }) {
  const { tutor, update } = useTutorState(buddyId);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const transitionGuardRef = useRef("");
  const storedPomodoro = tutor.pomodoro && typeof tutor.pomodoro === "object" && tutor.pomodoro.assignmentId
    ? tutor.pomodoro
    : null;
  const pomodoro = useMemo(() => normalizePomodoro(storedPomodoro, nowTick), [storedPomodoro, nowTick]);
  const today = todayAssignments(tutor);
  const activeItem = pomodoro
    ? today.find((item) => item.id === pomodoro.assignmentId && item.status !== "done") || null
    : null;

  useEffect(() => {
    if (!activeItem || !pomodoro?.running) return undefined;
    setNowTick(Date.now());
    const interval = window.setInterval(() => setNowTick(Date.now()), 500);
    const syncNow = () => setNowTick(Date.now());
    const onVisibility = () => {
      if (!document.hidden) syncNow();
    };
    window.addEventListener("focus", syncNow);
    window.addEventListener("pageshow", syncNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncNow);
      window.removeEventListener("pageshow", syncNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeItem?.id, pomodoro?.running]);

  useEffect(() => {
    if (!storedPomodoro || !pomodoro || pomodoro === storedPomodoro || !activeItem) return;
    const guardKey = `${storedPomodoro.endsAt || "paused"}-${pomodoro.mode}-${pomodoro.updatedAt}-${pomodoro.completedFocusSessions}`;
    if (transitionGuardRef.current === guardKey) return;
    transitionGuardRef.current = guardKey;
    update({ ...tutor, pomodoro });
    notifyPomodoroTransition(storedPomodoro, pomodoro);
  }, [storedPomodoro, pomodoro, activeItem?.id]);

  return null;
}
