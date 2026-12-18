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
    {
      category: "双语练习",
      title: "在面包店点早餐：英文对话练习",
      why: "把学过的句子放进真实场景，孩子才敢开口。",
      activity: "家长当店员，孩子当顾客，照着下面的对话完成一次点单；熟练后交换角色。",
      example: "店员：Good morning! What would you like?\n孩子：I'd like a sandwich and a glass of milk, please.\n店员：Sure. Anything else?\n孩子：No, thanks. How much is it?\n店员：It's twelve yuan.\n孩子：Here you are.",
      parent_tip: "先完整演一遍，再交换角色；发音不准不打断。",
      minutes: 10,
    },
    {
      category: "编程辅导",
      title: "猜数字：把比较变成程序",
      why: "顺序、条件和循环，都藏在这个小游戏里。",
      activity: "家长心里想一个 1-10 的数，孩子用「猜—比较—缩小范围」找出它，再写成伪代码或 Scratch 积木。",
      example: "目标数：7（家长先保密）\n第 1 次猜 5 → 小了，范围变成 6-10\n第 2 次猜 8 → 大了，范围变成 6-7\n第 3 次猜 7 → 猜中！\n伪代码：\n重复执行直到猜中：\n  如果 猜的数 < 答案 → 说「再大一点」\n  如果 猜的数 > 答案 → 说「再小一点」",
      parent_tip: "先玩再写；问孩子「哪一步在重复」。",
      minutes: 15,
    },
    {
      category: "编程思维",
      title: "给「整理书包」写一段顺序程序",
      why: "编程首先是顺序、条件和重复，生活步骤就是最好的例子。",
      activity: "让孩子把整理书包写成 5 个步骤，再找出哪一步需要重复、哪两步不能换。",
      example: "1. 打开书包\n2. 拿出今天的作业本\n3. 按课表装入明天要用的书\n4. 放入铅笔盒\n5. 拉上拉链\n哪一步在重复？→ 第 3 步，对每本书重复一次。",
      parent_tip: "问「哪一步可以重复」「哪两步不能换」。",
      minutes: 10,
    },
    {
      category: "阅读拓展",
      title: "读《龟兔赛跑》，换一个角色讲结局",
      why: "换视角复述，能同时练习阅读理解和表达。",
      activity: "读完后用兔子的视角重讲一遍，再改一个结局：如果乌龟在终点前停下来等兔子，会怎样？",
      example: "兔子视角：我不是输给乌龟，是输给了「反正来得及」的念头。\n新结局：乌龟在终点前停下来，等兔子一起冲线。\n追问：它们最后都赢了什么？",
      parent_tip: "把孩子的原话记下来，只追问「为什么」。",
      minutes: 15,
    },
    {
      category: "亲子互动",
      title: "今晚的「三问一夸」",
      why: "具体的提问和具体的肯定，比「今天怎么样」更能打开孩子。",
      activity: "睡前问三个具体问题，再就一件真实的小事夸孩子，只描述看到的行为。",
      example: "问：今天哪件事让你笑了？\n问：哪道题你一开始不会，后来会了？\n问：明天最想先做哪件事？\n夸：你今天自己把书包收好了，这叫「负责」。",
      parent_tip: "夸具体行为，不说「你真棒」；孩子回答时先听完。",
      minutes: 10,
    },
    {
      category: "AI互动",
      title: "向 AI 提一个能被验证的问题",
      why: "学会提问和验证，比记住答案更重要。",
      activity: "孩子先猜答案，再让 AI 回答，最后一起查一个可靠资料，看谁猜得更接近。",
      example: "孩子问：为什么天空是蓝色的，而日落是红色的？\n先猜：可能是太阳的颜色变了？\n查证：瑞利散射——蓝光波长短，更容易被空气分子散射。\n再问：为什么海水看起来也是蓝色的？",
      parent_tip: "AI 的回答只当线索，最后一起查一个可信来源。",
      minutes: 10,
    },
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

const categoryKey = (value) => String(value || "").replace(/\s+/g, "");

function exampleLabel(card) {
  const category = categoryKey(card.category);
  if (category === "双语练习") return "对话示例";
  if (/编程/.test(category)) return "代码 / 步骤案例";
  if (category === "AI互动") return "提问示例";
  if (category === "阅读拓展") return "共读示例";
  if (/亲子|感知爱/.test(category)) return "对话话术";
  return "具体示例";
}

export default function TutorGrowthPanel({ buddy, profile, tint }) {
  const { tutor, update, loaded } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const accent = tint?.[2] || "#356456";
  const dateKey = tutorDayKey();
  const cachedToday = tutor.growth_daily?.[dateKey];
  // 旧缓存没有具体案例；发现时自动换一组，让升级当天就能看到对话/代码样例。
  const hasCache = Boolean(cachedToday?.cards?.length && cachedToday.cards.some((card) => card?.example));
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
    if (cachedToday?.cards?.length && cachedToday.cards.some((card) => card?.example)) setExplore(cachedToday);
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
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">自然、阅读、双语、编程、AI、亲子互动。每张卡片都附带可以直接照着做的对话、代码或步骤案例；今天选一张做，完成就积累积分，累计完成 {growthCount} 次。</p>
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
                  <Badge tone={CATEGORY_TONE[categoryKey(card.category)] || "stone"}>{card.category}</Badge>
                  <span className="text-[8px] text-stone-400">{card.minutes} 分钟</span>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-stone-800">{card.title}</div>
                <p className="mt-0.5 text-[9px] leading-4 text-stone-500">{card.why}</p>
                <p className="mt-1 text-[9px] leading-5 text-stone-600">{card.activity}</p>
                {card.example && (
                  <div className="mt-1 rounded-lg border border-stone-100 bg-[#faf9f7] px-2 py-1.5">
                    <div className="text-[7px] tracking-widest text-stone-400">{exampleLabel(card)}</div>
                    <pre className="mt-0.5 whitespace-pre-wrap break-words font-sans text-[9px] leading-5 text-stone-600">{card.example}</pre>
                  </div>
                )}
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
