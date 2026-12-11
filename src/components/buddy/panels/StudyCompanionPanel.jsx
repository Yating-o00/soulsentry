// 学习搭子「今日」：共同目标 + 搭子同修 + 自由记录 + 成长对照。
// 搭子不是监工，而是和用户共享同一个目标的同行者。
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight, Award, BookOpen, CalendarPlus, Camera, Check, Flame,
  Footprints, Image as ImageIcon, Leaf, Loader2, MessageSquare, Mic, NotebookPen,
  Pencil, Sparkles, Target, Users2, X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";
import { personaName } from "@/lib/buddies";
import { useCheckins, useCreateCheckin, uploadCheckinPhoto } from "@/components/checkins/useCheckins";
import { useBuddyState, todayKey, weekDays } from "./shared";
import { VoiceTextarea } from "./VoiceInput";

const QUALITIES = ["完成了", "做得不错", "有突破"];
const MODES = [
  { key: "一句话", icon: MessageSquare, placeholder: "一句话记下今天做到的事…" },
  { key: "语音", icon: Mic, placeholder: "点麦克风说，或直接输入今天的学习…" },
  { key: "拍照", icon: Camera, placeholder: "补一句这张照片里的学习成果（可选）…" },
  { key: "讲题", icon: BookOpen, placeholder: "把这道题讲给搭子听：你先看到了什么？" },
  { key: "自定义", icon: Pencil, placeholder: "写下今天任何值得留下的学习片段…" },
  { key: "补卡", icon: CalendarPlus, placeholder: "补记那天的学习，不会算作今天的打卡…" },
  { key: "复盘", icon: NotebookPen, placeholder: "" },
  { key: "下一个计划", icon: Target, placeholder: "" },
];
const SCENARIOS = [
  { label: "我学完了", prompt: "我今天把「{task}」学完了，想和你聊聊今天最难的点和收获。" },
  { label: "我有错题", prompt: "我有几道错题，帮我分析一下错因和卡点，不要直接给我答案。" },
  { label: "有点焦虑", prompt: "我今天有点焦虑，怕自己坚持不下去。先陪我理一理，再给我一个最小的一步。" },
  { label: "讲给你听", prompt: "我来给你讲讲今天学的内容：" },
];

function clampText(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function normalizeGoal(raw, base) {
  const source = raw && typeof raw === "object" ? raw : {};
  const title = clampText(source.title, 40) || base.title;
  return {
    title,
    category: clampText(source.category, 16) || base.category || "我的学习",
    why: clampText(source.why, 120) || base.why || "因为这是我想留给自己的变化。",
    task: clampText(source.task, 80) || base.task || "今天完成一小步",
    target: Math.max(1, Math.min(99, Math.round(Number(source.target) || base.target || 1))),
    unit: clampText(source.unit, 8) || base.unit || "次",
    exploration: clampText(source.exploration, 120) || base.exploration || `从一个和「${title}」有关、但没试过的小方向开始`,
    updated_at: source.updated_at || base.updated_at || null,
  };
}

function resolveGoal(state, profile) {
  const answers = profile?.answers && typeof profile.answers === "object" ? profile.answers : {};
  const planTitle = String(profile?.plan_title || "");
  const titleFromPlan = planTitle.split("·")[0].trim();
  const base = {
    title: clampText(answers.goal, 40) || titleFromPlan || "我的学习目标",
    category: clampText(answers.category, 16) || "",
    why: clampText(answers.why, 120) || "因为这是我想留给自己的变化。",
    task: clampText(answers.task, 80) || "今天完成一小步",
    target: 1,
    unit: "次",
    exploration: "",
  };
  if (!base.category) {
    const focus = focusOf(base);
    base.category = focus === "exam" ? "考试"
      : focus === "fitness" ? "健康"
        : focus === "reading" ? "阅读"
          : focus === "coding" ? "技能"
            : focus === "language" ? "语言"
              : focus === "skill" ? "兴趣" : "我的学习";
  }
  base.exploration = `从一个和「${base.title}」有关、但没试过的小方向开始`;
  return normalizeGoal(state?.study_goal, base);
}

function dayOrdinal(dateKey) {
  const parsed = Date.parse(`${String(dateKey || "")}T00:00:00Z`);
  return Number.isFinite(parsed) ? Math.floor(parsed / 86400000) : Math.floor(Date.now() / 86400000);
}

const FOCUS_TEMPLATES = {
  exam: [
    { note: "我先做了一组小题，把不确定的题标出来，最后统一复盘。先做完再回头，比边做边怀疑更省力。", question: "今天你最有把握的一题，是怎么判断出来的？" },
    { note: "我把今天的知识点合上书讲了一遍，卡住的地方就是还没真正掌握的地方。", question: "如果现在讲给一个同学听，你会先从哪一步讲起？" },
  ],
  fitness: [
    { note: "我先做了热身，再完成一组基础动作，最后拉伸。今天不追强度，只确认动作稳不稳。", question: "今天身体给你的信号是什么？" },
    { note: "我把今天的动作放慢做了一遍，发现稳定比数量更难。", question: "哪个动作最需要你慢下来？" },
  ],
  reading: [
    { note: "我读了 10 页，记下一句最有触动的话，再问自己它和今天的生活有什么关系。", question: "如果只留一句话给明天的自己，你会写哪句？" },
    { note: "我读到一半停下来，用自己的话复述了一遍。能讲出来的部分，才是真的读进去了。", question: "今天读到的内容，哪一点最想讲给别人听？" },
  ],
  coding: [
    { note: "我写了一个最小可运行版本，再补了一个边界条件。最卡的不是逻辑，是给变量起名字。", question: "今天卡住的那一步，能不能拆成输入、处理和输出？" },
    { note: "我先把问题拆成三步，只让第一步跑通，没有急着写完整程序。", question: "今天哪一步可以先用最小版本验证？" },
  ],
  language: [
    { note: "我先听了一遍，再跟读三句，最后用自己的话复述。发音不准也先说完。", question: "今天想练的那句话，在什么场景里会用到？" },
    { note: "我把今天学的句子写进了一个小对话，发现会用比会背更重要。", question: "你能用今天的内容编一句自己的话吗？" },
  ],
  skill: [
    { note: "我先看了一遍示范，再照着做一次，最后停在一个不完美但完成的小作品上。", question: "如果明天只改进一个细节，你会选哪里？" },
    { note: "我把练习分成观察、模仿、独立做三步，今天只完成了前两步。", question: "今天哪一步最像在进步，哪一步只是看起来忙？" },
  ],
  general: [
    { note: "我把今天的小事做了一遍，记下最卡的一步，没有追求一次做好。", question: "今天哪一步最难开始？" },
    { note: "我先设了一个 10 分钟计时器，时间到了就停下来记录。", question: "如果只做 5 分钟，你会先做哪一步？" },
  ],
};

function focusOf(goal) {
  const text = `${goal.title} ${goal.category} ${goal.task}`;
  if (/考研|高考|考公|雅思|托福|教资|考试|四六级|证书|法考|CPA/i.test(text)) return "exam";
  if (/减肥|减脂|健身|运动|跑步|瑜伽|俯卧撑|锻炼/.test(text)) return "fitness";
  if (/读|书/.test(text)) return "reading";
  if (/编程|代码|开发|算法|程序|编程/.test(text)) return "coding";
  if (/英语|日语|口语|语言|单词|听力/.test(text)) return "language";
  if (/写作|画画|摄影|乐器|钢琴|吉他|技能|设计/.test(text)) return "skill";
  return "general";
}

function buddyStudyFor(goal, persona, dateKey) {
  const templates = FOCUS_TEMPLATES[focusOf(goal)] || FOCUS_TEMPLATES.general;
  const picked = templates[dayOrdinal(dateKey) % templates.length];
  const tone = persona === "strict" ? "我按计划先做了一遍：" : persona === "buddy" ? "我今天也冲了一次：" : "我今天慢慢试了一次：";
  return {
    note: `${tone}${picked.note} 今天我给自己定的那一小步是「${goal.task}」。`,
    question: picked.question,
  };
}

function companionMessage({ progress, target, assisted, recordsCount, goal }) {
  if (progress >= target) return "你按自己的约定走到了这里。接下来不加码，我们可以一起向外看一步，也可以停在一个刚刚好的地方。";
  if (assisted) return `我已经把开始削小：先只做「${goal.task}」的第一次尝试。做完可以停，不用补谁的进度。`;
  if (recordsCount === 0) return "慢一点不是退步。你可以只告诉我哪里难，我会把开始变小，陪你走第一步。";
  return `你已经留下 ${recordsCount} 条真实记录。剩下的不催；需要时，我拉你一把。`;
}

function buddyReplyFor({ mode, quality, goal, makeup }) {
  if (makeup) return "补记不是补作业，是把那天的努力找回来。谢谢你愿意回来。";
  if (mode === "讲题") return "你讲得很清楚。我听懂了你卡住的那一步，也发现你其实已经会了一半。";
  if (quality === "有突破") return "这个突破是你自己走出来的。我也记下你的方法，明天我们可以少绕一点路。";
  if (quality === "做得不错") return "你不仅完成了，还知道好在哪里。我把这次方法记进自己的练习。";
  return `我也完成了同一件练习。我们都不用证明自己，今天留下「${goal.task}」这一点，就很好。`;
}

function buddyReviewText({ feedback, checkinText, assisted, goal }) {
  if (feedback?.helpBuddy) return `你提醒我：「${feedback.helpBuddy}」。我把这条建议记进了自己的练习，明天先试一次再告诉你结果。`;
  if (feedback?.review) return `你写到：「${feedback.review.slice(0, 80)}」。我重新看了一遍自己的练习：分享不只是把方法告诉你，也要接住你的发现。`;
  if (checkinText) return "你在打卡里留下了真实行动。我学到先看见你做到了什么，再决定要不要给建议；你的完成不需要由我来打分。";
  if (assisted) return "今天你把困难告诉了我。我学到帮助不是替你完成，而是把第一步削小，让你仍然亲手走过去。";
  return `我完成了一次「${goal.task}」的同修，也发现「知道方法」和「真正做一遍」并不相同。明天我会继续练习。`;
}

function buddyTomorrowText({ feedback, goal }) {
  if (feedback?.helpBuddy) return `先试用你的建议：「${feedback.helpBuddy}」，再把它带进「${goal.task}」的下一次练习。`;
  if (feedback?.tomorrow) return `我会再练一次「${goal.task}」，也会记得回应你的计划：「${feedback.tomorrow.slice(0, 80)}」。`;
  return `再练一次「${goal.task}」，重点记录最卡的一步；如果你愿意，明天再来交换发现。`;
}

function buddyHelpText({ feedback, checkinText, assisted, progress, goal }) {
  if (assisted || /难|卡|慢|不会|吃力/.test(`${feedback?.review || ""}${checkinText || ""}`)) {
    return `针对你提到的卡点，先把「${goal.task}」改成一次 5 分钟试做：只完成第一步，再写下具体停在哪里。我会照这个卡点调整下一次示范。`;
  }
  if (progress >= goal.target) {
    return `你已经完成今天的约定，不需要加码。若你还有好奇，我们可以自由选择「${goal.exploration}」，也可以把今天停在这里。`;
  }
  if (checkinText) {
    return `你在「${checkinText.slice(0, 60)}」里已经留下了自己的方法。下次可以沿用其中最有效的一步，我负责帮你看见它，而不是另加任务。`;
  }
  return `写下你的真实反馈后，我会围绕「${goal.task}」回应：你指出我的盲点，我帮你把困难拆小；不虚构你的收获，也不替你安排明天。`;
}


function GoalEditor({ goal, tint, onSave, onClose }) {
  const [draft, setDraft] = useState({ ...goal });
  const [error, setError] = useState("");
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);
  const update = (key, value) => setDraft((previous) => ({ ...previous, [key]: value }));
  const submit = (event) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.task.trim()) {
      setError("先写下想学什么，以及今天可以做的一件小事。");
      return;
    }
    onSave({
      ...draft,
      title: draft.title.trim(),
      category: draft.category.trim() || "我的学习",
      why: draft.why.trim() || "因为这是我想留给自己的变化。",
      task: draft.task.trim(),
      target: Math.max(1, Math.min(99, Number(draft.target) || 1)),
      unit: draft.unit.trim() || "次",
      exploration: draft.exploration.trim() || `从一个和「${draft.title.trim()}」有关、但没试过的小方向开始`,
    });
  };
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#231f20]/45 p-4 sm:items-center" onClick={() => onClose()}>
      <form onSubmit={submit} className="w-full max-w-md rounded-3xl bg-white p-5" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] tracking-widest text-stone-400">学习什么，由你决定</div>
            <h3 className="mt-1 text-lg font-semibold text-stone-900">共同学习内容</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-full p-1 text-stone-400 hover:bg-stone-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-3 max-h-[70vh] space-y-2.5 overflow-y-auto pr-1">
          <label className="block"><span className="text-[10px] text-stone-400">我想学会或做到</span>
            <input autoFocus value={draft.title} onChange={(event) => update("title", event.target.value.slice(0, 40))} placeholder="例如：减掉 5 斤 / 通过雅思 / 学会手机摄影" className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
          </label>
          <label className="block"><span className="text-[10px] text-stone-400">分类（可自己填写）</span>
            <input value={draft.category} onChange={(event) => update("category", event.target.value.slice(0, 16))} placeholder="考试、兴趣、生活、健康……" className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
          </label>
          <label className="block"><span className="text-[10px] text-stone-400">为什么想学？</span>
            <textarea rows={2} value={draft.why} onChange={(event) => update("why", event.target.value.slice(0, 120))} placeholder="不用宏大，诚实就好。" className="mt-0.5 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
          </label>
          <label className="block"><span className="text-[10px] text-stone-400">每天可以做的一件小事</span>
            <input value={draft.task} onChange={(event) => update("task", event.target.value.slice(0, 80))} placeholder="例如：练 20 分钟口语 / 做一组深蹲 / 读 10 页" className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block"><span className="text-[10px] text-stone-400">每天完成数量</span>
              <input type="number" min="1" max="99" value={draft.target} onChange={(event) => update("target", Number(event.target.value))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
            </label>
            <label className="block"><span className="text-[10px] text-stone-400">如何计数</span>
              <input value={draft.unit} onChange={(event) => update("unit", event.target.value.slice(0, 8))} placeholder="次、页、分钟、组……" className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
            </label>
          </div>
          <label className="block"><span className="text-[10px] text-stone-400">如期完成后，想一起探索什么？</span>
            <textarea rows={2} value={draft.exploration} onChange={(event) => update("exploration", event.target.value.slice(0, 120))} placeholder="不是额外任务，只是完成以后可以自由选择的好奇。" className="mt-0.5 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]" />
          </label>
          {error && <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10px] text-rose-600">{error}</p>}
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-full border border-stone-200 py-2.5 text-sm text-stone-600">取消</button>
          <button type="submit" className="flex-1 rounded-full py-2.5 text-sm font-medium text-white" style={{ backgroundColor: tint?.[2] || "#384877" }}>和搭子开始学</button>
        </div>
      </form>
    </div>,
    document.body
  );
}

function ReviewForm({ feedback, onSave }) {
  const [draft, setDraft] = useState(() => ({
    learned: feedback?.learned || "",
    review: feedback?.review || "",
    tomorrow: feedback?.tomorrow || "",
    helpBuddy: feedback?.helpBuddy || "",
  }));
  const [error, setError] = useState("");
  useEffect(() => {
    setDraft({
      learned: feedback?.learned || "",
      review: feedback?.review || "",
      tomorrow: feedback?.tomorrow || "",
      helpBuddy: feedback?.helpBuddy || "",
    });
  }, [feedback?.at, feedback?.learned, feedback?.review, feedback?.tomorrow, feedback?.helpBuddy]);
  const update = (key, value) => setDraft((previous) => ({ ...previous, [key]: value }));
  const submit = (event) => {
    event.preventDefault();
    if (!draft.learned.trim() || !draft.review.trim() || !draft.tomorrow.trim()) {
      setError("请写下今日所学、复盘和明日小目标；给搭子的建议可以留空。");
      return;
    }
    onSave({
      learned: draft.learned.trim().slice(0, 300),
      review: draft.review.trim().slice(0, 500),
      tomorrow: draft.tomorrow.trim().slice(0, 200),
      helpBuddy: draft.helpBuddy.trim().slice(0, 300),
    });
    setError("");
  };
  return (
    <form onSubmit={submit} className="mt-1.5 rounded-xl border border-stone-100 bg-white p-2.5">
      <div className="text-[8px] tracking-widest text-stone-400">复盘 · 参考搭子内容，留下你的真实反馈</div>
      <label className="mt-1 block text-[9px] text-stone-500">今天我学会了什么？
        <textarea rows={2} maxLength={300} value={draft.learned} onChange={(event) => update("learned", event.target.value)} placeholder="一个方法、一个发现，或终于弄明白的一点…" className="mt-0.5 w-full resize-none rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#384877]" />
      </label>
      <label className="mt-1 block text-[9px] text-stone-500">参考搭子的内容，我的复盘
        <textarea rows={2} maxLength={500} value={draft.review} onChange={(event) => update("review", event.target.value)} placeholder="搭子的哪句话启发了你？你们哪里不同？你还卡在哪里？" className="mt-0.5 w-full resize-none rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#384877]" />
      </label>
      <label className="mt-1 block text-[9px] text-stone-500">明天，我想试试
        <input maxLength={200} value={draft.tomorrow} onChange={(event) => update("tomorrow", event.target.value)} placeholder="只写一个由你决定的小目标。" className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#384877]" />
      </label>
      <label className="mt-1 block text-[9px] text-stone-500">我想帮搭子补一课 <span className="text-stone-300">（选填）</span>
        <textarea rows={2} maxLength={300} value={draft.helpBuddy} onChange={(event) => update("helpBuddy", event.target.value)} placeholder="给搭子一条具体建议，它会吸收进自己的明日目标。" className="mt-0.5 w-full resize-none rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#384877]" />
      </label>
      {error && <p className="mt-1 text-[9px] text-rose-600">{error}</p>}
      <button type="submit" className="mt-1.5 w-full rounded-full bg-[#384877] py-1.5 text-[10px] font-medium text-white">{feedback ? "更新今日反馈" : "保存今日反馈"}</button>
    </form>
  );
}

function NextPlanForm({ feedback, onSave }) {
  const [value, setValue] = useState(feedback?.tomorrow || "");
  useEffect(() => { setValue(feedback?.tomorrow || ""); }, [feedback?.tomorrow]);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim()) return;
        onSave(value.trim().slice(0, 200));
      }}
      className="mt-1.5 rounded-xl border border-stone-100 bg-white p-2.5"
    >
      <div className="text-[8px] tracking-widest text-stone-400">明天的第一步</div>
      <input value={value} onChange={(event) => setValue(event.target.value.slice(0, 200))} placeholder="例如：明天先读 5 页，再决定要不要继续" className="mt-1 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#384877]" />
      <button type="submit" className="mt-1.5 w-full rounded-full bg-[#384877] py-1.5 text-[10px] font-medium text-white">记进明日目标</button>
    </form>
  );
}

export default function StudyCompanionPanel({ buddy, profile, tint, projectTask, prefill }) {
  const { state, patch } = useBuddyState(buddy.id);
  const today = todayKey();
  const goal = useMemo(() => resolveGoal(state, profile), [state, profile]);
  const journal = Array.isArray(state.study_journal) ? state.study_journal : [];
  const feedbackList = Array.isArray(state.study_feedback) ? state.study_feedback : [];
  const feedback = feedbackList.find((item) => item?.date === today && (!item.goal || item.goal === goal.title)) || null;
  const rewards = Array.isArray(state.study_rewards) ? state.study_rewards : [];
  const flagList = Array.isArray(state.study_day_flags) ? state.study_day_flags : [];
  const flags = flagList.find((item) => item?.date === today) || {};
  const chatCaptures = (Array.isArray(state.captures) ? state.captures : [])
    .filter((capture) => capture?.kind === "study_log" && capture?.day === today)
    .map((capture) => ({
      id: `chat_${capture.id}`,
      date: capture.day,
      goal: "",
      at: capture.at || "",
      kind: "chat",
      mode: "对话",
      text: [capture.topic, capture.text].filter(Boolean).join(" · ").slice(0, 200),
      quality: "",
      buddy: "这条是在对话里记下的；你愿意的话，也可以补一句自己的感受。",
    }));
  const todayEntries = [
    ...journal.filter((entry) => entry?.date === today && (!entry.goal || entry.goal === goal.title)),
    ...chatCaptures,
  ].sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const todayCheckins = todayEntries.filter((entry) => entry?.kind === "checkin");
  const checkinText = todayCheckins[0]?.text || chatCaptures[0]?.text || "";
  const { data: checkinData } = useCheckins(projectTask?.id || "", { enabled: projectTask?.category === "checkin" });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const todayDone = Boolean(checkinData?.done_today);
  const userCheckinText = checkinText || (todayDone ? "今天已完成打卡（记录在其他入口）" : "");
  const week = useMemo(() => {
    const items = Array.isArray(checkinData?.items) ? checkinData.items : [];
    const byDay = new Set(items.map((item) => {
      const raw = item?.created_at || item?.created_date || item?.createdAt;
      const time = new Date(raw);
      if (!raw || Number.isNaN(time.getTime())) return null;
      return new Date(time.getTime() + 8 * 3600000).toISOString().slice(0, 10);
    }).filter(Boolean));
    if (todayDone) byDay.add(today);
    return weekDays().map((day) => ({ ...day, done: byDay.has(day.key) }));
  }, [checkinData, today, todayDone]);
  const doneCount = week.filter((day) => day.done).length;
  const streak = useMemo(() => {
    let count = 0;
    for (let index = week.length - 1; index >= 0; index -= 1) {
      if (index === week.length - 1 && !week[index]?.done) continue;
      if (week[index]?.done) count += 1;
      else break;
    }
    return count;
  }, [week]);
  // 官方打卡也可能来自其他入口；有打卡时至少算完成 1 个约定
  const progress = Math.max(todayCheckins.length, todayDone ? 1 : 0);
  const reached = progress >= goal.target;
  const persona = profile?.persona || buddy.defaultPersona || "gentle";
  const study = useMemo(() => buddyStudyFor(goal, persona, today), [goal, persona, today]);
  const message = companionMessage({ progress, target: goal.target, assisted: Boolean(flags.assisted), recordsCount: todayEntries.length, goal });

  const [tab, setTab] = useState("today");
  const [mode, setMode] = useState("一句话");
  const [note, setNote] = useState("");
  const [quality, setQuality] = useState("完成了");
  const [photo, setPhoto] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [makeupDate, setMakeupDate] = useState(todayKey(-1));
  const [saving, setSaving] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);

  const saveGoal = (nextGoal) => {
    patch({ study_goal: { ...nextGoal, updated_at: new Date().toISOString() } });
    setGoalOpen(false);
    toast.success("学习内容已更新，搭子会和你一起按新目标走");
  };

  const uploadPhoto = async (fileList) => {
    const file = fileList?.[0];
    if (!file || uploading) return;
    setUploading(true);
    try {
      const url = await uploadCheckinPhoto(file);
      if (url) setPhoto({ url, name: file.name });
    } catch (error) {
      toast.error(error?.message || "照片上传失败");
    } finally {
      setUploading(false);
    }
  };

  const appendJournal = (entry, extraPatch = {}) => {
    const nextJournal = [entry, ...journal].slice(0, 40);
    patch({ study_journal: nextJournal, ...extraPatch });
  };

  const maybeRewardPatch = (text) => {
    if (quality === "完成了") return {};
    const title = quality === "有突破" ? "突破一叶" : "稳稳发光";
    if (rewards.some((reward) => reward?.date === today && reward?.title === title && reward?.goal === goal.title)) return {};
    const reward = {
      id: `reward_${Date.now().toString(36)}`,
      date: today,
      goal: goal.title,
      title,
      reason: `你亲自认领了这次好成果：「${(text || "完成了今天的练习").slice(0, 46)}」`,
    };
    return { study_rewards: [reward, ...rewards].slice(0, 12) };
  };

  const saveRecord = async () => {
    if (saving) return;
    const text = note.trim();
    const isMakeup = mode === "补卡";
    const targetDate = isMakeup ? makeupDate : today;
    if (!text && !photo) {
      toast.info("写一句、拍一张，或换个模式记下来");
      return;
    }
    if (isMakeup && !/^\d{4}-\d{2}-\d{2}$/.test(makeupDate)) {
      toast.info("选一个要补记的日期");
      return;
    }
    setSaving(true);
    try {
      const entry = {
        id: `study_${Date.now().toString(36)}`,
        date: targetDate,
        goal: goal.title,
        at: new Date().toISOString(),
        kind: isMakeup ? "makeup" : "checkin",
        mode,
        text: text.slice(0, 200),
        quality,
        photo_url: photo?.url || "",
        buddy: buddyReplyFor({ mode, quality, goal, makeup: isMakeup }).slice(0, 160),
      };
      const rewardPatch = maybeRewardPatch(text);
      const earned = rewardPatch.study_rewards ? (quality === "有突破" ? "突破一叶" : "稳稳发光") : "";
      appendJournal(entry, rewardPatch);
      setNote("");
      setPhoto(null);
      setQuality("完成了");
      if (mode === "讲题" && text) {
        prefill?.(`我来给你讲这道题：${text}`);
      }
      if (isMakeup) {
        toast.success(earned ? `补记已收好，获得「${earned}」` : "补记已收好；它不会算作今天的正式打卡");
      } else if (projectTask?.category === "checkin" && !todayDone) {
        try {
          await createCheckin.mutateAsync({
            note: `[${mode}] ${text || "今日学习记录"}`.slice(0, 500),
            ...(photo?.url ? { photo_url: photo.url } : {}),
            source: "study_buddy",
          });
          toast.success(earned ? `记录收好，也完成了打卡，获得「${earned}」` : "今天的共同记录已收好，也完成了打卡");
        } catch (error) {
          if (error?.status === 409 || error?.data?.error === "ALREADY_CHECKED_TODAY") toast.success(earned ? `记录已收好，获得「${earned}」` : "记录已收好，今天已经打过卡了");
          else toast.success(earned ? `记录已收好，获得「${earned}」；打卡可稍后补` : "记录已收好；打卡同步失败，可以在约定页再试一次");
        }
      } else {
        toast.success(earned ? `今天的共同记录已收好，获得「${earned}」` : "今天的共同记录已收好");
      }
    } finally {
      setSaving(false);
    }
  };

  const saveFeedback = (draft) => {
    const existing = feedbackList.filter((item) => !(item?.date === today && (!item.goal || item.goal === goal.title)));
    const nextFeedback = [
      { ...draft, date: today, goal: goal.title, at: new Date().toISOString() },
      ...existing,
    ].slice(0, 10);
    const entry = {
      id: `feedback_${Date.now().toString(36)}`,
      date: today,
      goal: goal.title,
      at: new Date().toISOString(),
      kind: "feedback",
      mode: "复盘",
      text: draft.review.slice(0, 200),
      buddy: buddyReviewText({ feedback: draft, checkinText, assisted: Boolean(flags.assisted), goal }).slice(0, 160),
    };
    const kept = journal.filter((item) => !(item?.kind === "feedback" && item?.date === today && (!item.goal || item.goal === goal.title)));
    patch({ study_feedback: nextFeedback, study_journal: [entry, ...kept].slice(0, 40) });
    toast.success(feedback ? "今日反馈已更新" : "今日反馈已收好");
  };

  const saveNextPlan = (value) => {
    const existing = feedbackList.filter((item) => !(item?.date === today && (!item.goal || item.goal === goal.title)));
    const nextFeedback = [
      {
        ...(feedback || { learned: "", review: "", helpBuddy: "" }),
        tomorrow: value,
        date: today,
        goal: goal.title,
        at: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, 10);
    patch({ study_feedback: nextFeedback });
    toast.success("明日目标已收好，明天由你自己决定要不要开始");
  };

  const assist = () => {
    if (flags.assisted) return;
    const entry = {
      id: `assist_${Date.now().toString(36)}`,
      date: today,
      goal: goal.title,
      at: new Date().toISOString(),
      kind: "assist",
      mode: "助力",
      text: "我今天进展有点慢，请拉我一把。",
      buddy: `我们把「${goal.task}」缩成一次 5 分钟尝试：先做第一步，做完就停。我按这个卡点调整下一次示范。`.slice(0, 160),
    };
    const nextFlags = [
      { date: today, ...flags, assisted: true },
      ...flagList.filter((item) => item?.date !== today),
    ].slice(0, 14);
    appendJournal(entry, { study_day_flags: nextFlags });
    toast.success("小步已经拆好，不需要追赶任何人");
  };

  const explore = () => {
    if (flags.explored) return;
    const entry = {
      id: `explore_${Date.now().toString(36)}`,
      date: today,
      goal: goal.title,
      at: new Date().toISOString(),
      kind: "explore",
      mode: "探索",
      text: goal.exploration,
      buddy: "我也把这个方向放进自己的成长路径：先保持好奇，不急着把它变成新任务。",
    };
    const nextFlags = [
      { date: today, ...flags, explored: true },
      ...flagList.filter((item) => item?.date !== today),
    ].slice(0, 14);
    appendJournal(entry, { study_day_flags: nextFlags });
    toast.success("新的探索已经放进今天的共同记录");
  };

  const askBuddy = (prompt) => {
    prefill?.(String(prompt || "").replace("{task}", goal.task));
  };

  const inviteGroup = () => {
    askBuddy(`帮我建一个「${goal.title}」学习小组，邀请同伴一起互相监督、交换今天的进度。`);
  };

  const buddyReview = buddyReviewText({ feedback, checkinText: userCheckinText, assisted: Boolean(flags.assisted), goal });
  const buddyTomorrow = buddyTomorrowText({ feedback, goal });
  const buddyHelp = buddyHelpText({ feedback, checkinText: userCheckinText, assisted: Boolean(flags.assisted), progress, goal });
  const comparisonRows = [
    { label: "学会了什么", buddy: study.note, user: feedback?.learned || userCheckinText, empty: "写下今日反馈，或从真实记录里留下你的所学。" },
    { label: "今日打卡", buddy: `我完成了 1 次「${goal.task}」的同修打卡：先开始，再标出最卡的一步。`, user: userCheckinText, empty: "还没有当前学习内容的今日记录。空白也允许存在。" },
    { label: "今日复盘", buddy: buddyReview, user: feedback?.review, empty: "由你亲自写下，不自动生成你的复盘。" },
    { label: "明日目标", buddy: buddyTomorrow, user: feedback?.tomorrow, empty: "由你决定，搭子不会替你安排。" },
  ];
  const chain = [
    { title: "搭子先分享", detail: "今日所学、打卡、复盘与下一步已经摊开。", done: true },
    { title: "你参考后回应", detail: feedback ? "你的所学、复盘和明日目标已写入对照。" : "看完搭子的内容，留下你的真实反馈。", done: Boolean(feedback) },
    { title: "针对内容互补", detail: feedback?.helpBuddy || flags.assisted ? "你的建议已进入搭子的练习，或困难已被拆成小步。" : "你可以给搭子建议，也可以请它帮你拆小困难。", done: Boolean(feedback?.helpBuddy || flags.assisted) },
    { title: "带着明日目标同行", detail: feedback?.tomorrow ? "你和搭子的下一步都已明确，明天继续交换结果。" : "明日目标由你决定，搭子不会替你安排。", done: Boolean(feedback?.tomorrow) },
  ];
  const sharedDays = new Set(journal.map((entry) => entry?.date).filter(Boolean)).size;
  const latestReward = rewards[0] || null;
  const modeInfo = MODES.find((item) => item.key === mode) || MODES[0];

  return (
    <div className="space-y-2">
      {/* 三个视角：今天 / 一起成长 / 学习内容 */}
      <div className="flex items-center gap-1 rounded-full bg-[#FAF9F7] p-0.5">
        {[
          { key: "today", label: "今天", icon: Footprints },
          { key: "growth", label: "一起成长", icon: Leaf },
          { key: "plan", label: "学习内容", icon: Target },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button key={item.key} type="button" onClick={() => setTab(item.key)} className={cn("inline-flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-1 text-[9px] transition-colors", active ? "bg-white font-medium text-stone-800 shadow-sm" : "text-stone-400")}>
              <Icon className="h-3 w-3" />{item.label}
            </button>
          );
        })}
      </div>

      {tab === "today" && (
        <div className="space-y-2">
          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[8px] tracking-widest text-stone-400">{goal.category} · 我们共同的目标</div>
                <h3 className="mt-0.5 truncate text-[14px] font-semibold text-stone-900">{goal.title}</h3>
                <p className="mt-0.5 line-clamp-2 text-[9px] leading-4 text-stone-500">{goal.why}</p>
              </div>
              <button type="button" onClick={() => setGoalOpen(true)} className="shrink-0 rounded-full border border-stone-200 px-2 py-0.5 text-[8px] text-stone-500">编辑</button>
            </div>
            <div className="mt-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
              <div className="text-[8px] tracking-widest text-stone-400">今天的共同练习</div>
              <p className="mt-0.5 text-[11px] font-medium leading-5 text-stone-800">{goal.task}</p>
              <div className="mt-1.5 flex items-center justify-between text-[8px] text-stone-500">
                <span>今天完成 {Math.min(progress, goal.target)}/{goal.target} {goal.unit}</span>
                <span>{reached ? "已达成" : "慢慢来"}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200/70">
                <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.round((progress / goal.target) * 100))}%`, backgroundColor: tint?.[2] || "#384877" }} />
              </div>
              {projectTask?.category === "checkin" && (
                <>
                  <div className="mt-2 flex items-end gap-1">
                    {week.map((day) => (
                      <div key={day.key} className="flex min-w-0 flex-1 flex-col items-center">
                        <div className="w-full rounded-t-sm" style={{ height: day.done ? 14 : 5, backgroundColor: day.done ? (tint?.[2] || "#384877") : "#e7e5e4" }} />
                        <span className="mt-0.5 text-[7px] text-stone-400">{day.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[7px] text-stone-400">
                    <span>本周 {doneCount}/7 天</span>
                    <span className="inline-flex items-center gap-0.5"><Flame className="h-2.5 w-2.5" /> 连续 {streak} 天</span>
                  </div>
                </>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {!reached ? (
                <button type="button" onClick={assist} disabled={flags.assisted} className="inline-flex items-center gap-1 rounded-full border border-[#d8e2f0] bg-[#f6f8fd] px-2.5 py-1 text-[9px] text-[#384877] disabled:opacity-60">
                  {flags.assisted ? <Check className="h-3 w-3" /> : <ArrowRight className="h-3 w-3" />}
                  {flags.assisted ? "小步已拆好" : "我现在有点慢，拉我一把"}
                </button>
              ) : (
                <button type="button" onClick={explore} disabled={flags.explored} className="inline-flex items-center gap-1 rounded-full border border-[#d7eadf] bg-[#f1f8f4] px-2.5 py-1 text-[9px] text-[#356456] disabled:opacity-60">
                  {flags.explored ? <Check className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                  {flags.explored ? "今天已一起探索" : "一起探索更多世界"}
                </button>
              )}
              <button type="button" onClick={() => askBuddy("陪我聊聊今天的学习，先听我说，再给我一个具体建议。")} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">
                <MessageSquare className="h-3 w-3" /> 和搭子说说
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-100 bg-[#f7f9fd] p-2.5">
            <div className="flex items-start gap-2">
              <Orb size={30} tint={tint} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1 text-[8px] text-[#4d6180]">
                  <span>{personaName(persona)} · {flags.assisted ? "小步助力中" : reached ? "一起向外看" : "和你同学"}</span>
                  <Flame className="h-2.5 w-2.5" /><span>{sharedDays} 个共同学习日</span>
                </div>
                <p className="mt-1 text-[10px] leading-5 text-stone-700">{message}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {SCENARIOS.map((item) => (
              <button key={item.label} type="button" onClick={() => askBuddy(item.prompt)} className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8px] text-stone-500 transition-colors hover:border-[#384877] hover:text-[#384877]">
                {item.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="flex items-center gap-2">
              <Orb size={28} tint={tint} />
              <div className="min-w-0">
                <div className="text-[8px] tracking-widest text-stone-400">搭子今天也在学</div>
                <div className="truncate text-[11px] font-medium text-stone-800">{goal.title}</div>
              </div>
            </div>
            <p className="mt-1.5 text-[9px] leading-5 text-stone-600">{study.note}</p>
            <div className="mt-1.5 rounded-xl bg-[#FAF9F7] px-2 py-1.5">
              <div className="text-[8px] text-stone-400">它今天想问</div>
              <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{study.question}</p>
            </div>
            <p className="mt-1 text-[7px] text-stone-400">自动生成的同修记录，不计入你的进度</p>
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[8px] tracking-widest text-stone-400">记录今天</div>
              <div className="text-[8px] text-stone-400">完成 {progress}/{goal.target} · {todayDone ? "今日已打卡" : "未打卡"}</div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {MODES.map((item) => {
                const Icon = item.icon;
                const active = mode === item.key;
                return (
                  <button key={item.key} type="button" onClick={() => setMode(item.key)} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8px] transition-colors", active ? "border-[#384877] bg-[#f6f8fd] text-[#384877]" : "border-stone-200 text-stone-500")}>
                    <Icon className="h-2.5 w-2.5" />{item.key}
                  </button>
                );
              })}
            </div>

            {mode === "复盘" ? (
              <ReviewForm feedback={feedback} onSave={saveFeedback} />
            ) : mode === "下一个计划" ? (
              <NextPlanForm feedback={feedback} onSave={saveNextPlan} />
            ) : (
              <div className="mt-1.5">
                {mode === "补卡" && (
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="text-[8px] text-stone-400">补记日期</span>
                    <input type="date" value={makeupDate} max={todayKey(-1)} min={todayKey(-7)} onChange={(event) => setMakeupDate(event.target.value)} className="rounded-lg border border-stone-200 px-2 py-1 text-[9px] text-stone-600 outline-none focus:border-[#384877]" />
                  </div>
                )}
                <VoiceTextarea
                  value={note}
                  onChange={(value) => setNote(value.slice(0, 800))}
                  rows={2}
                  maxLength={800}
                  placeholder={modeInfo.placeholder}
                  inputClassName="text-[10px] leading-5"
                  voiceSize="xs"
                />
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500">
                    {uploading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Camera className="h-2.5 w-2.5" />}
                    {photo ? "换一张" : "拍照 / 图片"}
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { uploadPhoto(event.target.files); event.target.value = ""; }} />
                  </label>
                  {photo && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-1 text-[8px] text-stone-500">
                      <ImageIcon className="h-2.5 w-2.5" />{photo.name.slice(0, 12)}
                      <button type="button" onClick={() => setPhoto(null)} className="text-stone-400"><X className="h-2.5 w-2.5" /></button>
                    </span>
                  )}
                  <span className="ml-auto text-[8px] text-stone-400">由你自己评价</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {QUALITIES.map((item) => (
                    <button key={item} type="button" onClick={() => setQuality(item)} className={cn("rounded-full border px-2 py-0.5 text-[8px]", quality === item ? "border-[#384877] bg-[#f6f8fd] text-[#384877]" : "border-stone-200 text-stone-500")}>
                      {item}{item !== "完成了" && <Sparkles className="ml-0.5 inline h-2.5 w-2.5" />}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={saveRecord} disabled={saving || uploading} className="mt-1.5 inline-flex min-h-[30px] w-full items-center justify-center gap-1 rounded-full bg-[#384877] px-3 text-[10px] font-medium text-white disabled:opacity-50">
                  {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                  {saving ? "正在收好…" : mode === "补卡" ? "收好这条补记" : "和搭子一起记下"}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[8px] tracking-widest text-stone-400">今天的共同记录</div>
              <span className="text-[8px] text-stone-400">{todayEntries.length} 条</span>
            </div>
            {todayEntries.length === 0 ? (
              <div className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center">
                <Leaf className="mx-auto h-4 w-4 text-stone-300" />
                <p className="mt-1 text-[9px] text-stone-400">今天还留着空白。第一条记录，不需要很长。</p>
              </div>
            ) : (
              <div className="mt-1.5 space-y-1.5">
                {todayEntries.slice(0, 3).map((entry) => (
                  <div key={entry.id} className="rounded-xl bg-[#FAF9F7] px-2 py-1.5">
                    <div className="flex items-center justify-between text-[8px] text-stone-400">
                      <span>{entry.mode}{entry.quality && entry.quality !== "完成了" ? ` · ${entry.quality}` : ""}</span>
                      <span>{entry.date === today ? "今天" : entry.date}</span>
                    </div>
                    <div className="mt-1 grid gap-1 sm:grid-cols-2">
                      <div className="rounded-lg bg-white px-2 py-1">
                        <div className="text-[8px] text-stone-400">你</div>
                        <p className="mt-0.5 whitespace-pre-wrap text-[9px] leading-4 text-stone-600">{entry.text || (entry.photo_url ? "照片已留下" : "")}</p>
                        {entry.photo_url && <img src={entry.photo_url} alt="学习记录" className="mt-1 max-h-24 rounded-lg object-contain" />}
                      </div>
                      <div className="rounded-lg bg-[#f7f9fd] px-2 py-1">
                        <div className="text-[8px] text-[#4d6180]">{buddy.name}</div>
                        <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{entry.buddy}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-stone-100 bg-[#fdfaf3] p-2.5">
            <Award className="h-5 w-5 shrink-0 text-[#b08968]" />
            <div className="min-w-0 flex-1">
              <div className="text-[8px] tracking-widest text-[#b08968]">你的成就，不由别人代领</div>
              <div className="mt-0.5 text-[10px] font-medium text-stone-700">{latestReward ? latestReward.title : "下一枚徽章，等你亲手挣来"}</div>
              <p className="text-[8px] leading-4 text-stone-500">{latestReward ? latestReward.reason : "认真完成并认领一次好成果，它就会出现在这里。"}</p>
            </div>
            <button type="button" onClick={() => setTab("growth")} className="shrink-0 text-[8px] text-[#b08968]">看看我们的成长 →</button>
          </div>
        </div>
      )}

      {tab === "growth" && (
        <div className="space-y-2">
          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="flex items-center gap-3">
              <Orb size={44} tint={tint} />
              <div className="min-w-0">
                <div className="text-[8px] tracking-widest text-stone-400">你的{personaName(persona)}学习搭子</div>
                <div className="text-[14px] font-semibold text-stone-900">{buddy.name}</div>
                <div className="text-[9px] text-stone-500">和你一起学会：{goal.title}</div>
              </div>
            </div>
            <p className="mt-2 rounded-xl bg-[#FAF9F7] px-2.5 py-2 text-[9px] leading-4 text-stone-600">
              「我学习你正在学的东西，也学习怎样更好地陪你。你慢下来时我靠近；你做到了，我把成就感留给你。」
            </p>
            <p className="mt-1 text-[7px] text-stone-400">在对话上方「陪伴方式」里可以切换搭子的人格。</p>
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[8px] tracking-widest text-stone-400">今日直接对照 · {goal.title}</div>
                <div className="text-[11px] font-semibold text-stone-800">同一件事，我们的今天</div>
              </div>
              <BookOpen className="h-4 w-4 text-stone-300" />
            </div>
            <p className="mt-1 text-[8px] leading-4 text-stone-400">搭子内容按当前目标生成；你的内容只取真实记录与你填写的反馈。</p>
            <div className="mt-1.5 space-y-1.5">
              {comparisonRows.map((row) => (
                <div key={row.label} className="rounded-xl border border-stone-100 p-2">
                  <div className="text-[8px] tracking-widest text-stone-400">{row.label}</div>
                  <div className="mt-1 grid gap-1 sm:grid-cols-2">
                    <div className="rounded-lg bg-[#f7f9fd] px-2 py-1">
                      <div className="text-[8px] text-[#4d6180]">{buddy.name}</div>
                      <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{row.buddy}</p>
                    </div>
                    <div className={cn("rounded-lg px-2 py-1", row.user ? "bg-[#FAF9F7]" : "bg-stone-50")}>
                      <div className="text-[8px] text-stone-400">你</div>
                      <p className={cn("mt-0.5 text-[9px] leading-4", row.user ? "text-stone-600" : "text-stone-300")}>{row.user || row.empty}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <ReviewForm feedback={feedback} onSave={saveFeedback} />

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#e6dcec] bg-[#faf7fc] p-2.5">
              <div className="text-[8px] tracking-widest text-[#6b5a77]">你帮搭子</div>
              <p className="mt-1 text-[9px] leading-4 text-stone-600">{feedback?.helpBuddy ? `「${feedback.helpBuddy}」已吸收进搭子的明日目标。` : "你可以指出它复盘里的盲点，或分享一个更适合你的方法。你的建议会改变它的下一步。"}</p>
            </div>
            <div className="rounded-2xl border border-[#d7eadf] bg-[#f1f8f4] p-2.5">
              <div className="text-[8px] tracking-widest text-[#356456]">搭子帮你</div>
              <p className="mt-1 text-[9px] leading-4 text-stone-600">{buddyHelp}</p>
            </div>
          </div>

          <button type="button" onClick={inviteGroup} className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#d8e2f0] bg-[#f6f8fd] py-2 text-[9px] font-medium text-[#384877]">
            <Users2 className="h-3 w-3" /> 邀请同伴，一起组成学习小组
          </button>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="text-[8px] tracking-widest text-stone-400">一起成长的链条</div>
            <div className="mt-1 text-[11px] font-semibold text-stone-800">分享—反馈—互补—继续同行</div>
            <div className="mt-1.5 space-y-1">
              {chain.map((item, index) => (
                <div key={item.title} className={cn("flex items-start gap-2 rounded-xl px-2 py-1.5", item.done ? "bg-[#f1f8f4]" : "bg-[#FAF9F7]")}>
                  <span className={cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px]", item.done ? "bg-[#356456] text-white" : "bg-stone-200 text-stone-500")}>
                    {item.done ? <Check className="h-2.5 w-2.5" /> : index + 1}
                  </span>
                  <div>
                    <div className="text-[9px] font-medium text-stone-700">{item.title}</div>
                    <div className="text-[8px] leading-4 text-stone-500">{item.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="text-[8px] tracking-widest text-stone-400">我们一起留下的</div>
            <div className="mt-1 grid grid-cols-3 gap-1 text-center">
              <div><div className="text-[16px] font-semibold text-stone-800">{sharedDays}</div><div className="text-[8px] text-stone-400">共同学习日</div></div>
              <div><div className="text-[16px] font-semibold text-stone-800">{journal.length}</div><div className="text-[8px] text-stone-400">共同记录</div></div>
              <div><div className="text-[16px] font-semibold text-stone-800">{rewards.length}</div><div className="text-[8px] text-stone-400">你的徽章</div></div>
            </div>
            <p className="mt-1 text-[8px] leading-4 text-stone-400">这些数字只来自你留下的记录，不代表能力高低。</p>
            {rewards.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {rewards.slice(0, 4).map((reward) => (
                  <div key={reward.id} className="flex items-start gap-1.5 rounded-xl bg-[#fdfaf3] px-2 py-1.5">
                    <Award className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b08968]" />
                    <div className="min-w-0">
                      <div className="text-[9px] font-medium text-stone-700">{reward.title}</div>
                      <p className="text-[8px] leading-4 text-stone-500">{reward.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {journal.length > 0 && (
              <div className="mt-1.5 border-t border-stone-100 pt-1.5">
                <div className="text-[8px] tracking-widest text-stone-400">最近的共同记录</div>
                <div className="mt-1 space-y-1">
                  {journal.slice(0, 6).map((entry) => (
                    <div key={entry.id} className="rounded-xl bg-[#FAF9F7] px-2 py-1.5">
                      <div className="flex items-center justify-between text-[8px] text-stone-400">
                        <span>{entry.date} · {entry.mode}</span>
                        <span>{entry.kind === "makeup" ? "补记" : entry.quality && entry.quality !== "完成了" ? entry.quality : ""}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[9px] leading-4 text-stone-600">{entry.text || "（照片记录）"}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "plan" && (
        <div className="space-y-2">
          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[8px] tracking-widest text-stone-400">{goal.category} · 由你定义</div>
                <h3 className="mt-0.5 text-[15px] font-semibold text-stone-900">{goal.title}</h3>
              </div>
              <button type="button" onClick={() => setGoalOpen(true)} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500"><Pencil className="h-2.5 w-2.5" />修改</button>
            </div>
            <p className="mt-1 text-[9px] leading-4 text-stone-500">「{goal.why}」</p>
            <div className="mt-2 space-y-1.5">
              <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5"><div className="text-[8px] text-stone-400">今天的共同练习</div><div className="mt-0.5 text-[10px] text-stone-700">{goal.task}</div></div>
              <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5"><div className="text-[8px] text-stone-400">每日弹性约定</div><div className="mt-0.5 text-[10px] text-stone-700">{goal.target} {goal.unit}</div></div>
              <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5"><div className="text-[8px] text-stone-400">如期完成后，一起探索</div><div className="mt-0.5 text-[10px] text-stone-700">{goal.exploration}</div></div>
            </div>
          </div>
          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="text-[8px] tracking-widest text-stone-400">学习不只发生在考场</div>
            <div className="mt-1 grid gap-1 text-[9px] text-stone-600">
              <span className="inline-flex items-center gap-1"><BookOpen className="h-3 w-3 text-[#384877]" />考试：考研、考公、雅思、教资、证书</span>
              <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3 text-[#b08968]" />兴趣：摄影、乐器、绘画、语言</span>
              <span className="inline-flex items-center gap-1"><Leaf className="h-3 w-3 text-[#356456]" />生活：减脂、阅读、做饭、整理、表达</span>
            </div>
            <p className="mt-1 text-[8px] leading-4 text-stone-400">不必先选对分类，直接写下你想学的事，搭子和你一起学。</p>
          </div>
          <div className="rounded-2xl border border-stone-100 bg-[#f7f9fd] p-2.5">
            <div className="text-[8px] tracking-widest text-[#4d6180]">搭子在做什么</div>
            <p className="mt-1 text-[9px] leading-4 text-stone-600">{study.note}</p>
            <p className="mt-1 text-[8px] text-stone-400">它每天也会学同一份内容、做同修记录；你的进度只来自你自己的真实记录。</p>
          </div>
        </div>
      )}

      {goalOpen && <GoalEditor goal={goal} tint={tint} onSave={saveGoal} onClose={() => setGoalOpen(false)} />}
    </div>
  );
}
