// B-05: delivered quotas must cover every catalogue plan and grow with it.
// Browser concurrency comes from PLANS.concurrency (lib/browser.ts reads
// activeRights().limits), Composio Instant and sandbox quotas are per plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLANS, PLAN_ORDER} from '../lib/billing-core.mjs';
import {instantPlanLimits} from '../lib/composio-policy.mjs';
import {sandboxPlanQuota} from '../lib/sandbox-policy.mjs';

test('every catalogue plan has a positive Composio Instant allowance, growing with the plan', () => {
  let previous = 0;
  for (const plan of PLAN_ORDER) {
    const limits = instantPlanLimits(plan);
    assert.ok(limits.monthlyMicros > previous, `${plan} monthly allowance must exceed the previous plan`);
    assert.ok(limits.perCallMicros > 0 && limits.perCallMicros <= 100_000, `${plan} per-call ceiling`);
    assert.ok(limits.organizationMonthlyMicros >= limits.monthlyMicros, `${plan} organization ceiling`);
    previous = limits.monthlyMicros;
  }
  assert.deepEqual(instantPlanLimits('unknown-plan'), {monthlyMicros: 0, perCallMicros: 0, organizationMonthlyMicros: 0});
  assert.equal(instantPlanLimits('free').monthlyMicros, 0);
});

test('sandbox quotas cover every catalogue plan and grow with it', () => {
  let previous = 0;
  for (const plan of PLAN_ORDER) {
    const quota = sandboxPlanQuota(plan);
    assert.ok(quota.minutesPerPeriod > previous, `${plan} sandbox minutes`);
    assert.ok(quota.callsPerRun > 0 && quota.commandSecondsPerRun > 0, `${plan} per-run caps`);
    previous = quota.minutesPerPeriod;
  }
});

test('browser concurrency is the catalogue concurrency, not a hard-coded tier', () => {
  const browser = readFileSync(new URL('../lib/browser.ts', import.meta.url), 'utf8');
  assert.match(browser, /rights\.limits\.concurrency/);
  assert.doesNotMatch(browser, /plan==='business'\?3:1/);
  // Catalogue itself is monotonic, so enterprise never gets less than business.
  const values = PLAN_ORDER.map(plan => PLANS[plan].concurrency);
  assert.deepEqual(values, [...values].sort((a, b) => a - b));
  assert.ok(PLANS.enterprise.concurrency > PLANS.business.concurrency);
});

test('matrix: every delivered quota equals the catalogue for all 4 plans', () => {
  const fields = ['credits','members','spaces','projects','storage','transfer','concurrency','sites',
    'instantMonthlyMicros','instantPerCallMicros','sandboxMinutes','sandboxCallsPerRun','sandboxCommandSeconds'];
  for (const field of fields) {
    const values = PLAN_ORDER.map(plan => PLANS[plan][field]);
    assert.ok(values.every(v => Number.isFinite(v) && v > 0), `${field} must be positive on every plan (essential/enterprise included)`);
    assert.deepEqual(values, [...values].sort((a, b) => a - b), `${field} must never shrink on a higher plan`);
  }
  // Consumers derive from PLANS, not from a second table.
  for (const plan of PLAN_ORDER) {
    assert.equal(instantPlanLimits(plan).monthlyMicros, PLANS[plan].instantMonthlyMicros);
    assert.equal(instantPlanLimits(plan).perCallMicros, PLANS[plan].instantPerCallMicros);
    assert.equal(sandboxPlanQuota(plan).minutesPerPeriod, PLANS[plan].sandboxMinutes);
    assert.equal(sandboxPlanQuota(plan).callsPerRun, PLANS[plan].sandboxCallsPerRun);
    assert.equal(sandboxPlanQuota(plan).commandSecondsPerRun, PLANS[plan].sandboxCommandSeconds);
  }
  for (const file of ['../lib/composio-policy.mjs', '../lib/sandbox-policy.mjs']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /from '\.\/billing-core\.mjs'/, `${file} must read quotas from PLANS`);
  }
});
