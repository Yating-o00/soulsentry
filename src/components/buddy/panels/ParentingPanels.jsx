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
import { listHandoffTargets } from "@/lib/buddyHandoff";
import BuddyHandoffDialog from "@/components/buddy/BuddyHandoffDialog";
import {
  ageLabel, buildGrowthSeries, formatGender, isWeeklyPlanStale, latestGrowth, normalizeGrowthRecords,
} from "@/lib/parentingBuddy";
import {
  PanelCard, TintButton, todayKey, useBuddyAgent, useBuddyState,
} from "./shared";

const WEEK_DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const QUICK_REQUESTS = [
  "一周营养早餐",
  "一周食谱",
  "孩子发烧怎么应急处理",
  "身高体重怎么平衡",
  "需要补充什么营养",
];

function parentingOf(state) {
  return state?.parenting && typeof state.parenting === "object" ? state.parenting : {};
}

// 新方案按用户需求返回 meal_plan / emergency / sections；旧数据仍按固定一周食谱渲染。
function normalizeAdvice(plan) {
  if (!plan || typeof plan !== "object") return null;
  const hasNewShape = Boolean(plan.title || plan.kind || plan.sections || plan.meal_plan || plan.emergency);
  const hasNewContent = Boolean(
    (Array.isArray(plan.sections) && plan.sections.length > 0)
    || (Array.isArray(plan.meal_plan) && plan.meal_plan.length > 0)
    || plan.emergency
    || plan.title,
  );
  if (hasNewShape && hasNewContent) {
    return {
      title: plan.title || "养育方案",
      kind: plan.kind || (plan.emergency ? "emergency" : Array.isArray(plan.meal_plan) && plan.meal_plan.length ? "meal_plan" : "other"),
      summary: plan.summary || "",
      meal_scope: plan.meal_scope || "",
      meal_plan: Array.isArray(plan.meal_plan) ? plan.meal_plan : [],
      sections: Array.isArray(plan.sections) ? plan.sections : [],
      emergency: plan.emergency && typeof plan.emergency === "object" ? plan.emergency : null,
      disclaimer: plan.disclaimer || "",
      references: Array.isArray(plan.references) ? plan.references : [],
    };
  }
  const sections = [];
  if (plan.growth?.status) {
    sections.push({
      title: "生长趋势",
      content: plan.growth.status,
      items: [...(plan.growth.highlights || []), ...(plan.growth.watch || [])],
    });
  }
  if (Array.isArray(plan.nutrition) && plan.nutrition.length > 0) sections.push({ title: "营养与饮食", items: plan.nutrition });
  if (Array.isArray(plan.exercise) && plan.exercise.length > 0) sections.push({ title: "运动与活动", items: plan.exercise });
  if (Array.isArray(plan.other) && plan.other.length > 0) sections.push({ title: "其他方向", items: plan.other });
  const mealPlan = (Array.isArray(plan.weekly_recipes) ? plan.weekly_recipes : []).map((day) => ({
    day: day.day,
    meal: [
      day.breakfast ? `早餐：${day.breakfast}` : "",
      day.lunch ? `午餐：${day.lunch}` : "",
      day.dinner ? `晚餐：${day.dinner}` : "",
      day.snack ? `加餐：${day.snack}` : "",
    ].filter(Boolean).join("；"),
    note: day.note || "",
  }));
  const scenarios = Array.isArray(plan.first_aid) ? plan.first_aid : [];
  return {
    title: "本周食谱与健康指导",
    kind: scenarios.length > 0 ? "emergency" : mealPlan.length > 0 ? "meal_plan" : "other",
    summary: plan.summary || "",
    meal_scope: mealPlan.length > 0 ? "一周食谱" : "",
    meal_plan: mealPlan,
    sections,
    emergency: scenarios.length > 0
      ? { red_flags: [], immediate_steps: [], do_not: [], call_120: [], scenarios }
      : null,
    disclaimer: "",
    references: Array.isArray(plan.references) ? plan.references : [],
  };
}

function MiniChart({ series, label, unit, tint }) {
  if (!series) {
    return (
      <div className="rounded-xl bg-[#FAF9F7] px-3 py-3 text-center text-[11px] text-stone-400">
        再记录一次{label}
      </div>
    );
  }
  const delta = Math.round((series.latest.value - series.first.value) * 10) / 10;
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] tracking-widest text-stone-400">{label}</span>
        <span className="text-[11px] text-stone-500">
          <strong className="text-stone-800">{series.latest.value}</strong> {unit}
          {series.single ? (
            <span className="ml-1 text-stone-400">首次记录</span>
          ) : (
            <span className={`ml-1 ${delta >= 0 ? "text-emerald-600" : "text-rose-500"}`}>
              {delta >= 0 ? "+" : ""}{delta}
            </span>
          )}
        </span>
      </div>
      <svg viewBox="0 0 300 80" className="mt-1 h-16 w-full" role="img" aria-label={`${label}趋势`}>
        {series.single ? (
          <>
            <line x1="0" y1="48" x2="300" y2="48" stroke={`${tint?.[1] || "#5b6c9e"}25`} strokeDasharray="4 4" />
            <circle cx="150" cy="48" r="5" fill={tint?.[2] || "#384877"} />
            <circle cx="150" cy="48" r="10" fill={`${tint?.[2] || "#384877"}18`} />
          </>
        ) : (
          <>
            <path
              d={`${series.path} L300,80 L0,80 Z`}
              fill={`${tint?.[1] || "#5b6c9e"}18`}
              stroke="none"
            />
            <path d={series.path} fill="none" stroke={tint?.[2] || "#384877"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            {series.points.map((point) => (
              <circle key={`${point.date}-${point.x}`} cx={point.x} cy={point.y} r="2.4" fill={tint?.[2] || "#384877"} />
            ))}
          </>
        )}
      </svg>
      <div className="flex justify-between text-[9px] text-stone-400">
        <span>{series.first.date.slice(5)}</span>
        <span>{series.single ? "再记录一次即可连线" : series.latest.date.slice(5)}</span>
      </div>
    </div>
  );
}

function ReferenceList({ references = [] }) {
  if (references.length === 0) return null;
  return (
    <div className="rounded-xl bg-[#FAF9F7] px-3 py-2">
      <div className="text-[10px] tracking-widest text-stone-400">参考来源</div>
      <div className="mt-1 space-y-0.5">
        {references.map((reference) => (
          <a
            key={reference.url}
            href={reference.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-[11px] leading-5 text-[#384877] hover:underline"
          >
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span className="truncate">{reference.title}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

export function ParentingGrowthPanel({ buddy, profile, mine, tint }) {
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
  const [handoffOpen, setHandoffOpen] = useState(false);
  const handoffTargets = useMemo(() => listHandoffTargets(mine, buddy.id), [mine, buddy.id]);
  const kitchenTarget = useMemo(
    () => handoffTargets.find((target) => /(厨房|厨|饮食|菜谱|菜单|做饭|烹饪|meal|kitchen|recipe|chef)/i.test(`${target.name} ${target.hint}`)) || null,
    [handoffTargets]
  );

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
      // 不阻塞应急类问题：没有生日也给通用建议，只提醒补充后会更精准。
      toast.info("补充出生日期后，建议会更贴合孩子的年龄");
    }
    if (generating) return;
    setGenerating(true);
    try {
      const request = note.trim() || "根据最近生长趋势给出一周营养食谱和健康建议";
      const data = await call({
        mode: "parenting_growth",
        payload: {
          child: { name: child.name || "", birth_date: child.birth_date, gender: child.gender || "" },
          records: records.slice(-20),
          request,
        },
      });
      updateParenting({
        weekly: {
          ...data,
          request,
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
      toast.success("方案已生成");
    } catch (error) {
      toast.error(error?.message || "这次没生成成功，请再试一次");
    } finally {
      setGenerating(false);
    }
  };

  const advice = useMemo(() => normalizeAdvice(weekly), [weekly]);
  const handoffText = useMemo(() => {
    if (!advice) return "";
    const childLine = [
      child.name ? `孩子：${child.name}` : "孩子",
      ageLabel(child.birth_date) ? ageLabel(child.birth_date) : "",
      formatGender(child.gender) || "",
    ].filter(Boolean).join("，");
    const meals = (advice.meal_plan || []).map((day) => `${day.day}：${day.meal}${day.note ? `（${day.note}）` : ""}`);
    const sections = (advice.sections || []).map((section) => `${section.title}：${section.content || ""}${(section.items || []).length > 0 ? `\n${section.items.join("；")}` : ""}`);
    return [
      childLine,
      advice.title,
      advice.summary,
      meals.length > 0 ? `一周餐食安排：\n${meals.join("\n")}` : "",
      ...sections,
      (advice.references || []).length > 0 ? `权威来源：${advice.references.map((ref) => ref.title).join("、")}` : "",
    ].filter(Boolean).join("\n\n").slice(0, 8000);
  }, [advice, child.name, child.birth_date, child.gender]);

  return (
    <div className="space-y-3 md:space-y-4">
      <PanelCard>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: `${tint?.[1] || "#5b6c9e"}18`, color: tint?.[2] || "#384877" }}>
              <Baby className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-[14px] font-semibold text-stone-900 md:text-[15px]">{child.name || "孩子"}</h3>
              <p className="text-[10px] text-stone-400 md:text-[11px]">
                {ageLabel(child.birth_date) || "设置出生日期"}
                {formatGender(child.gender) ? ` · ${formatGender(child.gender)}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingChild((value) => !value)}
            className="rounded-full border border-stone-200 px-2.5 py-1 text-[10px] text-stone-500 hover:border-stone-300 md:px-3 md:text-[11px]"
          >
            {editingChild ? "完成" : "编辑"}
          </button>
        </div>

        {editingChild && (
          <div className="mt-2.5 grid gap-2 sm:grid-cols-4">
            <input
              value={childForm.name}
              onChange={(event) => setChildForm((cur) => ({ ...cur, name: event.target.value }))}
              placeholder="小名"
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
              <option value="">性别</option>
              <option value="male">男</option>
              <option value="female">女</option>
              <option value="other">其他</option>
            </select>
            <button
              type="button"
              onClick={saveChild}
              className="rounded-xl bg-[#384877] px-3 py-2 text-sm font-medium text-white"
            >
              保存
            </button>
          </div>
        )}

        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
          <MiniChart series={heightSeries} label="身高" unit="cm" tint={tint} />
          <MiniChart series={weightSeries} label="体重" unit="kg" tint={tint} />
        </div>

        <form onSubmit={addRecord} className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_1.4fr_auto]">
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
            placeholder="备注"
            maxLength={120}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
          />
          <TintButton tint={tint} className="!min-h-[38px] !px-3 text-sm">
            记录
          </TintButton>
        </form>
        {latest && (
          <p className="mt-1.5 text-[10px] text-stone-400">
            最近 {latest.date} · {latest.height_cm ? `身高 ${latest.height_cm} cm` : ""} {latest.weight_kg ? `体重 ${latest.weight_kg} kg` : ""}
          </p>
        )}
        {records.length > 0 && (
          <div className="mt-2">
            <div className="text-[9px] tracking-widest text-stone-400">最近记录</div>
            <div className="mt-1 flex gap-1.5 overflow-x-auto pb-0.5">
              {[...records].reverse().slice(0, 8).map((record) => (
                <div key={record.id || record.date} className="shrink-0 rounded-lg bg-[#FAF9F7] px-2 py-1 text-[10px] text-stone-500">
                  <span className="text-stone-400">{record.date.slice(5)}</span>
                  {record.height_cm ? ` · ${record.height_cm}cm` : ""}
                  {record.weight_kg ? ` · ${record.weight_kg}kg` : ""}
                </div>
              ))}
            </div>
          </div>
        )}
      </PanelCard>

      <PanelCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-stone-400 md:text-xs">
            <ChefHat className="h-3.5 w-3.5" /> 按需养育方案
          </div>
          <TintButton tint={tint} onClick={generatePlan} disabled={generating} className="!min-h-[32px] !px-3 text-[11px]">
            {generating ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Sparkles className="mr-1 h-3 w-3" />}
            {generating ? "生成中…" : advice ? "重新生成" : "生成方案"}
          </TintButton>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK_REQUESTS.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => setNote(text)}
              className={`rounded-full border px-2.5 py-1 text-[10px] transition-colors ${
                note === text
                  ? "border-[#384877] bg-[#384877] text-white"
                  : "border-stone-200 text-stone-500 hover:border-stone-300"
              }`}
            >
              {text}
            </button>
          ))}
        </div>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="例如：给我一份孩子一周的营养早餐；孩子发烧 38.5℃ 应该怎么处理…"
          rows={2}
          maxLength={800}
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[13px] outline-none focus:border-[#384877] sm:text-sm"
        />
        <p className="mt-1 text-[9px] leading-relaxed text-stone-400">
          搭子会按你的问题给对应内容：要餐食就给一周餐食安排，问发烧/过敏/噎住就给应急处理与就医信号，并附权威来源。
        </p>

        {!advice ? (
          <div className="mt-2 rounded-2xl border border-dashed border-stone-200 px-4 py-5 text-center">
            <ChefHat className="mx-auto h-5 w-5 text-stone-300" />
            <p className="mt-1.5 text-[12px] text-stone-500">写下你现在想解决的问题，搭子按需给方案</p>
          </div>
        ) : (
          <div className="mt-2.5 space-y-2.5">
            {advice.title && <div className="text-[14px] font-semibold leading-snug text-stone-900">{advice.title}</div>}
            {advice.summary && (
              <div className="rounded-xl bg-[#FAF9F7] px-3 py-2 text-[12px] leading-relaxed text-stone-600">
                {advice.summary}
              </div>
            )}

            {advice.meal_plan.length > 0 && (
              <div>
                <div className="text-[10px] tracking-widest text-stone-400">
                  {advice.meal_scope || "餐食安排"}
                </div>
                <div className="mt-1 grid gap-2 sm:grid-cols-2">
                  {advice.meal_plan.map((day, index) => (
                    <div key={`${day.day}-${index}`} className="rounded-xl border border-stone-100 bg-white p-2.5 md:p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-stone-800">
                          {day.day || WEEK_DAYS[index] || `第 ${index + 1} 天`}
                        </span>
                        {day.note && <span className="max-w-[60%] truncate text-[9px] text-stone-400">{day.note}</span>}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-stone-600">{day.meal}</p>
                      {Array.isArray(day.items) && day.items.length > 0 && (
                        <ul className="mt-1 space-y-0.5">
                          {day.items.map((item) => (
                            <li key={item} className="text-[10px] leading-4 text-stone-500">· {item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {advice.sections.map((section) => (
              <div key={section.title} className="rounded-xl border border-stone-100 bg-white p-2.5 md:p-3">
                <div className="text-[12px] font-semibold leading-snug text-stone-800">{section.title}</div>
                {section.content && (
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-stone-600">{section.content}</p>
                )}
                {Array.isArray(section.items) && section.items.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {section.items.map((item) => (
                      <li key={item} className="flex items-start gap-1.5 text-[11px] leading-5 text-stone-600">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full" style={{ background: tint?.[1] || "#5b6c9e" }} />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}

            {advice.emergency && (
              <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-2.5 md:p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" /> 应急处理
                </div>
                {Array.isArray(advice.emergency.red_flags) && advice.emergency.red_flags.length > 0 && (
                  <div className="mt-2 rounded-lg bg-white p-2.5">
                    <div className="text-[10px] font-medium text-rose-700">出现这些情况立即就医 / 拨打 120</div>
                    <ul className="mt-1 space-y-0.5">
                      {advice.emergency.red_flags.map((item) => (
                        <li key={item} className="text-[11px] leading-5 text-rose-700">· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {Array.isArray(advice.emergency.immediate_steps) && advice.emergency.immediate_steps.length > 0 && (
                  <div className="mt-2 rounded-lg bg-white p-2.5">
                    <div className="text-[10px] font-medium text-stone-600">现在可以按顺序做</div>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] leading-5 text-stone-600">
                      {advice.emergency.immediate_steps.map((item, stepIndex) => (
                        <li key={`${item}-${stepIndex}`}>{item}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {Array.isArray(advice.emergency.do_not) && advice.emergency.do_not.length > 0 && (
                  <div className="mt-2 rounded-lg bg-white p-2.5">
                    <div className="text-[10px] font-medium text-amber-700">不要这样做</div>
                    <ul className="mt-1 space-y-0.5">
                      {advice.emergency.do_not.map((item) => (
                        <li key={item} className="text-[11px] leading-5 text-amber-700">· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {Array.isArray(advice.emergency.call_120) && advice.emergency.call_120.length > 0 && (
                  <div className="mt-2 rounded-lg bg-white p-2.5">
                    <div className="text-[10px] font-medium text-rose-700">何时必须叫急救</div>
                    <ul className="mt-1 space-y-0.5">
                      {advice.emergency.call_120.map((item) => (
                        <li key={item} className="text-[11px] leading-5 text-rose-700">· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {Array.isArray(advice.emergency.scenarios) && advice.emergency.scenarios.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {advice.emergency.scenarios.map((item) => (
                      <details key={item.scenario} className="rounded-lg bg-white px-2.5 py-2">
                        <summary className="cursor-pointer text-[12px] font-medium text-stone-700">
                          {item.scenario}
                          {item.call_emergency && <span className="ml-1.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] text-rose-600">120</span>}
                        </summary>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] leading-5 text-stone-600">
                          {(item.steps || []).map((step, stepIndex) => <li key={`${step}-${stepIndex}`}>{step}</li>)}
                        </ol>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            )}

            <ReferenceList references={advice.references} />
            {(advice.disclaimer || advice.kind === "emergency") && (
              <p className="text-[9px] leading-relaxed text-stone-400">
                {advice.disclaimer || "以上为家庭护理参考，不替代医生；出现呼吸困难、抽搐、意识不清、持续高热等情况请立即拨打 120。"}
              </p>
            )}
            {handoffTargets.length > 0 && (
              <button
                type="button"
                onClick={() => setHandoffOpen(true)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2 text-[10px] font-medium text-[#384877] hover:border-[#9fb2d9]"
              >
                <Send className="h-3 w-3" />
                {kitchenTarget ? `交给${kitchenTarget.name}排成一周餐食` : "交给别的搭子继续安排"}
              </button>
            )}
          </div>
        )}
      </PanelCard>

      <BuddyHandoffDialog
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        fromBuddy={buddy}
        mine={mine}
        sourceText={handoffText}
        initialTargetId={kitchenTarget?.id || ""}
      />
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
    <div className="space-y-3 md:space-y-4">
      <PanelCard>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] tracking-widest text-stone-400 md:text-xs">
            <Camera className="h-3.5 w-3.5" /> 成长档案
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={share.visible === true}
            onClick={toggleShare}
            disabled={publishing}
            className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium transition-colors md:px-3 md:py-1.5 md:text-[11px] ${
              share.visible ? "bg-[#384877] text-white" : "border border-stone-200 text-stone-500"
            }`}
          >
            <Users className="h-3 w-3" />
            {publishing ? "同步中…" : share.visible ? "协同可见" : "仅自己可见"}
          </button>
        </div>
        {share.visible && share.task_id && (
          <a
            href={`/buddyspace?buddy=${encodeURIComponent(buddy.id)}&tab=${encodeURIComponent("协同")}&collab=${encodeURIComponent(share.task_id)}`}
            className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#384877] hover:underline"
          >
            <Users className="h-3 w-3" /> 去协同空间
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
            placeholder="小标题，如「第一次走路」"
            maxLength={40}
            className="rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#384877]"
          />
        </div>
        <textarea
          value={form.text}
          onChange={(event) => setForm((cur) => ({ ...cur, text: event.target.value }))}
          placeholder="发生了什么？"
          rows={2}
          maxLength={1000}
          className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[13px] outline-none focus:border-[#384877] sm:text-sm"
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
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-2.5 py-1.5 text-[11px] text-stone-500 hover:border-stone-300 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            {uploading ? "上传中…" : photo ? "换一张" : "照片"}
          </button>
          {photo && (
            <span className="inline-flex items-center gap-1.5 text-[10px] text-stone-400">
              <img src={photo.url} alt="" className="h-8 w-8 rounded-lg object-cover" />
            </span>
          )}
          <button
            type="button"
            onClick={addEntry}
            disabled={saving || uploading}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#384877] px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {saving ? "保存中…" : "保存"}
          </button>
        </div>
      </PanelCard>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-5 text-center text-[12px] text-stone-400">
          还没有成长记录
        </div>
      ) : (
        <div className="relative space-y-3 pl-3 md:pl-4">
          <div className="absolute bottom-2 left-[5px] top-2 w-px bg-stone-200 md:left-1" />
          {sorted.map((entry) => (
            <div key={entry.id} className="relative">
              <span className="absolute -left-3 top-3.5 h-2 w-2 rounded-full border-2 border-white bg-[#384877] md:-left-4 md:top-4 md:h-2.5 md:w-2.5" />
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                {entry.photo_url && (
                  <img src={entry.photo_url} alt={entry.title || "成长照片"} className="max-h-56 w-full object-cover md:max-h-72" />
                )}
                <div className="p-3 md:p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                        <CalendarDays className="h-3 w-3" /> {entry.date}
                      </div>
                      {entry.title && <h4 className="mt-0.5 text-[13px] font-semibold text-stone-900 md:text-[14px]">{entry.title}</h4>}
                      {entry.text && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-stone-600 md:text-[12px]">{entry.text}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      aria-label="删除"
                      className="shrink-0 rounded-full p-1 text-stone-300 hover:bg-rose-50 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {entry.ai_reply && (
                    <div className="mt-2 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-2.5 py-1.5 md:px-3 md:py-2">
                      <div className="flex items-center gap-1 text-[9px] text-[#6d7fa5]">
                        <Sparkles className="h-3 w-3" /> {buddy.name}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-5 text-[#384877] md:text-[12px]">{entry.ai_reply}</p>
                      {entry.ai_highlight && <p className="mt-0.5 text-[10px] text-[#6d7fa5]">{entry.ai_highlight}</p>}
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
    return <div className="flex h-full items-center justify-center text-xs text-stone-400"><Loader2 className="mr-2 h-4 w-4 animate-spin" /></div>;
  }
  if (!data?.visible) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center">
        <p className="text-[12px] leading-6 text-stone-400">成长档案未开放</p>
      </div>
    );
  }

  const child = data.child || {};
  return (
    <div className="h-full space-y-2.5 overflow-y-auto px-3 py-3 md:space-y-3 md:px-4 md:py-3.5">
      <div className="rounded-2xl bg-[#F7F4EC] px-3 py-2.5 md:px-3.5 md:py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] tracking-widest text-stone-400">{data.owner_name || "家长"} 的成长档案</div>
            <h3 className="mt-0.5 text-[14px] font-semibold text-stone-900 md:text-[15px]">{child.name || "孩子"}{ageLabel(child.birth_date) ? ` · ${ageLabel(child.birth_date)}` : ""}</h3>
          </div>
          <Baby className="h-5 w-5 text-stone-300 md:h-6 md:w-6" />
        </div>
      </div>
      {(data.entries || []).length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-200 p-5 text-center text-xs text-stone-400">还没有成长记录</p>
      )}
      {(data.entries || []).map((entry) => (
        <div key={entry.id} className="overflow-hidden rounded-2xl border border-stone-100 bg-white">
          {entry.photo_url && (
            <img src={entry.photo_url} alt={entry.title || "成长照片"} className="max-h-52 w-full object-cover md:max-h-64" />
          )}
          <div className="p-3 md:p-3.5">
            <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
              <CalendarDays className="h-3 w-3" /> {entry.date}
            </div>
            {entry.title && <h4 className="mt-0.5 text-[13px] font-semibold text-stone-900 md:text-[14px]">{entry.title}</h4>}
            {entry.text && <p className="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-stone-600 md:text-[12px]">{entry.text}</p>}
            {entry.ai_reply && (
              <div className="mt-1.5 rounded-xl bg-[#f6f8fd] px-2.5 py-1.5 text-[11px] leading-5 text-[#384877]">
                <Sparkles className="mr-1 inline h-3 w-3" />{entry.ai_reply}
              </div>
            )}
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleLike(entry)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                  entry.liked_by_me ? "border-rose-200 bg-rose-50 text-rose-600" : "border-stone-200 text-stone-500"
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${entry.liked_by_me ? "fill-rose-500 text-rose-500" : ""}`} />
                {entry.like_count || 0}
              </button>
              {entry.likes?.length > 0 && (
                <span className="truncate text-[9px] text-stone-400">{entry.likes.slice(0, 3).join("、")}</span>
              )}
            </div>
            {(entry.comments || []).length > 0 && (
              <div className="mt-1.5 space-y-0.5 border-t border-stone-100 pt-1.5">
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
                placeholder="留言…"
                maxLength={300}
                className="h-8 min-w-0 flex-1 rounded-full border border-stone-200 px-3 text-[11px] text-stone-700 outline-none placeholder:text-stone-400 focus:border-stone-400"
              />
              <button
                type="button"
                onClick={() => sendComment(entry)}
                disabled={!String(drafts[entry.id] || "").trim() || sending[entry.id]}
                aria-label="发送"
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
