import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  COMPOSIO_READ_TIMEOUT_MS, COMPOSIO_WRITE_TIMEOUT_MS, RUN_DEADLINE_MS,
  CLIENT_API_TIMEOUT_MS, RECOVERY_MAX_MS, MODEL_IDLE_TIMEOUT_MS, MODEL_MAX_MS,
  FAL_STALE_MS, PAYMENT_POLL_MAX_MS, CONVERSATION_HEARTBEAT_MS, COMPOSER_MAX_CHARS,
  withTimeout, pollDelay, pollingExpired, adaptiveCreditCap, welcomeCapWarning,
  normalizeCreditCap, modelRetryDecision, fetchWithModelRetry,
  uncertainToolSettlement, falStaleDecision, paymentPollDone,
} from '../lib/session-resilience.mjs';
import {recoverChatEvents} from '../lib/chat-recovery.ts';
import {userFacingError, looksFrench} from '../lib/user-facing-errors.ts';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const stream = text => new ReadableStream({start(c) { c.enqueue(new TextEncoder().encode(text)); c.close(); }});
const frame = (seq, event, data) => 'id: ' + seq + '\nevent: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n';

test('bounds match the session-resilience policy', () => {
  assert.equal(COMPOSIO_READ_TIMEOUT_MS, 60_000);
  assert.equal(COMPOSIO_WRITE_TIMEOUT_MS, 120_000);
  assert.equal(RUN_DEADLINE_MS, 600_000);
  assert.equal(CLIENT_API_TIMEOUT_MS, 30_000);
  assert.equal(RECOVERY_MAX_MS, 900_000);
  assert.equal(MODEL_IDLE_TIMEOUT_MS, 45_000);
  assert.equal(MODEL_MAX_MS, 300_000);
  assert.equal(FAL_STALE_MS, 7_200_000);
  assert.equal(PAYMENT_POLL_MAX_MS, 300_000);
  assert.equal(CONVERSATION_HEARTBEAT_MS, 30_000);
  assert.equal(COMPOSER_MAX_CHARS, 16_000);
});

test('withTimeout rejects at the deadline and passes fast results through', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 1000, () => new Error('late')), 7);
  await assert.rejects(
    withTimeout(new Promise(() => {}), 10, () => new Error('incertain')),
    /incertain/,
  );
});

test('poll backoff grows and caps; expiry is deadline-based', () => {
  assert.deepEqual([0, 1, 2, 3, 10].map(n => pollDelay(n, {base: 500, max: 5000})), [500, 1000, 2000, 4000, 5000]);
  assert.equal(pollingExpired(1000, 1000 + RECOVERY_MAX_MS - 1, RECOVERY_MAX_MS), false);
  assert.equal(pollingExpired(1000, 1000 + RECOVERY_MAX_MS, RECOVERY_MAX_MS), true);
});

test('credit cap adapts to balance and plan; welcome warning over half the gift', () => {
  assert.equal(adaptiveCreditCap({available: 15, plan: null}), 10);
  assert.equal(adaptiveCreditCap({available: 80, plan: null}), 25);
  assert.equal(adaptiveCreditCap({available: 300, plan: null}), 50);
  assert.equal(adaptiveCreditCap({available: 100, plan: 'essential'}), 25);
  assert.equal(adaptiveCreditCap({available: 10, plan: 'essential'}), 10);
  assert.equal(adaptiveCreditCap({available: 250, plan: 'pro'}), 50);
  assert.equal(adaptiveCreditCap({available: 600, plan: 'business'}), 50);
  assert.equal(welcomeCapWarning({selected: 10, plan: null, available: 15}), true);
  assert.equal(welcomeCapWarning({selected: 10, plan: 'essential', available: 15}), false);
  assert.equal(welcomeCapWarning({selected: 10, plan: null, available: 80}), false);
  assert.equal(normalizeCreditCap(25), 25);
  assert.equal(normalizeCreditCap(999), 10);
});

test('model retry: 503/429/529 before any token, one network retry, never after receipt', () => {
  assert.equal(modelRetryDecision({status: 503, attempt: 1}), true);
  assert.equal(modelRetryDecision({status: 503, attempt: 4}), false);
  assert.equal(modelRetryDecision({status: 500, attempt: 1}), false);
  assert.equal(modelRetryDecision({networkError: true, attempt: 1}), true);
  assert.equal(modelRetryDecision({networkError: true, attempt: 2}), false);
  assert.equal(modelRetryDecision({status: 503, attempt: 1, receivedAnything: true}), false);
});

test('fetchWithModelRetry resends a 503 then succeeds, inside one call', async () => {
  let calls = 0;
  const fetchImpl = async () => (++calls < 3 ? new Response('busy', {status: 503}) : new Response('ok', {status: 200}));
  const response = await fetchWithModelRetry('https://example.invalid', {}, {wait: async () => {}, fetchImpl});
  assert.equal(response.status, 200);
  assert.equal(calls, 3);
});

test('fetchWithModelRetry retries a network failure once, then gives up', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; throw new TypeError('fetch failed'); };
  await assert.rejects(fetchWithModelRetry('https://example.invalid', {}, {wait: async () => {}, fetchImpl}), /fetch failed/);
  assert.equal(calls, 2);
});

test('fetchWithModelRetry never resends a plain 500 (generation may exist)', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response('err', {status: 500}); };
  const response = await fetchWithModelRetry('https://example.invalid', {}, {wait: async () => {}, fetchImpl});
  assert.equal(response.status, 500);
  assert.equal(calls, 1);
});

test('uncertain tool: ceiling only when the effect is confirmed, else refund', () => {
  assert.deepEqual(uncertainToolSettlement({effectConfirmed: true, ceilingUnits: 500}),
    {status: 'complete', actualUnits: 500, refunded: false});
  assert.deepEqual(uncertainToolSettlement({effectConfirmed: false, ceilingUnits: 500}),
    {status: 'refunded', actualUnits: 0, refunded: true});
});

test('fal: 404/410 refund now, 2 h without progress refund stale, else keep polling', () => {
  assert.equal(falStaleDecision({httpStatus: 404}), 'refund_now');
  assert.equal(falStaleDecision({httpStatus: 410}), 'refund_now');
  assert.equal(falStaleDecision({ageMs: FAL_STALE_MS + 1}), 'refund_stale');
  assert.equal(falStaleDecision({ageMs: FAL_STALE_MS + 1, progressed: true}), 'keep_polling');
  assert.equal(falStaleDecision({ageMs: 60_000}), 'keep_polling');
});

test('payment poll stops on terminal statuses only', () => {
  for (const status of ['fulfilled', 'failed', 'expired', 'cancelled', 'refunded']) {
    assert.equal(paymentPollDone(status), true, status);
  }
  for (const status of ['pending', 'verified', 'initializing']) {
    assert.equal(paymentPollDone(status), false, status);
  }
});

test('chat recovery polls past the old ~2 minute abandonment until terminal', async () => {
  let clock = 0, polls = 0;
  const events = [];
  const readRun = async () => {
    polls++;
    // Terminal only after 10 simulated minutes of polling.
    return clock >= 600_000
      ? {run: {status: 'completed'}, events: [{seq: 2, type: 'done', data: {runId: 'r'}}]}
      : {run: {status: 'streaming'}, events: []};
  };
  for await (const event of recoverChatEvents(
    stream(frame(1, 'run', {runId: 'r'})), readRun, new AbortController().signal,
    {now: () => clock, sleep: async ms => { clock += ms; }},
  )) events.push(event);
  assert.equal(events.at(-1).event, 'done');
  assert.ok(polls > 40, 'more polls than the old 40-attempt cap: ' + polls);
});

test('chat recovery survives repeated snapshot failures inside the budget', async () => {
  let clock = 0, polls = 0;
  const events = [];
  const readRun = async () => {
    if (++polls <= 12) throw new TypeError('Failed to fetch');
    return {run: {status: 'completed'}, events: [{seq: 2, type: 'done', data: {runId: 'r'}}]};
  };
  for await (const event of recoverChatEvents(
    stream(frame(1, 'run', {runId: 'r'})), readRun, new AbortController().signal,
    {now: () => clock, sleep: async ms => { clock += ms; }},
  )) events.push(event);
  assert.equal(events.at(-1).event, 'done');
});

test('chat recovery gives up at 15 minutes with a French message', async () => {
  let clock = 0;
  await assert.rejects(async () => {
    for await (const event of recoverChatEvents(
      stream(frame(1, 'run', {runId: 'r'})),
      async () => ({run: {status: 'streaming'}, events: []}),
      new AbortController().signal,
      {now: () => clock, sleep: async ms => { clock += ms; }},
    )) void event;
  }, /15 minutes/);
});

test('network and timeout errors map to French; raw English never leaks', () => {
  assert.match(userFacingError(new TypeError('Failed to fetch')), /Connexion interrompue/);
  assert.match(userFacingError(Object.assign(new Error('x'), {code: 'client_timeout'})), /trop de temps/);
  assert.equal(userFacingError(new Error('Internal server error, please try again later')),
    'Impossible de terminer cette opération. Réessayez.');
  assert.equal(userFacingError(new Error('Votre solde est insuffisant.')), 'Votre solde est insuffisant.');
  assert.equal(looksFrench('Discussion invalide.'), true);
  assert.equal(looksFrench('Something went wrong'), false);
});

test('wiring: composio timeouts, uncertain write, no automatic retry', () => {
  const composio = source('lib/composio.ts');
  assert.match(composio, /COMPOSIO_READ_TIMEOUT_MS/);
  assert.match(composio, /COMPOSIO_WRITE_TIMEOUT_MS/);
  assert.match(composio, /connector_timeout/);
  assert.match(composio, /'read'\)/);
  assert.doesNotMatch(composio, /await session\.execute\(/);
  assert.doesNotMatch(composio, /await sdk\.sessions\.use\(/);
});

test('wiring: chat run deadline, heartbeat interval, 409 Retry-After', () => {
  const route = source('app/api/chat/route.ts');
  assert.match(route, /RUN_DEADLINE_MS/);
  assert.match(route, /RUN_DEADLINE_MESSAGE/);
  assert.match(route, /setInterval\(touch,CONVERSATION_HEARTBEAT_MS\)/);
  assert.match(route, /conversation_busy/);
  assert.match(source('lib/server.ts'), /'Retry-After'/);
});

test('wiring: client api timeout and French error mapping', () => {
  const api = source('lib/client-api.ts');
  assert.match(api, /CLIENT_API_TIMEOUT_MS/);
  assert.match(api, /client_timeout/);
  assert.match(api, /network_error/);
});

test('wiring: studio adaptive cap without visible control, warning, composer counter, aria-live status', () => {
  const studio = source('app/studio.tsx');
  assert.match(studio, /adaptiveCreditCap/);
  assert.match(studio, /crédits de bienvenue/);
  assert.match(studio, /maxLength=\{COMPOSER_MAX_CHARS\}/);
  assert.match(studio, /composer-counter/);
  assert.doesNotMatch(studio, /useState\(10\)/);
  assert.doesNotMatch(studio, /credit-cap-select/, 'the boss refused any visible cap selector or button');
  assert.doesNotMatch(studio, /braand\.max-credits/, 'no persisted per-message cap preference without a control');
  const status = source('components/ui/ai-status.tsx');
  assert.match(status, /aria-live="polite"/);
  assert.doesNotMatch(status, /key=\{text\} role="status"/);
});

test('wiring: media poll and payment return poll use the 15/5 minute budgets', () => {
  const media = source('components/media-generation-preview.tsx');
  assert.match(media, /RECOVERY_MAX_MS/);
  assert.doesNotMatch(media, /MAX_CHECKS/);
  const billing = source('app/billing-panel.tsx');
  assert.match(billing, /PAYMENT_POLL_MAX_MS/);
  assert.match(billing, /paymentPollDone/);
});

test('wiring: model idle/cap, uncertain-tool refund with history, fal 2 h', () => {
  const metering = source('lib/metering.ts');
  assert.match(metering, /MODEL_IDLE_TIMEOUT_MS/);
  assert.match(metering, /MODEL_MAX_MS/);
  assert.doesNotMatch(metering, /AbortSignal\.timeout\(120000\)/);
  assert.match(metering, /tool_refund/);
  assert.doesNotMatch(metering, /actual_units=ceiling_units/);
  assert.doesNotMatch(source('lib/agent.ts'), /AbortSignal\.timeout\(120000\)/);
  assert.match(source('lib/providers.ts'), /FAL_MAX_POLL_AGE_MS=FAL_STALE_MS/);
  assert.doesNotMatch(source('lib/media-plans.ts'), /24 h/);
});
