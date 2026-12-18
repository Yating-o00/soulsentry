// 马前课（小六壬）：农历月日时落六宫，给一条轻量的文化提示。
import React, { useEffect, useState } from "react";
import { Compass, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { httpRequest } from "@/api/httpClient";
import { destinyNowTime, destinyTodayKey } from "@/lib/destinyBuddy";

const TONE_STYLES = {
  steady: "border-emerald-200 bg-emerald-50/50",
  flowing: "border-sky-200 bg-sky-50/50",
  bright: "border-amber-200 bg-amber-50/50",
  cautious: "border-rose-200 bg-rose-50/50",
  gentle: "border-violet-200 bg-violet-50/50",
  open: "border-stone-200 bg-stone-50/60",
};

export default function MaQianKeCard({ date }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const activeDate = date || destinyTodayKey();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ date: activeDate, time: destinyNowTime() });
    httpRequest(`/api/destiny/maqianke?${params.toString()}`)
      .then((data) => { if (alive) setResult(data.maqianke); })
      .catch((requestError) => { if (alive) setError(requestError?.data?.message || requestError?.message || "马前课暂时没有落下来"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [activeDate]);

  return (
    <div className="rounded-2xl border border-stone-200/60 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(36,36,36,0.05)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400">
            <Compass className="h-3 w-3" /> 马前课
          </div>
          <p className="mt-0.5 text-[8px] text-stone-400">小六壬掌诀 · 今日节奏提示</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8px] text-stone-400">
          <ShieldCheck className="h-2.5 w-2.5" /> 文化参考
        </span>
      </div>

      {loading && <div className="flex items-center gap-2 py-5 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在落宫…</div>}
      {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      {result && !loading && (
        <div className={`mt-2 rounded-xl border px-3 py-2.5 ${TONE_STYLES[result.tone] || TONE_STYLES.steady}`}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-[22px] font-semibold tracking-tight text-stone-900">{result.name}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] text-stone-600">{result.element}</span>
                <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] text-stone-600">{result.direction}</span>
                <span className="text-[8px] text-stone-400">{result.lunar_date} · {result.time_zhi}</span>
              </div>
            </div>
            <Sparkles className="h-4 w-4 text-stone-400" />
          </div>
          <p className="mt-2 text-[10px] leading-5 text-stone-600">{result.modern}</p>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            <div className="rounded-lg bg-white/70 px-2 py-1.5">
              <div className="text-[8px] tracking-widest text-emerald-700">宜</div>
              <div className="mt-0.5 flex flex-wrap gap-1">{result.yi.map((item) => <span key={item} className="text-[8px] text-emerald-700">· {item}</span>)}</div>
            </div>
            <div className="rounded-lg bg-white/70 px-2 py-1.5">
              <div className="text-[8px] tracking-widest text-rose-600">缓一缓</div>
              <div className="mt-0.5 flex flex-wrap gap-1">{result.ji.map((item) => <span key={item} className="text-[8px] text-rose-600">· {item}</span>)}</div>
            </div>
          </div>
          <details className="mt-2 text-[8px] leading-5 text-stone-400">
            <summary className="cursor-pointer">传统口诀与落宫数</summary>
            <p className="mt-1">{result.traditional}</p>
            <p className="mt-1">{result.day_gan_zhi}日 · 月{result.numbers.month}、日{result.numbers.day}、时{result.numbers.hour}，顺数落{result.name}。</p>
          </details>
          <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
