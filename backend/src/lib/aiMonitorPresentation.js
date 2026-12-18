import { classifyChain, report } from "../../../scripts/observability/ai-logs.mjs";
import { matchesMonitorRoute } from "./aiMonitorQuery.js";

export function selectMonitorChains(chains, options, now = Date.now()) {
  return chains.filter(chain => matchesMonitorRoute(chain, options.route)
    && (!options.requestId || chain.requestId === options.requestId)
    && (!options.deploymentId || chain.deploymentId === options.deploymentId)
    && (options.provider === "all" || chain.attempts.some(a => (a.completion || a.start)?.provider === options.provider))
    && (options.result === "all" || classifyChain(chain, { now }) === options.result));
}

export function summarizeMonitorChain(chain, now = Date.now()) {
  const final = chain.final;
  return {
    deploymentId: chain.deploymentId, requestId: chain.requestId, route: chain.route, kind: chain.kind,
    startedAt: chain.startedAt, finishedAt: chain.finishedAt,
    elapsedMs: final?.elapsedMs ?? null,
    businessSuccess: final?.businessSuccess ?? null, source: final?.source || "unknown",
    analysisSource: final?.analysisSource || null,
    provider: final?.provider || null, model: final?.model || null,
    result: classifyChain(chain, { now }), complete: chain.complete, gaps: chain.gaps,
    frontendVersion: chain.frontendVersion, commitSha: chain.commitSha,
    providers: [...new Set(chain.attempts.map(a => (a.completion || a.start)?.provider).filter(Boolean))],
    oldFrontend: chain.frontendVersion?.deploymentId && chain.frontendVersion.deploymentId !== "unknown"
      && chain.deploymentId && chain.deploymentId !== "unknown" ? chain.frontendVersion.deploymentId !== chain.deploymentId : null,
    attemptCount: chain.attempts.filter(a => a.start || a.completion).length,
    pendingAttempts: chain.attempts.filter(a => a.start && !a.completion).length,
    observedMs: chain.startedAt ? Math.max(0, now - Date.parse(chain.startedAt)) : null,
  };
}

export function monitorOverview(chains, diagnostics, options, now = Date.now()) {
  const selected = selectMonitorChains(chains, options, now);
  const aggregate = report(selected, diagnostics, { since: options.since, until: options.until });
  // Equal UTC buckets; incomplete data remains in the attention series.
  const width = (Date.parse(options.until) - Date.parse(options.since)) / 12;
  const trend = Array.from({ length: 12 }, (_, i) => ({ at: new Date(Date.parse(options.since) + i * width).toISOString(), total: 0, attention: 0 }));
  for (const chain of selected.filter(c => c.kind === "http")) {
    const time = Date.parse(chain.startedAt || chain.finishedAt);
    const index = Math.floor((time - Date.parse(options.since)) / width);
    if (index < 0 || index >= trend.length || !Number.isFinite(index)) continue;
    trend[index].total++;
    if (["failed", "template", "pending", "unknown"].includes(classifyChain(chain, { now }))) trend[index].attention++;
  }
  return {
    totals: aggregate.totals, coverage: aggregate.coverage, definitions: aggregate.definitions,
    trend, recent: selected.slice(0, 5).map(c => summarizeMonitorChain(c, now)),
  };
}
