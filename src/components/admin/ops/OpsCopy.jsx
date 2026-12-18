import React, { useMemo, useState } from "react";
import { PenLine, Copy, Megaphone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { OpsCard, Pill, BusyButton, EmptyState, inputClass, selectClass, textareaClass, copyToClipboard, fmtDateTime } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

export default function OpsCopy({ snapshot, busy, runAction, buddyId, onBuddyChange, onUseCopy }) {
  const insights = snapshot?.insights || [];
  const platforms = snapshot?.platforms || [];
  const copies = snapshot?.workspace?.copies || [];
  const [platform, setPlatform] = useState("小红书");
  const [objective, setObjective] = useState("拉新");
  const [angle, setAngle] = useState("");
  const [audience, setAudience] = useState("");
  const [filterBuddy, setFilterBuddy] = useState("all");

  const selectedInsight = insights.find((item) => item.id === buddyId);
  const filteredCopies = useMemo(() => {
    return copies.filter((item) => filterBuddy === "all" || item.buddyId === filterBuddy);
  }, [copies, filterBuddy]);

  const generate = async () => {
    if (!buddyId) {
      toast.info("先选择一颗搭子");
      return;
    }
    const result = await runAction("copy-generate", () => httpRequest("/api/admin/ops/copy", {
      method: "POST",
      body: {
        buddyId,
        platform,
        objective,
        angle: angle.trim(),
        audience: audience.trim(),
        count: 3,
      },
    }), {
      success: (res) => (res?.ai_used ? `文案 Agent 已生成 ${res.copies?.length || 0} 条候选文案` : "模型暂不可用，已生成模板文案，可继续编辑使用"),
    });
    if (result?.copies?.length) setFilterBuddy(buddyId);
  };

  const copyItem = async (item) => {
    const text = [
      item.title,
      "",
      item.body,
      "",
      (item.tags || []).map((tag) => `#${String(tag).replace(/^#/, "")}`).join(" "),
    ].filter((line, index, arr) => line || (index > 0 && arr[index - 1])).join("\n").trim();
    const ok = await copyToClipboard(text);
    if (ok) toast.success("文案已复制");
    else toast.error("复制失败，请手动选择文本");
  };

  return (
    <div className="space-y-4">
      <OpsCard
        title="文案策划 Agent · 小案"
        subtitle="按搭子洞察、平台风格和目标生成候选文案；模型不可用时会给出可编辑的模板文案。"
        icon={PenLine}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">搭子</span>
            <select value={buddyId} onChange={(event) => onBuddyChange(event.target.value)} className={`${selectClass} mt-1`}>
              {insights.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">平台</span>
            <select value={platform} onChange={(event) => setPlatform(event.target.value)} className={`${selectClass} mt-1`}>
              {platforms.map((item) => (
                <option key={item.name} value={item.name}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">运营目标</span>
            <select value={objective} onChange={(event) => setObjective(event.target.value)} className={`${selectClass} mt-1`}>
              {["拉新", "唤醒", "口碑", "活动"].map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">切入角度（可选）</span>
            <input
              value={angle}
              onChange={(event) => setAngle(event.target.value.slice(0, 120))}
              placeholder="例如：陪写作业不吼娃 / 断更后的重新开始"
              className={`${inputClass} mt-1`}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[11px] text-[#384877]/55">目标人群补充（可选）</span>
            <input
              value={audience}
              onChange={(event) => setAudience(event.target.value.slice(0, 120))}
              placeholder="例如：小学三四年级、晚上陪写作业的妈妈"
              className={`${inputClass} mt-1`}
            />
          </label>
        </div>
        {selectedInsight && (
          <div className="mt-3 rounded-xl bg-[#F4F7FD] px-3 py-2 text-[11px] leading-5 text-[#384877]/60">
            <span className="font-medium text-[#384877]">{selectedInsight.name}：</span>
            {(selectedInsight.analysis?.hooks || selectedInsight.baseline?.hooks || []).slice(0, 3).join(" / ")}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] leading-5 text-[#384877]/45">
            {platforms.find((item) => item.name === platform)?.style}
          </span>
          <BusyButton busy={busy["copy-generate"]} onClick={generate}>
            {busy["copy-generate"] ? "文案 Agent 撰写中…" : "生成 3 条文案"}
          </BusyButton>
        </div>
      </OpsCard>

      <OpsCard
        title="文案候选"
        subtitle={`共 ${copies.length} 条已保存文案；可复制发布，或直接带入投放计划。`}
        icon={Sparkles}
        action={(
          <select value={filterBuddy} onChange={(event) => setFilterBuddy(event.target.value)} className={`${selectClass} !w-auto !py-1 !text-xs`}>
            <option value="all">全部搭子</option>
            {insights.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        )}
      >
        {filteredCopies.length === 0 ? (
          <EmptyState>还没有文案，先在上方选择搭子和平台生成一版。</EmptyState>
        ) : (
          <div className="space-y-3">
            {filteredCopies.slice(0, 40).map((item) => (
              <article key={item.id} className="rounded-2xl border border-[#c9d5ef] bg-[#FAFBFE] p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-6 text-[#384877]">{item.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Pill>{item.buddyName || item.buddyId}</Pill>
                      <Pill tone="gray">{item.platform}</Pill>
                      <Pill tone="purple">{item.objective || "拉新"}</Pill>
                      <Pill tone={item.source === "agent" ? "green" : "amber"}>{item.source === "agent" ? "Agent 生成" : "模板兜底"}</Pill>
                      <span className="text-[10px] text-[#384877]/35">{fmtDateTime(item.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <button type="button" onClick={() => copyItem(item)} className="inline-flex items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-2.5 py-1 text-[11px] text-[#384877] hover:bg-[#F4F6FB]">
                      <Copy className="h-3 w-3" /> 复制
                    </button>
                    <button
                      type="button"
                      onClick={() => onUseCopy({
                        buddyId: item.buddyId,
                        platform: item.platform,
                        copyId: item.id,
                        title: item.title,
                        text: item.body,
                        stamp: Date.now(),
                      })}
                      className="inline-flex items-center gap-1 rounded-full bg-[#384877] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#2e3a62]"
                    >
                      <Megaphone className="h-3 w-3" /> 用于投放
                    </button>
                  </div>
                </div>
                {item.hook && <p className="mt-2 text-xs font-medium text-[#384877]/70">开头钩子：{item.hook}</p>}
                <div className="mt-2 whitespace-pre-wrap rounded-xl border border-[#e3e9f4] bg-white px-3 py-2.5 text-[13px] leading-6 text-[#384877]/85">
                  {item.body}
                </div>
                {(item.tags || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(item.tags || []).map((tag) => (
                      <Pill key={tag}>#{String(tag).replace(/^#/, "")}</Pill>
                    ))}
                  </div>
                )}
                <div className="mt-2 grid gap-1.5 text-[11px] leading-5 text-[#384877]/55 sm:grid-cols-2">
                  {item.cta && <div><span className="text-[#384877]/40">行动引导：</span>{item.cta}</div>}
                  {item.cover_idea && <div><span className="text-[#384877]/40">首图建议：</span>{item.cover_idea}</div>}
                  {item.compliance_note && <div className="sm:col-span-2 text-amber-700/80"><span className="text-amber-700/50">合规提醒：</span>{item.compliance_note}</div>}
                </div>
                {item.angle && <div className="mt-1.5 text-[11px] text-[#384877]/45">切入角度：{item.angle}</div>}
              </article>
            ))}
          </div>
        )}
      </OpsCard>
    </div>
  );
}
