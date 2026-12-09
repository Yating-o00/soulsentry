import React from "react";
import { CheckCircle2, Compass, Flame, Sparkles, Target, Trophy } from "lucide-react";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import {
  completedToday, formatTutorTime, streakLabel, todayAssignments, useTutorState,
} from "./useTutorState";
import { COMPETENCY_DIMS, TUTOR_LEARNING_MAP, competencyTotal } from "@/lib/tutorV4";

// 教陪搭子「目标」：全球胜任力图谱 + 今日学习地图 + 今日进度。
// 不排名、不比较别人，只让孩子看见自己在四个维度上的真实行动。

export default function TutorGoalPanel({ buddy, profile, tint, onOpenModule }) {
  const { tutor } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const today = todayAssignments(tutor);
  const done = completedToday(tutor);
  const total = today.length;
  const totalMinutes = today.reduce((sum, item) => sum + Number(item.actual_minutes || 0), 0);
  const competency = tutor.competency || {};
  const maxCount = Math.max(5, ...COMPETENCY_DIMS.map((dim) => Number(competency[dim.key]) || 0));
  const actionCount = competencyTotal(competency);

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle icon={Compass} extra={<Badge tone="indigo">OECD 四维度</Badge>}>全球胜任力</SectionTitle>
          <Badge tone="amber">共 {actionCount} 次行动</Badge>
        </div>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          不培养「答题机器」，培养能理解世界、独立思考、与人协作、为美好事物行动的人。图谱随孩子在思辨、社团和作业中的每一次真实行动生长。
        </p>
        <div className="mt-2 space-y-2">
          {COMPETENCY_DIMS.map((dim) => {
            const value = Number(competency[dim.key]) || 0;
            return (
              <div key={dim.key}>
                <div className="flex items-center justify-between text-[9px] text-stone-500">
                  <span className="font-medium text-stone-700">{dim.label}</span>
                  <span>{value} 次</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (value / maxCount) * 100)}%`, backgroundColor: dim.color }}
                  />
                </div>
                <p className="mt-0.5 text-[8px] text-stone-400">{dim.desc}</p>
              </div>
            );
          })}
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Sparkles} extra={<span className="text-[8px] text-stone-400">自己选 · 自己打卡</span>}>今日学习地图</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TUTOR_LEARNING_MAP.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenModule?.(item.moduleId)}
              className="rounded-xl border border-stone-100 bg-white px-2 py-2.5 text-left transition-colors hover:border-[#c9d5ef]"
            >
              <div className="text-[20px]">{item.emoji}</div>
              <div className="mt-1 text-[11px] font-semibold text-stone-800">{item.label}</div>
              <div className="text-[8px] leading-4 text-stone-400">{item.desc}</div>
            </button>
          ))}
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Target} extra={<span className="flex gap-1"><Badge tone="indigo">{grade}</Badge><Badge tone="emerald">和自己比</Badge></span>}>今天的你</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#eef5f1] px-2.5 py-2">
            <div className="text-[8px] text-stone-400">今日作业</div>
            <div className="mt-0.5 text-[18px] font-semibold text-stone-800">{done}<span className="text-[10px] text-stone-400"> / {total}</span></div>
          </div>
          <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2">
            <div className="text-[8px] text-stone-400">今日专注</div>
            <div className="mt-0.5 text-[14px] font-semibold text-stone-800">{formatTutorTime(totalMinutes)}</div>
          </div>
          <div className="rounded-xl bg-[#fbf7ee] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[8px] text-stone-400"><Trophy className="h-2.5 w-2.5" /> 积分</div>
            <div className="mt-0.5 text-[18px] font-semibold text-stone-800">{tutor.points}</div>
          </div>
          <div className="rounded-xl bg-[#faf7fc] px-2.5 py-2">
            <div className="flex items-center gap-1 text-[8px] text-stone-400"><Flame className="h-2.5 w-2.5" /> 连续完成</div>
            <div className="mt-0.5 text-[11px] font-semibold text-stone-800">{streakLabel(tutor)}</div>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-[#faf9f7] px-2.5 py-2 text-[9px] leading-5 text-stone-500">
          <CheckCircle2 className="h-3 w-3 shrink-0 text-[#356456]" />
          {total === 0 ? "今天还没有作业。先去「作业」录入，再选一个思辨或社团活动。" : done === total ? "今天全部完成了。和孩子一起说一句：今天我做到了什么？" : "先完成下一项，再看今天的胜任力有没有多一格。"}
        </div>
      </PanelCard>

      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[8px] leading-relaxed text-stone-400">
        全球胜任力不是一张考卷，而是孩子在真实生活里一次次「看见问题、听懂别人、开口合作、做出行动」的累积。这里只记录行动次数，不给孩子贴能力标签。
      </p>
    </div>
  );
}
