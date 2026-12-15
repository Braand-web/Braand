// B-03: a credit must always be translated into results the client can
// picture. Estimates below are orders of magnitude from the two-brain cost
// model (spec 2026-12-15 §3.3): a current Rapide request costs ~0.5 credit,
// a heavy agent loop ~3 credits, a bounded Puissant escalation ~54 credits.
// They are labelled estimates in the UI and must be replaced by measured
// journal values once routing logs accumulate; never present them as exact.
export const CREDIT_RESULT_ESTIMATES = Object.freeze({
  currentRequest: 0.5,
  document: 2.5,
  heavyLoop: 3,
  puissantEscalation: 54,
});
export function creditsToResults(credits) {
  const value = Number(credits);
  if (!Number.isFinite(value) || value <= 0) return {currentRequests: 0, documents: 0, heavyLoops: 0};
  return {
    currentRequests: Math.floor(value / CREDIT_RESULT_ESTIMATES.currentRequest),
    documents: Math.floor(value / CREDIT_RESULT_ESTIMATES.document),
    heavyLoops: Math.floor(value / CREDIT_RESULT_ESTIMATES.heavyLoop),
  };
}
export function creditResultsLabel(credits) {
  const r = creditsToResults(credits);
  if (!r.currentRequests) return 'Estimation : moins d’une demande courante.';
  return `Estimation : ≈ ${r.currentRequests} demandes courantes, ou ≈ ${r.documents} documents, ou ≈ ${r.heavyLoops} missions lourdes. Le coût réel est affiché avant et après chaque tâche.`;
}
