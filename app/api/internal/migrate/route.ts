import {config, db, failure} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {PENDING_MIGRATIONS} from '@/lib/pending-migrations.generated.mjs';

// Applies the embedded branch migrations through the Worker's own D1
// binding. The CI Cloudflare token can deploy Workers but has no D1
// permission (wrangler d1 migrations -> code 7403), so the publish job
// sets a one-shot MIGRATION_TOKEN secret, deploys, calls this endpoint,
// then deletes the secret. Without the secret the endpoint is closed.
// Applied migrations are journaled in d1_migrations (wrangler-compatible),
// so replays skip everything already applied.
function tokenMatches(given: string | null, expected: string) {
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function POST(request: Request) {
  try {
    const expected = config().MIGRATION_TOKEN;
    if (!expected || expected.length < 32) throw new AppError('Migration fermée.', 503, 'migration_closed');
    if (!tokenMatches(request.headers.get('x-migration-token'), expected)) {
      throw new AppError('Jeton de migration invalide.', 403, 'migration_forbidden');
    }
    const database = db();
    await database.exec(
      'CREATE TABLE IF NOT EXISTS d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)',
    );
    const appliedRows = await database.prepare('SELECT name FROM d1_migrations').all<{name: string}>();
    const applied = new Set(appliedRows.results.map(row => row.name));
    const done: string[] = [];
    const skipped: string[] = [];
    for (const migration of PENDING_MIGRATIONS as {name: string; sql: string}[]) {
      if (applied.has(migration.name)) { skipped.push(migration.name); continue; }
      await database.exec(migration.sql);
      await database.prepare('INSERT INTO d1_migrations(name) VALUES (?)').bind(migration.name).run();
      done.push(migration.name);
    }
    return Response.json({applied: done, skipped}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    return failure(error);
  }
}
