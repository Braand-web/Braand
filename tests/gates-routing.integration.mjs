// Gates/routing integration: real SQLite persistence for the application
// rate limiter, the two-brain routing journal and the Puissant escalation
// approval gate (exact card, consumed once). No provider or network.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync, mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const project = path.resolve(import.meta.dirname, '..');
const runtime = process.env.BRAAND_TOOLCHAIN || path.join(project, 'node_modules');
const {build} = createRequire(path.join(runtime, 'package.json'))('esbuild');
const sql = new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for (const file of readdirSync(path.join(project, 'drizzle')).filter(f => f.endsWith('.sql')).sort()) {
  sql.exec(readFileSync(path.join(project, 'drizzle', file), 'utf8'));
}
function statement(query, args = []) {
  return {
    bind(...v) { return statement(query, v); },
    async first(column) { const row = sql.prepare(query).get(...args); return column ? row?.[column] ?? null : row ?? null; },
    async all() { return {results: sql.prepare(query).all(...args)}; },
    async run() { return this._run(); },
    _run() { const result = sql.prepare(query).run(...args); return {meta: {changes: Number(result.changes)}}; },
  };
}
const DB = {
  prepare: q => statement(q),
  async batch(ss) {
    sql.exec('BEGIN');
    try { const r = ss.map(s => s._run()); sql.exec('COMMIT'); return r; }
    catch (e) { sql.exec('ROLLBACK'); throw e; }
  },
};
const fixture = {env: {DB}, headers: new Headers({'x-braand-identity-id': 'gates-owner', 'x-braand-identity-email': 'owner@test.invalid'})};
globalThis.__gatesTest = fixture;
const out = path.join(project, '.local-build', 'gates-routing-test.mjs');
mkdirSync(path.dirname(out), {recursive: true});
await build({
  stdin: {
    contents: `
      export * as server from ${JSON.stringify(path.join(project, 'lib/server.ts'))};
      export * as rateLimit from ${JSON.stringify(path.join(project, 'lib/rate-limit.ts'))};
      export * as journal from ${JSON.stringify(path.join(project, 'lib/routing-journal.ts'))};
      export * as proposals from ${JSON.stringify(path.join(project, 'app/api/proposals/[id]/route.ts'))};
    `,
    resolveDir: project, loader: 'ts',
  },
  outfile: out, bundle: true, platform: 'node', format: 'esm', nodePaths: [runtime],
  plugins: [{name: 'gates-isolation', setup(b) {
    b.onResolve({filter: /^(cloudflare:workers|next\/headers|next\/navigation)$/}, a => ({path: a.path, namespace: 'bindings'}));
    b.onLoad({filter: /.*/, namespace: 'bindings'}, a => ({contents:
      a.path === 'cloudflare:workers' ? 'export const env=globalThis.__gatesTest.env;'
      : a.path === 'next/headers' ? 'export async function headers(){return globalThis.__gatesTest.headers;}'
      : 'export function redirect(){throw Error("Unexpected redirect");}'}));
  }}],
});
const {server, rateLimit, journal, proposals} = await import(pathToFileURL(out).href);
const who = await server.identity(new Request('https://braand.test/api/chat'));
let count = 0;
async function check(name, fn) { await fn(); count++; console.log('PASS ' + name); }

await check('rate limiter caps per user then per IP, storing only hashes', async () => {
  const request = new Request('https://braand.test/api/billing/quotes', {
    method: 'POST', headers: {'cf-connecting-ip': '203.0.113.9'},
  });
  // billing_write: 30/user/10min. The 31st is refused with 429.
  for (let i = 0; i < 30; i++) await rateLimit.enforceRateLimit('billing_write', request, who.user.userId);
  await assert.rejects(
    () => rateLimit.enforceRateLimit('billing_write', request, who.user.userId),
    error => error.status === 429 && error.code === 'rate_limited');
  // A different user on the same IP still passes until the IP cap (60).
  await rateLimit.enforceRateLimit('billing_write', request, 'other-user');
  const rows = sql.prepare('SELECT bucket FROM api_rate_limits').all();
  assert.ok(rows.length >= 2);
  for (const row of rows) assert.match(row.bucket, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(rows).includes('203.0.113.9'), false);
  assert.equal(JSON.stringify(rows).includes(who.user.userId), false);
});

const conversation = await server.createResource(who.tenant, 'conversation', 'Chat gates', {}, 'saved');
const runId = crypto.randomUUID(), now = Date.now();
sql.prepare("INSERT INTO runs(id,workspace_id,conversation_id,status,created_at,updated_at) VALUES (?,?,?,'streaming',?,?)")
  .run(runId, who.tenant, conversation.id, now, now);
const puissant = {key: 'puissant', routing: {task: 'orchestration', tier: 'advanced'}};
const gateCtx = estimatedUnits => ({
  organization: who.organization, tenant: who.tenant, runId, holdId: 'hold-gates',
  policy: 'two-brains', selected: puissant, inputEstimate: 40000,
  estimatedUnits, userId: who.user.userId,
});

await check('escalation at or below 25 credits needs no card', async () => {
  await journal.enforceEscalationApproval(gateCtx(2500));
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM resources WHERE kind='proposal'").get().n, 0);
});

await check('escalation above 25 credits creates one exact pending card and spends nothing', async () => {
  await assert.rejects(() => journal.enforceEscalationApproval(gateCtx(3100)),
    error => error.code === 'escalation_approval_required');
  // A second attempt reuses the same pending card.
  await assert.rejects(() => journal.enforceEscalationApproval(gateCtx(3100)),
    error => error.code === 'escalation_approval_required');
  const cards = sql.prepare("SELECT * FROM resources WHERE kind='proposal'").all();
  assert.equal(cards.length, 1);
  const data = JSON.parse(cards[0].data);
  assert.equal(cards[0].status, 'awaiting_approval');
  assert.equal(data.kind, 'model_escalation');
  assert.equal(data.maxCredits, 31);
  assert.equal(data.payload.ceilingUnits, 3100);
  assert.equal(data.payload.conversationId, conversation.id);
  assert.ok(data.payload.expiresAt > Date.now());
});

await check('approving the exact card authorizes one call, then it is consumed', async () => {
  const card = sql.prepare("SELECT * FROM resources WHERE kind='proposal'").get();
  const response = await proposals.POST(new Request('https://braand.test/api/proposals/' + card.id, {
    method: 'POST', headers: {'content-type': 'application/json', origin: 'https://braand.test'},
    body: JSON.stringify({version: card.version}),
  }), {params: Promise.resolve({id: card.id})});
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, 'approved');
  assert.equal(body.ceilingUnits, 3100);
  // First call passes and consumes the approval.
  await journal.enforceEscalationApproval(gateCtx(3100));
  assert.equal(sql.prepare('SELECT status FROM resources WHERE id=?').get(card.id).status, 'completed');
  // The next call above the threshold needs a fresh card.
  await assert.rejects(() => journal.enforceEscalationApproval(gateCtx(3100)),
    error => error.code === 'escalation_approval_required');
  // A stale version cannot approve anything.
  const pending = sql.prepare("SELECT * FROM resources WHERE kind='proposal' AND status='awaiting_approval'").get();
  const stale = await proposals.POST(new Request('https://braand.test/api/proposals/' + pending.id, {
    method: 'POST', headers: {'content-type': 'application/json', origin: 'https://braand.test'},
    body: JSON.stringify({version: pending.version + 5}),
  }), {params: Promise.resolve({id: pending.id})});
  assert.notEqual(stale.status, 200);
});

await check('routing journal records brain, rule and settled cost without content', async () => {
  const id = await journal.recordRoutingDecision(gateCtx(3100));
  assert.ok(id);
  await journal.settleRoutingDecision(id, {status: 'complete', actualUnits: 2875, costXaf: 115});
  const row = sql.prepare('SELECT * FROM model_routing_journal WHERE id=?').get(id);
  assert.equal(row.brain, 'puissant');
  assert.equal(row.rule, 'capacite_avancee');
  assert.equal(row.approval_required, 1);
  assert.equal(row.status, 'complete');
  assert.equal(row.actual_units, 2875);
  assert.equal(row.cost_xaf, 115);
  const columns = sql.prepare('PRAGMA table_info(model_routing_journal)').all().map(c => c.name);
  for (const forbidden of ['prompt', 'content', 'message', 'api_key', 'url']) {
    assert.equal(columns.includes(forbidden), false, forbidden);
  }
});

console.log(`gates-routing integration: ${count} checks passed`);
