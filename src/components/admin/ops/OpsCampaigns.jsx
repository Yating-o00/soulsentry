import React, { useEffect, useMemo, useState } from "react";
import { Megaphone, Link2, Copy, Save, Trash2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { OpsCard, Pill, BusyButton, EmptyState, inputClass, selectClass, textareaClass, copyToClipboard, fmtDateTime, fmtNumber, fmtRate } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

const STATUS_LABELS = {
  draft: "草稿",
  scheduled: "待发布",
  live: "投放中",
  paused: "已暂停",
  done: "已结束",
};
const STATUS_TONES = {
  draft: "gray",
  scheduled: "purple",
  live: "green",
  paused: "amber",
  done: "blue",
};

const METRIC_FIELDS = [
  { key: "impressions", label: "平台曝光" },
  { key: "clicks", label: "人工记录点击" },
  { key: "leads", label: "沟通线索" },
  { key: "conversations", label: "有效对话" },
  { key: "conversions", label: "人工转化" },
  { key: "cost", label: "花费（元）" },
];

function CampaignCard({ campaign, computed, busy, runAction }) {
  const [metrics, setMetrics] = useState(() => ({
    impressions: campaign.metrics?.impressions || 0,
    clicks: campaign.metrics?.clicks || 0,
    leads: campaign.metrics?.leads || 0,
    conversations: campaign.metrics?.conversations || 0,
    conversions: campaign.metrics?.conversions || 0,
    cost: campaign.metrics?.cost || 0,
  }));
  const tracking = campaign.tracking || {};
  const trackingUrl = typeof window !== "undefined" ? `${window.location.origin}${campaign.tracking_path || ""}` : campaign.tracking_path || "";

  const saveMetrics = async () => {
    const payload = Object.fromEntries(METRIC_FIELDS.map((field) => [field.key, Math.max(0, Number(metrics[field.key]) || 0)]));
    await runAction(`campaign-metrics-${campaign.id}`, () => httpRequest(`/api/admin/ops/campaigns/${campaign.id}`, {
      method: "PATCH",
      body: { metrics: payload },
    }), { success: "投放数据已更新" });
  };

  const changeStatus = async (status) => {
    await runAction(`campaign-status-${campaign.id}`, () => httpRequest(`/api/admin/ops/campaigns/${campaign.id}`, {
      method: "PATCH",
      body: { status },
    }), { success: `已标记为「${STATUS_LABELS[status]}」` });
  };

  const remove = async () => {
    if (!window.confirm("删除这条投放计划？追踪事件也会一并移除。")) return;
    await runAction(`campaign-delete-${campaign.id}`, () => httpRequest(`/api/admin/ops/campaigns/${campaign.id}`, { method: "DELETE" }), { success: "已删除投放计划" });
  };

  const copyLink = async () => {
    const ok = await copyToClipboard(trackingUrl);
    if (ok) toast.success("追踪链接已复制");
    else toast.error("复制失败，请手动复制");
  };

  const c = computed || {};

  return (
    <article className="rounded-2xl border border-[#c9d5ef] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-semibold text-[#384877]">{campaign.name}</h3>
            <Pill tone={STATUS_TONES[campaign.status] || "gray"}>{STATUS_LABELS[campaign.status] || campaign.status}</Pill>
            <Pill>{campaign.buddyName || campaign.buddyId}</Pill>
            <Pill tone="gray">{campaign.platform}</Pill>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[#384877]/40">
            <span>{campaign.objective || "拉新"}</span>
            {campaign.scheduledAt && <span>排期 {campaign.scheduledAt}</span>}
            <span>创建 {fmtDateTime(campaign.createdAt)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={campaign.status}
            onChange={(event) => changeStatus(event.target.value)}
            disabled={busy[`campaign-status-${campaign.id}`]}
            className="rounded-full border border-[#c9d5ef] bg-white px-2 py-1 text-[11px] text-[#384877]"
          >
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <BusyButton busy={busy[`campaign-delete-${campaign.id}`]} variant="danger" onClick={remove} className="!px-2 !py-1 !text-[11px]">
            <Trash2 className="h-3 w-3" /> 删除
          </BusyButton>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-[#F4F7FD] px-3 py-2">
        <Link2 className="h-3.5 w-3.5 shrink-0 text-[#384877]/50" />
        <code className="min-w-0 flex-1 truncate text-[11px] text-[#384877]/75">{trackingUrl}</code>
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-2 py-1 text-[10px] text-[#384877] hover:bg-[#F4F6FB]"
        >
          <Copy className="h-2.5 w-2.5" /> 复制链接
        </button>
        <a
          href={trackingUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#c9d5ef] bg-white px-2 py-1 text-[10px] text-[#384877] hover:bg-[#F4F6FB]"
        >
          <ExternalLink className="h-2.5 w-2.5" /> 测试
        </a>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        <MetricMini label="曝光" value={fmtNumber(c.impressions)} />
        <MetricMini label="总点击" value={fmtNumber(c.clicks)} sub={`追踪 ${fmtNumber(tracking.clicks)}`} />
        <MetricMini label="CTR" value={fmtRate(c.ctr)} />
        <MetricMini label="落地访问" value={fmtNumber(tracking.visits)} sub={`访问率 ${fmtRate(c.visit_rate)}`} />
        <MetricMini label="认领转化" value={fmtNumber(tracking.claims)} sub={`认领率 ${fmtRate(c.claim_rate)}`} />
        <MetricMini label="线索 / 转化" value={`${fmtNumber(c.leads)} / ${fmtNumber(c.conversions)}`} sub={`线索转化 ${fmtRate(c.conversion_rate)}`} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {METRIC_FIELDS.map((field) => (
          <label key={field.key} className="block">
            <span className="text-[10px] text-[#384877]/45">{field.label}</span>
            <input
              type="number"
              min="0"
              value={metrics[field.key]}
              onChange={(event) => setMetrics((prev) => ({ ...prev, [field.key]: event.target.value }))}
              className={`${inputClass} mt-0.5 !px-2 !py-1.5 !text-xs`}
            />
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] leading-4 text-[#384877]/40">
          自动统计的点击/落地/认领来自追踪链接；平台曝光、线索、转化可手动回填，请勿与追踪点击重复计数。
        </span>
        <BusyButton busy={busy[`campaign-metrics-${campaign.id}`]} variant="outline" onClick={saveMetrics} className="!px-2.5 !py-1 !text-[11px]">
          <Save className="h-3 w-3" /> 保存数据
        </BusyButton>
      </div>

      {campaign.copyText && (
        <details className="mt-3 rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] px-3 py-2">
          <summary className="cursor-pointer text-[11px] font-medium text-[#384877]/65">查看投放文案</summary>
          <div className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#384877]/70">{campaign.copyText}</div>
        </details>
      )}
    </article>
  );
}

function MetricMini({ label, value, sub }) {
  return (
    <div className="rounded-xl bg-[#FAFBFE] px-2.5 py-2">
      <div className="text-[10px] text-[#384877]/45">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-[#384877]">{value}</div>
      {sub && <div className="mt-0.5 text-[9px] text-[#384877]/40">{sub}</div>}
    </div>
  );
}

export default function OpsCampaigns({ snapshot, busy, runAction, buddyId, onBuddyChange, seed }) {
  const insights = snapshot?.insights || [];
  const platforms = snapshot?.platforms || [];
  const campaigns = snapshot?.workspace?.campaigns || [];
  const computedById = useMemo(() => {
    const map = new Map();
    for (const row of snapshot?.analytics?.campaigns || []) map.set(row.id, row.computed);
    return map;
  }, [snapshot]);

  const [platform, setPlatform] = useState("小红书");
  const [objective, setObjective] = useState("拉新");
  const [name, setName] = useState("");
  const [targetSegment, setTargetSegment] = useState("");
  const [angle, setAngle] = useState("");
  const [copyText, setCopyText] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [notes, setNotes] = useState("");
  const [copyId, setCopyId] = useState("");

  useEffect(() => {
    if (!seed) return;
    setPlatform(seed.platform || "小红书");
    setCopyText(seed.text || "");
    setCopyId(seed.copyId || "");
    setName(seed.title || "");
    setTargetSegment("");
    setAngle("");
    setScheduledAt("");
    setNotes("");
  }, [seed?.stamp]);

  const createCampaign = async () => {
    if (!buddyId) {
      toast.info("先选择一颗搭子");
      return;
    }
    const result = await runAction("campaign-create", () => httpRequest("/api/admin/ops/campaigns", {
      method: "POST",
      body: {
        buddyId,
        platform,
        objective,
        name: name.trim(),
        targetSegment: targetSegment.trim(),
        angle: angle.trim(),
        copyId,
        copyText,
        scheduledAt,
        notes,
        status: "live",
      },
    }), { success: "投放计划已创建，追踪链接会立即开始统计" });
    if (result?.campaign) {
      setName("");
      setCopyText("");
      setTargetSegment("");
      setAngle("");
      setScheduledAt("");
      setNotes("");
      setCopyId("");
    }
  };

  return (
    <div className="space-y-4">
      <OpsCard title="新建投放计划" subtitle="每条计划都有独立追踪链接：记录点击、落地访问和认领转化，不需要手工埋点。" icon={Megaphone}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
            <span className="text-[11px] text-[#384877]/55">目标</span>
            <select value={objective} onChange={(event) => setObjective(event.target.value)} className={`${selectClass} mt-1`}>
              {["拉新", "唤醒", "口碑", "活动"].map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">计划名称（可选）</span>
            <input value={name} onChange={(event) => setName(event.target.value.slice(0, 100))} placeholder="不填会自动生成" className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">目标人群（可选）</span>
            <input value={targetSegment} onChange={(event) => setTargetSegment(event.target.value.slice(0, 200))} placeholder="例如：小学三四年级家长" className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">计划发布/排期（可选）</span>
            <input value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value.slice(0, 40))} placeholder="例如：本周五 20:00" className={`${inputClass} mt-1`} />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[11px] text-[#384877]/55">内容角度（可选）</span>
            <input value={angle} onChange={(event) => setAngle(event.target.value.slice(0, 120))} placeholder="例如：陪写作业不吼娃" className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">备注（可选）</span>
            <input value={notes} onChange={(event) => setNotes(event.target.value.slice(0, 300))} placeholder="账号/素材/协作说明" className={`${inputClass} mt-1`} />
          </label>
        </div>
        <label className="mt-3 block">
          <span className="text-[11px] text-[#384877]/55">投放文案（可从「文案工坊」带入）</span>
          <textarea
            value={copyText}
            onChange={(event) => setCopyText(event.target.value.slice(0, 5000))}
            rows={4}
            placeholder="粘贴或从文案工坊点击“用于投放”带入"
            className={`${textareaClass} mt-1`}
          />
        </label>
        <div className="mt-3 flex justify-end">
          <BusyButton busy={busy["campaign-create"]} onClick={createCampaign}>
            {busy["campaign-create"] ? "创建中…" : "创建投放计划并生成追踪链接"}
          </BusyButton>
        </div>
      </OpsCard>

      <OpsCard title="投放执行与效果" subtitle={`${campaigns.length} 条计划 · 数据显示自动追踪与人工回填两部分`} icon={Megaphone}>
        {campaigns.length === 0 ? (
          <EmptyState>还没有投放计划。添加上面的表单创建第一条，并把追踪链接放进内容或私信中。</EmptyState>
        ) : (
          <div className="space-y-3">
            {campaigns.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                computed={computedById.get(campaign.id)}
                busy={busy}
                runAction={runAction}
              />
            ))}
          </div>
        )}
      </OpsCard>
    </div>
  );
}
