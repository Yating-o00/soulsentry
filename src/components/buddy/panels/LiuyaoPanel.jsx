// 六爻金钱卦：逐爻摇六次 → 本卦/变卦 → 卦辞与爻辞 → 白话解读。
// 铜钱在浏览器侧生成并提交给服务端重装卦，经文与出处由服务端返回。
import React, { useState } from "react";
import { BookOpen, Coins, Loader2, RotateCcw, Send, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { destinyNowTime, destinyTodayKey } from "@/lib/destinyBuddy";
import { PanelCard, TintButton } from "./shared";
import { Badge, Field, SectionTitle } from "./destinyUi";

const COIN_LABEL = { 6: "老阴", 7: "少阳", 8: "少阴", 9: "老阳" };

function tossCoins() {
  let heads = 0;
  const coins = Array.from({ length: 3 }, () => {
    const head = Math.random() < 0.5;
    if (head) heads += 1;
    return head ? "正" : "反";
  });
  return { value: 6 + heads, coins, label: COIN_LABEL[6 + heads] };
}

function LineGlyph({ yang, moving, tint }) {
  const color = moving ? tint?.[2] || "#384877" : "#57534e";
  return (
    <span className="flex h-2 w-14 items-center gap-1" aria-hidden="true">
      {yang ? (
        <span className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: color }} />
      ) : (
        <>
          <span className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: color }} />
          <span className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: color }} />
        </>
      )}
    </span>
  );
}

function HexagramLines({ cast, tint }) {
  const lines = [...(cast.original?.lines || [])].reverse();
  return (
    <div className="space-y-1">
      {lines.map((line) => (
        <div key={line.position} className={`flex items-start gap-2 rounded-lg px-1.5 py-1 ${line.moving ? "bg-[#f6f8fd]" : ""}`}>
          <div className="flex w-14 shrink-0 flex-col items-center gap-0.5 pt-0.5">
            <LineGlyph yang={line.yin_yang === "阳"} moving={line.moving} tint={tint} />
            <span className="text-[8px] text-stone-400">{line.position_name}{line.moving ? " · 动" : ""}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[9px] font-medium text-stone-700">{line.six_god} · {line.six_relative}{line.element}</span>
              {line.moving && <Badge tone="ember">动爻</Badge>}
            </div>
            <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{line.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProgressLines({ tosses, tint }) {
  return (
    <div className="flex flex-col-reverse gap-1">
      {[0, 1, 2, 3, 4, 5].map((index) => {
        const toss = tosses[index];
        return (
          <div key={index} className="flex items-center gap-2 rounded-lg border border-stone-100 bg-white px-2 py-1.5">
            <span className="w-8 text-[8px] text-stone-400">{["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"][index]}</span>
            {toss ? (
              <>
                <LineGlyph yang={toss.value === 7 || toss.value === 9} moving={toss.value === 6 || toss.value === 9} tint={tint} />
                <span className="text-[8px] text-stone-500">{toss.coins.join(" · ")}</span>
                <Badge tone={toss.value === 6 || toss.value === 9 ? "ember" : "stone"}>{toss.label}</Badge>
              </>
            ) : (
              <span className="text-[8px] text-stone-300">等待摇卦</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Sources({ sources }) {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
      <div className="text-[9px] tracking-widest text-stone-400">经文出处</div>
      <div className="mt-1 space-y-1">
        {sources.slice(0, 8).map((source, index) => (
          <div key={`${source.chapter}-${index}`} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5">
            <div className="text-[9px] font-medium text-stone-600">{source.source} · {source.chapter}</div>
            <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">“{source.quote}”</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LiuyaoPanel({ tint, onRecord }) {
  const [question, setQuestion] = useState("");
  const [tosses, setTosses] = useState([]);
  const [rolling, setRolling] = useState(false);
  const [cast, setCast] = useState(null);
  const [castLoading, setCastLoading] = useState(false);
  const [reading, setReading] = useState(null);
  const [readingLoading, setReadingLoading] = useState(false);
  const [error, setError] = useState("");
  const accent = tint?.[2] || "#384877";

  const castLines = async (values) => {
    setCastLoading(true);
    setError("");
    try {
      const data = await httpRequest("/api/destiny/liuyao/cast", {
        method: "POST",
        body: { question, lines: values, date: destinyTodayKey(), time: destinyNowTime() },
      });
      setCast(data.cast);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "这次卦没有装成，请重摇");
    } finally {
      setCastLoading(false);
    }
  };

  const roll = () => {
    if (rolling || castLoading || tosses.length >= 6) return;
    setRolling(true);
    window.setTimeout(() => {
      const next = [...tosses, tossCoins()];
      setTosses(next);
      setRolling(false);
      if (next.length === 6) castLines(next.map((item) => item.value));
    }, 420);
  };

  const reset = () => {
    setTosses([]);
    setCast(null);
    setReading(null);
    setError("");
  };

  const interpret = async () => {
    if (!cast || readingLoading) return;
    setReadingLoading(true);
    setError("");
    try {
      const data = await httpRequest("/api/destiny/liuyao/interpret", {
        method: "POST",
        body: { question, lines: tosses.map((item) => item.value), date: destinyTodayKey(), time: destinyNowTime() },
      });
      setCast(data.cast);
      setReading(data.reading);
      onRecord?.({
        id: `liuyao_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        method: "liuyao",
        method_label: "六爻",
        question: String(question || "").trim(),
        title: data.reading?.title || "六爻解读",
        summary: data.reading?.summary || "",
        dimensions: ["六爻"],
        sources: (data.reading?.sources || data.cast?.sources || []).map((source) => ({ source: source.source, chapter: source.chapter })),
        target_date: data.cast?.date || destinyTodayKey(),
        target_time: data.cast?.time || destinyNowTime(),
        chart_brief: `${data.cast?.original?.name || "六爻"}${data.cast?.changed ? `之${data.cast.changed.name}` : ""}`,
      });
      toast.success("卦象已解");
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "解读暂时没有完成，请稍后重试");
    } finally {
      setReadingLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Coins} extra={<Badge tone="amber"><ShieldCheck className="h-2.5 w-2.5" /> 文化参考 · 不预测具体事件</Badge>}>
          六爻金钱卦
        </SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          静下心想一件具体的事，然后从初爻到上爻逐次摇六次。每次三枚铜钱：三正为老阳、三反为老阴，老阴老阳会变成动爻。
        </p>
        <Field label="这次想问的事（可选）">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value.slice(0, 200))}
            placeholder="例如：这个合作现在推进，还是再等一个月？"
            className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]"
          />
        </Field>
        <div className="mt-2">
          <ProgressLines tosses={tosses} tint={tint} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {tosses.length < 6 ? (
            <TintButton tint={tint} onClick={roll} disabled={rolling || castLoading} className="!min-h-[36px] !px-3 text-[10px]">
              {rolling || castLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Coins className="mr-1 h-3 w-3" />}
              {rolling ? "铜钱翻转中…" : castLoading ? "装卦中…" : `摇第 ${tosses.length + 1} 爻`}
            </TintButton>
          ) : (
            <span className="text-[9px] text-stone-400">六爻已成，{cast ? "可以解卦了" : "正在装卦…"}</span>
          )}
          {tosses.length > 0 && (
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-500">
              <RotateCcw className="h-3 w-3" /> 重摇
            </button>
          )}
          {tosses.length === 6 && cast && !reading && (
            <button type="button" onClick={interpret} disabled={readingLoading} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
              {readingLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              {readingLoading ? "解卦中…" : "解这支卦"}
            </button>
          )}
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      </PanelCard>

      {cast && (
        <PanelCard>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[9px] tracking-widest text-stone-400">本卦</div>
              <div className="mt-0.5 text-[16px] font-semibold text-stone-900">{cast.original.symbol} {cast.original.name}</div>
              <div className="text-[9px] text-stone-400">{cast.original.palace}{cast.original.element} · {cast.original.palace_info} · 世{cast.original.shi_line}应{cast.original.ying_line}{cast.original.six_clash ? ` · ${cast.original.six_clash}` : ""}</div>
            </div>
            {cast.changed ? (
              <div className="text-right">
                <div className="text-[9px] tracking-widest text-stone-400">变卦</div>
                <div className="mt-0.5 text-[14px] font-semibold text-stone-700">{cast.changed.symbol} {cast.changed.name}</div>
                <div className="text-[8px] text-stone-400">{cast.changed.text}</div>
              </div>
            ) : <Badge tone="stone">静卦 · 无变卦</Badge>}
          </div>
          <div className="mt-2 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
            <div className="text-[9px] tracking-widest text-[#4d6180]">卦辞</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-stone-700">{cast.original.text}</p>
            {cast.original.image && <p className="mt-1 text-[9px] leading-relaxed text-stone-500">象曰：{cast.original.image}</p>}
          </div>
          <div className="mt-2">
            <HexagramLines cast={cast} tint={tint} />
          </div>
          <p className="mt-2 text-[8px] text-stone-400">起卦 {cast.date} {cast.time} · {cast.day_gan_zhi}日 · 旬空{cast.xun_kong}</p>
        </PanelCard>
      )}

      {reading && (
        <div className="space-y-2">
          <PanelCard>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="indigo">六爻解读</Badge>
              {reading.fallback && <Badge tone="amber">本地解读</Badge>}
              <Badge>可信度 {reading.confidence === "high" ? "较高" : reading.confidence === "low" ? "有限" : "中等"}</Badge>
            </div>
            <div className="mt-1 text-[13px] font-semibold text-stone-900">{reading.title}</div>
            {reading.plain_summary && (
              <p className="mt-1.5 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2 text-[11.5px] leading-6 text-stone-800">
                <span className="mr-1 text-[9px] font-semibold text-[#384877]">说人话</span>{reading.plain_summary}
              </p>
            )}
            <p className="mt-1 text-[12px] leading-6 text-stone-700">{reading.summary}</p>
          </PanelCard>
          {(reading.sections || []).map((section, index) => (
            <div key={`${section.title}-${index}`} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
              <div className="text-[10px] font-semibold text-stone-800">{section.title}</div>
              {section.content && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-6 text-stone-600">{section.content}</p>}
              {section.items?.length > 0 && (
                <ul className="mt-0.5 space-y-0.5">
                  {section.items.map((item, itemIndex) => <li key={itemIndex} className="text-[11px] leading-6 text-stone-600">· {item}</li>)}
                </ul>
              )}
            </div>
          ))}
          {(reading.line_readings || []).length > 0 && (
            <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
              <div className="text-[9px] tracking-widest text-stone-400">动爻白话</div>
              <div className="mt-1 space-y-1.5">
                {reading.line_readings.map((line) => (
                  <div key={line.position} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5">
                    <div className="text-[9px] font-medium text-stone-700">{line.position_name} · {line.text}</div>
                    <p className="mt-1 text-[11px] leading-6 text-stone-600">{line.plain}</p>
                    {line.advice && <p className="mt-1 text-[10px] leading-5 text-stone-500">可以怎么做：{line.advice}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
          {(reading.actions || []).length > 0 && (
            <div className="rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
              <div className="text-[9px] tracking-widest text-[#4d6180]">行动建议</div>
              <ul className="mt-0.5 space-y-0.5">
                {reading.actions.map((item, index) => <li key={index} className="text-[11px] leading-6 text-stone-600">· {item}</li>)}
              </ul>
            </div>
          )}
          {reading.timing && <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">应期提示：{reading.timing}</p>}
          <Sources sources={cast.sources} />
          <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{reading.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
