import React, { useState } from "react";
import { BookOpen, Loader2, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { formatShanghai } from "@/lib/timeCore";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { addPoints, bumpCompetency, useTutorState, POINT_RULES } from "./useTutorState";
import { dailyMindItems, tutorDayKey } from "@/lib/tutorV4";
import { VoiceTextarea } from "./VoiceInput";

// 教陪搭子「思辨」：爱与表达、人文素养、独立思考、全球议题。
// 不设标准答案，不排名；孩子自由表达，AI 只做温和、有边界的正向回应。

const CATEGORIES = ["全部", "爱与表达", "人文素养", "独立思考", "全球议题"];

function itemTone(cat) {
  return {
    爱与表达: "rose",
    人文素养: "amber",
    独立思考: "indigo",
    全球议题: "emerald",
  }[cat] || "stone";
}

export default function TutorMindPanel({ buddy, profile, tint }) {
  const { tutor, update } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const accent = tint?.[2] || "#356456";
  const [category, setCategory] = useState("全部");
  const [quizAnswers, setQuizAnswers] = useState({});
  const [texts, setTexts] = useState({});
  const [responses, setResponses] = useState({});
  const [sendingId, setSendingId] = useState("");

  const doneMap = tutor.mind?.done || {};
  const dateKey = tutorDayKey();
  const visible = dailyMindItems(dateKey).filter((item) => category === "全部" || item.cat === category);
  const doneKey = (item) => `${dateKey}::${item.id}`;
  const todayDone = visible.filter((item) => doneMap[doneKey(item)]).length;

  const award = (item, extra = {}) => {
    let next = addPoints(tutor, POINT_RULES.mind, `完成思辨：${item.title}`);
    next = bumpCompetency(next, item.dim);
    next = {
      ...next,
      mind: {
        ...next.mind,
        done: { ...(next.mind?.done || {}), [doneKey(item)]: true },
        entries: extra.entry
          ? [extra.entry, ...(next.mind?.entries || [])].slice(0, 60)
          : (next.mind?.entries || []),
      },
    };
    update(next);
  };

  const completeRead = (item) => {
    if (doneMap[doneKey(item)]) return;
    if (String(texts[item.id] || "").trim()) {
      submitHeart(item);
      return;
    }
    award(item);
    toast.success(`+${POINT_RULES.mind} 积分，已沉淀进胜任力图谱`);
  };

  const answerQuiz = (item, optionIndex) => {
    if (doneMap[doneKey(item)] || quizAnswers[item.id] !== undefined) return;
    setQuizAnswers((current) => ({ ...current, [item.id]: optionIndex }));
    award(item);
    toast.success(optionIndex === item.quiz.answer ? `答对了，+${POINT_RULES.mind} 积分` : `学到了，+${POINT_RULES.mind} 积分`);
  };

  const submitHeart = async (item) => {
    const text = String(texts[item.id] || "").trim();
    if (!text) {
      toast.info("先写一点点吧，哪怕一句话");
      return;
    }
    if (sendingId) return;
    setSendingId(item.id);
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/heart`, {
        method: "POST",
        body: { grade, message: item.kind === "opinion" ? `我在想「${item.title}」：${text}` : text },
      });
      const response = data.response || {};
      setResponses((current) => ({ ...current, [item.id]: response }));
      const crisis = response.safety?.level === "crisis";
      const entry = {
        id: `mind_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        itemId: item.id,
        kind: item.kind,
        text: text.slice(0, 600),
        reply: String(response.reply || "").slice(0, 600),
        safety: response.safety?.level || "normal",
      };
      if (crisis) {
        let next = {
          ...tutor,
          mind: {
            ...tutor.mind,
            entries: [entry, ...(tutor.mind?.entries || [])].slice(0, 60),
          },
        };
        update(next);
        toast.info("这段话很重要，先看看下面的安全提示");
        return;
      }
      if (doneMap[doneKey(item)]) {
        update({
          ...tutor,
          mind: { ...tutor.mind, entries: [entry, ...(tutor.mind?.entries || [])].slice(0, 60) },
        });
      } else {
        award(item, { entry });
        toast.success(`+${POINT_RULES.mind} 积分，谢谢你愿意说出来`);
      }
      setTexts((current) => ({ ...current, [item.id]: "" }));
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "树洞暂时没有回应，请稍后再试");
    } finally {
      setSendingId("");
    }
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Sparkles} extra={<Badge tone="rose">不评判 · 不排名</Badge>}>人文思辨 · 爱与表达</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">每天换一批，主题不变。没有标准答案；树洞写什么都可以。</p>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <Badge>{dateKey}</Badge>
          <span className="text-[8px] text-stone-400">今日 {visible.length} 个 · 已完成 {todayDone} 个 · 累计表达 {Object.keys(doneMap).length} 次</span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`rounded-full border px-2.5 py-1 text-[9px] font-medium ${category === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`}
              style={category === item ? { backgroundColor: accent } : undefined}
            >
              {item}
            </button>
          ))}
        </div>
      </PanelCard>

      {visible.map((item) => {
        const done = doneMap[doneKey(item)];
        const response = responses[item.id];
        const quizAnswer = quizAnswers[item.id];
        return (
          <PanelCard key={item.id}>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={itemTone(item.cat)}>{item.cat}</Badge>
              {done && <Badge tone="emerald">已沉淀 ✓</Badge>}
            </div>
            <div className="mt-1 text-[12px] font-semibold text-stone-800">{item.title}</div>
            <p className="mt-0.5 text-[10px] leading-5 text-stone-600">{item.desc}</p>

            {item.kind === "quiz" && (
              <div className="mt-2 space-y-1.5">
                <p className="text-[10px] font-medium text-stone-700">{item.quiz.question}</p>
                {item.quiz.options.map((option, index) => {
                  const answered = quizAnswer !== undefined;
                  const isCorrect = index === item.quiz.answer;
                  const isPicked = quizAnswer === index;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => answerQuiz(item, index)}
                      disabled={answered}
                      className={`block w-full rounded-xl border px-2.5 py-2 text-left text-[10px] transition-colors ${
                        answered && isCorrect
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : answered && isPicked
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-stone-200 bg-white text-stone-600"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
                {quizAnswer !== undefined && (
                  <p className="rounded-xl bg-[#f7f9fd] px-2.5 py-2 text-[9px] leading-5 text-stone-600">
                    {quizAnswer === item.quiz.answer ? "答对啦 · " : "学到了 · "}{item.quiz.explain}
                  </p>
                )}
              </div>
            )}

            {(item.kind === "read" || item.kind === "opinion") && (
              <div className="mt-2">
                {!done && (
                  <VoiceTextarea
                    value={texts[item.id] || ""}
                    onChange={(value) => setTexts((current) => ({ ...current, [item.id]: value.slice(0, 600) }))}
                    rows={3}
                    maxLength={600}
                    placeholder={item.kind === "opinion" ? item.prompt : "读完后，用一句话写下你的想法（可选）"}
                    inputClassName="text-[10px] leading-5"
                    voiceSize="xs"
                  />
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {item.kind === "read" && !done && (
                    <button type="button" onClick={() => completeRead(item)} className="rounded-full bg-[#384877] px-2.5 py-1 text-[9px] font-medium text-white">
                      我读完并想过了 +{POINT_RULES.mind}
                    </button>
                  )}
                  {item.kind === "opinion" && !done && (
                    <button type="button" onClick={() => submitHeart(item)} disabled={sendingId === item.id} className="inline-flex items-center gap-1 rounded-full bg-[#384877] px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50">
                      {sendingId === item.id ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Send className="h-2.5 w-2.5" />}
                      {sendingId === item.id ? "小琢在想…" : "说出我的观点 +小琢回应"}
                    </button>
                  )}
                  {item.kind === "opinion" && done && (
                    <span className="text-[9px] text-emerald-700">已表达 ✓</span>
                  )}
                </div>
                {done && item.doneText && <p className="mt-1 rounded-xl bg-[#eef5f1] px-2.5 py-2 text-[9px] leading-5 text-[#356456]">{item.doneText}</p>}
              </div>
            )}

            {item.kind === "hole" && (
              <div className="mt-2">
                <div className="flex flex-wrap gap-1">
                  {(item.prompts || []).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setTexts((current) => ({ ...current, [item.id]: prompt }))}
                      className="rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <VoiceTextarea
                  value={texts[item.id] || ""}
                  onChange={(value) => setTexts((current) => ({ ...current, [item.id]: value.slice(0, 600) }))}
                  rows={4}
                  maxLength={600}
                  placeholder="在这里写什么都可以…没有对错，不会被评判。"
                  className="mt-2"
                  inputClassName="border-[#f0dfe7] bg-[#fbf5f8] text-[10px] leading-5"
                  voiceSize="xs"
                />
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-[8px] text-stone-400">只保存在这颗搭子的档案里；紧急情况请先找身边的大人。</span>
                  <button type="button" onClick={() => submitHeart(item)} disabled={sendingId === item.id} className="inline-flex items-center gap-1 rounded-full bg-[#c98aa2] px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50">
                    {sendingId === item.id ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Send className="h-2.5 w-2.5" />}
                    {sendingId === item.id ? "小琢在想…" : "装进树洞 💌"}
                  </button>
                </div>
                {done && <span className="mt-1 inline-block text-[8px] text-emerald-700">已经表达过了，想说还可以继续说。</span>}
              </div>
            )}

            {response && (
              <div className="mt-2 rounded-xl border border-[#f0dfe7] bg-[#fbf5f8] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[8px] tracking-widest text-[#a05a76]">
                  <Sparkles className="h-2.5 w-2.5" /> 小琢的回应 {response.safety?.level === "crisis" ? "· 安全优先" : ""}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[10px] leading-5 text-stone-700">{response.reply}</p>
                {response.follow_up && <p className="mt-1 text-[9px] leading-4 text-stone-500">想继续聊：{response.follow_up}</p>}
                {response.safety?.note && <p className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-[9px] leading-5 text-rose-700">{response.safety.note}</p>}
              </div>
            )}
          </PanelCard>
        );
      })}

      {(tutor.mind?.entries || []).length > 0 && (
        <PanelCard>
          <SectionTitle icon={BookOpen} extra={<span className="text-[8px] text-stone-400">最近 {Math.min(3, tutor.mind.entries.length)} 条</span>}>最近的表达</SectionTitle>
          <div className="mt-1.5 space-y-1.5">
            {tutor.mind.entries.slice(0, 3).map((entry) => (
              <div key={entry.id} className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
                <div className="flex items-center justify-between gap-2 text-[8px] text-stone-400">
                  <span>{entry.kind === "hole" ? "心灵树洞" : "我的观点"} · {formatShanghai(entry.at, "MM-dd HH:mm")}</span>
                  {entry.safety === "crisis" && <Badge tone="rose">安全优先</Badge>}
                </div>
                <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{entry.text}</p>
                {entry.reply && <p className="mt-1 border-l-2 border-[#f0dfe7] pl-2 text-[9px] leading-5 text-stone-500">小琢：{entry.reply}</p>}
              </div>
            ))}
          </div>
        </PanelCard>
      )}

      <p className="rounded-xl bg-stone-50 px-3 py-2 text-[8px] leading-relaxed text-stone-400">
        思辨活动不设标准答案，不比较孩子之间的对错。AI 只做温和回应；如果孩子提到被伤害、持续低落或自伤风险，请优先联系现实中的家长、老师或专业支持。
      </p>
      <p className="text-[8px] text-stone-300"><BookOpen className="mr-1 inline h-2.5 w-2.5" />内容参考人文、艺术、哲学与全球议题的公开常识，作家庭讨论使用。</p>
    </div>
  );
}
