import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {FLAG_GROUPS, HELD_FLAGS, flagVarsForGroup} from '../scripts/flag-registry.mjs';
import {deploymentConfig} from '../scripts/cloudflare-config.mjs';

const built = {
  main: 'index.js',
  compatibility_date: '2026-01-01',
  compatibility_flags: [],
  rules: [],
  durable_objects: {bindings: [{name: 'BROWSER_SESSIONS', class_name: 'BrowserSession'}]},
  migrations: [],
  browser: {},
};
const input = {
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  BRAAND_PRODUCTION_D1_ID: '11111111-2222-4333-8444-555555555555',
  BRAAND_PRODUCTION_FILES_BUCKET: 'braand-prod-files',
  BRAAND_PRODUCTION_BACKUPS_BUCKET: 'braand-prod-backups',
};

test('every registered flag defaults OFF in the base deployment config', () => {
  const vars = deploymentConfig('production', input, built).vars;
  for (const entries of Object.values(FLAG_GROUPS))
    for (const entry of entries)
      assert.equal(vars[entry.name], entry.name === 'MEMORY_NIGHT_MAX_CREDITS' ? '5' : entry.name === 'MODEL_ROUTING_POLICY' ? 'adaptive' : 'false', entry.name);
  for (const held of HELD_FLAGS) assert.equal(vars[held.name], 'false', held.name);
});

test('held flags are not in any activatable group', () => {
  const activatable = new Set(Object.values(FLAG_GROUPS).flat().map((e) => e.name));
  for (const held of HELD_FLAGS) assert.ok(!activatable.has(held.name), held.name);
  // B-36 enforced must stay shadow until per-tool shadow evidence exists.
  assert.ok(!activatable.has('COMPOSIO_ALLOWLIST_ENFORCED'));
});

test('activate/disable are exact inverses (kill-switch)', () => {
  for (const group of Object.keys(FLAG_GROUPS)) {
    const on = flagVarsForGroup(group, 'activate');
    const off = flagVarsForGroup(group, 'disable');
    assert.deepEqual(on.map((v) => v.name), off.map((v) => v.name));
    for (const v of off) assert.ok(['false', '5', 'adaptive'].includes(v.text), `${group} ${v.name}=${v.text}`);
  }
  assert.throws(() => flagVarsForGroup('nope', 'activate'));
  assert.throws(() => flagVarsForGroup('safe', 'maybe'));
});

test('every registered flag is typed in cloudflare-env.d.ts', () => {
  const types = readFileSync(new URL('../cloudflare-env.d.ts', import.meta.url), 'utf8');
  for (const entries of Object.values(FLAG_GROUPS))
    for (const entry of entries) assert.ok(types.includes(entry.name), entry.name);
  for (const held of HELD_FLAGS) assert.ok(types.includes(held.name), held.name);
});

test('safe group contains only zero-spend deterministic features', () => {
  assert.deepEqual(
    FLAG_GROUPS.safe.map((e) => e.name),
    ['MEMORY_NIGHT_ENABLED', 'MEMORY_NIGHT_MAX_CREDITS', 'ORCHESTRATION_CHECKPOINTS_ENABLED', 'FEED_ENABLED', 'TOOLS_REGISTRY_ENABLED'],
  );
  for (const entry of FLAG_GROUPS.safe) assert.ok(entry.proof.length > 40, entry.name);
});
