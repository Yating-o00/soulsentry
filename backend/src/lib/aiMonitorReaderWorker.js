import { parentPort, workerData } from "node:worker_threads";
import { createMonitorReader } from "./aiMonitor/store.js";
import { readMonitorView } from "./aiMonitorReadView.js";
import { createAlertStateReader } from "./aiAlerts/state.js";

const reader = createMonitorReader(workerData.file);
const alerts = createAlertStateReader(workerData.alertFile);
parentPort.on("message", ({ id, operation, options, now }) => {
  try {
    let value;
    try { value = readMonitorView(reader, operation, options, now); }
    catch (error) {
      if (operation !== "status") throw error;
      value = { collection: { state: "error", issue: "error" } };
    }
    if (operation === "status") {
      try { value.alerts = alerts.status(); } catch { value.alerts = { state: "error" }; }
    }
    parentPort.postMessage({ id, value });
  }
  catch { parentPort.postMessage({ id, error: "MONITOR_UNAVAILABLE" }); }
});
parentPort.on("close", () => { reader.close(); alerts.close(); });
