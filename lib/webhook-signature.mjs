// Signed-webhook verification shared by connector providers (Lot 6 prep).
//
// Same pattern as the existing agent-events and SasPay webhooks: HMAC
// SHA-256 over the exact raw body, strict `sha256=<hex>` header shape,
// constant-time comparison via WebCrypto verify, fail closed on a missing
// or short secret. This is the Meta/WhatsApp `X-Hub-Signature-256` and
// GitHub App `X-Hub-Signature-256` scheme. No secret ever leaves the
// server; callers pass the configured secret in and only get a boolean.

const SIGNATURE_PATTERN = /^sha256=([a-f0-9]{64})$/u;

/**
 * @param {{secret?: unknown, rawBody?: unknown, signature?: unknown}} input
 * @returns {Promise<boolean>} true only for an exact HMAC match.
 */
export async function verifyHmacSha256Signature({secret, rawBody, signature} = {}) {
  if (typeof secret !== 'string' || secret.length < 16) return false;
  if (typeof rawBody !== 'string' || typeof signature !== 'string') return false;
  const match = SIGNATURE_PATTERN.exec(signature.trim());
  if (!match) return false;
  const bytes = new Uint8Array(match[1].match(/../gu).map((pair) => parseInt(pair, 16)));
  try {
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['verify'],
    );
    return await crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(rawBody));
  } catch {
    return false;
  }
}

/** SHA-256 hex digest of a payload, for dedup/journaling without storing it. */
export async function payloadDigest(rawBody) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(rawBody ?? '')));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
