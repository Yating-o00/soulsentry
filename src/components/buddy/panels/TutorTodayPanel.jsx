// 教陪搭子「今日」：孩子状态、今日作业进度、积分与自我比较。
import React from "react";
import { CheckCircle2, Flame, Gift, Sparkles, Target, Trophy, Zap } from "lucide-react";
import { toast } from "sonner";
import { PanelCard } from "./shared";
import { shanghaiTodayKey, toShanghaiDateStr } from "@/lib/timeCore";
import { Badge, SectionTitle } from "./destinyUi";
import {
  addPoints, bumpCompetency, completedToday, formatTutorTime, markStreak, pointsThisWeek, streakLabel, todayAssignments, tutorTodayKey, useTutorState, TUTOR_GRADES, POINT_RULES,
} from "./useTutorState";

export default function TutorTodayPanel({ buddy, profile, tint }) {
  const { tutor, update } = useTutorState(buddy.id);
  const accent = tint?.[2] || "#356456";
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const today = todayAssignments(tutor);
  const done = completedToday(tutor);
  const total = today.length;
  const estimated = today.reduce((sum, item) => sum + Number(item.estimated_minutes || 0), 0);
  const actual = today.reduce((sum, item) => sum + Number(item.actual_minutes || 0), 0);
  const todayPoints = (tutor.ledger || []).filter((item) => item.at && toShanghaiDateStr(item.at) === tutorTodayKey() && Number(item.delta) > 0).reduce((sum, item) => sum + Number(item.delta), 0);
  const weekly = pointsThisWeek(tutor);
  const allDone = total > 0 && done === total;
  const bonusClaimed = tutor.daily_bonus_date === tutorTodayKey();
  const yesterdayKey = shanghaiTodayKey(new Date(Date.now() - 86400000));
  const yesterday = (tutor.assignments || []).filter((item) => item.date === yesterdayKey);
  const yesterdayDone = yesterday.filter((item) => item.status === "done");
  const yesterdayMinutes = yesterdayDone.reduce((sum, item) => sum + Number(item.actual_minutes || 0), 0);

  const setGrade = (value) => update({ ...tutor, grade: value });
  const claimDailyBonus = () => {
    if (!allDone) {
      toast.info("今天的作业全部完成后才能领取");
      return;
    }
    if (bonusClaimed) return;
    let next = addPoints(tutor, POINT_RULES.dailyAll, "今日作业全部完成");
    next = markStreak(next);
    next = bumpCompetency(next, "action");
    next.daily_bonus_date = tutorTodayKey();
    update(next);
    toast.success(`+${POINT_RULES.dailyAll} 积分，今天全部完成`);
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Sparkles} extra={<Badge tone="emerald">和自己比</Badge>}>今日陪学</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">不排名、不比较别人，只记录孩子今天有没有比昨天多走一步。完成作业、按时收工、认真检查，都会积累积分。</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="text-[8px] text-stone-400">孩子称呼（可选）</span>
            <input value={tutor.child_name || ""} onChange={(event) => update({ ...tutor, child_name: event.target.value.slice(0, 20) })} placeholder="例如：小满" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#356456]" />
          </label>
          <label className="block">
            <span className="text-[8px] text-stone-400">年级</span>
            <select value={grade} onChange={(event) => setGrade(event.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#356456]">
              {TUTOR_GRADES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#eef5f1] px-2.5 py-2">
            <div className="text-[8px] text-stone-400">今日完成</div>
            <div className="mt-0.5 text-[18px] font-semibold text-stone-800">{done}<span className="text-[10px] text-stone-400"> / {total}</span></div>
          </div>
          <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2">
            <div className="text-[8px] text-stone-400">预计 / 实际</div>
            <div className="mt-0.5 text-[11px] font-semibold text-stone-800">{formatTutorTime(estimated)}</div>
            <div className="text-[8px] text-stone-400">已用 {formatTutorTime(actual)}</div>
          </div>
          <div className="rounded-xl bg-[#fbf7ee] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[8px] text-stone-400"><Trophy className="h-2.5 w-2.5" /> 积分</div>
            <div className="mt-0.5 text-[18px] font-semibold text-stone-800">{tutor.points}</div>
            <div className="text-[8px] text-stone-400">今天 +{todayPoints}</div>
          </div>
          <div className="rounded-xl bg-[#faf7fc] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[8px] text-stone-400"><Flame className="h-2.5 w-2.5" /> 连续完成</div>
            <div className="mt-0.5 text-[12px] font-semibold text-stone-800">{streakLabel(tutor)}</div>
            <div className="text-[8px] text-stone-400">近 7 天 +{weekly}</div>
          </div>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full transition-all" style={{ width: `${total > 0 ? (done / total) * 100 : 0}%`, backgroundColor: accent }} />
        </div>
        <div className="mt-2 rounded-lg bg-[#faf9f7] px-2.5 py-1.5 text-[8px] leading-4 text-stone-500">
          {yesterday.length > 0 ? `昨天完成 ${yesterdayDone.length}/${yesterday.length} 项${yesterdayMinutes ? `，用时 ${formatTutorTime(yesterdayMinutes)}` : ""}。今天和自己比：先完成下一项，再看得见的进步。` : "从今天开始记录，过几天就能看到自己的节奏变化。"}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[8px] leading-4 text-stone-400">完成 1 项 +{POINT_RULES.complete}；早于预估完成再 +{POINT_RULES.onTimeBonus}；检查表现好 +{POINT_RULES.checkGood}。</p>
          <button type="button" onClick={claimDailyBonus} disabled={!allDone || bonusClaimed} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-40" style={{ backgroundColor: accent }}>
            <Gift className="h-3 w-3" /> {bonusClaimed ? "已领取" : `全部完成 +${POINT_RULES.dailyAll}`}
          </button>
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Target} extra={<span className="text-[8px] text-stone-400">今天和自己比</span>}>今日作业</SectionTitle>
        {today.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-5 text-center text-[9px] text-stone-400">还没有录入今天的作业。去「作业」录入后，这里会自动出现计时计划和进度。</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {today.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                <span className={`flex h-5 w-5 items-center justify-center rounded-full ${item.status === "done" ? "bg-emerald-100 text-emerald-700" : "bg-stone-100 text-stone-400"}`}>
                  {item.status === "done" ? <CheckCircle2 className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-stone-300" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[9px] font-medium text-stone-700">{item.title}</span>
                    <Badge tone="indigo">{item.subject}</Badge>
                    {item.status === "doing" && <Badge tone="amber">计时中</Badge>}
                  </div>
                  <div className="text-[8px] text-stone-400">预计 {formatTutorTime(item.estimated_minutes)} · {item.type}</div>
                </div>
                {item.actual_minutes && <span className="text-[8px] text-emerald-600">实际 {formatTutorTime(item.actual_minutes)}</span>}
              </div>
            ))}
          </div>
        )}
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Zap} extra={<Badge tone="indigo">自我挑战</Badge>}>下一步</SectionTitle>
        <div className="mt-2 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2.5">
          <div className="text-[10px] font-medium text-stone-700">{allDone ? "今天已经全部完成，给自己一个收工仪式" : total > 0 ? `先完成「${today.find((item) => item.status !== "done")?.title || "下一项"}」` : "先录入今天的第一项作业"}</div>
          <p className="mt-1 text-[9px] leading-5 text-stone-500">
            {allDone ? "可以和孩子一起说一句：今天我做到了什么？把进步记下来，比分数更重要。" : "开始一个 15-25 分钟的专注段，结束后休息 5-8 分钟；不追求一次坐很久，先追求开始。"}
          </p>
        </div>
        <p className="mt-2 text-[8px] leading-4 text-stone-400">积分可以用来兑换更多答疑和拍照解题；不设同学排名，只记录自己的连续完成和进步。</p>
      </PanelCard>
    </div>
  );
}
