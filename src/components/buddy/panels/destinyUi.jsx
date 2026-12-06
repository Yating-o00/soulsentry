import React from "react";

export function Badge({ tone = "stone", children }) {
  const cls = tone === "rose"
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : tone === "emerald"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : tone === "ember"
          ? "border-[#efd2b6] bg-[#fdf3ea] text-[#a15c2a]"
          : tone === "indigo"
            ? "border-[#c9d5ef] bg-[#f6f8fd] text-[#384877]"
            : "border-stone-200 bg-white text-stone-500";
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-medium ${cls}`}>{children}</span>;
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="text-[9px] tracking-wide text-stone-400">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[8px] leading-relaxed text-stone-400">{hint}</span>}
    </label>
  );
}

export function SectionTitle({ icon: Icon, children, extra }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-stone-400">
        {Icon && <Icon className="h-3 w-3" />} {children}
      </div>
      {extra}
    </div>
  );
}

export function BirthFields({ value, onChange, compact = false }) {
  const update = (key, next) => onChange({ ...value, [key]: next });
  return (
    <div className={`grid gap-2 ${compact ? "grid-cols-2 sm:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-5"}`}>
      <Field label="称呼">
        <input value={value.name || ""} onChange={(event) => update("name", event.target.value.slice(0, 20))} placeholder="可选" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" />
      </Field>
      <Field label="性别">
        <select value={value.gender} onChange={(event) => update("gender", event.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]">
          <option value="female">女</option>
          <option value="male">男</option>
        </select>
      </Field>
      <Field label="历法">
        <select value={value.calendar} onChange={(event) => update("calendar", event.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]">
          <option value="solar">公历</option>
          <option value="lunar">农历</option>
        </select>
      </Field>
      <Field label={value.calendar === "lunar" ? "农历日期" : "出生日期"}>
        <input type="date" value={value.date || ""} onChange={(event) => update("date", event.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
      </Field>
      <Field label="出生时间">
        <input type="time" value={value.time || "12:00"} onChange={(event) => update("time", event.target.value || "12:00")} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
      </Field>
    </div>
  );
}

export function ScoreBar({ label, score, tint }) {
  return (
    <div>
      <div className="flex items-center justify-between text-[9px] text-stone-500">
        <span>{label}</span>
        <span className="font-semibold text-stone-700">{score}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full" style={{ width: `${score}%`, backgroundColor: tint?.[2] || "#384877" }} />
      </div>
    </div>
  );
}
