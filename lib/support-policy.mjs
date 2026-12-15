// Support policy shared by the API, the in-app panel and the help center, so
// the delays announced to users are the delays the code stamps on tickets.
// These are response targets on business days (Mon-Fri), not a guarantee of
// resolution; the help and refund pages say so in plain French.
export const SUPPORT_CATEGORIES = Object.freeze([
  {id: 'compte', label: 'Compte et connexion', urgent: true},
  {id: 'paiement', label: 'Paiement', urgent: true},
  {id: 'remboursement', label: 'Remboursement', urgent: false},
  {id: 'credits', label: 'Crédits', urgent: false},
  {id: 'technique', label: 'Problème technique', urgent: false},
  {id: 'confidentialite', label: 'Confidentialité et données', urgent: false},
  {id: 'autre', label: 'Autre demande', urgent: false},
]);
export const SUPPORT_SLA = Object.freeze({
  // First human response target, in business days.
  firstResponseBusinessDays: Object.freeze({urgent: 1, normal: 2}),
  // Refund decision target once the payment is identified (see /remboursement).
  refundDecisionBusinessDays: 10,
  label: 'Première réponse sous 1 jour ouvré pour un blocage de compte ou de paiement, 2 jours ouvrés pour les autres demandes. Décision de remboursement sous 10 jours ouvrés après identification du paiement.',
});
export function supportCategory(id) {
  return SUPPORT_CATEGORIES.find(category => category.id === id) || null;
}
/** Add business days (Mon-Fri, UTC) to a timestamp. */
export function addBusinessDays(fromMs, days) {
  const date = new Date(fromMs);
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return date.getTime();
}
export function firstResponseDueAt(categoryId, fromMs = Date.now()) {
  const urgent = supportCategory(categoryId)?.urgent === true;
  return addBusinessDays(fromMs, urgent ? SUPPORT_SLA.firstResponseBusinessDays.urgent : SUPPORT_SLA.firstResponseBusinessDays.normal);
}
