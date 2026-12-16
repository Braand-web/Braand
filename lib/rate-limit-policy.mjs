// Application rate limits (audit B-32). Pure policy: fixed windows per
// category, enforced per user and per IP by lib/rate-limit.ts. Limits are
// generous for a human using the product and only bite on scripted abuse;
// costly work stays bounded by credits and concurrency as before. Auth
// (Google start) and feedback keep their existing dedicated limiters.
export const RATE_LIMITS = Object.freeze({
  // Devis, checkout, changement de forfait, remboursement, crédits gratuits,
  // invitations : sensible (argent), jamais en rafale légitime.
  billing_write: Object.freeze({userMax: 30, ipMax: 60, periodMs: 600_000}),
  // Envoi de message : borné aussi par crédits/concurrence, plafond anti-abus.
  chat_send: Object.freeze({userMax: 60, ipMax: 120, periodMs: 600_000}),
  // Décisions d'approbation (propositions, connecteurs) : clic humain.
  approval_decide: Object.freeze({userMax: 120, ipMax: 240, periodMs: 600_000}),
  // Autorisation/révocation de connecteurs et lectures coûteuses.
  connector_write: Object.freeze({userMax: 60, ipMax: 120, periodMs: 600_000}),
  // Polling de connexion guidée : une vérification toutes les ~5 s pendant
  // l'autorisation est le comportement normal ; le polling fournisseur reste
  // borné côté serveur (intervalle minimum, slow_down, expiration).
  guided_connection_poll: Object.freeze({userMax: 600, ipMax: 1200, periodMs: 600_000}),
});

export function rateLimitRule(category) {
  const rule = RATE_LIMITS[category];
  if (!rule) throw new TypeError('Catégorie de limite inconnue : ' + category);
  return rule;
}

/** Fixed-window slot for a timestamp, matching the feedback limiter shape. */
export function rateLimitSlot(now, periodMs) {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(periodMs) || periodMs <= 0) {
    throw new TypeError('Fenêtre de limite invalide.');
  }
  const slot = Math.floor(now / periodMs);
  return {slot, expiresAt: (slot + 1) * periodMs, retryAfterMs: (slot + 1) * periodMs - now};
}

/** Client IP from platform headers; never trusted for identity, only abuse caps. */
export function clientIp(headers) {
  const direct = headers.get('cf-connecting-ip');
  if (direct && direct.trim()) return direct.trim().slice(0, 64);
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first.slice(0, 64);
  }
  return null;
}
