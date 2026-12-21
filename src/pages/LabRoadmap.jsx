import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, RefreshCw, Route } from "lucide-react";
import { getAccessToken, httpRequest } from "@/api/httpClient";
import { useAuth } from "@/lib/AuthContext";

const batchFor = (item) => item.deferred ? "later" : item.day ? item.day + "/" + item.wave : "directions";
const batchLabel = (batch) => {
  if (batch === "later") return "后续再排";
  if (batch === "directions") return "F 系列功能方向";
  const [day, wave] = batch.split("/");
  return day + "  ·  第 " + wave + " 批";
};

function groupByDependency(items, lookup) {
  const completed = new Map();
  function level(item, visiting = new Set()) {
    if (completed.has(item.id)) return completed.get(item.id);
    if (visiting.has(item.id)) return null;
    const next = new Set(visiting).add(item.id);
    let depth = 0;
    for (const id of item.depends) {
      const dependency = lookup.get(id);
      const value = dependency ? level(dependency, next) : 0;
      if (value === null) {
        completed.set(item.id, null);
        return null;
      }
      depth = Math.max(depth, value + 1);
    }
    completed.set(item.id, depth);
    return depth;
  }
  const groups = new Map();
  for (const item of [...items].sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))) {
    const depth = level(item);
    if (!groups.has(depth)) groups.set(depth, []);
    groups.get(depth).push(item);
  }
  return [...groups].sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity));
}

function RoadmapItem({ item, lookup, locate }) {
  const fields = [
    ["使用场景", item.scenario], ["涉及位置", item.location],
    ["拟改动", item.change], ["验收条件", item.accept],
  ].filter(([, value]) => value);
  return (
    <article id={"roadmap-" + item.id} tabIndex={-1}
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 focus:outline focus:outline-2 focus:outline-indigo-500 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="break-all text-xs font-medium text-slate-500">{[item.id, item.priority, item.domain, item.owner].filter(Boolean).join(" · ")}</p>
        <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">{item.status || "状态待更新"}</span>
      </div>
      <h3 className="mt-2 break-words text-base font-semibold text-slate-900">{item.title}</h3>
      {item.short && item.short !== item.title && <p className="mt-1 break-words text-sm text-slate-600">{item.short}</p>}
      {item.depends.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span>前置任务</span>
          {item.depends.map((id) => lookup.has(id) ? (
            <button key={id} type="button" onClick={() => locate(id)}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 font-medium text-indigo-800 hover:bg-indigo-100">
              {id}<ArrowUpRight aria-hidden="true" className="h-3 w-3" />
            </button>
          ) : <span key={id}>{id}（本视图未收录）</span>)}
        </div>
      )}
      {fields.length > 0 && (
        <details className="group mt-4 border-t border-slate-100 pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-sm font-medium text-indigo-800 [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden="true" className="h-4 w-4 group-open:rotate-180" />查看详情
          </summary>
          <dl className="mt-3 grid gap-3 break-words text-sm text-slate-700 sm:grid-cols-2">
            {fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="font-medium text-slate-900">{label}</dt><dd className="mt-1 whitespace-pre-line">{value}</dd></div>)}
          </dl>
        </details>
      )}
    </article>
  );
}

function RoadmapSession() {
  const [attempt, refresh] = useState(0);
  const [state, setState] = useState({ phase: "loading" });
  const [selected, setSelected] = useState("");
  const [target, setTarget] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const token = getAccessToken();
    const clear = () => {
      controller.abort();
      setState({ phase: "denied" });
      setSelected("");
      setTarget(null);
    };
    const onStorage = () => { if (getAccessToken() !== token) clear(); };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        if (getAccessToken() !== token) return clear();
        refresh((value) => value + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("storage", onStorage);
    httpRequest("/api/admin/lab-roadmap", { signal: controller.signal, cache: "no-store" }).then((data) => {
      if (controller.signal.aborted) return;
      if (getAccessToken() !== token) return clear();
      if (data?.version !== 1 || !Array.isArray(data.items)) throw new Error("Invalid roadmap");
      setState({ phase: "ready", data });
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error.status === 401 || error.status === 403 || getAccessToken() !== token) return clear();
      setState({ phase: "error" });
    });
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onStorage);
    };
  }, [attempt]);

  const items = state.data?.items;
  const lookup = useMemo(() => new Map((items ?? []).map((item) => [item.id, item])), [items]);
  const batches = useMemo(() => {
    const keys = [...new Set((items ?? []).map(batchFor))];
    const dated = keys.filter((key) => key.includes("/")).sort((a, b) => {
      const [dayA, waveA] = a.split("/");
      const [dayB, waveB] = b.split("/");
      return dayB.localeCompare(dayA) || Number(waveB) - Number(waveA);
    });
    return [...dated, ...["directions", "later"].filter((key) => keys.includes(key))];
  }, [items]);
  const batch = batches.includes(selected) ? selected : batches[0];
  const groups = useMemo(() => groupByDependency((items ?? []).filter((item) => batchFor(item) === batch), lookup), [batch, items, lookup]);

  useEffect(() => {
    if (!target) return;
    const element = document.getElementById("roadmap-" + target.id);
    element?.focus();
    element?.scrollIntoView({ block: "start" });
  }, [batch, target]);

  function reload() {
    setState({ phase: "loading" });
    setTarget(null);
    refresh((value) => value + 1);
  }

  function locate(id) {
    setSelected(batchFor(lookup.get(id)));
    setTarget({ id });
  }

  return (
    <main className="min-h-screen bg-[#EEF2FF]/40 px-4 py-6 text-slate-900 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold text-[#384877]"><Route className="h-6 w-6" aria-hidden="true" />开发路线图</h1>
            <p className="mt-2 text-sm text-slate-600">按批次查看研发安排、进度和验收条件。</p>
          </div>
          {state.phase !== "denied" && (
            <button type="button" disabled={state.phase === "loading"} onClick={reload}
              className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-medium text-indigo-900 disabled:opacity-60">
              <RefreshCw aria-hidden="true" className="h-4 w-4" />刷新
            </button>
          )}
        </header>
        {state.phase !== "ready" && (
          <p role={state.phase === "loading" ? "status" : "alert"} className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-sm">
            {{loading: "正在载入路线图…", denied: "当前账号没有路线图访问权限。", error: "暂时无法载入路线图，请刷新重试。"}[state.phase]}
          </p>
        )}
        {state.phase === "ready" && (batches.length === 0 ? (
          <p role="status" className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-sm">目前没有安排。</p>
        ) : (
          <>
            <div className="mb-6 mt-5 flex flex-wrap items-end justify-between gap-3 border-b border-indigo-100 pb-4">
              <label className="flex w-full flex-col gap-1 text-sm font-medium text-slate-700 sm:w-auto">
                日期和批次
                <select value={batch} onChange={(event) => { setSelected(event.target.value); setTarget(null); }}
                  className="max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  {batches.map((key) => <option key={key} value={key}>{batchLabel(key)}</option>)}
                </select>
              </label>
              {state.data.updatedAt && !Number.isNaN(Date.parse(state.data.updatedAt)) && (
                <p className="text-xs text-slate-600">更新于 <time dateTime={state.data.updatedAt}>{new Date(state.data.updatedAt).toLocaleString("zh-CN")}</time></p>
              )}
            </div>
            {groups.map(([depth, rows]) => (
              <section key={depth ?? "cycle"} className="mb-6">
                <h2 className="mb-2 text-sm font-semibold text-[#384877]">
                  {depth === null ? "前置任务需要核对" : depth === 0 ? "没有前置任务" : "第 " + (depth + 1) + " 组 · 按前置条件推进"}
                </h2>
                <div className="grid gap-3">{rows.map((item) => <RoadmapItem key={item.id} item={item} lookup={lookup} locate={locate} />)}</div>
              </section>
            ))}
          </>
        ))}
      </div>
    </main>
  );
}

export default function LabRoadmap() {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  if (isLoadingAuth) return <p role="status" className="p-6 text-sm">正在检查账号权限…</p>;
  if (!isAuthenticated || !user?.id || user.lab_roadmap_access !== true) {
    return <p role="status" className="p-6 text-sm">当前账号没有路线图访问权限。</p>;
  }
  return <RoadmapSession key={user.id} />;
}
