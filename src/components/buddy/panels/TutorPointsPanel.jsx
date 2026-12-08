// 教陪搭子「积分」：明确奖励规则、自己与自己比较、积分流水。
import React, { useMemo, useState } from "react";
import { Award, BarChart3, Gift, Target, Trophy } from "lucide-react";
import { toast } from "sonner";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { pointsThisWeek, streakLabel, useTutorState, POINT_RULES } from "./useTutorState";

const RULES = [
  ["完成一项作业", `+${POINT_RULES.complete}`, "按计划完成并记录实际时间"],
  ["早于预估完成", `+${POINT_RULES.onTimeBonus}`, "在预估时间内完成，鼓励时间观念"],
  ["作业检查表现好", `+${POINT_RULES.checkGood}`, "检查结果 90 分以上"],
  ["检查有进步", `+${POINT_RULES.checkImprove}`, "检查结果 70-89 分"],
  ["一天全部完成", `+${POINT_RULES.dailyAll}`, "当天所有作业完成并领取"],
  ["完成一项互动", `+${POINT_RULES.interaction}`, "自然、阅读、双语、编程、AI 或亲子互动"],
  ["文字答疑", `-${POINT_RULES.askTextCost}`, "每次提问消耗"],
  ["拍照答疑", `-${POINT_RULES.askPhotoCost}`, "上传题目照片消耗"],
  ["作业检查", `-${POINT_RULES.checkCost}`, "每次拍照检查消耗"],
];

function weekStats(tutor, offset = 0) {
  const end = Date.now() - offset * 7 * 86400000;
  const start = end - 7 * 86400000;
  const earned = (tutor.ledger || []).filter((item) => {
    const at = Date.parse(item.at || "");
    return at >= start && at < end && Number(item.delta) > 0;
  }).reduce((sum, item) => sum + Number(item.delta), 0);
  const completed = (tutor.assignments || []).filter((item) => {
    const at = Date.parse(item.completed_at || "");
    return at >= start && at < end && item.status === "done";
  });
  return { earned, completed: completed.length, onTime: completed.filter((item) => Number(item.actual_minutes) <= Number(item.estimated_minutes)).length };
}

export default function TutorPointsPanel({ buddy, profile, tint }) {
  const { tutor, update } = useTutorState(buddy.id);
  const accent = tint?.[2] || "#356456";
  const [goal, setGoal] = useState(Number(tutor.weekly_goal) || 60);
  const weekly = pointsThisWeek(tutor);
  const thisWeek = useMemo(() => weekStats(tutor, 0), [tutor]);
  const lastWeek = useMemo(() => weekStats(tutor, 1), [tutor]);
  const totalDone = (tutor.assignments || []).filter((item) => item.status === "done").length;
  const onTimeRate = totalDone > 0 ? Math.round(((tutor.assignments || []).filter((item) => item.status === "done" && Number(item.actual_minutes) <= Number(item.estimated_minutes)).length / totalDone) * 100) : 0;

  const saveGoal = () => {
    const value = Math.max(10, Math.min(500, Number(goal) || 60));
    update({ ...tutor, weekly_goal: value });
    toast.success(`本周目标设为 ${value} 积分`);
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Trophy} extra={<Badge tone="amber">不排名 · 和自己比</Badge>}>我的积分</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#fbf7ee] px-2.5 py-2"><div className="text-[8px] text-stone-400">当前积分</div><div className="mt-0.5 text-[20px] font-semibold text-stone-800">{tutor.points}</div></div>
          <div className="rounded-xl bg-[#eef5f1] px-2.5 py-2"><div className="text-[8px] text-stone-400">近 7 天获得</div><div className="mt-0.5 text-[20px] font-semibold text-[#356456]">+{weekly}</div></div>
          <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2"><div className="text-[8px] text-stone-400">连续完成</div><div className="mt-0.5 text-[14px] font-semibold text-stone-800">{streakLabel(tutor)}</div></div>
          <div className="rounded-xl bg-[#faf7fc] px-2.5 py-2"><div className="text-[8px] text-stone-400">按时率</div><div className="mt-0.5 text-[20px] font-semibold text-[#5a4868]">{onTimeRate}%</div></div>
        </div>
        <div className="mt-2 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[9px] text-stone-600">本周目标：和上周的自己比，不追同学排名</div>
            <div className="flex items-center gap-1.5">
              <input type="number" min="10" max="500" value={goal} onChange={(event) => setGoal(Number(event.target.value))} className="w-16 rounded-lg border border-stone-200 px-2 py-1 text-[9px] outline-none" />
              <button type="button" onClick={saveGoal} className="rounded-full border border-[#c9d5ef] px-2 py-1 text-[8px] text-[#384877]">设目标</button>
            </div>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, (weekly / Math.max(1, Number(tutor.weekly_goal) || 60)) * 100)}%`, backgroundColor: accent }} />
          </div>
          <p className="mt-1 text-[8px] text-stone-400">对比上周：积分 {lastWeek.earned > 0 ? `${weekly >= lastWeek.earned ? "增加" : "减少"} ${Math.abs(weekly - lastWeek.earned)}` : "这周开始记录"}；完成作业 {thisWeek.completed} 项，上周 {lastWeek.completed} 项。</p>
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Award} extra={<Badge tone="indigo">规则透明</Badge>}>积分规则</SectionTitle>
        <div className="mt-2 divide-y divide-stone-100">
          {RULES.map(([label, value, note]) => (
            <div key={label} className="flex items-start justify-between gap-2 py-1.5">
              <div><div className="text-[9px] text-stone-600">{label}</div><div className="text-[8px] text-stone-400">{note}</div></div>
              <span className={`shrink-0 text-[10px] font-semibold ${String(value).startsWith("-") ? "text-rose-500" : "text-emerald-600"}`}>{value}</span>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={BarChart3} extra={<span className="text-[8px] text-stone-400">最近 20 条</span>}>积分流水</SectionTitle>
        {(tutor.ledger || []).length === 0 ? <p className="mt-2 text-[9px] text-stone-400">完成作业后，积分记录会出现在这里。</p> : (
          <div className="mt-2 space-y-1">
            {(tutor.ledger || []).slice(0, 20).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#faf9f7] px-2 py-1.5">
                <span className="min-w-0 flex-1 text-[9px] text-stone-600">{item.reason}</span>
                <span className={`text-[9px] font-semibold ${Number(item.delta) >= 0 ? "text-emerald-600" : "text-rose-500"}`}>{Number(item.delta) >= 0 ? "+" : ""}{item.delta}</span>
                <span className="text-[8px] text-stone-300">{String(item.at || "").slice(5, 10)}</span>
              </div>
            ))}
          </div>
        )}
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Target} extra={<Gift className="h-3 w-3 text-stone-400" />}>积分怎么用</SectionTitle>
        <p className="mt-1 text-[9px] leading-5 text-stone-500">积分主要用来兑换更多答疑与拍照解题：文字 {POINT_RULES.askTextCost} 分、拍照 {POINT_RULES.askPhotoCost} 分、作业检查 {POINT_RULES.checkCost} 分。真正目标是让孩子看到：按时完成、认真检查、主动探索，会带来更多自主权。</p>
      </PanelCard>
    </div>
  );
}
