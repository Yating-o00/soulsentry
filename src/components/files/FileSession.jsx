import React, { createContext, useContext, useEffect, useState } from 'react';
import { getAccessToken, httpRequest } from '@/api/httpClient';

const Session = createContext(null);
export const useFileSession = () => useContext(Session);

// One directory, including its dialogs, belongs to the session that opened it.
export default function FileSession({children}) {
  const [ended, setEnded] = useState(false);
  const [session] = useState(() => {
    const token = getAccessToken();
    const active = new Set();
    let expired = false;
    function revoke() {
      if (expired) return;
      expired = true;
      for (const c of active) c.abort();
      setEnded(true);
    }
    function check() {
      if (getAccessToken() !== token) revoke();
      return !expired;
    }
    async function run(signal, operation) {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      if (!check() || signal?.aborted) throw new DOMException('Session changed', 'AbortError');
      active.add(controller);
      signal?.addEventListener('abort', cancel);
      try {
        const result = await operation(controller.signal);
        if (!check() || controller.signal.aborted) throw new DOMException('Session changed','AbortError');
        return result;
      } finally {
        active.delete(controller);
        signal?.removeEventListener('abort', cancel);
      }
    }
    return {
      check, revoke,
      request(path, options = {}) {
        return run(options.signal, signal => httpRequest(path, {
          ...options, signal, expectedToken:token,
          assertSession: () => {
            if (!check()) throw new DOMException('Session changed','AbortError');
          },
        }));
      },
      abort() { for (const c of active) c.abort(); }
    };
  });
  useEffect(() => {
    const onStorage = event => {
      if (!event.key || (event.key === 'soulsentry_access_token' && event.oldValue !== event.newValue)) session.revoke();
    };
    const watch = ['focus','pageshow','storage','soulsentry-session-change','visibilitychange'];
    for (const key of watch) window.addEventListener(key, key === 'storage' ? onStorage : session.check);
    session.check();
    const timer = window.setInterval(session.check, 250);
    return () => {
      for (const key of watch) window.removeEventListener(key, key === 'storage' ? onStorage : session.check);
      window.clearInterval(timer);
      session.abort();
    };
  }, [session]);
  if (ended) return <div className="mf-empty" role="alert">登录状态已变化，原文件已关闭。
    <button className="mf-btn" onClick={() => window.location.reload()}>刷新页面</button></div>;
  return <Session.Provider value={session}>{children}</Session.Provider>;
}
