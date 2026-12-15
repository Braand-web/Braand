// B-20: production deploys from main only, behind the GitHub "production"
// environment gate. No special branch job may bypass it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('deploy job is gated by the production environment', () => {
  const deploy = ci.slice(ci.indexOf('\n  deploy:'));
  assert.match(deploy, /^\s+environment: production$/m);
});

test('deploy job only runs from main', () => {
  const deploy = ci.slice(ci.indexOf('\n  deploy:'), ci.indexOf('runs-on:', ci.indexOf('\n  deploy:')));
  assert.match(deploy, /github\.ref == 'refs\/heads\/main'/);
  assert.doesNotMatch(deploy, /refs\/heads\/(?!main')/);
});

test('no special-branch deploy job remains', () => {
  assert.doesNotMatch(ci, /deploy-postpaid/);
  assert.doesNotMatch(ci, /fix\/credits-postpaid/);
  assert.doesNotMatch(ci, /feat\/browserbase-firecrawl/);
  // Exactly one job may publish to production.
  assert.equal((ci.match(/wrangler deploy --config \.wrangler\/deploy\/production-live\.json/g) || []).length, 1);
});
