// 教陪搭子「作业」：录入作业 → 后台估时 → 计时完成 → 拍照检查 → 积分。
import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Clock3, Loader2, Play, Plus, Square } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard, TintButton } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";
import {
  addPoints, bumpCompetency, formatTutorTime, localEstimate, markStreak, todayAssignments, tutorTodayKey, useTutorState, TUTOR_SUBJECTS, TUTOR_TYPES, POINT_RULES,
} from "./useTutorState";

function mmss(seconds) {
  const value = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

export default function TutorHomeworkPanel({ buddy, profile, tint }) {
  const { tutor, update } = useTutorState(buddy.id);
  const grade = tutor.grade || profile?.answers?.grade || "三年级";
  const accent = tint?.[2] || "#356456";
  const [subject, setSubject] = useState("语文");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("课后作业");
  const [material, setMaterial] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [difficulty, setDifficulty] = useState(2);
  const [adding, setAdding] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [remaining, setRemaining] = useState(0);
  const [checkingId, setCheckingId] = useState("");
  const [report, setReport] = useState(null);
  const timerRef = useRef(null);
  const today = todayAssignments(tutor);

  useEffect(() => {
    if (!activeId || remaining <= 0) return undefined;
    timerRef.current = window.setInterval(() => setRemaining((current) => Math.max(0, current - 1)), 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [activeId, remaining > 0]);

  useEffect(() => {
    if (!activeId || remaining !== 0) return;
    const item = today.find((entry) => entry.id === activeId);
    if (item) finishAssignment(item, Math.max(1, Math.round((item.estimated_minutes * 60 - remaining) / 60)));
  }, [remaining, activeId]);

  const addAssignment = async () => {
    const cleanTitle = title.trim() || `${subject}${type}`;
    if (adding) return;
    setAdding(true);
    const base = { subject, title: cleanTitle, type, material: material.trim(), quantity: Number(quantity) || 1, difficulty: Number(difficulty) || 2 };
    let estimated = localEstimate({ grade, ...base });
    try {
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/estimate`, {
        method: "POST",
        body: { grade, assignments: [base] },
      });
      estimated = data.plan?.items?.[0]?.estimated_minutes || estimated;
    } catch (_error) {
      // 后台估时不可用时使用本地规则，不阻断录入
    }
    const item = {
      ...base,
      id: `hw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      date: tutorTodayKey(),
      estimated_minutes: estimated,
      status: "todo",
      order: today.length + 1,
      created_at: new Date().toISOString(),
    };
    update({ ...tutor, grade, assignments: [...tutor.assignments, item] });
    setTitle("");
    setMaterial("");
    setQuantity(1);
    toast.success(`已加入计划：预计 ${formatTutorTime(estimated)}`);
    setAdding(false);
  };

  const startTimer = (item) => {
    if (item.status === "done") return;
    if (activeId === item.id) {
      setActiveId("");
      setRemaining(0);
      return;
    }
    setActiveId(item.id);
    setRemaining(Math.max(60, Number(item.estimated_minutes || 15) * 60));
    update({
      ...tutor,
      assignments: tutor.assignments.map((entry) => entry.id === item.id ? { ...entry, status: "doing", started_at: new Date().toISOString() } : entry),
    });
  };

  const finishAssignment = (item, elapsedMinutes) => {
    const current = tutor.assignments.find((entry) => entry.id === item.id);
    if (current?.status === "done") return;
    const actual = Math.max(1, Math.round(Number(elapsedMinutes) || Number(item.estimated_minutes) || 1));
    const early = actual <= Number(item.estimated_minutes || 0);
    let next = {
      ...tutor,
      assignments: tutor.assignments.map((entry) => entry.id === item.id ? { ...entry, status: "done", actual_minutes: actual, completed_at: new Date().toISOString() } : entry),
    };
    next = addPoints(next, POINT_RULES.complete + (early ? POINT_RULES.onTimeBonus : 0), early ? "按时完成作业" : "完成作业");
    next = bumpCompetency(next, "action");
    next = markStreak(next);
    update(next);
    setActiveId("");
    setRemaining(0);
    toast.success(`${item.title} 完成，+${POINT_RULES.complete + (early ? POINT_RULES.onTimeBonus : 0)} 积分`);
  };

  const markDone = (item) => finishAssignment(item, item.estimated_minutes);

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
      toast.info("家长暂时关闭了自主拍照检查，可以请家长一起看，或先按检查清单自查");
      return;
    }
    if (Number(tutor.points) < POINT_RULES.checkCost) {
      toast.info(`作业检查需要 ${POINT_RULES.checkCost} 积分，先完成几项作业积累积分`);
      return;
    }
    setCheckingId(item.id);
    setReport(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploaded = await httpRequest("/api/uploads", { method: "POST", body: formData });
      const data = await httpRequest(`/api/buddies/${buddy.id}/tutor/check`, {
        method: "POST",
        body: { grade, subject: item.subject, assignment: item.title, image_url: uploaded.file_url },
      });
      let next = addPoints(tutor, -POINT_RULES.checkCost, "作业检查");
      const score = Number(data.report?.score);
      if (Number.isFinite(score) && score >= 90) next = addPoints(next, POINT_RULES.checkGood, "作业检查表现好");
      else if (Number.isFinite(score) && score >= 70) next = addPoints(next, POINT_RULES.checkImprove, "作业检查有进步");
      next = bumpCompetency(next, "issue");
      next = {
        ...next,
        checks: [{ id: `check_${Date.now().toString(36)}`, assignmentId: item.id, at: new Date().toISOString(), report: data.report }, ...(next.checks || [])].slice(0, 30),
        assignments: next.assignments.map((entry) => entry.id === item.id ? { ...entry, checked: true } : entry),
      };
      update(next);
      setReport({ item, image_url: uploaded.file_url, ...data.report });
      toast.success("检查完成，看看具体问题");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "作业检查暂时没有完成");
    } finally {
      setCheckingId("");
    }
  };

  const totalEstimated = today.reduce((sum, item) => sum + Number(item.estimated_minutes || 0), 0);

  return (
    <div className="space-y-3">
      <PanelCard>
        <SectionTitle icon={Plus} extra={<Badge tone="indigo">{grade} · 今日计划</Badge>}>录入今天的作业</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">按科目一项一项录入；后台会按年级、科目、题型和难度估算时间。估时只是起点，真实完成时间更重要。</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="text-[8px] text-stone-400">科目</span>
            <select value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#356456]">
              {TUTOR_SUBJECTS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[8px] text-stone-400">作业类型</span>
            <select value={type} onChange={(event) => setType(event.target.value)} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#356456]">
              {TUTOR_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <input value={title} onChange={(event) => setTitle(event.target.value.slice(0, 80))} placeholder="例如：数学练习册第 12-13 页" className="mt-2 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#356456]" />
        <input value={material} onChange={(event) => setMaterial(event.target.value.slice(0, 40))} placeholder="教材/辅导书（可选），如：人教版口算、奥数培优" className="mt-2 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[10px] outline-none focus:border-[#356456]" />
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="block">
            <span className="text-[8px] text-stone-400">数量（页/题/篇）</span>
            <input type="number" min="1" max="30" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#356456]" />
          </label>
          <label className="block">
            <span className="text-[8px] text-stone-400">难度</span>
            <select value={difficulty} onChange={(event) => setDifficulty(Number(event.target.value))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#356456]">
              <option value={1}>简单</option><option value={2}>一般</option><option value={3}>有挑战</option>
            </select>
          </label>
          <div className="flex items-end">
            <TintButton tint={tint} onClick={addAssignment} disabled={adding} className="!min-h-[38px] w-full !px-3 text-[10px]">
              {adding ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Plus className="mr-1 h-3 w-3" />}
              {adding ? "估时中…" : "加入计划"}
            </TintButton>
          </div>
        </div>
      </PanelCard>

      <PanelCard>
        <SectionTitle icon={Clock3} extra={<span className="text-[8px] text-stone-400">共 {today.length} 项 · 预计 {formatTutorTime(totalEstimated)}</span>}>今日作业</SectionTitle>
        {today.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center text-[9px] text-stone-400">还没有录入作业。先加一项，开始今天的计时。</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {today.map((item) => (
              <div key={item.id} className={`rounded-xl border px-2.5 py-2 ${activeId === item.id ? "border-[#cbbfd6] bg-[#faf7fc]" : "border-stone-100 bg-white"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-medium text-stone-700">{item.title}</span>
                      <Badge tone="indigo">{item.subject}</Badge>
                      {item.checked && <Badge tone="emerald">已检查</Badge>}
                    </div>
                    <div className="mt-0.5 text-[8px] text-stone-400">{item.type}{item.material ? ` · ${item.material}` : ""} · 预计 {formatTutorTime(item.estimated_minutes)}{item.actual_minutes ? ` · 实际 ${formatTutorTime(item.actual_minutes)}` : ""}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.status !== "done" ? (
                      <>
                        <button type="button" onClick={() => startTimer(item)} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500">
                          {activeId === item.id ? <Square className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                          {activeId === item.id ? "暂停" : "计时"}
                        </button>
                        <button type="button" onClick={() => markDone(item)} className="rounded-full bg-[#eef5f1] px-2 py-1 text-[8px] text-[#356456]">直接完成</button>
                      </>
                    ) : <span className="inline-flex items-center gap-1 text-[8px] text-emerald-600"><CheckCircle2 className="h-3 w-3" /> 已完成</span>}
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 px-2 py-1 text-[8px] text-stone-500">
                      {checkingId === item.id ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Camera className="h-2.5 w-2.5" />}
                      {checkingId === item.id ? "检查中" : "拍照检查"}
                      <input type="file" accept="image/*" className="hidden" onChange={(event) => uploadAndCheck(item, event.target.files)} />
                    </label>
                  </div>
                </div>
                {item.status === "done" && !item.quality && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg bg-[#faf9f7] px-2 py-1.5">
                    <span className="text-[8px] text-stone-500">这次完成得怎么样？</span>
                    {[
                      { key: "great", label: "超棒", emoji: "🤩", bonus: POINT_RULES.qualityGreat },
                      { key: "good", label: "不错", emoji: "😊", bonus: POINT_RULES.qualityGood },
                      { key: "done", label: "完成了", emoji: "💪", bonus: POINT_RULES.qualityDone },
                    ].map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => rateQuality(item, option.key)}
                        className="rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[8px] text-stone-600"
                      >
                        {option.emoji} {option.label} +{option.bonus}
                      </button>
                    ))}
                  </div>
                )}
                {item.quality && (
                  <div className="mt-1 text-[8px] text-emerald-600">
                    自评：{item.quality === "great" ? "超棒" : item.quality === "good" ? "不错" : "完成了"} · +{item.quality_points} 积分
                  </div>
                )}
                {activeId === item.id && (
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-[#faf7fc] px-2.5 py-1.5">
                    <span className="text-[8px] text-stone-500">专注计时</span>
                    <span className="text-[18px] font-semibold tabular-nums text-[#5a4868]">{mmss(remaining)}</span>
                    <button type="button" onClick={() => finishAssignment(item, Math.max(1, Math.round((item.estimated_minutes * 60 - remaining) / 60)))} className="rounded-full bg-[#5a4868] px-2 py-1 text-[8px] text-white">结束并记录</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-[8px] leading-4 text-stone-400">完成一项 +{POINT_RULES.complete}；早于预估完成再 +{POINT_RULES.onTimeBonus}；完成后自评「完成了/不错/超棒」再 +{POINT_RULES.qualityDone}~{POINT_RULES.qualityGreat}。检查消耗 {POINT_RULES.checkCost} 积分，检查表现好会返还更多积分。拍照时只拍作业页，尽量避开孩子正脸、姓名和学校等个人信息。</p>
        {tutor.parent?.allow_check === false && <p className="mt-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[8px] leading-4 text-amber-700">家长暂时关闭了自主拍照检查；可以先按检查清单自查，或请家长一起看。</p>}
      </PanelCard>

      {report && (
        <PanelCard>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="indigo">作业检查</Badge>
            {report.score != null && <Badge tone={report.score >= 90 ? "emerald" : "amber"}>{report.score} 分</Badge>}
            <span className="text-[9px] text-stone-400">{report.item?.subject} · {report.item?.title}</span>
          </div>
          {report.image_url && <img src={report.image_url} alt="作业检查照片" className="mt-2 max-h-56 w-full rounded-xl border border-stone-100 object-contain" />}
          <p className="mt-1 text-[11px] leading-6 text-stone-700">{report.summary}</p>
          {report.issues?.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {report.issues.map((issue, index) => (
                <div key={`${issue.index}-${index}`} className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge tone="amber">{issue.type || "检查"}</Badge>
                    {issue.index && <span className="text-[8px] text-stone-400">{issue.index}</span>}
                  </div>
                  <p className="mt-0.5 text-[9px] leading-5 text-stone-600">{issue.detail}</p>
                  {issue.correction && <p className="mt-0.5 text-[9px] leading-5 text-stone-500">修改建议：{issue.correction}</p>}
                  {issue.hint && <p className="mt-0.5 text-[8px] leading-4 text-[#6b5a77]">提示：{issue.hint}</p>}
                </div>
              ))}
            </div>
          )}
          {report.encouragement && <p className="mt-2 rounded-lg bg-[#eef5f1] px-2.5 py-1.5 text-[9px] leading-5 text-[#356456]">{report.encouragement}</p>}
          {report.next_practice && <p className="mt-1 text-[9px] text-stone-500">下一步：{report.next_practice}</p>}
          <p className="mt-1 text-[8px] leading-4 text-stone-400">{report.disclaimer}</p>
        </PanelCard>
      )}
    </div>
  );
}
