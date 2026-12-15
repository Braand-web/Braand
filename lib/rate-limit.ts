// Application rate limits (audit B-32): fixed-window counters in D1, keyed
// by a SHA-256 hash of category+subject so no raw IP or user id is stored in
// the limiter table. Same atomic upsert shape as the feedback limiter.
import {db} from './server';
import {AppError} from './core.mjs';
import {rateLimitRule, rateLimitSlot, clientIp} from './rate-limit-policy.mjs';

const SCHEMA = 'CREATE TABLE IF NOT EXISTS api_rate_limits(bucket TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL)';
let ready: Promise<void> | null = null;
function ensureSchema() {
  ready ??= db().prepare(SCHEMA).run().then(() => undefined).catch(error => { ready = null; throw error; });
  return ready;
}

async function bucketHash(category: string, scope: string, subject: string, slot: number) {
  const bytes = new TextEncoder().encode(`rate:${category}:${scope}:${slot}:${subject}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function hit(category: string, scope: 'user' | 'ip', subject: string, max: number, now: number) {
  const rule = rateLimitRule(category);
  const {slot, expiresAt, retryAfterMs} = rateLimitSlot(now, rule.periodMs);
  const bucket = await bucketHash(category, scope, subject, slot);
  const row = await db().prepare('INSERT INTO api_rate_limits(bucket,count,expires_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<? RETURNING count')
    .bind(bucket, expiresAt, max).first<{count: number}>();
  if (!row) {
    const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
    throw new AppError(`Trop de demandes en peu de temps. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`, 429, 'rate_limited');
  }
}

/**
 * Enforce the category limit for this user and, when known, this IP.
 * Call after authentication on sensitive write routes.
 */
export async function enforceRateLimit(category: string, request: Request, userId: string, now = Date.now()) {
  const rule = rateLimitRule(category);
  await ensureSchema();
  await hit(category, 'user', userId, rule.userMax, now);
  const ip = clientIp(request.headers);
  if (ip) await hit(category, 'ip', ip, rule.ipMax, now);
  if (Math.random() < 0.02) await db().prepare('DELETE FROM api_rate_limits WHERE expires_at<?').bind(now).run().catch(() => undefined);
}
