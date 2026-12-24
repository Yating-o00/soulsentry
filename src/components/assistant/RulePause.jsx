import React, { useEffect, useRef, useState } from 'react';
import { getAccessToken, httpRequest } from '@/api/httpClient';

function describe(schedule) {
  if (!schedule?.timezone || !schedule.time) return null;
  let frequency;
  if (schedule.cadence === 'daily') frequency = '每天';
  if (schedule.cadence === 'weekly' && '日一二三四五六'[schedule.weekday]) {
    frequency = '每周' + '日一二三四五六'[schedule.weekday];
  }
  if (schedule.cadence === 'monthly' && schedule.day) frequency = '每月' + schedule.day + '日';
  return frequency && [frequency, schedule.time, schedule.timezone].join(' ');
}

export default function RulePause({ rule, disabled }) {
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const session = useRef(getAccessToken());
  const active = useRef(true);
  const lock = useRef(false);
  const retry = useRef(null);

  useEffect(() => {
    active.current = true;
    function invalidate() {
      if (session.current !== getAccessToken()) {
        active.current = false;
        setPreview(null);
        setNotice('登录状态已变化，请重新打开提醒。');
      }
    }
    window.addEventListener('storage', invalidate);
    return () => {
      active.current = false;
      window.removeEventListener('storage', invalidate);
    };
  }, []);

  async function pause(confirmed) {
    if (lock.current || disabled || !active.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setPreview(null);
    function checkSession() {
      if (!active.current || !session.current || session.current !== getAccessToken()) {
        throw new Error('session');
      }
    }
    try {
      checkSession();
      const rules = await httpRequest('/api/assistant-workflows/rules/list', { cache: 'no-store' });
      checkSession();
      const current = rules.find(item => item.id === rule.id);
      if (!current) return setNotice('这条规则已不可用。');
      if (current.enabled === false) return setNotice(current.nextAt === null ? '规则已暂停。' : '暂时无法核实暂停结果，请重新检查规则。');
      const time = describe(current.config?.schedule);
      if (!current.enabled || !Number.isSafeInteger(current.version) || current.version < 1) {
        return setNotice('无法核实当前规则，请重新打开提醒。');
      }
      if (confirmed) {
        if (confirmed.version !== current.version || confirmed.title !== current.title || confirmed.time !== time) {
          return setError('确认期间规则发生变化，未提交暂停。请重新核对。');
        }
      } else if (rule.version !== current.version) {
        if (!current.title || !time) return setNotice('无法核实当前时间或名称，请重新打开提醒。');
        return setPreview({ title: current.title, time, version: current.version });
      }
      // Send only the version the user acted on. The server checks it atomically.
      const version = confirmed ? confirmed.version : rule.version;
      if (retry.current?.version !== version) retry.current = { version, request_id: crypto.randomUUID() };
      const result = await httpRequest('/api/assistant-workflows/rules/' + encodeURIComponent(rule.id) + '/pause',
        { method: 'POST', body: retry.current });
      checkSession();
      if (result?.rule?.id !== rule.id || result.rule.enabled !== false || result.rule.nextAt !== null || result.rule.version !== version + 1) {
        throw new Error('receipt');
      }
      setNotice('规则已暂停。');
    } catch (e) {
      if (!active.current) return;
      if (session.current !== getAccessToken() || e.status === 401 || e.status === 403) {
        setNotice('登录状态或权限已变化，请重新打开提醒。');
      } else {
        setError(e.status === 409 ? '规则发生变化，请重新核对。' : '暂时无法核实暂停结果，请重新检查规则。');
      }
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }

  if (notice) return <span role="status">{notice}</span>;
  return <>
    {preview ? <div className="w-full break-words rounded border p-3" role="group" aria-label="核对当前提醒">
      <p>请核对当前启用的提醒</p>
      <p className="my-1 font-medium">{preview.title} · 已启用</p>
      <p>{preview.time}</p>
      <div className="mt-2 flex gap-3">
        <button type="button" className="rounded border px-3 py-2" onClick={() => setPreview(null)}>取消</button>
        <button type="button" className="rounded bg-indigo-700 px-3 py-2 text-white" disabled={disabled || busy}
          onClick={() => pause(preview)}>确认暂停</button>
      </div>
    </div> : <button type="button" disabled={disabled || busy} onClick={() => pause(null)}>暂停规则</button>}
    {error && <span role="alert" className="text-red-700">{error}</span>}
  </>;
}
