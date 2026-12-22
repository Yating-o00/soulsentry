import React, { useEffect, useRef, useState } from 'react';
import { getAccessToken, httpRequest } from '@/api/httpClient';

const labels = {
  upcoming: '还没到提醒时间',
  queued: '正在排队',
  cancelled: '已取消',
  delivered: '已投递到站内消息，无法判断是否已读',
  unknown: '尚未核实投递状态',
};

export default function RuleDelivery({ rule }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const session = useRef(getAccessToken());
  const pending = useRef(null);
  useEffect(() => {
    function reset() {
      if (session.current === getAccessToken()) return;
      pending.current?.abort();
      pending.current = null;
      setResult(null);
      setBusy(false);
    }
    window.addEventListener('storage', reset);
    return () => {
      pending.current?.abort();
      window.removeEventListener('storage', reset);
    };
  }, []);

  async function inspect() {
    if (pending.current) return;
    if (!session.current || getAccessToken() !== session.current ||
        !Number.isSafeInteger(rule.version) || rule.version < 1) {
      return setResult({ status: 'unknown' });
    }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setResult(null);
    try {
      const path = '/api/assistant-workflows/rules/' + encodeURIComponent(rule.id) + '/delivery?version=' + rule.version;
      const status = await httpRequest(path, { signal: controller.signal, cache: 'no-store' });
      if (!controller.signal.aborted && session.current === getAccessToken()) setResult(status);
    } catch {
      if (!controller.signal.aborted) setResult({ status: 'unknown' });
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  return <>
    <button type="button" className="rounded border px-2 py-1" disabled={busy} onClick={inspect}>
      {busy ? '查询中…' : '查看投递记录'}
    </button>
    {result && <div className="w-full break-words rounded border p-2" role="status">
      <p>这版提醒 · {labels[result.status] ?? labels.unknown}</p>
      {result.occurrence && <p className="mt-1 text-slate-600">
        {result.status === 'upcoming' ? '预计触发' : '最近触发'}（设备时间）
        {new Date(result.occurrence).toLocaleString('zh-CN')}
      </p>}
    </div>}
  </>;
}
