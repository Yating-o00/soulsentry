// 教陪搭子「积分」：明确奖励规则、自己与自己比较、积分流水。
import React, { useMemo, useState } from "react";
import { Award, BarChart3, ChevronDown, ChevronRight, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { pointsThisWeek, streakLabel, tutorStats, useTutorState, POINT_RULES } from "./useTutorState";
import { TUTOR_BADGES } from "@/lib/tutorV4";

const RULES = [
  ["完成一项作业", `+${POINT_RULES.complete}`, "按计划完成并记录实际时间"],
  ["早于预估完成", `+${POINT_RULES.onTimeBonus}`, "在预估时间内完成，鼓励时间观念"],
  ["作业质量自评", `+${POINT_RULES.qualityDone}~${POINT_RULES.qualityGreat}`, "完成后选「完成了 / 不错 / 超棒」"],
  ["作业检查表现好", `+${POINT_RULES.checkGood}`, "检查结果 90 分以上"],
  ["检查有进步", `+${POINT_RULES.checkImprove}`, "检查结果 70-89 分"],
  ["一天全部完成", `+${POINT_RULES.dailyAll}`, "当天所有作业完成并领取"],
  ["完成一项互动", `+${POINT_RULES.interaction}`, "自然、阅读、双语、编程、AI 或亲子互动"],
  ["完成一个思辨/树洞表达", `+${POINT_RULES.mind}`, "人文、独立思考、全球议题或心灵树洞"],
  ["加入社团", `+${POINT_RULES.clubJoin}`, "戏剧、民乐、科创、体育、阅读"],
  ["完成社团活动", `+${POINT_RULES.clubActivity}`, "社团里的真实参与"],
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
  const [rulesOpen, setRulesOpen] = useState(false);
  const weekly = pointsThisWeek(tutor);
  const thisWeek = useMemo(() => weekStats(tutor, 0), [tutor]);
  const lastWeek = useMemo(() => weekStats(tutor, 1), [tutor]);
  const totalDone = (tutor.assignments || []).filter((item) => item.status === "done").length;
  const onTimeRate = totalDone > 0 ? Math.round(((tutor.assignments || []).filter((item) => item.status === "done" && Number(item.actual_minutes) <= Number(item.estimated_minutes)).length / totalDone) * 100) : 0;
  const stats = useMemo(() => tutorStats(tutor), [tutor]);
  const badges = TUTOR_BADGES.map((badge) => ({ ...badge, earned: badge.earned(stats), progress: badge.progress(stats) }));
  const totalMinutes = (tutor.assignments || []).filter((item) => item.status === "done").reduce((sum, item) => sum + Number(item.actual_minutes || 0), 0);
  const openWrong = (tutor.wrong_book || []).filter((item) => !item.resolved).length;
  const setParent = (patch) => update({ ...tutor, parent: { ...(tutor.parent || {}), ...patch } });

  const saveGoal = () => {
    const value = Math.max(10, Math.min(500, Number(goal) || 60));
    update({ ...tutor, weekly_goal: value });
    toast.success(`本周目标设为 ${value} 积分`);
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Trophy} extra={<Badge tone="amber">不排名 · 和自己比</Badge>}>成长档案</SectionTitle>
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
        <SectionTitle icon={Award} extra={<span className="text-[8px] text-stone-400">{badges.filter((badge) => badge.earned).length}/{badges.length} 枚</span>}>勋章墙</SectionTitle>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {badges.map((badge) => (
            <div key={badge.id} className={`rounded-xl border px-2.5 py-2 ${badge.earned ? "border-amber-200 bg-[#fbf7ee]" : "border-stone-100 bg-white opacity-70"}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold text-stone-800">{badge.earned ? "🏅" : "🔒"} {badge.label}</span>
                <span className="text-[8px] text-stone-400">{badge.progress}</span>
              </div>
              <p className="mt-0.5 text-[8px] leading-4 text-stone-500">{badge.desc}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 rounded-xl bg-[#faf9f7] px-2.5 py-1.5 text-[8px] leading-4 text-stone-500">
          累计：作业 {stats.homeworkDone} 项 · 按时 {stats.onTime} 项 · 检查 {stats.goodChecks} 次 · 思辨 {stats.mindDone} 次 · 社团 {stats.clubActs} 次 · 互动 {stats.interactions} 次 · 专注 {Math.round(totalMinutes)} 分钟 · 待订正 {openWrong} 道。
        </p>
      </PanelCard>

      <PanelCard>
        <button type="button" onClick={() => setRulesOpen((current) => !current)} className="flex w-full items-center justify-between gap-2 text-left">
          <SectionTitle icon={Award} extra={<Badge tone="indigo">规则透明</Badge>}>积分规则</SectionTitle>
          <span className="inline-flex items-center gap-0.5 text-[8px] text-stone-400">
            {rulesOpen ? "收起" : "展开"} {rulesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </span>
        </button>
        {rulesOpen && (
          <>
            <div className="mt-2 divide-y divide-stone-100">
              {RULES.map(([label, value, note]) => (
                <div key={label} className="flex items-start justify-between gap-2 py-1.5">
                  <div><div className="text-[9px] text-stone-600">{label}</div><div className="text-[8px] text-stone-400">{note}</div></div>
                  <span className={`shrink-0 text-[10px] font-semibold ${String(value).startsWith("-") ? "text-rose-500" : "text-emerald-600"}`}>{value}</span>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[8px] leading-4 text-stone-400">积分主要兑换答疑、拍照解题和作业检查；目标是让孩子看到：按时完成、认真检查、主动探索，会带来更多自主权。</p>
          </>
        )}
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
        <SectionTitle icon={Users} extra={<Badge tone="stone">家长参考</Badge>}>家长管理</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
          这里给家长一份不焦虑的观察视角：看进步、看节奏、看孩子是否愿意主动开始；不排名、不拿孩子和别人比。
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[#f7f9fd] px-2.5 py-2"><div className="text-[8px] text-stone-400">本周积分</div><div className="mt-0.5 text-[15px] font-semibold text-stone-800">+{weekly}</div></div>
          <div className="rounded-xl bg-[#eef5f1] px-2.5 py-2"><div className="text-[8px] text-stone-400">完成作业</div><div className="mt-0.5 text-[15px] font-semibold text-stone-800">{stats.homeworkDone}</div></div>
          <div className="rounded-xl bg-[#fbf7ee] px-2.5 py-2"><div className="text-[8px] text-stone-400">按时率</div><div className="mt-0.5 text-[15px] font-semibold text-stone-800">{onTimeRate}%</div></div>
          <div className="rounded-xl bg-[#faf7fc] px-2.5 py-2"><div className="text-[8px] text-stone-400">思辨/社团</div><div className="mt-0.5 text-[15px] font-semibold text-stone-800">{stats.mindDone}/{stats.clubActs}</div></div>
        </div>
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#faf9f7] px-2.5 py-2">
            <div>
              <div className="text-[9px] font-medium text-stone-700">允许孩子自主答疑</div>
              <p className="text-[8px] text-stone-400">关闭后，「答疑」会暂停，避免孩子频繁消耗积分。</p>
            </div>
            <Switch checked={tutor.parent?.allow_ask !== false} onCheckedChange={(checked) => setParent({ allow_ask: checked })} />
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#faf9f7] px-2.5 py-2">
            <div>
              <div className="text-[9px] font-medium text-stone-700">允许孩子自主拍照检查</div>
              <p className="text-[8px] text-stone-400">关闭后，「作业」里的拍照检查会暂停，仍可正常计时和完成。</p>
            </div>
            <Switch checked={tutor.parent?.allow_check !== false} onCheckedChange={(checked) => setParent({ allow_check: checked })} />
          </div>
        </div>
        <p className="mt-1.5 text-[8px] leading-4 text-stone-400">学习数据保存在当前搭子档案，只对当前账号可见。家长管理用于家庭约定，不是账号级安全锁。</p>
      </PanelCard>
    </div>
  );
}
