// 今日学习任务卡：学习搭子「今天」页顶部与首页（今日）最上面共用。
// 直接显示今天要完成的学习内容、进度、完成/部分/跳过打卡，以及快了提前、慢了一键顺延。
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, BookOpen, CalendarClock, CheckCircle2, FastForward, Timer,
} from "lucide-react";
import { toast } from "sonner";
import PlanTaskList from "./PlanTaskList";
import { useBuddyState } from "@/components/buddy/panels/shared";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import { BUDDY_TINTS } from "@/lib/buddies";
import {
  advanceStudyTimer,
  flexPlanSchedule,
  focusMinutesForDate,
  formatStudyTimerClock,
  planTaskProgress,
  sanitizeFocusSessions,
  sanitizeStudyPlan,
  sanitizeStudyTimer,
  sortPlanTasks,
  studyPlanDateKey,
  studyTimerRemainingMs,
  todayPlanTasks,
  updatePlanTaskStatus,
} from "@/lib/studyPlan";
import { cn } from "@/lib/utils";

function RunningTimerPill({ timerRaw, onClick }) {
  const [nowTick, setNowTick] = useState(() => Date.now());
  const timer = timerRaw && typeof timerRaw === "object" ? sanitizeStudyTimer(timerRaw) : null;
  const running = Boolean(timer?.running);
  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => setNowTick(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running, timer?.endsAt]);
  if (!timer?.running) return null;
  const advanced = advanceStudyTimer(timer, nowTick).timer;
  const remaining = studyTimerRemainingMs(advanced, nowTick);
  const label = advanced.mode === "break" ? "休息中" : "专注中";
  const content = (
    <>
      <Timer className="h-3 w-3" />
      {label} {formatStudyTimerClock(remaining)}
    </>
  );
  if (!onClick) {
    return (
      <span className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-[#eef2ff] px-2.5 text-[10px] font-medium text-[#384877]">
        {content}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-[#eef2ff] px-2.5 text-[10px] font-medium text-[#384877] transition-colors hover:bg-[#e3e9fb]"
    >
      {content}
    </button>
  );
}

export default function StudyTodayCard({
  state,
  patch,
  tint = BUDDY_TINTS.study,
  projectTask = null,
  todayDone = false,
  createCheckin = null,
  onOpenPlan = null,
  onOpenTimer = null,
  variant = "card",
  className = "",
}) {
  const today = studyPlanDateKey();
  const plan = useMemo(() => sanitizeStudyPlan(state?.study_plan, today), [state?.study_plan, today]);
  const tasksToday = useMemo(() => todayPlanTasks(plan.tasks, today), [plan.tasks, today]);
  const progress = useMemo(() => planTaskProgress(plan.tasks, today), [plan.tasks, today]);
  const sessions = useMemo(() => sanitizeFocusSessions(state?.study_focus_sessions), [state?.study_focus_sessions]);
  const todayFocus = focusMinutesForDate(sessions, today);
  const futurePending = useMemo(
    () => plan.tasks.filter((task) => task.status === "pending" && task.date > today),
    [plan.tasks, today]
  );
  const pendingToday = tasksToday.filter((task) => task.status === "pending");
  const nextUpcoming = futurePending[0] || null;
  const accent = tint?.[2] || "#384877";
  const soft = tint?.[0] || "#eef2ff";
  const isBanner = variant === "banner";

  const saveTasks = (nextTasks) => {
    patch({
      study_plan: {
        ...(state?.study_plan && typeof state.study_plan === "object" ? state.study_plan : {}),
        tasks: sortPlanTasks(nextTasks),
        settings: plan.settings,
        updated_at: new Date().toISOString(),
      },
    });
  };

  const changeStatus = (id, status) => {
    const result = updatePlanTaskStatus(plan.tasks, id, status, new Date().toISOString());
    if (!result.task) return;
    saveTasks(result.tasks);
    if (status === "done") toast.success(`「${result.task.title}」完成打卡`);
    else if (status === "partial") toast.success("已记录做了一部分，剩下的可以顺延或改期");
    else if (status === "skipped") toast.info("已跳过这项任务，不算欠账");
    else toast.success("已恢复为待办");
    if (
      status === "done"
      && result.task.date === today
      && projectTask?.category === "checkin"
      && !todayDone
      && createCheckin?.mutateAsync
    ) {
      createCheckin.mutateAsync({
        note: `完成学习计划：${result.task.title}`.slice(0, 500),
        source: "study_plan",
      }).catch((error) => {
        if (error?.status !== 409 && error?.data?.error !== "ALREADY_CHECKED_TODAY") {
          console.warn("[study/plan] 打卡同步失败:", error?.message || error);
        }
      });
    }
  };

  const flex = (mode) => {
    const result = flexPlanSchedule(plan.tasks, today, mode);
    if (result.changed) {
      saveTasks(result.tasks);
      toast.success(result.message);
    } else {
      toast.info(result.message);
    }
  };

  const progressPct = progress.total > 0
    ? Math.round((progress.done / progress.total) * 100)
    : 0;

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-white",
        isBanner
          ? "border-stone-200/80 px-3.5 py-3.5 shadow-[0_4px_18px_rgba(56,72,119,0.06)] sm:px-4 sm:py-4"
          : "border-stone-200/80 px-3 py-3",
        className
      )}
      style={{
        background: isBanner
          ? `linear-gradient(135deg, ${soft} 0%, #ffffff 55%, #ffffff 100%)`
          : "#ffffff",
      }}
      aria-label="今日学习任务"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${accent}14`, color: accent }}
          >
            <BookOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className={cn("font-semibold text-stone-900", isBanner ? "text-[14px] sm:text-[15px]" : "text-[12.5px]")}>
                今日学习任务
              </h2>
              <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9px] text-stone-500 ring-1 ring-stone-200/80">
                {today}
              </span>
              {progress.total > 0 && (
                <span className="rounded-full px-1.5 py-0.5 text-[9px] font-medium" style={{ backgroundColor: `${accent}12`, color: accent }}>
                  {progress.done}/{progress.total} 完成
                </span>
              )}
              {todayFocus > 0 && (
                <span className="text-[9px] text-stone-400">今日专注 {todayFocus} 分钟</span>
              )}
            </div>
            {isBanner && (
              <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">
                {progress.total === 0
                  ? "把学习计划传进来，今天要做什么直接摆在这里。"
                  : pendingToday.length > 0
                    ? `接下来先完成 ${pendingToday.length} 项待办${nextUpcoming ? `，之后下一项在 ${nextUpcoming.date.slice(5)}` : ""}。`
                    : "今天安排的任务都处理完了，可以休息或提前下一项。"}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <RunningTimerPill timerRaw={state?.study_timer} onClick={onOpenTimer} />
          <button
            type="button"
            onClick={() => flex("fast")}
            disabled={futurePending.length === 0}
            title={futurePending.length > 0 ? `把「${futurePending[0].title}」提前到今天` : "后面没有可提前的待办"}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 transition-colors hover:border-stone-300 disabled:opacity-40"
          >
            <FastForward className="h-3 w-3" /> 进度快了
          </button>
          <button
            type="button"
            onClick={() => flex("slow")}
            disabled={pendingToday.length === 0}
            title="把今天还没完成的待办顺延到明天"
            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 transition-colors hover:border-stone-300 disabled:opacity-40"
          >
            <CalendarClock className="h-3 w-3" /> 进度慢了
          </button>
          {onOpenTimer && (
            <button
              type="button"
              onClick={onOpenTimer}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 transition-colors hover:border-stone-300"
            >
              <Timer className="h-3 w-3" /> 番茄钟
            </button>
          )}
          {onOpenPlan && (
            <button
              type="button"
              onClick={onOpenPlan}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 text-[10px] font-medium text-white transition-opacity active:opacity-80"
              style={{ backgroundColor: accent }}
            >
              {plan.tasks.length > 0 ? "全部计划" : "快速上传计划"} <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {progress.total > 0 && (
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${progressPct}%`, background: accent }}
          />
        </div>
      )}

      <div className={cn("mt-2.5", isBanner && tasksToday.length > 4 && "max-h-[42vh] overflow-y-auto pr-0.5")}>
        {tasksToday.length > 0 ? (
          <PlanTaskList
            tasks={tasksToday}
            onStatus={changeStatus}
            showDate={false}
            showMove={false}
            showDelete={false}
            compact
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-stone-200 bg-white/70 px-3 py-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-stone-700">今天还没有安排学习任务</p>
              <p className="mt-0.5 text-[10px] text-stone-400">
                {nextUpcoming
                  ? `下一项待办：${nextUpcoming.date} ${nextUpcoming.time || "自由时间"}「${nextUpcoming.title}」`
                  : "上传文档、PDF 或照片，几秒生成整套学习计划；也可以直接跟我说“添加任务：……”"}
              </p>
            </div>
            {onOpenPlan && (
              <button
                type="button"
                onClick={onOpenPlan}
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full bg-[#384877] px-3 text-[10.5px] font-medium text-white"
              >
                快速上传学习计划 <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {!isBanner && tasksToday.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[9.5px] text-stone-400">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" />
            {pendingToday.length > 0
              ? `还有 ${pendingToday.length} 项待完成`
              : progress.partial > 0
                ? `还有 ${progress.partial} 项做了一部分`
                : "今天的安排都处理完了"}
          </span>
          {nextUpcoming && <span className="truncate">下一项：{nextUpcoming.date.slice(5)} {nextUpcoming.title}</span>}
        </div>
      )}
      {isBanner && nextUpcoming && tasksToday.length > 0 && (
        <p className="mt-2 truncate text-[9.5px] text-stone-400">
          下一项待办：{nextUpcoming.date} {nextUpcoming.time || "自由时间"}「{nextUpcoming.title}」
        </p>
      )}
    </section>
  );
}

/** 首页（今日）顶部用：自动读取学习搭子状态并在完成计划任务时同步每日打卡。 */
export function StudyTodayBanner({
  active = false,
  profile = null,
  allTasks = [],
  onOpenPlan = null,
  onOpenTimer = null,
  className = "",
}) {
  const { state, patch } = useBuddyState("study");
  const projectTask = useMemo(() => {
    if (profile?.project_task_id) {
      const preferred = (Array.isArray(allTasks) ? allTasks : []).find((task) => task?.id === profile.project_task_id && !task.deleted_at);
      if (preferred) return preferred;
    }
    return (Array.isArray(allTasks) ? allTasks : []).find(
      (task) => !task?.deleted_at && !task?.parent_task_id && task?.metadata?._extraFields?.buddy_id === "study"
    ) || null;
  }, [allTasks, profile?.project_task_id]);
  const isCheckin = projectTask?.category === "checkin";
  const { data: checkinData } = useCheckins(projectTask?.id || "", { enabled: active && isCheckin && Boolean(projectTask) });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  if (!active) return null;
  return (
    <StudyTodayCard
      variant="banner"
      className={className}
      state={state}
      patch={patch}
      tint={BUDDY_TINTS.study}
      projectTask={projectTask}
      todayDone={Boolean(checkinData?.done_today)}
      createCheckin={createCheckin}
      onOpenPlan={onOpenPlan}
      onOpenTimer={onOpenTimer}
    />
  );
}
