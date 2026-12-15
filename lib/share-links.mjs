// Expiring file share links: the raw token is shown once to its owner, only
// its SHA-256 hash is stored. Bounded lifetime, revocable, attachment only.
export const SHARE_LINK_MAX_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SHARE_LINK_DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export function shareTtlMs(requestedHours) {
  if (requestedHours === undefined || requestedHours === null) return SHARE_LINK_DEFAULT_TTL_MS;
  const hours = Number(requestedHours);
  if (!Number.isFinite(hours) || hours <= 0) throw new Error('Durée de partage invalide (heures positives).');
  return Math.min(SHARE_LINK_MAX_TTL_MS, Math.round(hours * 60 * 60 * 1000));
}

export function newShareToken(randomBytes = n => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = randomBytes(32);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export async function hashShareToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/u.test(token)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export function isShareActive(link, now = Date.now()) {
  return Boolean(link) && !link.revoked_at && Number(link.expires_at) > now;
}
