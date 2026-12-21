// 今日 · 一起成长：搭子与用户逐项对应——今天做了什么 / 各自学到什么 / 明天再做什么。
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function StudyGrowthComparison({ buddy, rows, feedback, onSave, dateLabel = "今日", tint }) {
  const defaultActivity = rows.find((row) => row.key === "activity")?.defaultUser || "";
  const [values, setValues] = useState(() => ({
    activity: feedback?.activity || defaultActivity,
    learned: feedback?.learned || "",
    tomorrow: feedback?.tomorrow || "",
  }));

  useEffect(() => {
    setValues({
      activity: feedback?.activity || defaultActivity,
      learned: feedback?.learned || "",
      tomorrow: feedback?.tomorrow || "",
    });
  }, [feedback?.activity, feedback?.learned, feedback?.tomorrow, feedback?.at, defaultActivity]);

  const setters = {
    activity: (value) => setValues((current) => ({ ...current, activity: value })),
    learned: (value) => setValues((current) => ({ ...current, learned: value })),
    tomorrow: (value) => setValues((current) => ({ ...current, tomorrow: value })),
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!values.learned.trim() && !values.tomorrow.trim() && !values.activity.trim()) {
          toast.info("在对照里写下你的记录、收获或方向，就可以保存");
          return;
        }
        onSave({
          activity: values.activity.trim().slice(0, 300),
          learned: values.learned.trim().slice(0, 300),
          tomorrow: values.tomorrow.trim().slice(0, 200),
        });
      }}
      className="rounded-2xl border border-stone-200 bg-white p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-medium tracking-widest text-stone-500">{dateLabel} · 一起成长</div>
          <div className="mt-0.5 text-[9px] text-stone-400">{buddy.name}和你逐项对应，写下属于你的那一份</div>
        </div>
        {feedback?.at && <span className="shrink-0 text-[8px] text-stone-400">已保存</span>}
      </div>

      <div className="mt-2 space-y-2">
        {rows.map((row) => (
          <div key={row.key} className="rounded-xl border border-stone-100 bg-[#FAF9F7]/60 p-2">
            <div className="text-[9px] font-medium text-stone-500">{row.label}</div>
            <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
              <div className="rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-2.5 py-2">
                <div className="text-[8px] font-medium text-[#4d6180]">{buddy.name}</div>
                <p className="mt-1 whitespace-pre-wrap text-[9.5px] leading-relaxed text-stone-700">{row.buddy}</p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-white px-2.5 py-2">
                <div className="text-[8px] font-medium text-stone-400">你</div>
                <textarea
                  rows={row.key === "activity" ? 3 : 2}
                  maxLength={row.key === "tomorrow" ? 200 : 300}
                  value={values[row.key] || ""}
                  onChange={(event) => setters[row.key]?.(event.target.value)}
                  placeholder={row.placeholder}
                  className="mt-1 w-full resize-none border-0 bg-transparent p-0 text-[9.5px] leading-relaxed text-stone-700 outline-none placeholder:text-stone-400"
                />
                {row.key === "activity" && row.defaultUser && !feedback?.activity && (
                  <p className="mt-1 text-[8px] text-stone-400">已按你今天的记录自动带入，可以直接修改</p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <button
        type="submit"
        className="mt-2.5 w-full rounded-full py-2 text-[10.5px] font-medium text-white transition-opacity active:opacity-80"
        style={{ backgroundColor: tint?.[2] || "#384877" }}
      >
        保存我的对照
      </button>

      {(feedback?.learned || feedback?.tomorrow) && (
        <div className="mt-2 rounded-xl border border-[#e3e9f4] bg-[#f7f9fd] px-2.5 py-2">
          <div className="text-[8px] text-[#4d6180]">{buddy.name}</div>
          <p className="mt-0.5 text-[9px] leading-4 text-stone-600">
            {feedback.learned ? `“${feedback.learned.slice(0, 30)}”我记住了。` : ""}
            {feedback.tomorrow ? `明天先试「${feedback.tomorrow.slice(0, 30)}」，需要时我帮你拆小。` : ""}
          </p>
        </div>
      )}
    </form>
  );
}
