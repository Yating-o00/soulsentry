// 学习搭子：今天自由打卡 + 陪学对话；一起成长做搭子与用户的对照；自动复盘由 Agent 生成。
// 不把计划排成监工表，留白、补卡和跳过都被允许。
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen, CalendarPlus, Camera, Check, Image as ImageIcon, Leaf, Loader2,
  MessageSquare, Mic, NotebookPen, Pencil, Sparkles, X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import Orb from "@/components/buddy/Orb";
import { useCheckins, useCreateCheckin, uploadCheckinPhoto } from "@/components/checkins/useCheckins";
import {
  buddyReplyFor,
  buddyStudyFor,
  buildAutoReview,
  displayDateLabel,
  resolveStudyGoal,
  shortText,
} from "@/lib/studyCompanion";
import { useBuddyState, todayKey } from "./shared";
import { VoiceTextarea } from "./VoiceInput";
import StudyTodayCard from "@/components/study/StudyTodayCard";
import {
  STUDY_PLAN_STATUS_LABELS,
  sanitizeFocusSessions,
  sanitizeStudyPlan,
} from "@/lib/studyPlan";

const TABS = [
  { key: "today", label: "今天", icon: MessageSquare },
  { key: "growth", label: "一起成长", icon: Leaf },
  { key: "review", label: "自动复盘", icon: NotebookPen },
];

const MODES = [
  { key: "一句话", icon: MessageSquare, placeholder: "一句话记下今天做到的事…" },
  { key: "语音", icon: Mic, placeholder: "点麦克风说一句今天的学习…" },
  { key: "照片", icon: Camera, placeholder: "给照片留一句话（可不填）…" },
  { key: "讲题", icon: BookOpen, placeholder: "把这道题按你的思路讲一遍…" },
  { key: "自定义", icon: Sparkles, placeholder: "写下今天值得留下的学习片段…" },
  { key: "补卡", icon: CalendarPlus, placeholder: "补记那天的学习…" },
];

const SCENES = [
  { label: "学完了", prompt: "我今天把「{task}」学完了，想和你聊聊今天最难的点和收获。" },
  { label: "有错题", prompt: "我有几道错题，帮我分析错因和卡点，先别直接给答案。" },
  { label: "有点焦虑", prompt: "我今天有点焦虑，怕自己坚持不下去。先陪我理一理，再给我一个最小的一步。" },
  { label: "不知从何开始", prompt: "我今天有点不知道从哪里开始，帮我把「{task}」拆成一个最小、能马上动手的步骤。" },
  { label: "随便聊聊", prompt: "今天想随便聊聊最近的学习状态，你先听我说说。" },
];

function GoalEditor({ goal, tint, onSave, onClose }) {
  const [draft, setDraft] = useState({ title: goal.title, task: goal.task });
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

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#231f20]/45 p-4 sm:items-center" onClick={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const title = draft.title.trim();
          const task = draft.task.trim();
          if (!title || !task) return;
          onSave({ ...goal, title, task });
        }}
        className="w-full max-w-md rounded-3xl bg-white p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-stone-900">共同学习内容</h3>
          <button type="button" onClick={onClose} aria-label="关闭" className="rounded-full p-1 text-stone-400 hover:bg-stone-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[10px] text-stone-400">想学什么</span>
            <input
              autoFocus
              value={draft.title}
              onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value.slice(0, 40) }))}
              placeholder="例如：通过雅思 / 学会手机摄影 / 减掉 5 斤"
              className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-stone-400">每天做的一件小事</span>
            <input
              value={draft.task}
              onChange={(event) => setDraft((current) => ({ ...current, task: event.target.value.slice(0, 80) }))}
              placeholder="例如：练 20 分钟口语 / 读 10 页"
              className="mt-0.5 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
            />
          </label>
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-full border border-stone-200 py-2.5 text-sm text-stone-600">取消</button>
          <button type="submit" className="flex-1 rounded-full py-2.5 text-sm font-medium text-white" style={{ backgroundColor: tint?.[2] || "#384877" }}>保存</button>
        </div>
      </form>
    </div>,
    document.body
  );
}

function GrowthComparison({ buddy, rows, feedback, onSave }) {
  const activityRow = rows.find((row) => row.key === "activity");
  const derivedActivity = activityRow?.user && !activityRow.user.startsWith("还没有") ? activityRow.user : "";
  const [activity, setActivity] = useState(feedback?.activity || derivedActivity);
  const [learned, setLearned] = useState(feedback?.learned || "");
  const [tomorrow, setTomorrow] = useState(feedback?.tomorrow || "");
  useEffect(() => {
    setActivity(feedback?.activity || derivedActivity);
    setLearned(feedback?.learned || "");
    setTomorrow(feedback?.tomorrow || "");
  }, [feedback?.activity, feedback?.learned, feedback?.tomorrow, feedback?.at, derivedActivity]);

  const values = { activity, learned, tomorrow };
  const setters = { activity: setActivity, learned: setLearned, tomorrow: setTomorrow };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!learned.trim() && !tomorrow.trim()) {
          toast.info("在对照里写下你的收获或方向，就可以保存");
          return;
        }
        onSave({
          activity: activity.trim().slice(0, 300),
          learned: learned.trim().slice(0, 300),
          tomorrow: tomorrow.trim().slice(0, 200),
        });
      }}
      className="rounded-2xl border border-stone-100 bg-white p-2.5"
    >
      <div className="flex items-center justify-between">
        <div className="text-[8px] tracking-widest text-stone-400">今天 · 我们的对照</div>
        {feedback?.at && <span className="text-[8px] text-stone-300">已保存</span>}
      </div>
      <div className="mt-1.5 space-y-1.5">
        {rows.map((row) => (
          <div key={row.key} className="rounded-xl border border-stone-100 p-1.5">
            <div className="text-[8px] text-stone-400">{row.label}</div>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              <div className="rounded-lg bg-[#f7f9fd] px-2 py-1">
                <div className="text-[8px] text-[#4d6180]">{buddy.name}</div>
                <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{row.buddy}</p>
              </div>
              <div className="rounded-lg bg-[#FAF9F7] px-2 py-1">
                <div className="text-[8px] text-stone-400">你</div>
                <textarea
                  rows={2}
                  maxLength={row.key === "tomorrow" ? 200 : 300}
                  value={values[row.key] || ""}
                  onChange={(event) => setters[row.key]?.(event.target.value)}
                  placeholder={row.placeholder}
                  className="mt-0.5 w-full resize-none rounded-lg border border-stone-200 bg-white px-1.5 py-1 text-[9px] leading-4 text-stone-700 outline-none focus:border-[#384877]"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
      <button type="submit" className="mt-2 w-full rounded-full bg-[#384877] py-1.5 text-[10px] font-medium text-white">
        保存我的对照
      </button>
    </form>
  );
}

export default function StudyCompanionPanel({ buddy, profile, tint, projectTask, prefill, send, focusChat, onOpenModule = null }) {
  const { state, patch } = useBuddyState(buddy.id);
  const today = todayKey();
  const goal = useMemo(() => resolveStudyGoal(state, profile), [state, profile]);
  const journal = Array.isArray(state.study_journal) ? state.study_journal : [];
  const feedbackList = Array.isArray(state.study_feedback) ? state.study_feedback : [];
  const feedback = feedbackList.find((item) => item?.date === today && (!item.goal || item.goal === goal.title)) || null;
  const persona = profile?.persona || buddy.defaultPersona || "gentle";
  const study = useMemo(() => buddyStudyFor(goal, persona, today), [goal, persona, today]);
  const { data: checkinData } = useCheckins(projectTask?.id || "", { enabled: projectTask?.category === "checkin" });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const todayDone = Boolean(checkinData?.done_today);

  const chatCaptures = useMemo(
    () => (Array.isArray(state.captures) ? state.captures : [])
      .filter((capture) => capture?.kind === "study_log" && capture?.day)
      .map((capture) => ({
        id: `chat_${capture.id}`,
        date: capture.day,
        at: capture.at || "",
        mode: "对话",
        text: [capture.topic, capture.text].filter(Boolean).join(" · ").slice(0, 200),
        buddy: "",
      })),
    [state.captures]
  );
  const planEntriesFor = (date) => {
    const plan = sanitizeStudyPlan(state?.study_plan, today);
    const tasks = plan.tasks.filter((task) => task.date === date && task.status !== "pending");
    const focusSessions = sanitizeFocusSessions(state?.study_focus_sessions).filter((session) => session.date === date);
    return [
      ...tasks.map((task) => ({
        id: `plan_${task.id}`,
        date,
        at: task.checkinAt || "",
        mode: "计划任务",
        text: `${task.title}（${STUDY_PLAN_STATUS_LABELS[task.status] || "待执行"}）`,
        buddy: "",
      })),
      ...focusSessions.map((session) => ({
        id: `focus_${session.id}`,
        date,
        at: session.endedAt || "",
        mode: "番茄钟",
        text: `专注 ${session.minutes} 分钟`,
        buddy: "",
      })),
    ];
  };
  const journalFor = (date) => journal.filter((entry) => entry?.date === date && (!entry.goal || entry.goal === goal.title));
  const allFor = (date) => [...journalFor(date), ...chatCaptures.filter((entry) => entry.date === date), ...planEntriesFor(date)]
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const todayJournal = journalFor(today);
  const todayAll = allFor(today);

  const [tab, setTab] = useState("today");
  const [mode, setMode] = useState("一句话");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [makeupDate, setMakeupDate] = useState(todayKey(-1));
  const [saving, setSaving] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(today);

  const modeInfo = MODES.find((item) => item.key === mode) || MODES[0];
  const isMakeup = mode === "补卡";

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

  const saveRecord = async () => {
    if (saving) return;
    const text = note.trim();
    if (mode === "照片" && !photo) {
      toast.info("先选择一张照片");
      return;
    }
    if (!text && !photo) {
      toast.info("写一句，或放一张照片");
      return;
    }
    if (isMakeup && !/^\d{4}-\d{2}-\d{2}$/.test(makeupDate)) {
      toast.info("选一个要补记的日期");
      return;
    }
    const targetDate = isMakeup ? makeupDate : today;
    setSaving(true);
    try {
      const entry = {
        id: `study_${Date.now().toString(36)}`,
        date: targetDate,
        goal: goal.title,
        at: new Date().toISOString(),
        kind: isMakeup ? "makeup" : "checkin",
        mode,
        text: text.slice(0, 300),
        photo_url: photo?.url || "",
        buddy: buddyReplyFor({ mode, goal, makeup: isMakeup, text }).slice(0, 160),
      };
      patch({ study_journal: [entry, ...journal].slice(0, 40) });
      setNote("");
      setPhoto(null);
      if (!isMakeup && projectTask?.category === "checkin" && !todayDone) {
        try {
          await createCheckin.mutateAsync({
            note: `[${mode}] ${text || "今日学习记录"}`.slice(0, 500),
            ...(photo?.url ? { photo_url: photo.url } : {}),
            source: "study_buddy",
          });
        } catch (error) {
          // 今天已经打过卡不算失败；记录本身已经留下。
          if (error?.status !== 409 && error?.data?.error !== "ALREADY_CHECKED_TODAY") {
            console.warn("[study] 打卡同步失败:", error?.message || error);
          }
        }
      }
      if (mode === "讲题" && text) {
        const prompt = `我来给你讲讲今天这道题：${text}`;
        if (send) {
          send(prompt);
          window.setTimeout(() => focusChat?.(), 120);
        } else {
          prefill?.(prompt);
          focusChat?.();
        }
      }
      toast.success(isMakeup ? "补卡已记下" : "已记下");
    } finally {
      setSaving(false);
    }
  };

  const saveGoal = (nextGoal) => {
    patch({ study_goal: { ...nextGoal, updated_at: new Date().toISOString() } });
    setGoalOpen(false);
    toast.success("学习内容已更新");
  };

  const saveGrowth = (draft) => {
    const remaining = feedbackList.filter((item) => !(item?.date === today && (!item.goal || item.goal === goal.title)));
    const next = {
      ...(feedback || {}),
      ...draft,
      date: today,
      goal: goal.title,
      at: new Date().toISOString(),
    };
    patch({ study_feedback: [next, ...remaining].slice(0, 10) });
    toast.success("已保存");
  };

  const askBuddy = (prompt) => {
    const text = String(prompt || "").replace("{task}", goal.task);
    if (send) {
      send(text);
      // 等回复上屏后再把对话区带到眼前；首次对话时历史区可能还没挂载。
      window.setTimeout(() => focusChat?.(), 120);
    } else {
      prefill?.(text);
      focusChat?.();
    }
  };

  const reviewEntries = allFor(selectedDate);
  const reviewFeedback = feedbackList.find((item) => item?.date === selectedDate && (!item.goal || item.goal === goal.title)) || null;
  const reviewStudy = useMemo(() => buddyStudyFor(goal, persona, selectedDate), [goal, persona, selectedDate]);
  const review = buildAutoReview({ entries: reviewEntries, feedback: reviewFeedback, study: reviewStudy, goal });
  const hasReview = reviewEntries.length > 0 || Boolean(reviewFeedback?.learned || reviewFeedback?.tomorrow);

  const comparisonRows = [
    {
      key: "activity",
      label: "今天做了什么",
      buddy: study.activity,
      user: todayAll.length > 0
        ? shortText(todayAll.map((entry) => `${entry.mode || "记录"}：${entry.text || "照片"}`).join("；"), 180)
        : "还没有打卡",
      placeholder: "写下你今天做了什么…",
    },
    {
      key: "learned",
      label: "各自学到什么",
      buddy: study.learned,
      placeholder: "写下你的收获…",
    },
    {
      key: "tomorrow",
      label: "明天再做什么",
      buddy: study.tomorrow,
      placeholder: "写下一个方向…",
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1 rounded-full bg-[#FAF9F7] p-0.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-1 text-[9px] transition-colors",
                active ? "bg-white font-medium text-stone-800 shadow-sm" : "text-stone-400"
              )}
            >
              <Icon className="h-3 w-3" />{item.label}
            </button>
          );
        })}
      </div>

      {tab === "today" && (
        <div className="space-y-2">
          <StudyTodayCard
            state={state}
            patch={patch}
            tint={tint}
            projectTask={projectTask}
            todayDone={todayDone}
            createCheckin={createCheckin}
            onOpenPlan={onOpenModule ? () => onOpenModule("学习计划") : null}
            onOpenTimer={onOpenModule ? () => onOpenModule("番茄钟") : null}
          />
          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[8px] tracking-widest text-stone-400">今天的一小步</div>
                <p className="mt-0.5 text-[12px] font-medium leading-5 text-stone-900">{goal.task}</p>
                <p className="mt-0.5 truncate text-[9px] text-stone-400">{goal.title}</p>
              </div>
              <button type="button" onClick={() => setGoalOpen(true)} aria-label="调整学习内容" className="shrink-0 rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-[#384877]">
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="grid grid-cols-6 gap-1">
              {MODES.map((item) => {
                const Icon = item.icon;
                const active = mode === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setMode(item.key)}
                    className={cn(
                      "flex flex-col items-center gap-0.5 rounded-xl border px-0.5 py-1.5 text-[8px] transition-colors",
                      active ? "border-[#384877] bg-[#f6f8fd] text-[#384877]" : "border-stone-200 text-stone-500"
                    )}
                  >
                    <Icon className="h-3 w-3" />{item.key}
                  </button>
                );
              })}
            </div>

            {isMakeup && (
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-[8px] text-stone-400">补到</span>
                <input
                  type="date"
                  value={makeupDate}
                  max={todayKey(-1)}
                  onChange={(event) => setMakeupDate(event.target.value)}
                  className="rounded-lg border border-stone-200 px-2 py-1 text-[9px] text-stone-600 outline-none focus:border-[#384877]"
                />
              </div>
            )}

            {mode === "照片" && (
              <div className="mt-2">
                {photo ? (
                  <div className="relative overflow-hidden rounded-xl border border-stone-100">
                    <img src={photo.url} alt="学习照片" className="max-h-36 w-full object-contain" />
                    <button type="button" onClick={() => setPhoto(null)} className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-stone-500">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-300 px-3 py-4 text-[9px] text-stone-500">
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                    {uploading ? "正在上传…" : "拍照 / 选择照片"}
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { uploadPhoto(event.target.files); event.target.value = ""; }} />
                  </label>
                )}
              </div>
            )}

            <div className="mt-2">
              <VoiceTextarea
                value={note}
                onChange={(value) => setNote(value.slice(0, 800))}
                rows={mode === "讲题" ? 4 : 2}
                maxLength={800}
                placeholder={modeInfo.placeholder}
                inputClassName="text-[10px] leading-5"
                voiceSize="xs"
              />
            </div>

            <button
              type="button"
              onClick={saveRecord}
              disabled={saving || uploading}
              className="mt-2 inline-flex min-h-[30px] w-full items-center justify-center gap-1 rounded-full bg-[#384877] px-3 text-[10px] font-medium text-white disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              {saving ? "正在记下…" : isMakeup ? "保存补卡" : "记下今天"}
            </button>
          </div>

          <div className="rounded-2xl border border-[#e3e9f4] bg-[#f7f9fd] p-2.5">
            <div className="flex items-center gap-2">
              <Orb size={24} tint={tint} />
              <span className="text-[10px] font-medium text-stone-800">陪学对话</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SCENES.map((scene) => (
                <button
                  key={scene.label}
                  type="button"
                  onClick={() => askBuddy(scene.prompt)}
                  className="rounded-full border border-[#d8e2f0] bg-white px-2.5 py-1 text-[9px] text-[#384877]"
                >
                  {scene.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[8px] tracking-widest text-stone-400">今天的记录</span>
              <span className="text-[8px] text-stone-400">{todayJournal.length} 条</span>
            </div>
            {todayJournal.length === 0 ? (
              <p className="mt-2 text-center text-[9px] text-stone-400">今天还没有记录</p>
            ) : (
              <div className="mt-1.5 space-y-1.5">
                {todayJournal.slice(0, 4).map((entry) => (
                  <div key={entry.id} className="rounded-xl bg-[#FAF9F7] px-2 py-1.5">
                    <div className="flex items-center justify-between text-[8px] text-stone-400">
                      <span>{entry.mode}{entry.kind === "makeup" ? " · 补卡" : ""}</span>
                      <span>{entry.date === today ? "今天" : entry.date}</span>
                    </div>
                    {entry.text && <p className="mt-0.5 text-[9px] leading-4 text-stone-700">{entry.text}</p>}
                    {entry.photo_url && <img src={entry.photo_url} alt="学习记录" className="mt-1 max-h-28 rounded-lg object-contain" />}
                    {entry.buddy && <p className="mt-1 text-[8px] leading-4 text-[#4d6180]">{buddy.name}：{entry.buddy}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "growth" && (
        <div className="space-y-2">
          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="flex items-center gap-2">
              <Orb size={30} tint={tint} />
              <div className="min-w-0">
                <div className="text-[8px] tracking-widest text-stone-400">一起成长</div>
                <div className="truncate text-[11px] font-medium text-stone-800">{buddy.name} · {goal.title}</div>
              </div>
            </div>
          </div>

          <GrowthComparison buddy={buddy} rows={comparisonRows} feedback={feedback} onSave={saveGrowth} />

          {(feedback?.learned || feedback?.tomorrow) && (
            <div className="rounded-2xl border border-[#e3e9f4] bg-[#f7f9fd] px-2.5 py-2">
              <div className="text-[8px] text-[#4d6180]">{buddy.name}</div>
              <p className="mt-0.5 text-[9px] leading-4 text-stone-600">
                {feedback.learned ? `“${shortText(feedback.learned, 30)}”我记住了。` : ""}
                {feedback.tomorrow ? `明天先试「${shortText(feedback.tomorrow, 30)}」，需要时我帮你拆小。` : ""}
              </p>
            </div>
          )}
        </div>
      )}

      {tab === "review" && (
        <div className="space-y-2">
          <div className="rounded-2xl border border-stone-100 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[8px] tracking-widest text-stone-400">自动复盘</div>
                <div className="mt-0.5 text-[12px] font-medium text-stone-900">{displayDateLabel(selectedDate)}</div>
              </div>
              <input
                type="date"
                value={selectedDate}
                max={today}
                onChange={(event) => setSelectedDate(event.target.value || today)}
                className="rounded-lg border border-stone-200 px-2 py-1 text-[9px] text-stone-600 outline-none focus:border-[#384877]"
              />
            </div>
          </div>

          {!hasReview ? (
            <div className="rounded-2xl border border-dashed border-stone-200 bg-white px-3 py-6 text-center">
              <p className="text-[10px] text-stone-400">这一天还没有记录</p>
              <button type="button" onClick={() => { setSelectedDate(today); setTab("today"); }} className="mt-2 rounded-full bg-[#384877] px-3 py-1 text-[9px] font-medium text-white">
                去打卡
              </button>
            </div>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                <section className="rounded-2xl border border-stone-100 bg-white p-2.5">
                  <div className="text-[8px] tracking-widest text-stone-400">你的复盘</div>
                  {[["做了什么", review.user.action], ["可能的收获", review.user.insight], ["接下来的方向", review.user.direction]].map(([label, value]) => (
                    <div key={label} className="mt-1.5">
                      <div className="text-[8px] text-stone-400">{label}</div>
                      <p className="mt-0.5 text-[9px] leading-4 text-stone-700">{value}</p>
                    </div>
                  ))}
                </section>
                <section className="rounded-2xl border border-stone-100 bg-[#f7f9fd] p-2.5">
                  <div className="text-[8px] tracking-widest text-[#4d6180]">{buddy.name}的复盘</div>
                  {[["今天做了什么", review.buddy.action], ["我的收获", review.buddy.insight], ["接下来", review.buddy.direction]].map(([label, value]) => (
                    <div key={label} className="mt-1.5">
                      <div className="text-[8px] text-[#4d6180]/70">{label}</div>
                      <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{value}</p>
                    </div>
                  ))}
                </section>
              </div>

              <div className="rounded-2xl border border-stone-100 bg-white p-2.5">
                <div className="text-[8px] tracking-widest text-stone-400">再想一想</div>
                <p className="mt-1 text-[9px] leading-4 text-stone-700">收获：{review.gainPrompt}</p>
                <p className="mt-0.5 text-[9px] leading-4 text-stone-700">方向：{review.nextPrompt}</p>
                <button
                  type="button"
                  onClick={() => { setSelectedDate(today); setTab("growth"); }}
                  className="mt-2 w-full rounded-full border border-[#d8e2f0] bg-[#f6f8fd] py-1.5 text-[9px] font-medium text-[#384877]"
                >
                  写下我的答案
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {goalOpen && <GoalEditor goal={goal} tint={tint} onSave={saveGoal} onClose={() => setGoalOpen(false)} />}
    </div>
  );
}
