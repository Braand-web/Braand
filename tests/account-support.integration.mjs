// B-13 + support: export with secret redaction, ticket isolation between
// accounts, deletion blockers, and a proven deletion that removes the
// personal space + files + sessions while anonymised financial records and
// the other account survive untouched.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync, mkdirSync} from 'node:fs';
import {build} from 'esbuild';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), sql = new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for (const file of readdirSync(path.join(root, 'drizzle')).filter(name => name.endsWith('.sql')).sort()) sql.exec(readFileSync(path.join(root, 'drizzle', file), 'utf8'));
function statement(query, args = []) { return {bind(...values) { return statement(query, values); }, async first() { return sql.prepare(query).get(...args) || null; }, async all() { return {results: sql.prepare(query).all(...args)}; }, async run() { return this._run(); }, _run() { const prepared = sql.prepare(query); if (prepared.columns().length) return {results: prepared.all(...args), meta: {changes: 0}}; return {meta: {changes: Number(prepared.run(...args).changes)}}; }}; }
const deletedKeys = [];
globalThis.__accountTest = {
  env: {DB: {prepare: query => statement(query), async batch(items) { sql.exec('BEGIN'); try { const out = items.map(item => item._run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } }}, BUCKET: {async delete(key) { deletedKeys.push(key); }}},
  headers: new Headers({'x-braand-identity-id': 'user-a', 'x-braand-identity-email': 'a@test.invalid'}),
};
const outfile = path.join(root, '.tmp', 'account-support-test.mjs');
mkdirSync(path.dirname(outfile), {recursive: true});
await build({stdin: {contents: `export * as support from './lib/support';export * as account from './lib/account-data';export * as server from './lib/server';`, resolveDir: root, loader: 'ts'}, outfile, bundle: true, platform: 'node', format: 'esm', plugins: [{name: 'account-fixture', setup(b) {
  b.onResolve({filter: /^(cloudflare:workers|next\/headers|next\/navigation)$/}, a => ({path: a.path, namespace: 'fixture'}));
  b.onLoad({filter: /.*/, namespace: 'fixture'}, a => ({contents: a.path === 'cloudflare:workers' ? 'export const env=globalThis.__accountTest.env;' : a.path === 'next/headers' ? 'export async function headers(){return globalThis.__accountTest.headers;}' : 'export function redirect(){throw Error("Unexpected redirect");}'}));
}}]});
const {support, account, server} = await import(pathToFileURL(outfile).href);
const asUser = async (id, email) => { globalThis.__accountTest.headers = new Headers({'x-braand-identity-id': id, 'x-braand-identity-email': email}); return server.identity(new Request('https://braand.test/api/support')); };
const whoA = await asUser('user-a', 'a@test.invalid');
const whoB = await asUser('user-b', 'b@test.invalid');
const now = Date.now();
// Seed A: conversation + message, file + object key, connection secret,
// billing order/invoice/credit lot (ledger via trigger), auth rows.
sql.exec(`INSERT INTO resources(id,workspace_id,kind,title,data,status,version,created_at,updated_at) VALUES ('conv-a','user-a','conversation','Conversation A','{}','saved',1,${now},${now});
INSERT INTO messages(id,workspace_id,conversation_id,role,content,created_at) VALUES ('msg-a','user-a','conv-a','user','SECRET_MESSAGE_A',${now});
INSERT INTO resources(id,workspace_id,kind,title,data,status,version,created_at,updated_at) VALUES ('conv-b','user-b','conversation','Conversation B','{}','saved',1,${now},${now});
INSERT INTO files(id,workspace_id,display_name,storage_name,size_bytes,status,storage_key,created_at,updated_at) VALUES ('file-a','user-a','doc.pdf','doc.pdf',10,'ready','files/user-a/doc.pdf',${now},${now});
INSERT INTO connections(id,workspace_id,provider,encrypted_token,created_at) VALUES ('conn-a','user-a','exemple','ENCRYPTED_SECRET_VALUE',${now});
INSERT INTO billing_quotes(id,organization_id,actor,product,amount,version,subscription_version,created_at,expires_at) VALUES ('quote-a','user-a','user-a','{}',5000,'v1','v1',${now},${now + 100000});
INSERT INTO billing_orders(id,organization_id,quote_id,actor,idempotency_key,status,amount,product,checkout_url,created_at,updated_at) VALUES ('order-a','user-a','quote-a','user-a','idem-a','fulfilled',5000,'{}','https://checkout.example/secret',${now},${now});
INSERT INTO billing_invoices(id,organization_id,order_id,number,document,created_at) VALUES ('inv-a','user-a','order-a','FAC-A','{"total":5000}',${now});
INSERT INTO credit_lots(id,organization_id,source,source_id,granted,balance,starts_at,created_at) VALUES ('lot-a','user-a','order','order-a',500,500,${now},${now});
INSERT INTO auth_users(id,email,verified_at,created_at) VALUES ('user-a','a@test.invalid',${now},${now});
INSERT INTO auth_sessions(token_hash,user_id,expires_at,created_at) VALUES ('hash-a','user-a',${now + 100000},${now});`);

// Support: creation stamps the announced SLA, isolation holds, secrets refused.
const ticket = await support.createTicket(whoA, {category: 'paiement', subject: 'Paiement non confirmé', message: 'Mon paiement de ce matin reste en attente, merci de vérifier.'});
assert.equal(ticket.priority, 'urgent');
assert.ok(ticket.firstResponseDueAt > now);
assert.match(ticket.sla, /1 jour ouvré/);
assert.equal((await support.listTickets(whoB)).tickets.length, 0);
await assert.rejects(() => support.getTicket(whoB, ticket.id), e => e.status === 404);
await assert.rejects(() => support.createTicket(whoA, {category: 'compte', subject: 'Mon mot de passe', message: 'password: hunter2secret voici mon accès complet'}), e => e.code === 'support_secret_rejected');
const replied = await support.replyTicket(whoA, ticket.id, {message: 'Voici la référence de transaction demandée.'});
assert.equal(replied.messages.length, 2);
console.log('Support: SLA stamp, isolation 404, secret refusal, reply passed.');

// Export: own data only, secrets redacted, other account invisible.
const exported = await account.exportAccount(whoA);
const exportedJson = JSON.stringify(exported);
assert.match(exportedJson, /SECRET_MESSAGE_A/);
assert.doesNotMatch(exportedJson, /ENCRYPTED_SECRET_VALUE|checkout\.example\/secret|Conversation B/);
assert.match(exportedJson, /retiré de l’export/);
assert.equal(exported.tables.support_tickets.rows.length, 1);
console.log('Export: personal scope, redaction, isolation passed.');

// Deletion blockers: active subscription blocks, then clears.
sql.exec(`INSERT INTO billing_subscriptions(id,organization_id,plan,cycle,start_at,end_at,status,order_id) VALUES ('sub-a','user-a','pro','period',${now - 1000},${now + 86400000},'active','order-a')`);
let blockers = await account.deletionBlockers(whoA);
assert.ok(blockers.blockers.some(b => b.code === 'active_subscription'));
assert.equal(blockers.creditsForfeited, 5);
await assert.rejects(() => account.deleteAccount(whoA, {confirmation: 'SUPPRIMER', email: 'a@test.invalid'}), e => e.status === 409);
await assert.rejects(() => account.deleteAccount(whoA, {confirmation: 'oui', email: 'a@test.invalid'}), e => e.code === 'account_delete_confirmation');
sql.exec(`UPDATE billing_subscriptions SET status='expired',end_at=${now - 1000} WHERE id='sub-a'`);
blockers = await account.deletionBlockers(whoA);
assert.deepEqual(blockers.blockers, []);

// Deletion: personal data gone, files deleted, financial tombstone kept, B intact.
const result = await account.deleteAccount(whoA, {confirmation: 'SUPPRIMER', email: 'A@test.invalid'});
assert.equal(result.deleted, true);
assert.ok(result.receiptId);
assert.deepEqual(deletedKeys, ['files/user-a/doc.pdf']);
const count = (table, where = '1=1', ...args) => sql.prepare(`SELECT COUNT(*) n FROM ${table} WHERE ${where}`).get(...args).n;
assert.equal(count('resources', 'workspace_id=?', 'user-a'), 0);
assert.equal(count('messages', 'workspace_id=?', 'user-a'), 0);
assert.equal(count('files', 'workspace_id=?', 'user-a'), 0);
assert.equal(count('connections', 'workspace_id=?', 'user-a'), 0);
assert.equal(count('support_tickets', 'user_id=?', 'user-a'), 0);
assert.equal(count('support_messages'), 0);
assert.equal(count('auth_users', 'id=?', 'user-a'), 0);
assert.equal(count('auth_sessions', 'user_id=?', 'user-a'), 0);
assert.equal(count('organization_members', 'user_id=?', 'user-a'), 0);
assert.equal(count('workspaces', 'id=?', 'user-a'), 0);
assert.equal(count('resources', 'workspace_id=?', 'user-b'), 1, 'other account untouched');
// Retained, anonymised financial records.
const org = sql.prepare('SELECT name,owner_id FROM organizations WHERE id=?').get('user-a');
assert.deepEqual({...org}, {name: 'Compte supprimé', owner_id: 'deleted'});
assert.equal(count('billing_invoices', 'organization_id=?', 'user-a'), 1);
assert.ok(count('credit_ledger', 'organization_id=?', 'user-a') >= 1);
const order = sql.prepare('SELECT actor,checkout_url FROM billing_orders WHERE id=?').get('order-a');
assert.equal(order.actor, 'deleted'); assert.equal(order.checkout_url, null);
const receipt = sql.prepare('SELECT status,retained FROM account_deletions WHERE id=?').get(result.receiptId);
assert.equal(receipt.status, 'completed');
assert.doesNotMatch(receipt.retained, /user-a|a@test/);
assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length, 0);
console.log('Deletion: personal space/files/sessions erased, financial tombstone retained, isolation + FK integrity passed.');
