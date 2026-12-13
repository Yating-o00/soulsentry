// 心理搭子「今日」里的陪伴对话入口：
// 先用选择式问答确认有没有具体想解决的问题，再带着问题和方向进入搭子人格对话。
import React, { useState } from "react";
import { Check, Heart, MessageCircle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";
import { useBuddyState, todayKey } from "./shared";

const CATEGORIES = {
  work: {
    label: "工作事业",
    hint: "职场压力、创业困境、职业发展、成就感",
    topics: ["职场压力", "创业困境", "职业发展", "成就感"],
    problems: ["压力很大", "不知道怎么选", "想找回动力", "想理清下一步"],
  },
  relationship: {
    label: "情感关系",
    hint: "亲密关系、家庭关系、人际交往",
    topics: ["亲密关系", "家庭关系", "人际交往"],
    problems: ["不知道怎么开口", "总在重复同一种模式", "想设立边界", "想被听见"],
  },
  growth: {
    label: "个人成长",
    hint: "自我怀疑、自我价值、拖延、完美主义、避害能力",
    topics: ["自我怀疑", "自我价值", "拖延", "完美主义", "避害能力"],
    problems: ["总在拖延", "总觉得自己不够好", "想停止内耗", "想开始行动"],
  },
};

const DAILY_PROMPTS = ["今天过得怎么样", "最近有什么小变化", "随便聊聊"];
const AVOIDANCE_TOPIC = "避害能力";
const AVOIDANCE_PROBLEMS = [
  "总在预想最坏的结果",
  "容易把情绪当成事实",
  "遇到冲突就想躲开",
  "想学会分辨事实和情绪",
];

function problemsForTopic(categoryKey, topic) {
  if (topic === AVOIDANCE_TOPIC) return AVOIDANCE_PROBLEMS;
  return CATEGORIES[categoryKey]?.problems || ["想理清下一步", "不知道怎么办", "只是想被听见"];
}

function Chip({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[9px] transition-colors",
        active ? "border-transparent bg-[#5a4868] text-white" : "border-[#d9cde2] bg-white text-[#6b5a77] hover:bg-[#f7f2fa]"
      )}
    >
      {children}
    </button>
  );
}

export default function PsychologyCompanionCard({ buddy, tint, send, prefill, focusChat }) {
  const { state, patch } = useBuddyState(buddy.id);
  const today = todayKey();
  const saved = state?.psychology?.companion?.[today] || {};
  const [stage, setStage] = useState(saved.stage || "start");
  const [categoryKey, setCategoryKey] = useState(saved.categoryKey || "");
  const [topic, setTopic] = useState(saved.topic || "");
  const [problem, setProblem] = useState(saved.problem || "");
  const [customText, setCustomText] = useState(saved.customText || "");
  const [sent, setSent] = useState(Boolean(saved.sent));
  const accent = tint?.[2] || "#5b4868";

  const category = CATEGORIES[categoryKey] || null;
  const categoryLabel = category?.label || (categoryKey === "custom" ? "我自己说" : "");

  const persist = (next = {}) => {
    const entry = {
      stage,
      categoryKey,
      topic,
      problem,
      customText,
      sent,
      ...next,
      at: new Date().toISOString(),
    };
    patch({ psychology: { companion: { [today]: entry } } });
  };

  const reset = () => {
    setStage("start");
    setCategoryKey("");
    setTopic("");
    setProblem("");
    setCustomText("");
    setSent(false);
    persist({ stage: "start", categoryKey: "", topic: "", problem: "", customText: "", sent: false });
  };

  const chooseCategory = (key) => {
    setCategoryKey(key);
    setTopic("");
    setProblem("");
    setStage("category");
    persist({ stage: "category", categoryKey: key, topic: "", problem: "" });
  };

  const chooseTopic = (value) => {
    setTopic(value);
    setCustomText("");
    setStage("detail");
    persist({ stage: "detail", topic: value, customText: "" });
  };

  const submitProblem = (value) => {
    const text = String(value || "").trim().slice(0, 200);
    if (!text) return;
    setProblem(text);
    setStage("ready");
    persist({ stage: "ready", problem: text });
  };

  const startCustom = () => {
    setCategoryKey("custom");
    setTopic("");
    setProblem("");
    setCustomText("");
    setStage("detail");
    persist({ stage: "detail", categoryKey: "custom", topic: "", problem: "" });
  };

  const markSent = (prompt, extra = {}) => {
    setSent(true);
    persist({ sent: true, ...extra });
    if (send) {
      send(prompt);
      window.setTimeout(() => focusChat?.(), 120);
    } else {
      prefill?.(prompt);
      focusChat?.();
    }
  };

  const sendProblem = () => {
    if (topic === AVOIDANCE_TOPIC) {
      const prompt = `我想聊聊个人成长里的「避害能力」，具体是「${problem}」。请从心理学专业角度，用平易近人的方式分四部分回应：
1. 先接住我的感受，再解释避害能力是什么：它和威胁探测、自我保护、回避、安全行为有什么关系；
2. 帮我分清这件事里哪些是可核对的事实，哪些是我的情绪、解释或预判，最好让我各写一句；
3. 说明避害能力在什么情况下是正常的、有保护作用的，在什么情况下会变成过度警觉、回避或内耗，给我几个可以自我判断的信号；
4. 给我一个今天能做的处理步骤，比如事实核对、身体稳定、分级接近或设立边界。不要一次给很多建议；如果信息不足，先问我一个最关键的问题。`;
      markSent(prompt, { stage: "ready" });
      return;
    }
    const subject = categoryKey === "custom"
      ? `我想聊一件自己的事：${problem || customText}`
      : `我想聊聊「${categoryLabel}${topic ? ` · ${topic}` : ""}」里的「${problem}」`;
    const prompt = `${subject}。请先接住我的感受，再围绕这件具体的事帮我看看：我最想解决的那一个点是什么；如果已经足够清楚，就给我一个今天能做的小步骤，不要一次给很多建议。如果需要更多信息，先问我一个最关键的问题。`;
    markSent(prompt, { stage: "ready" });
  };

  const sendDaily = (value) => {
    const text = String(value || "").trim();
    const prompt = text || "今天没有问题，只是想和你聊聊今天的自己。";
    setCategoryKey("none");
    setTopic("");
    setProblem("");
    markSent(prompt, { stage: "idle", categoryKey: "none", topic: "", problem: "" });
  };

  const wrap = (children) => (
    <section className="rounded-2xl border border-[#e6dcec] bg-[#faf7fc] p-3">
      <div className="flex items-center gap-2">
        <Orb size={28} tint={tint} />
        <div className="min-w-0 flex-1">
          <div className="text-[8px] tracking-widest text-[#6b5a77]">陪伴对话</div>
          <div className="truncate text-[11px] font-medium text-stone-800">{buddy.name} · 今天想聊点什么</div>
        </div>
        {(stage !== "start" || sent) && (
          <button type="button" onClick={reset} aria-label="重新选择话题" className="rounded-full p-1 text-stone-400 hover:bg-white hover:text-[#6b5a77]">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {children}
    </section>
  );

  if (sent && stage !== "start") {
    const summary = categoryKey === "none"
      ? "今天先聊聊状态"
      : [categoryLabel, topic, problem].filter(Boolean).join(" · ");
    return wrap(
      <div className="mt-2 rounded-xl bg-white px-2.5 py-2">
        <div className="flex items-center gap-1.5 text-[9px] text-[#6b5a77]">
          <Check className="h-3 w-3" /> 已经带到对话里
        </div>
        <p className="mt-1 text-[10px] leading-4 text-stone-600">{summary || "今天先随便聊聊"}</p>
        <div className="mt-2 flex gap-1.5">
          <button type="button" onClick={() => focusChat?.()} className="rounded-full border border-[#d9cde2] bg-white px-2.5 py-1 text-[9px] text-[#6b5a77]">
            继续在对话里说
          </button>
          <button type="button" onClick={reset} className="rounded-full px-2 py-1 text-[9px] text-stone-400">
            换个话题
          </button>
        </div>
      </div>
    );
  }

  if (stage === "category" && category) {
    return wrap(
      <div className="mt-2">
        <p className="text-[10px] leading-4 text-stone-700">{category.hint}。现在更接近哪一类？</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {category.topics.map((item) => <Chip key={item} onClick={() => chooseTopic(item)}>{item}</Chip>)}
          <Chip onClick={() => chooseTopic("说不好，先聊聊")}>说不好，先聊聊</Chip>
        </div>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (customText.trim()) chooseTopic(customText.trim().slice(0, 40));
          }}
        >
          <input
            value={customText}
            onChange={(event) => setCustomText(event.target.value.slice(0, 40))}
            placeholder="也可以自己说一句…"
            className="min-h-[30px] min-w-0 flex-1 rounded-full border border-[#d9cde2] bg-white px-2.5 text-[10px] text-stone-700 outline-none focus:border-[#7b6488]"
          />
          <button type="submit" disabled={!customText.trim()} className="rounded-full bg-[#5a4868] px-2.5 text-[9px] text-white disabled:opacity-40">继续</button>
        </form>
      </div>
    );
  }

  if (stage === "detail") {
    const problems = problemsForTopic(categoryKey, topic);
    return wrap(
      <div className="mt-2">
        <p className="text-[10px] leading-4 text-stone-700">
          {categoryKey === "custom" ? "想聊的那件事是什么？" : "现在最想先解决的具体问题是什么？"}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {problems.map((item) => <Chip key={item} onClick={() => submitProblem(item)}>{item}</Chip>)}
        </div>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            submitProblem(customText);
          }}
        >
          <input
            value={customText}
            onChange={(event) => setCustomText(event.target.value.slice(0, 120))}
            placeholder="也可以自己写一句…"
            className="min-h-[30px] min-w-0 flex-1 rounded-full border border-[#d9cde2] bg-white px-2.5 text-[10px] text-stone-700 outline-none focus:border-[#7b6488]"
          />
          <button type="submit" disabled={!customText.trim()} className="rounded-full bg-[#5a4868] px-2.5 text-[9px] text-white disabled:opacity-40">确认</button>
        </form>
        <button type="button" onClick={() => { setStage("idle"); persist({ stage: "idle" }); }} className="mt-1 text-[9px] text-stone-400">
          今天没有问题，先随便聊聊
        </button>
      </div>
    );
  }

  if (stage === "ready") {
    return wrap(
      <div className="mt-2 rounded-xl bg-white px-2.5 py-2">
        <div className="text-[8px] tracking-widest text-stone-400">我听到的是</div>
        <p className="mt-0.5 text-[10px] leading-4 text-stone-700">
          {[categoryLabel || "我自己说", topic, problem].filter(Boolean).join(" · ")}
        </p>
        <button type="button" onClick={sendProblem} className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-[9px] font-medium text-white" style={{ backgroundColor: accent }}>
          <MessageCircle className="h-3 w-3" /> 和搭子聊聊
        </button>
      </div>
    );
  }

  if (stage === "idle") {
    return wrap(
      <div className="mt-2">
        <p className="text-[10px] leading-4 text-stone-700">今天没有问题也很好。想聊点什么都可以。</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {DAILY_PROMPTS.map((item) => <Chip key={item} onClick={() => { setCategoryKey("none"); sendDaily(item); }}>{item}</Chip>)}
        </div>
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (customText.trim()) { setCategoryKey("none"); sendDaily(customText); }
          }}
        >
          <input
            value={customText}
            onChange={(event) => setCustomText(event.target.value.slice(0, 120))}
            placeholder="随便说说…"
            className="min-h-[30px] min-w-0 flex-1 rounded-full border border-[#d9cde2] bg-white px-2.5 text-[10px] text-stone-700 outline-none focus:border-[#7b6488]"
          />
          <button type="submit" disabled={!customText.trim()} className="rounded-full bg-[#5a4868] px-2.5 text-[9px] text-white disabled:opacity-40">聊聊</button>
        </form>
      </div>
    );
  }

  return wrap(
    <div className="mt-2">
      <p className="text-[10px] leading-4 text-stone-700">今天有没有一件想一起解决的事？</p>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {Object.entries(CATEGORIES).map(([key, item]) => (
          <Chip key={key} onClick={() => chooseCategory(key)}>{item.label}</Chip>
        ))}
        <Chip onClick={startCustom}>我自己说</Chip>
        <Chip onClick={() => { setStage("idle"); persist({ stage: "idle" }); }}>今天没有</Chip>
      </div>
      <div className="mt-2 flex items-center gap-1 text-[8px] text-stone-400">
        <Heart className="h-3 w-3" /> 可以只选一个方向，也可以先不聊问题。
      </div>
    </div>
  );
}
