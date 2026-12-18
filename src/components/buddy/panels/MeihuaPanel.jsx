// 梅花易数：时间起卦 → 本卦/互卦/变卦 → 体用 → 针对问题的白话解读。
import React, { useState } from "react";
import { Compass, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { destinyNowTime, destinyTodayKey } from "@/lib/destinyBuddy";
import { PanelCard, TintButton } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import DestinyReadingView from "./DestinyReadingView";

const QUICK_QUESTIONS = ["这件事现在推进还是再等", "这段关系接下来怎么走", "这个选择更该看什么", "最近的工作卡点在哪"];

function HexagramBrief({ cast }) {
  return (
    <PanelCard>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[9px] tracking-widest text-stone-400">本卦</div>
          <div className="mt-0.5 text-[20px] font-semibold text-stone-900">{cast.original.symbol} {cast.original.name}</div>
          <div className="text-[9px] text-stone-400">上{cast.upper.name}（{cast.upper.nature}） · 下{cast.lower.name}（{cast.lower.nature}）</div>
        </div>
        <div className="text-right">
          <div className="text-[9px] tracking-widest text-stone-400">变卦</div>
          <div className="mt-0.5 text-[15px] font-semibold text-stone-700">{cast.changed.symbol} {cast.changed.name}</div>
          <div className="text-[8px] text-stone-400">互卦 {cast.mutual.name}</div>
        </div>
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
        <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2">
          <div className="text-[8px] tracking-widest text-[#4d6180]">动爻</div>
          <div className="mt-0.5 text-[11px] font-medium text-stone-700">第 {cast.moving_line.number} 爻 · {cast.moving_line.name}</div>
          <p className="mt-0.5 text-[9px] leading-4 text-stone-500">{cast.moving_line.text || "—"}</p>
        </div>
        <div className="rounded-xl bg-[#faf7fc] px-2.5 py-2">
          <div className="text-[8px] tracking-widest text-[#6b5a77]">体用</div>
          <div className="mt-0.5 text-[10px] text-stone-700">体 {cast.body_use.body.trigram}{cast.body_use.body.element} · 用 {cast.body_use.use.trigram}{cast.body_use.use.element}</div>
          <div className="text-[9px] font-medium text-stone-600">{cast.body_use.relation}</div>
        </div>
        <div className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
          <div className="text-[8px] tracking-widest text-stone-400">起卦</div>
          <div className="mt-0.5 text-[9px] text-stone-600">{cast.date} {cast.time}</div>
          <div className="text-[8px] text-stone-400">{cast.lunar_date} · {cast.day_gan_zhi}日</div>
        </div>
      </div>
      <div className="mt-2 rounded-xl border border-stone-100 bg-white px-3 py-2">
        <div className="text-[9px] tracking-widest text-stone-400">卦辞</div>
        <p className="mt-0.5 text-[11px] leading-6 text-stone-700">{cast.original.text}</p>
        {cast.original.image && <p className="mt-0.5 text-[9px] leading-4 text-stone-500">象曰：{cast.original.image}</p>}
      </div>
      <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{cast.body_use.summary}</p>
    </PanelCard>
  );
}

export default function MeihuaPanel({ tint, question, setQuestion, onRecord, onSwitchDaliuren }) {
  const [cast, setCast] = useState(null);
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

  const castHexagram = async () => {
    if (casting || readingLoading) return;
    setCasting(true);
    setError("");
    setReading(null);
    try {
      const data = await httpRequest("/api/destiny/meihua/cast", { method: "POST", body: requestBody() });
      setCast(data.cast);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "这次卦没有起成");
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
      const data = await httpRequest("/api/destiny/meihua/interpret", { method: "POST", body: requestBody() });
      setCast(data.cast);
      setReading(data.reading);
      onRecord?.({
        id: `meihua_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        method: "meihua",
        method_label: "梅花易数",
        question: String(question || "").trim(),
        title: data.reading?.title || "梅花易数解读",
        summary: data.reading?.summary || "",
        dimensions: ["梅花易数"],
        sources: (data.reading?.sources || []).map((source) => ({ source: source.source, chapter: source.chapter })),
        target_date: data.cast.date,
        target_time: data.cast.time,
        chart_brief: `${data.cast.original.name}之${data.cast.changed.name}，${data.cast.moving_line.name}动`,
      });
      toast.success("梅花卦象已解");
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "解读暂时没有完成");
    } finally {
      setReadingLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Compass} extra={<Badge tone="amber">默认 · 时间起卦</Badge>}>梅花易数</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          用问事当下的农历年支、月、日、时起上下卦与动爻，适合一件事的快速推演。先静下心想清楚问题，再起卦；结果只作传统文化参考。
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_QUESTIONS.map((item) => (
            <button key={item} type="button" onClick={() => setQuestion(item)} className={`rounded-full border px-2.5 py-1 text-[9px] ${question === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={question === item ? { backgroundColor: accent } : undefined}>{item}</button>
          ))}
        </div>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, 800))}
          rows={3}
          placeholder="把问题说得具体一点，例如：这个合作现在推进，还是再等一个月？"
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TintButton tint={tint} onClick={castHexagram} disabled={casting || readingLoading} className="!min-h-[36px] !px-3 text-[10px]">
            {casting ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Compass className="mr-1 h-3 w-3" />}
            {casting ? "起卦中…" : cast ? "重新起卦" : "起一卦"}
          </TintButton>
          {cast && (
            <button type="button" onClick={interpret} disabled={readingLoading || !String(question || "").trim()} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
              {readingLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {readingLoading ? "解卦中…" : "结合问题解卦"}
            </button>
          )}
          <button type="button" onClick={onSwitchDaliuren} className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] px-2.5 py-1 text-[9px] text-[#384877]">
            <RefreshCw className="h-3 w-3" /> 问题较复杂？进入大六壬专业模式
          </button>
        </div>
        {!cast && <p className="mt-1.5 text-[8px] text-stone-400">问题会用于解读，不会影响起卦数字；起卦只取当下时间。</p>}
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      </PanelCard>

      {cast && <HexagramBrief cast={cast} />}
      {reading && <DestinyReadingView reading={reading} entries={[]} />}
    </div>
  );
}
