import React, { useState } from "react";
import { CloudMoon, Loader2, Moon, Send } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { Switch } from "@/components/ui/switch";
import { PanelCard, TintButton } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import DestinyReadingView from "./DestinyReadingView";

// 解梦：先由服务端做确定性象征/情绪分析，再由解读 Agent 组织成白话。
// 传统梦象与心理视角都只作自我观察；不做诊断，不把梦当预言。

const MOODS = ["平静", "开心", "害怕", "焦虑", "悲伤", "愤怒", "困惑"];
const EXAMPLES = [
  "梦见下大雨，河水变浑",
  "被什么东西一直追",
  "牙齿一颗颗掉下来",
  "在熟悉的城市里迷路",
  "梦见已经离开的人"
];

function SymbolRow({ symbol }) {
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold text-stone-800">{symbol.label}</span>
          <Badge>{symbol.category}</Badge>
        </div>
        {symbol.hits?.length > 0 && (
          <span className="text-[8px] text-stone-400">命中：{symbol.hits.slice(0, 3).join("、")}</span>
        )}
      </div>
      <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
        <div className="rounded-lg bg-[#faf9f7] px-2 py-1.5">
          <div className="text-[8px] tracking-widest text-stone-400">传统梦象</div>
          <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{symbol.traditional}</p>
        </div>
        <div className="rounded-lg bg-[#faf9f7] px-2 py-1.5">
          <div className="text-[8px] tracking-widest text-stone-400">心理视角</div>
          <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{symbol.psychological}</p>
        </div>
      </div>
      <p className="mt-1 text-[9px] leading-5 text-stone-500">可以这样看：{symbol.advice}</p>
    </div>
  );
}

function AnalysisView({ analysis }) {
  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <SectionTitle icon={CloudMoon} extra={<Badge tone="indigo">梦境分析</Badge>}>{analysis.date} {analysis.time}</SectionTitle>
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          <Badge tone="amber">情绪：{analysis.emotion?.label || "复杂"}</Badge>
          <Badge>{analysis.tone?.label || "中性"}</Badge>
          {analysis.recurring && <Badge tone="rose">反复出现</Badge>}
          {(analysis.themes || []).map((theme) => <Badge key={theme}>{theme}</Badge>)}
        </div>
        <p className="mt-1.5 text-[10px] leading-6 text-stone-600">{analysis.tone?.note}</p>
        <p className="mt-1 text-[9px] leading-5 text-stone-500">{analysis.emotion?.note}</p>
        {(analysis.safety_notes || []).length > 0 && (
          <div className="mt-2 space-y-1 rounded-xl border border-amber-100 bg-amber-50/60 px-2.5 py-2">
            {analysis.safety_notes.map((note, index) => (
              <p key={index} className="text-[9px] leading-5 text-amber-800">{note}</p>
            ))}
          </div>
        )}
      </PanelCard>

      {(analysis.symbols || []).length > 0 ? (
        <PanelCard>
          <SectionTitle icon={Moon} extra={<span className="text-[8px] text-stone-400">共 {analysis.symbols.length} 个</span>}>梦里的象征</SectionTitle>
          <div className="mt-1.5 space-y-1.5">
            {analysis.symbols.map((symbol) => <SymbolRow key={symbol.key} symbol={symbol} />)}
          </div>
        </PanelCard>
      ) : (
        <PanelCard>
          <p className="text-[9px] leading-5 text-stone-500">没有识别到常见的梦象符号。先不用硬套解释，可以从情绪和画面入手：梦里最让你在意的是哪一幕？醒来后的感觉是什么？</p>
        </PanelCard>
      )}

      <PanelCard>
        <SectionTitle icon={Moon}>可以问自己的问题</SectionTitle>
        <ul className="mt-1 space-y-0.5">
          {(analysis.reflection_questions || []).map((question, index) => (
            <li key={index} className="text-[9px] leading-5 text-stone-600">· {question}</li>
          ))}
        </ul>
      </PanelCard>
    </div>
  );
}

export default function DreamPanel({ buddy, tint, onRecord }) {
  const [dream, setDream] = useState("");
  const [mood, setMood] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [reading, setReading] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    const text = dream.trim();
    if (text.length < 2) {
      toast.info("先描述一下你的梦");
      return;
    }
    if (loading) return;
    setLoading(true);
    setError("");
    setReading(null);
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/destiny/dream`, {
        method: "POST",
        body: { dream: text, mood, recurring }
      });
      setAnalysis(data.analysis);
      setReading(data.reading);
      onRecord?.({
        id: `dream_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        method: "dream",
        method_label: "解梦",
        question: text.slice(0, 80),
        title: data.reading?.title || "解梦",
        summary: data.reading?.summary || data.analysis?.traditional_summary || "",
        chart_brief: (data.analysis?.symbols || []).map((symbol) => symbol.label).slice(0, 4).join(" · "),
        dimensions: [],
        sources: [],
        target_date: data.analysis?.date,
        target_time: data.analysis?.time
      });
      toast.success("这个梦的解析已完成");
    } catch (err) {
      setError(err?.data?.message || err?.message || "这次解梦没有完成，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle icon={CloudMoon} extra={<Badge tone="indigo">象征 · 情绪 · 现实线索</Badge>}>解梦</SectionTitle>
        </div>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          梦是记忆、情绪和身体感觉的重新拼接。这里把传统梦象与心理视角放在一起，帮你看见梦里的象征和近期生活的线索；它不是对未来的预告，也不替代睡眠或心理专业帮助。
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setDream((current) => (current ? `${current}；${item}` : item))}
              className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300"
            >
              {item}
            </button>
          ))}
        </div>
        <textarea
          value={dream}
          onChange={(event) => setDream(event.target.value.slice(0, 2000))}
          rows={4}
          placeholder="把梦写下来：发生了什么、有哪些人/动物/场景、你当时什么感觉、醒来后记得最清楚的一幕……"
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-[9px] text-stone-400">醒来时的情绪</span>
          {MOODS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMood(mood === item ? "" : item)}
              className={`rounded-full border px-2 py-0.5 text-[9px] ${mood === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`}
              style={mood === item ? { backgroundColor: tint?.[2] || "#384877" } : undefined}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[10px] text-stone-500">
            <Switch checked={recurring} onCheckedChange={setRecurring} />
            这个梦最近反复出现
          </label>
          <TintButton tint={tint} onClick={run} disabled={loading || dream.trim().length < 2} className="!min-h-[38px] !px-3 text-[10px]">
            {loading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Send className="mr-1 h-3 w-3" />}
            {loading ? "解析中…" : "解析这个梦"}
          </TintButton>
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      </PanelCard>

      {analysis && <AnalysisView analysis={analysis} />}
      {reading && <DestinyReadingView reading={reading} />}
    </div>
  );
}
