import { Worker } from "node:worker_threads";

export function createMonitorGateway(file, { alertFile = null, timeoutMs = 3000, queueLimit = 8, workerFactory = () => new Worker(new URL("./aiMonitorReaderWorker.js", import.meta.url), { workerData: { file, alertFile } }) } = {}) {
  let worker, sequence = 0;
  const pending = new Map();
  function stop() {
    const old = worker; worker = null;
    for (const { reject, timer } of pending.values()) { clearTimeout(timer); reject(new Error("MONITOR_UNAVAILABLE")); }
    pending.clear();
    old?.terminate().catch(() => {});
  }
  function connect() {
    if (worker) return worker;
    worker = workerFactory();
    const current = worker;
    current.unref();
    current.on("message", ({ id, value, error }) => {
      const job = pending.get(id);
      if (!job) return;
      clearTimeout(job.timer); pending.delete(id);
      if (!pending.size) current.unref();
      if (error) job.reject(new Error("MONITOR_UNAVAILABLE")); else job.resolve(value);
    });
    current.on("error", () => { if (worker === current) stop(); });
    current.on("exit", () => { if (worker === current) stop(); });
    return current;
  }
  return {
    view(operation, options, now) {
      if (pending.size >= queueLimit) return Promise.reject(new Error("MONITOR_BUSY"));
      return new Promise((resolve, reject) => {
        const current = connect(); current.ref();
        const id = ++sequence;
        const timer = setTimeout(stop, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        try { current.postMessage({ id, operation, options, now }); }
        catch { stop(); }
      });
    },
    close() {}, // Per-request API cleanup must not terminate a shared read worker.
    dispose: stop,
  };
}
