// 学习搭子 · 学习计划：粘贴文字或上传图片 / PDF / Word / Excel / TXT / Markdown，
// 识别后先校对任务（日期、时间、内容、时长），再写入计划；支持月历查看、
// 完成/部分/跳过打卡、改期、删除，以及「进度快了」提前和「进度慢了」一键顺延。
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock, CalendarDays, ChevronLeft, ChevronRight, FileText, FileUp, FastForward,
  Loader2, Plus, Sparkles, Trash2, Upload,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import PlanTaskList from "@/components/study/PlanTaskList";
import { useCheckins, useCreateCheckin } from "@/components/checkins/useCheckins";
import { useBuddyState } from "./shared";
import {
  STUDY_PLAN_MAX_TASKS,
  addPlanDays,
  deletePlanTask,
  flexPlanSchedule,
  mergePlanTasks,
  movePlanTask,
  parsePlanTextWithMeta,
  planTaskProgress,
  sanitizeStudyPlan,
  sortPlanTasks,
  studyPlanDateKey,
  updatePlanTaskStatus,
  validPlanDateKey,
} from "@/lib/studyPlan";
import { cn } from "@/lib/utils";

const pad2 = (value) => String(value).padStart(2, "0");

function isImageFile(file) {
  return Boolean(file) && (String(file.type || "").startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(String(file.name || "")));
}

function formatDayLabel(dateKey) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long", timeZone: "UTC" });
}

function monthLabelOf(monthKey) {
  const date = new Date(`${monthKey}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return monthKey;
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "long", timeZone: "UTC" });
}

function shiftMonth(monthKey, amount) {
  const date = new Date(`${monthKey}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return monthKey;
  date.setUTCMonth(date.getUTCMonth() + amount);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-01`;
}

function normalizeEditableDraft(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    title: String(source.title || "").slice(0, 120),
    date: validPlanDateKey(source.date) || studyPlanDateKey(),
    time: /^\d{2}:\d{2}$/.test(String(source.time || "")) ? source.time : "",
    duration: Math.max(5, Math.min(720, Math.round(Number(source.duration) || 25))),
    details: String(source.details || "").slice(0, 300),
  };
}

function FieldLabel({ children }) {
  return <span className="text-[9px] tracking-wide text-stone-400">{children}</span>;
}

export default function StudyPlanPanel({ tint, projectTask = null }) {
  const { state, patch } = useBuddyState("study");
  const today = studyPlanDateKey();
  const plan = useMemo(() => sanitizeStudyPlan(state?.study_plan, today), [state?.study_plan, today]);
  const accent = tint?.[2] || "#384877";

  const isCheckin = projectTask?.category === "checkin";
  const { data: checkinData } = useCheckins(projectTask?.id || "", { enabled: isCheckin && Boolean(projectTask) });
  const createCheckin = useCreateCheckin(projectTask?.id || "");
  const todayDone = Boolean(checkinData?.done_today);

  const [startDate, setStartDate] = useState(plan.settings.start_date || today);
  const [perDay, setPerDay] = useState(plan.settings.per_day || 2);
  const [dayStart, setDayStart] = useState(plan.settings.day_start || "19:00");
  const [defaultDuration, setDefaultDuration] = useState(plan.settings.default_duration || 25);
  const [importerOpen, setImporterOpen] = useState(true);
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState([]);
  const [draftSource, setDraftSource] = useState("text");
  const [extractedText, setExtractedText] = useState("");
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(`${today.slice(0, 7)}-01`);
  const fileInputRef = useRef(null);
  const dragRef = useRef(false);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const scheduleOptions = {
    start_date: validPlanDateKey(startDate) || today,
    per_day: perDay,
    day_start: dayStart,
    default_duration: defaultDuration,
  };

  const chooseFile = (nextFile) => {
    if (!nextFile) {
      setFile(null);
      setPreviewUrl("");
      return;
    }
    if (nextFile.size > 25 * 1024 * 1024) {
      setError("文件不能超过 25MB，请压缩或拆成几份后再上传。");
      return;
    }
    setFile(nextFile);
    setError("");
    setNotice("");
    if (isImageFile(nextFile)) setPreviewUrl(URL.createObjectURL(nextFile));
    else setPreviewUrl("");
  };

  const parseText = () => {
    const source = text.trim();
    if (!source) {
      setError("先粘贴学习计划内容，或上传图片 / 文档。");
      return;
    }
    setError("");
    const parsed = parsePlanTextWithMeta(source, scheduleOptions.start_date, scheduleOptions.per_day, {
      dayStart: scheduleOptions.day_start,
      defaultDuration: scheduleOptions.default_duration,
    });
    if (parsed.drafts.length === 0) {
      setError("没有从文字里识别出任务。可以每行写一项，并附上日期、时间或时长。");
      return;
    }
    setDrafts(parsed.drafts.map(normalizeEditableDraft));
    setDraftSource("text");
    setExtractedText("");
    setNotice(`从文字整理出 ${parsed.drafts.length} 项任务，已排好缺失的日期和时间，请先校对再写入。`);
  };

  const recognizeFile = async () => {
    if (!file || busy) {
      if (!file) setError("先选择手写照片、表格或学习文档。");
      return;
    }
    if (busy) return;
    setError("");
    setNotice("");
    try {
      setBusy("upload");
      setStatusText("正在上传文件…");
      const form = new FormData();
      form.append("file", file);
      const uploaded = await httpRequest("/api/uploads", { method: "POST", body: form });
      setBusy("extract");
      setStatusText(isImageFile(file) ? "正在识别图片里的学习内容…" : "正在读取文档并整理学习安排…");
      const result = await httpRequest("/api/buddies/study/plan/extract", {
        method: "POST",
        body: {
          attachment: {
            url: uploaded.file_url,
            name: uploaded.file_name || file.name,
            type: uploaded.file_type || file.type || "",
          },
          settings: {
            start_date: scheduleOptions.start_date,
            per_day: scheduleOptions.per_day,
            day_start: scheduleOptions.day_start,
            default_duration: scheduleOptions.default_duration,
          },
        },
      });
      const recognized = Array.isArray(result?.drafts) ? result.drafts.map(normalizeEditableDraft) : [];
      if (recognized.length === 0) throw new Error("没有识别出学习任务，可以换一份更清晰的文件或粘贴文字");
      setDrafts(recognized);
      setDraftSource(isImageFile(file) ? "image" : "document");
      setExtractedText(String(result?.text || "").slice(0, 6000));
      if (result?.text) setText(String(result.text).slice(0, 12000));
      setNotice(result?.notice || `识别出 ${recognized.length} 项任务，请先校对再写入。`);
      toast.success(`识别完成，共 ${recognized.length} 项，先校对一下`);
    } catch (err) {
      setError(err?.data?.message || err?.message || "识别失败，可以换一份更清晰的文件，或直接粘贴文字。");
    } finally {
      setBusy("");
      setStatusText("");
    }
  };

  const updateDraft = (index, key, value) => {
    setDrafts((current) => current.map((draft, i) => (i === index ? normalizeEditableDraft({ ...draft, [key]: value }) : draft)));
  };

  const removeDraft = (index) => setDrafts((current) => current.filter((_, i) => i !== index));

  const addManualDraft = () => {
    setDraftSource("manual");
    setImporterOpen(true);
    setDrafts((current) => [
      ...current,
      normalizeEditableDraft({ title: "", date: selectedDate, time: dayStart, duration: defaultDuration, details: "" }),
    ]);
  };

  const importDrafts = () => {
    const valid = drafts
      .map((draft) => normalizeEditableDraft(draft))
      .filter((draft) => draft.title.trim() && validPlanDateKey(draft.date));
    if (valid.length === 0) {
      setError("至少填写一项任务内容和日期。");
      return;
    }
    const now = new Date().toISOString();
    const merged = mergePlanTasks(plan.tasks, valid, {
      source: draftSource || "upload",
      max: STUDY_PLAN_MAX_TASKS,
      now,
    });
    if (merged.added === 0) {
      setError("这些任务已经在计划里了，没有新增任务。");
      return;
    }
    patch({
      study_plan: {
        ...(state?.study_plan && typeof state.study_plan === "object" ? state.study_plan : {}),
        tasks: merged.tasks,
        settings: scheduleOptions,
        source: draftSource || "upload",
        imported_at: now,
        updated_at: now,
      },
    });
    const firstDate = [...valid].map((draft) => draft.date).sort()[0] || today;
    setSelectedDate(firstDate);
    setMonth(`${firstDate.slice(0, 7)}-01`);
    setDrafts([]);
    setText("");
    setFile(null);
    setPreviewUrl("");
    setExtractedText("");
    setNotice("");
    setError("");
    setImporterOpen(false);
    const extraNote = merged.truncated
      ? `（计划最多保留 ${STUDY_PLAN_MAX_TASKS} 项，其余 ${merged.truncated} 项未写入）`
      : merged.skipped
        ? `（跳过 ${merged.skipped} 项重复）`
        : "";
    toast.success(`已将 ${merged.added} 项写入学习计划${extraNote}`);
  };

  const saveTasks = (nextTasks, extra = {}) => {
    patch({
      study_plan: {
        ...(state?.study_plan && typeof state.study_plan === "object" ? state.study_plan : {}),
        tasks: sortPlanTasks(nextTasks),
        settings: plan.settings,
        updated_at: new Date().toISOString(),
        ...extra,
      },
    });
  };

  const changeStatus = (id, status) => {
    const result = updatePlanTaskStatus(plan.tasks, id, status, new Date().toISOString());
    if (!result.task) return;
    saveTasks(result.tasks);
    if (status === "done") toast.success(`「${result.task.title}」完成打卡`);
    else if (status === "partial") toast.success("已记录做了一部分，剩下的可以改期或顺延");
    else if (status === "skipped") toast.info("已跳过这项任务，不算欠账");
    else toast.success("已恢复为待办");
    if (
      status === "done"
      && result.task.date === today
      && isCheckin
      && !todayDone
      && createCheckin?.mutateAsync
    ) {
      createCheckin.mutateAsync({
        note: `完成学习计划：${result.task.title}`.slice(0, 500),
        source: "study_plan",
      }).catch((err) => {
        if (err?.status !== 409 && err?.data?.error !== "ALREADY_CHECKED_TODAY") {
          console.warn("[study/plan] 打卡同步失败:", err?.message || err);
        }
      });
    }
  };

  const handleMove = (id, date) => {
    const result = movePlanTask(plan.tasks, id, date);
    if (!result.changed) return;
    saveTasks(result.tasks);
    toast.success(`已把「${result.task?.title || "任务"}」改到 ${date}`);
  };

  const handleDelete = (id) => {
    const result = deletePlanTask(plan.tasks, id);
    if (!result.changed) return;
    saveTasks(result.tasks);
    toast.success("任务已删除");
  };

  const handleFlex = (mode) => {
    const result = flexPlanSchedule(plan.tasks, selectedDate, mode);
    if (result.changed) {
      saveTasks(result.tasks);
      toast.success(result.message);
    } else {
      toast.info(result.message);
    }
  };

  const calendarDays = useMemo(() => {
    const first = new Date(`${month}T12:00:00Z`);
    const offset = (first.getUTCDay() + 6) % 7;
    const start = addPlanDays(month, -offset);
    return Array.from({ length: 42 }, (_, index) => addPlanDays(start, index));
  }, [month]);

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const task of plan.tasks) {
      if (!map.has(task.date)) map.set(task.date, []);
      map.get(task.date).push(task);
    }
    return map;
  }, [plan.tasks]);

  const selectedTasks = tasksByDate.get(selectedDate) || [];
  const selectedProgress = planTaskProgress(plan.tasks, selectedDate);
  const overallProgress = planTaskProgress(plan.tasks, null);
  const nextPending = sortPlanTasks(plan.tasks.filter((task) => task.status === "pending"))[0] || null;
  const daySelectedLabel = formatDayLabel(selectedDate);
  const busyLabel = busy === "upload" ? "正在上传…" : busy === "extract" ? "正在识别…" : "";
  const futurePending = plan.tasks.some((task) => task.status === "pending" && task.date > selectedDate);
  const pendingSelected = selectedTasks.some((task) => task.status === "pending");

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[9px] tracking-widest text-stone-400">
              <CalendarDays className="h-3 w-3" /> STUDY PLAN
            </div>
            <h2 className="mt-0.5 text-[15px] font-semibold text-stone-900">学习计划</h2>
            <p className="mt-1 text-[10.5px] leading-relaxed text-stone-500">
              上传文档、PDF 或照片，快速生成整套学习安排；计划支持打卡、改期、删除，以及进度快了提前、进度慢了一键顺延。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setImporterOpen((open) => !open)}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-medium text-white transition-opacity active:opacity-80"
            style={{ backgroundColor: accent }}
          >
            <Plus className="h-3.5 w-3.5" /> {importerOpen ? "收起导入" : "快速上传计划"}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
            <div className="text-[9px] text-stone-400">计划总任务</div>
            <div className="mt-0.5 text-[14px] font-semibold text-stone-800">{overallProgress.total} 项</div>
          </div>
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-2">
            <div className="text-[9px] text-stone-400">已完成</div>
            <div className="mt-0.5 text-[14px] font-semibold text-emerald-700">{overallProgress.done} 项</div>
          </div>
          <div className="min-w-[140px] flex-1 rounded-xl bg-[#FAF9F7] px-2.5 py-2">
            <div className="text-[9px] text-stone-400">下一项待办</div>
            <div className="mt-0.5 truncate text-[11px] font-medium text-stone-700">
              {nextPending ? `${nextPending.date.slice(5)} ${nextPending.time || "自由时间"} · ${nextPending.title}` : "还没有待办，先导入一份计划"}
            </div>
          </div>
        </div>
      </section>

      {importerOpen && (
        <section className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-[9px] tracking-widest text-stone-400">手写 · 表格 · 文档 · 照片</div>
              <h3 className="mt-0.5 text-[13px] font-semibold text-stone-900">快速添加学习计划</h3>
            </div>
            <span className="text-[9px] text-stone-400">图片 / PDF / Word / Excel / TXT / Markdown</span>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div>
              <FieldLabel>粘贴文字（每行一项，可带日期、时间、时长）</FieldLabel>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value.slice(0, 12000))}
                rows={6}
                placeholder={"直接粘贴学习计划，例如：\n12月19日 08:00-09:00 数学：复习第一章\n英语阅读 30分钟\n背单词 1.5小时（未写日期和时间会自动排期）"}
                className="mt-1 w-full resize-y rounded-xl border border-stone-200 bg-[#FCFCFD] px-3 py-2 text-[11px] leading-relaxed text-stone-700 outline-none focus:border-[#384877]"
              />
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <label className="block">
                  <FieldLabel>无日期从</FieldLabel>
                  <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value || today)} className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] text-stone-600 outline-none focus:border-[#384877]" />
                </label>
                <label className="block">
                  <FieldLabel>每天最多</FieldLabel>
                  <select value={perDay} onChange={(event) => setPerDay(Number(event.target.value))} className="mt-0.5 w-full rounded-lg border border-stone-200 bg-white px-1.5 py-1.5 text-[10px] text-stone-600 outline-none focus:border-[#384877]">
                    {[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value} 项</option>)}
                  </select>
                </label>
                <label className="block">
                  <FieldLabel>每天从</FieldLabel>
                  <input type="time" value={dayStart} onChange={(event) => setDayStart(event.target.value || "19:00")} className="mt-0.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-[10px] text-stone-600 outline-none focus:border-[#384877]" />
                </label>
                <label className="block">
                  <FieldLabel>未写时长</FieldLabel>
                  <select value={defaultDuration} onChange={(event) => setDefaultDuration(Number(event.target.value))} className="mt-0.5 w-full rounded-lg border border-stone-200 bg-white px-1.5 py-1.5 text-[10px] text-stone-600 outline-none focus:border-[#384877]">
                    {[15, 25, 30, 45, 60].map((value) => <option key={value} value={value}>{value} 分钟</option>)}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={parseText}
                disabled={!text.trim() || Boolean(busy)}
                className="mt-2 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-3 text-[11px] font-medium text-[#384877] disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" /> 从文字生成整套计划
              </button>
            </div>

            <div>
              <FieldLabel>上传照片或文档识别</FieldLabel>
              {file ? (
                <div className="mt-1 rounded-xl border border-stone-200 bg-[#FAF9F7] p-2.5">
                  {previewUrl ? (
                    <div className="relative overflow-hidden rounded-lg border border-stone-200 bg-white">
                      <img src={previewUrl} alt="待识别的学习计划" className="max-h-36 w-full object-contain" />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-3">
                      <FileText className="h-5 w-5 shrink-0 text-[#384877]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-medium text-stone-700">{file.name}</div>
                        <div className="text-[9px] text-stone-400">{(file.size / 1024 / 1024).toFixed(2)} MB</div>
                      </div>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={recognizeFile}
                      disabled={Boolean(busy)}
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[10.5px] font-medium text-white disabled:opacity-50"
                      style={{ backgroundColor: accent }}
                    >
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      {busyLabel || "识别并生成计划"}
                    </button>
                    <button
                      type="button"
                      onClick={() => chooseFile(null)}
                      disabled={Boolean(busy)}
                      className="inline-flex min-h-[34px] items-center justify-center rounded-full border border-stone-200 bg-white px-3 text-[10.5px] text-stone-500 disabled:opacity-50"
                    >
                      移除
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  onDragOver={(event) => { event.preventDefault(); dragRef.current = true; }}
                  onDragLeave={() => { dragRef.current = false; }}
                  onDrop={(event) => {
                    event.preventDefault();
                    dragRef.current = false;
                    const dropped = event.dataTransfer?.files?.[0];
                    if (dropped) chooseFile(dropped);
                  }}
                  className="mt-1 flex min-h-[128px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-stone-300 bg-[#FAF9F7] px-3 py-4 text-center transition-colors hover:border-[#8fa0ca]"
                >
                  <FileUp className="h-5 w-5 text-[#384877]" />
                  <span className="text-[11px] font-medium text-stone-600">拖入或选择学习计划文件</span>
                  <span className="text-[9px] text-stone-400">图片 / PDF / Word / Excel / TXT / Markdown，单个不超过 25MB</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept="image/*,.pdf,.doc,.docx,.wps,.xlsx,.xls,.csv,.txt,.md"
                    onChange={(event) => {
                      chooseFile(event.target.files?.[0] || null);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
              {busy && (
                <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#d8e2f0] bg-[#f6f8fd] px-3 py-2 text-[10px] text-[#384877]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{statusText || "正在识别学习计划…"}</span>
                </div>
              )}
              <p className="mt-2 text-[9px] leading-relaxed text-stone-400">
                支持拍照手写计划、课程表、PDF/Word 文档等；识别后会先进入可编辑预览，不会直接写入。
              </p>
            </div>
          </div>

          {notice && (
            <p className="mt-2 rounded-xl bg-[#f6f8fd] px-3 py-2 text-[10px] leading-relaxed text-[#384877]">{notice}</p>
          )}
          {error && (
            <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[10px] leading-relaxed text-rose-600" role="alert">{error}</p>
          )}

          {drafts.length > 0 && (
            <div className="mt-3 rounded-2xl border border-[#d8e2f0] bg-[#f9fbff] p-2.5 sm:p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-[9px] tracking-widest text-[#6a7da3]">先校对，再写入</div>
                  <h4 className="mt-0.5 text-[12px] font-semibold text-stone-800">识别出 {drafts.length} 项</h4>
                </div>
                <button type="button" onClick={() => setDrafts([])} className="text-[10px] text-stone-500 underline underline-offset-2">清空预览</button>
              </div>
              <div className="mt-2 max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
                {drafts.map((draft, index) => (
                  <article key={`${index}-${draft.date}-${draft.time}`} className="rounded-xl border border-stone-200 bg-white p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[9px] font-medium text-[#384877]">{index + 1}</span>
                      <label className="inline-flex items-center gap-1">
                        <FieldLabel>日期</FieldLabel>
                        <input
                          type="date"
                          value={draft.date}
                          onChange={(event) => updateDraft(index, "date", event.target.value || draft.date)}
                          className="rounded-lg border border-stone-200 px-1.5 py-1 text-[10px] text-stone-600 outline-none focus:border-[#384877]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <FieldLabel>时间</FieldLabel>
                        <input
                          type="time"
                          value={draft.time}
                          onChange={(event) => updateDraft(index, "time", event.target.value)}
                          className="rounded-lg border border-stone-200 px-1.5 py-1 text-[10px] text-stone-600 outline-none focus:border-[#384877]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <FieldLabel>时长</FieldLabel>
                        <input
                          type="number"
                          min="5"
                          max="720"
                          step="5"
                          value={draft.duration}
                          onChange={(event) => updateDraft(index, "duration", Number(event.target.value) || 25)}
                          className="w-16 rounded-lg border border-stone-200 px-1.5 py-1 text-[10px] text-stone-600 outline-none focus:border-[#384877]"
                        />
                        <span className="text-[9px] text-stone-400">分钟</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => removeDraft(index)}
                        className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-300 hover:bg-rose-50 hover:text-rose-500"
                        aria-label={`删除第 ${index + 1} 项`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      value={draft.title}
                      onChange={(event) => updateDraft(index, "title", event.target.value)}
                      maxLength={120}
                      placeholder="学习内容，例如：数学 · 复习第一章"
                      className="mt-1.5 w-full rounded-lg border border-stone-200 px-2 py-1.5 text-[11px] font-medium text-stone-800 outline-none focus:border-[#384877]"
                    />
                    <input
                      value={draft.details}
                      onChange={(event) => updateDraft(index, "details", event.target.value)}
                      maxLength={300}
                      placeholder="补充说明（可选）"
                      className="mt-1 w-full rounded-lg border border-stone-100 px-2 py-1 text-[10px] text-stone-600 outline-none focus:border-[#384877]"
                    />
                  </article>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={addManualDraft} className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-stone-200 bg-white px-3 text-[10.5px] text-stone-600">
                  <Plus className="h-3.5 w-3.5" /> 添加一项
                </button>
                <button
                  type="button"
                  onClick={importDrafts}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-[11px] font-medium text-white"
                  style={{ backgroundColor: accent }}
                >
                  写入学习计划（{drafts.filter((draft) => draft.title.trim()).length} 项）
                </button>
              </div>
            </div>
          )}

          {extractedText && drafts.length > 0 && (
            <details className="mt-2 rounded-xl border border-stone-200 bg-white px-3 py-2">
              <summary className="cursor-pointer text-[10px] text-stone-500">查看识别出的原文</summary>
              <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap break-words text-[9.5px] leading-relaxed text-stone-500">{extractedText}</pre>
            </details>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMonth((current) => shiftMonth(current, -1))}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 text-stone-500 hover:border-stone-300"
            aria-label="上个月"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-[12.5px] font-semibold text-stone-800">{monthLabelOf(month)}</div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => { setMonth(`${today.slice(0, 7)}-01`); setSelectedDate(today); }}
              className="min-h-[30px] rounded-full border border-stone-200 px-2.5 text-[10px] text-stone-500"
            >
              今天
            </button>
            <button
              type="button"
              onClick={() => setMonth((current) => shiftMonth(current, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200 text-stone-500 hover:border-stone-300"
              aria-label="下个月"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[9px] text-stone-400">
          {["一", "二", "三", "四", "五", "六", "日"].map((day) => <span key={day}>周{day}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {calendarDays.map((date) => {
            const dayTasks = tasksByDate.get(date) || [];
            const dayDone = dayTasks.filter((task) => task.status === "done").length;
            const inMonth = date.slice(0, 7) === month.slice(0, 7);
            const isToday = date === today;
            const isSelected = date === selectedDate;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setSelectedDate(date)}
                className={cn(
                  "flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1 text-[11px] transition-colors",
                  inMonth ? "text-stone-700" : "text-stone-300",
                  isSelected ? "border-transparent text-white" : "border-transparent hover:bg-stone-50",
                  isToday && !isSelected && "border-[#384877]/30 bg-[#f6f8fd]"
                )}
                style={isSelected ? { backgroundColor: accent } : undefined}
                aria-label={`${date}，${dayTasks.length} 项任务`}
              >
                <span className="font-medium">{Number(date.slice(-2))}</span>
                {dayTasks.length > 0 ? (
                  <span className={cn("max-w-full truncate text-[8px]", isSelected ? "text-white/85" : dayCompletedStyle(dayTasks, dayDone))}>
                    {dayDone === dayTasks.length ? `✓ ${dayTasks.length}` : `${dayDone}/${dayTasks.length}`}
                  </span>
                ) : (
                  <span className="h-[10px]" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-[9px] tracking-widest text-stone-400">每日执行</div>
            <h3 className="mt-0.5 text-[13px] font-semibold text-stone-900">{daySelectedLabel}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleFlex("fast")}
              disabled={!futurePending}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 disabled:opacity-40"
            >
              <FastForward className="h-3 w-3" /> 进度快了
            </button>
            <button
              type="button"
              onClick={() => handleFlex("slow")}
              disabled={!pendingSelected}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-stone-200 bg-white px-2.5 text-[10px] text-stone-600 disabled:opacity-40"
            >
              <CalendarClock className="h-3 w-3" /> 进度慢了
            </button>
            <button
              type="button"
              onClick={addManualDraft}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#c9d5ef] bg-[#f6f8fd] px-2.5 text-[10px] font-medium text-[#384877]"
            >
              <Plus className="h-3 w-3" /> 添加任务
            </button>
          </div>
        </div>

        {selectedTasks.length > 0 && (
          <p className="mt-1.5 text-[9.5px] text-stone-400">
            当天 {selectedProgress.total} 项：已完成 {selectedProgress.done}，待执行 {selectedProgress.pending}
            {selectedProgress.partial ? `，部分完成 ${selectedProgress.partial}` : ""}
            {selectedProgress.skipped ? `，跳过 ${selectedProgress.skipped}` : ""}
          </p>
        )}

        <div className="mt-2.5">
          <PlanTaskList
            tasks={selectedTasks}
            onStatus={changeStatus}
            onMove={handleMove}
            onDelete={handleDelete}
            showDate={false}
            empty={(
              <div className="rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-6 text-center">
                <CalendarDays className="mx-auto h-5 w-5 text-stone-300" />
                <p className="mt-2 text-[10.5px] text-stone-400">这一天还没有学习任务。</p>
                <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                  <button type="button" onClick={addManualDraft} className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[10px] text-stone-600">
                    手动添加
                  </button>
                  <button type="button" onClick={() => setImporterOpen(true)} className="rounded-full bg-[#384877] px-3 py-1.5 text-[10px] font-medium text-white">
                    快速上传计划
                  </button>
                </div>
              </div>
            )}
          />
        </div>
      </section>
    </div>
  );
}

function dayCompletedStyle(dayTasks, dayDone) {
  if (dayTasks.length > 0 && dayDone === dayTasks.length) return "text-emerald-600";
  return "text-stone-400";
}
