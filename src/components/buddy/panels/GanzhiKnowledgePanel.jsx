// 干支易象：象意词典 + 关系知识图谱（合、冲、害、三合、三会、藏干）。
import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, GitBranch, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { httpRequest } from "@/api/httpClient";
import { PanelCard } from "./shared";
import { Badge, SectionTitle } from "./destinyUi";

function NodeChip({ node, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2 py-0.5 text-[9px] ${active ? "border-transparent bg-[#384877] text-white" : "border-stone-200 text-stone-600"}`}
    >
      {node.name} <span className={active ? "text-white/70" : "text-stone-400"}>{node.element}</span>
    </button>
  );
}

export default function GanzhiKnowledgePanel() {
  const [data, setData] = useState(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("dictionary");
  const [entry, setEntry] = useState(null);
  const [graph, setGraph] = useState(null);
  const [graphLoading, setGraphLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const suffix = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    httpRequest(`/api/destiny/ganzhi${suffix}`)
      .then((result) => {
        if (!alive) return;
        setData(result);
        if (result.entry) setEntry(result.entry);
      })
      .catch(() => { if (alive) toast.error("干支词典暂时没有打开"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [query]);

  const names = useMemo(() => [...(data?.stems || []), ...(data?.branches || [])], [data]);

  const loadGraph = async (center) => {
    if (!center || graphLoading) return;
    setGraphLoading(true);
    try {
      const result = await httpRequest(`/api/destiny/ganzhi/graph?center=${encodeURIComponent(center)}`);
      setGraph(result.graph);
      setEntry(null);
      setTab("graph");
    } catch (error) {
      toast.error(error?.data?.message || error?.message || "关系图谱暂时没有打开");
    } finally {
      setGraphLoading(false);
    }
  };

  const openEntry = async (item) => {
    if (!item?.name) return;
    setEntry({ ...item, loading: true });
    try {
      const result = await httpRequest(`/api/destiny/ganzhi?q=${encodeURIComponent(item.name)}`);
      setEntry(result.entry || item);
    } catch (_error) {
      setEntry(item);
    }
  };

  return (
    <div className="space-y-2">
      <PanelCard>
        <SectionTitle icon={BookOpen} extra={<Badge tone="indigo">象意词典 · 关系图谱</Badge>}>干支易象</SectionTitle>
        <p className="mt-0.5 text-[9px] leading-relaxed text-stone-400">把十天干、十二地支当作一组象意词典：看自然、人物、身体、场所、性情与关系。点击字可以展开，也可以查看它与其他干支的合冲关系。</p>
        <div className="mt-2 flex items-center rounded-xl border border-stone-200 px-2.5">
          <Search className="h-3.5 w-3.5 text-stone-300" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value.slice(0, 40))}
            placeholder="查甲、子、丙午，或“木”“开创”“水”"
            className="min-w-0 flex-1 px-2 py-2 text-[11px] outline-none"
          />
        </div>
        <div className="mt-2 flex gap-1 rounded-full bg-stone-100 p-0.5">
          {[{ key: "dictionary", label: "象意词典", icon: BookOpen }, { key: "graph", label: "关系图谱", icon: GitBranch }].map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[9px] ${tab === item.key ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"}`}>
                <Icon className="h-3 w-3" /> {item.label}
              </button>
            );
          })}
        </div>
      </PanelCard>

      {loading ? (
        <div className="flex items-center gap-2 py-5 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在打开象意词典…</div>
      ) : tab === "dictionary" ? (
        <>
          {["stems", "branches"].map((group) => (
            <PanelCard key={group}>
              <SectionTitle icon={BookOpen} extra={<span className="text-[8px] text-stone-400">{group === "stems" ? "十天干" : "十二地支"}</span>}>{group === "stems" ? "天干象意" : "地支象意"}</SectionTitle>
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
                {(data?.[group] || []).map((item) => (
                  <button key={item.id} type="button" onClick={() => openEntry(item)} className={`rounded-xl border px-2 py-2 text-left transition-colors ${entry?.name === item.name ? "border-[#c9d5ef] bg-[#f6f8fd]" : "border-stone-100 bg-white hover:border-[#c9d5ef]"}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[18px] font-semibold text-stone-900">{item.name}</span>
                      <Badge>{item.element}</Badge>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[8px] leading-4 text-stone-500">{item.persona}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(item.imagery || []).slice(0, 2).map((word) => <span key={word} className="rounded-full bg-[#faf9f7] px-1.5 py-0.5 text-[8px] text-stone-500">{word}</span>)}
                    </div>
                  </button>
                ))}
              </div>
              {(data?.[group] || []).length === 0 && <p className="mt-2 text-[9px] text-stone-400">没有匹配的条目，换个关键词试试。</p>}
            </PanelCard>
          ))}
          {entry && (
            <PanelCard>
              {entry.loading ? (
                <div className="flex items-center gap-2 py-3 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在展开…</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[22px] font-semibold text-stone-900">{entry.name}</span>
                    <Badge tone="indigo">{entry.type === "ganzhi" ? "干支组合" : entry.type === "stem" ? "天干" : "地支"}</Badge>
                    <Badge>{entry.element}</Badge>
                    <Badge>{entry.yin_yang}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] leading-6 text-stone-700">{entry.persona}</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
                      <div className="text-[8px] tracking-widest text-stone-400">象意关键词</div>
                      <div className="mt-1 flex flex-wrap gap-1">{(entry.imagery || []).map((word) => <span key={word} className="rounded-full bg-white px-1.5 py-0.5 text-[8px] text-stone-600">{word}</span>)}</div>
                    </div>
                    <div className="rounded-xl bg-[#faf9f7] px-2.5 py-2">
                      <div className="text-[8px] tracking-widest text-stone-400">气质与提醒</div>
                      <p className="mt-1 text-[9px] leading-5 text-stone-600">{entry.shadow}</p>
                    </div>
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-white px-2.5 py-2">
                      <div className="text-[8px] tracking-widest text-stone-400">常见场所 / 物件</div>
                      <p className="mt-1 text-[9px] leading-5 text-stone-600">{(entry.places || []).join("、") || "—"}；{(entry.objects || []).join("、") || "—"}</p>
                    </div>
                    <div className="rounded-xl bg-white px-2.5 py-2">
                      <div className="text-[8px] tracking-widest text-stone-400">方位 / 季节 {entry.hours ? "/ 时辰" : ""}</div>
                      <p className="mt-1 text-[9px] leading-5 text-stone-600">{entry.direction || "—"} · {entry.season || "—"}{entry.hours ? ` · ${entry.hours}` : ""}{entry.hidden_stems ? ` · 藏干 ${entry.hidden_stems.join("、")}` : ""}</p>
                    </div>
                  </div>
                  {(entry.relations || []).length > 0 && (
                    <div className="mt-2 rounded-xl border border-[#e6dcec] bg-[#faf7fc] px-2.5 py-2">
                      <div className="text-[8px] tracking-widest text-[#6b5a77]">与谁有关</div>
                      <div className="mt-1 space-y-1">
                        {entry.relations.map((relation) => (
                          <div key={`${relation.relation}-${relation.names.join("")}`} className="text-[9px] leading-5 text-stone-600">
                            <span className="font-medium text-stone-700">{relation.relation}：{relation.names.join("、")}</span>
                            <span className="ml-1 text-stone-400">{relation.note}</span>
                          </div>
                        ))}
                      </div>
                      <button type="button" onClick={() => loadGraph(entry.name)} className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#cbbfd6] px-2 py-0.5 text-[8px] text-[#6b5a77]"><GitBranch className="h-2.5 w-2.5" /> 查看关系图谱</button>
                    </div>
                  )}
                  <p className="mt-1.5 text-[8px] leading-relaxed text-stone-400">{entry.disclaimer}</p>
                </>
              )}
            </PanelCard>
          )}
        </>
      ) : (
        <>
          <PanelCard>
            <SectionTitle icon={GitBranch} extra={<span className="text-[8px] text-stone-400">点击字切换中心</span>}>关系图谱</SectionTitle>
            <div className="mt-2 flex flex-wrap gap-1">
              {names.slice(0, 22).map((item) => <NodeChip key={item.id} node={item} active={graph?.center?.name === item.name} onClick={() => loadGraph(item.name)} />)}
            </div>
          </PanelCard>
          {graphLoading ? (
            <div className="flex items-center gap-2 py-5 text-[10px] text-stone-400"><Loader2 className="h-3 w-3 animate-spin" /> 正在展开关系…</div>
          ) : graph?.center ? (
            <PanelCard>
              <div className="flex flex-col items-center py-2">
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#c9d5ef] bg-[#f6f8fd] text-[24px] font-semibold text-[#384877]">{graph.center.name}</div>
                <div className="mt-1 text-[9px] text-stone-400">{graph.center.note}</div>
              </div>
              <div className="mt-2 space-y-2">
                {graph.groups.map((group) => (
                  <div key={group.relation} className="rounded-xl border border-stone-100 bg-white px-2.5 py-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge tone="indigo">{group.relation}</Badge>
                      {group.nodes.map((node) => <NodeChip key={node.id} node={node} onClick={() => loadGraph(node.name)} />)}
                    </div>
                    <p className="mt-1 text-[9px] leading-5 text-stone-500">{group.note}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[8px] leading-relaxed text-stone-400">{graph.disclaimer}</p>
            </PanelCard>
          ) : (
            <p className="rounded-xl border border-dashed border-stone-200 px-3 py-5 text-center text-[10px] text-stone-400">选一个字，看看它在六合、六冲、三合、三会、藏干中的位置。</p>
          )}
        </>
      )}
    </div>
  );
}
