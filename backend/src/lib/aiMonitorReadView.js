import { buildChains, sanitizeRecord } from "../../../scripts/observability/ai-logs.mjs";
import { monitorOverview, selectMonitorChains, summarizeMonitorChain } from "./aiMonitorPresentation.js";

const order = chains => chains.sort((a, b) => (b.startedAt || b.finishedAt || "").localeCompare(a.startedAt || a.finishedAt || "") || a.requestId.localeCompare(b.requestId));
function chainsFor(snapshot) {
  const limited = new Set((snapshot.truncatedRequestKeys || []).map(k => JSON.stringify([k.deploymentId, k.requestId])));
  return order(buildChains(snapshot.records.map(r => sanitizeRecord(r, r.tag)).filter(Boolean)).map(chain => {
    if (limited.has(JSON.stringify([chain.deploymentId, chain.requestId]))) {
      chain.complete = false; chain.gaps = [...new Set([...chain.gaps, "index_truncated"])];
    }
    return chain;
  }));
}
export function readMonitorView(reader, operation, options = {}, now = Date.now()) {
  if (operation === "status") return { collection: reader.status() };
  if (operation === "detail") {
    const found = reader.getChain(options.deploymentId, options.requestId, { maxEvents: 512 });
    if (!found) return { notFound: true };
    const chain = buildChains(found.chain.events.map(r => sanitizeRecord(r, r.tag)).filter(Boolean))[0];
    if (found.truncated) { chain.complete = false; chain.gaps = [...new Set([...chain.gaps, "query_limit"])]; }
    return { chain, collection: found.collection, truncated: found.truncated };
  }
  const snapshot = options.requestId ? reader.queryRequestId(options.requestId, { maxChains: 100, maxEvents: 20_000 })
    : reader.queryWindow({ since: options.since, until: options.until, maxChains: 5000, maxEvents: 20_000 });
  const chains = chainsFor(snapshot);
  if (operation === "overview") return {
    ...monitorOverview(chains, snapshot.diagnostics || {}, options, now),
    window: { since: options.since, until: options.until }, collection: snapshot.collection, truncated: snapshot.truncated,
  };
  if (operation !== "requests") throw new Error("Invalid monitor operation");
  const selected = selectMonitorChains(chains, options, now);
  const offset = (options.page - 1) * options.pageSize;
  return { items: selected.slice(offset, offset + options.pageSize).map(c => summarizeMonitorChain(c, now)),
    page: options.page, pageSize: options.pageSize, total: selected.length, hasNext: offset + options.pageSize < selected.length,
    truncated: snapshot.truncated, collection: snapshot.collection, coverage: snapshot.diagnostics || {} };
}
