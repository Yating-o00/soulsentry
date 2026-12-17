// 今日页的甲子日历 / 每日一签 / 钦天对话。
// 数据来自 /api/destiny 的确定性黄历与四柱服务；建议可以直接落成约定或心签。
import React, { useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRight, CalendarDays, Compass, Loader2, Sparkles, ScrollText, ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import {
  destinyNowTime, destinyTodayKey, loadBirthProfile, normalizeBirthForm, saveBirthProfile,
} from "@/lib/destinyBuddy";
import { BirthFields } from "@/components/buddy/panels/destinyUi";
import MaQianKeCard from "@/components/today/MaQianKeCard";

const ELEMENT_COLORS = { 木: "#5f8f6d", 火: "#c56a4a", 土: "#b08a4f", 金: "#9aa0ac", 水: "#4f6f9e" };
const ELEMENT_GENERATES = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const ELEMENT_CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
const QINTIAN_INTENTS = [
  { key: "ask", label: "问事" },
  { key: "annual", label: "流年" },
  { key: "compat", label: "合盘" },
  { key: "auspicious", label: "择吉日" },
];
const EVENTS = ["搬家", "结婚", "开业", "出行", "签约", "装修", "安床", "求医", "其他"];

function shiftDate(date, delta) {
  const [year, month, day] = String(date).split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + delta));
  return next.toISOString().slice(0, 10);
}

function Card({ children, className = "" }) {
  return <div className={`rounded-2xl border border-stone-200/60 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(36,36,36,0.05)] ${className}`}>{children}</div>;
}

function MiniBadge({ tone = "stone", children }) {
  const cls = tone === "emerald" ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : tone === "rose" ? "border-rose-200 bg-rose-50 text-rose-600"
      : tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-stone-200 bg-white text-stone-500";
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] ${cls}`}>{children}</span>;
}

function AlmanacCard({ date, setDate, almanac, loading, error }) {
  const colors = almanac?.colors;
  const primary = colors ? ELEMENT_COLORS[colors.element] : "#8a8f9c";
  const secondary = colors ? ELEMENT_COLORS[ELEMENT_GENERATES[colors.element]] : "#b8b2a7";
  const controllingElement = colors ? Object.keys(ELEMENT_CONTROLS).find((element) => ELEMENT_CONTROLS[element] === colors.element) : null;
  const avoid = controllingElement ? ELEMENT_COLORS[controllingElement] : "#c9c3b8";
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400"><CalendarDays className="h-3 w-3" /> 通胜</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[26px] font-semibold tracking-tight text-stone-900">{date.slice(8)}</span>
            <span className="text-[11px] text-stone-500">{almanac?.weekday || " "}</span>
            <span className="text-[10px] text-stone-400">{almanac?.lunar_date || "农历加载中"}</span>
          </div>
          {almanac && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <MiniBadge tone="amber">{almanac.gan_zhi.year}年 · {almanac.gan_zhi.month}月 · {almanac.gan_zhi.day}日</MiniBadge>
              {almanac.xiu && (
                <MiniBadge tone="amber">值日星宿 {almanac.xiu.full_name}（{almanac.xiu.luck}）</MiniBadge>
              )}
              <MiniBadge>值神 {almanac.tian_shen}（{almanac.tian_shen_type}）</MiniBadge>
              <MiniBadge>纳音 {almanac.na_yin}</MiniBadge>
              <MiniBadge>建除 {almanac.zhi_xing}</MiniBadge>
              <MiniBadge tone="rose">冲 {almanac.chong}</MiniBadge>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setDate(shiftDate(date, -1))} className="rounded-full border border-stone-200 p-1.5 text-stone-500" aria-label="前一天"><ArrowLeft className="h-3 w-3" /></button>
          <button type="button" onClick={() => setDate(destinyTodayKey())} className="rounded-full border border-stone-200 px-2 py-1 text-[9px] text-stone-500">今天</button>
          <button type="button" onClick={() => setDate(shiftDate(date, 1))} className="rounded-full border border-stone-200 p-1.5 text-stone-500" aria-label="后一天"><ArrowRight className="h-3 w-3" /></button>
        </div>
      </div>

      {loading && <div className="flex items-center gap-2 py-6 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在翻黄历…</div>}
      {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      {almanac && !loading && (
        <>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-emerald-50/60 px-2.5 py-2">
              <div className="text-[9px] tracking-widest text-emerald-700">宜</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {almanac.yi.map((item) => <span key={item} className="rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] text-emerald-700">{item}</span>)}
              </div>
            </div>
            <div className="rounded-xl bg-rose-50/60 px-2.5 py-2">
              <div className="text-[9px] tracking-widest text-rose-600">忌</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {almanac.ji.map((item) => <span key={item} className="rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] text-rose-600">{item}</span>)}
              </div>
            </div>
          </div>

          {almanac.xiu && (
            <div className="mt-2 rounded-xl border border-amber-200/70 bg-amber-50/40 px-2.5 py-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] tracking-widest text-amber-800">二十八宿值日</span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 text-[9px] font-medium text-amber-900">{almanac.xiu.full_name}</span>
                </div>
                <span className="text-[9px] text-stone-500">
                  {almanac.xiu.gong ? `${almanac.xiu.gong}方` : ""}{almanac.xiu.shou ? ` · ${almanac.xiu.shou}` : ""} · <span className={almanac.xiu.luck === "吉" ? "font-medium text-emerald-700" : almanac.xiu.luck === "凶" ? "font-medium text-rose-600" : ""}>{almanac.xiu.luck}</span>
                </span>
              </div>
              {almanac.xiu.song && (
                <p className="mt-1 text-[8px] leading-relaxed text-stone-500">{almanac.xiu.song}</p>
              )}
              <p className="mt-1 text-[8px] leading-relaxed text-stone-400">二十八宿值日按当日轮值星宿取用，宿歌与吉凶属传统民俗参考。</p>
            </div>
          )}

          <div className="mt-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] tracking-widest text-stone-400">十二时辰吉凶</span>
              <span className="text-[8px] text-stone-400">子时含前一晚 23:00–00:59</span>
            </div>
            <div className="mt-1.5 flex items-end gap-1">
              {almanac.shichen.map((shichen) => {
                const color = shichen.luck === "吉" ? "#5f8f6d" : shichen.luck === "凶" ? "#c56a4a" : "#b8a26a";
                return (
                  <div key={shichen.branch} className="group flex min-w-0 flex-1 flex-col items-center gap-0.5" title={`${shichen.label} ${shichen.range} · ${shichen.tian_shen}（${shichen.luck}） · 宜${shichen.yi.join("、") || "—"} · 忌${shichen.ji.join("、") || "—"}`}>
                    <div className="flex h-12 w-full items-end overflow-hidden rounded-sm bg-stone-100">
                      <div className="w-full rounded-sm transition-all" style={{ height: `${shichen.score}%`, backgroundColor: color, opacity: 0.9 }} />
                    </div>
                    <span className={`text-[8px] ${shichen.luck === "吉" ? "text-emerald-700" : shichen.luck === "凶" ? "text-rose-500" : "text-stone-400"}`}>{shichen.branch}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="text-[9px] tracking-widest text-stone-400">三运评分</div>
              <div className="mt-1.5 space-y-1.5">
                {almanac.scores.map((item) => (
                  <div key={item.key}>
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="text-stone-500">{item.label}</span>
                      <span className="font-semibold text-stone-700">{item.score}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div className="h-full rounded-full" style={{ width: `${item.score}%`, backgroundColor: item.score >= 72 ? "#5f8f6d" : item.score >= 52 ? "#b08a4f" : "#c56a4a" }} />
                    </div>
                    <div className="mt-0.5 text-[8px] text-stone-400">{item.note}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[9px] tracking-widest text-stone-400">穿衣色卡 · 喜神方位</div>
              <div className="mt-1.5 flex items-center gap-2">
                {[{ label: "主色", color: primary, name: colors.primary }, { label: "次选", color: secondary, name: colors.secondary }, { label: "少用", color: avoid, name: colors.avoid }].map((item) => (
                  <div key={item.label} className="min-w-0 flex-1">
                    <div className="h-8 rounded-lg border border-black/5" style={{ backgroundColor: item.color }} />
                    <div className="mt-0.5 text-[8px] text-stone-500">{item.label} · {item.name.split(" / ")[0]}</div>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <MiniBadge tone="amber">喜神 {almanac.directions.xi}</MiniBadge>
                <MiniBadge>财神 {almanac.directions.cai}</MiniBadge>
                <MiniBadge>福神 {almanac.directions.fu}</MiniBadge>
              </div>
              <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">{colors.note}</p>
            </div>
          </div>
          <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{almanac.disclaimer}</p>
        </>
      )}
    </Card>
  );
}

function LotCard() {
  const [draw, setDraw] = useState(null);
  const [loading, setLoading] = useState(false);
  const [interpreted, setInterpreted] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const drawLot = async () => {
    if (loading || draw) return;
    setLoading(true);
    setError("");
    try {
      const data = await httpRequest(`/api/destiny/lot?date=${destinyTodayKey()}`);
      setDraw(data);
      setInterpreted(false);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "今天的签暂时没有落下来");
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!draw || saving || saved) return;
    setSaving(true);
    try {
      const lot = draw.lot;
      const content = `日期：${draw.date}\n签题：${lot.title}（${lot.level}）\n\n${lot.poem.join("\n")}\n\n解签：${lot.interpretation}\n\n行动建议：\n${lot.advice.map((item) => `· ${item}`).join("\n")}\n\n关键词：${lot.keywords.join("、")} · 幸运色：${lot.color} · 方位：${lot.direction}\n来源：${draw.source}`;
      await httpRequest("/api/notes", {
        method: "POST",
        body: {
          title: `每日一签 · ${lot.title}`,
          content,
          plain_text: content,
          source_type: "destiny_lot",
          tags: ["心签", "每日一签"],
          metadata: {
            _extraFields: { source: "destiny_lot", lot_id: lot.id, lot_date: draw.date, level: lot.level },
          },
        },
      });
      setSaved(true);
      toast.success("已存为心签");
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "心签没有存成");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400"><Sparkles className="h-3 w-3" /> 每日一签</div>
        {draw && <MiniBadge tone="amber">{draw.lot.level}</MiniBadge>}
      </div>
      {!draw ? (
        <div className="mt-3 rounded-2xl border border-dashed border-stone-200 bg-[#FAF9F7] px-4 py-6 text-center">
          <ScrollText className="mx-auto h-6 w-6 text-stone-300" />
          <p className="mt-2 text-[10px] leading-relaxed text-stone-400">静下心想一件今天在意的事，抽一支今日签。同一天只落一支，明天可以再抽。</p>
          <button type="button" onClick={drawLot} disabled={loading} className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#384877] px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50">
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            {loading ? "求签中…" : "求今日签"}
          </button>
          {error && <p className="mt-2 text-[9px] text-rose-600">{error}</p>}
        </div>
      ) : (
        <div className="mt-2">
          <div className="rounded-2xl border border-amber-100 bg-gradient-to-b from-amber-50/80 to-white px-4 py-3 text-center">
            <div className="text-[9px] tracking-widest text-amber-700">第 {String(draw.lot.id).replace("lot-", "")} 签 · {draw.lot.level}</div>
            <div className="mt-1 text-[16px] font-semibold tracking-wide text-stone-800">{draw.lot.title}</div>
            <div className="mt-2 space-y-0.5">
              {draw.lot.poem.map((line) => <div key={line} className="text-[12px] leading-relaxed tracking-[0.2em] text-stone-600">{line}</div>)}
            </div>
          </div>
          {!interpreted ? (
            <button type="button" onClick={() => setInterpreted(true)} className="mt-2 w-full rounded-xl border border-stone-200 px-3 py-2 text-[10px] text-stone-600">解这支签</button>
          ) : (
            <div className="mt-2 space-y-2">
              <p className="text-[10px] leading-relaxed text-stone-600">{draw.lot.interpretation}</p>
              <ul className="space-y-0.5">
                {draw.lot.advice.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}
              </ul>
              <div className="flex flex-wrap gap-1">
                {draw.lot.keywords.map((item) => <MiniBadge key={item}>{item}</MiniBadge>)}
                <MiniBadge tone="amber">{draw.lot.color}</MiniBadge>
                <MiniBadge>{draw.lot.direction}</MiniBadge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[8px] text-stone-300">{draw.source}</span>
                <button type="button" onClick={save} disabled={saving || saved} className="rounded-full bg-[#384877] px-3 py-1.5 text-[9px] font-medium text-white disabled:opacity-50">
                  {saving ? "保存中…" : saved ? "已存为心签" : "存为心签"}
                </button>
              </div>
              <p className="text-[8px] leading-relaxed text-stone-400">{draw.disclaimer}</p>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function QintianCard() {
  const [intent, setIntent] = useState("ask");
  const [question, setQuestion] = useState("");
  const [birth, setBirth] = useState(() => loadBirthProfile() || normalizeBirthForm({ gender: "female", calendar: "solar", time: "12:00" }));
  const [partner, setPartner] = useState(() => normalizeBirthForm({ gender: "male", calendar: "solar", time: "12:00" }));
  const [event, setEvent] = useState("搬家");
  const [keyword, setKeyword] = useState("");
  const [startDate, setStartDate] = useState(destinyTodayKey);
  const [days, setDays] = useState(45);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState([]);

  const submit = async () => {
    if (loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    setCreated([]);
    try {
      const body = {
        intent,
        question,
        birth: birth.date ? birth : undefined,
        partner_birth: partner.date ? partner : undefined,
        event,
        keyword: event === "其他" ? keyword : undefined,
        start_date: startDate || undefined,
        days: Number(days) || 45,
        year: Number(destinyTodayKey().slice(0, 4)) || 2026,
        target_date: destinyTodayKey(),
        target_time: destinyNowTime(),
      };
      const data = await httpRequest("/api/destiny/qintian", { method: "POST", body });
      setResult(data);
      if (birth.date) saveBirthProfile(birth);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "钦天对话暂时没有回应");
    } finally {
      setLoading(false);
    }
  };

  const actOnSuggestion = async (suggestion) => {
    if (created.includes(suggestion.id)) return;
    try {
      if (suggestion.type === "task") {
        await httpRequest("/api/tasks", {
          method: "POST",
          body: {
            title: suggestion.title,
            description: suggestion.description || "",
            category: "personal",
            priority: "medium",
            due_at: suggestion.due_date || undefined,
            metadata: { _extraFields: { source: "destiny_qintian", intent } },
          },
        });
        toast.success("约定已创建");
      } else {
        await httpRequest("/api/notes", {
          method: "POST",
          body: {
            title: suggestion.title,
            content: suggestion.content || suggestion.description || suggestion.title,
            plain_text: suggestion.content || suggestion.description || suggestion.title,
            source_type: "destiny_qintian",
            tags: ["心签", "钦天对话"],
            metadata: { _extraFields: { source: "destiny_qintian", intent } },
          },
        });
        toast.success("已存为心签");
      }
      setCreated((current) => [...current, suggestion.id]);
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "没有落成，请稍后再试");
    }
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] tracking-widest text-stone-400"><Compass className="h-3 w-3" /> 钦天对话</div>
        <div className="flex flex-wrap gap-1">
          {QINTIAN_INTENTS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => { setIntent(item.key); setResult(null); setCreated([]); }}
              className={`rounded-full border px-2 py-0.5 text-[9px] ${intent === item.key ? "border-transparent bg-[#384877] text-white" : "border-stone-200 text-stone-500"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-[9px] leading-relaxed text-stone-400">
        {intent === "ask" ? "结合今日黄历与你的四柱结构，回答一个具体问题。" : intent === "annual" ? "看目标流年的干支主题、十神关系与行动重点。" : intent === "compat" ? "对照两个人的日主、日支与五行互补，不做关系判决。" : "按事项筛选未来一段时间的黄历匹配日。"}
      </p>

      {intent === "ask" && (
        <>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {["今天适合推进合作吗", "这个月的重点该放在哪", "最近关系上要注意什么"].map((item) => (
              <button key={item} type="button" onClick={() => setQuestion(item)} className="rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500">{item}</button>
            ))}
          </div>
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} rows={2} maxLength={800} placeholder="把问题说得具体一点，越具体越容易得到可执行的回答。" className="mt-1.5 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[10px] outline-none focus:border-[#384877]" />
        </>
      )}

      {intent === "annual" && (
        <div className="mt-2"><BirthFields value={birth} onChange={setBirth} compact /></div>
      )}

      {intent === "compat" && (
        <div className="mt-2 space-y-2">
          <BirthFields value={birth} onChange={setBirth} compact />
          <div className="rounded-xl border border-rose-100 bg-rose-50/40 px-2.5 py-2">
            <div className="text-[9px] text-rose-700">另一个人的出生信息</div>
            <div className="mt-1"><BirthFields value={partner} onChange={setPartner} compact /></div>
          </div>
        </div>
      )}

      {intent === "auspicious" && (
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="text-[9px] text-stone-400">要办的事</span>
            <select value={event} onChange={(changeEvent) => setEvent(changeEvent.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-600 outline-none">
              {EVENTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[9px] text-stone-400">开始日期</span>
            <input type="date" value={startDate} onChange={(changeEvent) => setStartDate(changeEvent.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-600 outline-none" />
          </label>
          <label className="block">
            <span className="text-[9px] text-stone-400">看多少天</span>
            <select value={days} onChange={(changeEvent) => setDays(changeEvent.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] text-stone-600 outline-none">
              {[15, 30, 45, 60, 90].map((item) => <option key={item} value={item}>{item} 天</option>)}
            </select>
          </label>
          {event === "其他" && (
            <label className="block">
              <span className="text-[9px] text-stone-400">具体事项</span>
              <input value={keyword} onChange={(changeEvent) => setKeyword(changeEvent.target.value.slice(0, 20))} placeholder="如：祭祀" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] outline-none" />
            </label>
          )}
        </div>
      )}

      {(intent === "ask" || intent === "auspicious") && (
        <details className="mt-2 rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-1.5">
          <summary className="cursor-pointer text-[9px] text-stone-500">{birth.date ? `已填出生信息：${birth.date}` : "填写出生信息（可选，用于四柱校准）"}</summary>
          <div className="mt-1.5"><BirthFields value={birth} onChange={setBirth} compact /></div>
        </details>
      )}

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[8px] text-stone-400"><ShieldCheck className="h-2.5 w-2.5" /> 传统文化参考 · 不替代现实决策</span>
        <button type="button" onClick={submit} disabled={loading} className="inline-flex items-center gap-1 rounded-full bg-[#384877] px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50">
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {loading ? "推演中…" : "问钦天"}
        </button>
      </div>
      {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}

      {result && (
        <div className="mt-2 space-y-2 border-t border-stone-100 pt-2">
          <div className="flex flex-wrap items-center gap-1">
            <MiniBadge tone="amber">{result.intent_label}</MiniBadge>
            {result.used_ai === false && <MiniBadge>本地回答</MiniBadge>}
          </div>
          <div className="text-[12px] font-semibold text-stone-800">{result.title}</div>
          <p className="whitespace-pre-wrap text-[11px] leading-6 text-stone-600">{result.answer}</p>
          {(result.sections || []).map((section, index) => (
            <div key={`${section.title}-${index}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2">
              <div className="text-[9px] font-medium text-stone-700">{section.title}</div>
              {section.content && <p className="mt-1 whitespace-pre-wrap text-[10px] leading-5 text-stone-600">{section.content}</p>}
              {section.items?.length > 0 && <ul className="mt-0.5 space-y-0.5">{section.items.map((item, itemIndex) => <li key={itemIndex} className="text-[9px] leading-relaxed text-stone-500">· {item}</li>)}</ul>}
            </div>
          ))}
          {(result.suggestions || []).length > 0 && (
            <div className="space-y-1">
              <div className="text-[9px] tracking-widest text-stone-400">可以直接落成</div>
              {result.suggestions.map((suggestion) => (
                <div key={suggestion.id} className="flex items-start justify-between gap-2 rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium text-stone-700">{suggestion.title}</div>
                    {suggestion.description && <p className="mt-0.5 text-[8px] leading-relaxed text-stone-400">{suggestion.description}</p>}
                  </div>
                  <button type="button" onClick={() => actOnSuggestion(suggestion)} disabled={created.includes(suggestion.id)} className="shrink-0 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500 disabled:opacity-50">
                    {created.includes(suggestion.id) ? "已落成" : suggestion.type === "task" ? "建约定" : "存心签"}
                  </button>
                </div>
              ))}
            </div>
          )}
          {(result.basis || []).length > 0 && (
            <details className="text-[8px] leading-relaxed text-stone-400">
              <summary className="cursor-pointer">这次用到的数据</summary>
              <div className="mt-1 space-y-0.5">{result.basis.map((item) => <p key={item}>{item}</p>)}</div>
            </details>
          )}
          <p className="text-[8px] leading-relaxed text-stone-400">{result.disclaimer}</p>
        </div>
      )}
    </Card>
  );
}

export function DestinyDailyTools({ embedded = false }) {
  const [date, setDate] = useState(destinyTodayKey);
  const [almanac, setAlmanac] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    httpRequest(`/api/destiny/almanac?date=${date}`)
      .then((data) => { if (alive) setAlmanac(data.almanac); })
      .catch((requestError) => { if (alive) setError(requestError?.data?.message || requestError?.message || "黄历暂时翻不开"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [date]);

  const tools = (
    <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr]">
      <div className="min-w-0">
        <AlmanacCard date={date} setDate={setDate} almanac={almanac} loading={loading} error={error} />
      </div>
      <div className="min-w-0">
        <MaQianKeCard date={date} />
      </div>
      <details className="min-w-0 rounded-2xl border border-stone-200/60 bg-white/60 px-3 py-2 lg:col-span-2">
        <summary className="cursor-pointer text-[10px] text-stone-500">更多今日提示：每日一签 · 钦天对话</summary>
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          <LotCard />
          <QintianCard />
        </div>
      </details>
    </div>
  );

  if (embedded) return tools;

  return (
    <section className="mt-6">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-[14px] font-semibold text-stone-800">今日 · 通胜</h2>
          <p className="text-[9px] text-stone-400">通胜 / 马前课 · 轻量文化提示</p>
        </div>
        <span className="flex items-center gap-1 text-[8px] text-stone-400"><ShieldCheck className="h-3 w-3" /> 不预测生死 · 不替代医疗/法律/投资</span>
      </div>
      {tools}
    </section>
  );
}

export default function DestinyToday() {
  return <DestinyDailyTools />;
}
