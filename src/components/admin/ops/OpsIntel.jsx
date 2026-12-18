import React, { useMemo, useState } from "react";
import { Radar, Search, Upload, ExternalLink, Lightbulb, Tags, MessagesSquare } from "lucide-react";
import { toast } from "sonner";
import { OpsCard, Pill, BusyButton, EmptyState, inputClass, selectClass, textareaClass, fmtDateTime } from "./opsUi";
import { httpRequest } from "@/api/httpClient";

export default function OpsIntel({ snapshot, busy, runAction, buddyId, onBuddyChange }) {
  const insights = snapshot?.insights || [];
  const intel = snapshot?.workspace?.intel || [];
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [rawText, setRawText] = useState("");

  const filtered = useMemo(
    () => intel.filter((item) => !buddyId || item.buddyId === buddyId),
    [intel, buddyId]
  );
  const selectedBuddy = insights.find((item) => item.id === buddyId);

  const searchPublic = async () => {
    if (!buddyId) {
      toast.info("先选择一颗搭子");
      return;
    }
    const result = await runAction("intel-search", () => httpRequest("/api/admin/ops/intel", {
      method: "POST",
      body: { buddyId, mode: "search", query: query.trim(), title: title.trim() },
    }), { success: "公开趋势检索与情报整理完成" });
    if (result) setQuery("");
  };

  const importData = async () => {
    if (!buddyId) {
      toast.info("先选择一颗搭子");
      return;
    }
    if (rawText.trim().length < 10) {
      toast.info("请粘贴至少 10 个字的公开数据、评论摘录或关键词表");
      return;
    }
    const result = await runAction("intel-import", () => httpRequest("/api/admin/ops/intel", {
      method: "POST",
      body: {
        buddyId,
        mode: "import",
        title: title.trim(),
        source: source.trim(),
        rawText,
      },
    }), { success: "已整理并保存公开情报" });
    if (!result) return;
    setRawText("");
    setTitle("");
    setSource("");
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#c9d5ef] bg-[#F4F7FD] px-4 py-3 text-xs leading-5 text-[#384877]/70">
        情报 Agent 只使用两类合规输入：① 公开联网检索；② 由你导入的公开网页摘录、公开评论、关键词表或平台导出数据。不登录、不绕过验证码、不抓取私域聊天记录。
      </div>

      <OpsCard
        title="市场情报 Agent · 小情"
        subtitle="先搞清楚目标用户在公开平台怎么讨论、搜什么、在哪些社区聚集，再决定内容角度和投放阵地。"
        icon={Radar}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">分析搭子</span>
            <select value={buddyId} onChange={(event) => onBuddyChange(event.target.value)} className={`${selectClass} mt-1`}>
              {insights.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-[#384877]/55">情报标题（可选）</span>
            <input value={title} onChange={(event) => setTitle(event.target.value.slice(0, 120))} placeholder="例如：秋季开学季家长讨论" className={`${inputClass} mt-1`} />
          </label>
        </div>

        <div className="mt-4 rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#384877]">
            <Search className="h-3.5 w-3.5" /> 公开联网检索
          </div>
          <p className="mt-1 text-[11px] leading-5 text-[#384877]/50">
            让情报 Agent 检索公开信息，整理目标用户痛点、搜索关键词、内容形态和可参与的公开社区。
            {selectedBuddy && <span> 当前搭子关键词：{(selectedBuddy.keywords || []).slice(0, 5).join("、")}</span>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value.slice(0, 300))}
              placeholder="可补充检索词，例如：小学陪写作业 家长 焦虑 小红书"
              className={`${inputClass} min-w-[220px] flex-1`}
            />
            <BusyButton busy={busy["intel-search"]} onClick={searchPublic}>
              {busy["intel-search"] ? "公开检索中…" : "检索公开趋势"}
            </BusyButton>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-[#e3e9f4] bg-[#FAFBFE] p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#384877]">
            <Upload className="h-3.5 w-3.5" /> 导入公开数据 / 平台导出
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <input value={source} onChange={(event) => setSource(event.target.value.slice(0, 120))} placeholder="数据来源（如：小红书公开评论摘录 / 关键词表）" className={inputClass} />
          </div>
          <textarea
            value={rawText}
            onChange={(event) => setRawText(event.target.value.slice(0, 12000))}
            rows={5}
            placeholder="粘贴公开评论摘录、竞品公开内容、搜索下拉词、用户访谈记录或平台导出的公开数据（仅限你已获授权/公开可见的内容）"
            className={`${textareaClass} mt-2`}
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#384877]/35">{rawText.length} / 12000 字</span>
            <BusyButton busy={busy["intel-import"]} variant="outline" onClick={importData}>
              {busy["intel-import"] ? "整理中…" : "分析导入数据"}
            </BusyButton>
          </div>
        </div>
      </OpsCard>

      <OpsCard title="已保存情报" subtitle={`${filtered.length} 条 · 情报会作为文案与投放方案的输入`} icon={Lightbulb}>
        {filtered.length === 0 ? (
          <EmptyState>这颗搭子还没有市场情报，先做一次公开检索或导入已有公开资料。</EmptyState>
        ) : (
          <div className="space-y-3">
            {filtered.slice(0, 20).map((item) => (
              <article key={item.id} className="rounded-2xl border border-[#c9d5ef] bg-[#FAFBFE] p-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-6 text-[#384877]">{item.title || item.buddyName}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Pill tone={item.sourceType === "public_search" ? "green" : "purple"}>
                        {item.sourceType === "public_search" ? "公开联网检索" : "资料导入"}
                      </Pill>
                      <Pill>{item.buddyName || item.buddyId}</Pill>
                      <span className="text-[10px] text-[#384877]/35">{item.source} · {fmtDateTime(item.createdAt)}</span>
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-[13px] leading-6 text-[#384877]/80">{item.summary}</p>
                <div className="mt-2 grid gap-2 text-xs leading-5 text-[#384877]/65 sm:grid-cols-2">
                  {(item.painPoints || []).length > 0 && (
                    <div className="rounded-lg bg-white px-2.5 py-2">
                      <div className="mb-1 flex items-center gap-1 text-[10px] text-[#384877]/40"><MessagesSquare className="h-3 w-3" /> 用户痛点</div>
                      <ul className="space-y-0.5">
                        {(item.painPoints || []).slice(0, 4).map((value) => <li key={value}>· {value}</li>)}
                      </ul>
                    </div>
                  )}
                  {(item.opportunities || []).length > 0 && (
                    <div className="rounded-lg bg-white px-2.5 py-2">
                      <div className="mb-1 flex items-center gap-1 text-[10px] text-[#384877]/40"><Lightbulb className="h-3 w-3" /> 内容机会</div>
                      <ul className="space-y-0.5">
                        {(item.opportunities || []).slice(0, 4).map((value) => <li key={value}>· {value}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
                {(item.keywords || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Tags className="h-3 w-3 text-[#384877]/35" />
                    {(item.keywords || []).slice(0, 10).map((word) => <Pill key={word}>{word}</Pill>)}
                  </div>
                )}
                {(item.quotes || []).length > 0 && (
                  <div className="mt-2 space-y-1">
                    {(item.quotes || []).slice(0, 3).map((quote, index) => (
                      <blockquote key={`${quote}-${index}`} className="border-l-2 border-[#c9d5ef] pl-2 text-[11px] leading-5 text-[#384877]/55">
                        “{quote}”
                      </blockquote>
                    ))}
                  </div>
                )}
                {(item.references || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(item.references || []).slice(0, 6).map((ref) => (
                      <a
                        key={ref.url}
                        href={ref.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-[#c9d5ef] bg-white px-2 py-0.5 text-[10px] text-[#384877] hover:bg-[#F4F6FB]"
                      >
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{ref.title || ref.url}</span>
                      </a>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </OpsCard>
    </div>
  );
}
