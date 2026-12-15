// Keys a user enters for a project running in the sandbox of one conversation
// (database URL, API keys…). Entered in a secure form, sealed at rest, written
// only to that sandbox's .env.local; never shown to the model or in the chat.
// Scoped per user (B-07): in a shared conversation, another member's keys are
// never loaded into a run they did not start. Legacy rows without a user are
// not loaded (fail closed: the owner re-enters them once).
import {db, seal, unseal} from './server';
import {AppError} from './core.mjs';

const SCHEMA = 'CREATE TABLE IF NOT EXISTS code_env(workspace_id TEXT NOT NULL,conversation_id TEXT NOT NULL,user_id TEXT NOT NULL DEFAULT \'\',data TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(workspace_id,conversation_id,user_id))';
const NAME = /^[A-Z][A-Z0-9_]{1,80}$/;

let ensured: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
 if (!ensured) ensured = (async () => {
  await db().prepare(SCHEMA).run();
  const cols = await db().prepare('PRAGMA table_info(code_env)').all<{name: string; pk: number}>().catch(() => ({results: [] as {name: string; pk: number}[]}));
  const userCol = cols.results.find(c => c.name === 'user_id');
  if (cols.results.length && (!userCol || userCol.pk === 0)) {
   // Pre-B-07 table (workspace+conversation key): rebuild with the user in
   // the key. Existing rows keep user_id='' and stop being loaded.
   const hasUser = !!userCol;
   await db().batch([
    db().prepare('CREATE TABLE code_env_v2(workspace_id TEXT NOT NULL,conversation_id TEXT NOT NULL,user_id TEXT NOT NULL DEFAULT \'\',data TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(workspace_id,conversation_id,user_id))'),
    db().prepare('INSERT OR IGNORE INTO code_env_v2(workspace_id,conversation_id,user_id,data,updated_at) SELECT workspace_id,conversation_id,' + (hasUser ? 'user_id' : "''") + ',data,updated_at FROM code_env'),
    db().prepare('DROP TABLE code_env'),
    db().prepare('ALTER TABLE code_env_v2 RENAME TO code_env'),
   ]);
  }
 })().catch(error => { ensured = null; throw error; });
 return ensured;
}

export async function saveEnvValues(tenant: string, conversationId: string, userId: string, values: Record<string, string>) {
 const clean = Object.entries(values).filter(([k, v]) => NAME.test(k) && typeof v === 'string' && v.length > 0);
 if (!clean.length || clean.length > 40 || clean.some(([, v]) => v.length > 4000)) throw new AppError('Clés invalides : 1 à 40 clés, en MAJUSCULES, valeurs de 4000 caractères au plus.', 400, 'env_invalid');
 if (!userId) throw new AppError('Utilisateur requis pour enregistrer des clés.', 400, 'env_invalid');
 await ensureSchema();
 const current = await loadEnvValues(tenant, conversationId, userId);
 const sealed = await seal(JSON.stringify({...current, ...Object.fromEntries(clean)}));
 await db().prepare('INSERT INTO code_env(workspace_id,conversation_id,user_id,data,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(workspace_id,conversation_id,user_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at').bind(tenant, conversationId, userId, sealed, Date.now()).run();
 return clean.map(([k]) => k);
}

export async function loadEnvValues(tenant: string, conversationId: string, userId: string): Promise<Record<string, string>> {
 if (!userId) return {};
 await ensureSchema().catch(() => undefined);
 const row = await db().prepare('SELECT data FROM code_env WHERE workspace_id=? AND conversation_id=? AND user_id=?').bind(tenant, conversationId, userId).first<{data: string}>().catch(() => null);
 if (!row) return {};
 try {return JSON.parse(await unseal(row.data));} catch {return {};}
}

export async function envKeyNames(tenant: string, conversationId: string, userId: string) {return Object.keys(await loadEnvValues(tenant, conversationId, userId));}
