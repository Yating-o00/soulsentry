// 心理搭子「今日」里的陪伴对话入口：
// 先用选择式问答确认有没有具体想解决的问题，再带着问题和方向进入搭子人格对话。
import React, { useState } from "react";
import { Check, MessageCircle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";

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
  // 隐私模式：选择过程只留在当前页面内存，不自动写入心理档案；
  // 用户点聊天区的「保存这次对话」时，对话内容才会落库。
  const persist = () => {};
  const [stage, setStage] = useState("start");
  const [categoryKey, setCategoryKey] = useState("");
  const [topic, setTopic] = useState("");
  const [problem, setProblem] = useState("");
  const [customText, setCustomText] = useState("");
  const [sent, setSent] = useState(false);
  const accent = tint?.[2] || "#5b4868";

  const category = CATEGORIES[categoryKey] || null;
  const categoryLabel = category?.label || (categoryKey === "custom" ? "我自己说" : "");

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
      markSent(`我最近${problem}。想和你聊聊，这算是正常的自我保护，还是已经有点过度警觉了？`, { stage: "ready" });
      return;
    }
    const prompt = categoryKey === "custom"
      ? `我想聊一件自己的事：${problem || customText}`
      : `想和你聊聊${categoryLabel}的事。最近在「${topic}」这块，${problem}。`;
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
        <p className="text-[10px] leading-4 text-stone-700">更接近哪一类？</p>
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
        <button type="button" onClick={sendProblem} className="mt-2 inline-flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-full py-1.5 text-[9px] font-medium text-white" style={{ backgroundColor: accent }}>
          <MessageCircle className="h-3 w-3 shrink-0" /> 和搭子聊聊
        </button>
      </div>
    );
  }

  if (stage === "idle") {
    return wrap(
      <div className="mt-2">
        <p className="text-[10px] leading-4 text-stone-700">今天想聊点什么？</p>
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
    </div>
  );
}
