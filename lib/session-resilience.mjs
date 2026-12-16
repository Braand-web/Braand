// Session resilience policy (lot 2026-12-16): every long or uncertain
// operation gets an explicit bound, and every bound has an honest French
// outcome. Pure helpers only — callers own the side effects (billing,
// locks, provider calls) and decide what a timeout means for them:
// a read may be retried, a write may not (its effect is uncertain).

export const COMPOSIO_READ_TIMEOUT_MS = 60_000;
export const COMPOSIO_WRITE_TIMEOUT_MS = 120_000;
export const RUN_DEADLINE_MS = 10 * 60_000;
export const CLIENT_API_TIMEOUT_MS = 30_000;
export const RECOVERY_MAX_MS = 15 * 60_000;
export const MODEL_IDLE_TIMEOUT_MS = 45_000;
export const MODEL_MAX_MS = 300_000;
export const FAL_STALE_MS = 2 * 3600_000;
export const PAYMENT_POLL_MAX_MS = 5 * 60_000;
export const CONVERSATION_HEARTBEAT_MS = 30_000;
export const COMPOSER_MAX_CHARS = 16_000;
export const WELCOME_CREDITS_TOTAL = 15;
export const CREDIT_CAP_CHOICES = Object.freeze([10, 25, 50]);

export const RUN_DEADLINE_MESSAGE =
  'Cette demande a atteint sa limite de 10 minutes. Le travail déjà fait est conservé : écrivez « continue » pour reprendre là où elle s’est arrêtée.';

/**
 * Race a promise against a deadline. The underlying operation is NOT
 * cancelled (the SDKs involved expose no abort): on timeout the caller
 * must treat the outcome as uncertain, never as "not executed".
 */
export function withTimeout(promise, ms, makeError) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(makeError()), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

/** Exponential backoff with a ceiling: 500ms, 1s, 2s, … capped. */
export function pollDelay(attempt, {base = 500, max = 10_000} = {}) {
  const n = Math.max(0, Math.floor(Number(attempt) || 0));
  return Math.min(max, base * 2 ** n);
}

export function pollingExpired(startedAt, now, maxMs) {
  return now - startedAt >= maxMs;
}

/**
 * Adaptive per-message credit ceiling. The ceiling is a maximum, not a
 * charge, but on the 15 welcome credits a 10-credit ceiling can swallow
 * two thirds of the gift in one message: the default stays at 10 there
 * and the UI warns. Paid plans and topped-up balances get headroom.
 */
export function adaptiveCreditCap({available = 0, plan = null} = {}) {
  const balance = Number.isFinite(available) ? Math.max(0, available) : 0;
  if (plan === 'business' || plan === 'enterprise') return 50;
  if (plan === 'pro') return balance >= 50 ? 50 : 25;
  if (plan === 'essential') return balance >= 25 ? 25 : 10;
  if (balance >= 250) return 50;
  if (balance >= 50) return 25;
  return 10;
}

/** True when the chosen ceiling could eat more than half the welcome gift. */
export function welcomeCapWarning({selected, plan = null, available = 0} = {}) {
  if (plan) return false;
  const balance = Number.isFinite(available) ? Math.max(0, available) : 0;
  if (balance > WELCOME_CREDITS_TOTAL) return false;
  return Number(selected) > WELCOME_CREDITS_TOTAL / 2;
}

export function normalizeCreditCap(value, fallback = 10) {
  return CREDIT_CAP_CHOICES.includes(value) ? value : fallback;
}

/**
 * Model-call retry policy. A 503 (or 429/529) answered before any token
 * generated and billed nothing, so the identical request may be resent.
 * A network failure is retried once, and only when nothing was received:
 * once bytes flowed, a generation may exist and must be reconciled,
 * never resent.
 */
export function modelRetryDecision({status = null, networkError = false, receivedAnything = false, attempt = 1} = {}) {
  if (receivedAnything) return false;
  if (status !== null && [429, 503, 529].includes(status)) return attempt < 4;
  if (networkError) return attempt < 2;
  return false;
}

/**
 * Uncertain tool cost settlement: the ceiling is charged only when the
 * effect is confirmed. Otherwise the reservation is refunded (0 units)
 * and the history line says so, instead of billing the maximum for an
 * effect nobody proved.
 */
export function uncertainToolSettlement({effectConfirmed = false, ceilingUnits = 0} = {}) {
  if (effectConfirmed) return {status: 'complete', actualUnits: ceilingUnits, refunded: false};
  return {status: 'refunded', actualUnits: 0, refunded: true};
}

/**
 * fal: a request unknown to the provider (404/410) is terminal at once;
 * a known request with no progress for 2 h is treated as lost and
 * refunded, instead of blocking the wallet for 24 h.
 */
export function falStaleDecision({httpStatus = null, ageMs = 0, progressed = false} = {}) {
  if (httpStatus === 404 || httpStatus === 410) return 'refund_now';
  if (!progressed && ageMs > FAL_STALE_MS) return 'refund_stale';
  return 'keep_polling';
}

/** Payment return polling: terminal statuses stop the poll immediately. */
export const PAYMENT_TERMINAL_STATUSES = Object.freeze([
  'fulfilled', 'failed', 'expired', 'cancelled', 'refunded', 'partially_refunded', 'needs_reconciliation',
]);
export function paymentPollDone(status) {
  return PAYMENT_TERMINAL_STATUSES.includes(status);
}

/**
 * Fetch with the model retry policy above. Retries happen before any token
 * is received, inside the caller's existing budget claim: a retry never
 * creates a second reservation. `fetchImpl`/`wait` are injectable for tests.
 */
export async function fetchWithModelRetry(url, init, {attempts = 4, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), fetchImpl = fetch} = {}) {
  for (let attempt = 1;; attempt++) {
    let response;
    try {
      response = await fetchImpl(url, init);
    } catch (error) {
      if (init.signal?.aborted || !modelRetryDecision({networkError: true, attempt: Math.min(attempt, attempts)})) throw error;
      await wait(1500);
      if (init.signal?.aborted) throw error;
      continue;
    }
    if (!modelRetryDecision({status: response.status, attempt: Math.min(attempt, attempts)}) || attempt >= attempts || init.signal?.aborted) return response;
    const header = Number(response.headers.get('retry-after'));
    const delay = Math.min(10000, Number.isFinite(header) && header > 0 ? header * 1000 : [1500, 4000, 8000][attempt - 1] ?? 8000);
    await response.body?.cancel().catch(() => undefined);
    await wait(delay);
    if (init.signal?.aborted) return response;
  }
}
