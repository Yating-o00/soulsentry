// 心理搭子「今日」：状态输入 + 晚间复盘 + 最近趋势。
import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Heart, Loader2, Moon, Sun, Zap } from "lucide-react";
import { toast } from "sonner";
import { PanelCard, useBuddyState } from "./shared";
import { formatShanghai, shanghaiTodayKey } from "@/lib/timeCore";
import { Badge, SectionTitle } from "./destinyUi";
import { VoiceTextarea } from "./VoiceInput";

const EMOTIONS = ["平静", "开心", "有动力", "焦虑", "低落", "疲惫", "委屈", "愤怒", "孤独", "说不清"];
const MOOD_LABELS = ["很低", "偏低", "一般", "不错", "很好"];
const ENERGY_LABELS = ["几乎没电", "偏低", "一般", "够用", "充足"];

function todayKey() {
  return shanghaiTodayKey();
}

function timeLabel(value) {
  return value ? formatShanghai(value, "MM-dd HH:mm") : "";
}

export default function PsychologyTodayPanel({ buddy, tint, onRecord }) {
  const { state, patch } = useBuddyState(buddy.id);
  const today = todayKey();
  const savedStates = state?.psychology?.daily_states && typeof state.psychology.daily_states === "object" ? state.psychology.daily_states : {};
  const savedReviews = state?.psychology?.daily_reviews && typeof state.psychology.daily_reviews === "object" ? state.psychology.daily_reviews : {};
  const saved = savedStates[today] || {};
  const savedReview = savedReviews[today] || {};
  const [form, setForm] = useState({
    mood: saved.mood || 3,
    energy: saved.energy || 3,
    stress: saved.stress || 3,
    sleep: saved.sleep || 7,
    emotions: Array.isArray(saved.emotions) ? saved.emotions : [],
    note: saved.note || "",
  });
  const [review, setReview] = useState({
    drain: savedReview.drain || "",
    nourish: savedReview.nourish || "",
    see: savedReview.see || "",
    next: savedReview.next || "",
  });
  const [saving, setSaving] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const accent = tint?.[2] || "#5b4868";

  useEffect(() => {
    setForm({
      mood: saved.mood || 3,
      energy: saved.energy || 3,
      stress: saved.stress || 3,
      sleep: saved.sleep || 7,
      emotions: Array.isArray(saved.emotions) ? saved.emotions : [],
      note: saved.note || "",
    });
  }, [saved.updated_at]);

  useEffect(() => {
    setReview({
      drain: savedReview.drain || "",
      nourish: savedReview.nourish || "",
      see: savedReview.see || "",
      next: savedReview.next || "",
    });
  }, [savedReview.updated_at]);

  const history = useMemo(() => Object.entries(savedStates)
    .map(([date, entry]) => ({ date, ...entry }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 7), [savedStates]);

  const toggleEmotion = (emotion) => {
    setForm((current) => ({
      ...current,
      emotions: current.emotions.includes(emotion)
        ? current.emotions.filter((item) => item !== emotion)
        : [...current.emotions, emotion].slice(0, 5),
    }));
  };

  const saveState = () => {
    if (saving) return;
    setSaving(true);
    patch({
      psychology: {
        daily_states: {
          [today]: { ...form, updated_at: new Date().toISOString() },
        },
      },
    });
    toast.success("今天的状态已记下");
    const emotions = form.emotions.length > 0 ? form.emotions.join("、") : "说不上来";
    const note = form.note.trim();
    onRecord?.(
      `我刚更新了今天的「今日状态」：心情 ${form.mood}/5，精力 ${form.energy}/5，压力 ${form.stress}/5，睡眠 ${form.sleep} 小时，情绪是${emotions}${note ? `。今天发生的事：${note}` : ""}。请结合这些回应我，不用写分析报告。`
    );
    window.setTimeout(() => setSaving(false), 350);
  };

  const saveReview = () => {
    if (reviewSaving) return;
    if (![review.drain, review.nourish, review.see, review.next].some((item) => item.trim())) {
      toast.info("先写下一句今天想留下的东西");
      return;
    }
    setReviewSaving(true);
    patch({
      psychology: {
        daily_reviews: {
          [today]: { ...review, updated_at: new Date().toISOString() },
        },
      },
    });
    toast.success("今天的小复盘已保存");
    const lines = [
      review.drain.trim() ? `今天最消耗我的是：${review.drain.trim()}` : "",
      review.nourish.trim() ? `今天滋养我的一个小瞬间：${review.nourish.trim()}` : "",
      review.see.trim() ? `今天我看见了自己：${review.see.trim()}` : "",
      review.next.trim() ? `明天想做的一小步：${review.next.trim()}` : "",
    ].filter(Boolean);
    onRecord?.(`我刚写完今晚的复盘。${lines.join("；")}。请回应我，不用写分析报告。`);
    window.setTimeout(() => setReviewSaving(false), 350);
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={CalendarDays} extra={<Badge tone="indigo">{today}</Badge>}>今日状态</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">不用写得完整，选一个最接近此刻的状态。记录是为了看见变化，不是给自己打分。</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-[#f7f2fa] px-2.5 py-2">
            <div className="flex items-center justify-between text-[9px] text-stone-500"><span>心情</span><span className="font-medium text-[#6b5a77]">{MOOD_LABELS[form.mood - 1]}</span></div>
            <div className="mt-1 flex gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" onClick={() => setForm((current) => ({ ...current, mood: value }))} className={`h-7 flex-1 rounded-lg border text-[10px] ${form.mood === value ? "border-transparent text-white" : "border-stone-200 bg-white text-stone-400"}`} style={form.mood === value ? { backgroundColor: accent } : undefined}>{value}</button>
              ))}
            </div>
          </div>
          <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2">
            <div className="flex items-center justify-between text-[9px] text-stone-500"><span>精力</span><span className="font-medium text-[#4d6180]">{ENERGY_LABELS[form.energy - 1]}</span></div>
            <div className="mt-1 flex gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" onClick={() => setForm((current) => ({ ...current, energy: value }))} className={`h-7 flex-1 rounded-lg border text-[10px] ${form.energy === value ? "border-transparent text-white" : "border-stone-200 bg-white text-stone-400"}`} style={form.energy === value ? { backgroundColor: accent } : undefined}>{value}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block rounded-xl bg-[#faf9f7] px-2.5 py-2">
            <div className="flex items-center justify-between text-[9px] text-stone-500"><span>压力</span><span className="font-medium text-stone-700">{form.stress}/5</span></div>
            <input type="range" min="1" max="5" value={form.stress} onChange={(event) => setForm((current) => ({ ...current, stress: Number(event.target.value) }))} className="mt-2 w-full accent-[#7b6488]" />
          </label>
          <label className="block rounded-xl bg-[#faf9f7] px-2.5 py-2">
            <div className="flex items-center justify-between text-[9px] text-stone-500"><span>睡眠</span><span className="font-medium text-stone-700">{form.sleep} 小时</span></div>
            <input type="range" min="3" max="12" value={form.sleep} onChange={(event) => setForm((current) => ({ ...current, sleep: Number(event.target.value) }))} className="mt-2 w-full accent-[#7b6488]" />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {EMOTIONS.map((emotion) => (
            <button key={emotion} type="button" onClick={() => toggleEmotion(emotion)} className={`rounded-full border px-2.5 py-1 text-[9px] ${form.emotions.includes(emotion) ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={form.emotions.includes(emotion) ? { backgroundColor: accent } : undefined}>{emotion}</button>
          ))}
        </div>
        <VoiceTextarea
          value={form.note}
          onChange={(value) => setForm((current) => ({ ...current, note: value.slice(0, 300) }))}
          rows={2}
          maxLength={300}
          placeholder="今天发生了什么？一句话也可以。"
          inputClassName="text-[10px] leading-5"
          voiceSize="xs"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[8px] text-stone-400">{saved.updated_at ? `上次记录 ${timeLabel(saved.updated_at)}` : "今天还没有记录"}</span>
          <button type="button" onClick={saveState} disabled={saving} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
            {saving ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <CheckCircle2 className="h-3 w-3 shrink-0" />} 记下此刻
          </button>
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Moon} extra={<Badge tone="emerald">睡前 3 分钟</Badge>}>晚间复盘</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">不总结对错，只留下一点观察：什么消耗了你，什么又让你稍微回来一点。</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {[
            ["drain", "今天最消耗我的是什么？", "例如：开了一个很长的会，回家还在想它。"],
            ["nourish", "今天滋养我的一个小瞬间？", "例如：午休时晒了十分钟太阳。"],
            ["see", "今天我看见了自己什么？", "例如：我其实很在意被认真听见。"],
            ["next", "明天想做的一小步？", "例如：先给自己留十分钟不说话。"],
          ].map(([key, label, placeholder]) => (
            <label key={key} className="block">
              <span className="text-[9px] font-medium text-stone-600">{label}</span>
              <VoiceTextarea
                value={review[key]}
                onChange={(value) => setReview((current) => ({ ...current, [key]: value.slice(0, 220) }))}
                rows={2}
                maxLength={220}
                placeholder={placeholder}
                inputClassName="px-2.5 py-2 text-[9px] leading-5"
                voiceSize="xs"
                className="mt-1"
              />
            </label>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-[8px] text-stone-400">{savedReview.updated_at ? `上次复盘 ${timeLabel(savedReview.updated_at)}` : "还没有复盘"}</span>
          <button type="button" onClick={saveReview} disabled={reviewSaving} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#cbbfd6] px-3 py-1.5 text-[9px] text-[#6b5a77] disabled:opacity-50">
            {reviewSaving ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <Heart className="h-3 w-3 shrink-0" />} 存下今天
          </button>
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Zap} extra={<span className="text-[8px] text-stone-400">最近 7 天</span>}>状态回看</SectionTitle>
        {history.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center text-[9px] text-stone-400">记录几天后，这里会出现你的状态变化。</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {history.map((entry) => (
              <div key={entry.date} className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[9px] font-medium text-stone-600">{entry.date}</span>
                  <span className="flex flex-wrap gap-1">
                    {(entry.emotions || []).slice(0, 3).map((emotion) => <span key={emotion} className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-500">{emotion}</span>)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="w-8 text-[8px] text-stone-400">心情</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full" style={{ width: `${(entry.mood / 5) * 100}%`, backgroundColor: accent }} /></div>
                  <span className="w-8 text-right text-[8px] text-stone-500">{entry.mood}/5</span>
                  <span className="w-8 text-[8px] text-stone-400">精力</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${(entry.energy / 5) * 100}%` }} /></div>
                  <span className="w-8 text-right text-[8px] text-stone-500">{entry.energy}/5</span>
                </div>
                {entry.note && <p className="mt-1 line-clamp-1 text-[8px] text-stone-400">{entry.note}</p>}
              </div>
            ))}
          </div>
        )}
      </PanelCard>
    </div>
  );
}
