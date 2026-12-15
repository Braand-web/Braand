// Model latency percentiles (p50/p95) from journalised samples. Pure and
// deterministic: nearest-rank, no interpolation invention on small samples.
export function percentile(values, p) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / 100) * sorted.length)));
  return Math.round(sorted[rank - 1]);
}

/** rows: [{model, durationMs, firstTextMs}] → per-model summary, busiest first. */
export function summarizeLatency(rows) {
  const byModel = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const model = typeof row?.model === 'string' && row.model ? row.model : 'inconnu';
    if (!byModel.has(model)) byModel.set(model, { durations: [], firstText: [] });
    const bucket = byModel.get(model);
    if (Number.isFinite(row.durationMs)) bucket.durations.push(row.durationMs);
    if (Number.isFinite(row.firstTextMs)) bucket.firstText.push(row.firstTextMs);
  }
  return [...byModel.entries()]
    .map(([model, bucket]) => ({
      model,
      samples: bucket.durations.length,
      p50Ms: percentile(bucket.durations, 50),
      p95Ms: percentile(bucket.durations, 95),
      firstTextP50Ms: percentile(bucket.firstText, 50),
      firstTextP95Ms: percentile(bucket.firstText, 95),
    }))
    .sort((a, b) => b.samples - a.samples);
}
