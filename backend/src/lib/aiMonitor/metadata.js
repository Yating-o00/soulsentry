// Pure metadata allowlist; importing it never opens SQLite or starts a process.
const GAP_CODES = new Set(['initial_history_unknown', 'cursor_expired', 'collector_restart', 'source_error', 'malformed_event', 'oversize_event', 'capacity', 'retention', 'request_event_limit', 'boot_changed']);
const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
export function sanitizeGap(gap) {
  return { code: GAP_CODES.has(gap?.code) ? gap.code : 'source_error', since: date(gap?.since), until: date(gap?.until), detectedAt: date(gap?.detectedAt) };
}
