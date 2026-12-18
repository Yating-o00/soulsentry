import React, { useState } from "react";
import { CheckCircle2, ChevronRight, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { addPoints, bumpCompetency, useTutorState, POINT_RULES } from "./useTutorState";
import { TUTOR_CLUBS, dailyClubActs, tutorDayKey } from "@/lib/tutorV4";

// 教陪搭子「社团」：戏剧、民乐、科创、体育、阅读五个自主社团。
// 加入 + 活动打卡，让孩子在真实兴趣里练表达、协作、探究、规则与同理心。

export default function TutorClubsPanel({ buddy }) {
  const { tutor, update } = useTutorState(buddy.id);
  const [openId, setOpenId] = useState("");
  const [quizAnswers, setQuizAnswers] = useState({});

  const joined = tutor.clubs?.joined || {};
  const doneActs = tutor.clubs?.acts || {};
  const joinedCount = Object.keys(joined).length;
  const activeCount = Object.keys(doneActs).length;
  const dateKey = tutorDayKey();

  const joinClub = (club) => {
    setOpenId(club.id);
    if (joined[club.id]) return;
    let next = addPoints(tutor, POINT_RULES.clubJoin, `加入社团：${club.name}`);
    next = bumpCompetency(next, "interact");
    next = { ...next, clubs: { ...next.clubs, joined: { ...(next.clubs?.joined || {}), [club.id]: true } } };
    update(next);
    toast.success(`已加入${club.name}，+${POINT_RULES.clubJoin} 积分`);
  };

  const completeAct = (club, act) => {
    if (doneActs[act.id]) return;
    let next = addPoints(tutor, POINT_RULES.clubActivity, `社团活动：${club.name} · ${act.title}`);
    next = bumpCompetency(next, act.dim || "interact");
    next = { ...next, clubs: { ...next.clubs, acts: { ...(next.clubs?.acts || {}), [act.id]: true } } };
    update(next);
    toast.success(`完成「${act.title}」，+${POINT_RULES.clubActivity} 积分`);
  };

  const answerQuiz = (club, act, optionIndex) => {
    if (doneActs[act.id] || quizAnswers[act.id] !== undefined) return;
    setQuizAnswers((current) => ({ ...current, [act.id]: optionIndex }));
    completeAct(club, act);
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Users} extra={<Badge tone="indigo">{joinedCount} 个已加入 · {activeCount} 次活动</Badge>}>自主社团</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">每天每个社团换 2 个活动，完成记录会保留。加入 +{POINT_RULES.clubJoin}，完成 +{POINT_RULES.clubActivity}。</p>
        <div className="mt-2 space-y-1.5">
          {TUTOR_CLUBS.map((club) => {
            const actsDone = club.acts.filter((act) => doneActs[act.id]).length;
            const isJoined = Boolean(joined[club.id]);
            return (
              <button
                key={club.id}
                type="button"
                onClick={() => (isJoined ? setOpenId(club.id) : joinClub(club))}
                className="flex w-full items-center gap-2.5 rounded-xl border border-stone-100 bg-white px-2.5 py-2 text-left transition-colors hover:border-[#c9d5ef]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[20px]" style={{ backgroundColor: club.color }}>{club.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-stone-800">{club.name}</span>
                  <span className="block text-[8px] text-stone-400">{club.slogan}</span>
                </span>
                <span className="shrink-0 text-right">
                  {isJoined ? (
                    <>
                      <span className="block text-[10px] font-semibold text-[#356456]">{actsDone}/{club.acts.length}</span>
                      <span className="block text-[8px] text-stone-400">{actsDone >= club.acts.length ? "本周之星" : "已加入"}</span>
                    </>
                  ) : (
                    <span className="rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500">申请加入</span>
                  )}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-stone-300" />
              </button>
            );
          })}
        </div>
      </PanelCard>

      {openId && (() => {
        const club = TUTOR_CLUBS.find((item) => item.id === openId);
        if (!club) return null;
        return (
          <PanelCard>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <SectionTitle icon={Sparkles} extra={<span className="text-[8px] text-stone-400">{club.slogan}</span>}>{club.icon} {club.name}</SectionTitle>
              <button type="button" onClick={() => setOpenId("")} className="text-[8px] text-stone-400">收起</button>
            </div>
            <p className="mt-1 text-[8px] text-stone-400">{dateKey} · 今日推荐 {dailyClubActs(club, dateKey).length} 项 · 累计完成 {club.acts.filter((act) => doneActs[act.id]).length}/{club.acts.length}</p>
            <div className="mt-1.5 space-y-1.5">
              {dailyClubActs(club, dateKey).map((act) => {
                const done = doneActs[act.id];
                const quizAnswer = quizAnswers[act.id];
                return (
                  <div key={act.id} className={`rounded-xl border px-2.5 py-2 ${done ? "border-emerald-100 bg-emerald-50/40" : "border-stone-100 bg-white"}`}>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-semibold text-stone-800">{act.title}</span>
                      {done && <Badge tone="emerald">已完成</Badge>}
                    </div>
                    <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{act.desc}</p>
                    {act.quiz && (!done || quizAnswer !== undefined) && (
                      <div className="mt-1.5 space-y-1">
                        <p className="text-[9px] font-medium text-stone-700">{act.quiz.question}</p>
                        {act.quiz.options.map((option, index) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => answerQuiz(club, act, index)}
                            disabled={quizAnswer !== undefined}
                            className={`block w-full rounded-lg border px-2 py-1.5 text-left text-[9px] ${
                              quizAnswer !== undefined && index === act.quiz.answer
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : quizAnswer === index
                                  ? "border-rose-200 bg-rose-50 text-rose-700"
                                  : "border-stone-200 bg-white text-stone-600"
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                        {quizAnswer !== undefined && (
                          <p className="rounded-lg bg-[#f7f9fd] px-2 py-1.5 text-[8px] leading-4 text-stone-600">
                            {quizAnswer === act.quiz.answer ? "答对啦 · " : "学到了 · "}{act.quiz.explain}
                          </p>
                        )}
                      </div>
                    )}
                    {!act.quiz && !done && (
                      <button type="button" onClick={() => completeAct(club, act)} className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#384877] px-2.5 py-1 text-[9px] font-medium text-white">
                        <CheckCircle2 className="h-2.5 w-2.5" /> 完成活动 +{POINT_RULES.clubActivity}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </PanelCard>
        );
      })()}

      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[8px] leading-relaxed text-stone-400">
        以兴趣和真实参与为主，不排名。活动安全、低成本、可在家完成。
      </p>
    </div>
  );
}
