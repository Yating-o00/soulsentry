// 家庭医生搭子专属面板：
// 健康档案（成员/病史/设备/截图/语音/手动录入）→ 轻护理 → 轻问诊 → 用药管理 → 报告评估。
// 所有 AI 结果都只做健康管理与就医决策参考，不替代医生；危险信号优先引导 120/急诊。
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, Bluetooth, Camera, Check, ChevronDown, ClipboardList, FileText,
  HeartPulse, History, Leaf, Loader2, Mic, MicOff, Pencil, Pill, Plus, Send, ShieldCheck,
  Sparkles, Stethoscope, Trash2, Upload, Users, X,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { httpRequest } from "@/api/httpClient";
import { isSelfHealthMember } from "@/lib/buddyCapturePatch";
import { formatShanghai } from "@/lib/timeCore";
import { listHandoffTargets } from "@/lib/buddyHandoff";
import BuddyHandoffDialog from "@/components/buddy/BuddyHandoffDialog";
import { useSpeechRecorder } from "@/hooks/useSpeechRecorder";
import {
  familyMemberLabel, latestRecordForMember, memberAgeLabel, medicationsForMember,
  metricSeries, normalizeFamilyMembers, normalizeHealthRecords, normalizeMedications, normalizeReports,
  normalizeTcmResult, recordsForMember, reportsForMember, riskMeta, todayKey, urgencyMeta,
} from "@/lib/familyDoctor";
import { TUTOR_ATTACHMENT_ACCEPT, uploadTutorAttachment } from "./tutorAttachments";
import { PanelCard, useBuddyAgent, useBuddyState } from "./shared";

const TABS = [
  { key: "records", label: "健康档案", icon: ClipboardList },
  { key: "care", label: "轻护理", icon: HeartPulse },
  { key: "consult", label: "轻问诊", icon: Stethoscope },
  { key: "medication", label: "用药管理", icon: Pill },
  { key: "reports", label: "报告评估", icon: FileText },
  { key: "tcm", label: "中医问诊", icon: Leaf },
];

const SECTION_META = {
  records: { label: "健康档案", desc: "家庭成员、病史、健康指标与设备同步，都在这一栏" },
  care: { label: "轻护理", desc: "按成员实际情况给运动、饮食、心理、防护、应急与慢病护理" },
  consult: { label: "轻问诊", desc: "描述症状，判断紧急程度并给出就医路径" },
  medication: { label: "用药管理", desc: "在服药物、功效禁忌、相互作用与用药提醒" },
  reports: { label: "报告评估", desc: "上传真实体检/化验报告，逐项标出异常并给出具体评估方案" },
  tcm: { label: "中医问诊", desc: "从中医整体观念出发辨证调养，结合食疗、穴位与四时养生" },
};

const TCM_QUICK = ["最近总是乏力、没精神", "失眠多梦、睡不踏实", "手脚冰凉、怕冷", "脾胃虚弱、食欲差", "容易上火、口干", "换季养生怎么调"];
const TCM_WELLNESS_BASICS = [
  { title: "顺应四时", text: "春养肝、夏养心、长夏养脾、秋养肺、冬养肾，作息饮食随节气微调。" },
  { title: "饮食有节", text: "定时定量、不过饥过饱，少生冷油腻；按体质选择温和、易消化的食材。" },
  { title: "起居有常", text: "尽量子时前入睡，午间可小憩，避免长期熬夜耗伤气血。" },
  { title: "情志调畅", text: "怒伤肝、思伤脾、忧伤肺、恐伤肾；散步、呼吸、八段锦都有助于疏解。" },
  { title: "治未病", text: "未病先防、既病防变、瘥后防复；持续不适仍要结合现代医学检查。" },
];

const METRIC_TYPES = [
  { key: "blood_pressure", label: "血压", unit: "mmHg", placeholder: "如 135/85" },
  { key: "blood_glucose", label: "血糖", unit: "mmol/L", placeholder: "如 6.2" },
  { key: "weight", label: "体重", unit: "kg", placeholder: "如 68.5" },
  { key: "heart_rate", label: "心率", unit: "次/分", placeholder: "如 78" },
  { key: "temperature", label: "体温", unit: "℃", placeholder: "如 36.8" },
  { key: "spo2", label: "血氧", unit: "%", placeholder: "如 98" },
  { key: "other", label: "其他指标", unit: "", placeholder: "如 腰围 85" },
];

const CARE_QUICK = ["一周饮食菜单", "运动护理", "饮食护理", "心理护理", "日常卫生防护", "应急预案", "慢病护理"];
const CONSULT_QUICK = ["发烧", "咳嗽", "腹痛", "头晕", "失眠", "皮疹", "血压升高", "血糖波动"];
const MED_STATUS = [
  { key: "active", label: "每日服用" },
  { key: "prn", label: "按需服用" },
  { key: "paused", label: "暂停中" },
  { key: "stopped", label: "已停用" },
];

const uid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const DEVICE_TYPES = [
  { key: "blood_pressure", label: "血压计", hint: "支持标准 BLE 血压计" },
  { key: "weight", label: "体重秤", hint: "支持标准 BLE 体重秤" },
  { key: "heart_rate", label: "心率手环", hint: "支持标准 BLE 心率设备" },
];

function parseBleMetric(type, value) {
  if (!value || typeof value.getUint8 !== "function") return null;
  if (type === "blood_pressure") {
    const flags = value.getUint8(0);
    const systolic = value.getUint16(1, true);
    const diastolic = value.getUint16(3, true);
    const factor = flags & 1 ? 7.50062 : 1;
    if (!systolic || !diastolic) return null;
    return {
      type: "blood_pressure",
      label: "血压",
      value: `${Math.round(systolic * factor)}/${Math.round(diastolic * factor)}`,
      unit: "mmHg",
    };
  }
  if (type === "weight") {
    const flags = value.getUint8(0);
    const raw = value.getUint16(1, true);
    const kg = flags & 1 ? raw * 0.01 * 0.45359237 : raw * 0.005;
    if (!(kg > 0)) return null;
    return { type: "weight", label: "体重", value: String(Math.round(kg * 10) / 10), unit: "kg" };
  }
  if (type === "heart_rate") {
    const flags = value.getUint8(0);
    const bpm = flags & 1 ? value.getUint16(1, true) : value.getUint8(1);
    if (!(bpm > 0)) return null;
    return { type: "heart_rate", label: "心率", value: String(bpm), unit: "次/分" };
  }
  return null;
}

function ToneBadge({ tone = "stone", children }) {
  const classes = tone === "rose"
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : tone === "emerald"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-stone-200 bg-white text-stone-500";
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-medium ${classes}`}>{children}</span>;
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="text-[9px] tracking-wide text-stone-400">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[8px] leading-relaxed text-stone-400">{hint}</span>}
    </label>
  );
}

function ReferenceList({ references = [] }) {
  if (references.length === 0) return null;
  return (
    <div className="rounded-xl bg-[#FAF9F7] px-3 py-2">
      <div className="text-[9px] tracking-widest text-stone-400">权威来源</div>
      <div className="mt-1 space-y-0.5">
        {references.map((reference) => (
          <a
            key={reference.url}
            href={reference.url}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-[10px] leading-5 text-[#384877] hover:underline"
          >
            <ShieldCheck className="h-3 w-3 shrink-0" />
            <span className="truncate">{reference.title}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function Disclaimer({ text }) {
  if (!text) return null;
  return <p className="rounded-xl bg-stone-50 px-3 py-2 text-[9px] leading-relaxed text-stone-400">{text}</p>;
}

function RedFlags({ items = [] }) {
  if (items.length === 0) return null;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
      <div className="flex items-center gap-1 text-[10px] font-medium text-rose-700">
        <AlertTriangle className="h-3 w-3" /> 出现以下情况请立即就医 / 拨打 120
      </div>
      <ul className="mt-1 space-y-0.5">
        {items.map((item, index) => (
          <li key={`${item}-${index}`} className="text-[10px] leading-relaxed text-rose-700">· {item}</li>
        ))}
      </ul>
    </div>
  );
}

function ReportAssessmentDetails({ report }) {
  if (!report) return null;
  const findings = Array.isArray(report.abnormal_findings) ? report.abnormal_findings : [];
  const actionPlan = Array.isArray(report.action_plan) ? report.action_plan : [];
  const listBlock = (title, items) => {
    if (!Array.isArray(items) || items.length === 0) return null;
    return (
      <div className="rounded-xl bg-[#FAF9F7] px-3 py-2">
        <div className="text-[9px] font-medium text-stone-500">{title}</div>
        <ul className="mt-1 space-y-0.5">
          {items.map((item, index) => (
            <li key={`${title}-${index}`} className="text-[9.5px] leading-relaxed text-stone-600">· {item}</li>
          ))}
        </ul>
      </div>
    );
  };
  return (
    <div className="space-y-2">
      {findings.length > 0 && (
        <div>
          <div className="text-[9px] font-medium tracking-widest text-stone-400">异常项逐项解读</div>
          <div className="mt-1 space-y-1.5">
            {findings.map((item, index) => (
              <div key={index} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="text-[10.5px] text-stone-800">{item.item}</strong>
                  {item.value && <span className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[9px] font-medium text-stone-700">{item.value}</span>}
                  {item.reference_range && <span className="text-[8.5px] text-stone-400">参考：{item.reference_range}</span>}
                  {item.direction && <ToneBadge tone={/高|低|阳性|异常/.test(item.direction) ? "amber" : "stone"}>{item.direction}</ToneBadge>}
                  {item.urgency && <ToneBadge tone={/尽快|急诊|立即/.test(item.urgency) ? "rose" : item.urgency === "观察" ? "emerald" : "amber"}>{item.urgency}</ToneBadge>}
                </div>
                {item.meaning && <p className="mt-1 whitespace-pre-wrap text-[9.5px] leading-relaxed text-stone-600">{item.meaning}</p>}
                {item.possible_causes?.length > 0 && (
                  <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">常见可能原因：{item.possible_causes.join("；")}</p>
                )}
                {item.suggested_action && (
                  <p className="mt-0.5 text-[9px] leading-relaxed text-[#384877]">这一项建议：{item.suggested_action}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {report.normal_findings?.length > 0 && (
        <div className="rounded-xl bg-[#FAF9F7] px-3 py-2">
          <div className="text-[9px] font-medium text-stone-500">正常或无需处理的关键项</div>
          <p className="mt-1 text-[9.5px] leading-relaxed text-stone-600">{report.normal_findings.join("；")}</p>
        </div>
      )}
      {report.what_it_means && (
        <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[9px] font-medium text-stone-500">整体说明</div>
          <p className="mt-1 whitespace-pre-wrap text-[9.5px] leading-relaxed text-stone-600">{report.what_it_means}</p>
        </div>
      )}
      {actionPlan.length > 0 && (
        <div>
          <div className="text-[9px] font-medium tracking-widest text-stone-400">具体评估方案</div>
          <div className="mt-1 space-y-1.5">
            {actionPlan.map((step, index) => (
              <div key={index} className="rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-stone-800">
                  <span>{index + 1}. {step.step}</span>
                  {step.timing && <ToneBadge tone="amber">{step.timing}</ToneBadge>}
                  {step.department && <ToneBadge tone="stone">{step.department}</ToneBadge>}
                </div>
                {step.detail && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-600">{step.detail}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {listBlock("生活方式调整", report.lifestyle_advice)}
      {listBlock("下一步清单", report.next_steps)}
      {listBlock("就诊时可以问医生", report.questions_for_doctor)}
      {report.follow_up && (
        <div className="rounded-xl bg-[#FAF9F7] px-3 py-2 text-[9.5px] leading-relaxed text-stone-600">
          <span className="font-medium text-stone-500">建议复查：</span>{report.follow_up}
        </div>
      )}
      <RedFlags items={report.red_flags || []} />
      <ReferenceList references={report.references || []} />
      <Disclaimer text={report.disclaimer} />
    </div>
  );
}

function Sections({ sections = [] }) {
  if (sections.length === 0) return null;
  return (
    <div className="space-y-2">
      {sections.map((section, index) => (
        <div key={`${section.title}-${index}`} className="rounded-xl border border-stone-100 bg-white px-3 py-2">
          <div className="text-[11px] font-semibold text-stone-800">{section.title}</div>
          {section.content && <p className="mt-1 whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{section.content}</p>}
          {section.items?.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {section.items.map((item, itemIndex) => (
                <li key={`${item}-${itemIndex}`} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

function Sparkline({ series, tint, label, unit }) {
  if (!series || series.length < 2) return null;
  const values = series.map((item) => item.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = 120;
  const height = 32;
  const points = series.map((item, index) => ({
    x: (index / (series.length - 1)) * width,
    y: height - ((item.value - min) / span) * (height - 6) - 3,
  }));
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const latest = series[series.length - 1];
  return (
    <div className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
      <div className="flex items-baseline justify-between">
        <span className="text-[9px] text-stone-400">{label}</span>
        <span className="text-[10px] text-stone-600">
          <strong className="text-stone-800">{latest.value}</strong> {unit || latest.unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-1 h-8 w-full" role="img" aria-label={`${label}趋势`}>
        <path d={path} fill="none" stroke={tint?.[2] || "#384877"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => (
          <circle key={index} cx={point.x} cy={point.y} r="1.8" fill={tint?.[2] || "#384877"} />
        ))}
      </svg>
      <div className="flex justify-between text-[8px] text-stone-300">
        <span>{series[0].date.slice(5)}</span>
        <span>{latest.date.slice(5)}</span>
      </div>
    </div>
  );
}

function DeviceModal({ open, onClose, onReading, onConnected, devices, tint }) {
  const [connecting, setConnecting] = useState("");
  const deviceRef = useRef(null);
  const characteristicRef = useRef(null);
  const onReadingRef = useRef(onReading);
  const onConnectedRef = useRef(onConnected);
  const [lastReading, setLastReading] = useState("");
  const accent = tint?.[2] || "#384877";

  useEffect(() => { onReadingRef.current = onReading; }, [onReading]);
  useEffect(() => { onConnectedRef.current = onConnected; }, [onConnected]);

  useEffect(() => {
    if (open) return undefined;
    try { deviceRef.current?.gatt?.disconnect?.(); } catch { /* ignore */ }
    characteristicRef.current = null;
    deviceRef.current = null;
    return undefined;
  }, [open]);
  useEffect(() => () => {
    try { deviceRef.current?.gatt?.disconnect?.(); } catch { /* ignore */ }
    characteristicRef.current = null;
    deviceRef.current = null;
  }, []);

  if (!open) return null;

  const connect = async (type) => {
    if (connecting) return;
    if (typeof navigator === "undefined" || !navigator.bluetooth) {
      toast.info("当前浏览器不支持蓝牙连接。可以改用截图上传或手动录入。");
      return;
    }
    const config = type === "blood_pressure"
      ? { service: "blood_pressure", characteristic: "blood_pressure_measurement" }
      : type === "weight"
        ? { service: "weight_scale", characteristic: "weight_measurement" }
        : { service: "heart_rate", characteristic: "heart_rate_measurement" };
    setConnecting(type);
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [config.service] }],
        optionalServices: [config.service],
      });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(config.service);
      const characteristic = await service.getCharacteristic(config.characteristic);
      await characteristic.startNotifications();
      const handler = (event) => {
        const metric = parseBleMetric(type, event.target.value);
        if (!metric) return;
        setLastReading(`${metric.label} ${metric.value} ${metric.unit}`);
        onReadingRef.current?.(metric, device.name || DEVICE_TYPES.find((item) => item.key === type)?.label || "健康设备");
      };
      characteristic.addEventListener("characteristicvaluechanged", handler);
      deviceRef.current = device;
      characteristicRef.current = characteristic;
      onConnectedRef.current?.({ name: device.name || DEVICE_TYPES.find((item) => item.key === type)?.label || "健康设备", type });
      toast.success("设备已连接，测量后会自动写入当前成员的档案");
    } catch (error) {
      toast.error(error?.message || "连接失败，请确认设备已开启并靠近手机");
    } finally {
      setConnecting("");
    }
  };

  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"><Bluetooth className="h-4 w-4" style={{ color: accent }} /> 连接健康设备</h3>
            <p className="mt-1 text-[10px] leading-relaxed text-stone-400">保持这个窗口打开，设备测量完成后会自动写入当前成员的健康档案。需要浏览器支持蓝牙（Chrome / Edge）。</p>
          </div>
          <button type="button" onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="mt-3 space-y-2">
          {DEVICE_TYPES.map((device) => (
            <button
              key={device.key}
              type="button"
              onClick={() => connect(device.key)}
              disabled={Boolean(connecting)}
              className="flex w-full items-center justify-between rounded-xl border border-stone-200 px-3 py-2.5 text-left transition-colors hover:border-stone-300 disabled:opacity-50"
            >
              <span>
                <span className="block text-[12px] font-medium text-stone-800">{device.label}</span>
                <span className="block text-[9px] text-stone-400">{device.hint}</span>
              </span>
              {connecting === device.key ? <Loader2 className="h-4 w-4 animate-spin text-stone-400" /> : <Plus className="h-4 w-4 text-stone-300" />}
            </button>
          ))}
        </div>
        {lastReading && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-700">
            已收到：{lastReading}
          </div>
        )}
        {devices.length > 0 && (
          <div className="mt-3">
            <div className="text-[9px] tracking-widest text-stone-400">已连接过的设备</div>
            <div className="mt-1 space-y-1">
              {devices.slice(-4).reverse().map((device) => (
                <div key={`${device.id}-${device.name}`} className="flex items-center justify-between rounded-lg bg-[#FAF9F7] px-2 py-1 text-[10px] text-stone-500">
                  <span className="truncate">{device.name}</span>
                  <span className="shrink-0 text-[8px] text-stone-400">{device.last_sync ? `上次同步 ${formatShanghai(device.last_sync, "MM-dd HH:mm")}` : "已连接"}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="mt-3 text-[9px] leading-relaxed text-stone-400">如果设备使用厂商私有协议无法连接，可以拍下设备读数截图上传，或用语音/手动录入。</p>
      </div>
    </div>
  );
}

export default function FamilyDoctorPanel({ buddy, mine, tint, section = null }) {
  const { state, patch } = useBuddyState(buddy.id);
  const queryClient = useQueryClient();
  const { call } = useBuddyAgent(buddy.id);
  const accent = tint?.[2] || "#384877";
  const health = state?.family_doctor && typeof state.family_doctor === "object" ? state.family_doctor : {};
  const members = useMemo(() => normalizeFamilyMembers(health.members), [health.members]);
  const records = useMemo(() => normalizeHealthRecords(health.records), [health.records]);
  const medications = useMemo(() => normalizeMedications(health.medications), [health.medications]);
  const reports = useMemo(() => normalizeReports(health.reports), [health.reports]);
  const devices = Array.isArray(health.devices) ? health.devices : [];

  const [tab, setTab] = useState(section || "records");
  useEffect(() => {
    if (!section) return;
    setTab(section);
    setExtractDraft(null);
    setReportDraft(null);
  }, [section]);
  const [selectedId, setSelectedId] = useState(health.active_member_id || "");
  const [memberEditor, setMemberEditor] = useState(null);
  const [memberSaving, setMemberSaving] = useState(false);
  const [selfBinding, setSelfBinding] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);

  const [entryType, setEntryType] = useState("blood_pressure");
  const [entryValue, setEntryValue] = useState("");
  const [entryNote, setEntryNote] = useState("");
  const [entryDate, setEntryDate] = useState(todayKey());
  const [entryText, setEntryText] = useState("");
  const [entryFromVoice, setEntryFromVoice] = useState(false);
  const [extractLoading, setExtractLoading] = useState(false);
  const [extractDraft, setExtractDraft] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [careRequest, setCareRequest] = useState("");
  const [careLoading, setCareLoading] = useState(false);
  const [consultText, setConsultText] = useState("");
  const [consultLoading, setConsultLoading] = useState(false);
  const [medForm, setMedForm] = useState(null);
  const [medGuideRequest, setMedGuideRequest] = useState("");
  const [medLoading, setMedLoading] = useState(false);
  const [reportText, setReportText] = useState("");
  const [reportTitle, setReportTitle] = useState("");
  const [reportDate, setReportDate] = useState(todayKey());
  const [reportFile, setReportFile] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportDraft, setReportDraft] = useState(null);
  const [reportSaving, setReportSaving] = useState(false);
  const [tcmText, setTcmText] = useState("");
  const [tcmLoading, setTcmLoading] = useState(false);
  const [expandedReportId, setExpandedReportId] = useState("");
  const [handoffOpen, setHandoffOpen] = useState(false);
  const handoffTargets = useMemo(() => listHandoffTargets(mine, buddy.id), [mine, buddy.id]);
  const kitchenTarget = useMemo(
    () => handoffTargets.find((target) => /(厨房|厨|饮食|菜谱|菜单|做饭|烹饪|meal|kitchen|recipe|chef)/i.test(`${target.name} ${target.hint}`)) || null,
    [handoffTargets]
  );

  const voice = useSpeechRecorder({
    onText: (text) => {
      setEntryFromVoice(true);
      setEntryText((current) => `${current}${current ? "\n" : ""}${String(text || "").slice(0, 400)}`.slice(0, 1200));
    },
  });
  const recordsRef = useRef(records);
  const healthRef = useRef(health);
  const deviceSaveRef = useRef({});
  useEffect(() => { recordsRef.current = records; }, [records]);
  useEffect(() => { healthRef.current = health; }, [health]);

  const activeMember = members.find((member) => member.id === selectedId) || null;
  const memberRecords = useMemo(() => recordsForMember(records, selectedId), [records, selectedId]);
  const memberMeds = useMemo(() => medicationsForMember(medications, selectedId), [medications, selectedId]);
  const memberReports = useMemo(() => reportsForMember(reports, selectedId), [reports, selectedId]);
  const latestRecord = useMemo(() => latestRecordForMember(records, selectedId), [records, selectedId]);
  const carePlan = selectedId ? health.care?.[selectedId] : null;
  const consult = selectedId ? health.consults?.[selectedId] : null;
  const medGuide = selectedId ? health.med_guides?.[selectedId] : null;
  const tcmResult = useMemo(() => (selectedId ? normalizeTcmResult(health.tcm?.[selectedId]) : null), [health.tcm, selectedId]);
  const medLogsToday = health.med_logs?.[todayKey()] || {};
  const careHandoffText = useMemo(() => {
    if (!carePlan) return "";
    const memberLine = activeMember
      ? `家庭成员：${familyMemberLabel(activeMember)}${activeMember.relation ? `（${activeMember.relation}）` : ""}${activeMember.allergies ? `；过敏：${activeMember.allergies}` : ""}${activeMember.conditions ? `；慢病/病史：${activeMember.conditions}` : ""}`
      : "";
    const sections = (carePlan.sections || []).map((section) => {
      const items = (section.items || []).length > 0 ? `\n${section.items.map((item) => `· ${item}`).join("\n")}` : "";
      return `${section.title}：${section.content || ""}${items}`;
    }).join("\n\n");
    return [
      memberLine,
      carePlan.title,
      carePlan.summary,
      sections,
      (carePlan.red_flags || []).length > 0 ? `需要立即就医的情况：${carePlan.red_flags.join("；")}` : "",
    ].filter(Boolean).join("\n\n").slice(0, 8000);
  }, [carePlan, activeMember]);
  const medsEndingSoon = useMemo(() => {
    const today = new Date(`${todayKey()}T00:00:00`);
    return memberMeds.filter((med) => {
      if (!med.end_date || med.status === "stopped") return false;
      const end = new Date(`${med.end_date}T00:00:00`);
      const days = Math.round((end.getTime() - today.getTime()) / 86400000);
      return days >= 0 && days <= 14;
    });
  }, [memberMeds]);

  useEffect(() => {
    if (members.length === 0) {
      if (selectedId) setSelectedId("");
      return;
    }
    if (!members.some((member) => member.id === selectedId)) {
      setSelectedId(members[0].id);
    }
  }, [members, selectedId]);

  useEffect(() => () => voice.cancel(), []);

  // 家庭档案可能越记越多，但搭子状态接口有 6 万字上限：
  // 保存前做一次裁剪，优先保留最近记录和当前成员的方案，避免整块写入失败。
  const fitFamilyHealth = (partial) => {
    const next = { ...healthRef.current, ...partial };
    // 方案/日志是 map，局部更新时保留其他成员/其他日期的数据。
    for (const key of ["care", "consults", "med_guides", "tcm"]) {
      if (partial[key] && typeof partial[key] === "object") {
        next[key] = { ...(healthRef.current[key] || {}), ...partial[key] };
      }
    }
    if (partial.med_logs && typeof partial.med_logs === "object") {
      next.med_logs = { ...(healthRef.current.med_logs || {}), ...partial.med_logs };
    }
    next.members = (Array.isArray(next.members) ? next.members : []).slice(0, 8);
    next.records = (Array.isArray(next.records) ? next.records : []).slice(-150);
    next.medications = (Array.isArray(next.medications) ? next.medications : []).slice(-80);
    next.reports = (Array.isArray(next.reports) ? next.reports : []).slice(0, 20);
    next.devices = (Array.isArray(next.devices) ? next.devices : []).slice(-10);
    if (next.med_logs && typeof next.med_logs === "object") {
      const logKeys = Object.keys(next.med_logs).sort().slice(-60);
      next.med_logs = Object.fromEntries(logKeys.map((key) => [key, next.med_logs[key]]));
    }
    const memberIds = new Set(next.members.map((member) => member?.id).filter(Boolean));
    for (const key of ["care", "consults", "med_guides", "tcm"]) {
      const map = next[key] && typeof next[key] === "object" ? next[key] : {};
      next[key] = Object.fromEntries(Object.entries(map).filter(([id]) => memberIds.has(id)));
    }
    const size = () => JSON.stringify(next).length;
    while (size() > 52000 && next.records.length > 20) next.records.splice(0, Math.min(10, next.records.length - 20));
    while (size() > 52000 && next.reports.length > 3) next.reports = next.reports.slice(0, Math.max(3, next.reports.length - 3));
    for (const id of Object.keys(next.care || {})) {
      if (size() <= 52000) break;
      if (id === next.active_member_id) continue;
      delete next.care[id];
      delete next.consults?.[id];
      delete next.med_guides?.[id];
      delete next.tcm?.[id];
    }
    healthRef.current = next;
    return next;
  };
  const updateHealth = (partial) => patch({ family_doctor: fitFamilyHealth(partial) });

  const selectMember = (id) => {
    setSelectedId(id);
    setExtractDraft(null);
    setReportDraft(null);
    setExpandedReportId("");
    setTcmText("");
    if (id) patch({ family_doctor: { active_member_id: id } });
  };

  const confirmSelfMember = async () => {
    if (!activeMember || selfBinding) return;
    if (!window.confirm(`将「${familyMemberLabel(activeMember)}」确认为本人档案？`)) return;
    setSelfBinding(true);
    try {
      await httpRequest(`/api/buddies/${encodeURIComponent(buddy.id)}/medication-self`, {
        method: "POST",
        body: { member_id: activeMember.id, expected_relation: activeMember.relation || "" },
      });
      await queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
      toast.success("已确认本人档案，可以重新提交用药记录");
    } catch (error) {
      await queryClient.invalidateQueries({ queryKey: ["buddies", "mine"] });
      toast.error(error?.message || "本人档案确认失败，请核对后重试");
    } finally {
      setSelfBinding(false);
    }
  };

  const openNewMember = () => setMemberEditor({
    id: "",
    name: "",
    relation: "",
    birth_date: "",
    gender: "",
    blood_type: "",
    allergies: "",
    conditions: "",
    medical_history: "",
  });

  const openEditMember = () => {
    if (!activeMember) return;
    setMemberEditor({ ...activeMember });
  };

  const saveMember = () => {
    if (!memberEditor || memberSaving) return;
    const name = String(memberEditor.name || "").trim().slice(0, 20);
    const relation = String(memberEditor.relation || "").trim().slice(0, 20);
    if (!name && !relation) {
      toast.info("至少填写称呼或关系");
      return;
    }
    setMemberSaving(true);
    const id = memberEditor.id || uid("member");
    const next = {
      id,
      name: name || relation,
      relation,
      birth_date: /^\d{4}-\d{2}-\d{2}$/.test(memberEditor.birth_date) ? memberEditor.birth_date : "",
      gender: ["male", "female", "other"].includes(memberEditor.gender) ? memberEditor.gender : "",
      blood_type: String(memberEditor.blood_type || "").slice(0, 10),
      allergies: String(memberEditor.allergies || "").slice(0, 300),
      conditions: String(memberEditor.conditions || "").slice(0, 300),
      medical_history: String(memberEditor.medical_history || "").slice(0, 1000),
      created_at: members.find((member) => member.id === id)?.created_at || new Date().toISOString(),
    };
    const nextMembers = memberEditor.id
      ? members.map((member) => (member.id === id ? next : member))
      : [...members, next].slice(0, 12);
    updateHealth({ members: nextMembers, active_member_id: id });
    setSelectedId(id);
    setMemberEditor(null);
    setMemberSaving(false);
    toast.success(memberEditor.id ? "成员档案已更新" : "家庭成员已添加");
  };

  const deleteMember = () => {
    if (!activeMember) return;
    if (!window.confirm(`确定删除「${familyMemberLabel(activeMember)}」及其健康记录、用药和报告吗？`)) return;
    const nextMembers = members.filter((member) => member.id !== activeMember.id);
    const nextCare = { ...(health.care || {}) };
    const nextConsults = { ...(health.consults || {}) };
    const nextGuides = { ...(health.med_guides || {}) };
    const nextTcm = { ...(health.tcm || {}) };
    delete nextCare[activeMember.id];
    delete nextConsults[activeMember.id];
    delete nextGuides[activeMember.id];
    delete nextTcm[activeMember.id];
    updateHealth({
      members: nextMembers,
      records: records.filter((record) => record.member_id !== activeMember.id),
      medications: medications.filter((med) => med.member_id !== activeMember.id),
      reports: reports.filter((report) => report.member_id !== activeMember.id),
      care: nextCare,
      consults: nextConsults,
      med_guides: nextGuides,
      tcm: nextTcm,
      active_member_id: nextMembers[0]?.id || "",
    });
    setSelectedId(nextMembers[0]?.id || "");
    toast.success("成员档案已删除");
  };

  const metricConfig = METRIC_TYPES.find((item) => item.key === entryType) || METRIC_TYPES[0];

  const addRecord = (metrics, source = "manual", note = "", date = entryDate, memberId = selectedId) => {
    if (!memberId) {
      toast.info("先添加家庭成员");
      return null;
    }
    if (!Array.isArray(metrics) || metrics.length === 0) {
      toast.info("至少填写一个健康指标");
      return null;
    }
    const record = {
      id: uid("rec"),
      member_id: memberId,
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayKey(),
      metrics,
      note: String(note || "").slice(0, 200),
      source,
      created_at: new Date().toISOString(),
    };
    const nextRecords = [...recordsRef.current, record].slice(-150);
    recordsRef.current = nextRecords;
    updateHealth({ records: nextRecords });
    return record;
  };

  const submitManualRecord = () => {
    const value = String(entryValue || "").trim();
    if (!value) {
      toast.info("填写测量数值");
      return;
    }
    if (entryType === "blood_pressure" && !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(value)) {
      toast.info("血压请按「收缩压/舒张压」填写，如 135/85");
      return;
    }
    const metric = {
      type: entryType,
      label: metricConfig.label,
      value,
      unit: metricConfig.unit,
      note: String(entryNote || "").slice(0, 80),
    };
    if (addRecord([metric], "manual", entryNote)) {
      setEntryValue("");
      setEntryNote("");
      toast.success("已记录到健康档案");
    }
  };

  const runExtract = async ({ attachments = [], request = "", source = "manual" } = {}) => {
    if (!activeMember) {
      toast.info("先添加家庭成员");
      return;
    }
    if (extractLoading) return;
    setExtractLoading(true);
    try {
      const data = await call({
        mode: "family_health",
        payload: {
          action: "extract",
          member: activeMember,
          records: memberRecords.slice(-10),
          medications: memberMeds,
          request: request || entryText.trim() || "请整理这次的健康数据",
          ...(attachments.length > 0 ? { attachments } : {}),
        },
      });
      if (!data?.records?.length && !data?.member) {
        toast.info("这次没有提取到可保存的数据，可以说得更具体一点");
        return;
      }
      setExtractDraft({ ...data, source });
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这次没识别成功，再试一次");
    } finally {
      setExtractLoading(false);
    }
  };

  const handleScreenshot = async (file) => {
    if (!file || uploading) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.info("图片不要超过 20MB");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadTutorAttachment(file);
      await runExtract({
        attachments: [{ url: uploaded.url, name: uploaded.name, type: uploaded.type }],
        request: "从这张健康设备截图/化验单里提取健康指标",
        source: "screenshot",
      });
    } catch (error) {
      toast.error(error?.message || "截图上传失败");
    } finally {
      setUploading(false);
    }
  };

  const mergeMember = (current, incoming) => {
    if (!current || !incoming) return current;
    const merged = { ...current };
    for (const key of ["name", "relation", "birth_date", "gender", "blood_type"]) {
      if (incoming[key]) merged[key] = incoming[key];
    }
    for (const key of ["allergies", "conditions", "medical_history"]) {
      const value = String(incoming[key] || "").trim();
      if (!value) continue;
      if (!String(merged[key] || "").includes(value)) {
        merged[key] = [merged[key], value].filter(Boolean).join("；");
      }
    }
    return merged;
  };

  const saveExtractDraft = () => {
    if (!extractDraft || !activeMember) return;
    const newRecords = (extractDraft.records || []).map((record) => ({
      ...record,
      id: uid("rec"),
      member_id: selectedId,
      date: record.date || todayKey(),
      source: record.source || extractDraft.source || "manual",
      created_at: new Date().toISOString(),
    }));
    const nextMember = mergeMember(activeMember, extractDraft.member);
    const nextRecords = [...recordsRef.current, ...newRecords].slice(-150);
    recordsRef.current = nextRecords;
    updateHealth({
      members: members.map((member) => (member.id === selectedId ? nextMember : member)),
      records: nextRecords,
    });
    setExtractDraft(null);
    setEntryText("");
    setEntryFromVoice(false);
    toast.success("已保存到健康档案");
  };

  const handleDeviceReading = (metric, deviceName) => {
    if (!activeMember) {
      toast.info("先在面板上方选择要记录的家庭成员");
      return;
    }
    // 心率设备可能每秒推送一次，做 5 秒节流，避免刷出大量重复记录。
    const now = Date.now();
    if (metric.type === "heart_rate" && now - (deviceSaveRef.current.heart_rate || 0) < 5000) return;
    deviceSaveRef.current[metric.type] = now;
    addRecord([metric], "device", `来自 ${deviceName}`, todayKey());
    const nextDevices = devices.map((device) => device.name === deviceName
      ? { ...device, last_sync: new Date().toISOString(), status: "connected" }
      : device);
    updateHealth({ devices: nextDevices });
    toast.success(`已同步 ${metric.label} ${metric.value}${metric.unit}`);
  };

  const handleDeviceConnected = (device) => {
    if (devices.some((item) => item.name === device.name && item.type === device.type)) return;
    updateHealth({
      devices: [...devices, {
        id: uid("device"),
        name: device.name,
        type: device.type,
        status: "connected",
        connected_at: new Date().toISOString(),
        last_sync: new Date().toISOString(),
      }].slice(-10),
    });
  };

  const generateCare = async (requestOverride = "") => {
    if (!activeMember) {
      toast.info("先添加家庭成员");
      return;
    }
    const request = String(requestOverride || careRequest || "").trim() || "根据当前健康状况给出一份轻护理方案";
    if (careLoading) return;
    setCareLoading(true);
    try {
      const data = await call({
        mode: "family_health",
        payload: {
          action: "care",
          member: activeMember,
          records: memberRecords.slice(-15),
          medications: memberMeds,
          reports: memberReports.slice(0, 5),
          request,
        },
      });
      updateHealth({ care: { ...(health.care || {}), [selectedId]: { ...data, request, generated_at: new Date().toISOString() } } });
      setCareRequest("");
      toast.success("轻护理方案已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这次没生成成功，再试一次");
    } finally {
      setCareLoading(false);
    }
  };

  const runConsult = async () => {
    if (!activeMember) {
      toast.info("先添加家庭成员");
      return;
    }
    const request = consultText.trim();
    if (!request) {
      toast.info("先描述一下症状或想咨询的问题");
      return;
    }
    if (consultLoading) return;
    setConsultLoading(true);
    try {
      const data = await call({
        mode: "family_health",
        payload: {
          action: "consult",
          member: activeMember,
          records: memberRecords.slice(-15),
          medications: memberMeds,
          reports: memberReports.slice(0, 5),
          request,
        },
      });
      updateHealth({ consults: { ...(health.consults || {}), [selectedId]: { ...data, request, generated_at: new Date().toISOString() } } });
      toast.success("问诊建议已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这次没问成，再试一次");
    } finally {
      setConsultLoading(false);
    }
  };

  const openMedForm = (med = null) => setMedForm(med ? { ...med, timesText: (med.times || []).join("、") } : {
    id: "",
    name: "",
    dose: "",
    frequency: "每日一次",
    timesText: "",
    purpose: "",
    status: "active",
    start_date: todayKey(),
    end_date: "",
    notes: "",
  });

  const saveMed = () => {
    if (!medForm) return;
    const name = String(medForm.name || "").trim();
    if (!name) {
      toast.info("填写药名");
      return;
    }
    const id = medForm.id || uid("med");
    const next = {
      id,
      member_id: selectedId,
      name: name.slice(0, 40),
      dose: String(medForm.dose || "").slice(0, 40),
      frequency: String(medForm.frequency || "").slice(0, 40),
      times: String(medForm.timesText || "").split(/[、,，\s]+/).map((time) => time.trim()).filter(Boolean).slice(0, 6),
      purpose: String(medForm.purpose || "").slice(0, 120),
      status: MED_STATUS.some((item) => item.key === medForm.status) ? medForm.status : "active",
      start_date: /^\d{4}-\d{2}-\d{2}$/.test(medForm.start_date) ? medForm.start_date : "",
      end_date: /^\d{4}-\d{2}-\d{2}$/.test(medForm.end_date) ? medForm.end_date : "",
      notes: String(medForm.notes || "").slice(0, 200),
      created_at: medications.find((med) => med.id === id)?.created_at || new Date().toISOString(),
    };
    const nextMeds = medForm.id
      ? medications.map((med) => (med.id === id ? next : med))
      : [...medications, next].slice(0, 100);
    updateHealth({ medications: nextMeds });
    setMedForm(null);
    toast.success(medForm.id ? "用药信息已更新" : "已加入用药管理");
  };

  const deleteMed = (medId) => {
    if (!window.confirm("确定删除这条用药记录吗？")) return;
    updateHealth({ medications: medications.filter((med) => med.id !== medId) });
  };

  const toggleMedTaken = (medId) => {
    const date = todayKey();
    const current = health.med_logs?.[date] || {};
    updateHealth({ med_logs: { [date]: { ...current, [medId]: !current[medId] } } });
  };

  const generateMedGuide = async () => {
    if (!activeMember) {
      toast.info("先添加家庭成员");
      return;
    }
    if (medLoading) return;
    setMedLoading(true);
    try {
      const data = await call({
        mode: "family_health",
        payload: {
          action: "medication",
          member: activeMember,
          records: memberRecords.slice(-10),
          medications: memberMeds,
          request: medGuideRequest.trim() || "请说明当前在服药物的功效、禁忌、相互作用、监测要点，并提醒需要提前准备的药",
        },
      });
      updateHealth({ med_guides: { ...(health.med_guides || {}), [selectedId]: { ...data, generated_at: new Date().toISOString() } } });
      setMedGuideRequest("");
      toast.success("用药指导已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这次没生成成功，再试一次");
    } finally {
      setMedLoading(false);
    }
  };

  const generateTcm = async (requestOverride = "") => {
    if (!activeMember) {
      toast.info("先添加家庭成员");
      return;
    }
    const request = String(requestOverride || tcmText || "").trim() || "请从中医角度给出体质调理思路和日常养生建议";
    if (tcmLoading) return;
    setTcmLoading(true);
    try {
      const data = await call({
        mode: "family_health",
        payload: {
          action: "tcm",
          member: activeMember,
          records: memberRecords.slice(-15),
          medications: memberMeds,
          reports: memberReports.slice(0, 5),
          request,
        },
      });
      updateHealth({ tcm: { ...(health.tcm || {}), [selectedId]: { ...data, request, generated_at: new Date().toISOString() } } });
      setTcmText("");
      toast.success("中医调理建议已生成");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这次没生成成功，再试一次");
    } finally {
      setTcmLoading(false);
    }
  };

  const uploadReport = async (file) => {
    if (!file || uploading) return;
    if (file.size > 50 * 1024 * 1024) {
      toast.info("报告文件不要超过 50MB，大的扫描件可以先压缩或拆分");
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadTutorAttachment(file);
      setReportFile({ url: uploaded.url, name: uploaded.name, type: uploaded.type });
      if (!reportTitle) setReportTitle(String(uploaded.name || "").replace(/\.[a-z0-9]+$/i, "").slice(0, 60));
      toast.success("报告已上传，可以开始评估");
    } catch (error) {
      toast.error(error?.message || "报告上传失败");
    } finally {
      setUploading(false);
    }
  };

  const evaluateReport = async () => {
    if (!activeMember) {
      toast.info("先添加家庭成员");
      return;
    }
    if (!reportFile && !reportText.trim()) {
      toast.info("上传报告图片/PDF，或粘贴报告文字");
      return;
    }
    if (reportLoading) return;
    setReportLoading(true);
    try {
      const reportRequest = [
        reportTitle.trim() ? `报告名称：${reportTitle.trim()}` : "",
        reportDate ? `报告日期：${reportDate}` : "",
        reportText.trim(),
      ].filter(Boolean).join("\n") || "请基于上传的真实报告逐项评估";
      const data = await call({
        mode: "family_health",
        payload: {
          action: "report",
          member: activeMember,
          records: memberRecords.slice(-10),
          medications: memberMeds,
          reports: memberReports.slice(0, 5),
          request: reportRequest,
          ...(reportFile ? { attachments: [{ url: reportFile.url, name: reportFile.name, type: reportFile.type }] } : {}),
        },
      });
      setReportDraft({ ...data, file_url: reportFile?.url || "" });
      toast.success("报告评估已生成，确认后可归档");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "这次没解读成功，再试一次");
    } finally {
      setReportLoading(false);
    }
  };

  const saveReport = () => {
    if (!reportDraft || !activeMember || reportSaving) return;
    setReportSaving(true);
    const report = {
      id: uid("report"),
      member_id: selectedId,
      date: reportDate || todayKey(),
      title: reportDraft.title || reportTitle || "医学报告",
      report_type: reportDraft.report_type || "",
      risk_level: reportDraft.risk_level || "medium",
      summary: reportDraft.summary || "",
      abnormal_findings: (reportDraft.abnormal_findings || []).slice(0, 12),
      normal_findings: (reportDraft.normal_findings || []).slice(0, 10),
      next_steps: (reportDraft.next_steps || []).slice(0, 8),
      what_it_means: String(reportDraft.what_it_means || "").slice(0, 1200),
      action_plan: (reportDraft.action_plan || []).slice(0, 8),
      lifestyle_advice: (reportDraft.lifestyle_advice || []).slice(0, 8),
      questions_for_doctor: (reportDraft.questions_for_doctor || []).slice(0, 8),
      follow_up: reportDraft.follow_up || "",
      red_flags: (reportDraft.red_flags || []).slice(0, 8),
      references: (reportDraft.references || []).slice(0, 4),
      disclaimer: reportDraft.disclaimer || "",
      file_url: reportDraft.file_url || "",
      created_at: new Date().toISOString(),
    };
    updateHealth({ reports: [report, ...reports].slice(0, 20) });
    setReportDraft(null);
    setReportFile(null);
    setReportText("");
    setReportTitle("");
    setReportDate(todayKey());
    setReportSaving(false);
    toast.success("报告已归档到该成员的健康档案");
  };

  const trendCards = [
    { type: "blood_pressure", label: "收缩压趋势", unit: "mmHg" },
    { type: "blood_glucose", label: "血糖趋势", unit: "mmol/L" },
    { type: "weight", label: "体重趋势", unit: "kg" },
  ]
    .map((item) => ({ ...item, series: metricSeries(memberRecords, selectedId, item.type) }))
    .filter((item) => item.series.length >= 2);

  return (
    <div className="space-y-3">
      <PanelCard>
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${tint?.[1] || "#5b6c9e"}18`, color: accent }}>
            <HeartPulse className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-stone-900">{SECTION_META[section || tab]?.label || "家庭健康"}</h3>
            <p className="truncate text-[10px] text-stone-400">{SECTION_META[section || tab]?.desc || "档案、护理、问诊、用药、报告与中医调理，全家人放在一处"}</p>
          </div>
        </div>

        {members.length > 0 ? (
          <>
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {members.map((member) => {
                const active = member.id === selectedId;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => selectMember(member.id)}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] transition-colors ${active ? "border-transparent text-white" : "border-stone-200 text-stone-500 hover:border-stone-300"}`}
                    style={active ? { backgroundColor: accent } : undefined}
                  >
                    {familyMemberLabel(member)}
                    {memberAgeLabel(member.birth_date) ? ` · ${memberAgeLabel(member.birth_date)}` : ""}
                  </button>
                );
              })}
              <button type="button" onClick={openNewMember} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[10px] text-stone-500 hover:border-stone-300">
                <Plus className="h-3 w-3" /> 添加成员
              </button>
            </div>
            {activeMember && (isSelfHealthMember(activeMember) ? (
              <p className="mt-1 text-[10px] text-stone-600">本人档案</p>
            ) : (
              <button type="button" onClick={confirmSelfMember} disabled={selfBinding}
                className="mt-1 rounded-full border border-stone-200 px-2.5 py-1 text-[10px] text-stone-600 hover:border-stone-400 disabled:opacity-50">
                确认为本人档案
              </button>
            ))}
          </>
        ) : (
          <div className="mt-2.5 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center">
            <Users className="mx-auto h-5 w-5 text-stone-300" />
            <p className="mt-1 text-[11px] text-stone-500">先添加家庭成员，再录入病史和健康数据</p>
            <button type="button" onClick={openNewMember} className="mt-2 rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>
              添加第一位成员
            </button>
          </div>
        )}
      </PanelCard>

      {activeMember && (
        <>
          {!section && (
          <div className="flex gap-1 overflow-x-auto rounded-2xl border border-stone-200 bg-white p-1">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-medium transition-colors ${active ? "text-white" : "text-stone-500 hover:bg-stone-50"}`}
                  style={active ? { backgroundColor: accent } : undefined}
                >
                  <Icon className="h-3 w-3" /> {item.label}
                </button>
              );
            })}
          </div>
          )}

          {tab === "records" && (
            <>
              <PanelCard>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><Activity className="h-3.5 w-3.5" /> 同步健康数据</div>
                  {latestRecord && <span className="text-[9px] text-stone-400">最近 {latestRecord.date.slice(5)}</span>}
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_1.1fr_1fr_auto]">
                  <select value={entryType} onChange={(event) => { setEntryType(event.target.value); setEntryValue(""); }} className="rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-700 outline-none focus:border-[#384877]">
                    {METRIC_TYPES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                  </select>
                  <div className="flex items-center rounded-xl border border-stone-200 px-2.5">
                    <input value={entryValue} onChange={(event) => setEntryValue(event.target.value)} placeholder={metricConfig.placeholder} className="min-w-0 flex-1 py-2 text-[11px] outline-none" />
                    {metricConfig.unit && <span className="ml-1 shrink-0 text-[9px] text-stone-400">{metricConfig.unit}</span>}
                  </div>
                  <input value={entryNote} onChange={(event) => setEntryNote(event.target.value)} placeholder="备注（可选）" maxLength={80} className="rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" />
                  <input type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} className="rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
                  <button type="button" onClick={submitManualRecord} className="rounded-xl px-3 py-2 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>记录</button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300">
                    {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />} 上传截图识别
                    <input type="file" accept="image/*,.pdf" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; handleScreenshot(file); }} />
                  </label>
                  <button type="button" onClick={() => setDeviceOpen(true)} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300">
                    <Bluetooth className="h-3 w-3" /> 连接健康设备
                  </button>
                  {voice.supported && (
                    <button
                      type="button"
                      onClick={() => (voice.recording ? voice.stop() : voice.toggle())}
                      disabled={voice.transcribing}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[9px] ${voice.recording ? "border-rose-200 bg-rose-50 text-rose-600" : "border-stone-200 text-stone-500"}`}
                    >
                      {voice.transcribing ? <Loader2 className="h-3 w-3 animate-spin" /> : voice.recording ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                      {voice.transcribing ? "识别中…" : voice.recording ? "结束录音" : "语音输入"}
                    </button>
                  )}
                </div>
                <div className="mt-2">
                  <textarea value={entryText} onChange={(event) => { setEntryFromVoice(false); setEntryText(event.target.value); }} rows={2} maxLength={1200} placeholder="也可以直接写/说：今天血压 135/85，心率 78，早上吃过降压药…" className="w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-[8px] leading-relaxed text-stone-400">截图会先识别文字和指标，确认后才写入档案。</p>
                    <button type="button" onClick={() => runExtract({ request: entryText, source: entryFromVoice ? "voice" : "manual" })} disabled={extractLoading || !entryText.trim()} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                      {extractLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} 识别并记录
                    </button>
                  </div>
                </div>

                {extractDraft && (
                  <div className="mt-2 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] font-medium text-[#38487a]">识别结果预览</div>
                      <button type="button" onClick={() => setExtractDraft(null)} className="text-[9px] text-stone-400">取消</button>
                    </div>
                    {extractDraft.summary && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{extractDraft.summary}</p>}
                    {(extractDraft.member?.name || extractDraft.member?.allergies || extractDraft.member?.conditions || extractDraft.member?.medical_history) && (
                      <p className="mt-1 text-[9px] leading-relaxed text-[#4d6180]">
                        成员信息：{[extractDraft.member.name, extractDraft.member.relation, extractDraft.member.allergies ? `过敏：${extractDraft.member.allergies}` : "", extractDraft.member.conditions ? `病史：${extractDraft.member.conditions}` : ""].filter(Boolean).join("；")}
                      </p>
                    )}
                    {(extractDraft.records || []).map((record, index) => (
                      <div key={index} className="mt-1 rounded-lg bg-white px-2 py-1.5">
                        <div className="text-[9px] text-stone-400">{record.date || todayKey()}</div>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {(record.metrics || []).map((metric, metricIndex) => (
                            <span key={metricIndex} className="rounded-full bg-[#eef2ff] px-1.5 py-0.5 text-[9px] text-[#384877]">{metric.label} {metric.value}{metric.unit}</span>
                          ))}
                          {record.note && <span className="text-[9px] text-stone-400">{record.note}</span>}
                        </div>
                      </div>
                    ))}
                    {(extractDraft.alerts || []).length > 0 && (
                      <ul className="mt-1.5 space-y-0.5">
                        {extractDraft.alerts.map((alert, index) => <li key={index} className="text-[9px] leading-relaxed text-amber-700">· {alert}</li>)}
                      </ul>
                    )}
                    <div className="mt-2 flex justify-end gap-2">
                      <button type="button" onClick={() => setExtractDraft(null)} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500">放弃</button>
                      <button type="button" onClick={saveExtractDraft} className="rounded-full px-2.5 py-1 text-[9px] font-medium text-white" style={{ backgroundColor: accent }}>保存到档案</button>
                    </div>
                  </div>
                )}
              </PanelCard>

              {trendCards.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-3">
                  {trendCards.map((item) => (
                    <Sparkline key={item.type} series={item.series} tint={tint} label={item.label} unit={item.unit} />
                  ))}
                </div>
              )}

              <PanelCard>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><History className="h-3.5 w-3.5" /> 最近记录</div>
                  <span className="text-[9px] text-stone-400">共 {memberRecords.length} 条</span>
                </div>
                {memberRecords.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-3 text-center text-[10px] text-stone-400">还没有健康数据，用上方手动、语音、截图或设备同步录入</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {[...memberRecords].reverse().slice(0, 12).map((record) => (
                      <div key={record.id} className="rounded-xl border border-stone-100 px-2.5 py-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[9px] text-stone-400">{record.date} · {record.source === "device" ? "设备同步" : record.source === "screenshot" ? "截图识别" : record.source === "voice" ? "语音录入" : "手动录入"}</span>
                          {record.note && <span className="truncate text-[8px] text-stone-400">{record.note}</span>}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {record.metrics.map((metric, index) => (
                            <span key={index} className="rounded-full bg-[#FAF9F7] px-1.5 py-0.5 text-[9px] text-stone-600">{metric.label} <strong className="text-stone-800">{metric.value}</strong>{metric.unit}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </PanelCard>
            </>
          )}

          {tab === "care" && (
            <PanelCard>
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><HeartPulse className="h-3.5 w-3.5" /> 轻护理</div>
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">运动、饮食、心理、日常卫生防护、应急预案与慢病护理——按成员实际情况给可执行的照护。</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CARE_QUICK.map((item) => (
                  <button key={item} type="button" onClick={() => setCareRequest(item)} className={`rounded-full border px-2.5 py-1 text-[9px] ${careRequest === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={careRequest === item ? { backgroundColor: accent } : undefined}>{item}</button>
                ))}
              </div>
              <textarea value={careRequest} onChange={(event) => setCareRequest(event.target.value)} rows={2} maxLength={600} placeholder="例如：爸爸高血压，想安排一周的运动和饮食护理；妈妈最近睡不好，想给她一些心理护理建议…" className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
              <div className="mt-1 flex justify-end">
                <button type="button" onClick={() => generateCare()} disabled={careLoading} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                  {careLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} {careLoading ? "生成中…" : carePlan ? "重新生成" : "生成护理方案"}
                </button>
              </div>
              {carePlan ? (
                <div className="mt-2 space-y-2">
                  <div className="rounded-xl bg-[#FAF9F7] px-3 py-2">
                    <div className="text-[12px] font-semibold text-stone-800">{carePlan.title}</div>
                    {carePlan.summary && <p className="mt-0.5 text-[10px] leading-relaxed text-stone-600">{carePlan.summary}</p>}
                  </div>
                  <Sections sections={carePlan.sections || []} />
                  <RedFlags items={carePlan.red_flags || []} />
                  <ReferenceList references={carePlan.references || []} />
                  <Disclaimer text={carePlan.disclaimer} />
                  {handoffTargets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setHandoffOpen(true)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] px-3 py-2 text-[10px] font-medium text-[#384877] hover:border-[#9fb2d9]"
                    >
                      <Send className="h-3 w-3" />
                      {kitchenTarget ? `把这份护理/菜单交给${kitchenTarget.name}` : "交给别的搭子继续执行"}
                    </button>
                  )}
                </div>
              ) : (
                <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center text-[10px] text-stone-400">还没有护理方案，写下需求让搭子按成员情况生成</p>
              )}
            </PanelCard>
          )}

          {tab === "consult" && (
            <PanelCard>
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><Stethoscope className="h-3.5 w-3.5" /> 轻问诊</div>
              <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">描述症状、持续时间和已采取措施，搭子会结合成员病史判断紧急程度，给出家庭处理、用药参考与就医路径；不做诊断，不能替代医生。</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CONSULT_QUICK.map((item) => (
                  <button key={item} type="button" onClick={() => setConsultText((current) => `${current}${current ? "，" : ""}${item}`.slice(0, 800))} className="rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500 hover:border-stone-300">{item}</button>
                ))}
              </div>
              <textarea value={consultText} onChange={(event) => setConsultText(event.target.value)} rows={3} maxLength={1200} placeholder="例如：爸爸今晚血压 165/100，头有点晕，没有胸痛，已经休息了 20 分钟…" className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
              <div className="mt-1 flex justify-end">
                <button type="button" onClick={runConsult} disabled={consultLoading} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                  {consultLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} {consultLoading ? "分析中…" : "开始问诊"}
                </button>
              </div>
              {consult ? (
                <div className="mt-2 space-y-2">
                  <div className={`rounded-xl border px-3 py-2 ${consult.urgency === "red" ? "border-rose-200 bg-rose-50" : consult.urgency === "green" ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ToneBadge tone={urgencyMeta(consult.urgency).tone}>{urgencyMeta(consult.urgency).label}</ToneBadge>
                      <span className="text-[12px] font-semibold text-stone-800">{consult.title}</span>
                    </div>
                    {consult.summary && <p className="mt-1 text-[10px] leading-relaxed text-stone-700">{consult.summary}</p>}
                    {consult.urgency === "red" && <p className="mt-1 text-[10px] font-medium text-rose-700">请立即拨打 120 或前往急诊，不要自行开车。</p>}
                  </div>
                  {consult.assessment && <div className="rounded-xl border border-stone-100 px-3 py-2"><div className="text-[9px] text-stone-400">目前能判断到什么程度</div><p className="mt-0.5 whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{consult.assessment}</p></div>}
                  {(consult.history_considerations || []).length > 0 && (
                    <div className="rounded-xl border border-[#dce5f3] bg-[#f7f9fd] px-3 py-2">
                      <div className="text-[9px] font-medium text-[#4d6180]">结合个人史的提醒</div>
                      <ul className="mt-0.5 space-y-0.5">{consult.history_considerations.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}</ul>
                    </div>
                  )}
                  {(consult.possible_directions || []).length > 0 && <div className="rounded-xl border border-stone-100 px-3 py-2"><div className="text-[9px] text-stone-400">可能的方向（需要医生确认）</div><ul className="mt-0.5 space-y-0.5">{consult.possible_directions.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}</ul></div>}
                  {(consult.home_care || []).length > 0 && <div className="rounded-xl border border-stone-100 px-3 py-2"><div className="text-[9px] text-stone-400">现在可以在家做什么</div><ul className="mt-0.5 space-y-0.5">{consult.home_care.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}</ul></div>}
                  {(consult.medication_plan || []).length > 0 && (
                    <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-stone-800"><Pill className="h-3 w-3" /> 用药方案</div>
                      <div className="mt-1.5 space-y-2">
                        {consult.medication_plan.map((med, index) => (
                          <div key={`${med.name}-${index}`} className="rounded-xl border border-stone-100 bg-[#FAF9F7] px-2.5 py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-medium text-stone-800">{med.name}</span>
                              {med.category && (
                                <ToneBadge tone={/需医生|处方/.test(med.category) ? "amber" : /非药物/.test(med.category) ? "indigo" : "emerald"}>{med.category}</ToneBadge>
                              )}
                            </div>
                            {med.purpose && <p className="mt-0.5 text-[9.5px] leading-relaxed text-stone-600"><span className="text-stone-400">适用：</span>{med.purpose}</p>}
                            {med.usage && <p className="mt-0.5 text-[9.5px] leading-relaxed text-stone-600"><span className="text-stone-400">用法：</span>{med.usage}</p>}
                            {med.contraindications?.length > 0 && <p className="mt-0.5 text-[9px] leading-relaxed text-rose-700"><span className="text-rose-400">禁忌/慎用：</span>{med.contraindications.join("；")}</p>}
                            {med.interactions?.length > 0 && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500"><span className="text-stone-400">相互作用：</span>{med.interactions.join("；")}</p>}
                            {med.monitoring?.length > 0 && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500"><span className="text-stone-400">观察：</span>{med.monitoring.join("；")}</p>}
                            {med.duration_limit && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500"><span className="text-stone-400">使用时限：</span>{med.duration_limit}</p>}
                            {med.note && <p className="mt-0.5 text-[8.5px] leading-relaxed text-amber-700">{med.note}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <RedFlags items={consult.red_flags || []} />
                  {(consult.care_pathway || []).length > 0 && (
                    <div className="rounded-xl border border-stone-100 px-3 py-2">
                      <div className="text-[9px] text-stone-400">就医路径</div>
                      <div className="mt-1 space-y-1">
                        {consult.care_pathway.map((item, index) => (
                          <div key={index} className="rounded-lg bg-[#FAF9F7] px-2 py-1.5">
                            <div className="text-[10px] font-medium text-stone-700">{item.level}{item.department ? ` · ${item.department}` : ""}</div>
                            {item.when && <div className="text-[9px] text-stone-500">{item.when}</div>}
                            {item.notes && <div className="text-[9px] text-stone-400">{item.notes}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(consult.questions_for_doctor || []).length > 0 && <div className="rounded-xl border border-stone-100 px-3 py-2"><div className="text-[9px] text-stone-400">就诊时可以问医生</div><ul className="mt-0.5 space-y-0.5">{consult.questions_for_doctor.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}</ul></div>}
                  <ReferenceList references={consult.references || []} />
                  <Disclaimer text={consult.disclaimer} />
                </div>
              ) : (
                <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-4 text-center text-[10px] text-stone-400">还没有问诊记录，先描述一下现在的症状</p>
              )}
            </PanelCard>
          )}

          {tab === "medication" && (
            <>
              <PanelCard>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><Pill className="h-3.5 w-3.5" /> 日常用药监督</div>
                  <button type="button" onClick={() => openMedForm()} className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-2.5 py-1 text-[9px] text-stone-500"><Plus className="h-3 w-3" /> 添加药物</button>
                </div>
                <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">勾选今天的服药情况；处方药请遵医嘱，不自行加减或停用。</p>
                {medsEndingSoon.length > 0 && (
                  <div className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[9px] leading-relaxed text-amber-700">
                    <span className="font-medium">备药提醒：</span>
                    {medsEndingSoon.map((med) => `${med.name}（${med.end_date} 用完）`).join("、")}，建议提前 7 天联系医生续方或备药。
                  </div>
                )}
                {memberMeds.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-3 text-center text-[10px] text-stone-400">还没有在服药物，点右上角添加</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {memberMeds.map((med) => {
                      const taken = Boolean(medLogsToday[med.id]);
                      return (
                        <div key={med.id} className="rounded-xl border border-stone-100 px-2.5 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[11px] font-medium text-stone-800">{med.name}</span>
                                {med.dose && <span className="text-[9px] text-stone-500">{med.dose}</span>}
                                <ToneBadge tone={med.status === "active" ? "emerald" : med.status === "prn" ? "amber" : "stone"}>{MED_STATUS.find((item) => item.key === med.status)?.label || "在服"}</ToneBadge>
                              </div>
                              <div className="mt-0.5 text-[9px] text-stone-400">{med.frequency}{med.times.length > 0 ? ` · ${med.times.join("、")}` : ""}{med.purpose ? ` · ${med.purpose}` : ""}</div>
                            </div>
                            <div className="flex items-center gap-1">
                              {med.status === "active" ? (
                                <button type="button" onClick={() => toggleMedTaken(med.id)} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] ${taken ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-stone-200 text-stone-500"}`}>
                                  {taken ? <Check className="h-2.5 w-2.5" /> : null} {taken ? "今天已服" : "标记已服"}
                                </button>
                              ) : null}
                              <button type="button" onClick={() => openMedForm(med)} className="text-[9px] text-stone-400"><Pencil className="h-3 w-3" /></button>
                              <button type="button" onClick={() => deleteMed(med.id)} className="text-[9px] text-stone-300 hover:text-rose-500"><Trash2 className="h-3 w-3" /></button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </PanelCard>

              <PanelCard>
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><ShieldCheck className="h-3.5 w-3.5" /> 用药指导</div>
                <textarea value={medGuideRequest} onChange={(event) => setMedGuideRequest(event.target.value)} rows={2} maxLength={600} placeholder="例如：临时发烧想吃退烧药，需要注意什么？或者：下个月要出差，哪些药需要提前准备？" className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
                <div className="mt-1 flex justify-end">
                  <button type="button" onClick={generateMedGuide} disabled={medLoading} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                    {medLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} {medLoading ? "生成中…" : "获取用药指导"}
                  </button>
                </div>
                {medGuide ? (
                  <div className="mt-2 space-y-2">
                    <div className="text-[12px] font-semibold text-stone-800">{medGuide.title}</div>
                    {(medGuide.medications || []).map((med, index) => (
                      <div key={`${med.name}-${index}`} className="rounded-xl border border-stone-100 px-3 py-2">
                        <div className="text-[11px] font-semibold text-stone-800">{med.name}{med.purpose ? ` · ${med.purpose}` : ""}</div>
                        {med.efficacy && <p className="mt-0.5 whitespace-pre-wrap text-[10px] leading-relaxed text-stone-600">{med.efficacy}</p>}
                        {med.dosage && <p className="mt-0.5 text-[9px] text-stone-500">用法：{med.dosage}</p>}
                        {(med.contraindications || []).length > 0 && <div className="mt-1 text-[9px] leading-relaxed text-rose-600">禁忌：{med.contraindications.join("；")}</div>}
                        {(med.interactions || []).length > 0 && <div className="mt-0.5 text-[9px] leading-relaxed text-amber-700">相互作用：{med.interactions.join("；")}</div>}
                        {(med.monitoring || []).length > 0 && <div className="mt-0.5 text-[9px] leading-relaxed text-stone-500">观察：{med.monitoring.join("；")}</div>}
                        {med.preparation && <div className="mt-0.5 text-[9px] leading-relaxed text-stone-500">备药：{med.preparation}</div>}
                        {med.authority_note && <div className="mt-0.5 text-[8px] leading-relaxed text-stone-400">依据：{med.authority_note}</div>}
                      </div>
                    ))}
                    {(medGuide.general_advice || []).length > 0 && <ul className="space-y-0.5 rounded-xl bg-[#FAF9F7] px-3 py-2">{medGuide.general_advice.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-stone-600">· {item}</li>)}</ul>}
                    <RedFlags items={medGuide.red_flags || []} />
                    <ReferenceList references={medGuide.references || []} />
                    <Disclaimer text={medGuide.disclaimer} />
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-3 text-center text-[10px] text-stone-400">需要了解药物功效、禁忌或相互作用时，在这里问一句</p>
                )}
              </PanelCard>
            </>
          )}

          {tab === "reports" && (
            <>
              <PanelCard>
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><FileText className="h-3.5 w-3.5" /> 报告评估</div>
                <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">上传真实体检报告、化验单、检查单或药单（图片/PDF/Word/表格均可），搭子会逐项对照报告原值、参考范围与异常标记，给出异常项解读、风险等级、具体复查/就诊方案与生活方式建议，并归档到成员档案。</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr]">
                  <input value={reportTitle} onChange={(event) => setReportTitle(event.target.value.slice(0, 60))} placeholder="报告名称（如：年度体检）" className="rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" />
                  <input type="date" value={reportDate} onChange={(event) => setReportDate(event.target.value)} className="rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" />
                </div>
                <label className="mt-2 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-stone-300 px-3 py-3 hover:border-stone-400">
                  <span className="flex items-center gap-2 text-[10px] text-stone-500">
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {reportFile ? reportFile.name : "上传报告图片 / PDF / Word / 表格（最大 50MB）"}
                  </span>
                  <span className="rounded-full border border-stone-200 px-2 py-0.5 text-[9px] text-stone-400">选择文件</span>
                  <input type="file" accept={TUTOR_ATTACHMENT_ACCEPT} className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; uploadReport(file); }} />
                </label>
                <textarea value={reportText} onChange={(event) => setReportText(event.target.value)} rows={2} maxLength={3000} placeholder="也可以粘贴报告里的文字或指标…" className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
                <div className="mt-1 flex justify-end">
                  <button type="button" onClick={evaluateReport} disabled={reportLoading || uploading} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                    {reportLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} {reportLoading ? "评估中…" : "评估报告"}
                  </button>
                </div>
                {reportDraft && (
                  <div className="mt-2 space-y-2 rounded-xl border border-[#c9d5ef] bg-[#f6f8fd] p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ToneBadge tone={riskMeta(reportDraft.risk_level).tone}>{riskMeta(reportDraft.risk_level).label}</ToneBadge>
                      <span className="text-[12px] font-semibold text-stone-800">{reportDraft.title}</span>
                      {reportDraft.report_type && <span className="text-[9px] text-stone-400">{reportDraft.report_type}</span>}
                    </div>
                    {reportDraft.summary && <p className="rounded-xl bg-white px-3 py-2 text-[10px] leading-relaxed text-stone-700">{reportDraft.summary}</p>}
                    <ReportAssessmentDetails report={reportDraft} />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setReportDraft(null)} className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-500">放弃</button>
                      <button type="button" onClick={saveReport} disabled={reportSaving} className="rounded-full px-2.5 py-1 text-[9px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                        {reportSaving ? "归档中…" : "归档到健康档案"}
                      </button>
                    </div>
                  </div>
                )}
              </PanelCard>

              <PanelCard>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><FileText className="h-3.5 w-3.5" /> 报告档案</div>
                  <span className="text-[9px] text-stone-400">共 {memberReports.length} 份</span>
                </div>
                {memberReports.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-3 text-center text-[10px] text-stone-400">还没有归档报告，解读后点「归档到健康档案」</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {memberReports.map((report) => {
                      const meta = riskMeta(report.risk_level);
                      const expanded = expandedReportId === report.id;
                      return (
                        <div key={report.id} className="rounded-xl border border-stone-100 px-2.5 py-2">
                          <button type="button" onClick={() => setExpandedReportId(expanded ? "" : report.id)} className="flex w-full items-start justify-between gap-2 text-left">
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-1"><span className="text-[11px] font-medium text-stone-800">{report.title}</span><ToneBadge tone={meta.tone}>{meta.label}</ToneBadge></span>
                              <span className="mt-0.5 block text-[9px] text-stone-400">{report.date}{report.report_type ? ` · ${report.report_type}` : ""}</span>
                            </span>
                            <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-stone-300 transition-transform ${expanded ? "rotate-180" : ""}`} />
                          </button>
                          {report.summary && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{report.summary}</p>}
                          {expanded && (
                            <div className="mt-2">
                              <ReportAssessmentDetails report={report} />
                              {report.file_url && (
                                <a href={report.file_url} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-[9px] text-[#384877] hover:underline">
                                  <FileText className="h-3 w-3" /> 查看原始报告
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </PanelCard>
            </>
          )}

          {tab === "tcm" && (
            <>
              <PanelCard>
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><Leaf className="h-3.5 w-3.5" /> 中医问诊</div>
                <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">从中医整体观念出发，结合{activeMember ? familyMemberLabel(activeMember) : "成员"}的体质、症状、慢病与在服药物，给出辨证思路、食疗、穴位、作息情志和四时养生参考。只做调养与养生指导，不替代中医师面诊和现代医学检查。</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TCM_QUICK.map((item) => (
                    <button key={item} type="button" onClick={() => setTcmText(item)} className={`rounded-full border px-2.5 py-1 text-[9px] ${tcmText === item ? "border-transparent text-white" : "border-stone-200 text-stone-500"}`} style={tcmText === item ? { backgroundColor: accent } : undefined}>{item}</button>
                  ))}
                </div>
                <textarea value={tcmText} onChange={(event) => setTcmText(event.target.value.slice(0, 600))} rows={2} maxLength={600} placeholder="描述一下最近的不适、体质特点或想调理的方向，例如：最近总乏力、睡不好，手脚凉，想从中医角度调一调…" className="mt-2 w-full resize-none rounded-xl border border-stone-200 px-3 py-2 text-[11px] outline-none focus:border-[#384877]" />
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-[8px] leading-relaxed text-stone-400">基于文字描述分析，不做确诊；孕妇、儿童、慢病和在服处方药者请先咨询医生。</p>
                  <button type="button" onClick={() => generateTcm()} disabled={tcmLoading} className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>
                    {tcmLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} {tcmLoading ? "分析中…" : tcmResult ? "重新分析" : "生成中医调理建议"}
                  </button>
                </div>

                {tcmResult ? (
                  <div className="mt-2 space-y-2 rounded-xl border border-[#d8e8dd] bg-[#f7fbf8] p-2.5">
                    <div>
                      <div className="text-[12px] font-semibold text-stone-800">{tcmResult.title}</div>
                      {tcmResult.summary && <p className="mt-1 text-[10px] leading-relaxed text-stone-600">{tcmResult.summary}</p>}
                    </div>
                    <div className="rounded-xl border border-[#cfe2d4] bg-white px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] font-medium tracking-widest text-stone-400">体质倾向</span>
                        <ToneBadge tone="emerald">{tcmResult.constitution?.type || "待进一步辨证"}</ToneBadge>
                      </div>
                      {tcmResult.constitution?.basis && <p className="mt-1 text-[9.5px] leading-relaxed text-stone-600">判断依据：{tcmResult.constitution.basis}</p>}
                      {tcmResult.constitution?.direction && <p className="mt-0.5 text-[9.5px] leading-relaxed text-[#3f6a5d]">调养方向：{tcmResult.constitution.direction}</p>}
                    </div>
                    {tcmResult.differentiation && (
                      <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
                        <div className="text-[9px] font-medium text-stone-500">辨证思路</div>
                        <p className="mt-1 whitespace-pre-wrap text-[9.5px] leading-relaxed text-stone-600">{tcmResult.differentiation}</p>
                      </div>
                    )}
                    {tcmResult.principles?.length > 0 && (
                      <div className="rounded-xl bg-white px-3 py-2">
                        <div className="text-[9px] font-medium text-stone-500">调理原则</div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {tcmResult.principles.map((item, index) => (
                            <span key={index} className="rounded-full border border-[#cfe2d4] bg-[#f2f8f4] px-2 py-0.5 text-[9px] text-[#3f6a5d]">{item}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {tcmResult.diet?.length > 0 && (
                      <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
                        <div className="text-[9px] font-medium text-stone-500">食疗与饮食调养</div>
                        <ul className="mt-1 space-y-0.5">
                          {tcmResult.diet.map((item, index) => <li key={index} className="text-[9.5px] leading-relaxed text-stone-600">· {item}</li>)}
                        </ul>
                      </div>
                    )}
                    {tcmResult.acupoints?.length > 0 && (
                      <div>
                        <div className="text-[9px] font-medium tracking-widest text-stone-400">穴位保健</div>
                        <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
                          {tcmResult.acupoints.map((point, index) => (
                            <div key={index} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                              <div className="text-[10px] font-semibold text-stone-800">{point.name}</div>
                              {point.location && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-600">定位：{point.location}</p>}
                              {point.method && <p className="mt-0.5 text-[9px] leading-relaxed text-stone-600">按揉：{point.method}</p>}
                              {point.caution && <p className="mt-0.5 text-[8.5px] leading-relaxed text-amber-700">注意：{point.caution}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {tcmResult.lifestyle?.length > 0 && (
                      <div className="rounded-xl border border-stone-100 bg-white px-3 py-2">
                        <div className="text-[9px] font-medium text-stone-500">作息 · 运动 · 情志</div>
                        <ul className="mt-1 space-y-0.5">
                          {tcmResult.lifestyle.map((item, index) => <li key={index} className="text-[9.5px] leading-relaxed text-stone-600">· {item}</li>)}
                        </ul>
                      </div>
                    )}
                    {tcmResult.seasonal_wellness?.length > 0 && (
                      <div className="rounded-xl border border-[#d8e8dd] bg-white px-3 py-2">
                        <div className="text-[9px] font-medium text-[#3f6a5d]">四时养生</div>
                        <ul className="mt-1 space-y-0.5">
                          {tcmResult.seasonal_wellness.map((item, index) => <li key={index} className="text-[9.5px] leading-relaxed text-stone-600">· {item}</li>)}
                        </ul>
                      </div>
                    )}
                    {tcmResult.wellness_tips?.length > 0 && (
                      <div className="rounded-xl border border-[#d8e8dd] bg-white px-3 py-2">
                        <div className="text-[9px] font-medium text-[#3f6a5d]">中医养生常识</div>
                        <ul className="mt-1 space-y-0.5">
                          {tcmResult.wellness_tips.map((item, index) => <li key={index} className="text-[9.5px] leading-relaxed text-stone-600">· {item}</li>)}
                        </ul>
                      </div>
                    )}
                    {tcmResult.cautions?.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                        <div className="text-[9px] font-medium text-amber-700">需要谨慎的情况</div>
                        <ul className="mt-1 space-y-0.5">
                          {tcmResult.cautions.map((item, index) => <li key={index} className="text-[9.5px] leading-relaxed text-amber-800">· {item}</li>)}
                        </ul>
                      </div>
                    )}
                    <RedFlags items={tcmResult.red_flags || []} />
                    <ReferenceList references={tcmResult.references || []} />
                    <Disclaimer text={tcmResult.disclaimer} />
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl border border-dashed border-stone-200 px-3 py-3 text-center text-[10px] text-stone-400">说说想调理的方向，这里会给出体质倾向、食疗、穴位和日常养生建议</p>
                )}
              </PanelCard>

              <PanelCard>
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-stone-800"><Leaf className="h-3.5 w-3.5" /> 中医养生常识</div>
                <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">日常养生重在顺应四时、饮食有节、起居有常、情志调畅与治未病。</p>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {TCM_WELLNESS_BASICS.map((item) => (
                    <div key={item.title} className="rounded-xl bg-[#FAF9F7] px-3 py-2">
                      <div className="text-[10px] font-medium text-stone-700">{item.title}</div>
                      <p className="mt-0.5 text-[9px] leading-relaxed text-stone-500">{item.text}</p>
                    </div>
                  ))}
                </div>
              </PanelCard>
            </>
          )}
        </>
      )}

      {memberEditor && (
        <div className="fixed inset-0 z-[96] flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" onClick={() => setMemberEditor(null)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">{memberEditor.id ? "编辑家庭成员" : "添加家庭成员"}</h3>
                <p className="mt-0.5 text-[10px] text-stone-400">病史越完整，护理、问诊和用药建议越贴合。</p>
              </div>
              <button type="button" onClick={() => setMemberEditor(null)} className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Field label="称呼"><input value={memberEditor.name} onChange={(event) => setMemberEditor((current) => ({ ...current, name: event.target.value.slice(0, 20) }))} placeholder="如：爸爸" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="关系"><input value={memberEditor.relation} onChange={(event) => setMemberEditor((current) => ({ ...current, relation: event.target.value.slice(0, 20) }))} placeholder="如：父亲" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="出生日期"><input type="date" value={memberEditor.birth_date} onChange={(event) => setMemberEditor((current) => ({ ...current, birth_date: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
              <Field label="性别"><select value={memberEditor.gender} onChange={(event) => setMemberEditor((current) => ({ ...current, gender: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]"><option value="">未填写</option><option value="male">男</option><option value="female">女</option><option value="other">其他</option></select></Field>
              <Field label="血型"><input value={memberEditor.blood_type} onChange={(event) => setMemberEditor((current) => ({ ...current, blood_type: event.target.value.slice(0, 10) }))} placeholder="如：A 型" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="过敏史"><input value={memberEditor.allergies} onChange={(event) => setMemberEditor((current) => ({ ...current, allergies: event.target.value.slice(0, 300) }))} placeholder="如：青霉素、花生" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
            </div>
            <div className="mt-2">
              <Field label="既往病史 / 慢病"><input value={memberEditor.conditions} onChange={(event) => setMemberEditor((current) => ({ ...current, conditions: event.target.value.slice(0, 300) }))} placeholder="如：高血压 10 年、2 型糖尿病" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
            </div>
            <div className="mt-2">
              <Field label="病史补充" hint="手术、住院、长期用药、家族史等，越具体越好"><textarea value={memberEditor.medical_history} onChange={(event) => setMemberEditor((current) => ({ ...current, medical_history: event.target.value.slice(0, 1000) }))} rows={3} className="mt-0.5 w-full resize-none rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setMemberEditor(null)} className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">取消</button>
              <button type="button" onClick={saveMember} disabled={memberSaving} className="rounded-full px-3 py-1.5 text-[10px] font-medium text-white disabled:opacity-50" style={{ backgroundColor: accent }}>{memberSaving ? "保存中…" : "保存成员"}</button>
            </div>
          </div>
        </div>
      )}

      {medForm && (
        <div className="fixed inset-0 z-[96] flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" onClick={() => setMedForm(null)}>
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">{medForm.id ? "编辑药物" : "添加药物"}</h3>
                <p className="mt-0.5 text-[10px] text-stone-400">只登记已经由医生开具或说明书允许的药物，不在这里自行改处方。</p>
              </div>
              <button type="button" onClick={() => setMedForm(null)} className="flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Field label="药名"><input value={medForm.name} onChange={(event) => setMedForm((current) => ({ ...current, name: event.target.value.slice(0, 40) }))} placeholder="如：氨氯地平" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="剂量"><input value={medForm.dose} onChange={(event) => setMedForm((current) => ({ ...current, dose: event.target.value.slice(0, 40) }))} placeholder="如：5mg" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="频次"><input value={medForm.frequency} onChange={(event) => setMedForm((current) => ({ ...current, frequency: event.target.value.slice(0, 40) }))} placeholder="如：每日一次" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="时间" hint="多个时间用顿号或逗号分隔"><input value={medForm.timesText} onChange={(event) => setMedForm((current) => ({ ...current, timesText: event.target.value.slice(0, 40) }))} placeholder="如：08:00、20:00" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="用途"><input value={medForm.purpose} onChange={(event) => setMedForm((current) => ({ ...current, purpose: event.target.value.slice(0, 120) }))} placeholder="如：控制血压" className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
              <Field label="状态"><select value={medForm.status} onChange={(event) => setMedForm((current) => ({ ...current, status: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]">{MED_STATUS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></Field>
              <Field label="开始日期"><input type="date" value={medForm.start_date} onChange={(event) => setMedForm((current) => ({ ...current, start_date: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
              <Field label="结束日期"><input type="date" value={medForm.end_date} onChange={(event) => setMedForm((current) => ({ ...current, end_date: event.target.value }))} className="mt-0.5 w-full rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] text-stone-600 outline-none focus:border-[#384877]" /></Field>
            </div>
            <div className="mt-2">
              <Field label="备注"><textarea value={medForm.notes} onChange={(event) => setMedForm((current) => ({ ...current, notes: event.target.value.slice(0, 200) }))} rows={2} className="mt-0.5 w-full resize-none rounded-xl border border-stone-200 px-2.5 py-2 text-[11px] outline-none focus:border-[#384877]" /></Field>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setMedForm(null)} className="rounded-full border border-stone-200 px-3 py-1.5 text-[10px] text-stone-500">取消</button>
              <button type="button" onClick={saveMed} className="rounded-full px-3 py-1.5 text-[10px] font-medium text-white" style={{ backgroundColor: accent }}>保存药物</button>
            </div>
          </div>
        </div>
      )}

      <BuddyHandoffDialog
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        fromBuddy={buddy}
        mine={mine}
        sourceText={careHandoffText}
        initialTargetId={kitchenTarget?.id || ""}
      />

      <DeviceModal
        open={deviceOpen}
        onClose={() => setDeviceOpen(false)}
        onReading={handleDeviceReading}
        onConnected={handleDeviceConnected}
        devices={devices}
        tint={tint}
      />
    </div>
  );
}
