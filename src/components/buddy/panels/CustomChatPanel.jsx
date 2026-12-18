import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  CalendarCheck,
  Check,
  ChevronRight,
  Clapperboard,
  Loader2,
  MessageCircle,
  Mic,
  Music2,
  NotebookPen,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import { useBuddyState, todayKey } from "./shared";
import { toShanghaiDateStr } from "@/lib/timeCore";
import { buildMusicSlides, isMusicTeachingBuddy } from "@/lib/musicBuddy";
import { detectPianoAnimationRequest } from "@/lib/pianoSongs";
import MusicLessonStage from "./MusicLessonStage";
import BuddyChatPanel from "./BuddyChatPanel";
import { isLanguagePracticeBuddy } from "@/lib/voiceLanguages";

const HOME_KIND_LABEL = {
  language: "口语训练",
  practice: "今天这样练",
  checklist: "动手清单",
  tracker: "状态追踪",
  notes: "随手记",
};

function fillAnswers(value, answers) {
  return String(value || "").replace(/\{([a-z0-9_]+)\}/gi, (_, key) => {
    const answer = String(answers?.[key] || "").trim().slice(0, 30);
    return answer || "待定";
  });
}

function asActions(value, answers) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      label: fillAnswers(item?.label, answers).trim().slice(0, 16),
      prompt: fillAnswers(item?.prompt, answers).trim().slice(0, 220),
      attach: item?.attach === true,
    }))
    .filter((item) => item.label && item.prompt)
    .slice(0, 6);
}

function asScenarios(value, answers) {
  return (Array.isArray(value) ? value : [])
    .map((item) => ({
      title: fillAnswers(item?.title, answers).trim().slice(0, 24),
      goal: fillAnswers(item?.goal, answers).trim().slice(0, 80),
      prompt: fillAnswers(item?.prompt, answers).trim().slice(0, 240),
    }))
    .filter((item) => item.title && (item.goal || item.prompt))
    .slice(0, 4);
}

/**
 * 自定义搭子的首页功能方案由设计阶段一并生成：
 * 口语类重点是「水平 + 场景 + 直接开口」，其他领域按清单/练习/记录来组织。
 */
export function normalizeCustomHome(home, buddy, profile) {
  const raw = home && typeof home === "object" ? home : {};
  const answers = profile?.answers || {};
  const kind = Object.prototype.hasOwnProperty.call(HOME_KIND_LABEL, raw.kind) ? raw.kind : "practice";
  const claimedLevel = Object.entries(answers).find(([key, value]) =>
    /(level|水平|基础|级别|年级)/i.test(key) ||
    /^(入门|初级|中级|高级|A[12]|B[12]|C[12])/i.test(String(value || ""))
  )?.[1];
  const planLines = (Array.isArray(profile?.plan_lines) ? profile.plan_lines : []).map((line) => fillAnswers(line, answers));
  const actions = asActions(raw.quick_actions, answers);
  const fallbackActions = (Array.isArray(buddy?.quickAsks) ? buddy.quickAsks : [])
    .map((question) => ({ label: String(question).slice(0, 12), prompt: String(question) }))
    .filter((item) => item.label && item.prompt)
    .slice(0, 4);
  return {
    kind,
    title: fillAnswers(raw.title || profile?.plan_title || `${buddy?.name || "搭子"}·今天`, answers).slice(0, 40),
    subtitle: fillAnswers(raw.subtitle || "先从一件最小的事开始，聊两句我会帮你继续细化。", answers).slice(0, 100),
    level: String(
      raw.level && raw.level !== "按认领时的水平调整"
        ? fillAnswers(raw.level, answers)
        : claimedLevel || raw.level || ""
    ).slice(0, 40),
    focus: fillAnswers(raw.focus || planLines[0] || "", answers).slice(0, 100),
    quick_actions: actions.length > 0 ? actions : fallbackActions,
    scenarios: asScenarios(raw.scenarios, answers),
    checklist: (Array.isArray(raw.checklist) ? raw.checklist : [])
      .map((item) => fillAnswers(item, answers).trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 8),
    plan_lines: planLines.slice(0, 4),
  };
}

/**
 * 自定义搭子声明了「每日打卡」能力时，认领后首页直接出现可用的打卡卡，
 * 而不是只在介绍里写一句「每天坚持」。
 */
function CustomCheckinCard({ task, tint, paper = false }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const { data } = useCheckins(task?.id || "", { enabled: !!task });
  const createCheckin = useCreateCheckin(task?.id || "");
  const todayDone = Boolean(data?.done_today);
  const total = data?.total ?? 0;
  const hasCollab = Boolean(task?.metadata?.collab);
  const todayNote = useMemo(() => {
    const today = todayKey();
    const item = (data?.items || []).find((entry) => {
      if (entry.source === "public_share_visitor") return false;
      const raw = entry.created_at || entry.created_date || entry.createdAt;
      const time = new Date(raw);
      if (!raw || Number.isNaN(time.getTime())) return false;
      return toShanghaiDateStr(time) === today;
    });
    return String(item?.note || "");
  }, [data]);
  // 最近的学习记录：打卡时写的一句话会沉淀在这里，回看就能看到每天推进了什么。
  const recentRecords = useMemo(
    () =>
      (data?.items || [])
        .map((entry) => {
          // 分享页访客的打卡只留在约定留痕里，不混进用户自己的学习记录。
          if (entry.source === "public_share_visitor") return null;
          const raw = entry.created_at || entry.created_date || entry.createdAt;
          const time = new Date(raw);
          if (!raw || Number.isNaN(time.getTime())) return null;
          const key = toShanghaiDateStr(time);
          const note = String(entry.note || "").trim().replace(/\s+/g, " ");
          return {
            id: entry.id || `${key}-${note}`,
            date: key.slice(5).replace("-", "/"),
            note: note || (paper ? "完成今日推进" : "已打卡"),
          };
        })
        .filter(Boolean)
        .slice(0, 4),
    [data, paper]
  );

  const week = useMemo(() => {
    const byDay = new Set(
      (data?.items || [])
        .map((item) => {
          if (item.source === "public_share_visitor") return null;
          const raw = item.created_at || item.created_date || item.createdAt;
          const time = new Date(raw);
          if (!raw || Number.isNaN(time.getTime())) return null;
          return toShanghaiDateStr(time);
        })
        .filter(Boolean)
    );
    if (data?.done_today) byDay.add(todayKey());
    return Array.from({ length: 7 }, (_, index) => {
      const key = todayKey(-(6 - index));
      return {
        key,
        done: byDay.has(key),
        label: ["日", "一", "二", "三", "四", "五", "六"][new Date(`${key}T00:00:00Z`).getUTCDay()],
      };
    });
  }, [data]);

  const streak = useMemo(() => {
    let count = 0;
    for (let index = 0; index < 7; index += 1) {
      if (index === 0 && !week[6]?.done) continue;
      if (week[6 - index]?.done) count += 1;
      else break;
    }
    return count;
  }, [week]);

  const doCheckin = () => {
    if (!task || todayDone || createCheckin.isPending) return;
    createCheckin.mutate(
      {
        ...(note.trim() ? { note: note.trim().slice(0, 300) } : {}),
        source: "buddy_checkin",
      },
      {
        onSuccess: () => {
          setNote("");
          toast.success(
            paper
              ? (hasCollab ? "论文打卡成功，今天的推进已同步到协同" : "论文打卡成功，今天的推进已记下")
              : "打卡成功，今天也往前挪了一点"
          );
          queryClient.invalidateQueries({ queryKey: ["tasks"] });
        },
        onError: (error) => {
          // 每日打卡约定一天只能打一次：撞上 409 时刷新状态，按钮会变成「今日已打卡」。
          if (error?.status === 409 || error?.data?.error === "ALREADY_CHECKED_TODAY") {
            queryClient.invalidateQueries({ queryKey: ["checkins", task.id] });
            toast.info("今天已经打过卡了，明天再来记一笔～");
            return;
          }
          toast.error(error?.message || "打卡没成功，再点一下试试");
        },
      }
    );
  };

  if (!task) return null;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-3 shadow-sm">
      <div className="flex items-start gap-2">
        <span
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
          style={{ background: tint[0], color: tint[2] }}
        >
          <CalendarCheck className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[9px] tracking-widest text-stone-400">
            {paper ? "论文打卡" : "每日打卡"}
            <span className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[8px] tracking-normal text-stone-400">
              累计 {total} 次
            </span>
          </div>
          <p className="mt-0.5 truncate text-[12px] font-medium text-stone-800">{task.title}</p>
        </div>
        <button
          type="button"
          onClick={doCheckin}
          disabled={todayDone || createCheckin.isPending}
          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-medium text-white transition-transform active:scale-95 disabled:opacity-50"
          style={{ background: tint[2] }}
        >
          {createCheckin.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
          {todayDone ? "今日已打卡" : createCheckin.isPending ? "打卡中…" : "打卡"}
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {week.map((day) => (
            <span
              key={day.key}
              title={day.key}
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] ${
                day.done ? "text-white" : "bg-[#FAF9F7] text-stone-400"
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
          placeholder={paper ? "今天推进了哪部分？可选，会同步到协同" : "今天做了什么？可选"}
          className="mt-2 w-full rounded-lg border border-stone-200 bg-[#FAF9F7] px-2.5 py-1.5 text-[10px] text-stone-700 placeholder:text-stone-400 focus:border-stone-400 focus:outline-none"
        />
      )}

      {todayDone && todayNote && (
        <p className="mt-2 rounded-lg bg-[#FAF9F7] px-2.5 py-1.5 text-[9px] leading-relaxed text-stone-500">
          今日记录：{todayNote}
        </p>
      )}

      {recentRecords.length > 0 && (
        <div className="mt-2 border-t border-stone-100 pt-1.5">
          <div className="text-[8px] tracking-widest text-stone-400">
            {paper ? "最近学习记录" : "最近记录"}
          </div>
          <ul className="mt-1 space-y-0.5">
            {recentRecords.map((record) => (
              <li key={record.id} className="flex items-start gap-1.5 text-[9px] leading-relaxed">
                <span className="shrink-0 tabular-nums text-stone-400">{record.date}</span>
                <span className="min-w-0 flex-1 truncate text-stone-600">{record.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">
        {hasCollab
          ? "打卡和每天写下的那句话会同步到协同讨论，伙伴能直接看到今天的进度。"
          : paper
            ? "每天记一句推进了什么；邀请伙伴开启协同后，打卡会自动同步过去。"
            : "邀请伙伴开启协同后，打卡会自动同步到协同讨论。"}
      </p>
    </section>
  );
}

function CustomHomeArtifact({ buddy, profile, state, tint, onSend, onPrefill, onAttach, onToggleCheck, onOpenTheater }) {
  const home = useMemo(() => normalizeCustomHome(buddy?.home, buddy, profile), [buddy, profile]);
  const captures = Array.isArray(state.captures) ? [...state.captures].reverse().slice(0, 3) : [];
  const today = todayKey();
  const checkedItems = state.home_checks?.[today] && typeof state.home_checks[today] === "object"
    ? Object.keys(state.home_checks[today]).filter((key) => state.home_checks[today][key])
    : [];
  const checked = new Set(checkedItems);
  const isLanguage = home.kind === "language";
  const hasScenarios = home.scenarios.length > 0;
  const hasChecklist = home.checklist.length > 0;
  const start = (prompt) => {
    if (prompt) onSend?.(prompt);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div
        className="px-3.5 pb-3 pt-3"
        style={{ background: `linear-gradient(135deg, ${tint[0]} 0%, #ffffff 82%)` }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[9px] tracking-widest text-stone-400">
            <Sparkles className="h-3 w-3" /> {HOME_KIND_LABEL[home.kind]}
          </span>
          <div className="flex items-center gap-1">
            {home.level && (
              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] text-stone-500">
                {home.level}
              </span>
            )}
            {isLanguage && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-white/80 px-1.5 py-0.5 text-[8px] text-stone-500">
                <Mic className="h-2.5 w-2.5" /> 语音练习
              </span>
            )}
          </div>
        </div>
        <h3 className="mt-1 text-[16px] font-semibold leading-snug text-stone-900">{home.title}</h3>
        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{home.subtitle}</p>
        {home.focus && (
          <p className="mt-1.5 inline-flex max-w-full rounded-full bg-white/70 px-2 py-0.5 text-[9px] text-stone-600">
            当前重点 · {home.focus}
          </p>
        )}
      </div>

      <div className="max-h-[min(300px,34dvh)] space-y-3 overflow-y-auto p-3">
        {onOpenTheater && (
          <button
            type="button"
            onClick={onOpenTheater}
            className="group flex w-full items-center gap-2.5 rounded-xl border border-[#B89A6A]/35 bg-[linear-gradient(135deg,#2b2538_0%,#3f3552_55%,#6b4b36_100%)] px-3 py-2.5 text-left text-white shadow-sm transition-transform active:scale-[0.99]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/12 text-[#F2D7A5]">
              <Clapperboard className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold">
                口语剧场
                <span className="rounded-full bg-[#F2D7A5]/20 px-1.5 py-0.5 text-[8px] font-medium text-[#F2D7A5]">3D 虚拟人</span>
              </span>
              <span className="mt-0.5 block text-[9px] leading-relaxed text-white/70">
                按你的基础选场景，说对意思虚拟人才会继续
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/50 transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
        {hasScenarios && (
          <div>
            <div className="flex items-center justify-between gap-2 text-[9px] text-stone-400">
              <span>{isLanguage ? "场景练习 · 点一个开始" : "今天这样练"}</span>
              <span>{home.scenarios.length} 个</span>
            </div>
            <div className="mt-1.5 space-y-1.5">
              {home.scenarios.map((scenario, index) => (
                <button
                  key={`${scenario.title}-${index}`}
                  type="button"
                  onClick={() => start(scenario.prompt || scenario.title)}
                  className="flex w-full items-start gap-2 rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2 text-left transition-colors hover:border-stone-200 hover:bg-white"
                >
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[8px] font-medium"
                    style={{ background: tint[0], color: tint[2] }}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-stone-700">
                      {scenario.title}
                      {isLanguage && <Mic className="h-2.5 w-2.5 text-stone-300" />}
                    </span>
                    {scenario.goal && (
                      <span className="mt-0.5 block text-[9px] leading-relaxed text-stone-500">
                        {scenario.goal}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-stone-300" />
                </button>
              ))}
            </div>
          </div>
        )}

        {hasChecklist && (
          <div>
            <div className="flex items-center justify-between gap-2 text-[9px] text-stone-400">
              <span>今日清单</span>
              <span>{checked.size}/{home.checklist.length}</span>
            </div>
            <div className="mt-1.5 space-y-1">
              {home.checklist.map((item) => {
                const done = checked.has(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => onToggleCheck?.(item, !done)}
                    className="flex w-full items-start gap-2 rounded-lg px-1 py-1 text-left"
                  >
                    <span
                      className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
                      style={done ? { background: tint[2], borderColor: tint[2] } : { borderColor: "#d6d3d1" }}
                    >
                      {done && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className={`text-[10px] leading-relaxed ${done ? "text-stone-300 line-through" : "text-stone-600"}`}>
                      {item}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {home.quick_actions.length > 0 && (
          <div>
            <div className="text-[9px] text-stone-400">快捷开始</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {home.quick_actions.map((action) => (
                <button
                  key={`${action.label}-${action.prompt}`}
                  type="button"
                  onClick={() => {
                    if (action.attach) {
                      onPrefill?.(action.prompt);
                      onAttach?.();
                      return;
                    }
                    start(action.prompt);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
                >
                  <MessageCircle className="h-2.5 w-2.5" /> {action.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!hasScenarios && !hasChecklist && home.plan_lines.length > 0 && (
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
            <div className="text-[9px] text-stone-400">陪伴计划</div>
            <div className="mt-1 space-y-0.5">
              {home.plan_lines.map((line) => (
                <p key={line} className="text-[10px] leading-relaxed text-stone-600">· {line}</p>
              ))}
            </div>
          </div>
        )}

        {captures.length > 0 && (
          <div>
            <div className="flex items-center justify-between text-[9px] text-stone-400">
              <span>最近手记</span>
              <span>{captures.length} 条</span>
            </div>
            <div className="mt-1 space-y-1">
              {captures.map((item, index) => (
                <div key={item.id || `${item.day}-${index}`} className="flex gap-1.5">
                  <Bookmark className="mt-0.5 h-2.5 w-2.5 shrink-0 text-stone-300" />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate text-[9px] font-medium text-stone-600">
                        {item.topic || item.text || "一条记录"}
                      </span>
                      {item.day && <span className="shrink-0 text-[8px] text-stone-400">{String(item.day).slice(5)}</span>}
                    </div>
                    {item.text && item.topic && (
                      <p className="mt-0.5 line-clamp-2 text-[8px] leading-relaxed text-stone-500">{item.text}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {home.kind === "notes" && (
          <button
            type="button"
            onClick={() => onPrefill?.("记一笔：")}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600"
          >
            <NotebookPen className="h-2.5 w-2.5" /> 写一条手记
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * 自定义搭子第一栏：聊天 + 设计阶段生成的个性化首页功能。
 * 首页不是固定模板：口语搭子给水平/场景/语音，其他领域给清单或练习入口。
 */
export default function CustomChatPanel({ buddy, profile, tint, projectTask = null, onOpenModule = null }) {
  const { state, patch } = useBuddyState(buddy.id);
  // 已经上架、但项目约定是在这次能力落地之前创建的旧搭子：
  // 只要设计里声明了每日打卡，就按打卡约定对待，不再要求任务分类已被迁移。
  const declaresCheckin = (buddy.capabilities || []).some(
    (item) => (typeof item === "string" ? item : item?.key) === "checkin"
  );
  // 论文搭子默认就应该有「今天写了一点」的打卡，而不是要用户先在设计里声明 checkin 能力。
  const isPaperBuddy = useMemo(() => {
    const corpus = [
      buddy.name,
      buddy.slogan,
      buddy.expertise,
      ...(Array.isArray(buddy.abilities) ? buddy.abilities : []),
      ...(Array.isArray(buddy.actions) ? buddy.actions : []),
      ...(Array.isArray(buddy.modules) ? buddy.modules : []).flatMap((module) => [
        module?.label,
        module?.hint,
        module?.instructions,
      ]),
    ].filter(Boolean).join(" ");
    return /(论文|学术写作|paper|thesis)/i.test(corpus);
  }, [buddy]);
  const isCheckin = Boolean(projectTask) && (projectTask.category === "checkin" || declaresCheckin || isPaperBuddy);
  const effectiveProjectTask = useMemo(
    () => (isCheckin && projectTask && projectTask.category !== "checkin"
      ? { ...projectTask, category: "checkin" }
      : projectTask),
    [isCheckin, projectTask]
  );

  // 音乐教学搭子：把首页的场景 / 清单 / 计划转成动画课节；其他搭子保持原有卡片。
  const musicBuddy = useMemo(() => isMusicTeachingBuddy(buddy), [buddy]);
  const musicHome = useMemo(() => normalizeCustomHome(buddy?.home, buddy, profile), [buddy, profile]);
  const musicSlides = useMemo(() => (musicBuddy ? buildMusicSlides(musicHome) : []), [musicBuddy, musicHome]);
  const today = todayKey();
  const checkedItems = useMemo(() => {
    const day = state.home_checks?.[today];
    return day && typeof day === "object" ? Object.keys(day).filter((key) => day[key]) : [];
  }, [state.home_checks, today]);
  const musicView = state.music_view === "text" ? "text" : "animation";

  const toggleCheck = (item, checked) => {
    const current = state.home_checks?.[today] && typeof state.home_checks[today] === "object"
      ? { ...state.home_checks[today] }
      : {};
    current[item] = Boolean(checked);
    patch({ home_checks: { [today]: current } });
  };

  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={effectiveProjectTask}
      onBeforeSend={({ text }) => detectPianoAnimationRequest(text)}
      artifacts={({ send, prefill, attach }) => (
        <div className="space-y-3">
          {isCheckin && <CustomCheckinCard task={effectiveProjectTask} tint={tint} paper={isPaperBuddy} />}
          {musicBuddy && musicView === "animation" ? (
            <MusicLessonStage
              buddy={buddy}
              home={musicHome}
              slides={musicSlides}
              tint={tint}
              checkedItems={checkedItems}
              onToggleCheck={toggleCheck}
              onSend={send}
              onPrefill={prefill}
              onAttach={attach}
              onShowText={() => patch({ music_view: "text" })}
            />
          ) : (
            <div className="space-y-2">
              {musicBuddy && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => patch({ music_view: "animation" })}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500 transition-colors hover:border-stone-300 hover:text-stone-700"
                  >
                    <Music2 className="h-3 w-3" /> 切换动画课堂
                  </button>
                </div>
              )}
              <CustomHomeArtifact
                buddy={buddy}
                profile={profile}
                state={state}
                tint={tint}
                onSend={send}
                onPrefill={prefill}
                onAttach={attach}
                onToggleCheck={toggleCheck}
                onOpenTheater={isLanguagePracticeBuddy(buddy) && onOpenModule ? () => onOpenModule("language_theater") : null}
              />
            </div>
          )}
        </div>
      )}
    />
  );
}
