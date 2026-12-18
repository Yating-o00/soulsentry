import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { httpRequest } from "@/api/httpClient";
import { createPageUrl } from "@/utils";
import assistantPlanet from "@/assets/assistant-planet.png";
import AssistantWidget from "@/components/assistant/AssistantWidget";
import BuddyCompanions from "@/components/buddy/BuddyCompanions";
import BuddyStoreStrip from "@/components/buddy/BuddyStoreStrip";
import { StudyTodayBanner } from "@/components/study/StudyTodayCard";
import { isTaskEffectivelyCompleted } from "@/lib/taskStatus";
import { PERSONAS, DEFAULT_PERSONA } from "@/lib/buddies";
import { getAllBuddies } from "@/lib/customBuddies";

/**
 * 首页：通用 Agent 对话层（与样例一致）
 * —— 对话框（说事、记事、办事）+ 进行中的陪伴 + 搭子Store 常驻入口。
 * 场景之内有搭子，场景之外有我。
 */
const clip = (text, max = 14) => {
  const s = String(text || "").trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const { data: allTasks = [] } = useQuery({
    queryKey: ["tasks", "home"],
    queryFn: () => base44.entities.Task.filter({ parent_task_id: "all" }, "-created_date", 2000),
    initialData: [],
  });
  const { data: notesList = [] } = useQuery({
    queryKey: ["notes", "home"],
    queryFn: () => base44.entities.Note.list("-created_date", 100).catch(() => []),
    initialData: [],
  });
  const { data: mine } = useQuery({
    queryKey: ["buddies", "mine"],
    queryFn: () => httpRequest("/api/buddies/mine").catch(() => null),
  });
  const persona = mine?.persona || DEFAULT_PERSONA;
  const personaName = PERSONAS.find((p) => p.key === persona)?.name || "温柔陪伴型";
  const claimedCount = Object.values(mine?.buddies || {}).filter((b) => b?.status === "active").length;

  // 今日印记：全部来自真实数据——今日待赴约 / 守护中的约定 / 心签
  const imprint = useMemo(() => {
    const alive = allTasks.filter((t) => !t.deleted_at);
    const roots = alive.filter((t) => !t.parent_task_id);
    const guarding = roots.filter((t) => !isTaskEffectivelyCompleted(t)).length;
    const todayStr = new Date(new Date().getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    const pendingTodayTasks = roots.filter((t) => {
      if (isTaskEffectivelyCompleted(t)) return false;
      if (!t.reminder_time) return false;
      const d = new Date(new Date(t.reminder_time).getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      return d <= todayStr;
    });
    return { todayPending: pendingTodayTasks.length, guarding, notes: notesList.length, pendingTodayTasks };
  }, [allTasks, notesList]);

  const activeBuddies = useMemo(
    () => getAllBuddies(mine).filter((b) => mine?.buddies?.[b.id]?.status === "active"),
    [mine]
  );
  const studyProfile = mine?.buddies?.study || null;
  const studyActive = Boolean(studyProfile && studyProfile.status === "active");
  const openStudyModule = (tab) => navigate(`${createPageUrl("BuddySpace")}?buddy=study&tab=${encodeURIComponent(tab)}`);

  const hour = new Date().getHours();
  const dayGreeting = hour < 6 ? "夜深了" : hour < 12 ? "早上好" : hour < 18 ? "下午好" : "晚上好";
  const name = user?.full_name || user?.display_name || "";
  const isNewUser = imprint.guarding === 0 && imprint.notes === 0 && claimedCount === 0;

  // 今日唯一问候：按真实约定/心签/搭子实时生成，不写进聊天记录，
  // 也不在用户开口前主动追加消息。
  const greetingText = useMemo(() => {
    if (isNewUser) {
      return "今天想做点什么？日程、情绪、随便聊聊都可以找我；如果有个想长期推进的目标，我帮你找个专业搭子。";
    }
    const parts = [`${dayGreeting}${name ? `，${name}` : ""}。`];
    if (imprint.pendingTodayTasks.length > 0) {
      const titles = imprint.pendingTodayTasks.slice(0, 3).map((t) => `「${clip(t.title, 12)}」`).join("、");
      parts.push(`今天有 ${imprint.todayPending} 件约定要赴：${titles}${imprint.todayPending > 3 ? " 等" : ""}。`);
    } else {
      parts.push(
        imprint.guarding > 0
          ? `今天没有到点的约定，${imprint.guarding} 件在守护中。`
          : "今天还没有排约定。"
      );
    }
    if (imprint.notes > 0) parts.push(`心签已沉淀 ${imprint.notes} 条。`);
    if (activeBuddies.length > 0) {
      const names = activeBuddies.slice(0, 3).map((b) => b.name).join("、");
      parts.push(
        activeBuddies.length > 3
          ? `${names}等 ${activeBuddies.length} 位搭子在岗。`
          : `${names}在岗。`
      );
    }
    parts.push("想先排今天的安排，还是先聊两句？");
    return parts.join("");
  }, [isNewUser, dayGreeting, name, imprint, activeBuddies]);

  // 「和心栈说事」快捷条目：每条都从真实约定 / 心签 / 搭子 / 项目里长出来
  const quickAsks = useMemo(() => {
    const asks = [];
    const pending = imprint.pendingTodayTasks;
    if (pending.length > 0) {
      asks.push({
        label: `安排今天的 ${pending.length} 件约定`,
        prompt: `帮我安排今天这几件约定：${pending.slice(0, 4).map((t) => `「${clip(t.title, 16)}」`).join("、")}。先做什么、后做什么，给我一个具体顺序。`,
      });
    } else {
      asks.push({
        label: "看看我现在的约定",
        prompt: "帮我看看我现在所有的约定，今天最该先做什么？",
      });
    }
    if (notesList.length > 0) {
      asks.push({
        label: `回顾最近 ${Math.min(notesList.length, 5)} 条心签`,
        prompt: `帮我回顾最近的心签，看看有什么共同主题：${notesList
          .slice(0, 5)
          .map((n) => `「${clip(n.title || n.plain_text, 16)}」`)
          .join("、")}。给我一个下一步建议。`,
      });
    }
    if (activeBuddies.length > 0) {
      const buddy = activeBuddies[0];
      const planTitle = mine?.buddies?.[buddy.id]?.plan_title;
      asks.push({
        label: `看看${buddy.name}的下一步`,
        prompt: `帮我看看${buddy.name}这边「${planTitle || buddy.name}」的进度，下一步该做什么？`,
      });
    }
    const collabSource =
      pending[0] ||
      allTasks.find((t) => !t.deleted_at && !t.parent_task_id && !isTaskEffectivelyCompleted(t));
    if (collabSource) {
      asks.push({
        label: `把「${clip(collabSource.title, 14)}」变成协同约定`,
        prompt: `帮我创建一个以「${clip(collabSource.title, 30)}」为主题的协同约定，和朋友一起推进。`,
      });
    } else {
      asks.push({
        label: "拉个协同约定，和朋友一起推进",
        prompt: "帮我创建一个协同约定，和朋友一起推进。",
      });
    }
    asks.push({
      label: "去网页上帮我办件事",
      prompt: "帮我查一下明天从北京到上海的高铁，给我两个可选车次；如果需要登录或支付，再停下来问我。",
    });
    return asks.slice(0, 6);
  }, [imprint, notesList, activeBuddies, mine, allTasks]);

  return (
    <div className="min-h-screen bg-[#FAF9F7] pb-2 font-sans text-[#1c1917]">
      <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 pt-4 md:pt-10">
        {/* 页眉：人格模式行（手机端由全局页眉承担，不再重复占高） */}
        <header className="hidden items-center justify-between px-1 md:flex">
          <div>
            <div className="text-base font-semibold tracking-wide md:text-lg">SoulSentry</div>
            <div className="text-[11px] text-[#a8a29e] md:text-xs">{personaName}模式</div>
          </div>
          <img src={assistantPlanet} alt="心栈小助手" className="h-9 w-9 rounded-full object-cover md:h-11 md:w-11" />
        </header>

        {/* 今日页面最上面：进行中的学习搭子今天要完成的学习任务，直接打卡或调整 */}
        {studyActive && (
          <div className="mt-4 px-1">
            <StudyTodayBanner
              active={studyActive}
              profile={studyProfile}
              allTasks={allTasks}
              onOpenPlan={() => openStudyModule("学习计划")}
              onOpenTimer={() => openStudyModule("番茄钟")}
            />
          </div>
        )}

        {/* PC：左列对话层与右列按黄金比例分布，列宽可控不溢出；手机：保持纵向流 */}
        <div className="overflow-hidden lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8 lg:items-start">
          {/* 通用 Agent 对话层：内容输入的第一板块——说事、记事、办事，确认后落库。
              新用户给引导输入，老用户先给今日总结再给模版 */}
          <section className="mt-4 min-w-0 px-1">
            <AssistantWidget
              inline
              newUser={isNewUser}
              summary={greetingText}
              quickAsks={quickAsks}
            />
          </section>

          <div className="min-w-0 lg:mt-4">
            {/* 今日印记（真实数据的一行播报；问候语由上方对话层承载，不重复） */}
            <div className="mx-1 mt-3 lg:mt-0 flex items-center gap-2 rounded-2xl bg-[#FFFFFF] px-2.5 py-2.5 shadow-[0_1px_2px_rgba(36,36,36,0.06)] border border-stone-200/60 sm:gap-3 sm:px-4 sm:py-3">
              <img src={assistantPlanet} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover sm:h-7 sm:w-7" />
              <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-ellipsis text-[10px] leading-4 text-[#a8a29e] sm:text-[11px] md:text-xs">
                <span>今日印记</span>
                <span className="mx-1 text-stone-300">·</span>
                <Link to={createPageUrl("Tasks")} className="inline tabular-nums hover:text-[#384877]">
                  待赴约 {imprint.todayPending}
                </Link>
                <span className="mx-1 text-stone-300">·</span>
                <Link to={createPageUrl("Tasks")} className="inline tabular-nums hover:text-[#384877]">
                  守护中 {imprint.guarding}
                </Link>
                <span className="mx-1 text-stone-300">·</span>
                <Link to={createPageUrl("Notes")} className="inline tabular-nums hover:text-[#384877]">
                  心签 {imprint.notes}
                </Link>
              </div>
            </div>

            {/* 进行中的陪伴（搭子list） */}
            <BuddyCompanions />

            {/* 搭子Store 常驻入口 */}
            <BuddyStoreStrip />
          </div>
        </div>
      </div>
    </div>
  );
}
