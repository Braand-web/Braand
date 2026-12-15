// B-11 restore drill, fully local: real SQLite (node:sqlite), real
// lib/backups.ts encryption, in-memory R2-shaped buckets. It proves an
// archive created by the production code path restores into an empty
// database with row counts, foreign keys, integrity and file bytes intact,
// and that a wrong key / production environment / non-empty destination are
// refused. It does NOT prove a Cloudflare production restore: that drill
// stays a staging operation (docs/production/OPERATIONS.md).
// Usage: node scripts/backup-restore-drill.mjs [--report=path.md]
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync, mkdirSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

globalThis.FixedLengthStream = class extends TransformStream {
  constructor(expected) { let received = 0; super({transform(chunk, controller) { received += chunk.byteLength; if (received > expected) throw new Error('length overflow'); controller.enqueue(chunk); }, flush() { if (received !== expected) throw new Error('length mismatch'); }}); }
};
const project = path.resolve(import.meta.dirname, '..');
const runtime = process.env.BRAAND_TOOLCHAIN || path.join(project, 'node_modules');

function database(migrate = false) {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON');
  if (migrate) for (const file of readdirSync(path.join(project, 'drizzle')).filter(name => name.endsWith('.sql')).sort()) sql.exec(readFileSync(path.join(project, 'drizzle', file), 'utf8'));
  function statement(query, args = []) {
    return {
      bind(...values) { return statement(query, values); },
      async first(column) { const row = sql.prepare(query).get(...args); return column ? row?.[column] ?? null : row ?? null; },
      async all() { return {results: sql.prepare(query).all(...args)}; },
      async run() { return this.execute(); },
      execute() { const prepared = sql.prepare(query); if (prepared.columns().length) return {results: prepared.all(...args), meta: {changes: 0}}; const value = prepared.run(...args); return {results: [], meta: {changes: Number(value.changes)}}; },
    };
  }
  const binding = {prepare: query => statement(query), async batch(statements) { sql.exec('BEGIN'); try { const result = statements.map(value => value.execute()); sql.exec('COMMIT'); return result; } catch (error) { sql.exec('ROLLBACK'); throw error; } }};
  return {sql, binding};
}
function bucket() {
  const objects = new Map(); let serial = 0;
  const binding = {
    async put(key, body, options = {}) {
      if (options.onlyIf?.etagDoesNotMatch === '*' && objects.has(key)) return null;
      let raw;
      if (body instanceof ReadableStream) {
        const reader = body.getReader(), chunks = []; let total = 0;
        try { for (;;) { const {value, done} = await reader.read(); if (done) break; chunks.push(value); total += value.byteLength; } } finally { reader.releaseLock(); }
        raw = new Uint8Array(total); let offset = 0; for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.byteLength; }
      } else raw = typeof body === 'string' ? new TextEncoder().encode(body) : new Uint8Array(body);
      const item = {key, raw: Uint8Array.from(raw), etag: 'drill-' + (++serial), size: raw.byteLength, httpMetadata: options.httpMetadata || {}, customMetadata: options.customMetadata || {}};
      objects.set(key, item); return {...item};
    },
    async delete(key) { objects.delete(key); },
    async get(key, options = {}) {
      const item = objects.get(key); if (!item) return null;
      if (options.onlyIf?.etagMatches && options.onlyIf.etagMatches !== item.etag) return {key, etag: item.etag, size: item.size};
      const start = options.range?.offset || 0, end = options.range ? start + options.range.length : item.raw.length;
      const bytes = item.raw.subarray(start, end);
      return {...item, body: new ReadableStream({start(controller) { controller.enqueue(bytes); controller.close(); }}), async arrayBuffer() { return bytes.slice().buffer; }, async text() { return new TextDecoder().decode(bytes); }};
    },
    async list({limit = 100, cursor} = {}) {
      const rows = [...objects.values()].sort((a, b) => Buffer.compare(Buffer.from(a.key), Buffer.from(b.key))), offset = Number(cursor || 0);
      const page = {objects: rows.slice(offset, offset + limit).map(({key, etag, size, httpMetadata, customMetadata}) => ({key, etag, size, httpMetadata, customMetadata})), truncated: offset + limit < rows.length, cursor: offset + limit < rows.length ? String(offset + limit) : undefined};
      return page;
    },
  };
  return {objects, binding};
}

export async function runBackupDrill() {
  const {build} = createRequire(path.join(runtime, 'package.json'))('esbuild');
  const source = database(true), media = bucket(), archives = bucket();
  const now = Date.now();
  // Representative seeded state: organisation, workspace, conversation,
  // message, file metadata + object, support ticket.
  source.sql.exec(`INSERT INTO organizations(id,name,owner_id,created_at) VALUES ('drill-user','Entreprise drill','drill-user',${now});
    INSERT INTO organization_members(organization_id,user_id,role) VALUES ('drill-user','drill-user','owner');
    INSERT INTO workspaces(id,name,created_at,organization_id) VALUES ('drill-user','Entreprise drill',${now},'drill-user');
    INSERT INTO members(id,workspace_id,user_id,role) VALUES ('drill-user','drill-user','drill-user','owner');
    INSERT INTO resources(id,workspace_id,kind,title,data,status,version,created_at,updated_at) VALUES ('drill-conv','drill-user','conversation','DRILL_MARKER','{}','saved',1,${now},${now});
    INSERT INTO messages(id,workspace_id,conversation_id,role,content,created_at) VALUES ('drill-msg','drill-user','drill-conv','user','Message drill à restaurer',${now});
    INSERT INTO support_tickets(id,user_id,workspace_id,organization_id,category,subject,status,priority,first_response_due_at,created_at,updated_at) VALUES ('drill-ticket','drill-user','drill-user','drill-user','technique','Ticket drill','open','normal',${now},${now},${now});`);
  const fileBytes = new TextEncoder().encode('contenu fichier drill — restauration B-11\n'.repeat(64));
  await media.binding.put('drill/fichier.txt', fileBytes, {httpMetadata: {contentType: 'text/plain'}});
  const counts = sql => Object.fromEntries(['organizations', 'workspaces', 'resources', 'messages', 'support_tickets'].map(table => [table, sql.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n]));
  const sourceCounts = counts(source.sql);

  const env = {DB: source.binding, BUCKET: media.binding, BACKUP_BUCKET: archives.binding, APP_ENV: 'test', BACKUP_ENABLED: 'true', BACKUP_MAINTENANCE_CONFIRMED: 'true', BACKUP_RESTORE_ALLOWED: 'true', BACKUP_ENCRYPTION_KEY: Buffer.from('k'.repeat(32)).toString('base64')};
  globalThis.__backupDrill = {env, headers: new Headers({'x-braand-identity-id': 'drill-user', 'x-braand-identity-email': 'drill@test.invalid'})};
  const out = path.join(project, '.local-build', 'backup-drill.mjs');
  mkdirSync(path.dirname(out), {recursive: true});
  await build({stdin: {contents: `export * as backups from ${JSON.stringify(path.join(project, 'lib/backups.ts'))};`, resolveDir: project, loader: 'ts'}, outfile: out, bundle: true, platform: 'node', format: 'esm', nodePaths: [runtime], plugins: [{name: 'drill-fixture', setup(builder) { builder.onResolve({filter: /^(cloudflare:workers|next\/headers|next\/navigation)$/}, args => ({path: args.path, namespace: 'fixture'})); builder.onLoad({filter: /.*/, namespace: 'fixture'}, args => ({contents: args.path === 'cloudflare:workers' ? 'export const env=globalThis.__backupDrill.env;' : args.path === 'next/headers' ? 'export async function headers(){return globalThis.__backupDrill.headers;}' : 'export function redirect(){throw Error("unexpected redirect");}'})); }}]});
  const {backups} = await import(pathToFileURL(out).href + '?drill=' + now);
  const checks = [];
  const check = (name, ok) => { checks.push({name, ok: ok === true}); assert.equal(ok, true, name); };

  check('readiness', backups.backupReadiness().ready === true);
  const archive = await backups.createEncryptedBackup(now);
  check('archive créée', typeof archive.id === 'string' && archives.objects.size > 0);

  const target = database(), targetMedia = bucket();
  await backups.restoreEncryptedBackup(archive.id, target.binding, targetMedia.binding);
  check('comptages restaurés identiques', JSON.stringify(counts(target.sql)) === JSON.stringify(sourceCounts));
  check('marqueur restauré', target.sql.prepare("SELECT title FROM resources WHERE id='drill-conv'").get()?.title === 'DRILL_MARKER');
  check('integrity_check', target.sql.prepare('PRAGMA integrity_check').get().integrity_check === 'ok');
  check('foreign_key_check vide', target.sql.prepare('PRAGMA foreign_key_check').all().length === 0);
  const restoredObject = targetMedia.objects.get('drill/fichier.txt');
  check('octets fichier restaurés', !!restoredObject && Buffer.from(restoredObject.raw).equals(Buffer.from(fileBytes)));

  // Refusals: wrong key, production environment, non-empty destination.
  const wrongKeyTarget = database();
  env.BACKUP_ENCRYPTION_KEY = Buffer.from('x'.repeat(32)).toString('base64');
  await assert.rejects(() => backups.restoreEncryptedBackup(archive.id, wrongKeyTarget.binding, bucket().binding));
  check('mauvaise clé refusée, destination vide', wrongKeyTarget.sql.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get().n === 0);
  env.BACKUP_ENCRYPTION_KEY = Buffer.from('k'.repeat(32)).toString('base64');
  env.APP_ENV = 'production';
  await assert.rejects(() => backups.restoreEncryptedBackup(archive.id, database().binding, bucket().binding));
  check('restauration production refusée', true);
  env.APP_ENV = 'test';
  const nonEmpty = database(); nonEmpty.sql.exec('CREATE TABLE existing(id TEXT)');
  await assert.rejects(() => backups.restoreEncryptedBackup(archive.id, nonEmpty.binding, bucket().binding));
  check('destination non vide refusée', true);

  return {ok: checks.every(c => c.ok), archiveId: archive.id, sourceCounts, restoredCounts: counts(target.sql), archiveObjects: archives.objects.size, checks, note: 'Drill local SQLite + buckets en mémoire. Ne prouve pas une restauration Cloudflare de production : voir OPERATIONS.md (drill staging trimestriel).'};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await runBackupDrill();
  console.log(JSON.stringify(report, null, 2));
  const reportArg = process.argv.find(a => a.startsWith('--report='));
  if (reportArg) {
    const lines = ['# Drill de restauration backup (B-11, local)', '', `- Archive : ${report.archiveId}`, `- Objets d’archive : ${report.archiveObjects}`, `- Comptages source : ${JSON.stringify(report.sourceCounts)}`, `- Comptages restaurés : ${JSON.stringify(report.restoredCounts)}`, ...report.checks.map(c => `- ${c.ok ? 'PASS' : 'FAIL'} ${c.name}`), '', report.note, ''];
    writeFileSync(reportArg.slice('--report='.length), lines.join('\n'));
  }
  process.exit(report.ok ? 0 : 1);
}
