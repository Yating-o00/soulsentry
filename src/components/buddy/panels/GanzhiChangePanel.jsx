import React, { useState } from "react";
import { Loader2, Orbit, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { destinyNowTime, destinyTodayKey } from "@/lib/destinyBuddy";
import { PanelCard, TintButton } from "./shared";
import { Badge, Field, SectionTitle } from "./destinyUi";
import DestinyReadingView from "./DestinyReadingView";

// 干支易象 · 万象推演：用户输入任何问题，服务端用日柱/时柱/变象做确定性象意推演，
// AI 只把象意翻译成白话；结果会写入问事记录。

const EXAMPLES = [
  "这件事现在推进还是再等",
  "这段关系接下来会怎么变",
  "最近工作上的变化意味着什么",
  "要不要换一个城市生活",
  "这次合作里我最该留意什么"
];

function SymbolCard({ symbol, tint }) {
  if (!symbol) return null;
  const accent = tint?.[2] || "#384877";
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] tracking-widest text-stone-400">{symbol.label}</span>
          <span className="text-[20px] font-semibold text-stone-900">{symbol.ganzhi}</span>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {symbol.element && <Badge>{symbol.element}</Badge>}
          {symbol.yin_yang && <Badge tone="indigo">{symbol.yin_yang}</Badge>}
        </div>
      </div>
      <p className="mt-1 text-[9px] leading-5 text-stone-600">{symbol.persona}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {(symbol.imagery || []).slice(0, 4).map((word) => (
          <span key={word} className="rounded-full px-1.5 py-0.5 text-[8px]" style={{ background: `${accent}12`, color: accent }}>{word}</span>
        ))}
      </div>
      {symbol.shadow && <p className="mt-1 text-[8px] leading-4 text-stone-400">{symbol.shadow}</p>}
    </div>
  );
}

function CastView({ cast, tint }) {
  const relations = [
    cast.relations?.stem?.note,
    ...(cast.relations?.branches || []).map((item) => item.note),
    cast.relations?.change_element?.note
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <SectionTitle icon={Orbit}>万象盘</SectionTitle>
          <div className="flex flex-wrap gap-1">
            <Badge tone="indigo">{cast.phase?.label || "守中"}</Badge>
            <Badge>{cast.date} {cast.time}</Badge>
            <Badge>{cast.lunar_date}</Badge>
          </div>
        </div>
        <p className="mt-1 text-[9px] leading-relaxed text-stone-500">{cast.scene}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[["年", cast.pillars?.year], ["月", cast.pillars?.month], ["日", cast.pillars?.day], ["时", cast.pillars?.hour]].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-[#faf9f7] px-2.5 py-2 text-center">
              <div className="text-[8px] tracking-widest text-stone-400">{label}柱</div>
              <div className="mt-0.5 text-[15px] font-semibold text-stone-800">{value}</div>
            </div>
          ))}
        </div>
      </PanelCard>

      <div className="grid gap-2 sm:grid-cols-3">
        <SymbolCard symbol={cast.subject} tint={tint} />
        <SymbolCard symbol={cast.guest} tint={tint} />
        <SymbolCard symbol={cast.change} tint={tint} />
      </div>

      {relations.length > 0 && (
        <PanelCard>
          <SectionTitle icon={Sparkles} extra={<Badge tone="indigo">关系与变化</Badge>}>主客之间</SectionTitle>
          <div className="mt-1 space-y-1">
            {relations.map((note, index) => (
              <p key={index} className="text-[9px] leading-5 text-stone-600">· {note}</p>
            ))}
          </div>
          <p className="mt-1.5 rounded-lg bg-stone-50 px-2.5 py-1.5 text-[9px] leading-5 text-stone-500">{cast.phase?.note}</p>
        </PanelCard>
      )}

      {(cast.signals || []).length > 0 && (
        <PanelCard>
          <SectionTitle icon={Sparkles} extra={<span className="text-[8px] text-stone-400">问题里出现的象意</span>}>问中象意</SectionTitle>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {cast.signals.map((signal) => (
              <span key={`${signal.type}-${signal.name}`} className="rounded-full border border-stone-200 px-2 py-0.5 text-[9px] text-stone-600">
                {signal.name} <span className="text-stone-400">{signal.element}</span>
              </span>
            ))}
          </div>
        </PanelCard>
      )}
    </div>
  );
}

export default function GanzhiChangePanel({ buddy, tint, onRecord }) {
  const [question, setQuestion] = useState("");
  const [date, setDate] = useState(destinyTodayKey);
  const [time, setTime] = useState(destinyNowTime);
  const [cast, setCast] = useState(null);
  const [reading, setReading] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    const text = question.trim();
    if (!text) {
      toast.info("先写一句你想推演的事");
      return;
    }
    if (loading) return;
    setLoading(true);
    setError("");
    setReading(null);
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/destiny/ganzhi/change`, {
        method: "POST",
        body: { question: text, date, time }
      });
      setCast(data.cast);
      setReading(data.reading);
      onRecord?.({
        id: `ganzhi_change_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        method: "ganzhi_change",
        method_label: "干支易象",
        question: text,
        title: data.reading?.title || "干支易象 · 万象推演",
        summary: data.reading?.summary || data.cast?.scene || "",
        chart_brief: `${data.cast?.subject?.ganzhi || ""} · ${data.cast?.guest?.ganzhi || ""} → ${data.cast?.change?.ganzhi || ""}`,
        dimensions: [],
        sources: (data.reading?.sources || []).map((source) => ({ source: source.source, chapter: source.chapter })),
        target_date: date,
        target_time: time
      });
      toast.success("这次万象推演已完成");
    } catch (err) {
      setError(err?.data?.message || err?.message || "这次推演没有完成，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle icon={Orbit} extra={<Badge tone="indigo">万象推演</Badge>}>干支易象</SectionTitle>
        </div>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          把任何问题放进干支象意里看变化：日柱作主象（你此刻的状态），时柱作客象（所问之事），再以问题指纹选出变象（变化方向）。象意用于整理问题和行动节奏，不是对现实结果的确定性预言。
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setQuestion(item)}
              className={`rounded-full border px-2.5 py-1 text-[9px] ${question === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`}
              style={question === item ? { backgroundColor: tint?.[2] || "#384877" } : undefined}
            >
              {item}
            </button>
          ))}
        </div>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value.slice(0, 800))}
          rows={3}
          placeholder="写下一件你真正想知道的事，越具体越好。例如：我已经有两个 offer，一个稳定一个成长快，今年更适合选哪个？"
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]"
        />
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <Field label="推演日期">
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-0.5 rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
          </Field>
          <Field label="推演时刻">
            <input type="time" value={time} onChange={(event) => setTime(event.target.value || destinyNowTime())} className="mt-0.5 rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
          </Field>
          <button
            type="button"
            onClick={() => { setDate(destinyTodayKey()); setTime(destinyNowTime()); }}
            className="rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-500"
          >
            用此刻
          </button>
          <TintButton tint={tint} onClick={run} disabled={loading || !question.trim()} className="!min-h-[38px] !px-3 text-[10px]">
            {loading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Send className="mr-1 h-3 w-3" />}
            {loading ? "推演中…" : "开始推演"}
          </TintButton>
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      </PanelCard>

      {cast && <CastView cast={cast} tint={tint} />}
      {reading && <DestinyReadingView reading={reading} />}
    </div>
  );
}
