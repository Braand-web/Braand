// Media ingestion (Franck addition 2026-12-15): read/analyse user videos and
// audio, transcribe in bounded resumable chunks, subtitles, timecoded answers.
// Pure planning/formatting logic; actual ffmpeg/ASR runs in the permanent
// computer (lot 2) or fal.ai tools, metered at real cost. Guardrails: only
// user files or links the user may use, per-plan size/duration quotas, never
// DRM or platform-protection bypass.
export const MEDIA_PLAN_LIMITS = Object.freeze({
  essential: Object.freeze({maxBytes: 200 * 1024 ** 2, maxSeconds: 30 * 60}),
  pro: Object.freeze({maxBytes: 1024 ** 3, maxSeconds: 2 * 3600}),
  business: Object.freeze({maxBytes: 4 * 1024 ** 3, maxSeconds: 6 * 3600}),
  enterprise: Object.freeze({maxBytes: 16 * 1024 ** 3, maxSeconds: 24 * 3600}),
});
export function checkMediaQuota(plan, {bytes, seconds}) {
  const limit = MEDIA_PLAN_LIMITS[plan] || MEDIA_PLAN_LIMITS.essential;
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > limit.maxBytes) return {ok: false, reason: 'size', limit};
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > limit.maxSeconds) return {ok: false, reason: 'duration', limit};
  return {ok: true, limit};
}
/** Split a long recording into bounded, resumable transcription chunks. */
export function planTranscriptionChunks(durationSeconds, chunkSeconds = 600, overlapSeconds = 5) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new TypeError('durationSeconds');
  const chunks = [];
  for (let start = 0, index = 0; start < durationSeconds; start += chunkSeconds - overlapSeconds, index++) {
    chunks.push({index, start, end: Math.min(durationSeconds, start + chunkSeconds), overlap: index ? overlapSeconds : 0});
    if (start + chunkSeconds >= durationSeconds) break;
  }
  return chunks;
}
const stamp = (seconds, separator) => {
  const ms = Math.round((seconds % 1) * 1000), total = Math.floor(seconds);
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}${separator}${pad(ms, 3)}`;
};
export function segmentsToSrt(segments) {
  return segments.map((s, i) => `${i + 1}\n${stamp(s.start, ',')} --> ${stamp(s.end, ',')}\n${s.speaker ? s.speaker + ' : ' : ''}${s.text.trim()}\n`).join('\n');
}
export function segmentsToVtt(segments) {
  return 'WEBVTT\n\n' + segments.map((s) => `${stamp(s.start, '.')} --> ${stamp(s.end, '.')}\n${s.speaker ? `<v ${s.speaker}>` : ''}${s.text.trim()}\n`).join('\n');
}
/** Answer support: find transcript segments matching a query, with timecodes. */
export function searchTranscript(segments, query) {
  const terms = String(query || '').toLowerCase().split(/\W+/u).filter((t) => t.length > 2);
  if (!terms.length) return [];
  return segments
    .map((s) => ({...s, score: terms.filter((t) => s.text.toLowerCase().includes(t)).length}))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.start - b.start)
    .map((s) => ({...Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'score')), timecode: stamp(s.start, '.').slice(0, 8)}));
}
