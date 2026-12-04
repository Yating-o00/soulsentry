// 育儿搭子专属面板：
// - 成长曲线：记录身高体重、看趋势、生成本周食谱与循证健康指导（含权威来源与急救）
// - 成长档案：上传照片 + 时间线 + AI 温暖回应；经用户允许后发布到协同空间，供其他家长查看、点赞、留言
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Baby, CalendarDays, Camera, ChefHat, ExternalLink, Heart, Loader2,
  Ruler, Scale, Send, Sparkles, Trash2, Users,
} from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import {
  ageLabel, buildGrowthSeries, formatGender, isWeeklyPlanStale, latestGrowth, normalizeGrowthRecords,
} from "@/lib/parentingBuddy";
import {
  PanelCard, TintButton, todayKey, useBuddyAgent, useBuddyState,
} from "./shared";

const WEEK_DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

function parentingOf(state) {
  return state?.parenting && typeof state.parenting === "object" ? state.parenting : {};
}

function MiniChart({ series, label, unit, tint }) {
  if (!series) {
    return (
      <div className="rounded-xl bg-[#FAF9F7] px-3 py-4 text-center text-[11px] text-stone-400">
        再记录一次{label}，就能看到变化趋势
      </div>
    );
  }
  const delta = Math.round((series.latest.value - series.first.value) * 10) / 10;
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-3 py-2.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] tracking-widest text-stone-400">{label}</span>
        <span className="text-[11px] text-stone-500">
          最新 <strong className="text-stone-800">{series.latest.value}</strong> {unit}
          <span className={`ml-1 ${delta >= 0 ? "text-emerald-600" : "text-rose-500"}`}>
            {delta >= 0 ? "+" : ""}{delta}
          </span>
        </span>
      </div>
      <svg viewBox="0 0 300 96" className="mt-1.5 h-20 w-full" role="img" aria-label={`${label}趋势`}>
        <path
          d={`${series.path} L300,96 L0,96 Z`}
          fill={`${tint?.[1] || "#5b6c9e"}18`}
          stroke="none"
        />
        <path d={series.path} fill="none" stroke={tint?.[2] || "#384877"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {series.points.map((point) => (
          <circle key={`${point.date}-${point.x}`} cx={point.x} cy={point.y} r="2.4" fill={tint?.[2] || "#384877"} />
        ))}
      </svg>
      <div className="flex justify-between text-[9px] text-stone-400">
        <span>{series.first.date.slice(5)}</span>
        <span>{series.latest.date.slice(5)}</span>
      </div>
    </div>
  );
}

function ReferenceList({ references = [] }) {
  if (references.length === 0) return null;
  return (
    <div className="rounded-xl bg-[#FAF9F7] px-3 py-2.5">
      <div className="text-[10px] tracking-widest text-stone-400">权威来源</div>
      <div className="mt-1.5 space-y-1">
        {references.map((reference) => (
          <a
            key={reference.url}
            href={reference.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 text-[11px] leading-5 text-[#384877] hover:underline"
          >
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="truncate">{reference.title}</span>
            {reference.org && <span className="shrink-0 text-stone-400">· {reference.org}</span>}
          </a>
        ))}
      </div>
    </div>
  );
}

export function ParentingGrowthPanel({ buddy, profile, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const { call } = useBuddyAgent(buddy.id);
  const parenting = parentingOf(state);
  const child = parenting.child && typeof parenting.child === "object" ? parenting.child : {};
  const records = useMemo(() => normalizeGrowthRecords(parenting.growth), [parenting.growth]);
  const weekly = parenting.weekly && typeof parenting.weekly === "object" ? parenting.weekly : null;
  const [childForm, setChildForm] = useState({
    name: child.name || "",
    birth_date: child.birth_date || "",
    gender: child.gender || "",
  });
  const [recordForm, setRecordForm] = useState({ date: todayKey(), height: "", weight: "", note: "" });
  const [editingChild, setEditingChild] = useState(!child.birth_date);
  const [generating, setGenerating] = useState(false);
  const [note, setNote] = useState("");

  // 搭子数据异步到达时同步表单，避免已保存的孩子信息显示成空白。
  useEffect(() => {
    setChildForm({
      name: child.name || "",
      birth_date: child.birth_date || "",
      gender: child.gender || "",
    });
    setEditingChild((current) => (child.birth_date ? false : current));
  }, [child.name, child.birth_date, child.gender]);

  const latest = latestGrowth(records);
  const heightSeries = useMemo(() => buildGrowthSeries(records, "height_cm"), [records]);
  const weightSeries = useMemo(() => buildGrowthSeries(records, "weight_kg"), [records]);

  // 只提交本次变化的字段：state 端会做深合并，避免并发 patch 用旧对象覆盖新数据。
  const updateParenting = (next) => patch({ parenting: next });

  const saveChild = () => {
    const next = {
      name: String(childForm.name || "").trim().slice(0, 20),
      birth_date: /^\d{4}-\d{2}-\d{2}$/.test(childForm.birth_date) ? childForm.birth_date : "",
      gender: ["male", "female", "other"].includes(childForm.gender) ? childForm.gender : "",
    };
    updateParenting({ child: next });
    setEditingChild(false);
    toast.success("孩子信息已保存");
  };

  const addRecord = (event) => {
    event.preventDefault();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(recordForm.date) ? recordForm.date : todayKey();
    const height = Number(recordForm.height);
    const weight = Number(recordForm.weight);
    if (!(height > 0) && !(weight > 0)) {
      toast.info("至少填写身高或体重");
      return;
    }
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      height_cm: height > 0 ? Math.round(height * 10) / 10 : null,
      weight_kg: weight > 0 ? Math.round(weight * 10) / 10 : null,
      note: String(recordForm.note || "").trim().slice(0, 120),
      created_at: new Date().toISOString(),
    };
    const next = [...records.filter((item) => item.date !== date), record]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-200);
    updateParenting({ growth: next });
    setRecordForm({ date: todayKey(), height: "", weight: "", note: "" });
    toast.success("已记录这次身高体重");
  };

  const generatePlan = async () => {
    if (!child.birth_date) {
      toast.info("先补上孩子的出生日期，才能按年龄安排食谱");
      setEditingChild(true);
      return;
    }
    if (records.length === 0) {
      toast.info("先记录一次身高体重，才能按生长趋势给建议");
      return;
    }
    if (generating) return;
    setGenerating(true);
    try {
      const data = await call({
        mode: "parenting_growth",
        payload: {
          child: { name: child.name || "", birth_date: child.birth_date, gender: child.gender || "" },
          records: records.slice(-20),
          note: note.trim() || undefined,
        },
      });
      updateParenting({
        weekly: {
          ...data,
          week_start: (() => {
            const d = new Date();
            const day = (d.getDay() + 6) % 7;
            d.setDate(d.getDate() - day);
            return d.toISOString().slice(0, 10);
          })(),
          generated_at: data?.generated_at || new Date().toISOString(),
        },
      });
      setNote("");
      toast.success("本周食谱与健康指导已生成");
    } catch (error) {
      toast.error(error?.message || "这次没生成成功，请再试一次");
    } finally {
      setGenerating(false);
    }
  };

  const recipes = Array.isArray(weekly?.weekly_recipes) ? weekly.weekly_recipes : [];

  return (
    <div className="space-y-4">
      <PanelCard>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: `${tint?.[1] || "#5b6c9e"}18`, color: tint?.[2] || "#384877" }}>
              <Baby className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold text-stone-900">{child.name || "孩子"}的成长曲线</h3>
              <p className="text-[11px] text-stone-400">
                {ageLabel(child.birth_date) || "补上出生日期，按年龄看趋势"}
                {formatGender(child.gender) ? ` · ${formatGender(child.gender)}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingChild((value) => !value)}
            className="rounded-full border border-stone-200 px-3 py-1.5 text-[11px] text-stone-500 hover:border-stone-300"
          >
            {editingChild ? "收起" : "编辑信息"}
          </button>
        </div>

        {editingChild && (
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <input
              value={childForm.name}
              onChange={(event) => setChildForm((cur) => ({ ...cur, name: event.target.value }))}
              placeholder="孩子的小名"
              maxLength={20}
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
            />
            <input
              value={childForm.birth_date}
              onChange={(event) => setChildForm((cur) => ({ ...cur, birth_date: event.target.value }))}
              type="date"
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#384877]"
            />
            <select
              value={childForm.gender}
              onChange={(event) => setChildForm((cur) => ({ ...cur, gender: event.target.value }))}
              className="rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#384877]"
            >
              <option value="">性别（选填）</option>
              <option value="male">男孩</option>
              <option value="female">女孩</option>
              <option value="other">其他</option>
            </select>
            <button
              type="button"
              onClick={saveChild}
              className="rounded-xl bg-[#384877] px-3 py-2 text-sm font-medium text-white sm:col-span-3"
            >
              保存孩子信息
            </button>
          </div>
        )}

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <MiniChart series={heightSeries} label="身高" unit="cm" tint={tint} />
          <MiniChart series={weightSeries} label="体重" unit="kg" tint={tint} />
        </div>

        <form onSubmit={addRecord} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_1.4fr_auto]">
          <input
            type="date"
            value={recordForm.date}
            onChange={(event) => setRecordForm((cur) => ({ ...cur, date: event.target.value }))}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#384877]"
          />
          <div className="relative">
            <Ruler className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-300" />
            <input
              value={recordForm.height}
              onChange={(event) => setRecordForm((cur) => ({ ...cur, height: event.target.value }))}
              inputMode="decimal"
              placeholder="身高 cm"
              className="w-full rounded-xl border border-stone-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#384877]"
            />
          </div>
          <div className="relative">
            <Scale className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-300" />
            <input
              value={recordForm.weight}
              onChange={(event) => setRecordForm((cur) => ({ ...cur, weight: event.target.value }))}
              inputMode="decimal"
              placeholder="体重 kg"
              className="w-full rounded-xl border border-stone-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#384877]"
            />
          </div>
          <input
            value={recordForm.note}
            onChange={(event) => setRecordForm((cur) => ({ ...cur, note: event.target.value }))}
            placeholder="备注（选填）"
            maxLength={120}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
          />
          <TintButton tint={tint} className="!min-h-[38px] !px-4 text-sm">
            记录
          </TintButton>
        </form>
        {latest && (
          <p className="mt-2 text-[10px] text-stone-400">
            最近一次：{latest.date} · 身高 {latest.height_cm || "—"} cm · 体重 {latest.weight_kg || "—"} kg
          </p>
        )}
      </PanelCard>

      <PanelCard>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-stone-400">
              <ChefHat className="h-3.5 w-3.5" /> 本周食谱与健康指导
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-stone-400">
              基于孩子的身高体重趋势、月龄和季节生成；不做医学诊断，异常情况请就医。
            </p>
          </div>
          <TintButton tint={tint} onClick={generatePlan} disabled={generating} className="!min-h-[36px] !px-3.5 text-xs">
            {generating ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Sparkles className="mr-1 h-3.5 w-3.5" />}
            {generating ? "生成中…" : isWeeklyPlanStale(weekly) ? "更新本周方案" : "重新生成"}
          </TintButton>
        </div>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="这周有什么想特别照顾的？如挑食、过敏、便秘、最近胃口差…（选填）"
          rows={2}
          maxLength={300}
          className="mt-2.5 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[13px] outline-none focus:border-[#384877]"
        />

        {!weekly ? (
          <div className="mt-3 rounded-2xl border border-dashed border-stone-200 px-4 py-6 text-center">
            <ChefHat className="mx-auto h-6 w-6 text-stone-300" />
            <p className="mt-2 text-[12px] text-stone-500">记录几次身高体重后，让搭子按生长趋势排一周食谱。</p>
            <p className="mt-1 text-[10px] text-stone-400">会同时给出营养、运动、睡眠、其他方向与急救要点，并附权威来源。</p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="rounded-xl bg-[#FAF9F7] px-3 py-2.5 text-[12px] leading-relaxed text-stone-600">
              {weekly.summary}
            </div>
            {weekly.growth?.status && (
              <div className="rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2.5 text-[12px] leading-relaxed text-[#4d6180]">
                <span className="font-medium">生长趋势：</span>{weekly.growth.status}
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              {(weekly.growth?.highlights || []).map((item) => (
                <p key={item} className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] leading-5 text-emerald-700">✓ {item}</p>
              ))}
              {(weekly.growth?.watch || []).map((item) => (
                <p key={item} className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-5 text-amber-700">! {item}</p>
              ))}
            </div>

            {recipes.length > 0 && (
              <div>
                <div className="text-[10px] tracking-widest text-stone-400">一周食谱</div>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  {recipes.map((day, index) => (
                    <div key={`${day.day}-${index}`} className="rounded-xl border border-stone-100 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold text-stone-800">{day.day || WEEK_DAYS[index] || `第 ${index + 1} 天`}</span>
                        {day.note && <span className="max-w-[60%] truncate text-[9px] text-stone-400">{day.note}</span>}
                      </div>
                      <div className="mt-1.5 space-y-1 text-[11px] leading-5 text-stone-600">
                        {day.breakfast && <p><span className="text-stone-400">早</span> {day.breakfast}</p>}
                        {day.lunch && <p><span className="text-stone-400">午</span> {day.lunch}</p>}
                        {day.dinner && <p><span className="text-stone-400">晚</span> {day.dinner}</p>}
                        {day.snack && <p><span className="text-stone-400">加</span> {day.snack}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {[["营养与饮食", weekly.nutrition], ["运动与活动", weekly.exercise], ["其他方向", weekly.other]].map(([label, items]) => (
              Array.isArray(items) && items.length > 0 ? (
                <div key={label}>
                  <div className="text-[10px] tracking-widest text-stone-400">{label}</div>
                  <ul className="mt-1 space-y-1">
                    {items.map((item) => (
                      <li key={item} className="flex items-start gap-1.5 text-[12px] leading-5 text-stone-600">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full" style={{ background: tint?.[1] || "#5b6c9e" }} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null
            ))}

            {Array.isArray(weekly.first_aid) && weekly.first_aid.length > 0 && (
              <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" /> 突发情况急救要点
                </div>
                <div className="mt-2 space-y-2">
                  {weekly.first_aid.map((item) => (
                    <details key={item.scenario} className="rounded-lg bg-white px-2.5 py-2">
                      <summary className="cursor-pointer text-[12px] font-medium text-stone-700">
                        {item.scenario}
                        {item.call_emergency && <span className="ml-1.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] text-rose-600">必要时拨打 120</span>}
                      </summary>
                      <ol className="mt-1.5 list-decimal space-y-0.5 pl-4 text-[11px] leading-5 text-stone-600">
                        {item.steps.map((step, stepIndex) => <li key={`${step}-${stepIndex}`}>{step}</li>)}
                      </ol>
                    </details>
                  ))}
                </div>
              </div>
            )}

            <ReferenceList references={weekly.references || []} />
            <p className="text-[9px] leading-relaxed text-stone-400">
              以上为日常养育参考，不替代儿科医生诊断。孩子出现持续高热、呼吸困难、精神差、抽搐、误吞异物等情况，请立即就医或拨打 120。
            </p>
          </div>
        )}
      </PanelCard>
    </div>
  );
}

export function ParentingArchivePanel({ buddy, profile, tint }) {
  const { state, patch } = useBuddyState(buddy.id);
  const { call } = useBuddyAgent(buddy.id);
  const parenting = parentingOf(state);
  const child = parenting.child && typeof parenting.child === "object" ? parenting.child : {};
  const archive = Array.isArray(parenting.archive) ? parenting.archive : [];
  const share = parenting.archive_share && typeof parenting.archive_share === "object" ? parenting.archive_share : {};
  const [form, setForm] = useState({ date: todayKey(), title: "", text: "" });
  const [photo, setPhoto] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const fileRef = useRef(null);
  const queryClient = useQueryClient();

  // 只提交本次变化的字段：state 端会做深合并，避免并发 patch 用旧对象覆盖新数据。
  const updateParenting = (next) => patch({ parenting: next });

  const publishArchive = async (entries, visible) => {
    const result = await httpRequest(`/api/buddies/${buddy.id}/parenting/archive/publish`, {
      method: "POST",
      body: {
        visible,
        child: { name: child.name || "", birth_date: child.birth_date || "", gender: child.gender || "" },
        entries,
      },
    });
    updateParenting({
      archive_share: { visible: result.visible, task_id: result.task_id, updated_at: result.updated_at },
    });
    queryClient.invalidateQueries({ queryKey: ["collab", result.task_id] });
    return result;
  };

  const toggleShare = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      const nextVisible = !share.visible;
      await publishArchive(archive, nextVisible);
      toast.success(nextVisible ? "已允许协同伙伴查看成长档案" : "已关闭协同可见，档案仅自己可见");
    } catch (error) {
      toast.error(error?.message || "设置失败，请再试一次");
    } finally {
      setPublishing(false);
    }
  };

  const uploadPhoto = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await httpRequest("/api/uploads", { method: "POST", body: formData });
      setPhoto({ url: res.file_url, name: res.file_name, type: res.file_type });
    } catch (error) {
      toast.error(error?.message || "照片上传失败，再试一次");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addEntry = async () => {
    if (saving) return;
    const text = String(form.text || "").trim();
    if (!text && !photo) {
      toast.info("写一句成长记录，或者先上传一张照片");
      return;
    }
    setSaving(true);
    let ai = { reply: "", highlight: "", suggestion: "" };
    try {
      ai = await call({
        mode: "parenting_archive",
        payload: {
          child: { name: child.name || "", birth_date: child.birth_date || "", gender: child.gender || "" },
          entry: { date: form.date || todayKey(), title: form.title, text },
          ...(photo ? { attachments: [{ url: photo.url, name: photo.name, type: photo.type }] } : {}),
        },
      });
    } catch (_error) {
      toast.info("这次搭子没能写回应，记录仍会保存");
    }
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: /^\d{4}-\d{2}-\d{2}$/.test(form.date) ? form.date : todayKey(),
      title: String(form.title || "").trim().slice(0, 40),
      text: text.slice(0, 1000),
      photo_url: photo?.url || "",
      ai_reply: String(ai?.reply || "").slice(0, 500),
      ai_highlight: String(ai?.highlight || "").slice(0, 100),
      created_at: new Date().toISOString(),
    };
    const next = [entry, ...archive].slice(0, 30);
    updateParenting({ archive: next });
    setForm({ date: todayKey(), title: "", text: "" });
    setPhoto(null);
    if (share.visible) {
      publishArchive(next, true).catch((error) => toast.error(error?.message || "协同同步失败，稍后可再试"));
    }
    setSaving(false);
    toast.success("已收进成长档案");
  };

  const removeEntry = (id) => {
    const entry = archive.find((item) => item.id === id);
    if (!entry) return;
    if (!window.confirm("删除这条成长记录？")) return;
    const next = archive.filter((item) => item.id !== id);
    updateParenting({ archive: next });
    if (share.visible) publishArchive(next, true).catch(() => {});
  };

  const sorted = [...archive].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

  return (
    <div className="space-y-4">
      <PanelCard>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-stone-400">
              <Camera className="h-3.5 w-3.5" /> 成长档案
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-stone-500">
              用照片和文字留下孩子的成长瞬间；搭子会认真看见每一个细节，给你温暖的回应。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={share.visible === true}
            onClick={toggleShare}
            disabled={publishing}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors ${
              share.visible ? "bg-[#384877] text-white" : "border border-stone-200 text-stone-500"
            }`}
          >
            <Users className="h-3 w-3" />
            {publishing ? "同步中…" : share.visible ? "协同可见" : "仅自己可见"}
          </button>
        </div>
        <p className="mt-2 rounded-xl bg-[#FAF9F7] px-3 py-2 text-[10px] leading-relaxed text-stone-400">
          开启后，本搭子协同空间里的家长可以在「成长」页查看照片与记录，并点赞、留言；可随时关闭。
        </p>
        {share.visible && share.task_id && (
          <a
            href={`/buddyspace?buddy=${encodeURIComponent(buddy.id)}&tab=${encodeURIComponent("协同")}&collab=${encodeURIComponent(share.task_id)}`}
            className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#384877] hover:underline"
          >
            <Users className="h-3 w-3" /> 去协同空间看看
          </a>
        )}
      </PanelCard>

      <PanelCard>
        <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
          <input
            type="date"
            value={form.date}
            onChange={(event) => setForm((cur) => ({ ...cur, date: event.target.value }))}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-700 outline-none focus:border-[#384877]"
          />
          <input
            value={form.title}
            onChange={(event) => setForm((cur) => ({ ...cur, title: event.target.value }))}
            placeholder="今天的小标题，如「第一次自己走路」"
            maxLength={40}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
          />
        </div>
        <textarea
          value={form.text}
          onChange={(event) => setForm((cur) => ({ ...cur, text: event.target.value }))}
          placeholder="发生了什么？孩子说了什么、做了什么？"
          rows={3}
          maxLength={1000}
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[13px] outline-none focus:border-[#384877]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => uploadPhoto(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-3 py-1.5 text-[11px] text-stone-500 hover:border-stone-300 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            {uploading ? "上传中…" : photo ? "换一张照片" : "上传照片"}
          </button>
          {photo && (
            <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-400">
              <img src={photo.url} alt="" className="h-8 w-8 rounded-lg object-cover" />
              已选照片
            </span>
          )}
          <button
            type="button"
            onClick={addEntry}
            disabled={saving || uploading}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#384877] px-4 py-2 text-[12px] font-medium text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {saving ? "正在记录…" : "存进成长档案"}
          </button>
        </div>
      </PanelCard>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-6 text-center text-[12px] text-stone-400">
          还没有成长记录。第一次翻身、第一句话、第一张涂鸦，都值得留下来。
        </div>
      ) : (
        <div className="relative space-y-3 pl-4">
          <div className="absolute bottom-2 left-1 top-2 w-px bg-stone-200" />
          {sorted.map((entry) => (
            <div key={entry.id} className="relative">
              <span className="absolute -left-4 top-4 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#384877]" />
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                {entry.photo_url && (
                  <img src={entry.photo_url} alt={entry.title || "成长照片"} className="max-h-72 w-full object-cover" />
                )}
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                        <CalendarDays className="h-3 w-3" /> {entry.date}
                      </div>
                      {entry.title && <h4 className="mt-0.5 text-[14px] font-semibold text-stone-900">{entry.title}</h4>}
                      {entry.text && <p className="mt-1 whitespace-pre-wrap text-[12px] leading-5 text-stone-600">{entry.text}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      aria-label="删除这条成长记录"
                      className="shrink-0 rounded-full p-1 text-stone-300 hover:bg-rose-50 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {entry.ai_reply && (
                    <div className="mt-2.5 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2">
                      <div className="flex items-center gap-1 text-[9px] text-[#6d7fa5]">
                        <Sparkles className="h-3 w-3" /> {buddy.name}看见
                      </div>
                      <p className="mt-0.5 text-[12px] leading-5 text-[#384877]">{entry.ai_reply}</p>
                      {entry.ai_highlight && <p className="mt-0.5 text-[10px] text-[#6d7fa5]">被看见的细节 · {entry.ai_highlight}</p>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ParentingSharedArchive({ taskId, tint }) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState({});
  const [sending, setSending] = useState({});
  const { data, isLoading } = useQuery({
    queryKey: ["collab", taskId, "parenting-archive"],
    queryFn: () => httpRequest(`/api/collab/${taskId}/parenting/archive`),
    enabled: !!taskId,
    refetchInterval: 15000,
    retry: false,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["collab", taskId, "parenting-archive"] });

  const toggleLike = async (entry) => {
    try {
      await httpRequest(`/api/collab/${taskId}/parenting/archive/${encodeURIComponent(entry.id)}/like`, { method: "POST" });
      invalidate();
    } catch (error) {
      toast.error(error?.message || "点赞失败");
    }
  };

  const sendComment = async (entry) => {
    const text = String(drafts[entry.id] || "").trim();
    if (!text || sending[entry.id]) return;
    setSending((cur) => ({ ...cur, [entry.id]: true }));
    try {
      await httpRequest(`/api/collab/${taskId}/parenting/archive/${encodeURIComponent(entry.id)}/comment`, {
        method: "POST",
        body: { text },
      });
      setDrafts((cur) => ({ ...cur, [entry.id]: "" }));
      invalidate();
    } catch (error) {
      toast.error(error?.message || "留言失败");
    } finally {
      setSending((cur) => ({ ...cur, [entry.id]: false }));
    }
  };

  if (isLoading) {
    return <div className="flex h-full items-center justify-center text-xs text-stone-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" />正在打开成长档案…</div>;
  }
  if (!data?.visible) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center">
        <p className="text-[12px] leading-6 text-stone-400">家长还没有开放成长档案。开放后，这里的照片、记录和回应都可以一起看见。</p>
      </div>
    );
  }

  const child = data.child || {};
  return (
    <div className="h-full space-y-3 overflow-y-auto px-4 py-3.5">
      <div className="rounded-2xl bg-[#F7F4EC] px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] tracking-widest text-stone-400">成长档案 · 来自 {data.owner_name || "家长"}</div>
            <h3 className="mt-0.5 text-[15px] font-semibold text-stone-900">{child.name || "孩子"}{ageLabel(child.birth_date) ? ` · ${ageLabel(child.birth_date)}` : ""}</h3>
          </div>
          <Baby className="h-6 w-6 text-stone-300" />
        </div>
      </div>
      {(data.entries || []).length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-200 p-6 text-center text-xs text-stone-400">还没有成长记录。</p>
      )}
      {(data.entries || []).map((entry) => (
        <div key={entry.id} className="overflow-hidden rounded-2xl border border-stone-100 bg-white">
          {entry.photo_url && (
            <img src={entry.photo_url} alt={entry.title || "成长照片"} className="max-h-64 w-full object-cover" />
          )}
          <div className="p-3.5">
            <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
              <CalendarDays className="h-3 w-3" /> {entry.date}
            </div>
            {entry.title && <h4 className="mt-0.5 text-[13.5px] font-semibold text-stone-900">{entry.title}</h4>}
            {entry.text && <p className="mt-1 whitespace-pre-wrap text-[12px] leading-5 text-stone-600">{entry.text}</p>}
            {entry.ai_reply && (
              <div className="mt-2 rounded-xl bg-[#f6f8fd] px-2.5 py-2 text-[11px] leading-5 text-[#384877]">
                <Sparkles className="mr-1 inline h-3 w-3" />{entry.ai_reply}
              </div>
            )}
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleLike(entry)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                  entry.liked_by_me ? "border-rose-200 bg-rose-50 text-rose-600" : "border-stone-200 text-stone-500"
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${entry.liked_by_me ? "fill-rose-500 text-rose-500" : ""}`} />
                {entry.like_count || 0}
              </button>
              {entry.likes?.length > 0 && (
                <span className="truncate text-[9px] text-stone-400">{entry.likes.slice(0, 4).join("、")} 觉得很暖</span>
              )}
            </div>
            {(entry.comments || []).length > 0 && (
              <div className="mt-2 space-y-1 border-t border-stone-100 pt-2">
                {entry.comments.map((comment) => (
                  <p key={comment.id} className="text-[11px] leading-5 text-stone-500">
                    <span className="font-medium text-stone-600">{comment.name}</span>：{comment.text}
                  </p>
                ))}
              </div>
            )}
            <div className="mt-2 flex items-center gap-1.5">
              <input
                value={drafts[entry.id] || ""}
                onChange={(event) => setDrafts((cur) => ({ ...cur, [entry.id]: event.target.value }))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    sendComment(entry);
                  }
                }}
                placeholder="留一句鼓励…"
                maxLength={300}
                className="h-8 min-w-0 flex-1 rounded-full border border-stone-200 px-3 text-[16px] text-stone-700 outline-none placeholder:text-stone-400 focus:border-stone-400 sm:text-[11px]"
              />
              <button
                type="button"
                onClick={() => sendComment(entry)}
                disabled={!String(drafts[entry.id] || "").trim() || sending[entry.id]}
                aria-label="发送留言"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40"
                style={{ backgroundColor: tint?.[2] || "#384877" }}
              >
                {sending[entry.id] ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
