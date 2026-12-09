// 教陪搭子「互动」：按年级的课后拓展、自然、亲子、阅读、双语、编程与 AI。
import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Compass, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { addPoints, bumpCompetency, useTutorState, POINT_RULES } from "./useTutorState";
import { tutorDayKey } from "@/lib/tutorV4";

const PREVIEW = {
  theme: "今天从身边的一件小事开始",
  cards: [
    { category: "亲近自然", title: "找一片叶子的脉络", why: "观察细节会让孩子对世界保持好奇。", activity: "散步时捡一片叶子，回家用纸和铅笔拓印叶脉。", parent_tip: "问孩子：你看到了几种线条？", minutes: 15 },
    { category: "亲子互动", title: "今天谁来当小老师", why: "讲给别人听，是最快的学习方式。", activity: "让孩子挑一道今天学会的题，讲给家长听。", parent_tip: "家长只提问，不纠正，先听完。", minutes: 10 },
    { category: "阅读拓展", title: "读一个短故事，换一个结尾", why: "阅读和想象能拓展孩子看世界的角度。", activity: "读一个短故事，让孩子说说如果是自己会怎么结尾。", parent_tip: "把孩子的结尾记下来。", minutes: 15 },
    { category: "双语练习", title: "用英语说出三样今天看到的东西", why: "把语言放回生活，记忆更牢。", activity: "看到什么就说什么：tree、cloud、bus。", parent_tip: "不纠正发音，先鼓励开口。", minutes: 10 },
    { category: "编程思维", title: "把一件事拆成步骤", why: "编程首先是顺序和条件。", activity: "让孩子写出「刷牙」的 5 个步骤，再找出哪一步可以重复。", parent_tip: "问：如果少了一步会怎样？", minutes: 10 },
    { category: "AI 互动", title: "问 AI 一个好问题", why: "学会提问，比记住答案更重要。", activity: "让孩子想一个「为什么」，和家长一起查证。", parent_tip: "先猜答案，再查资料验证。", minutes: 10 },
    { category: "感知爱", title: "今天谁给过你一点善意？", why: "感知被爱和表达感谢，是重要的情感能力。", activity: "睡前说出今天被帮助或帮助别人的一件小事，画一个代表它的符号。", parent_tip: "家长也分享一件今天被孩子温暖到的小事。", minutes: 10 },
    { category: "编程辅导", title: "设计一个猜数字小游戏", why: "顺序、条件和循环，是编程思维的第一步。", activity: "用纸笔写出猜数字的步骤：先想一个数、猜、比较、再猜，直到猜中。", parent_tip: "问孩子：哪一步在重复？如果猜大了应该怎样？", minutes: 15 },
    { category: "自我学习", title: "给自己定一个 10 分钟的小目标", why: "自己定的目标，更容易主动完成。", activity: "让孩子选一件 10 分钟能完成的小事，自己计时，完成后打勾。", parent_tip: "不追加任务，让完成感停下来。", minutes: 10 },
    { category: "国际化视野", title: "世界另一边的孩子今天在做什么？", why: "看见不同的生活，会打开孩子的世界。", activity: "一起看地图，猜一猜另一个国家同龄孩子的一天，再查证一个事实。", parent_tip: "不比较好坏，只描述不同。", minutes: 15 },
    { category: "学科拓展", title: "把今天的知识用在一个生活问题上", why: "知识用起来，才会变成深度思维。", activity: "从今天的数学/语文/英语课里挑一个知识点，找一个生活中的例子讲给家长听。", parent_tip: "只问「这个知识在生活中哪里用得到」，不考背诵。", minutes: 15 },
  ],
  deep_questions: [
    { subject: "数学", question: "为什么 0 不能做除数？你能用分东西的例子解释吗？", hint: "先想「把 6 个苹果分给 0 个人」是什么意思。" },
    { subject: "语文", question: "同一个故事，如果换一个角色来讲，会有什么不同？", hint: "试着用配角或反派的视角复述。" },
    { subject: "科学", question: "叶子为什么大多是绿色的？如果没有太阳会怎样？", hint: "从阳光、水和植物需要什么开始想。" },
  ],
  challenge: "今天选一张卡片，完成后在本子里画一个符号，积累成自己的探索地图。",
  disclaimer: "拓展活动以兴趣和亲子互动为主，不替代学校课程。",
};

const CATEGORY_TONE = {
  亲近自然: "emerald", 亲子互动: "rose", 感知爱: "rose", 学科拓展: "stone", 阅读拓展: "indigo", 双语练习: "amber",
  国际视野: "indigo", 编程思维: "emerald", 编程辅导: "emerald", AI互动: "amber", 自我学习: "emerald",
};

export default function TutorGrowthPanel({ buddy, profile, tint }) {
  const { tutor, update, loaded } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const accent = tint?.[2] || "#356456";
  const dateKey = tutorDayKey();
  const cachedToday = tutor.growth_daily?.[dateKey];
  const hasCache = Boolean(cachedToday?.cards?.length);
  const [interest, setInterest] = useState("");
  const [explore, setExplore] = useState(hasCache ? cachedToday : PREVIEW);
  const [loading, setLoading] = useState(false);
  const autoLoadedRef = useRef("");
  const interactions = tutor.interactions || [];
  const doneKeys = new Set(interactions.map((entry) => entry.key).filter(Boolean));
  const growthCount = interactions.filter((entry) => entry.kind === "growth").length;

  const refresh = async (override, silent = false) => {
    const text = String(override || interest || "").trim();
    if (loading) return;
    setLoading(true);
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/explore`, {
        method: "POST",
        body: { grade, interest: text, date_key: dateKey },
      });
      setExplore(data.explore);
      setInterest(text);
      const daily = { ...(tutor.growth_daily || {}), [dateKey]: data.explore };
      const recentKeys = Object.keys(daily).sort().slice(-3);
      update({ ...tutor, growth_daily: Object.fromEntries(recentKeys.map((key) => [key, daily[key]])) });
    } catch (error) {
      if (!silent) toast.error(error?.data?.message || error?.message || "互动内容暂时没有准备好");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (cachedToday?.cards?.length) setExplore(cachedToday);
  }, [dateKey, cachedToday]);

  useEffect(() => {
    if (!loaded || hasCache || autoLoadedRef.current === dateKey) return;
    autoLoadedRef.current = dateKey;
    refresh("", true);
  }, [dateKey, hasCache, loaded]);

  const finishCard = (card) => {
    const key = `${dateKey}-${card.category}-${card.title}`;
    if (doneKeys.has(key)) return;
    let next = addPoints(tutor, POINT_RULES.interaction, `完成互动：${card.title}`);
    const dim = /自然|国际|编程|AI|学科/.test(String(card.category || "")) ? "issue"
      : /阅读|感知爱/.test(String(card.category || "")) ? "view"
        : /亲子|双语|互动/.test(String(card.category || "")) ? "interact" : "action";
    next = bumpCompetency(next, dim);
    update({
      ...next,
      interactions: [{
        id: `explore_${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        kind: "growth",
        key,
        date: dateKey,
        category: card.category,
        title: card.title,
      }, ...(next.interactions || [])].slice(0, 40),
    });
    toast.success(`+${POINT_RULES.interaction} 积分，探索完成`);
  };

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Compass} extra={<Badge tone="emerald">{dateKey} · 每天换一批</Badge>}>互动拓展</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">自然、阅读、双语、编程、AI、亲子互动。今天选一张做，完成就积累积分；累计完成 {growthCount} 次。</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {["自然", "阅读", "双语", "编程", "AI", "亲子互动", "感知爱", "国际视野"].map((item) => (
            <button key={item} type="button" onClick={() => { setInterest(item); refresh(item); }} disabled={loading} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 disabled:opacity-40">{item}</button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input value={interest} onChange={(event) => setInterest(event.target.value.slice(0, 80))} placeholder="孩子最近对什么感兴趣？" className="min-w-0 flex-1 rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] outline-none focus:border-[#356456]" />
          <button type="button" onClick={() => refresh()} disabled={loading} className="inline-flex shrink-0 items-center gap-1 rounded-xl px-3 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            {loading ? "换一组…" : "换一组"}
          </button>
        </div>
      </PanelCard>

      <PanelCard>
        <div className="flex flex-wrap items-center gap-1.5"><Badge tone="indigo">{grade}</Badge><span className="text-[11px] font-semibold text-stone-800">{explore.theme}</span></div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(explore.cards || []).map((card) => {
            const key = `${dateKey}-${card.category}-${card.title}`;
            const finished = doneKeys.has(key);
            return (
              <div key={key} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  <Badge tone={CATEGORY_TONE[card.category] || "stone"}>{card.category}</Badge>
                  <span className="text-[8px] text-stone-400">{card.minutes} 分钟</span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-800">{card.title}</div>
                <p className="mt-0.5 text-[9px] leading-4 text-stone-500">{card.why}</p>
                <p className="mt-1 text-[9px] leading-5 text-stone-600">{card.activity}</p>
                {card.parent_tip && <p className="mt-1 rounded-lg bg-[#faf9f7] px-2 py-1 text-[8px] leading-4 text-stone-500">家长提示：{card.parent_tip}</p>}
                <button type="button" onClick={() => finishCard(card)} disabled={finished} className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] ${finished ? "bg-emerald-50 text-emerald-700" : "border border-stone-200 text-stone-500"}`}>
                  {finished ? <CheckCircle2 className="h-2.5 w-2.5" /> : <Sparkles className="h-2.5 w-2.5" />}
                  {finished ? "已完成" : `完成 +${POINT_RULES.interaction}`}
                </button>
              </div>
            );
          })}
        </div>
        {(explore.deep_questions || []).length > 0 && (
          <div className="mt-2 rounded-xl border border-[#dbe4f3] bg-[#f7f9fd] px-2.5 py-2">
            <div className="text-[8px] tracking-widest text-[#4d6180]">学科深度小问题</div>
            <div className="mt-1 space-y-1">
              {explore.deep_questions.map((item, index) => (
                <div key={`${item.subject}-${index}`} className="rounded-lg bg-white px-2 py-1.5">
                  <div className="flex items-center gap-1"><Badge tone="indigo">{item.subject}</Badge><span className="text-[9px] font-medium text-stone-700">{item.question}</span></div>
                  {item.hint && <p className="mt-0.5 text-[8px] leading-4 text-stone-400">提示：{item.hint}</p>}
                </div>
              ))}
            </div>
          </div>
        )}
        {explore.challenge && <p className="mt-2 rounded-xl bg-[#eef5f1] px-3 py-2 text-[9px] leading-5 text-[#356456]">今日小挑战：{explore.challenge}</p>}
        <p className="mt-1 text-[8px] leading-4 text-stone-400">{explore.disclaimer}</p>
      </PanelCard>
    </div>
  );
}
