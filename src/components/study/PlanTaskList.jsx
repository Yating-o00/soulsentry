// 学习计划任务列表：计划页、今日学习卡和首页顶部共用同一套任务操作。
import React from "react";
import {
  CalendarDays, Check, CheckCircle2, Clock3, Minus, RotateCcw, SkipForward, Trash2,
} from "lucide-react";
import {
  STUDY_PLAN_STATUS_LABELS,
  sortPlanTasks,
} from "@/lib/studyPlan";
import { cn } from "@/lib/utils";

const STATUS_STYLE = {
  pending: "border-stone-200 bg-[#FAF9F7] text-stone-500",
  done: "border-emerald-200 bg-emerald-50 text-emerald-700",
  partial: "border-amber-200 bg-amber-50 text-amber-700",
  skipped: "border-stone-200 bg-stone-100 text-stone-400",
};

function StatusBadge({ status }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-medium", STATUS_STYLE[status] || STATUS_STYLE.pending)}>
      {STUDY_PLAN_STATUS_LABELS[status] || "待执行"}
    </span>
  );
}

export default function PlanTaskList({
  tasks = [],
  onStatus,
  onMove,
  onDelete,
  showDate = false,
  showMove = true,
  showDelete = true,
  compact = false,
  empty = null,
}) {
  const list = sortPlanTasks(tasks);
  if (list.length === 0) return empty;
  return (
    <div className="space-y-2">
      {list.map((task) => {
        const status = task.status || "pending";
        const pending = status === "pending";
        const done = status === "done";
        return (
          <article
            key={task.id}
            className={cn(
              "rounded-2xl border bg-white transition-colors",
              compact ? "px-2.5 py-2" : "px-3 py-2.5",
              done ? "border-emerald-100/90" : "border-stone-200/80",
              status === "skipped" && "bg-stone-50/60"
            )}
          >
            <div className="flex items-start gap-2.5">
              <div className="flex shrink-0 flex-col items-end gap-0.5" style={{ minWidth: compact ? 54 : 62 }}>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-600">
                  <Clock3 className="h-3 w-3 text-stone-400" />
                  {task.time || "自由"}
                </span>
                {showDate && (
                  <span className="text-[9px] text-stone-400">{String(task.date || "").slice(5)}</span>
                )}
                <span className="text-[9px] text-stone-400">{task.duration} 分钟</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className={cn(
                    "min-w-0 break-words font-medium leading-snug text-stone-800",
                    compact ? "text-[11.5px]" : "text-[12.5px]",
                    (done || status === "skipped") && "text-stone-400 line-through decoration-stone-300"
                  )}>
                    {task.title}
                  </h4>
                  <StatusBadge status={status} />
                </div>
                {task.details && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-[10px] leading-relaxed text-stone-500">{task.details}</p>
                )}
                {task.feedback && (
                  <p className="mt-1 rounded-lg bg-[#f6f8fd] px-2 py-1 text-[9.5px] leading-relaxed text-[#4d6180]">{task.feedback}</p>
                )}
              </div>
            </div>

            {(onStatus || (showMove && onMove) || (showDelete && onDelete)) && (
              <div className={cn("mt-2 flex flex-wrap items-center gap-1.5", compact && "mt-1.5")}>
                {onStatus && (
                  pending ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onStatus(task.id, "done")}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-[#384877] px-2.5 text-[10px] font-medium text-white transition-opacity active:opacity-80"
                      >
                        <Check className="h-3 w-3" /> 完成
                      </button>
                      <button
                        type="button"
                        onClick={() => onStatus(task.id, "partial")}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 transition-colors hover:border-stone-300"
                      >
                        <Minus className="h-3 w-3" /> 做了一部分
                      </button>
                      <button
                        type="button"
                        onClick={() => onStatus(task.id, "skipped")}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-500 transition-colors hover:border-stone-300"
                      >
                        <SkipForward className="h-3 w-3" /> 跳过
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onStatus(task.id, "pending")}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 transition-colors hover:border-stone-300"
                    >
                      <RotateCcw className="h-3 w-3" /> 恢复待办
                    </button>
                  )
                )}
                {showMove && onMove && (
                  <label className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2 text-[9.5px] text-stone-500">
                    <CalendarDays className="h-3 w-3 text-stone-400" />
                    <span className="sr-only">调整「{task.title}」的日期</span>
                    <input
                      type="date"
                      value={task.date}
                      onChange={(event) => {
                        if (event.target.value && event.target.value !== task.date) onMove(task.id, event.target.value);
                      }}
                      className="h-7 bg-transparent text-[9.5px] text-stone-600 outline-none"
                    />
                  </label>
                )}
                {showDelete && onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(task.id)}
                    className="ml-auto inline-flex h-[30px] w-[30px] items-center justify-center rounded-full border border-transparent text-stone-300 transition-colors hover:border-stone-200 hover:bg-white hover:text-rose-500"
                    aria-label={`删除${task.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
            {done && onStatus && !compact && (
              <p className="mt-1.5 flex items-center gap-1 text-[9px] text-emerald-600">
                <CheckCircle2 className="h-3 w-3" /> 已打卡记录
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}
