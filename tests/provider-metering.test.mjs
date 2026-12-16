// B-31/B-32: costed provider lines and simulated threshold alerts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimatedCostXaf, microsToXaf, browserUnitsToXaf, evaluateCostAlerts} from '../lib/provider-metering.mjs';

test('cost conversions are ceiling-rounded and fail closed', () => {
  assert.equal(estimatedCostXaf(30.2),31);
  assert.equal(estimatedCostXaf(0),null);
  assert.equal(estimatedCostXaf(undefined),null);
  assert.equal(microsToXaf(50_000,600),30);
  assert.equal(microsToXaf(-1,600),null);
  assert.equal(browserUnitsToXaf(250),10);
  assert.equal(browserUnitsToXaf(1),1);
});

test('threshold alert simulation: below, at and above the limits', () => {
  assert.deepEqual(evaluateCostAlerts({costXaf24h:49_999,signups24h:99}),[]);
  const at=evaluateCostAlerts({costXaf24h:50_000,signups24h:100});
  assert.deepEqual(at.map(a=>a.category),['provider_cost_threshold','signup_threshold']);
  assert.equal(evaluateCostAlerts({costXaf24h:10,config:{COST_ALERT_DAILY_XAF:'5'}}).length,1);
  assert.equal(evaluateCostAlerts({signups24h:3,config:{SIGNUP_ALERT_DAILY:'3'}})[0].limit,3);
  assert.deepEqual(evaluateCostAlerts({costXaf24h:10,config:{COST_ALERT_DAILY_XAF:'abc'}}),[],'invalid config falls back to the default');
});

test('media, browser and connector paths write costed provider_usage lines', () => {
  const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
  assert.match(read('../app/api/proposals/[id]/route.ts'),/estimatedCostXaf\(model\.costCeilingXaf\)/);
  assert.match(read('../lib/media-plans.ts'),/INSERT OR IGNORE INTO provider_usage[\s\S]*?'fal','creative'/);
  assert.match(read('../lib/browser.ts'),/browserUnitsToXaf\(units\)/);
  assert.match(read('../lib/composio.ts'),/microsToXaf\(actual,modelRate\(\)\.usdXaf\)/);
  assert.match(read('../lib/operations.ts'),/evaluateCostAlerts\(/);
});
