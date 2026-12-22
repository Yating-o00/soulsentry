import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAccessToken, httpRequest } from "@/api/httpClient";

const subscribers = new Set();
const draftSessions = new WeakMap();

let memorySession = { token: getAccessToken(), generation: 0, controller: new AbortController() };

function syncMemorySession(event) {
  const previous = memorySession;
  const token = getAccessToken();
  const departed = event?.type === "storage" && event.key === "soulsentry_access_token" &&
    event.oldValue === previous.token && event.newValue !== previous.token;
  const cleared = event?.type === "storage" && event.key === null && event.storageArea === window.localStorage;
  if (previous.token === token && !departed && !cleared) return;
  memorySession = { token, generation: previous.generation + 1, controller: new AbortController() };
  previous.controller.abort();
  for (const notify of subscribers) notify();
}

// Keep tracking session changes while the panel is closed and drafts are held by its caller.
if (typeof window !== "undefined") {
  for (const event of ["storage", "soulsentry-session-change", "focus", "pageshow"]) {
    window.addEventListener(event, syncMemorySession);
  }
}
function subscribe(notify) {
  subscribers.add(notify);
  syncMemorySession();
  return () => subscribers.delete(notify);
}
function getSession() {
  return memorySession;
}
function isCurrentSession(session) {
  return memorySession === session && getAccessToken() === session.token;
}

export default function AssistantMemoryPanel({ fmtTime, drafts, updateDraft }) {
  const session = useSyncExternalStore(subscribe, getSession);
  if (!session.token || !isCurrentSession(session)) return null;

  const scopedDrafts = new Map([...drafts].filter(([, draft]) => draftSessions.get(draft) === session));
  const updateScopedDraft = (id, update) => {
    if (!isCurrentSession(session)) return;
    updateDraft(id, (previous) => {
      if (!isCurrentSession(session)) return previous;
      const draft = draftSessions.get(previous) === session ? previous : undefined;
      const updated = update(draft);
      if (updated && updated !== draft) draftSessions.set(updated, session);
      return updated;
    });
  };
  return <SessionMemoryPanel key={session.generation} session={session} fmtTime={fmtTime}
    drafts={scopedDrafts} updateDraft={updateScopedDraft} />;
}

function SessionMemoryPanel({ session, fmtTime, drafts, updateDraft }) {
  const isCurrent = () => isCurrentSession(session);
  const request = async (path, options) => {
    const assertSession = () => {
      if (!isCurrent()) throw new DOMException("Session changed", "AbortError");
    };
    assertSession();
    const result = await httpRequest(path, {
      ...options, expectedToken: session.token, signal: session.controller.signal, assertSession,
    });
    assertSession();
    return result;
  };
  const [memories, setMemories] = useState([]);
  const [memoryError, setMemoryError] = useState("");
  const editsInFlight = useRef(new Set());
  const [memoryHistory, setMemoryHistory] = useState(null);
  const [restorePreview, setRestorePreview] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const restoreInFlight = useRef(false);
  const [revisionSource, setRevisionSource] = useState(null);
  const [memoryLearning, setMemoryLearning] = useState(null);
  const [showArchivedMemories, setShowArchivedMemories] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const listRequest = useRef(0);
  const mounted = useRef(false);
  const archived = useRef(false);
  const historySelection = useRef(null);
  const historyRequest = useRef(0);
  const sourceRequest = useRef(null);

  const clearSource = () => {
    sourceRequest.current = null;
    setRevisionSource(null);
  };

  const closeHistory = () => {
    historySelection.current = null;
    historyRequest.current += 1;
    setMemoryHistory(null);
    setRestorePreview(null);
    clearSource();
  };

  const loadMemories = async (showArchived = archived.current) => {
    if (!mounted.current || !isCurrent()) return;
    const requestId = ++listRequest.current;
    try {
      const [records, learning] = await Promise.all([
        request("/api/memory-records?limit=300" + (showArchived ? "" : "&active=true")),
        request("/api/memory-records/learning").catch(() => null),
      ]);
      if (!isCurrent() || requestId !== listRequest.current) return;
      setMemories(records);
      setMemoryLearning(learning);
      setMemoryError("");
    } catch {
      if (isCurrent() && requestId === listRequest.current) setMemoryError("记忆加载失败，请重试。");
    }
  };

  const changeMemoryLearning = async (enabled) => {
    try {
      setMemoryLearning(await request("/api/memory-records/learning", { method: "PUT", body: { enabled } }));
      setMemoryError("");
    } catch {
      setMemoryError("自动学习设置未能保存。");
    }
  };

  const saveMemoryEdit = async (draft) => {
    const { memory, text } = draft;
    const { id, version } = memory;
    const content = text.trim();
    if (!isCurrent() || !content || draft.saving || editsInFlight.current.has(id)) return;
    editsInFlight.current.add(id);
    const pendingDraft = { ...draft, saving: true };
    updateDraft(id, (current) => current === draft ? pendingDraft : current);
    try {
      await request(`/api/memory-records/${id}`, {
        method: "PATCH",
        body: { title: content.slice(0, 200), content, expected_version: version },
      });
      updateDraft(id, (current) => current === pendingDraft ? null : current);
      if (historySelection.current === id) closeHistory();
      await loadMemories();
    } catch {
      updateDraft(id, (current) => current === pendingDraft ? draft : current);
      setMemoryError("记忆未能更新，请重新打开记忆面板查看当前版本。");
    } finally {
      editsInFlight.current.delete(id);
    }
  };

  const deleteMemory = async (id) => {
    if (!isCurrent() || !window.confirm("忘记后将清除这条记忆的历史版本。原对话仍可在聊天记录查看。是否继续？")) return;
    closeHistory();
    try {
      await request(`/api/memory-records/${id}`, { method: "DELETE" });
      await loadMemories();
    } catch {
      setMemoryError("记忆删除失败，请重试。");
    }
  };

  const loadMemoryHistory = async (id, before) => {
    if (!mounted.current || !isCurrent()) return;
    const requestId = ++historyRequest.current;
    historySelection.current = id;
    setRestorePreview(null);
    clearSource();
    if (!before) setMemoryHistory(null);
    try {
      const history = await request(`/api/memory-records/${id}/revisions${before ? `?before=${before}` : ""}`);
      if (!isCurrent() || historyRequest.current !== requestId) return;
      if (before && memoryHistory?.version !== history.version) {
        closeHistory();
        setMemoryError("记忆版本已更新，请重新打开版本历史。");
        return;
      }
      setMemoryHistory((previous) => ({
        id, version: history.version,
        revisions: before && previous?.id === id ? [...previous.revisions, ...history.revisions] : history.revisions,
        hasMore: history.revisions.length === 30,
      }));
      setMemoryError("");
    } catch {
      if (!isCurrent() || historyRequest.current !== requestId) return;
      if (!before) closeHistory();
      setMemoryError("记忆历史加载失败，请重试。");
    }
  };

  const viewRevisionSource = async (id, version, messageId) => {
    if (!isCurrent()) return;
    const selected = sourceRequest.current;
    clearSource();
    if (selected?.id === id && selected.version === version && selected.messageId === messageId) return;
    const selection = { id, version, messageId };
    sourceRequest.current = selection;
    setRevisionSource({ ...selection, loading: true });
    try {
      const source = await request(`/api/memory-records/${id}/revisions/${version}/source/${messageId}`);
      if (!isCurrent() || sourceRequest.current !== selection) return;
      if (source?.id !== messageId) throw new Error("Unexpected revision source");
      setRevisionSource({ ...selection, content: source.content });
    } catch {
      if (isCurrent() && sourceRequest.current === selection) setRevisionSource({ ...selection, failed: true });
    }
  };

  const restoreRevision = async () => {
    if (!isCurrent() || !restorePreview || restoreInFlight.current) return;
    const { id, version, expectedVersion } = restorePreview;
    if (memoryHistory?.id !== id || memoryHistory.version !== expectedVersion) return;
    restoreInFlight.current = true;
    setRestoring(true);
    setRestorePreview(null);
    clearSource();
    try {
      await request(`/api/memory-records/${id}/restore`, {
        method: "POST", body: { version, expected_version: expectedVersion },
      });
      await loadMemories();
      if (historySelection.current === id) await loadMemoryHistory(id);
    } catch {
      setMemoryError("记忆未能恢复，请重新打开版本历史核对后重试。");
    } finally {
      restoreInFlight.current = false;
      setRestoring(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    loadMemories(false);
    return () => {
      mounted.current = false;
      listRequest.current += 1;
      historyRequest.current += 1;
      historySelection.current = null;
      sourceRequest.current = null;
    };
  }, []);

  const query = keyword.trim().toLocaleLowerCase();
  const matches = memories.filter((memory) => {
    const inactive = ["superseded", "expired"].includes(memory.memory_status);
    if (!showArchivedMemories && inactive) return false;
    if (status !== "all" && inactive !== (status === "inactive")) return false;
    return [memory.title, memory.content].some((value) => value?.toLocaleLowerCase().includes(query));
  });
  const matchingIds = new Set(matches.map((memory) => memory.id));
  const visibleMemories = memories.filter((memory) => matchingIds.has(memory.id) || drafts.has(memory.id));
  const loadedIds = new Set(memories.map((memory) => memory.id));
  for (const [id, draft] of drafts) {
    if (!loadedIds.has(id)) visibleMemories.unshift(draft.memory);
  }

  const current = memoryHistory?.revisions.find((entry) => entry.version === memoryHistory.version);

  return (
    <div className="max-h-52 overflow-auto bg-white px-4 py-3 text-sm border-b border-slate-200">
        <p className="text-xs text-slate-500 mb-2">对小助手说“记住我……”可以添加记忆。</p>
        {memoryLearning?.available && <label className="mb-2 flex items-center gap-2">
          <input type="checkbox" checked={memoryLearning.enabled} onChange={(event) => changeMemoryLearning(event.target.checked)} />
          从对话中自动学习
        </label>}
        <label className="mb-2 flex items-center gap-2">
          <input type="checkbox" checked={showArchivedMemories} onChange={(event) => {
            closeHistory();
            archived.current = event.target.checked;
            setShowArchivedMemories(event.target.checked);
            loadMemories(event.target.checked);
          }} />
          显示已停用的记忆
        </label>
        {memoryError && <p role="alert" className="text-red-600">{memoryError}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" aria-label="搜索已加载的记忆" placeholder="搜索记忆" value={keyword}
            onChange={(event) => { closeHistory(); setKeyword(event.target.value); }} className="min-w-0 flex-1 rounded border px-2 py-1" />
          <select aria-label="记忆状态" value={status} onChange={(event) => { closeHistory(); setStatus(event.target.value); }} className="rounded border px-2 py-1">
            <option value="all">全部状态</option>
            <option value="active">当前</option>
            <option value="inactive">已停用</option>
          </select>
          {(keyword || status !== "all") && <button type="button" className="text-blue-700"
            onClick={() => { closeHistory(); setKeyword(""); setStatus("all"); }}>清除筛选</button>}
        </div>
        <p role="status" className="my-1 text-xs text-slate-500">已加载的记忆中匹配 {matches.length} 条</p>
        {visibleMemories.map((memory) => {
          const draft = drafts.get(memory.id);
          return <div key={memory.id} className="py-2 border-b border-slate-100">
            {draft ? (
              <>
                <p className="text-xs text-slate-500">{draft.memory.title}</p>
                <textarea aria-label="编辑记忆" value={draft.text} readOnly={draft.saving} onChange={(event) => {
                  const text = event.target.value;
                  updateDraft(memory.id, (current) => current === draft ? { ...draft, text } : current);
                }} className="w-full border rounded p-1" />
                <button type="button" disabled={draft.saving} onClick={() => saveMemoryEdit(draft)}>{draft.saving ? "保存中…" : "保存"}</button>{" "}
                <button type="button" disabled={draft.saving} onClick={() => updateDraft(memory.id, () => null)}>取消</button>
              </>
            ) : (
              <>
                <p>{memory.content || memory.title}</p>
                {(!memory.memory_status || memory.memory_status === "active") && <p className="text-xs text-slate-500">当前</p>}
                {memory.memory_status === "superseded" && <p className="text-xs text-slate-500">已被新记忆替代</p>}
                {memory.memory_status === "expired" && <p className="text-xs text-slate-500">已过期</p>}
                {memory.ai_insight?.sourceMessageId && <p className="text-xs text-slate-500">
                  来自对话{memory.ai_insight.editedAt ? "，已编辑" : ""} · {fmtTime(memory.created_date)}
                </p>}
                <button type="button" onClick={() => { closeHistory(); updateDraft(memory.id, (current) => current ?? { memory, text: memory.content || memory.title }); }} className="mr-3 text-blue-700">编辑</button>
                <button type="button" onClick={() => {
                  if (historySelection.current === memory.id) closeHistory();
                  else loadMemoryHistory(memory.id);
                }} className="mr-3 text-blue-700">版本历史</button>
                <button type="button" onClick={() => deleteMemory(memory.id)} className="text-red-700">忘记</button>
                {memoryHistory?.id === memory.id && <div className="mt-2 border-l border-slate-200 pl-3">
                  {memoryHistory.revisions.map((revision) => {
                    const targetText = revision.content || revision.title;
                    const canRestore = current && revision.version < current.version && targetText?.trim();
                    return (
                      <div className="mb-2" key={revision.version}>
                        <p className="text-xs text-slate-500">版本 {revision.version} · {fmtTime(revision.createdAt)} · {{ legacy: "旧记录", user: "你", worker: "自动更新" }[revision.actor] || revision.actor}</p>
                        <p>{revision.content || revision.title}</p>
                        {revision.sourceMessageIds.map((source, index) => (
                          <button type="button" key={source}
                            aria-pressed={revisionSource?.id === memory.id && revisionSource.version === revision.version && revisionSource.messageId === source}
                            onClick={() => viewRevisionSource(memory.id, revision.version, source)}
                            className="mr-3 text-xs text-blue-700">查看来源 {index + 1}</button>
                        ))}
                        {revision.version < memoryHistory.version && <button type="button" disabled={!canRestore || restoring}
                          onClick={() => setRestorePreview({
                            id: memory.id, version: revision.version, expectedVersion: current.version,
                            currentText: current.content || current.title, targetText,
                          })} className="text-xs text-blue-700 disabled:text-slate-400">恢复此版本</button>}
                        {restorePreview?.id === memory.id && restorePreview.version === revision.version && (
                          <div role="group" aria-label="核对恢复内容" className="mt-2 rounded border border-slate-200 p-2">
                            <dl className="space-y-1 break-words">
                              <dt className="text-xs text-slate-500">当前内容（版本 {restorePreview.expectedVersion}）</dt>
                              <dd className="whitespace-pre-wrap">{restorePreview.currentText || "（空白）"}</dd>
                              <dt className="text-xs text-slate-500">恢复后的内容（版本 {restorePreview.version}）</dt>
                              <dd className="whitespace-pre-wrap">{restorePreview.targetText}</dd>
                            </dl>
                            <button type="button" onClick={() => setRestorePreview(null)} className="mr-3">取消恢复</button>
                            <button type="button" onClick={restoreRevision} className="text-blue-700">确认恢复</button>
                          </div>
                        )}
                        {revisionSource?.id === memory.id && revisionSource.version === revision.version && (
                          <p role="status" className="mt-1 break-words text-xs text-slate-500">
                            {revisionSource.failed ? "这条来源已不可用。" :
                              revisionSource.loading ? "正在加载来源…" : `原话：${revisionSource.content}`}
                          </p>
                        )}
                      </div>
                    );
                  })}
                  {memoryHistory.hasMore && <button type="button" onClick={() => loadMemoryHistory(memory.id, memoryHistory.revisions.at(-1).version)} className="text-xs text-blue-700">更早版本</button>}
                </div>}
              </>
            )}
          </div>;
        })}
      </div>
  );
}
