import { parentPort, workerData } from "node:worker_threads";
import { createMonitorReader } from "./aiMonitor/store.js";
import { readMonitorView } from "./aiMonitorReadView.js";

const reader = createMonitorReader(workerData.file);
parentPort.on("message", ({ id, operation, options, now }) => {
  try { parentPort.postMessage({ id, value: readMonitorView(reader, operation, options, now) }); }
  catch { parentPort.postMessage({ id, error: "MONITOR_UNAVAILABLE" }); }
});
parentPort.on("close", () => reader.close());
