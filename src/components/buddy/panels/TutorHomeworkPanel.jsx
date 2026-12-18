// 教陪搭子「作业」：极简录入 → 智能估时 → 番茄钟 → 拍照批改 / 线上答疑 → 错题集。
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, Clipboard, Clock3, FileText, Loader2, Paperclip, Pause, Play, Plus, RotateCcw, Send, X } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, TintButton } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import { VoiceInput, VoiceTextarea } from "./VoiceInput";
import TutorCheckResult from "./TutorCheckResult";
import { TUTOR_ATTACHMENT_ACCEPT, uploadTutorAttachment } from "./tutorAttachments";
import {
  addPoints, bumpCompetency, formatTutorTime, localEstimate, markStreak, todayAssignments, tutorTodayKey, useTutorState, TUTOR_SUBJECTS, TUTOR_TYPES, POINT_RULES,
} from "./useTutorState";
import {
  POMODORO_FOCUS_MS,
  createPomodoro,
  formatPomodoroClock,
  normalizePomodoro,
  pausePomodoro,
  pomodoroFocusMs,
  pomodoroModeLabel,
  pomodoroProgress,
  pomodoroRemainingMs,
  resetPomodoro,
  resumePomodoro,
  skipPomodoro,
} from "@/lib/pomodoro";

const RING_RADIUS = 70;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// 检查历史只保留计数、照片和精简摘要；错题明细已单独进入错题集，
// 避免 20 条检查的坐标和长文本把搭子状态撑过接口上限。
function compactCheckReport(report) {
  const source = report && typeof report === "object" ? report : {};
  return {
    summary: String(source.summary || "").slice(0, 160),
    score: source.score ?? null,
    total_count: source.total_count ?? null,
    correct_count: source.correct_count ?? null,
    wrong_count: source.wrong_count ?? null,
    accuracy: source.accuracy ?? null,
    image_url: source.image_url || "",
    marks: Array.isArray(source.marks) ? source.marks : [],
  };
}


export default function TutorHomeworkPanel({ buddy, profile, tint }) {
  const { tutor, update } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const accent = tint?.[2] || "#356456";
  const [subject, setSubject] = useState("数学");
  const [type, setType] = useState("课后作业");
  const [content, setContent] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [minutesInput, setMinutesInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [timerHidden, setTimerHidden] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [checkingId, setCheckingId] = useState("");
  const [report, setReport] = useState(null);
  const [viewer, setViewer] = useState(null);
  const [qaFor, setQaFor] = useState("");
  const [qaQuestion, setQaQuestion] = useState("");
  const [qaAttachment, setQaAttachment] = useState(null);
  const [qaUploading, setQaUploading] = useState(false);
  const [qaAnswer, setQaAnswer] = useState(null);
  const [qaLoading, setQaLoading] = useState(false);
  const qaCost = qaAttachment?.isImage ? POINT_RULES.askPhotoCost : POINT_RULES.askTextCost;
  const qaUploadSeq = useRef(0);
  const today = todayAssignments(tutor);
  const storedPomodoro = tutor.pomodoro && typeof tutor.pomodoro === "object" && tutor.pomodoro.assignmentId
    ? tutor.pomodoro
    : null;
  // 番茄钟状态持久化在搭子状态里；剩余时间由墙钟时间戳实时推导，
  // 所以切到后台、刷新页面或切走再回来都继续走。
  const pomodoro = useMemo(() => normalizePomodoro(storedPomodoro, nowTick), [storedPomodoro, nowTick]);
  const activeId = pomodoro?.assignmentId || "";
  const activeItem = activeId
    ? today.find((item) => item.id === activeId && item.status !== "done") || null
    : null;
  const wrongBook = Array.isArray(tutor.wrong_book) ? tutor.wrong_book : [];
  const unresolvedWrong = wrongBook.filter((item) => !item.resolved);

  const autoEstimate = useMemo(
    () => localEstimate({ grade, subject, type, quantity, difficulty: 2, material: content }),
    [grade, subject, type, quantity, content]
  );

  useEffect(() => {
    if (!activeItem || !pomodoro?.running) return undefined;
    setNowTick(Date.now());
    const interval = window.setInterval(() => setNowTick(Date.now()), 500);
    const syncNow = () => setNowTick(Date.now());
    const onVisibility = () => {
      if (!document.hidden) syncNow();
    };
    window.addEventListener("focus", syncNow);
    window.addEventListener("pageshow", syncNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncNow);
      window.removeEventListener("pageshow", syncNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeItem?.id, pomodoro?.running]);

  // 到点自动切换与提醒由搭子空间层的 TutorPomodoroWatcher 统一处理，
  // 这里只负责展示和用户操作，避免离开本板块时计时中断。
  const commitTimer = (next, ts = Date.now()) => {
    if (!next) return;
    setNowTick(ts);
    update({ ...tutor, pomodoro: next });
  };

  const startPomodoro = (item) => {
    const ts = Date.now();
    if (activeId === item.id && pomodoro) {
      if (timerHidden) {
        setTimerHidden(false);
        return;
      }
      const next = pomodoro.running ? pausePomodoro(pomodoro, ts) : resumePomodoro(pomodoro, ts);
      commitTimer(next, ts);
      return;
    }
    const next = createPomodoro(item.id, ts);
    setTimerHidden(false);
    setQaFor("");
    setQaAnswer(null);
    setNowTick(ts);
    update({
      ...tutor,
      pomodoro: next,
      assignments: tutor.assignments.map((entry) => entry.id === item.id ? { ...entry, status: "doing", started_at: entry.started_at || new Date(ts).toISOString() } : entry),
    });
  };

  const toggleTimer = () => {
    if (!pomodoro || !activeItem) return;
    const ts = Date.now();
    const next = pomodoro.running ? pausePomodoro(pomodoro, ts) : resumePomodoro(pomodoro, ts);
    commitTimer(next, ts);
  };

  const jumpTimer = () => {
    if (!pomodoro || !activeItem) return;
    const ts = Date.now();
    const next = skipPomodoro(pomodoro, ts);
    commitTimer(next, ts);
    toast.info(next?.mode === "focus" ? "已跳到下一段专注" : "已跳到休息");
  };

  const restartTimer = () => {
    if (!pomodoro || !activeItem) return;
    const ts = Date.now();
    const next = resetPomodoro(pomodoro, ts);
    commitTimer(next, ts);
    toast.info("番茄钟已重置");
  };

  const addAssignment = async () => {
    const text = content.trim();
    if (!text) {
      toast.info("先写一句作业内容");
      return;
    }
    if (adding) return;
    setAdding(true);
    const base = { subject, title: text.slice(0, 80), type, material: text.slice(0, 40), quantity: Number(quantity) || 1, difficulty: 2 };
    let estimated = Number(minutesInput) > 0 ? Math.round(Number(minutesInput)) : localEstimate({ grade, ...base });
    if (!(Number(minutesInput) > 0)) {
      try {
        const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/estimate`, {
          method: "POST",
          body: { grade, assignments: [base] },
        });
        estimated = data.plan?.items?.[0]?.estimated_minutes || estimated;
      } catch (_error) {
        // 后台估时不可用时用本地规则，不阻断录入
      }
    }
    const item = {
      ...base,
      id: `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      date: tutorTodayKey(),
      estimated_minutes: Math.max(5, Math.min(120, estimated)),
      status: "todo",
      order: today.length + 1,
      created_at: new Date().toISOString(),
    };
    update({ ...tutor, grade, assignments: [...tutor.assignments, item] });
    setContent("");
    setQuantity(1);
    setMinutesInput("");
    toast.success(`已加入，预计 ${formatTutorTime(item.estimated_minutes)}`);
    setAdding(false);
  };

  const finishAssignment = (item) => {
    const current = tutor.assignments.find((entry) => entry.id === item.id);
    if (current?.status === "done") return;
    const ts = Date.now();
    const activeTimer = storedPomodoro && storedPomodoro.assignmentId === item.id
      ? normalizePomodoro(storedPomodoro, ts)
      : null;
    const focusedMs = activeTimer ? pomodoroFocusMs(activeTimer, ts) : 0;
    const usedTimer = focusedMs > 0;
    const elapsedMinutes = usedTimer ? Math.max(1, Math.round(focusedMs / 60000)) : Number(item.estimated_minutes) || 1;
    const early = usedTimer && focusedMs >= 60000 && elapsedMinutes < Number(item.estimated_minutes || 0);
    let next = {
      ...tutor,
      ...(activeTimer ? { pomodoro: null } : {}),
      assignments: tutor.assignments.map((entry) => entry.id === item.id ? { ...entry, status: "done", actual_minutes: elapsedMinutes, completed_at: new Date(ts).toISOString() } : entry),
    };
    next = addPoints(next, POINT_RULES.complete + (early ? POINT_RULES.onTimeBonus : 0), early ? "按时完成作业" : "完成作业");
    const todayKey = tutorTodayKey();
    const allDone = next.assignments.filter((entry) => entry.date === todayKey).every((entry) => entry.status === "done");
    if (allDone && next.daily_all_date !== todayKey) {
      next = addPoints(next, POINT_RULES.dailyAll, "今日作业全部完成");
      next = { ...next, daily_all_date: todayKey };
    }
    next = bumpCompetency(next, "action");
    next = markStreak(next);
    update(next);
    if (activeTimer) {
      setTimerHidden(false);
      setNowTick(ts);
    }
    toast.success(`完成，+${POINT_RULES.complete + (early ? POINT_RULES.onTimeBonus : 0)} 积分`);
  };

  const rateQuality = (item, level) => {
    const current = tutor.assignments.find((entry) => entry.id === item.id);
    if (!current || current.quality) return;
    const bonus = level === "great" ? POINT_RULES.qualityGreat : level === "good" ? POINT_RULES.qualityGood : POINT_RULES.qualityDone;
    const label = level === "great" ? "超棒" : level === "good" ? "不错" : "完成了";
    let next = addPoints(tutor, bonus, `作业质量自评：${label}`);
    next = {
      ...next,
      assignments: next.assignments.map((entry) => entry.id === item.id ? { ...entry, quality: level, quality_points: bonus } : entry),
    };
    update(next);
    toast.success(`自评「${label}」，+${bonus} 积分`);
  };

  const uploadAndCheck = async (item, fileList) => {
    const file = fileList?.[0];
    if (!file || checkingId) return;
    if (tutor.parent?.allow_check === false) {
      toast.info("家长暂时关闭了自主拍照检查");
      return;
    }
    if (Number(tutor.points) < POINT_RULES.checkCost) {
      toast.info(`作业检查需要 ${POINT_RULES.checkCost} 积分`);
      return;
    }
    setCheckingId(item.id);
    setReport(null);
    try {
      const uploaded = await uploadTutorAttachment(file);
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/check`, {
        method: "POST",
        body: { grade, subject: item.subject, assignment: item.title, image_url: uploaded.url },
      });
      const checkedReport = { ...(data.report || {}), image_url: uploaded.url };
      let next = addPoints(tutor, -POINT_RULES.checkCost, "作业检查");
      const score = Number(data.report?.score);
      const firstCheck = !(tutor.checks || []).some((entry) => entry.assignmentId === item.id);
      if (firstCheck && Number.isFinite(score) && score >= 90) next = addPoints(next, POINT_RULES.checkGood, "作业检查表现好");
      else if (firstCheck && Number.isFinite(score) && score >= 70) next = addPoints(next, POINT_RULES.checkImprove, "作业检查有进步");
      next = bumpCompetency(next, "issue");
      const existing = new Set((next.wrong_book || []).map((wrong) => `${wrong.assignmentId}::${wrong.detail}`));
      const wrongItems = (data.report?.issues || [])
        .filter((issue) => issue.index !== "自查" && (issue.detail || issue.hint) && !existing.has(`${item.id}::${issue.detail || issue.hint}`))
        .map((issue, index) => ({
          id: `wrong_${Date.now().toString(36)}_${index}`,
          at: new Date().toISOString(),
          assignmentId: item.id,
          subject: item.subject,
          assignmentTitle: item.title,
          type: issue.type || "检查",
          detail: issue.detail || issue.hint,
          correction: issue.correction || "",
          hint: issue.hint || "",
          resolved: false,
        }));
      // 逐题坐标只保留最近一次检查：历史记录留下计数和照片，避免搭子状态被坐标撑爆
      const archivedChecks = (next.checks || []).map((entry) => {
        if (!entry?.report) return entry;
        return { ...entry, report: { ...compactCheckReport(entry.report), marks: [] } };
      });
      next = {
        ...next,
        wrong_book: [...wrongItems, ...(next.wrong_book || [])].slice(0, 30),
        checks: [{ id: `check_${Date.now().toString(36)}`, assignmentId: item.id, at: new Date().toISOString(), report: compactCheckReport(checkedReport) }, ...archivedChecks].slice(0, 20),
        assignments: next.assignments.map((entry) => entry.id === item.id ? { ...entry, checked: true } : entry),
      };
      update(next);
      setReport({ item, ...checkedReport });
      // 批改完成就立刻把带标注的照片呈现出来；即使这次没有识别到题目，也让用户看到原图
      setViewer({ image_url: uploaded.url, report: checkedReport, assignment: item.title });
      const total = Number(checkedReport.total_count);
      const correct = Number(checkedReport.correct_count);
      toast.success(
        Number.isFinite(total) && total > 0
          ? `检查完成：识别 ${total} 道，正确 ${Number.isFinite(correct) ? correct : "—"} 道`
          : (wrongItems.length > 0 ? `检查完成，${wrongItems.length} 道已加入错题集` : "检查完成，没有发现明显问题")
      );
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "作业检查暂时没有完成");
    } finally {
      setCheckingId("");
    }
  };

  const toggleQa = (itemId) => {
    qaUploadSeq.current += 1;
    setQaUploading(false);
    if (qaFor === itemId) {
      setQaFor("");
      return;
    }
    setQaFor(itemId);
    setQaQuestion("");
    setQaAttachment(null);
  };

  const uploadQaAttachment = async (fileList) => {
    const file = fileList?.[0];
    if (!file || qaUploading || qaLoading) return;
    const seq = qaUploadSeq.current + 1;
    qaUploadSeq.current = seq;
    setQaUploading(true);
    try {
      const attachment = await uploadTutorAttachment(file);
      if (seq !== qaUploadSeq.current) return;
      setQaAttachment(attachment);
      toast.success(attachment.isImage ? "图片已就绪" : "文件已上传，会先读取内容再回答");
    } catch (error) {
      if (seq !== qaUploadSeq.current) return;
      toast.error(error?.data?.message || error?.message || "上传失败");
    } finally {
      if (seq === qaUploadSeq.current) setQaUploading(false);
    }
  };

  const handleQaPaste = (event) => {
    const files = Array.from(event.clipboardData?.files || []);
    if (files.length === 0) {
      for (const item of Array.from(event.clipboardData?.items || [])) {
        if (item.kind !== "file") continue;
        const file = item.getAsFile?.();
        if (file) files.push(file);
      }
    }
    if (files.length === 0) return;
    event.preventDefault();
    uploadQaAttachment(files);
  };

  const pasteFromClipboard = async () => {
    if (qaUploading || qaLoading) return;
    if (!navigator.clipboard?.read) {
      toast.info("可以直接在输入框里粘贴文字或截图");
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith("image/"));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], `粘贴图片_${Date.now()}.png`, { type: imageType });
          await uploadQaAttachment([file]);
          return;
        }
      }
      for (const item of items) {
        if (!item.types.includes("text/plain")) continue;
        const blob = await item.getType("text/plain");
        const text = String(await blob.text() || "").trim();
        if (text) {
          setQaQuestion((previous) => `${previous}${previous ? "\n" : ""}${text}`.slice(0, 500));
          return;
        }
      }
      toast.info("剪贴板里没有可粘贴的文字或图片");
    } catch (_error) {
      toast.info("浏览器没有允许读取剪贴板，可以直接在输入框里粘贴");
    }
  };

  const askAboutAssignment = async (item) => {
    const text = qaQuestion.trim();
    const attachment = qaAttachment;
    if (!text && !attachment) {
      toast.info("先写一句想问什么，或拍一张题、粘贴截图/文件");
      return;
    }
    if (tutor.parent?.allow_ask === false) {
      toast.info("家长暂时关闭了自主答疑");
      return;
    }
    const cost = attachment?.isImage ? POINT_RULES.askPhotoCost : POINT_RULES.askTextCost;
    if (Number(tutor.points) < cost) {
      toast.info(`这次需要 ${cost} 积分`);
      return;
    }
    if (qaLoading || qaUploading) return;
    setQaLoading(true);
    setQaAnswer(null);
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/ask`, {
        method: "POST",
        body: {
          grade,
          subject: item.subject,
          question: text ? `${item.title}：${text}` : `${item.title}：请帮我看看这道题`,
          image_url: attachment?.isImage ? attachment.url : "",
          file_url: attachment && !attachment.isImage ? attachment.url : "",
          file_name: attachment?.name || "",
          file_type: attachment?.type || "",
        },
      });
      let next = addPoints(tutor, -cost, attachment ? "作业拍照/文件答疑" : "作业线上答疑");
      next = bumpCompetency(next, "issue");
      next = {
        ...next,
        interactions: [{
          id: `ask_${Date.now().toString(36)}`,
          at: new Date().toISOString(),
          category: "作业答疑",
          title: item.title,
          question: text.slice(0, 120),
          attachment: attachment?.name || "",
        }, ...(next.interactions || [])].slice(0, 30),
      };
      update(next);
      setQaAnswer({ itemId: item.id, ...data.answer });
      setQaQuestion("");
      setQaAttachment(null);
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "答疑暂时没有完成");
    } finally {
      setQaLoading(false);
    }
  };

  const resolveWrong = (wrongId) => {
    update({
      ...tutor,
      wrong_book: (tutor.wrong_book || []).map((item) => item.id === wrongId ? { ...item, resolved: true, resolved_at: new Date().toISOString() } : item),
    });
  };

  const totalEstimated = today.reduce((sum, item) => sum + Number(item.estimated_minutes || 0), 0);
  const timerRemaining = pomodoro ? pomodoroRemainingMs(pomodoro, nowTick) : 0;
  const timerProgress = pomodoro ? pomodoroProgress(pomodoro, nowTick) : 0;
  const timerFocusMs = pomodoro && activeItem ? pomodoroFocusMs(pomodoro, nowTick) : 0;
  const timerPhaseMinutes = Math.round((pomodoro?.durationMs || POMODORO_FOCUS_MS) / 60000);

  return (
    <div className="space-y-2.5">
      <PanelCard>
        <SectionTitle icon={Plus} extra={<Badge tone="indigo">智能估时 · 快速录入</Badge>}>录入作业</SectionTitle>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {TUTOR_SUBJECTS.map((item) => (
            <button key={item} type="button" onClick={() => setSubject(item)} className={`rounded-xl px-2 py-1.5 text-[10px] font-medium ${subject === item ? "bg-[#356456] text-white" : "bg-[#faf9f7] text-stone-600"}`}>{item}</button>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {TUTOR_TYPES.map((item) => (
            <button key={item} type="button" onClick={() => setType(item)} className={`rounded-full border px-2 py-0.5 text-[8px] ${type === item ? "border-[#356456] bg-[#eef5f1] text-[#356456]" : "border-stone-200 text-stone-500"}`}>{item}</button>
          ))}
        </div>
        <div className="mt-2">
          <VoiceInput
            value={content}
            onChange={(value) => setContent(value.slice(0, 80))}
            maxLength={80}
            placeholder="一句话写作业，如：练习册 P20 应用题"
            inputClassName="text-[11px]"
            voiceSize="xs"
          />
        </div>
        <div className="mt-1.5 flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="text-[8px] text-stone-400">数量（页/题）</span>
            <input type="number" min="1" max="30" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="mt-0.5 w-16 rounded-xl border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#356456]" />
          </label>
          <label className="block">
            <span className="text-[8px] text-stone-400">预计分钟</span>
            <input type="number" min="5" max="120" value={minutesInput} onChange={(event) => setMinutesInput(event.target.value)} placeholder={String(autoEstimate)} className="mt-0.5 w-20 rounded-xl border border-stone-200 px-2 py-1.5 text-[10px] outline-none focus:border-[#356456]" />
          </label>
          <div className="min-w-0 flex-1 rounded-lg bg-[#eef5f1] px-2 py-1.5 text-[9px] leading-4 text-[#356456]">
            预计 {formatTutorTime(Number(minutesInput) > 0 ? Number(minutesInput) : autoEstimate)} · 可手动改
          </div>
          <TintButton tint={tint} onClick={addAssignment} disabled={adding || !content.trim()} className="!min-h-[34px] !px-3 text-[10px]">
            {adding ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Plus className="mr-1 h-3 w-3" />}
            {adding ? "加入中…" : "加入今天"}
          </TintButton>
        </div>
      </PanelCard>

      {activeItem && pomodoro && !timerHidden && (
        <PanelCard>
          <div className="flex items-center justify-between gap-2">
            <SectionTitle icon={Clock3} extra={<Badge tone={pomodoro.mode === "focus" ? "indigo" : "emerald"}>{pomodoroModeLabel(pomodoro.mode)}</Badge>}>番茄钟 · {activeItem.title}</SectionTitle>
            <button type="button" onClick={() => setTimerHidden(true)} className="text-[8px] text-stone-400">收起</button>
          </div>
          <div className="mt-1 flex flex-col items-center">
            <div className="relative h-[170px] w-[170px]">
              <svg width="170" height="170" viewBox="0 0 170 170">
                <circle cx="85" cy="85" r={RING_RADIUS} fill="none" stroke="#eef0f3" strokeWidth="10" />
                <circle
                  cx="85"
                  cy="85"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={accent}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={RING_CIRCUMFERENCE * (1 - timerProgress)}
                  transform="rotate(-90 85 85)"
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-[32px] font-semibold tabular-nums text-stone-800">{formatPomodoroClock(timerRemaining)}</div>
                <div className="text-[8px] text-stone-400">
                  {pomodoroModeLabel(pomodoro.mode)} {timerPhaseMinutes} 分钟 · 已专注 {Math.floor(timerFocusMs / 60000)} 分
                  {pomodoro.completedFocusSessions > 0 ? ` · 完成 ${pomodoro.completedFocusSessions} 个` : ""}
                </div>
              </div>
            </div>
            <div className="mt-1 flex flex-wrap justify-center gap-1.5">
              <button type="button" onClick={toggleTimer} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-600">
                {pomodoro.running ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />} {pomodoro.running ? "暂停" : "继续"}
              </button>
              <button type="button" onClick={jumpTimer} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">跳到下一段</button>
              <button type="button" onClick={restartTimer} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">
                <RotateCcw className="h-2.5 w-2.5" /> 重置
              </button>
              <button type="button" onClick={() => finishAssignment(activeItem)} className="rounded-full bg-[#356456] px-2.5 py-1 text-[9px] font-medium text-white">写完了，打卡</button>
            </div>
          </div>
        </PanelCard>
      )}

      <PanelCard>
        <SectionTitle icon={Clock3} extra={<span className="text-[8px] text-stone-400">{today.length} 项 · 预计 {formatTutorTime(totalEstimated)}</span>}>作业清单</SectionTitle>
        {today.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center text-[9px] text-stone-400">先录入一项作业，再开始一个番茄钟。</p>
        ) : (
          <div className="mt-1.5 space-y-1.5">
            {today.map((item) => {
              const lastCheck = (tutor.checks || []).find((entry) => entry.assignmentId === item.id);
              const priorMinutes = (tutor.assignments || [])
                .filter((entry) => entry.id !== item.id && entry.status === "done" && entry.subject === item.subject && entry.title === item.title && Number(entry.actual_minutes) > 0)
                .map((entry) => Number(entry.actual_minutes));
              const bestMinutes = priorMinutes.length > 0 ? Math.min(...priorMinutes) : 0;
              const beatBest = item.status === "done" && Number(item.actual_minutes) > 0 && (!bestMinutes || Number(item.actual_minutes) < bestMinutes);
              return (
              <div key={item.id} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-medium text-stone-700">{item.title}</span>
                      <Badge>{item.subject}</Badge>
                      {item.checked && (
                        lastCheck?.report?.image_url ? (
                          <button
                            type="button"
                            title="查看拍照批改结果"
                            onClick={() => setViewer({ image_url: lastCheck.report.image_url, report: lastCheck.report, assignment: item.title })}
                            className="inline-flex rounded-full transition-opacity hover:opacity-80"
                          >
                            <Badge tone="emerald">已检查{lastCheck.report.score != null ? ` ${lastCheck.report.score} 分` : ""} · 看照片</Badge>
                          </button>
                        ) : (
                          <Badge tone="emerald">已检查{lastCheck?.report?.score != null ? ` ${lastCheck.report.score} 分` : ""}</Badge>
                        )
                      )}
                    </div>
                    <div className="mt-0.5 text-[8px] text-stone-400">
                      {item.type} · 预计 {formatTutorTime(item.estimated_minutes)}{item.actual_minutes ? ` · 实际 ${formatTutorTime(item.actual_minutes)}` : ""}
                      {beatBest ? " · 刷新自己的最佳" : bestMinutes ? ` · 自己最佳 ${formatTutorTime(bestMinutes)}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {item.status !== "done" ? (
                      <>
                        <button type="button" onClick={() => startPomodoro(item)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500">
                          {activeId === item.id && pomodoro?.running ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                          {activeId === item.id && pomodoro
                            ? `${pomodoroModeLabel(pomodoro.mode)} ${formatPomodoroClock(timerRemaining)}`
                            : "番茄钟"}
                        </button>
                        <button type="button" onClick={() => finishAssignment(item)} className="rounded-full bg-[#eef5f1] px-2 py-1 text-[8px] text-[#356456]">直接完成</button>
                      </>
                    ) : <span className="inline-flex items-center gap-1 text-[8px] text-emerald-600"><CheckCircle2 className="h-3 w-3" /> 已完成</span>}
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500">
                      {checkingId === item.id ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Camera className="h-2.5 w-2.5" />}
                      {checkingId === item.id ? "批改中" : "拍照批改"}
                      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { uploadAndCheck(item, event.target.files); event.target.value = ""; }} />
                    </label>
                    <button type="button" onClick={() => toggleQa(item.id)} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-[#384877]">
                      <Send className="h-2.5 w-2.5" /> 线上答疑
                    </button>
                  </div>
                </div>

                {item.status === "done" && !item.quality && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg bg-[#faf9f7] px-2 py-1.5">
                    <span className="text-[8px] text-stone-500">完成得怎么样？</span>
                    {[
                      { key: "great", label: "超棒", emoji: "🤩", bonus: POINT_RULES.qualityGreat },
                      { key: "good", label: "不错", emoji: "😊", bonus: POINT_RULES.qualityGood },
                      { key: "done", label: "完成了", emoji: "💪", bonus: POINT_RULES.qualityDone },
                    ].map((option) => (
                      <button key={option.key} type="button" onClick={() => rateQuality(item, option.key)} className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8px] text-stone-600">
                        {option.emoji} {option.label} +{option.bonus}
                      </button>
                    ))}
                  </div>
                )}
                {item.quality && <div className="mt-1 text-[8px] text-emerald-600">自评：{item.quality === "great" ? "超棒" : item.quality === "good" ? "不错" : "完成了"} · +{item.quality_points}</div>}

                {qaFor === item.id && (
                  <div className="mt-2 rounded-xl bg-[#f7f9fd] px-2.5 py-2" onPaste={handleQaPaste}>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="text-[8px] tracking-widest text-[#4d6180]">针对这项作业提问 · 本次 {qaCost} 积分</div>
                      <span className="text-[7px] text-stone-400">{qaUploading ? "附件上传中…" : qaAttachment?.isImage ? "拍照答疑" : qaAttachment ? "文件答疑" : "文字 / 拍照 / 文件"}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[8px] text-stone-600">
                        <Camera className="h-2.5 w-2.5" /> 拍照
                        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { uploadQaAttachment(event.target.files); event.target.value = ""; }} />
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[8px] text-stone-600">
                        <Paperclip className="h-2.5 w-2.5" /> 上传文件
                        <input type="file" accept={TUTOR_ATTACHMENT_ACCEPT} className="hidden" onChange={(event) => { uploadQaAttachment(event.target.files); event.target.value = ""; }} />
                      </label>
                      <button type="button" onClick={pasteFromClipboard} disabled={qaUploading} className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-1 text-[8px] text-stone-600 disabled:opacity-50">
                        <Clipboard className="h-2.5 w-2.5" /> 粘贴
                      </button>
                      <span className="text-[7px] text-stone-400">支持截图和文字</span>
                    </div>
                    {qaAttachment && (
                      <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-white px-2 py-1.5">
                        {qaAttachment.isImage ? (
                          <img src={qaAttachment.url} alt={qaAttachment.name} className="h-8 w-8 rounded object-cover" />
                        ) : (
                          <span className="flex h-8 w-8 items-center justify-center rounded bg-stone-100 text-stone-400"><FileText className="h-3.5 w-3.5" /></span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-[8px] text-stone-500">{qaAttachment.name}</span>
                        <button type="button" onClick={() => setQaAttachment(null)} aria-label="移除附件" className="rounded-full p-0.5 text-stone-400 hover:text-stone-600"><X className="h-3 w-3" /></button>
                      </div>
                    )}
                    <VoiceTextarea
                      value={qaQuestion}
                      onChange={(value) => setQaQuestion(value.slice(0, 500))}
                      rows={2}
                      maxLength={500}
                      placeholder="例如：这道应用题为什么先算括号？也可以直接粘贴题目文字或截图…"
                      className="mt-1"
                      inputClassName="text-[10px] leading-5"
                      voiceSize="xs"
                    />
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <span className="text-[7px] text-stone-400">只拍题目，避开姓名与学校</span>
                      <button type="button" onClick={() => askAboutAssignment(item)} disabled={qaLoading || qaUploading || tutor.parent?.allow_ask === false} className="inline-flex items-center gap-1 rounded-full bg-[#384877] px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50">
                        {qaLoading ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Send className="h-2.5 w-2.5" />} {qaLoading ? "答疑中…" : qaAttachment?.isImage ? "拍题答疑" : qaAttachment ? "文件答疑" : "问一问"}
                      </button>
                    </div>
                    {qaAnswer?.itemId === item.id && (
                      <div className="mt-1.5 rounded-lg bg-white px-2 py-1.5">
                        <div className="text-[10px] font-medium text-stone-800">{qaAnswer.title}</div>
                        <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{qaAnswer.answer}</p>
                        {qaAnswer.steps?.length > 0 && <p className="mt-0.5 text-[8px] leading-4 text-stone-500">思路：{qaAnswer.steps.slice(0, 3).join("；")}</p>}
                        {qaAnswer.life_example && <p className="mt-0.5 text-[8px] leading-4 text-[#356456]">生活里：{qaAnswer.life_example}</p>}
                      </div>
                    )}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        )}
        <p className="mt-1.5 text-[8px] leading-4 text-stone-400">25 分钟专注 + 5 分钟休息；完成、按时、自评与检查都会积累积分。拍照只拍作业页，避开正脸、姓名和学校。</p>
        {tutor.parent?.allow_check === false && <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[8px] leading-4 text-amber-700">家长暂时关闭了自主拍照批改。</p>}
      </PanelCard>

      {report && (
        <PanelCard>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="indigo">作业检查</Badge>
            {report.score != null && <Badge tone={report.score >= 90 ? "emerald" : "amber"}>{report.score} 分</Badge>}
            {report.total_count != null && (
              <Badge tone={report.wrong_count > 0 ? "amber" : "emerald"}>
                识别 {report.total_count} 道 · 正确 {report.correct_count ?? "—"} 道
              </Badge>
            )}
            {report.issues?.length > 0 && <Badge tone="rose">{report.issues.length} 处待订正</Badge>}
            {report.image_url && (
              <button
                type="button"
                onClick={() => setViewer({ image_url: report.image_url, report, assignment: report.item?.title })}
                className="rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-2 py-0.5 text-[9px] font-medium text-[#384877] transition-colors hover:bg-[#e9eefb]"
              >
                看批改照片
              </button>
            )}
          </div>
          <p className="mt-1 text-[10px] leading-5 text-stone-700">{report.summary}</p>
          {report.issues?.length > 0 && (
            <div className="mt-1.5 space-y-1">
              {report.issues.slice(0, 5).map((issue, index) => (
                <div key={`${issue.index}-${index}`} className="rounded-lg bg-[#faf9f7] px-2 py-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge tone="amber">{issue.type || "检查"}</Badge>
                    {issue.index && <span className="text-[8px] text-stone-400">{issue.index}</span>}
                  </div>
                  <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{issue.detail}</p>
                  {issue.correction && <p className="text-[8px] leading-4 text-stone-500">修改：{issue.correction}</p>}
                </div>
              ))}
            </div>
          )}
          {report.encouragement && <p className="mt-1.5 rounded-lg bg-[#eef5f1] px-2 py-1.5 text-[9px] leading-4 text-[#356456]">{report.encouragement}</p>}
        </PanelCard>
      )}

      <PanelCard>
        <SectionTitle icon={RotateCcw} extra={<span className="text-[8px] text-stone-400">{unresolvedWrong.length} 道待订正 · 共 {wrongBook.length} 道</span>}>错题集</SectionTitle>
        {wrongBook.length === 0 ? (
          <p className="mt-2 text-[9px] text-stone-400">拍照批改后，发现的问题会自动收进这里。</p>
        ) : (
          <div className="mt-1.5 space-y-1">
            {wrongBook.slice(0, 6).map((wrong) => (
              <div key={wrong.id} className={`rounded-xl border px-2.5 py-1.5 ${wrong.resolved ? "border-stone-100 bg-stone-50 opacity-70" : "border-amber-100 bg-white"}`}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1">
                    <Badge tone={wrong.resolved ? "emerald" : "amber"}>{wrong.resolved ? "已订正" : wrong.type}</Badge>
                    <span className="truncate text-[9px] text-stone-600">{wrong.assignmentTitle}</span>
                  </div>
                  {!wrong.resolved && <button type="button" onClick={() => resolveWrong(wrong.id)} className="rounded-full border border-emerald-200 px-2 py-0.5 text-[8px] text-emerald-700">标为已订正</button>}
                </div>
                <p className="mt-0.5 text-[9px] leading-4 text-stone-600">{wrong.detail}</p>
                {(wrong.correction || wrong.hint) && <p className="text-[8px] leading-4 text-stone-400">{[wrong.correction, wrong.hint].filter(Boolean).join(" · ")}</p>}
              </div>
            ))}
          </div>
        )}
      </PanelCard>

      <TutorCheckResult
        open={Boolean(viewer)}
        imageUrl={viewer?.image_url}
        report={viewer?.report}
        assignment={viewer?.assignment}
        tint={tint}
        onClose={() => setViewer(null)}
      />
    </div>
  );
}
