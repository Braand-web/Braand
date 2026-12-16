import test from 'node:test';
import assert from 'node:assert/strict';
import {WORK_LEASE_MS, STEP_EXECUTION_MS, leaseUntil, leaseExpired, subagentBudgetUnits,
  sanitizeCheckpointState, checkpointKey, failureReportFr, backupCapacity, backupRetention}
  from '../lib/orchestration-policy.mjs';

test('lease 360s outlives the 180s execution abort plus settlement margin', () => {
  assert.equal(WORK_LEASE_MS, 360_000);
  assert.ok(WORK_LEASE_MS >= STEP_EXECUTION_MS + 120_000);
  assert.equal(leaseUntil(1_000), 361_000);
  assert.equal(leaseExpired(361_000, 361_000), true);
  assert.equal(leaseExpired(361_000, 360_999), false);
  assert.equal(leaseExpired(0, 1), true);
});

test('sub-agent budget: contract caps, parent ceiling always wins', () => {
  // Contract 10 credits inside a 100-credit parent, 30 already consumed.
  assert.deepEqual(subagentBudgetUnits({parentLimitUnits: 10_000, consumedUnits: 3_000, contractMaxCredits: 10}),
    {ok: true, limitUnits: 4_000, capUnits: 1_000, remainingUnits: 7_000});
  // Contract larger than what remains is clipped to the remainder.
  assert.equal(subagentBudgetUnits({parentLimitUnits: 5_000, consumedUnits: 4_500, contractMaxCredits: 100}).limitUnits, 5_000);
  // Less than 1 credit left: the specialist must not start.
  assert.equal(subagentBudgetUnits({parentLimitUnits: 5_000, consumedUnits: 4_950, contractMaxCredits: 10}).ok, false);
});

test('sub-agent budget: coding floor raises an undersized contract', () => {
  // Master picked 5 credits for a coding task; the floor raises the cap to
  // 40 credits (measured: one specialist round costs 7-10, coding needs 4-6).
  const raised = subagentBudgetUnits({parentLimitUnits: 10_000, consumedUnits: 0, contractMaxCredits: 5, minCapUnits: 4_000});
  assert.equal(raised.capUnits, 4_000);
  assert.equal(raised.limitUnits, 4_000);
  // A floor above what remains is clipped to the remainder.
  const clipped = subagentBudgetUnits({parentLimitUnits: 2_000, consumedUnits: 1_500, contractMaxCredits: 5, minCapUnits: 4_000});
  assert.equal(clipped.capUnits, 500);
  // Without the floor the contract stays as written.
  assert.equal(subagentBudgetUnits({parentLimitUnits: 10_000, contractMaxCredits: 5}).capUnits, 500);
});

test('sub-agent budget: default cap keeps three quarters for the parent', () => {
  const bounded = subagentBudgetUnits({parentLimitUnits: 10_000, consumedUnits: 0, defaultCap: true});
  assert.equal(bounded.capUnits, 2_500);
  // Small parent: floor of 5 credits, still clipped to the remainder.
  assert.equal(subagentBudgetUnits({parentLimitUnits: 800, defaultCap: true}).capUnits, 500);
  assert.equal(subagentBudgetUnits({parentLimitUnits: 300, defaultCap: true}).capUnits, 300);
  // No contract and no opt-in: legacy behaviour, full remainder.
  assert.equal(subagentBudgetUnits({parentLimitUnits: 10_000, consumedUnits: 2_000}).capUnits, 8_000);
});

test('checkpoint state drops secret-looking keys at every depth and is bounded', () => {
  const state = sanitizeCheckpointState({
    title: 'Étape', password: 'fixture-never-stored', nested: {apiKey: 'x', token: 'y', ok: 1},
    list: [{cipher: 'z', keep: true}], long: 'a'.repeat(5000),
  });
  const text = JSON.stringify(state);
  for (const forbidden of ['fixture-never-stored', 'apiKey', 'token', 'cipher']) assert.ok(!text.includes(forbidden), forbidden);
  assert.equal(state.nested.ok, 1);
  assert.equal(state.list[0].keep, true);
  assert.equal(state.long.length, 2000);
});

test('checkpoint idempotency key is deterministic and sanitized', () => {
  assert.equal(checkpointKey('w1', 'w1:s1', 'step_started', 'work:abc'), 'w1:w1:s1:step_started:work:abc');
  assert.equal(checkpointKey('w 1', null, 'work_state', null), 'w_1:-:work_state:-');
});

test('failure report FR says where it broke and whether resume is safe, never echoes raw input', () => {
  const report = failureReportFr('worker_interrupted', {stepTitle: 'Recherche'});
  assert.match(report.ou, /Étape « Recherche »/);
  assert.equal(report.repriseSure, false);
  assert.equal(failureReportFr('work_budget_exhausted').repriseSure, true);
  const unknown = failureReportFr('boom; DROP TABLE x; mot-de-passe-fixture');
  assert.equal(unknown.code, 'work_failed');
  assert.ok(!JSON.stringify(unknown).includes('mot-de-passe-fixture'));
  assert.ok(!JSON.stringify(failureReportFr(null)).includes('undefined'));
});

test('backup capacity warns at 70% and is critical at 90% of any ceiling (B-12)', () => {
  const limits = {sqlBytes: 100, sqlRows: 100, tables: 10};
  assert.equal(backupCapacity({databaseBytes: 50, rows: 10, tables: 1}, limits).level, 'ok');
  assert.equal(backupCapacity({databaseBytes: 70, rows: 10, tables: 1}, limits).level, 'warning');
  assert.equal(backupCapacity({databaseBytes: null, rows: 95, tables: 1}, limits).level, 'critical');
  assert.equal(backupCapacity({rows: 0, tables: 0}, limits).worst, 0);
});

test('backup retention keeps 7 daily + 4 weekly and never prunes the newest (B-12)', () => {
  const day = 86_400_000, now = 200 * day;
  const backups = Array.from({length: 60}, (_, i) => ({id: 'b' + i, createdAt: now - i * day}));
  const {keep, prune} = backupRetention(backups, now);
  assert.ok(keep.includes('b0'));
  assert.equal(keep.length, 11); // 7 daily (b0..b6) + one per week for 4 weeks
  assert.ok(prune.includes('b59'));
  assert.equal(keep.length + prune.length, 60);
  // A lone old backup is the newest: kept whatever its age.
  assert.deepEqual(backupRetention([{id: 'old', createdAt: 0}], now).prune, []);
  // Two backups the same day: only the newest of that day is a daily keeper.
  const noon = now + 12 * 3600_000;
  const sameDay = backupRetention([{id: 'new', createdAt: noon}, {id: 'same', createdAt: noon - 3600_000}], noon);
  assert.deepEqual(sameDay.keep, ['new']);
});
