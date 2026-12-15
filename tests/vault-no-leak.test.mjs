import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';

// Automated no-leak guard (lot 5): the vault master key and the vault tables
// must exist only inside the isolated vault service. If model-facing code,
// admin surfaces or API routes ever reference them, this test fails before
// a secret can reach a model prompt, a log line or an admin response.
// Runtime behaviour (responses/logs/DBs free of the fixture secret) is
// covered by tests/credential-vault.integration.mjs.
const root = path.resolve(import.meta.dirname, '..');
function sources(dir) {
  const out = [];
  for (const entry of readdirSync(path.join(root, dir))) {
    const full = path.join(root, dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === 'skills' || entry === 'node_modules') continue;
      out.push(...sources(path.join(dir, entry)));
    } else if (/\.(ts|tsx|mjs)$/.test(entry) && !entry.endsWith('.generated.mjs')) out.push(full);
  }
  return out;
}
const appSources = [...sources('lib'), ...sources('app'), ...sources('components'), ...sources('build')];

test('vault master key and vault tables never appear outside the vault service', () => {
  for (const file of appSources) {
    const text = readFileSync(file, 'utf8');
    for (const forbidden of ['VAULT_MASTER_KEY', 'vault_credentials', 'vault_capture_tokens', 'openCredential', 'sealCredential'])
      assert.ok(!text.includes(forbidden), `${path.relative(root, file)} references ${forbidden}`);
  }
});

test('model-facing and admin surfaces carry no vault secret field', () => {
  const surfaces = ['lib/agent.ts', 'lib/platform-admin.ts', 'lib/operations.ts', 'lib/work.ts', 'lib/durable-missions.ts'];
  for (const surface of surfaces) {
    const text = readFileSync(path.join(root, surface), 'utf8');
    assert.ok(!/vault/i.test(text), `${surface} mentions the vault`);
  }
});

test('main app vault proxy only forwards metadata paths and the protected stream', () => {
  const proxy = readFileSync(path.join(root, 'lib/browser-vault.ts'), 'utf8');
  // Sensitive paths are refused on the JSON channel; the stream channel
  // returns the vault response untouched and never parses a password.
  assert.match(proxy, /vault_secure_transport_required/);
  assert.ok(!/\.password|password\s*[:=]/.test(proxy.replace(/never parses a password[^\n]*/, '')));
  const entry = proxy.match(/export type VaultEntry=\{([^}]*)\}/);
  assert.ok(entry && !/password|cipher|username/.test(entry[1]), 'VaultEntry must stay metadata-only');
});

test('vault service logs nothing and answers with codes or metadata only', () => {
  const worker = readFileSync(path.join(root, 'services/credential-vault/worker.ts'), 'utf8');
  assert.ok(!/console\.(log|error|warn|info)/.test(worker), 'vault worker must not log');
  // The metadata projection is the only credential shape ever returned.
  const metadata = worker.match(/const metadata=\(row[^;]*;/);
  assert.ok(metadata && !/cipher|password|username/.test(metadata[0]));
});
