// 学习搭子 · 单独番茄钟：专注/休息计时、自定义时长、关联学习任务，墙钟持久化；
// 离开页面后由全局 StudyPomodoroWatcher 继续推进并按结束时间自动提醒。
import React, { useEffect, useMemo, useState } from "react";
import {
  Clock3, Pause, Play, Timer, TimerReset,
} from "lucide-react";
import { toast } from "sonner";
import { useBuddyState, todayKey } from "./shared";
import {
  advanceStudyTimer,
  configureStudyTimer,
  defaultStudyTimer,
  focusMinutesForDate,
  formatStudyTimerClock,
  pauseStudyTimer,
  resetStudyTimer,
  sanitizeFocusSessions,
  sanitizeStudyPlan,
  sanitizeStudyTimer,
  setStudyTimerTask,
  sortPlanTasks,
  startStudyTimer,
  studyTimerProgress,
  studyTimerRemainingMs,
  switchStudyTimerMode,
} from "@/lib/studyPlan";
import { cn } from "@/lib/utils";

const FOCUS_PRESETS = [15, 25, 30, 45, 60];
const BREAK_PRESETS = [5, 10, 15];

function requestTimerNotificationPermission() {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      const result = Notification.requestPermission?.();
      if (result && typeof result.catch === "function") result.catch(() => {});
    }
  } catch (_error) {
    // 浏览器不支持通知时仍保留页面提示音与 toast
  }
}

function formatSessionTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit" }).format(date);
}

export default function StudyTimerPanel({ tint }) {
  const { state, patch } = useBuddyState("study");
  const today = todayKey();
  const storedRaw = state?.study_timer && typeof state.study_timer === "object" ? state.study_timer : null;
  const baseTimer = useMemo(() => (storedRaw ? sanitizeStudyTimer(storedRaw) : defaultStudyTimer()), [storedRaw]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState("");
  const timer = useMemo(() => advanceStudyTimer(baseTimer, nowTick).timer, [baseTimer, nowTick]);
  const running = timer.running;
  const remainingMs = studyTimerRemainingMs(timer, nowTick);
  const progress = studyTimerProgress(timer, nowTick);
  const mode = timer.mode;
  const isBreak = mode === "break";
  const accent = tint?.[1] || "#90a8d6";
  const muted = tint?.[0] || "#eef2ff";

  useEffect(() => {
    if (!running) return undefined;
    const sync = () => setNowTick(Date.now());
    sync();
    const interval = window.setInterval(sync, 500);
    const onVisibility = () => { if (!document.hidden) sync(); };
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [running, timer.endsAt]);

  const plan = useMemo(() => sanitizeStudyPlan(state?.study_plan, today), [state?.study_plan, today]);
  const pendingTasks = useMemo(
    () => sortPlanTasks(plan.tasks.filter((task) => task.status === "pending")),
    [plan.tasks]
  );
  const linkedTask = timer.taskId ? plan.tasks.find((task) => task.id === timer.taskId) || null : null;
  const sessions = useMemo(() => sanitizeFocusSessions(state?.study_focus_sessions), [state?.study_focus_sessions]);
  const todayFocus = focusMinutesForDate(sessions, today);
  const todaySessions = sessions.filter((session) => session.date === today);

  const saveTimer = (nextTimer) => patch({ study_timer: nextTimer });

  const toggleRun = () => {
    const ts = Date.now();
    if (running) {
      saveTimer(pauseStudyTimer(timer, ts));
      return;
    }
    requestTimerNotificationPermission();
    saveTimer(startStudyTimer(timer, ts));
    toast.success(`${isBreak ? "休息" : "专注"}计时开始，到时间会自动提醒你`);
  };

  const reset = () => {
    saveTimer(resetStudyTimer(timer, Date.now()));
  };

  const applyPreset = (minutes) => {
    saveTimer(configureStudyTimer(timer, { minutes, mode, start: false, now: Date.now() }));
  };

  const applyCustomMinutes = () => {
    const minutes = Math.round(Number(customMinutes));
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) {
      toast.info("先输入 1 到 240 之间的分钟数");
      return;
    }
    saveTimer(configureStudyTimer(timer, { minutes, mode, start: false, now: Date.now() }));
    setCustomMinutes("");
    toast.success(`已设定 ${minutes} 分钟${isBreak ? "休息" : "专注"}`);
  };

  const changeMode = (nextMode) => {
    if (nextMode === mode) return;
    saveTimer(switchStudyTimerMode(timer, nextMode, Date.now()));
  };

  const changeTask = (taskId) => {
    saveTimer(setStudyTimerTask(timer, taskId || null));
  };

  const presets = isBreak ? BREAK_PRESETS : FOCUS_PRESETS;
  const phaseMinutes = Math.round(timer.durationMs / 60000);
  const dialBackground = `conic-gradient(${accent} ${Math.round(progress * 360)}deg, rgba(255,255,255,0.14) 0deg)`;
  const statusLabel = running
    ? (isBreak ? "正在休息" : "正在专注")
    : remainingMs > 0 && remainingMs < timer.durationMs
      ? "已暂停，准备好再继续"
      : "准备好了再开始";

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section
          className="relative overflow-hidden rounded-3xl p-4 text-white shadow-[0_12px_30px_rgba(32,45,78,0.18)] sm:p-5"
          style={{ background: "linear-gradient(150deg, #222d49 0%, #384877 62%, #2a3c63 100%)" }}
          aria-label="学习番茄钟"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[9px] font-medium tracking-[0.24em] text-white/50">FOCUS TIMER</div>
              <h2 className="mt-0.5 text-[17px] font-semibold tracking-wide">番茄钟</h2>
            </div>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] text-white/80">
              今日专注 {todayFocus} 分钟
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 sm:gap-5">
            <div className="relative h-[180px] w-[180px] shrink-0 rounded-full p-[7px] sm:h-[196px] sm:w-[196px]" style={{ background: dialBackground }}>
              <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[#232f4e] shadow-inner">
                <div className="flex items-center gap-1 text-[9px] tracking-widest text-white/50">
                  <Timer className="h-3 w-3" /> {isBreak ? "休息" : "专注"} · {phaseMinutes} 分钟
                </div>
                <strong className="mt-1 font-mono text-[38px] font-semibold leading-none tracking-tight text-white sm:text-[42px]">
                  {formatStudyTimerClock(remainingMs)}
                </strong>
                <span className="mt-2 text-[10px] text-white/65">{statusLabel}</span>
              </div>
            </div>

            <div className="min-w-[150px] flex-1 space-y-2.5">
              <div className="flex rounded-full bg-white/10 p-0.5">
                {[{ key: "focus", label: "专注" }, { key: "break", label: "休息" }].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => changeMode(item.key)}
                    className={cn(
                      "min-h-[30px] flex-1 rounded-full text-[10.5px] font-medium transition-colors",
                      mode === item.key ? "bg-white text-[#26324f]" : "text-white/65 hover:text-white"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="block">
                <span className="text-[9px] text-white/55">关联学习任务</span>
                <select
                  value={timer.taskId || ""}
                  onChange={(event) => changeTask(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-white/10 px-2.5 py-2 text-[10.5px] text-white outline-none backdrop-blur-sm [&>option]:text-stone-800"
                >
                  <option value="">不关联任务</option>
                  {pendingTasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.date === today ? "今天" : task.date.slice(5)} · {task.title}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="text-[9px] text-white/55">时长预设（分钟）</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {presets.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => applyPreset(minutes)}
                      className={cn(
                        "min-h-[28px] rounded-full border px-2.5 text-[10px] transition-colors",
                        phaseMinutes === minutes && remainingMs === timer.durationMs
                          ? "border-white bg-white font-medium text-[#26324f]"
                          : "border-white/20 bg-white/5 text-white/80 hover:bg-white/15"
                      )}
                    >
                      {minutes} 分钟
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    max="240"
                    inputMode="numeric"
                    value={customMinutes}
                    onChange={(event) => setCustomMinutes(event.target.value.slice(0, 3))}
                    placeholder="自定义分钟"
                    className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] text-white placeholder:text-white/40 outline-none focus:border-white/40"
                  />
                  <button
                    type="button"
                    onClick={applyCustomMinutes}
                    disabled={!customMinutes.trim()}
                    className="min-h-[28px] shrink-0 rounded-full border border-white/20 px-2.5 text-[10px] text-white/85 disabled:opacity-40"
                  >
                    设定
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleRun}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[12.5px] font-semibold text-[#26324f] transition-transform active:scale-[0.99]"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? (isBreak ? "暂停休息" : "暂停专注") : remainingMs > 0 && remainingMs < timer.durationMs ? "继续" : "开始"}
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-full border border-white/20 bg-white/10 text-white/85 transition-colors hover:bg-white/20"
              aria-label="重置番茄钟"
              title="重置番茄钟"
            >
              <TimerReset className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2.5 text-center text-[9px] leading-relaxed text-white/45">
            {linkedTask ? `正在为「${linkedTask.title}」计时 · ` : ""}
            切到其他页面或刷新后也会按结束时间继续计时，到点自动提醒。
          </p>
        </section>

        <section className="rounded-3xl border border-stone-200 bg-white p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[9px] tracking-widest text-stone-400">TODAY'S FOCUS</div>
              <h3 className="mt-0.5 text-[13px] font-semibold text-stone-900">今日专注记录</h3>
            </div>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium"
              style={{ backgroundColor: muted, color: tint?.[2] || "#384877" }}
            >
              <Clock3 className="h-3 w-3" /> {todayFocus} 分钟
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
              <div className="text-[9px] text-stone-400">今日次数</div>
              <div className="mt-0.5 text-[15px] font-semibold text-stone-800">{todaySessions.length}</div>
            </div>
            <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
              <div className="text-[9px] text-stone-400">今日时长</div>
              <div className="mt-0.5 text-[15px] font-semibold text-stone-800">{todayFocus}<span className="ml-0.5 text-[9px] font-normal text-stone-400">分</span></div>
            </div>
            <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
              <div className="text-[9px] text-stone-400">关联任务</div>
              <div className="mt-0.5 truncate text-[10px] font-medium text-stone-700">{linkedTask?.title || "未关联"}</div>
            </div>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-[10px] text-stone-400">
              <span>最近专注记录</span>
              <span>共 {sessions.length} 条</span>
            </div>
            {todaySessions.length === 0 ? (
              <div className="mt-2 rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-5 text-center">
                <Timer className="mx-auto h-5 w-5 text-stone-300" />
                <p className="mt-2 text-[10px] text-stone-400">今天还没有完成番茄钟。</p>
                <p className="mt-0.5 text-[9px] text-stone-400">设好时长点开始，完成后会自动记在这里。</p>
              </div>
            ) : (
              <div className="mt-1.5 space-y-1.5">
                {todaySessions.slice(0, 8).map((session) => {
                  const task = session.taskId ? plan.tasks.find((item) => item.id === session.taskId) : null;
                  return (
                    <div key={session.id} className="flex items-center gap-2 rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#384877] ring-1 ring-stone-100">
                        <Timer className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[10.5px] font-medium text-stone-700">
                          {session.minutes} 分钟专注{task ? ` · ${task.title}` : ""}
                        </div>
                        <div className="mt-0.5 text-[9px] text-stone-400">{formatSessionTime(session.endedAt)} 完成</div>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8.5px] text-emerald-700">已完成</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-3 rounded-xl bg-[#f6f8fd] px-3 py-2 text-[9.5px] leading-relaxed text-[#4d6180]">
            也可以直接在陪学对话框里说「设定一个 30 分钟的番茄钟」或「暂停番茄钟」「继续番茄钟」，会同步到这里一起计时。
          </div>
        </section>
      </div>
    </div>
  );
}
