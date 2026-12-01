import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Camera,
  CalendarCheck,
  Check,
  ChevronDown,
  ExternalLink,
  Footprints,
  HeartPulse,
  Loader2,
  Medal,
  Moon,
  PlayCircle,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { httpRequest } from "@/api/httpClient";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import { cn } from "@/lib/utils";
import { BuddyMsg, PanelCard, ProgressBar, TintButton, useBuddyAgent, useBuddyState, todayKey, weekDays } from "./shared";
import BuddyChatPanel from "./BuddyChatPanel";
import {
  RUNNING_GOALS,
  RUNNING_KNOWLEDGE,
  activeInjuries,
  addDays,
  bodyTrend,
  buildRunnerProfile,
  buildRunningLogPatch,
  computeAchievements,
  computeConsistency,
  computeRunningStats,
  diffDays,
  formatDuration,
  formatPace,
  getAbilityProfile,
  getRunningStatus,
  lastWeekSummary,
  latestBody,
  nextGoalFor,
  todayKeyBJ,
  weekdayLabel,
  weeklyKmSeries,
} from "@/lib/running";

const SESSION_COLOR = {
  easy: "bg-[#eef2ff] text-[#384877]",
  walk_run: "bg-[#eef2ff] text-[#384877]",
  interval: "bg-[#fdf2e9] text-[#9a5b2d]",
  tempo: "bg-[#f5efe6] text-[#7a5a36]",
  long: "bg-[#e8f1ee] text-[#35645a]",
  strength: "bg-[#f1eef7] text-[#5b4a76]",
  rest: "bg-stone-100 text-stone-400",
};

function shortDate(key) {
  if (!key) return "";
  const parts = String(key).split("-");
  return parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : key;
}

// 用户在首页调整过的计划参数优先于认领时填写的内容，只覆盖本搭子，不改原始档案。
function runningAnswers(profile, state) {
  return { ...(profile?.answers || {}), ...(state?.plan_custom || {}) };
}

function logPace(log) {
  const km = Number(log?.distance_km) || 0;
  const min = Number(log?.duration_min) || 0;
  if (!km || !min) return "—";
  return formatPace((min * 60) / km);
}

function runnerGreeting(persona, session) {
  if (session.type === "rest") {
    if (persona === "strict") return "今天是休息日。散步、拉伸、睡够，恢复也是训练的一部分。";
    return "今天是休息日，不用跑。让身体把上次的训练消化掉，明天再出发。";
  }
  if (persona === "strict") return `今天的课是「${session.title}」。热身做足，配速稳住，不用冲。`;
  if (persona === "buddy") return `今天「${session.title}」，我陪你记着——跑完回来对数据。`;
  return `今天「${session.title}」，按自己的节奏来，跑完告诉我感觉。`;
}

/* =====================================================================
   今日课表（首页）：周期化周课表 + 今日卡 + 动态调整 + 打卡记录
   ===================================================================== */

const PLAN_TIMES = ["晨跑", "夜跑", "午休", "不固定"];
const PLAN_LEVELS = ["几乎不跑", "能连续跑 15 分钟", "能连续跑 30 分钟", "10 公里没问题"];
const PLAN_TERRAINS = ["操场/公园", "路跑", "跑步机", "混合"];

// 训练参考：用搜索链接而不是写死某个视频，内容不会随单个视频下架而失效。
function trainingRefs(session) {
  const type = session?.type || "easy";
  const refs = {
    easy: [
      ["轻松跑姿势示范", "轻松跑 跑姿 教学"],
      ["跑前动态热身", "跑步 动态热身 教学"],
    ],
    walk_run: [
      ["跑走结合示范", "跑走结合 跑步 教学"],
      ["跑前动态热身", "跑步 动态热身 教学"],
    ],
    interval: [
      ["间歇跑训练示范", "间歇跑 训练 教学"],
      ["间歇后放松", "跑步 间歇 放松 拉伸"],
    ],
    tempo: [
      ["节奏跑训练示范", "节奏跑 训练 教学"],
      ["跑姿与呼吸", "跑步 呼吸 节奏 教学"],
    ],
    long: [
      ["长距离跑法示范", "长距离跑 训练 教学"],
      ["长距离补给参考", "跑步 长距离 补给"],
    ],
    strength: [
      ["臀腿力量训练", "跑步 力量训练 臀腿 核心"],
      ["核心稳定训练", "跑步 核心 稳定 训练"],
    ],
    rest: [
      ["跑后拉伸与恢复", "跑步 跑后拉伸 恢复"],
      ["泡沫轴放松", "泡沫轴 腿部 放松"],
    ],
  };
  return (refs[type] || refs.easy).map(([label, query]) => ({
    label,
    url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(query)}`,
  }));
}

function buildHealthAssessment({ status, stats, injuries, body, doneToday }) {
  const lastLog = stats.lastLog;
  const rpe = Number(lastLog?.rpe) || 0;
  const weekPct = status.plannedKm > 0 ? (status.doneKm / status.plannedKm) * 100 : 0;
  const tired = Boolean(body && (Number(body.fatigue) >= 4 || (Number(body.sleep_h) > 0 && Number(body.sleep_h) < 6)));
  const empty = !lastLog && (stats.totalRuns || 0) === 0;

  if (injuries.length > 0) {
    return {
      level: "恢复优先",
      tone: "amber",
      note: `正在跟踪${injuries.map((item) => item.area).join("、")}。疼痛消失前不排跑课，先做游泳、骑行或椭圆机这类零冲击活动。`,
    };
  }
  if (tired) {
    return {
      level: "疲劳偏高",
      tone: "amber",
      note: "最近睡眠不足或疲劳偏高。今天不适合硬顶强度，主动降级或休息，恢复也是训练的一部分。",
      action: doneToday ? null : "soften",
    };
  }
  if (empty) {
    return {
      level: "等待数据",
      tone: "stone",
      note: "还没有跑步记录。直接说跑了多少、用时和体感，或上传运动截图，我会开始跟踪负荷与恢复。",
    };
  }
  if (weekPct >= 120) {
    return {
      level: "负荷偏高",
      tone: "rose",
      note: `本周已完成计划的 ${Math.round(weekPct)}%。接下来别再加量，把轻松的课跑轻松，给身体留出吸收训练的时间。`,
    };
  }
  if (rpe >= 4 || /很累/.test(String(lastLog?.feel || ""))) {
    return {
      level: "恢复优先",
      tone: "amber",
      note: "最近一次跑完体感偏累。下一课先降一档强度，睡眠和腿部反馈比配速更重要。",
      action: doneToday ? null : "soften",
    };
  }
  if (status.missed.length >= 2) {
    return {
      level: "节奏偏紧",
      tone: "stone",
      note: `本周有 ${status.missed.length} 次没跑。缺跑不补课，把余下的课跑轻松，别用补偿性加量追进度。`,
    };
  }
  if (weekPct >= 40) {
    return {
      level: "负荷合适",
      tone: "green",
      note: `本周已完成 ${Math.round(status.doneKm)} / ${Math.round(status.plannedKm)} km，节奏正常。保持轻松跑能说完整句子，长距离留有余力。`,
    };
  }
  return {
    level: "状态平稳",
    tone: "green",
    note: status.runner.goalLabel
      ? `按「${status.runner.goalLabel}」的节奏推进，今天先完成当前课表；跑完把体感告诉我，再决定下一步。`
      : "按当前课表推进，跑完把体感和数据告诉我，再决定下一步。",
  };
}

function RunningArtifact({
  status, stats, injuries, body, tint, answers = {}, projectTask = null, collabTask = null,
  onSoften, onRest, onKnee, onSavePlan,
}) {
  const session = status.todaySession || {};
  const doneToday = (status.logsToday || []).length > 0;
  const weekPct = status.plannedKm > 0 ? Math.min(100, Math.round((status.doneKm / status.plannedKm) * 100)) : 0;
  const weekSessions = Object.values(status.schedule || {}).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const lastLog = stats.lastLog;
  const restDay = !session.planned || session.type === "rest";
  const refs = useMemo(() => trainingRefs(session), [session]);
  const health = useMemo(
    () => buildHealthAssessment({ status, stats, injuries, body, doneToday }),
    [status, stats, injuries, body, doneToday]
  );
  const [editingPlan, setEditingPlan] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [draftGoal, setDraftGoal] = useState(status.runner.goalKey);
  const [draftLevel, setDraftLevel] = useState(status.runner.levelLabel);
  const [draftDays, setDraftDays] = useState(status.runner.daysPerWeek);
  const [draftTime, setDraftTime] = useState(status.runner.preferredTime);
  const [draftTerrain, setDraftTerrain] = useState(status.runner.terrain);
  const [draftInjury, setDraftInjury] = useState(status.runner.injuryText);

  const openPlanEditor = () => {
    setDraftGoal(status.runner.goalKey);
    setDraftLevel(status.runner.levelLabel);
    setDraftDays(status.runner.daysPerWeek);
    setDraftTime(status.runner.preferredTime);
    setDraftTerrain(status.runner.terrain);
    setDraftInjury(status.runner.injuryText);
    setEditingPlan(true);
  };

  const savePlan = () => {
    const goal = RUNNING_GOALS[draftGoal] || RUNNING_GOALS.first_5k;
    onSavePlan?.({
      goal: goal.label,
      level: draftLevel,
      days: `${Math.max(2, Math.min(5, Number(draftDays) || 3))} 天`,
      time: draftTime,
      terrain: draftTerrain,
      injury: draftInjury.trim() || "没有伤",
    });
    setEditingPlan(false);
  };

  const planMeta = [
    status.runner.levelLabel,
    status.runner.terrain,
    status.runner.injuryText ? `留意${status.runner.injuryText}` : "",
  ].filter(Boolean);

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] tracking-widest text-stone-400">今日课表</span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-stone-400">
            {doneToday ? "今天已跑" : restDay ? "休息日" : "待出发"}
          </span>
          <button
            type="button"
            onClick={editingPlan ? () => setEditingPlan(false) : openPlanEditor}
            className="rounded-full border border-stone-200 px-2 py-0.5 text-[9px] text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
          >
            {editingPlan ? "收起" : "设置方案"}
          </button>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-stone-500">
        <span className="font-medium text-stone-600">{status.runner.goalLabel}</span>
        <span>每周 {status.runner.daysPerWeek} 天</span>
        <span>{status.runner.preferredTime}</span>
        <span>· 第 {Math.min(status.weekIndex + 1, status.totalWeeks)}/{status.totalWeeks} 周</span>
      </div>
      {planMeta.length > 0 && (
        <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[8px] text-stone-400">
          {planMeta.map((item) => <span key={item}>{item}</span>)}
        </div>
      )}

      {editingPlan && (
        <div className="mt-2 rounded-xl border border-stone-200 bg-[#FAF9F7] p-2.5">
          <div className="text-[9px] leading-relaxed text-stone-400">
            按你的目标、基础和可跑时间重排周期化课表：周跑量增幅 ≤10%，每第 4 周自动减量。
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-[9px] text-stone-400">
              目标
              <select
                value={draftGoal}
                onChange={(event) => setDraftGoal(event.target.value)}
                className="mt-1 h-8 w-full rounded-lg border border-stone-200 bg-white px-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              >
                {Object.values(RUNNING_GOALS).map((goal) => (
                  <option key={goal.key} value={goal.key}>{goal.label}</option>
                ))}
              </select>
            </label>
            <label className="text-[9px] text-stone-400">
              当前基础
              <select
                value={draftLevel}
                onChange={(event) => setDraftLevel(event.target.value)}
                className="mt-1 h-8 w-full rounded-lg border border-stone-200 bg-white px-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              >
                {(PLAN_LEVELS.includes(draftLevel) ? PLAN_LEVELS : [...PLAN_LEVELS, draftLevel]).map((level) => (
                  <option key={level} value={level}>{level}</option>
                ))}
              </select>
            </label>
            <label className="text-[9px] text-stone-400">
              每周跑几天
              <select
                value={draftDays}
                onChange={(event) => setDraftDays(Number(event.target.value))}
                className="mt-1 h-8 w-full rounded-lg border border-stone-200 bg-white px-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              >
                {[2, 3, 4, 5].map((day) => (
                  <option key={day} value={day}>{day} 天</option>
                ))}
              </select>
            </label>
            <label className="text-[9px] text-stone-400">
              偏好时间
              <select
                value={draftTime}
                onChange={(event) => setDraftTime(event.target.value)}
                className="mt-1 h-8 w-full rounded-lg border border-stone-200 bg-white px-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              >
                {PLAN_TIMES.map((time) => (
                  <option key={time} value={time}>{time}</option>
                ))}
              </select>
            </label>
            <label className="text-[9px] text-stone-400">
              常跑场地
              <select
                value={draftTerrain}
                onChange={(event) => setDraftTerrain(event.target.value)}
                className="mt-1 h-8 w-full rounded-lg border border-stone-200 bg-white px-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              >
                {(PLAN_TERRAINS.includes(draftTerrain) ? PLAN_TERRAINS : [...PLAN_TERRAINS, draftTerrain]).map((terrain) => (
                  <option key={terrain} value={terrain}>{terrain}</option>
                ))}
              </select>
            </label>
            <label className="text-[9px] text-stone-400">
              需要留意的旧伤
              <input
                value={draftInjury}
                onChange={(event) => setDraftInjury(event.target.value.slice(0, 24))}
                placeholder="如膝盖、脚踝；没有就留空"
                className="mt-1 h-8 w-full rounded-lg border border-stone-200 bg-white px-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]"
              />
            </label>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-[9px] leading-relaxed text-stone-400">保存后从本周重新排课，单日调整会清空。</p>
            <button
              type="button"
              onClick={savePlan}
              className="shrink-0 rounded-full px-3 py-1 text-[10px] font-medium text-white"
              style={{ background: tint[2] }}
            >
              保存并重排
            </button>
          </div>
        </div>
      )}

      <div className="mt-2 max-h-[min(230px,27dvh)] space-y-2 overflow-y-auto pr-1">
        <div
          className="rounded-xl px-3 py-2.5"
          style={{ background: `linear-gradient(135deg, ${tint[0]} 0%, #ffffff 78%)` }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[16px] font-semibold text-stone-900">{session.title || "今天休息"}</h3>
              <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-stone-600">
                {session.km > 0 && <span>{session.km} km</span>}
                {session.pace > 0 && <span>配速 {formatPace(session.pace)}</span>}
                {session.duration_min > 0 && <span>{formatDuration(session.duration_min)}</span>}
                {session.clock && <span>{session.clock}</span>}
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[9px] text-stone-500">
              {restDay ? "恢复" : "训练"}
            </span>
          </div>
          {session.detail && (
            <p className="mt-1.5 text-[10px] leading-relaxed text-stone-600">{session.detail}</p>
          )}
        </div>

        <div className="rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
          <div className="flex items-center justify-between gap-2 text-[10px] text-stone-500">
            <span>本周进度</span>
            <span>
              {status.injuryHold
                ? "伤病恢复中 · 跑课已暂停"
                : `${status.doneDays.length}/${status.runDays.length} 次 · ${Math.round(status.doneKm)}/${Math.round(status.plannedKm)} km`}
            </span>
          </div>
          <div className="mt-1.5">
            <ProgressBar pct={weekPct} tint={tint} />
          </div>
          <div className="mt-2 flex gap-1">
            {weekSessions.map((item) => {
              const done = (status.doneDays || []).some((day) => day.date === item.date);
              const isToday = item.date === status.today;
              return (
                <div key={item.date} className="min-w-0 flex-1 text-center">
                  <div
                    className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[9px] ${
                      done
                        ? "font-semibold text-white"
                        : isToday
                          ? "border-2 bg-white font-semibold"
                          : item.planned
                            ? "bg-stone-100 text-stone-400"
                            : "bg-[#EEF2EF] text-[#6B7B72]"
                    }`}
                    style={done ? { background: tint[2] } : isToday ? { borderColor: tint[2], color: tint[2] } : undefined}
                  >
                    {done ? "✓" : item.planned ? (isToday ? "今" : "·") : "休"}
                  </div>
                  <div className="mt-0.5 text-[8px] text-stone-400">{weekdayLabel(item.date)}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-600">
              <HeartPulse className="h-3 w-3" style={{ color: tint[2] }} /> 健康评估
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[8px] font-medium ${
                health.tone === "amber"
                  ? "bg-amber-50 text-amber-700"
                  : health.tone === "rose"
                    ? "bg-rose-50 text-rose-600"
                    : health.tone === "green"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-stone-100 text-stone-500"
              }`}
            >
              {health.level}
            </span>
          </div>
          <p className="mt-1 text-[9px] leading-relaxed text-stone-500">{health.note}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[8px] text-stone-400">
            <span>本周 {Math.round(status.doneKm)}/{Math.round(status.plannedKm)} km</span>
            <span>疲劳 {body?.fatigue ? `${body.fatigue}/5` : "未记"}</span>
            <span>睡眠 {body?.sleep_h ? `${body.sleep_h}h` : "未记"}</span>
            <span>体感 {lastLog?.rpe ? `RPE ${lastLog.rpe}` : lastLog?.feel || "—"}</span>
          </div>
          {health.action === "soften" && (
            <button
              type="button"
              onClick={onSoften}
              disabled={doneToday || injuries.length > 0}
              className="mt-1.5 rounded-full border px-2 py-0.5 text-[9px] disabled:opacity-40"
              style={{ borderColor: tint[1], color: tint[2] }}
            >
              按建议降级今天
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {[
            ["累计", `${Math.round(stats.totalKm)} km`],
            ["连跑", `${stats.streakWeeks} 周`],
            ["最佳配速", stats.bestPace ? formatPace(stats.bestPace) : "—"],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5 text-center">
              <div className="text-[8px] text-stone-400">{label}</div>
              <div className="mt-0.5 text-[11px] font-semibold text-stone-700">{value}</div>
            </div>
          ))}
        </div>

        <div>
          <div className="flex items-center gap-1 text-[9px] text-stone-400">
            <PlayCircle className="h-3 w-3" /> 训练参考 · B 站视频
          </div>
          <div className="mt-1 flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
            {refs.map((ref) => (
              <a
                key={ref.label}
                href={ref.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[9px] text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
              >
                {ref.label}
                <ExternalLink className="h-2.5 w-2.5 text-stone-300" />
              </a>
            ))}
          </div>
        </div>

        {lastLog && (
          <p className="text-[9px] leading-relaxed text-stone-400">
            最近一次：{lastLog.date} · {lastLog.distance_km || 0} km
            {lastLog.duration_min ? ` · ${lastLog.duration_min} 分钟` : ""}
          </p>
        )}
      </div>

      <RunningCheckinCard
        task={projectTask}
        collabTask={collabTask}
        status={status}
        tint={tint}
      />

      <div className="mt-2">
        <button
          type="button"
          onClick={() => setLogOpen(true)}
          className="w-full rounded-full px-3 py-2 text-[11px] font-medium text-white transition-transform active:scale-[0.99]"
          style={{ background: tint[2] }}
        >
          {doneToday ? "今天已记录 · 再记一次" : restDay ? "今天动了动 · 记录并打卡" : "完成今天的课 · 记录跑量并打卡"}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={onSoften}
          disabled={doneToday || injuries.length > 0}
          className="rounded-full border px-2.5 py-1 text-[10px] transition-colors disabled:opacity-40"
          style={{ borderColor: tint[1], color: tint[2] }}
        >
          今天轻松跑
        </button>
        <button
          type="button"
          onClick={onRest}
          disabled={doneToday}
          className="rounded-full border px-2.5 py-1 text-[10px] transition-colors disabled:opacity-40"
          style={{ borderColor: tint[1], color: tint[2] }}
        >
          今天休息
        </button>
        <button
          type="button"
          onClick={onKnee}
          className="rounded-full border border-amber-200 px-2.5 py-1 text-[10px] text-amber-700 transition-colors"
        >
          膝盖不舒服
        </button>
      </div>

      <RunLogSheet
        open={logOpen}
        date={status.today}
        session={session}
        tint={tint}
        answers={answers}
        projectTask={projectTask}
        onClose={() => setLogOpen(false)}
      />
    </div>
  );
}

function buildScheduleShareText(status) {
  const planned = Object.values(status.schedule || {})
    .filter((item) => item.planned)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const scheduleLine = planned
    .map((item) => `周${item.weekday} ${item.title}${item.km ? ` ${item.km}km` : ""}`)
    .join(" · ");
  return [
    `【跑步课表 · 第 ${Math.min(status.weekIndex + 1, status.totalWeeks)}/${status.totalWeeks} 周】`,
    `目标：${status.runner.goalLabel} · 每周 ${status.runner.daysPerWeek} 天 · ${status.runner.preferredTime}`,
    scheduleLine,
    `本周计划 ${Math.round(status.plannedKm)} km，已完成 ${status.doneDays.length}/${status.runDays.length} 次（${Math.round(status.doneKm)} km）。`,
  ].filter(Boolean).join("\n").slice(0, 1000);
}

function buildCheckinShareText(status, total, note = "") {
  const log = status.logsToday?.[0];
  const sessionTitle = status.todaySession?.type === "rest"
    ? "恢复打卡"
    : status.todaySession?.title || "今日训练";
  const logLine = log
    ? `：${Number(log.distance_km) || 0} km${log.duration_min ? ` / ${log.duration_min} 分钟` : ""}`
    : "";
  const noteLine = String(note || "").trim() ? `感受：${String(note).trim().slice(0, 120)}` : "";
  return [
    `【跑步打卡】今天完成了「${sessionTitle}」${logLine}`,
    `本周 ${status.doneDays.length}/${status.runDays.length} 次 · ${Math.round(status.doneKm)} km；累计打卡 ${Math.max(0, Number(total) || 0)} 次。`,
    noteLine,
  ].filter(Boolean).join("\n").slice(0, 1000);
}

/**
 * 跑步打卡卡：每天一次打卡（跑完记数据会自动打卡，休息日也可以打恢复卡），
 * 把真实打卡记录沉淀在项目约定上；课表和打卡都能一键分享到本搭子的协同讨论。
 */
function RunningCheckinCard({ task, collabTask, status, tint }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [sharing, setSharing] = useState("");
  const { data } = useCheckins(task?.id || "", { enabled: !!task });
  const createCheckin = useCreateCheckin(task?.id || "");
  const todayDone = Boolean(data?.done_today);
  const total = data?.total ?? 0;
  const todayNote = useMemo(() => {
    const today = todayKey();
    const item = (data?.items || []).find((entry) => {
      if (entry.source === "public_share_visitor") return false;
      const raw = entry.created_at || entry.created_date || entry.createdAt;
      const time = new Date(raw);
      if (!raw || Number.isNaN(time.getTime())) return false;
      return new Date(time.getTime() + 8 * 3600000).toISOString().slice(0, 10) === today;
    });
    return String(item?.note || "");
  }, [data]);
  const doneDays = useMemo(() => {
    const done = new Set();
    for (const item of data?.items || []) {
      if (item.source === "public_share_visitor") continue;
      const raw = item.created_at || item.created_date || item.createdAt;
      const time = new Date(raw);
      if (!raw || Number.isNaN(time.getTime())) continue;
      done.add(new Date(time.getTime() + 8 * 3600000).toISOString().slice(0, 10));
    }
    if (data?.done_today) done.add(todayKey());
    return done;
  }, [data]);
  const week = useMemo(
    () => weekDays().map((day) => ({ ...day, done: doneDays.has(day.key) })),
    [doneDays]
  );
  const streak = useMemo(() => {
    let count = 0;
    // 今天还没打卡时，连续天数仍然从昨天开始算；一断就停（跨周也连续）。
    for (let offset = 0; offset < 30; offset += 1) {
      const key = todayKey(-offset);
      if (offset === 0 && !doneDays.has(key)) continue;
      if (!doneDays.has(key)) break;
      count += 1;
    }
    return count;
  }, [doneDays]);

  if (!task) return null;

  const doCheckin = () => {
    if (todayDone || createCheckin.isPending) return;
    createCheckin.mutate(
      {
        ...(note.trim() ? { note: note.trim().slice(0, 300) } : {}),
        source: "buddy_running",
      },
      {
        onSuccess: () => {
          setNote("");
          toast.success("打卡成功，今天也跑向目标一点");
          queryClient.invalidateQueries({ queryKey: ["tasks"] });
        },
        onError: (error) => {
          if (error?.status === 409 || error?.data?.error === "ALREADY_CHECKED_TODAY") {
            queryClient.invalidateQueries({ queryKey: ["checkins", task.id] });
            toast.info("今天已经打过卡了，明天继续～");
            return;
          }
          toast.error(error?.message || "打卡没成功，再点一下试试");
        },
      }
    );
  };

  // 没有协同空间时，点分享就先为项目约定开启协同（与「协同」页的一键开启一致），
  // 再把这周的课表 / 今天的打卡发进讨论区。
  const ensureCollab = async () => {
    if (collabTask) return collabTask;
    if (!task) return null;
    const metadata = {
      ...(task.metadata && typeof task.metadata === "object" ? task.metadata : {}),
      collab: {
        scenario: "friends",
        goal: `和伙伴一起跑向「${status.runner.goalLabel}」`,
        agent: { enabled: true, paused: false },
        confirmRule: "owner",
      },
    };
    await httpRequest(`/api/tasks/${task.id}`, { method: "PATCH", body: { metadata } });
    return task;
  };

  const share = async (kind) => {
    if (sharing) return;
    setSharing(kind);
    const opened = !collabTask;
    try {
      const target = await ensureCollab();
      if (!target?.id) {
        toast.info("还没有可分享的约定，先在「记录」里记一次跑步吧");
        return;
      }
      const content = kind === "schedule"
        ? buildScheduleShareText(status)
        : buildCheckinShareText(status, total, todayNote);
      await httpRequest(`/api/collab/${target.id}/messages`, {
        method: "POST",
        body: { content, topic: "跑步" },
      });
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      toast.success(
        opened
          ? `已开启协同，并分享${kind === "schedule" ? "本周课表" : "今日打卡"}`
          : `已把${kind === "schedule" ? "本周课表" : "今日打卡"}分享到协同`
      );
    } catch (error) {
      toast.error(error?.message || "分享失败，再试一次");
    } finally {
      setSharing("");
    }
  };

  return (
    <section className="mt-2 rounded-xl border border-stone-100 bg-[#FAF9F7] p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-stone-600">
            <CalendarCheck className="h-3 w-3" style={{ color: tint[2] }} /> 跑步打卡
            <span className="rounded-full bg-white px-1.5 py-0.5 text-[8px] font-normal text-stone-400">
              累计 {total} 次
            </span>
          </div>
          <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">
            {status.todaySession?.type === "rest" ? "休息日也可以打一张恢复卡。" : "跑完记录数据会自动打卡；也可以在这里补一句感受。"}
          </p>
        </div>
        <button
          type="button"
          onClick={doCheckin}
          disabled={todayDone || createCheckin.isPending}
          className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full px-3 text-[10px] font-medium text-white transition-transform active:scale-95 disabled:opacity-50"
          style={{ background: tint[2] }}
        >
          {createCheckin.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
          {todayDone ? "今日已打卡" : createCheckin.isPending ? "打卡中…" : "今日打卡"}
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {week.map((day) => (
            <span
              key={day.key}
              title={day.key}
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] ${
                day.done ? "text-white" : "bg-white text-stone-400"
              }`}
              style={day.done ? { background: tint[2] } : undefined}
            >
              {day.done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : day.label}
            </span>
          ))}
        </div>
        <span className="shrink-0 text-[9px] text-stone-400">连续 {streak} 天</span>
      </div>

      {!todayDone && (
        <input
          value={note}
          onChange={(event) => setNote(event.target.value.slice(0, 300))}
          placeholder="今天跑了多久、体感如何？（可选）"
          className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[10px] text-stone-700 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
        />
      )}
      {todayDone && todayNote && (
        <p className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[9px] leading-relaxed text-stone-500">
          今日记录：{todayNote}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-stone-200/70 pt-1.5">
        <span className="inline-flex items-center gap-1 text-[8px] text-stone-400">
          <Share2 className="h-2.5 w-2.5" /> 分享到协同
        </span>
        <button
          type="button"
          onClick={() => share("schedule")}
          disabled={!!sharing}
          className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] text-stone-600 disabled:opacity-40"
        >
          {sharing === "schedule" ? "分享中…" : "本周课表"}
        </button>
        <button
          type="button"
          onClick={() => share("checkin")}
          disabled={!!sharing || !todayDone}
          className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[9px] text-stone-600 disabled:opacity-40"
        >
          {sharing === "checkin" ? "分享中…" : "今日打卡"}
        </button>
      </div>
      <p className="mt-1 text-[8px] leading-relaxed text-stone-400">
        {collabTask
          ? "打卡会自动同步到协同讨论；也可以手动再分享一次今天的课表或打卡。"
          : "点分享会先为本搭子开启协同空间，再把课表或打卡同步过去。"}
      </p>
    </section>
  );
}

/**
 * 跑步搭子第一栏：聊天 + 聊天内的训练卡。
 * 用户说「今天累了/膝盖疼」或点卡片按钮，都会直接改当天课表；跑量/截图由聊天自动落记录。
 */
export function RunningChatPanel({ buddy, profile, tint, projectTask = null, allTasks = [] }) {
  const { state, patch } = useBuddyState("running");
  const answers = useMemo(() => runningAnswers(profile, state), [profile, state]);
  const status = useMemo(() => getRunningStatus(answers, profile, state), [answers, profile, state]);
  const stats = useMemo(() => computeRunningStats(state), [state]);
  const injuries = activeInjuries(state);
  const body = latestBody(state);
  const doneToday = (status.logsToday || []).length > 0;
  // 本搭子的协同空间：优先项目约定，其次归属 running 的协同小组。
  const collabTask = useMemo(() => {
    if (projectTask?.metadata?.collab) return projectTask;
    return (Array.isArray(allTasks) ? allTasks : [])
      .filter(
        (task) =>
          task &&
          !task.deleted_at &&
          !task.parent_task_id &&
          task.metadata?.collab &&
          task.metadata?._extraFields?.buddy_id === "running"
      )
      .sort((a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0))[0] || null;
  }, [allTasks, projectTask]);

  const softenToday = () => {
    if (doneToday) return;
    const base = status.todaySession;
    if (base.type === "strength") {
      patch({
        plan_overrides: {
          [status.today]: {
            type: "rest",
            detail: "今天不做力量也不跑，散步和拉伸 10 分钟就好。",
          },
        },
      });
      toast.success("已把今天改成轻量恢复");
      return;
    }
    const km = Math.max(1, Math.round((Number(base.km) || 3) * 0.65 * 2) / 2);
    const duration = Math.max(10, Math.round((Number(base.duration_min) || 25) * 0.7));
    patch({
      plan_overrides: {
        [status.today]: {
          type: "easy",
          title: "轻松跑（状态日）",
          detail: "今天只求动起来：能说完整句子，跑完不喘就对了。",
          km,
          duration_min: duration,
          pace: status.runner.easyPace,
          planned: true,
          clock: base.clock,
        },
      },
    });
    toast.success("已把今天降级为轻松跑，状态回来了再加量");
  };

  const restToday = () => {
    if (doneToday) return;
    patch({
      plan_overrides: {
        [status.today]: {
          type: "rest",
          detail: "今天安排休息，散步或拉伸 10 分钟就好；缺的课不补。",
        },
      },
    });
    toast.success("今天改成休息日，不内耗");
  };

  const reportKnee = () => {
    if (injuries.some((item) => String(item.area || "").includes("膝盖"))) {
      toast.info("膝盖已经在跟踪中，先休息观察，别重复加记录");
      return;
    }
    const injury = {
      id: `${Date.now()}`,
      area: "膝盖",
      note: "跑步相关疼痛，已自动停跑，观察 48-72 小时",
      started_at: status.today,
      status: "active",
    };
    patch({
      injuries: [injury, ...(state.injuries || [])].slice(0, 40),
      plan_overrides: {
        [status.today]: {
          type: "rest",
          detail: "膝盖不适先停跑。可冰敷 15 分钟，明天改游泳/骑行/椭圆机。",
        },
      },
    });
    toast.success("今天先停跑，已记进伤病档案");
  };

  const savePlan = (values) => {
    if (!values) return;
    const clearedOverrides = Object.fromEntries(
      Object.keys(state.plan_overrides || {}).map((key) => [key, null])
    );
    patch({
      plan_custom: values,
      plan_start: status.weekStart,
      plan_overrides: clearedOverrides,
      week_adjust: null,
    });
    toast.success("个性化跑步方案已保存，从本周开始按新课表打卡");
  };

  const handleAfterSend = ({ text }) => {
    const t = String(text || "");
    if (/(膝盖|膝|疼|痛|受伤|不适)/.test(t)) {
      reportKnee();
      return;
    }
    if (/(累了|不想跑|状态不好|休息|轻松跑|少跑)/.test(t)) {
      softenToday();
    }
  };

  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={projectTask}
      artifacts={
        <RunningArtifact
          status={status}
          stats={stats}
          injuries={injuries}
          body={body}
          tint={tint}
          answers={answers}
          projectTask={projectTask}
          collabTask={collabTask}
          onSoften={softenToday}
          onRest={restToday}
          onKnee={reportKnee}
          onSavePlan={savePlan}
        />
      }
      onAfterSend={handleAfterSend}
    />
  );
}

export function RunningTodayPanel({ profile, tint, persona, projectTask }) {
  const { state, patch } = useBuddyState("running");
  const answers = useMemo(() => runningAnswers(profile, state), [profile, state]);
  const status = useMemo(() => getRunningStatus(answers, profile, state), [answers, profile, state]);
  const stats = useMemo(() => computeRunningStats(state), [state]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetDate, setSheetDate] = useState(status.today);
  const [sheetSession, setSheetSession] = useState(status.todaySession);

  const injuries = activeInjuries(state);
  const kneeTracked = injuries.some((i) => String(i.area || "").includes("膝盖"));
  const bodyToday = (state.body || []).find((b) => b.date === status.today);
  const bodyTired = Boolean(bodyToday && (Number(bodyToday.fatigue) >= 4 || (Number(bodyToday.sleep_h) > 0 && Number(bodyToday.sleep_h) < 6)));
  const session = status.todaySession;
  const loggedToday = status.logsToday;
  const doneToday = loggedToday.length > 0;
  const weekKmPct = status.plannedKm > 0 ? Math.round((status.doneKm / status.plannedKm) * 100) : 0;

  const openLog = (date = status.today, s = status.todaySession) => {
    setSheetDate(date);
    setSheetSession(s);
    setSheetOpen(true);
  };

  const softenToday = () => {
    const base = status.todaySession;
    if (base.type === "strength") {
      patch({
        plan_overrides: {
          [status.today]: {
            type: "rest",
            detail: "今天不做力量也不跑，散步和拉伸 10 分钟就好。",
          },
        },
      });
      toast.success("已把今天改成轻量恢复");
      return;
    }
    const km = Math.max(1, Math.round((Number(base.km) || 3) * 0.65 * 2) / 2);
    const duration = Math.max(10, Math.round((Number(base.duration_min) || 25) * 0.7));
    patch({
      plan_overrides: {
        [status.today]: {
          type: "easy",
          title: "轻松跑（状态日）",
          detail: "今天只求动起来：能说完整句子，跑完不喘就对了。",
          km,
          duration_min: duration,
          pace: status.runner.easyPace,
          planned: true,
          clock: base.clock,
        },
      },
    });
    toast.success("已把今天降级为轻松跑，状态回来了再加量");
  };

  const reportKneePain = () => {
    const injury = {
      id: `${Date.now()}`,
      area: "膝盖",
      note: "跑步相关疼痛，已自动停跑，观察 48-72 小时",
      started_at: status.today,
      status: "active",
    };
    patch({
      injuries: [injury, ...(state.injuries || [])].slice(0, 40),
      plan_overrides: {
        [status.today]: {
          type: "rest",
          detail: "膝盖不适先停跑。可冰敷 15 分钟，明天改游泳/骑行/椭圆机。",
        },
      },
    });
    toast.success("今天先停跑，已记进伤病档案");
  };

  const moveSession = (fromDate, fromSession) => {
    let target = null;
    for (let i = 1; i <= 3; i++) {
      const key = addDays(status.today, i);
      if (status.schedule[key] && !status.schedule[key].planned) {
        target = key;
        break;
      }
    }
    if (!target) {
      patch({
        plan_overrides: {
          [fromDate]: { type: "rest", detail: "今天没跑也没关系。本周课表比较满，这一课不补，避免补偿性加量。" },
        },
      });
      toast.success("已改成休息日；缺的课不补，本周不硬塞");
      return;
    }
    patch({
      plan_overrides: {
        [fromDate]: { type: "rest", detail: "今天没跑也没关系，课已经挪到后面，安心休息。" },
        [target]: {
          ...fromSession,
          date: target,
          weekday: weekdayLabel(target),
          title: `${fromSession.title}（顺延）`,
          detail: `${fromSession.detail} 这是顺延的课，不用补跑两遍。`,
          movedFrom: fromDate,
          planned: true,
        },
      },
    });
    toast.success(`已把这课挪到周${weekdayLabel(target)}，今天不内耗`);
  };

  const softenWeek = () => {
    patch({ week_adjust: { week_stamp: status.weekStart, gentle: true } });
    toast.success("本周已整体降级：跑量减 20%，先把节奏找回来");
  };

  const lastWeek = useMemo(() => lastWeekSummary(state, status.runner, status), [state, status]);
  const nextSession = useMemo(
    () =>
      Object.values(status.schedule)
        .filter((s) => s.planned && s.date > status.today)
        .sort((a, b) => a.date.localeCompare(b.date))[0] || null,
    [status]
  );
  const silenceDays = useMemo(() => {
    const lastDate = stats.lastLog?.date || status.firstDay;
    return Math.max(0, diffDays(lastDate, status.today));
  }, [stats.lastLog, status.firstDay, status.today]);

  const focusChat = () => {
    const input = document.querySelector('input[placeholder*="问点专业的"]');
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    input?.focus();
  };

  return (
    <div className="space-y-4">
      <BuddyMsg tint={tint}>{runnerGreeting(persona, session)}</BuddyMsg>

      {injuries.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-amber-800">
            <AlertTriangle className="h-4 w-4" /> 正在跟踪：{injuries.map((i) => i.area).join("、")}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-amber-700">
            疼痛没有消失前不安排跑步课。可以游泳、骑行或椭圆机，保持活动但不给关节冲击。
          </p>
        </div>
      )}

      {bodyTired && session.planned && !session.override && !doneToday && injuries.length === 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-[13px] leading-relaxed text-amber-800">
            今天睡得少或疲劳偏高。要不要把「{session.title}」降级成轻松跑？状态回来了再加量。
          </p>
          <button type="button" onClick={softenToday} className="mt-2 rounded-full bg-[#384877] px-3 py-1.5 text-[11px] font-medium text-white">
            降级今天
          </button>
        </div>
      )}

      {/* 今日主卡 */}
      {status.finished ? (
        <PanelCard dark>
          <div className="text-xs tracking-widest opacity-70">计划走完</div>
          <p className="mt-2 text-lg font-semibold">这段跑步计划已经到终点。</p>
          <p className="mt-2 text-sm leading-relaxed opacity-80">
            累计 {Math.round(stats.totalKm)} 公里、{stats.totalRuns} 次出发。去「画像」看看下一个目标，
            准备好了就用右上角的毕业礼收尾。
          </p>
        </PanelCard>
      ) : session.type === "rest" ? (
        <PanelCard>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] tracking-widest text-stone-400">今日 · 休息日</div>
              <p className="mt-1.5 text-lg font-semibold text-stone-900">今天不用跑</p>
              <p className="mt-1 text-[13px] leading-relaxed text-stone-500">{session.detail}</p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-stone-100 text-stone-500">
              <Moon className="h-5 w-5" />
            </span>
          </div>
          {nextSession && (
            <div className="mt-3 rounded-xl bg-[#FAF9F7] px-3.5 py-2.5 text-[12px] text-stone-500">
              下一课：周{nextSession.weekday}「{nextSession.title}」
              {nextSession.km ? ` · ${nextSession.km} km` : ""}
              {nextSession.clock ? ` · ${nextSession.clock}` : ""}
            </div>
          )}
          <div className="mt-4 flex gap-2">
            <TintButton tint={tint} outline className="flex-1" onClick={() => openLog()}>
              还是想动一动
            </TintButton>
            {loggedToday.length > 0 && (
              <TintButton tint={tint} className="flex-1" disabled>
                今天已记录
              </TintButton>
            )}
          </div>
        </PanelCard>
      ) : (
        <section className="overflow-hidden rounded-3xl bg-[#384877] text-[#FAF9F7]">
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] tracking-widest" style={{ color: tint[1] }}>
                  第 {status.weekIndex + 1}/{status.totalWeeks} 周 · {status.runner.goalLabel}
                </div>
                <p className="mt-1.5 text-xl font-semibold">{session.title}</p>
                <p className="mt-1.5 max-w-[42ch] text-[13px] leading-relaxed opacity-80">{session.detail}</p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10">
                <Footprints className="h-5 w-5" />
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5 text-[11px]">
              {session.km > 0 && <span className="rounded-full bg-white/10 px-2.5 py-1">{session.km} km</span>}
              {session.duration_min > 0 && <span className="rounded-full bg-white/10 px-2.5 py-1">{formatDuration(session.duration_min)}</span>}
              {session.pace && <span className="rounded-full bg-white/10 px-2.5 py-1">配速 {formatPace(session.pace)}</span>}
              <span className="rounded-full bg-white/10 px-2.5 py-1">{session.clock ? `建议 ${session.clock}` : "你方便时"}</span>
              {session.override && <span className="rounded-full bg-white/15 px-2.5 py-1">已按状态调整</span>}
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] opacity-75">
                <span>本周已完成 {status.doneDays.length}/{status.runDays.length} 次</span>
                <span>{status.doneKm.toFixed(1)} / {status.plannedKm.toFixed(1)} km</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, weekKmPct)}%`, background: tint[1] }} />
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 p-4">
            {doneToday ? (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">今天已完成 · {loggedToday[0].distance_km || 0} km</p>
                  <p className="mt-0.5 text-xs opacity-70">
                    {loggedToday[0].duration_min ? `${loggedToday[0].duration_min} 分钟 · ` : ""}
                    配速 {logPace(loggedToday[0])}
                  </p>
                </div>
                <button type="button" onClick={() => openLog(status.today, session)} className="text-xs underline underline-offset-4 opacity-70 hover:opacity-100">
                  再记一次
                </button>
              </div>
            ) : (
              <>
                <TintButton tint={tint} className="w-full !bg-[#FAF9F7] !text-stone-900" onClick={() => openLog()}>
                  完成今天的课
                </TintButton>
                <div className="mt-2 flex items-center justify-center gap-4 text-[11px] opacity-70">
                  {!session.override && (
                    <button type="button" onClick={softenToday} className="hover:opacity-100">今天状态一般</button>
                  )}
                  {!kneeTracked && (
                    <button type="button" onClick={reportKneePain} className="hover:opacity-100">膝盖不舒服</button>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* 缺跑 / 状态提示 */}
      {!doneToday && status.missed.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-[#FAF9F7] p-4">
          {status.missed.length === 1 ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] leading-relaxed text-stone-600">
                周{status.missed[0].weekday}的「{status.missed[0].title}」没跑也没关系——要我把这课挪到明天吗？
              </p>
              <button type="button" onClick={() => moveSession(status.missed[0].date, status.missed[0])} className="shrink-0 text-xs font-medium text-[#384877] hover:underline">
                挪到明天
              </button>
            </div>
          ) : (
            <div>
              <p className="text-[13px] leading-relaxed text-stone-600">
                这周有 {status.missed.length} 次没跑。缺跑不补课，我们把本周目标调轻一点，别用补偿性加量惩罚自己。
              </p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" onClick={softenWeek} className="rounded-full bg-[#384877] px-3 py-1.5 text-[11px] font-medium text-white">
                  降级本周
                </button>
                <button type="button" onClick={() => moveSession(status.missed[0].date, status.missed[0])} className="rounded-full border border-stone-300 px-3 py-1.5 text-[11px] text-stone-600">
                  只顺延最近一课
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {!doneToday && status.missed.length === 0 && injuries.length === 0 && silenceDays >= 3 && (
        <div className="rounded-2xl border border-stone-200 bg-[#FAF9F7] p-4">
          <p className="text-[13px] leading-relaxed text-stone-600">
            已经 {silenceDays} 天没有跑步记录了。不是催你——要不要把本周目标调轻，或者先聊聊最近卡在哪？
          </p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={softenWeek} className="rounded-full bg-[#384877] px-3 py-1.5 text-[11px] font-medium text-white">
              降级本周
            </button>
            <button type="button" onClick={focusChat} className="rounded-full border border-stone-300 px-3 py-1.5 text-[11px] text-stone-600">
              聊两句
            </button>
          </div>
        </div>
      )}

      {lastWeek?.allDone && (
        <div className="rounded-2xl bg-[#eef2ff] p-4 text-[13px] leading-relaxed text-[#384877]">
          上周的课全部完成——你准备好了。这周跑量按安全红线加了约 8%，注意睡眠和腿部反馈。
        </div>
      )}

      {state.last_feedback?.date === status.today && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-stone-200 bg-white p-4">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" style={{ color: tint[2] }} />
          <div>
            <div className="text-[11px] tracking-widest text-stone-400">跑后反馈</div>
            <p className="mt-1 text-[13px] leading-relaxed text-stone-600">{state.last_feedback.text}</p>
            {state.last_feedback.achievement && (
              <p className="mt-1 text-[12px] font-medium" style={{ color: tint[2] }}>🏅 {state.last_feedback.achievement}</p>
            )}
          </div>
        </div>
      )}

      {/* 本周课表 */}
      <PanelCard
        title="本周课表"
        extra={<span className="text-xs text-stone-400">{status.runner.goalLabel} · 第 {status.weekIndex + 1} 周</span>}
      >
        <div className="mt-3 space-y-1">
          {Object.values(status.schedule)
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((s) => {
              const log = (state.logs || []).find((l) => l?.date === s.date);
              const isToday = s.date === status.today;
              return (
                <div
                  key={s.date}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-2.5 py-2",
                    isToday ? "bg-[#FAF9F7]" : ""
                  )}
                >
                  <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-medium", SESSION_COLOR[s.type] || SESSION_COLOR.rest)}>
                    {s.planned ? (log ? <Check className="h-3.5 w-3.5" /> : s.weekday) : "·"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={cn("truncate text-[13px]", s.planned ? "font-medium text-stone-800" : "text-stone-400")}>{s.title}</span>
                      {isToday && <span className="shrink-0 rounded-full bg-[#384877] px-1.5 py-0.5 text-[9px] text-white">今天</span>}
                    </div>
                    <p className="mt-0.5 text-[10px] text-stone-400">
                      {shortDate(s.date)} 周{s.weekday}
                      {s.planned ? ` · ${s.km ? `${s.km} km · ` : ""}${formatDuration(s.duration_min)}` : " · 恢复"}
                    </p>
                  </div>
                  {s.planned && (
                    log ? (
                      <span className="shrink-0 text-[10px] text-emerald-600">{log.distance_km || 0} km</span>
                    ) : s.date <= status.today ? (
                      <button type="button" onClick={() => openLog(s.date, s)} className="shrink-0 text-[10px] text-stone-400 hover:text-[#384877]">
                        {s.date < status.today ? "补记" : "记录"}
                      </button>
                    ) : (
                      <span className="shrink-0 text-[10px] text-stone-300">计划</span>
                    )
                  )}
                </div>
              );
            })}
        </div>
        {projectTask && (
          <p className="mt-3 border-t border-stone-100 pt-2.5 text-[11px] text-stone-400">
            计划已同步到约定页「{projectTask.title}」，课表变化会留痕。
          </p>
        )}
      </PanelCard>

      <RunLogSheet
        open={sheetOpen}
        date={sheetDate}
        session={sheetSession}
        tint={tint}
        answers={answers}
        projectTask={projectTask}
        onClose={() => setSheetOpen(false)}
      />
    </div>
  );
}

/* =====================================================================
   记录：跑量趋势 / PB 墙 / 近期记录 / 周复盘
   ===================================================================== */

export function RunningLogPanel({ profile, tint, projectTask = null }) {
  const { state, patch } = useBuddyState("running");
  const { call } = useBuddyAgent("running");
  const answers = useMemo(() => runningAnswers(profile, state), [profile, state]);
  const status = useMemo(() => getRunningStatus(answers, profile, state), [answers, profile, state]);
  const stats = useMemo(() => computeRunningStats(state), [state]);
  const series = useMemo(() => weeklyKmSeries(state, 8), [state]);
  const maxKm = Math.max(...series.map((s) => s.km), 1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [autoParsing, setAutoParsing] = useState(false);
  const autoFileRef = useRef(null);
  const runner = useMemo(() => buildRunnerProfile(answers), [answers]);

  const parseAndCreateFromScreenshot = async (file) => {
    if (!file || autoParsing) return;
    setAutoParsing(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const uploaded = await httpRequest("/api/uploads", { method: "POST", body: fd });
      const data = await call({
        mode: "run_parse",
        payload: {
          attachments: [{ url: uploaded.file_url, name: uploaded.file_name, type: uploaded.file_type }],
        },
      });
      const gotDistance = Number(data?.distance_km) > 0;
      const gotDuration = Number(data?.duration_min) > 0;
      if (!gotDistance && !gotDuration) {
        toast.info("截图里没读到明确的跑量，手动补一下就好");
        return;
      }
      const result = buildRunningLogPatch(
        state,
        {
          date: data?.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? data.date : todayKeyBJ(),
          distance_km: gotDistance ? data.distance_km : "",
          duration_min: gotDuration ? data.duration_min : "",
          avg_hr: Number(data?.avg_hr) > 0 ? data.avg_hr : "",
          source: "screenshot",
        },
        runner
      );
      if (!result) {
        toast.error("数据不完整，没能生成记录");
        return;
      }
      patch(result.patchData);
      const { log } = result;
      toast.success(`已生成记录：${log.date} · ${log.distance_km} km / ${log.duration_min} 分钟`);
    } catch (e) {
      toast.error(e?.message || "截图识别失败，可以手动填");
    } finally {
      setAutoParsing(false);
      if (autoFileRef.current) autoFileRef.current.value = "";
    }
  };

  const removeLog = (id) => {
    const target = (state.logs || []).find((l) => l.id === id);
    if (!target) return;
    const shoes = state.gear?.shoes;
    let gearPatch = null;
    if (Array.isArray(shoes) && shoes.length > 0) {
      const defaultShoe = shoes.find((s) => s.id === state.gear?.default_shoe_id) || shoes[0];
      gearPatch = {
        gear: {
          ...(state.gear || {}),
          shoes: shoes.map((s) =>
            s.id === defaultShoe.id ? { ...s, km: Math.max(0, Math.round(((Number(s.km) || 0) - (Number(target.distance_km) || 0)) * 10) / 10) } : s
          ),
        },
      };
    }
    patch({
      logs: (state.logs || []).filter((l) => l.id !== id),
      ...(state.last_feedback?.date === target.date ? { last_feedback: null } : {}),
      ...(gearPatch || {}),
    });
    toast.success("已删除这条记录");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-base font-semibold text-stone-900">跑步记录</h2>
          <p className="mt-0.5 text-[12px] text-stone-400">所有出发都算数，不只看配速</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => autoFileRef.current?.click()}
            disabled={autoParsing}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 text-xs font-medium text-stone-700 disabled:opacity-50"
          >
            {autoParsing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            {autoParsing ? "识别中…" : "上传截图"}
          </button>
          <input
            ref={autoFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => parseAndCreateFromScreenshot(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-xs font-medium text-white"
            style={{ background: tint[2] }}
          >
            <Plus className="h-3.5 w-3.5" /> 补记一次
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatTile icon={Footprints} label="累计里程" value={`${Math.round(stats.totalKm)}`} unit="km" tint={tint} />
        <StatTile icon={Activity} label="跑步次数" value={stats.totalRuns} unit="次" tint={tint} />
        <StatTile icon={Timer} label="最佳配速" value={stats.bestPace ? formatPace(stats.bestPace) : "—"} tint={tint} />
        <StatTile icon={TrendingUp} label="连续周" value={stats.streakWeeks} unit="周" tint={tint} />
      </div>

      <PanelCard title="近 8 周跑量" extra={<span className="text-xs text-stone-400">本周 {stats.thisWeekKm.toFixed(1)} km</span>}>
        <div className="mt-3 flex h-28 items-end justify-between gap-1.5">
          {series.map((s, i) => (
            <div key={s.weekStart} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[9px] text-stone-400">{s.km > 0 ? s.km : ""}</span>
              <div
                className="w-full rounded-t-md transition-all duration-500"
                style={{
                  height: Math.max(4, (s.km / maxKm) * 78),
                  background: i === series.length - 1 ? tint[2] : tint[0],
                }}
              />
              <span className="text-[9px] text-stone-400">{s.label}</span>
            </div>
          ))}
        </div>
      </PanelCard>

      <div className="grid grid-cols-3 gap-2.5">
        <PanelCard>
          <div className="text-[10px] text-stone-400">最长距离</div>
          <div className="mt-1 text-lg font-semibold text-stone-900">{stats.longest || 0}<span className="ml-0.5 text-[11px] font-normal text-stone-400">km</span></div>
        </PanelCard>
        <PanelCard>
          <div className="text-[10px] text-stone-400">本月跑量</div>
          <div className="mt-1 text-lg font-semibold text-stone-900">{Math.round(stats.thisMonthKm)}<span className="ml-0.5 text-[11px] font-normal text-stone-400">km</span></div>
        </PanelCard>
        <PanelCard>
          <div className="text-[10px] text-stone-400">最近状态</div>
          <div className="mt-1 text-lg font-semibold text-stone-900">{stats.avgRpe ? stats.avgRpe.toFixed(1) : "—"}<span className="ml-0.5 text-[11px] font-normal text-stone-400">/5</span></div>
        </PanelCard>
      </div>

      <RunningWeeklyReview state={state} patch={patch} status={status} tint={tint} />

      <PanelCard title="近期记录" extra={<span className="text-xs text-stone-400">{stats.totalRuns} 次</span>}>
        {stats.logs.length === 0 ? (
          <p className="mt-3 text-[13px] leading-relaxed text-stone-400">
            还没有记录。跑完点上面的「补记一次」，或者把运动 App 的截图发给我，我帮你填。
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {stats.logs.slice(0, 12).map((log) => (
              <li key={log.id} className="flex items-start gap-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: tint[0], color: tint[2] }}>
                  <Footprints className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-[13px] font-medium text-stone-800">{log.title || "跑步"}</p>
                    <span className="shrink-0 text-[10px] text-stone-400">{shortDate(log.date)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-stone-400">
                    {log.distance_km || 0} km
                    {log.duration_min ? ` · ${log.duration_min} 分钟` : ""}
                    {` · 配速 ${logPace(log)}`}
                    {log.rpe ? ` · RPE ${log.rpe}/5` : ""}
                    {log.avg_hr ? ` · 心率 ${log.avg_hr}` : ""}
                  </p>
                  {log.note && <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{log.note}</p>}
                </div>
                <button type="button" onClick={() => removeLog(log.id)} aria-label="删除记录" className="shrink-0 p-1 text-stone-300 hover:text-rose-500">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>

      <RunLogSheet
        open={sheetOpen}
        date={status.today}
        session={status.todaySession}
        tint={tint}
        answers={answers}
        projectTask={projectTask}
        onClose={() => setSheetOpen(false)}
      />
    </div>
  );
}

function StatTile({ icon: Icon, label, value, unit, tint }) {
  return (
    <PanelCard>
      <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-1.5 text-xl font-semibold text-stone-900">
        {value}
        {unit && <span className="ml-0.5 text-[11px] font-normal text-stone-400">{unit}</span>}
      </div>
      <div className="mt-1 h-1 rounded-full" style={{ background: tint[0] }} />
    </PanelCard>
  );
}

function RunningWeeklyReview({ state, patch, status, tint }) {
  const { call } = useBuddyAgent("running");
  const [generating, setGenerating] = useState(false);
  const stats = useMemo(() => computeRunningStats(state), [state]);
  const body = latestBody(state);
  const report = state.run_weekly?.week_stamp === status.weekStart ? state.run_weekly : null;

  const generate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const injuries = activeInjuries(state);
      const statsText = [
        `目标 ${status.runner.goalLabel}，第 ${status.weekIndex + 1}/${status.totalWeeks} 周`,
        `本周计划 ${status.runDays.length} 次 ${status.plannedKm.toFixed(1)} km，已完成 ${status.doneDays.length} 次 ${status.doneKm.toFixed(1)} km`,
        `累计 ${Math.round(stats.totalKm)} km / ${stats.totalRuns} 次，最佳配速 ${formatPace(stats.bestPace)}，连续 ${stats.streakWeeks} 周`,
        body?.fatigue ? `最近疲劳 ${body.fatigue}/5，睡眠 ${body.sleep_h || "未记录"} 小时` : "近期身体状态未记录",
        injuries.length ? `在跟踪伤病：${injuries.map((i) => i.area).join("、")}` : "无在跟踪伤病",
      ].join("；");
      const data = await call({ mode: "weekly", payload: { stats: statsText } });
      patch({ run_weekly: { week_stamp: status.weekStart, ...data } });
    } catch (e) {
      toast.error(e?.message || "复盘没生成成功，再试一次");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <PanelCard
      title="回望与远见 · 周复盘"
      extra={
        <button type="button" onClick={generate} disabled={generating} className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-stone-600 disabled:opacity-50">
          <RefreshCw className={cn("h-3 w-3", generating && "animate-spin")} /> {report ? "重新生成" : "生成"}
        </button>
      }
    >
      {report ? (
        <div className="mt-3 space-y-3">
          <p className="text-[14px] leading-relaxed text-stone-700">{report.summary}</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#FAF9F7] p-3">
              <div className="text-[10px] text-stone-400">最强项</div>
              <div className="mt-0.5 text-[13px] font-medium text-stone-800">{report.strongest || "—"}</div>
            </div>
            <div className="rounded-xl bg-[#FAF9F7] p-3">
              <div className="text-[10px] text-stone-400">要关注</div>
              <div className="mt-0.5 text-[13px] font-medium text-stone-800">{report.weakest || "—"}</div>
            </div>
          </div>
          {(report.next_week || []).length > 0 && (
            <ul className="space-y-1.5">
              {report.next_week.map((n) => (
                <li key={n} className="flex items-start gap-2 text-[13px] leading-relaxed text-stone-600">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: tint[2] }} />
                  {n}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="mt-3 text-[13px] leading-relaxed text-stone-500">
          每周日回看一次：跑量、完成率、配速和身体信号。缺跑不会挨批，只会把下周计划调轻。
        </p>
      )}
    </PanelCard>
  );
}

/* =====================================================================
   身体：体重 / 睡眠 / 静息心率 / 疲劳 + 伤病档案
   ===================================================================== */

export function RunningBodyPanel({ profile, tint }) {
  const { state, patch } = useBuddyState("running");
  const today = todayKey();
  const answers = useMemo(() => runningAnswers(profile, state), [profile, state]);
  const runner = useMemo(() => buildRunnerProfile(answers), [answers]);
  const latest = latestBody(state);
  const todayEntry = (state.body || []).find((b) => b.date === today);
  const [form, setForm] = useState({
    weight: "",
    sleep_h: "",
    resting_hr: "",
    fatigue: 3,
    note: "",
  });
  const hydrated = useRef(null);
  const [injuryOpen, setInjuryOpen] = useState(false);
  const [injuryArea, setInjuryArea] = useState("膝盖");
  const [injuryNote, setInjuryNote] = useState("");

  useEffect(() => {
    const source = todayEntry || latest;
    if (!source || hydrated.current === source.date) return;
    hydrated.current = source.date;
    setForm({
      weight: source.weight ? String(source.weight) : "",
      sleep_h: source.sleep_h ? String(source.sleep_h) : "",
      resting_hr: source.resting_hr ? String(source.resting_hr) : "",
      fatigue: Number(source.fatigue) || 3,
      note: source.note || "",
    });
  }, [todayEntry, latest]);

  const saveBody = () => {
    const entry = {
      date: today,
      weight: Number(form.weight) || null,
      sleep_h: Number(form.sleep_h) || null,
      resting_hr: Number(form.resting_hr) || null,
      fatigue: Number(form.fatigue) || 3,
      note: form.note.trim(),
    };
    patch({ body: [entry, ...(state.body || []).filter((b) => b.date !== today)].slice(0, 120) });
    toast.success("今天的身体状态已记下");
  };

  const addInjury = () => {
    if (!injuryArea) return;
    const injury = {
      id: `${Date.now()}`,
      area: injuryArea,
      note: injuryNote.trim() || "训练相关不适",
      started_at: today,
      status: "active",
    };
    patch({ injuries: [injury, ...(state.injuries || [])].slice(0, 40) });
    setInjuryNote("");
    setInjuryOpen(false);
    toast.success(`已记录${injuryArea}不适，先停跑观察`);
  };

  const recoverInjury = (id) => {
    patch({
      injuries: (state.injuries || []).map((i) => (i.id === id ? { ...i, status: "recovered", recovered_at: today } : i)),
    });
    toast.success("已标记恢复，回归前先安排一次轻松跑");
  };

  const sleepTrend = bodyTrend(state, "sleep_h", 7);
  const weightTrend = bodyTrend(state, "weight", 7);
  const hrTrend = bodyTrend(state, "resting_hr", 7);
  const maxSleep = Math.max(...sleepTrend.map((s) => s.value), 8);
  const warning =
    form.fatigue >= 4 || (Number(form.sleep_h) > 0 && Number(form.sleep_h) < 6) || activeInjuries(state).length > 0;

  return (
    <div className="space-y-4">
      {warning && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[13px] leading-relaxed text-amber-800">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4" /> 今天更适合恢复
          </div>
          <p className="mt-1">
            身体信号偏累或仍有疼痛在跟踪。把高强度课换成轻松跑/交叉训练，睡够比多跑更重要。
          </p>
        </div>
      )}

      <PanelCard title="今日身体状态" extra={<span className="text-xs text-stone-400">{today}</span>}>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <label className="text-[11px] text-stone-400">
            体重 kg
            <input
              type="number"
              inputMode="decimal"
              value={form.weight}
              onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))}
              placeholder={runner.body.weight ? String(runner.body.weight) : "可选"}
              className="mt-1 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
            />
          </label>
          <label className="text-[11px] text-stone-400">
            睡眠 小时
            <input
              type="number"
              inputMode="decimal"
              value={form.sleep_h}
              onChange={(e) => setForm((f) => ({ ...f, sleep_h: e.target.value }))}
              placeholder="如 7.5"
              className="mt-1 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
            />
          </label>
          <label className="text-[11px] text-stone-400">
            静息心率 bpm
            <input
              type="number"
              inputMode="numeric"
              value={form.resting_hr}
              onChange={(e) => setForm((f) => ({ ...f, resting_hr: e.target.value }))}
              placeholder={runner.body.restingHr ? String(runner.body.restingHr) : "可选"}
              className="mt-1 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
            />
          </label>
          <div className="text-[11px] text-stone-400">
            疲劳感 {form.fatigue}/5
            <div className="mt-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, fatigue: n }))}
                  aria-pressed={form.fatigue === n}
                  className={cn(
                    "h-8 flex-1 rounded-lg text-xs transition-colors",
                    form.fatigue === n ? "text-white" : "bg-[#FAF9F7] text-stone-500"
                  )}
                  style={form.fatigue === n ? { background: tint[2] } : undefined}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <input
          value={form.note}
          onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          placeholder="今天身体还有什么想说的？（可选）"
          className="mt-2.5 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
        />
        <TintButton tint={tint} onClick={saveBody} className="mt-3 w-full">
          记下今天
        </TintButton>
      </PanelCard>

      {sleepTrend.length > 0 && (
        <PanelCard title="近 7 次睡眠" extra={<span className="text-xs text-stone-400">{sleepTrend.length} 条</span>}>
          <div className="mt-3 flex h-24 items-end justify-between gap-2">
            {sleepTrend.map((s, i) => (
              <div key={`${s.date}-${i}`} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-stone-400">{s.value}h</span>
                <div
                  className="w-full rounded-t-md"
                  style={{ height: Math.max(6, (s.value / maxSleep) * 64), background: i === sleepTrend.length - 1 ? tint[2] : tint[0] }}
                />
                <span className="text-[9px] text-stone-400">{shortDate(s.date)}</span>
              </div>
            ))}
          </div>
        </PanelCard>
      )}

      {(weightTrend.length > 0 || hrTrend.length > 0) && (
        <PanelCard title="体重与静息心率">
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#FAF9F7] p-3">
              <div className="text-[10px] text-stone-400">最近体重</div>
              <div className="mt-1 text-lg font-semibold text-stone-900">
                {weightTrend.length ? weightTrend[weightTrend.length - 1].value : "—"}
                <span className="ml-0.5 text-[11px] font-normal text-stone-400">kg</span>
              </div>
              <p className="mt-0.5 text-[10px] text-stone-400">
                {weightTrend.length > 1
                  ? `近 ${weightTrend.length} 次 ${Math.min(...weightTrend.map((w) => w.value))}-${Math.max(...weightTrend.map((w) => w.value))} kg`
                  : "继续记录才能看到趋势"}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF9F7] p-3">
              <div className="text-[10px] text-stone-400">静息心率</div>
              <div className="mt-1 text-lg font-semibold text-stone-900">
                {hrTrend.length ? hrTrend[hrTrend.length - 1].value : "—"}
                <span className="ml-0.5 text-[11px] font-normal text-stone-400">bpm</span>
              </div>
              <p className="mt-0.5 text-[10px] text-stone-400">
                {hrTrend.length > 1
                  ? `近 ${hrTrend.length} 次 ${Math.min(...hrTrend.map((h) => h.value))}-${Math.max(...hrTrend.map((h) => h.value))} bpm`
                  : "晨起静息心率最有参考价值"}
              </p>
            </div>
          </div>
        </PanelCard>
      )}

      <PanelCard
        title="伤病档案"
        extra={
          <button type="button" onClick={() => setInjuryOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs text-stone-400 hover:text-stone-600">
            <Plus className="h-3 w-3" /> 记录不适
          </button>
        }
      >
        {injuryOpen && (
          <div className="mt-3 rounded-xl bg-[#FAF9F7] p-3">
            <div className="flex flex-wrap gap-1.5">
              {["膝盖", "脚踝", "足底", "小腿", "髋部"].map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setInjuryArea(area)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[11px]",
                    injuryArea === area ? "text-white" : "bg-white text-stone-500 border border-stone-200"
                  )}
                  style={injuryArea === area ? { background: tint[2] } : undefined}
                >
                  {area}
                </button>
              ))}
            </div>
            <input
              value={injuryNote}
              onChange={(e) => setInjuryNote(e.target.value)}
              placeholder="什么情况下痛？刺痛还是酸胀？（可选）"
              className="mt-2 h-9 w-full rounded-lg border border-stone-200 bg-white px-3 text-xs text-stone-700 outline-none focus:border-[#384877]"
            />
            <button type="button" onClick={addInjury} className="mt-2 w-full rounded-full py-2 text-xs font-medium text-white" style={{ background: tint[2] }}>
              记入档案并停跑
            </button>
          </div>
        )}
        {(state.injuries || []).length === 0 ? (
          <p className="mt-2 text-[13px] leading-relaxed text-stone-400">还没有伤病记录。疼痛出现时记一笔，我会调整课表。</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {(state.injuries || []).slice(0, 8).map((inj) => (
              <li key={inj.id} className="flex items-start gap-2.5 rounded-xl bg-[#FAF9F7] p-3">
                <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", inj.status === "recovered" ? "bg-emerald-50 text-emerald-600" : "bg-amber-100 text-amber-700")}>
                  {inj.status === "recovered" ? <Check className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[13px] font-medium text-stone-800">{inj.area}</p>
                    <span className="text-[10px] text-stone-400">{shortDate(inj.started_at)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-stone-500">{inj.note}</p>
                  {inj.status !== "recovered" && (
                    <button type="button" onClick={() => recoverInjury(inj.id)} className="mt-1 text-[11px] text-[#384877] hover:underline">
                      标记已恢复
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}

/* =====================================================================
   装备与知识：跑鞋里程 + 知识卡（收下即沉淀心签）
   ===================================================================== */

export function RunningGearPanel({ profile, tint }) {
  const { state, patch } = useBuddyState("running");
  const [shoeName, setShoeName] = useState("");
  const [shoeKm, setShoeKm] = useState("");
  const [expanded, setExpanded] = useState(null);
  const gears = state.gear || {};
  const shoes = Array.isArray(gears.shoes) ? gears.shoes : [];
  const defaultId = gears.default_shoe_id || shoes[0]?.id;

  const saveShoes = (nextShoes, nextDefault = defaultId) => {
    patch({ gear: { ...gears, shoes: nextShoes, default_shoe_id: nextDefault } });
  };

  const addShoe = () => {
    const name = shoeName.trim();
    if (!name) return;
    const shoe = {
      id: `${Date.now()}`,
      name,
      km: Math.max(0, Number(shoeKm) || 0),
      started_at: todayKey(),
    };
    saveShoes([...shoes, shoe], defaultId || shoe.id);
    setShoeName("");
    setShoeKm("");
    toast.success(`已加入「${name}」，每次记录会自动累加里程`);
  };

  return (
    <div className="space-y-4">
      <PanelCard title="跑鞋里程" extra={<span className="text-xs text-stone-400">{shoes.length} 双</span>}>
        <p className="mt-1 text-[12px] leading-relaxed text-stone-400">
          600 公里开始留意，800 公里建议更换。记录跑步时会自动加到默认跑鞋上。
        </p>
        <div className="mt-3 space-y-2.5">
          {shoes.length === 0 && <p className="text-[13px] text-stone-400">还没有跑鞋记录。加上现在这双，里程就不会丢。</p>}
          {shoes.map((shoe) => {
            const km = Number(shoe.km) || 0;
            const pct = Math.min(100, Math.round((km / 800) * 100));
            const due = km >= 800;
            const warn = km >= 600 && !due;
            return (
              <div key={shoe.id} className="rounded-xl bg-[#FAF9F7] p-3.5">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: tint[0], color: tint[2] }}>
                    <Footprints className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-stone-800">{shoe.name}</span>
                      {shoe.id === defaultId && <span className="shrink-0 rounded-full bg-[#384877] px-1.5 py-0.5 text-[9px] text-white">默认</span>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-400">
                      已跑 {Math.round(km)} km · {due ? "建议更换" : warn ? "进入更换观察期" : `还可跑约 ${Math.round(800 - km)} km`}
                    </p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-200">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: due ? "#e11d48" : warn ? "#d97706" : tint[2] }} />
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {shoe.id !== defaultId && (
                      <button type="button" onClick={() => saveShoes(shoes, shoe.id)} className="text-[10px] text-[#384877] hover:underline">
                        设为默认
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const remaining = shoes.filter((s) => s.id !== shoe.id);
                        const nextDefault = remaining.some((s) => s.id === defaultId) ? defaultId : remaining[0]?.id || null;
                        saveShoes(remaining, nextDefault);
                      }}
                      className="p-1 text-stone-300 hover:text-rose-500"
                      aria-label="删除跑鞋"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            value={shoeName}
            onChange={(e) => setShoeName(e.target.value)}
            placeholder="跑鞋名称，如「飞马 40」"
            className="h-10 min-w-0 flex-1 rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
          />
          <input
            type="number"
            inputMode="numeric"
            value={shoeKm}
            onChange={(e) => setShoeKm(e.target.value)}
            placeholder="已跑 km"
            className="h-10 w-24 rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
          />
          <button type="button" onClick={addShoe} disabled={!shoeName.trim()} className="h-10 shrink-0 rounded-xl px-3.5 text-xs font-medium text-white disabled:opacity-50" style={{ background: tint[2] }}>
            添加
          </button>
        </div>
      </PanelCard>

      <KnowledgeCard tint={tint} state={state} patch={patch} expanded={expanded} setExpanded={setExpanded} />

      <PanelCard>
        <div className="flex items-start gap-2.5">
          <Shield className="mt-0.5 h-4 w-4 shrink-0" style={{ color: tint[2] }} />
          <p className="text-[12px] leading-relaxed text-stone-500">
            跑步数据留在领域档案里；只有「晨跑后上午精力更好」这类规律会回写主档案，帮通用层排日程。
          </p>
        </div>
      </PanelCard>
    </div>
  );
}

function KnowledgeCard({ tint, state, patch, expanded, setExpanded }) {
  const accepted = state.knowledge_accepted || [];
  const list = RUNNING_KNOWLEDGE;

  const accept = async (card) => {
    if (accepted.includes(card.id)) return;
    patch({ knowledge_accepted: [...accepted, card.id] });
    try {
      await base44.entities.Note.create({
        title: `跑步知识 · ${card.title}`,
        content: card.body,
        source_type: "memo",
        tags: ["跑步", "心签", card.tag],
        metadata: {
          _extraFields: {
            source_buddy: "running",
            source_buddy_name: "跑步搭子",
            source_scene: "装备与知识",
          },
        },
      });
      toast.success("已收进心签，随时翻得回来");
    } catch (_e) {
      toast.error("心签没存上，但知识卡已经在本地收下了");
    }
  };

  return (
    <PanelCard
      title="装备与知识"
      extra={<span className="text-xs text-stone-400">{accepted.length}/{RUNNING_KNOWLEDGE.length} 已收下</span>}
    >
      <div className="mt-2 divide-y divide-stone-100">
        {list.map((card) => {
          const open = expanded === card.id;
          const saved = accepted.includes(card.id);
          return (
            <div key={card.id} className="py-2.5">
              <button type="button" onClick={() => setExpanded(open ? null : card.id)} className="flex w-full items-start gap-2 text-left">
                <span className="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[9px]" style={{ background: tint[0], color: tint[2] }}>{card.tag}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-stone-800">{card.title}</span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-stone-400">{card.summary}</span>
                </span>
                <ChevronDown className={cn("mt-1 h-3.5 w-3.5 shrink-0 text-stone-300 transition-transform", open && "rotate-180")} />
              </button>
              {open && (
                <div className="mt-2 rounded-xl bg-[#FAF9F7] p-3">
                  <p className="text-[12px] leading-relaxed text-stone-600">{card.body}</p>
                  <button
                    type="button"
                    onClick={() => accept(card)}
                    disabled={saved}
                    className="mt-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-white disabled:bg-stone-200 disabled:text-stone-400"
                    style={saved ? undefined : { background: tint[2] }}
                  >
                    {saved ? "已收进心签" : "收下这张知识卡"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </PanelCard>
  );
}

/* =====================================================================
   画像：能力画像 / 成就 / 领域档案 / 下一个目标
   ===================================================================== */

export function RunningProfilePanel({ profile, tint }) {
  const { state } = useBuddyState("running");
  const answers = useMemo(() => runningAnswers(profile, state), [profile, state]);
  const status = useMemo(() => getRunningStatus(answers, profile, state), [answers, profile, state]);
  const stats = useMemo(() => computeRunningStats(state), [state]);
  const consistency = useMemo(() => computeConsistency(state, status.runner, status), [state, status]);
  const abilities = useMemo(() => getAbilityProfile(state, status.runner, status, consistency), [state, status, consistency]);
  const achievements = useMemo(() => computeAchievements(state), [state]);
  const body = latestBody(state);
  const days = profile?.claimed_at ? Math.max(1, Math.ceil((Date.now() - new Date(profile.claimed_at).getTime()) / 86400000)) : null;
  const next = nextGoalFor(status.runner.goalKey);
  const readyForNext = status.finished || status.weekIndex >= status.totalWeeks - 2;

  return (
    <div className="space-y-4">
      <PanelCard dark>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] tracking-widest opacity-70">跑步画像 · 第 {Math.min(status.weekIndex + 1, status.totalWeeks)}/{status.totalWeeks} 周</div>
            <p className="mt-1.5 text-lg font-semibold">{status.runner.goalLabel}</p>
            <p className="mt-1 text-[13px] leading-relaxed opacity-75">{status.runner.goalNote}</p>
          </div>
          <Trophy className="h-7 w-7 shrink-0 opacity-70" />
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, ((status.weekIndex + 1) / status.totalWeeks) * 100)}%`, background: tint[1] }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[10px] opacity-70">
          <span>开始 {shortDate(status.firstDay)}</span>
          <span>目标 {status.totalWeeks} 周</span>
        </div>
      </PanelCard>

      <PanelCard title="能力画像">
        <div className="mt-3 space-y-3.5">
          {abilities.map((a) => {
            const risky = a.inverse && a.value >= 60;
            return (
              <div key={a.key}>
                <div className="flex items-baseline justify-between text-[12px]">
                  <span className="font-medium text-stone-700">{a.label}</span>
                  <span className="text-stone-400">{a.value}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
                  <div className="h-full rounded-full" style={{ width: `${a.value}%`, background: risky ? "#e11d48" : tint[2] }} />
                </div>
                <p className="mt-0.5 text-[10px] text-stone-400">{a.note}</p>
              </div>
            );
          })}
        </div>
      </PanelCard>

      <PanelCard title="成就墙" extra={<span className="text-xs text-stone-400">{achievements.filter((a) => a.earned).length}/{achievements.length}</span>}>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {achievements.map((a) => (
            <div
              key={a.id}
              className={cn("rounded-xl border p-2.5", a.earned ? "border-[#c9d5ef] bg-[#eef2ff]/60" : "border-stone-100 bg-[#FAF9F7] opacity-60")}
            >
              <Medal className={cn("h-4 w-4", a.earned ? "text-[#384877]" : "text-stone-300")} />
              <p className="mt-1 text-[11px] font-medium text-stone-700">{a.title}</p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-stone-400">{a.desc}</p>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard title="领域档案 · 仅跑步搭子可见">
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.values(profile?.answers || {})
            .filter((v) => v && v !== "稍后填")
            .map((v, i) => (
              <span key={`${v}-${i}`} className="rounded-full bg-[#FAF9F7] px-2.5 py-1 text-[11px] text-stone-600">{v}</span>
            ))}
          {body?.weight && <span className="rounded-full bg-[#FAF9F7] px-2.5 py-1 text-[11px] text-stone-600">体重 {body.weight} kg</span>}
          {body?.resting_hr && <span className="rounded-full bg-[#FAF9F7] px-2.5 py-1 text-[11px] text-stone-600">静息心率 {body.resting_hr}</span>}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-stone-400">
          配速、跑量、心率、伤病史和装备只留在本搭子；作息与精力规律才回写主档案。
        </p>
      </PanelCard>

      <PanelCard title="陪伴统计">
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-lg font-semibold" style={{ color: tint[2] }}>{days ? `${days} 天` : "—"}</div>
            <div className="mt-0.5 text-[10px] text-stone-400">相伴时长</div>
          </div>
          <div>
            <div className="text-lg font-semibold" style={{ color: tint[2] }}>{stats.totalRuns}</div>
            <div className="mt-0.5 text-[10px] text-stone-400">累计出发</div>
          </div>
          <div>
            <div className="text-lg font-semibold" style={{ color: tint[2] }}>{Math.round(stats.totalKm)}</div>
            <div className="mt-0.5 text-[10px] text-stone-400">累计公里</div>
          </div>
        </div>
      </PanelCard>

      {readyForNext && next && (
        <PanelCard dark>
          <div className="flex items-center gap-2 text-[11px] tracking-widest opacity-70">
            <Sparkles className="h-3.5 w-3.5" /> 毕业与下一程
          </div>
          <p className="mt-2 text-[15px] font-semibold">{next.label}</p>
          <p className="mt-1 text-[13px] leading-relaxed opacity-75">{next.advice}</p>
          <p className="mt-2 text-[11px] leading-relaxed opacity-60">
            计划走完后用右上角的毕业礼收尾，约定与记录都会保留；想继续，就带着新目标再认领一次。
            {(status.runner.goalKey === "half" || status.runner.goalKey === "full") &&
              " 想去外地跑比赛，毕业后可以让旅游搭子接着帮你排行程。"}
          </p>
        </PanelCard>
      )}
    </div>
  );
}

/* =====================================================================
   记录弹层：手动记录 / 运动截图识别
   ===================================================================== */

export function RunLogSheet({ open, date, session, tint, answers, projectTask = null, onClose }) {
  const queryClient = useQueryClient();
  const { state, patch } = useBuddyState("running");
  const { call } = useBuddyAgent("running");
  const runner = useMemo(() => buildRunnerProfile(answers || {}), [answers]);
  const { data: checkinData } = useCheckins(projectTask?.id || "", { enabled: !!projectTask && open });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const [formDate, setFormDate] = useState(date || todayKeyBJ());
  const [distance, setDistance] = useState("");
  const [duration, setDuration] = useState("");
  const [rpe, setRpe] = useState(3);
  const [feel, setFeel] = useState("不错");
  const [avgHr, setAvgHr] = useState("");
  const [note, setNote] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setFormDate(date || todayKeyBJ());
    setDistance(session?.km ? String(session.km) : "");
    setDuration(session?.duration_min ? String(session.duration_min) : "");
    setRpe(3);
    setFeel("不错");
    setAvgHr("");
    setNote("");
  }, [open, date, session]);

  if (!open) return null;

  const parseScreenshot = async (file) => {
    if (!file) return;
    setParsing(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const uploaded = await httpRequest("/api/uploads", { method: "POST", body: fd });
      const data = await call({
        mode: "run_parse",
        payload: {
          attachments: [{ url: uploaded.file_url, name: uploaded.file_name, type: uploaded.file_type }],
          text: note || undefined,
        },
      });
      const gotDistance = Number(data?.distance_km) > 0;
      const gotDuration = Number(data?.duration_min) > 0;
      if (gotDistance) setDistance(String(data.distance_km));
      if (gotDuration) setDuration(String(Math.round(Number(data.duration_min) * 10) / 10));
      if (Number(data?.avg_hr) > 0) setAvgHr(String(Math.round(Number(data.avg_hr))));
      if (data?.date && /^\d{4}-\d{2}-\d{2}$/.test(data.date)) setFormDate(data.date);
      if (gotDistance || gotDuration) {
        toast.success("已识别截图数据，确认或修改后保存");
      } else {
        toast.info("截图里没读到明确的跑量，手动补一下就好");
      }
    } catch (e) {
      toast.error(e?.message || "截图识别失败，可以手动填");
    } finally {
      setParsing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = () => {
    if (saving) return;
    const result = buildRunningLogPatch(
      state,
      {
        date: formDate,
        distance_km: distance,
        duration_min: duration,
        rpe,
        feel,
        avg_hr: avgHr,
        note,
        source: "manual",
      },
      runner,
      session
    );
    if (!result) {
      toast.error("至少填一下距离或用时");
      return;
    }
    setSaving(true);
    patch(result.patchData);
    // 记录今天的跑步时顺手打卡：跑步搭子的打卡不只要「记过」，还要能分享给协同伙伴。
    const isToday = formDate === todayKeyBJ();
    if (projectTask?.id && isToday && !checkinData?.done_today) {
      const checkinNote = `完成「${result.log.title}」：${result.log.distance_km} km / ${result.log.duration_min} 分钟`;
      createCheckin.mutate(
        { note: checkinNote, source: "buddy_run" },
        {
          onSuccess: () => {
            toast.success(
              projectTask.metadata?.collab
                ? "记录已保存，今日打卡已同步到协同"
                : "记录已保存，今日打卡完成"
            );
          },
          onError: (error) => {
            if (error?.status === 409 || error?.data?.error === "ALREADY_CHECKED_TODAY") {
              queryClient.invalidateQueries({ queryKey: ["checkins", projectTask.id] });
              toast.success("记录已保存，今天已经打过卡了");
              return;
            }
            toast.success("记录已保存，打卡没同步上，可以在训练卡补一次");
          },
        }
      );
    } else {
      toast.success("记录已保存，这一步算数");
    }
    setSaving(false);
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#384877]/45 p-0 sm:items-center sm:p-5" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-stone-900">记录这次跑步</h3>
            <p className="mt-0.5 text-xs text-stone-400">
              {session?.title || "自由跑"}{session?.km ? ` · 计划 ${session.km} km` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-stone-400 hover:text-stone-600">关闭</button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <label className="text-[11px] text-stone-400">
            日期
            <input
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
            />
          </label>
          <label className="text-[11px] text-stone-400">
            距离 km
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
              placeholder="如 5.02"
              className="mt-1 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
            />
          </label>
          <label className="text-[11px] text-stone-400">
            用时 分钟
            <input
              type="number"
              inputMode="decimal"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="如 32"
              className="mt-1 h-10 w-full rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
            />
          </label>
          <div className="text-[11px] text-stone-400">
            体感 RPE {rpe}/5
            <div className="mt-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRpe(n)}
                  className={cn("h-8 flex-1 rounded-lg text-xs", rpe === n ? "text-white" : "bg-[#FAF9F7] text-stone-500")}
                  style={rpe === n ? { background: tint[2] } : undefined}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-2.5">
          <div className="text-[11px] text-stone-400">跑完感觉</div>
          <div className="mt-1.5 flex gap-1.5">
            {["很好", "不错", "一般", "很累"].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFeel(f)}
                className={cn("flex-1 rounded-full py-1.5 text-[11px]", feel === f ? "text-white" : "bg-[#FAF9F7] text-stone-500")}
                style={feel === f ? { background: tint[2] } : undefined}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 flex gap-2.5">
          <input
            type="number"
            inputMode="numeric"
            value={avgHr}
            onChange={(e) => setAvgHr(e.target.value)}
            placeholder="平均心率"
            className="h-10 w-28 shrink-0 rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="想记一笔的话（可选）"
            className="h-10 min-w-0 flex-1 rounded-xl border border-stone-200 px-3 text-sm text-stone-800 outline-none focus:border-[#384877]"
          />
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={parsing}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-stone-200 text-xs text-stone-600 disabled:opacity-50"
          >
            {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            {parsing ? "正在识别…" : "识别运动截图"}
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => parseScreenshot(e.target.files?.[0])} />
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="h-11 flex-1 rounded-full text-sm font-medium text-white disabled:opacity-50"
            style={{ background: tint[2] }}
          >
            {saving ? "保存中…" : "保存记录"}
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] leading-relaxed text-stone-400">
          截图只用于识别本次数据，原图不会公开展示。
        </p>
      </div>
    </div>
  );
}
