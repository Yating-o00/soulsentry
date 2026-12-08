// 大六壬专业模式：月将加时 → 天地盘 → 四课 → 三传 → 天将 → 针对复杂问题的解读。
import React, { useState } from "react";
import { ArrowRight, Compass, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { destinyNowTime, destinyTodayKey } from "@/lib/destinyBuddy";
import { PanelCard, TintButton } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import DestinyReadingView from "./DestinyReadingView";

function PlateGrid({ chart }) {
  const highlighted = new Set((chart.transmissions || []).map((item) => item.branch));
  return (
    <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">
      {chart.plate.map((cell) => (
        <div
          key={cell.earth}
          className={`rounded-lg border px-1.5 py-1 text-center ${highlighted.has(cell.sky) ? "border-[#c9d5ef] bg-[#f6f8fd]" : "border-stone-100 bg-white"}`}
        >
          <div className="text-[8px] text-stone-400">{cell.earth}位{cell.is_hour ? " · 时" : ""}{cell.is_day_branch ? " · 日" : ""}</div>
          <div className="mt-0.5 text-[12px] font-semibold text-stone-800">{cell.sky}</div>
          <div className="text-[8px] text-stone-400">{cell.general}</div>
          <div className="text-[7px] text-stone-300">{cell.sky_element}</div>
        </div>
      ))}
    </div>
  );
}

function ChartView({ chart }) {
  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-[9px] tracking-widest text-stone-400">大六壬 · 简化专业盘</div>
            <div className="mt-0.5 text-[16px] font-semibold text-stone-900">{chart.day_gan_zhi}日 · {chart.hour_branch}时 · {chart.day_night}</div>
            <div className="text-[9px] text-stone-400">{chart.date} {chart.time} · {chart.lunar_date}</div>
          </div>
          <div className="flex flex-wrap gap-1">
            <Badge tone="indigo">{chart.month_general.branch}将{chart.month_general.name}</Badge>
            <Badge>{chart.month_general.solar_term}后</Badge>
            <Badge tone="amber">{chart.day_stem}{chart.day_stem_element}</Badge>
            <Badge>旬空 {chart.xun_kong}</Badge>
          </div>
        </div>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
          <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2">
            <div className="text-[8px] tracking-widest text-[#4d6180]">贵人</div>
            <div className="mt-0.5 text-[11px] font-medium text-stone-700">{chart.noble.label}</div>
            <div className="text-[8px] text-stone-400">落 {chart.noble.earth} 位</div>
          </div>
          <div className="rounded-xl bg-[#faf7fc] px-2.5 py-2">
            <div className="text-[8px] tracking-widest text-[#6b5a77]">课体</div>
            <div className="mt-0.5 text-[11px] font-medium text-stone-700">{chart.pattern.name}</div>
            <p className="mt-0.5 text-[8px] leading-4 text-stone-500">{chart.pattern.note}</p>
          </div>
          <div className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
            <div className="text-[8px] tracking-widest text-stone-400">初传取法</div>
            <div className="mt-0.5 text-[10px] font-medium text-stone-700">{chart.initial.method}</div>
            <div className="text-[8px] text-stone-400">{chart.initial.simplified ? "简化取法，非完整九宗门" : "常规取法"}</div>
          </div>
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Compass} extra={<Badge tone="indigo">月将加时</Badge>}>天地盘</SectionTitle>
        <p className="mt-0.5 text-[8px] leading-relaxed text-stone-400">每格为“地盘位 / 天盘神”；蓝色为三传所落，时、日标出占时与日支。天将按贵人顺逆排布。</p>
        <div className="mt-2"><PlateGrid chart={chart} /></div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Sparkles} extra={<Badge>四课</Badge>}>四课</SectionTitle>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {chart.four_lessons.map((lesson) => (
            <div key={lesson.name} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-medium text-stone-600">{lesson.name}</span>
                <span className="text-[8px] text-stone-400">{lesson.upper_controls_lower ? "上克下" : lesson.lower_controls_upper ? "下贼上" : "无明显克"}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-stone-800">
                <span>{lesson.lower}<span className="ml-0.5 text-[8px] font-normal text-stone-400">{lesson.lower_element}</span></span>
                <ArrowRight className="h-3 w-3 text-stone-300" />
                <span>{lesson.upper}<span className="ml-0.5 text-[8px] font-normal text-stone-400">{lesson.upper_element}</span></span>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={ArrowRight} extra={<Badge tone="amber">初传 → 中传 → 末传</Badge>}>三传</SectionTitle>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
          {chart.transmissions.map((item) => (
            <div key={item.step} className="rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-2.5 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] text-[#4d6180]">{item.label}</span>
                <Badge tone="indigo">{item.general}</Badge>
              </div>
              <div className="mt-1 text-[18px] font-semibold text-stone-900">{item.branch}</div>
              <div className="text-[8px] text-stone-400">{item.element} · {item.yin_yang}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{chart.pattern.note}</p>
      </PanelCard>

      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{chart.disclaimer}</p>
    </div>
  );
}

export default function DaliurenPanel({ tint, question, setQuestion, onRecord, onSwitchMeihua }) {
  const [chart, setChart] = useState(null);
  const [casting, setCasting] = useState(false);
  const [reading, setReading] = useState(null);
  const [readingLoading, setReadingLoading] = useState(false);
  const [error, setError] = useState("");
  const accent = tint?.[2] || "#384877";

  const requestBody = () => ({
    question: String(question || "").trim(),
    date: destinyTodayKey(),
    time: destinyNowTime(),
  });

  const castChart = async () => {
    if (casting || readingLoading) return;
    setCasting(true);
    setError("");
    setReading(null);
    try {
      const data = await httpRequest("/api/destiny/daliuren/cast", { method: "POST", body: requestBody() });
      setChart(data.chart);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "这次课没有起成");
    } finally {
      setCasting(false);
    }
  };

  const interpret = async () => {
    if (!String(question || "").trim()) {
      toast.info("先写一句你想问的事");
      return;
    }
    if (readingLoading) return;
    setReadingLoading(true);
    setError("");
    try {
      const data = await httpRequest("/api/destiny/daliuren/interpret", { method: "POST", body: requestBody() });
      setChart(data.chart);
      setReading(data.reading);
      onRecord?.({
        id: `daliuren_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        method: "daliuren",
        method_label: "大六壬",
        question: String(question || "").trim(),
        title: data.reading?.title || "大六壬解读",
        summary: data.reading?.summary || "",
        dimensions: ["大六壬"],
        sources: (data.reading?.sources || []).map((source) => ({ source: source.source, chapter: source.chapter })),
        target_date: data.chart.date,
        target_time: data.chart.time,
        chart_brief: `${data.chart.pattern.name} · ${(data.chart.transmissions || []).map((item) => item.branch).join("→")}`,
      });
      toast.success("六壬课象已解");
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "解读暂时没有完成");
    } finally {
      setReadingLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Compass} extra={<Badge tone="indigo">专业模式 · 复杂问题</Badge>}>大六壬</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          月将加时起天地盘，再取四课、三传与天将。适合多方关系、长期决策、推进节奏等复杂问题；本页为简化专业盘，不覆盖九宗门全部细节。
        </p>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, 800))}
          rows={3}
          placeholder="把复杂问题说具体：涉及哪些人、你想决定什么、最担心哪一步？"
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TintButton tint={tint} onClick={castChart} disabled={casting || readingLoading} className="!min-h-[36px] !px-3 text-[10px]">
            {casting ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Compass className="mr-1 h-3 w-3" />}
            {casting ? "起课中…" : chart ? "重新起课" : "起一课"}
          </TintButton>
          {chart && (
            <button type="button" onClick={interpret} disabled={readingLoading || !String(question || "").trim()} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
              {readingLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {readingLoading ? "解课中…" : "结合问题解课"}
            </button>
          )}
          <button type="button" onClick={onSwitchMeihua} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">先用梅花快速起卦</button>
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      </PanelCard>

      {chart && <ChartView chart={chart} />}
      {reading && <DestinyReadingView reading={reading} entries={[]} />}
    </div>
  );
}
