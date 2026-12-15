// Gates/routing lot: rate-limit policy (B-32), two-brain routing journal
// decisions and the Puissant escalation approval threshold.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RATE_LIMITS, rateLimitRule, rateLimitSlot, clientIp} from '../lib/rate-limit-policy.mjs';
import {
  ESCALATION_APPROVAL_CREDITS, brainOf, routingRule,
  escalationNeedsApproval, routingJournalEntry,
} from '../lib/routing-policy.mjs';

test('rate limit categories cover sensitive writes with user and IP caps', () => {
  for (const category of ['billing_write', 'chat_send', 'approval_decide', 'connector_write']) {
    const rule = rateLimitRule(category);
    assert.ok(rule.userMax > 0 && rule.ipMax >= rule.userMax && rule.periodMs > 0, category);
  }
  assert.throws(() => rateLimitRule('unknown'), TypeError);
  assert.ok(Object.isFrozen(RATE_LIMITS));
});

test('fixed window slots are stable and report retry delay', () => {
  const {slot, expiresAt, retryAfterMs} = rateLimitSlot(600_001, 600_000);
  assert.equal(slot, 1);
  assert.equal(expiresAt, 1_200_000);
  assert.equal(retryAfterMs, 599_999);
  assert.throws(() => rateLimitSlot(-1, 600_000), TypeError);
});

test('client IP prefers the platform header and never invents one', () => {
  const headers = new Headers({'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1'});
  assert.equal(clientIp(headers), '203.0.113.7');
  assert.equal(clientIp(new Headers({'x-forwarded-for': '198.51.100.1, 10.0.0.1'})), '198.51.100.1');
  assert.equal(clientIp(new Headers()), null);
});

test('sensitive routes enforce their rate limit category', () => {
  const routes = {
    'app/api/billing/[...path]/route.ts': 'billing_write',
    'app/api/chat/route.ts': 'chat_send',
    'app/api/proposals/[id]/route.ts': 'approval_decide',
    'app/api/connectors/[...path]/route.ts': 'connector_write',
  };
  for (const [file, category] of Object.entries(routes)) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.ok(source.includes(`enforceRateLimit(`) && source.includes(`'${category}'`), file);
  }
});

test('brain and rule derive from server routing inputs only', () => {
  assert.equal(brainOf('rapide'), 'rapide');
  assert.equal(brainOf('puissant'), 'puissant');
  assert.equal(brainOf('sonnet'), 'autre');
  assert.equal(routingRule({policy: 'two-brains', task: 'conversation'}), 'defaut_rapide');
  assert.equal(routingRule({policy: 'two-brains', task: 'orchestration', tier: 'advanced'}), 'capacite_avancee');
  assert.equal(routingRule({policy: 'two-brains', task: 'video_motion', tier: 'advanced'}), 'video_motion');
  assert.equal(routingRule({policy: 'two-brains', escalation: {reason: 'validation_failed'}}), 'escalade_validation_failed');
  assert.equal(routingRule({policy: 'adaptive', tier: 'standard'}), 'capacite_standard');
});

test('Puissant escalation above 25 estimated credits needs approval, Rapide never does', () => {
  assert.equal(ESCALATION_APPROVAL_CREDITS, 25);
  const at = credits => escalationNeedsApproval({policy: 'two-brains', modelKey: 'puissant', estimatedUnits: credits * 100});
  assert.equal(at(25), false);
  assert.equal(at(26), true);
  assert.equal(escalationNeedsApproval({policy: 'two-brains', modelKey: 'rapide', estimatedUnits: 100_000}), false);
  assert.equal(escalationNeedsApproval({policy: 'adaptive', modelKey: 'puissant', estimatedUnits: 100_000}), false);
  // Unknown estimate fails closed: ask the user.
  assert.equal(escalationNeedsApproval({policy: 'two-brains', modelKey: 'puissant', estimatedUnits: NaN}), true);
});

test('journal entry is an allowlist with no content or secret fields', () => {
  const entry = routingJournalEntry({
    brain: 'puissant', modelKey: 'puissant', task: 'orchestration', tier: 'advanced',
    rule: 'capacite_avancee', inputEstimate: 12000, estimatedUnits: 3100, approvalRequired: true,
    prompt: 'secret user text', apiKey: 'sk-live', url: 'https://example.com/?token=x',
  });
  assert.deepEqual(Object.keys(entry).sort(), [
    'approvalRequired', 'brain', 'escalationReason', 'estimatedUnits',
    'inputEstimate', 'modelKey', 'rule', 'task', 'tier',
  ]);
  assert.equal(JSON.stringify(entry).includes('secret'), false);
  assert.equal(routingJournalEntry({brain: 'x', rule: 'a b c', inputEstimate: -1}).rule, 'inconnue');
});

test('metering journals the decision and gates before the provider claim', () => {
  const metering = readFileSync(new URL('../lib/metering.ts', import.meta.url), 'utf8');
  const gate = metering.indexOf('enforceEscalationApproval');
  const claim = metering.indexOf('INSERT INTO provider_usage');
  assert.ok(gate > 0 && claim > gate, 'gate runs before the provider_usage claim');
  assert.ok(metering.includes('recordRoutingDecision'));
  assert.ok(metering.includes('settleRoutingDecision'));
});
