// 家庭健康搭子「今日」：自由对话，也可以直接输入或调取健康档案、轻护理、轻问诊、
// 用药管理、报告评估与中医问诊里的内容。对话上下文由后端汇总各栏状态，这里提供概览与快捷入口。
import React, { useMemo } from "react";
import {
  ClipboardList, FileText, HeartPulse, Leaf, Pill, Stethoscope, Upload, Users,
} from "lucide-react";
import { toast } from "sonner";
import BuddyChatPanel from "./panels/BuddyChatPanel";
import { useBuddyState } from "./panels/shared";
import {
  familyMemberLabel, latestRecordForMember, memberAgeLabel, normalizeFamilyMembers,
  normalizeHealthRecords, normalizeMedications, normalizeReports, normalizeTcmResult,
} from "@/lib/familyDoctor";

const FAMILY_MODULES = [
  { label: "健康档案", icon: ClipboardList },
  { label: "轻护理", icon: HeartPulse },
  { label: "轻问诊", icon: Stethoscope },
  { label: "用药管理", icon: Pill },
  { label: "报告评估", icon: FileText },
  { label: "中医问诊", icon: Leaf },
];

const QUICK_ASKS = [
  { label: "调取全家健康档案", prompt: "帮我调取一下全家人的健康档案和最近指标，并告诉我最需要关注什么。" },
  { label: "查看用药情况", prompt: "帮我看看目前在用的药物，有哪些需要注意的相互作用或服用要点？" },
  { label: "回顾最近报告评估", prompt: "帮我回顾最近一份报告评估的重点、异常项和下一步建议。" },
  { label: "中医养生建议", prompt: "结合家里人的情况，从中医角度给我一些日常养生和调养建议。" },
];

const NAV_COMMANDS = ["今日", "健康档案", "轻护理", "轻问诊", "用药管理", "报告评估", "中医问诊"];

function FamilyHealthOverview({ buddy, tint, state, onSend, onOpenModule, onAttach, focusChat }) {
  const health = state?.family_doctor && typeof state.family_doctor === "object" ? state.family_doctor : {};
  const members = useMemo(() => normalizeFamilyMembers(health.members), [health.members]);
  const records = useMemo(() => normalizeHealthRecords(health.records), [health.records]);
  const medications = useMemo(() => normalizeMedications(health.medications), [health.medications]);
  const reports = useMemo(() => normalizeReports(health.reports), [health.reports]);
  const activeId = health.active_member_id || members[0]?.id || "";
  const activeMember = members.find((member) => member.id === activeId) || members[0] || null;
  const activeRecords = records.filter((record) => !activeId || record.member_id === activeId);
  const latestRecord = latestRecordForMember(records, activeId);
  const activeMeds = medications.filter((med) => (!activeId || med.member_id === activeId) && med.status !== "stopped");
  const activeReports = reports.filter((report) => !activeId || report.member_id === activeId);
  const activeKey = activeMember?.id || "";
  const care = activeKey ? health.care?.[activeKey] : null;
  const consult = activeKey ? health.consults?.[activeKey] : null;
  const tcm = useMemo(() => (activeKey ? normalizeTcmResult(health.tcm?.[activeKey]) : null), [health.tcm, activeKey]);
  const accent = tint?.[2] || "#384877";

  const sendAsk = (prompt) => {
    if (!prompt) return;
    onSend?.(prompt);
    window.setTimeout(() => focusChat?.(), 120);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="px-3.5 pb-3 pt-3" style={{ background: `linear-gradient(135deg, ${tint?.[0] || "#eef2ff"} 0%, #ffffff 82%)` }}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[9px] tracking-widest text-stone-400">
            <HeartPulse className="h-3 w-3" /> 全家健康概览
          </span>
          <span className="rounded-full bg-white/80 px-2 py-0.5 text-[8px] text-stone-500">
            {members.length > 0 ? `${members.length} 位成员` : "待添加成员"}
          </span>
        </div>
        <h3 className="mt-1 text-[15px] font-semibold leading-snug text-stone-900">和{buddy?.name || "家庭健康搭子"}自由聊，也能直接调取各栏内容</h3>
        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">
          健康档案、调理护理、问诊建议、用药、报告评估和中医调养都在同一段对话里；也可以直接口述指标、药名或上传报告让搭子记录、解读。
        </p>
      </div>

      <div className="space-y-3 p-3">
        {members.length > 0 ? (
          <div>
            <div className="flex items-center justify-between text-[9px] text-stone-400">
              <span>家庭成员</span>
              <button type="button" onClick={() => onOpenModule?.("健康档案")} className="text-[9px] text-[#384877] hover:underline">打开健康档案</button>
            </div>
            <div className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5">
              {members.slice(0, 6).map((member) => {
                const latest = latestRecordForMember(records, member.id);
                const isActive = member.id === activeId;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => sendAsk(`帮我看看${familyMemberLabel(member)}最近的健康档案、用药和报告情况。`)}
                    className={`min-w-[132px] shrink-0 rounded-xl border px-2.5 py-2 text-left transition-colors ${isActive ? "border-[#c9d5ef] bg-[#f7f9fd]" : "border-stone-100 bg-[#FAF9F7] hover:border-stone-200"}`}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className="truncate text-[10px] font-medium text-stone-700">{familyMemberLabel(member)}</span>
                      {memberAgeLabel(member.birth_date) && <span className="shrink-0 text-[8px] text-stone-400">{memberAgeLabel(member.birth_date)}</span>}
                    </span>
                    <span className="mt-0.5 block truncate text-[8.5px] text-stone-500">
                      {latest
                        ? latest.metrics.slice(0, 2).map((metric) => `${metric.label} ${metric.value}`).join(" · ")
                        : "还没有健康记录"}
                    </span>
                  </button>
                );
              })}
            </div>
            {latestRecord && activeMember && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#FAF9F7] px-2.5 py-1.5 text-[9px] text-stone-500">
                <span className="font-medium text-stone-600">{familyMemberLabel(activeMember)}</span>
                <span>{latestRecord.date}</span>
                {latestRecord.metrics.slice(0, 4).map((metric, index) => (
                  <span key={index} className="rounded-full bg-white px-1.5 py-0.5 text-[8.5px] text-stone-600">
                    {metric.label} {metric.value}{metric.unit}
                  </span>
                ))}
                <span>健康记录 {activeRecords.length} 条</span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-stone-200 bg-[#FAF9F7] px-3 py-3">
            <p className="flex items-center gap-1.5 text-[10px] font-medium text-stone-600"><Users className="h-3.5 w-3.5" /> 还没有家庭成员档案</p>
            <p className="mt-1 text-[9px] leading-relaxed text-stone-400">可以直接告诉搭子「记录爸爸血压 135/85」，或去健康档案添加成员、病史和过敏史。</p>
          </div>
        )}

        <div className="flex flex-wrap gap-1 rounded-xl bg-[#FAF9F7] p-1">
          {FAMILY_MODULES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onOpenModule?.(item.label)}
                className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[9.5px] text-stone-600 transition-colors hover:bg-white hover:text-[#384877]"
              >
                <Icon className="h-3 w-3" /> {item.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[9px] text-stone-500 sm:grid-cols-4">
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5">
            <div className="text-[8px] text-stone-400">在服药物</div>
            <div className="mt-0.5 font-medium text-stone-700">{activeMeds.length} 种</div>
          </div>
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5">
            <div className="text-[8px] text-stone-400">归档报告</div>
            <div className="mt-0.5 font-medium text-stone-700">{activeReports.length} 份</div>
          </div>
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5">
            <div className="text-[8px] text-stone-400">轻护理方案</div>
            <div className="mt-0.5 truncate font-medium text-stone-700">{care?.title || "未生成"}</div>
          </div>
          <div className="rounded-xl bg-[#FAF9F7] px-2.5 py-1.5">
            <div className="text-[8px] text-stone-400">最近轻问诊</div>
            <div className="mt-0.5 truncate font-medium text-stone-700">{consult?.title || "暂无"}</div>
          </div>
        </div>

        <div>
          <div className="text-[9px] text-stone-400">一句话调取或输入</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {QUICK_ASKS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => sendAsk(item.prompt)}
                className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[9px] text-stone-600 transition-colors hover:border-[#384877] hover:text-[#384877]"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onAttach?.();
                toast.info("选择报告或健康资料，直接发给搭子看");
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-[#f7f9fd] px-2.5 py-1 text-[9px] text-[#384877] transition-colors hover:bg-[#eef3fb]"
            >
              <Upload className="h-3 w-3" /> 上传报告/资料
            </button>
          </div>
          {tcm && (
            <p className="mt-1.5 rounded-xl bg-[#f2f8f4] px-2.5 py-1.5 text-[9px] leading-relaxed text-[#3f6a5d]">
              最近中医问诊：{tcm.constitution?.type ? `${tcm.constitution.type} · ` : ""}{tcm.summary || tcm.title}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default function FamilyHealthChatPanel({ buddy, profile, tint, projectTask = null, onOpenModule = null }) {
  const { state } = useBuddyState(buddy.id);

  const handleBeforeSend = ({ text }) => {
    const command = String(text || "").trim().match(/^(?:打开|去|进入|切换到|看看)\s*(今日|健康档案|轻护理|轻问诊|用药管理|报告评估|中医问诊)[吧呀。.!！]*$/);
    if (!command || !NAV_COMMANDS.includes(command[1]) || !onOpenModule) return null;
    const target = command[1];
    onOpenModule(target);
    return { handled: true, reply: `好，已经帮你打开「${target}」。` };
  };

  return (
    <BuddyChatPanel
      buddy={buddy}
      profile={profile}
      tint={tint}
      projectTask={projectTask}
      onBeforeSend={handleBeforeSend}
      artifacts={({ send, attach, focusChat }) => (
        <FamilyHealthOverview
          buddy={buddy}
          tint={tint}
          state={state}
          onSend={send}
          onOpenModule={onOpenModule}
          onAttach={attach}
          focusChat={focusChat}
        />
      )}
    />
  );
}
