// 吉日测算：按搬家、结婚、开业等事项筛选传统黄历上的合适日期。
// 分数只代表黄历规则匹配度，不替用户做现实决定；结果可直接建约定。
import React, { useState } from "react";
import { CalendarCheck, CalendarDays, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { destinyTodayKey, loadBirthProfile, normalizeBirthForm } from "@/lib/destinyBuddy";
import { PanelCard, TintButton } from "./shared";
import { DestinyDailyTools } from "@/components/today/DestinyToday";
import { Badge, BirthFields, Field, ScoreBar, SectionTitle } from "./destinyUi";

const EVENTS = ["搬家", "结婚", "开业", "出行", "签约", "装修", "安床", "求医", "其他"];

export default function AuspiciousPanel({ tint }) {
  const [event, setEvent] = useState("搬家");
  const [keyword, setKeyword] = useState("");
  const [startDate, setStartDate] = useState(destinyTodayKey);
  const [days, setDays] = useState(45);
  const [useBirth, setUseBirth] = useState(false);
  const [birth, setBirth] = useState(() => loadBirthProfile() || normalizeBirthForm({ gender: "female", calendar: "solar", time: "12:00" }));
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState([]);

  const search = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await httpRequest("/api/destiny/auspicious", {
        method: "POST",
        body: {
          event,
          keyword: event === "其他" ? keyword : undefined,
          start_date: startDate || destinyTodayKey(),
          days: Number(days) || 45,
          birth: useBirth && birth.date ? birth : undefined,
        },
      });
      setResult(data.auspicious);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError?.message || "择日暂时没有算出来");
    } finally {
      setLoading(false);
    }
  };

  const createTask = async (match) => {
    try {
      await httpRequest("/api/tasks", {
        method: "POST",
        body: {
          title: `${result.event_label} · ${match.date}`,
          description: `黄历匹配分 ${match.score}。${match.reasons.join("；")}。先确认现实条件（场地、证件、同行人、天气），再决定是否落定。`,
          category: "personal",
          priority: "medium",
          due_at: `${match.date}T09:00:00+08:00`,
          metadata: { _extraFields: { source: "destiny_auspicious", event: result.event, date: match.date } },
        },
      });
      setCreated((current) => [...current, match.date]);
      toast.success(`已建约定：${match.date}`);
    } catch (requestError) {
      toast.error(requestError?.data?.message || requestError?.message || "约定没有建成");
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={CalendarCheck} extra={<Badge tone="amber">传统黄历参考 · 不保证结果</Badge>}>吉日测算</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          按事项对应的黄历宜项筛选日期，再叠加值神吉凶、建除十二神和你的日支/年支关系。分数只代表规则匹配度，现实条件仍要先确认。
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="要办的事">
            <select value={event} onChange={(changeEvent) => setEvent(changeEvent.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]">
              {EVENTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </Field>
          <Field label="开始日期">
            <input type="date" value={startDate} onChange={(changeEvent) => setStartDate(changeEvent.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
          </Field>
          {event === "其他" && (
            <Field label="具体事项（匹配宜项关键词）">
              <input value={keyword} onChange={(changeEvent) => setKeyword(changeEvent.target.value.slice(0, 20))} placeholder="如：祭祀、立券" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" />
            </Field>
          )}
          <Field label="往后看多少天">
            <select value={days} onChange={(changeEvent) => setDays(changeEvent.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]">
              {[15, 30, 45, 60, 90].map((item) => <option key={item} value={item}>{item} 天</option>)}
            </select>
          </Field>
          <Field label="是否叠加你的八字">
            <label className="mt-1 flex items-center gap-1.5 text-[10px] text-stone-500">
              <input type="checkbox" checked={useBirth} onChange={(changeEvent) => setUseBirth(changeEvent.target.checked)} className="h-3 w-3 accent-[#384877]" />
              用日支 / 年支校准
            </label>
          </Field>
        </div>
        {useBirth && (
          <div className="mt-2 rounded-xl border border-stone-100 bg-[#FAF9F7] px-3 py-2">
            <BirthFields value={birth} onChange={setBirth} compact />
          </div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <TintButton tint={tint} onClick={search} disabled={loading} className="!min-h-[36px] !px-3 text-[10px]">
            {loading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1 h-3 w-3" />}
            {loading ? "测算中…" : "测算吉日"}
          </TintButton>
          <span className="text-[8px] text-stone-400">默认从今天起，最多看 90 天</span>
        </div>
        {error && <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] text-rose-600">{error}</p>}
      </PanelCard>

      {result && (
        <PanelCard>
          <SectionTitle icon={CalendarDays} extra={<Badge tone="indigo">{result.event_label} · {result.days} 天</Badge>}>候选日期</SectionTitle>
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">{result.note}</p>
          {result.matches.length === 0 ? (
            <div className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-6 text-center text-[10px] text-stone-400">{result.note}</div>
          ) : (
            <div className="mt-2 space-y-1.5">
              {result.matches.map((match, index) => (
                <div key={match.date} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-semibold ${index === 0 ? "bg-[#384877] text-white" : "bg-stone-100 text-stone-500"}`}>{index + 1}</span>
                      <div>
                        <div className="text-[11px] font-semibold text-stone-800">{match.date} · {match.weekday}</div>
                        <div className="text-[8px] text-stone-400">{match.lunar_date} · {match.gan_zhi.day}日</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-stone-800">{match.score}</span>
                      <button type="button" onClick={() => createTask(match)} disabled={created.includes(match.date)} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 disabled:opacity-50">
                        {created.includes(match.date) ? "已建约定" : "建约定"}
                      </button>
                    </div>
                  </div>
                  <div className="mt-1"><ScoreBar label="黄历匹配" score={match.score} tint={tint} /></div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {match.reasons.map((reason) => <Badge key={reason}>{reason}</Badge>)}
                  </div>
                  <div className="mt-1 text-[8px] leading-relaxed text-stone-400">宜 {match.yi.slice(0, 5).join("、") || "—"} · 忌 {match.ji.slice(0, 3).join("、") || "—"}</div>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{result.disclaimer}</p>
        </PanelCard>
      )}

      <div className="pt-2">
        <SectionTitle icon={CalendarDays}>今日参考 · 甲子日历 / 每日一签 / 钦天对话</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">择日之前，先看看今天的黄历、抽一支今日签，或直接问钦天。所有内容都可以在命理搭子里继续追问。</p>
      </div>
      <DestinyDailyTools embedded />
    </div>
  );
}
