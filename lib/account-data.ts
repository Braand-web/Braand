// Account export and deletion (B-13). Scope is the personal space
// (organization id = workspace id = user id, created by identity()) plus the
// rows that name the user directly. Shared workspaces keep their content:
// the user only leaves them. Financial records that immutable triggers and
// accounting duties protect (invoices, credit ledger, refund settlements)
// are retained under an anonymised organisation tombstone and named in the
// deletion receipt, which itself carries no user identifier.
import {auditLog, config, db, uid} from './server';
import {AppError} from './core.mjs';

type Who = {user: {userId: string; email: string; displayName?: string}; tenant: string; organization: string; role: string};
type TableInfo = {name: string; columns: string[]; primaryKey: string | null; foreignKeys: {column: string; table: string}[]};

const SECRET_COLUMN = /(token|secret|password|encrypted|cipher|hash|lease|checkout_url|storage_key|thumbnail_key|extraction_key)/i;
const EXPORT_ROW_CAP = 2000;
// Retained for accounting / immutable-ledger reasons, decoupled from identity.
const RETAINED_TABLES = new Set(['credit_lots', 'credit_ledger', 'credit_allocations', 'billing_invoices', 'billing_credit_notes', 'billing_credit_note_taxes', 'billing_refund_settlements', 'billing_subscriptions', 'billing_refunds', 'billing_meter', 'account_deletions']);
// Kept but scrubbed of identity-bearing fields instead of deleted.
const ANONYMISED_TABLES = new Set(['billing_orders', 'billing_quotes', 'credit_holds', 'provider_usage', 'billing_audit', 'organizations']);
export const RETAINED_CATEGORIES = ['factures et avoirs', 'journal des crédits', 'règlements de remboursement', 'abonnements et remboursements (montants et statuts)', 'commandes anonymisées'];

async function tableCatalog(): Promise<TableInfo[]> {
  const tables = (await db().prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all<{name: string}>()).results;
  const catalog: TableInfo[] = [];
  for (const {name} of tables) {
    const columns = (await db().prepare(`PRAGMA table_info(${name})`).all<{name: string; pk: number}>()).results;
    const fks = (await db().prepare(`PRAGMA foreign_key_list(${name})`).all<{from: string; table: string}>()).results;
    catalog.push({name, columns: columns.map(c => c.name), primaryKey: columns.find(c => c.pk > 0)?.name ?? null, foreignKeys: fks.map(fk => ({column: fk.from, table: fk.table}))});
  }
  return catalog;
}
function redactRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) out[key] = SECRET_COLUMN.test(key) && value !== null ? '[retiré de l’export]' : value;
  return out;
}
async function exportScoped(catalog: TableInfo[], column: string, value: string, into: Record<string, {rows: unknown[]; truncated: boolean}>) {
  for (const table of catalog) {
    if (!table.columns.includes(column) || into[table.name]) continue;
    const rows = (await db().prepare(`SELECT * FROM ${table.name} WHERE ${column}=? LIMIT ${EXPORT_ROW_CAP + 1}`).bind(value).all<Record<string, unknown>>()).results;
    into[table.name] = {rows: rows.slice(0, EXPORT_ROW_CAP).map(redactRow), truncated: rows.length > EXPORT_ROW_CAP};
  }
}

export async function exportAccount(who: Who) {
  const userId = who.user.userId;
  const catalog = await tableCatalog();
  const tables: Record<string, {rows: unknown[]; truncated: boolean}> = {};
  await exportScoped(catalog, 'workspace_id', userId, tables);
  await exportScoped(catalog, 'organization_id', userId, tables);
  await exportScoped(catalog, 'user_id', userId, tables);
  await exportScoped(catalog, 'author_id', userId, tables);
  const memberships = (await db().prepare('SELECT organization_id,role,active FROM organization_members WHERE user_id=?').bind(userId).all()).results;
  const authUser = catalog.some(t => t.name === 'auth_users')
    ? await db().prepare('SELECT id,email,verified_at,created_at FROM auth_users WHERE id=?').bind(userId).first().catch(() => null)
    : null;
  try { await auditLog(userId, userId, 'account.export', userId, {tables: Object.keys(tables).length}); } catch { /* export must not fail on audit */ }
  return {
    format: 'braand-account-export-v1',
    exportedAt: new Date().toISOString(),
    account: {userId, email: who.user.email, displayName: who.user.displayName ?? null, authUser},
    memberships,
    personalWorkspaceId: userId,
    tables,
    notes: [
      'Les secrets (mots de passe, jetons, clés de connexion, clés de stockage) ne sont jamais exportés : les colonnes concernées sont marquées « retiré de l’export ».',
      'Le contenu binaire des fichiers n’est pas inclus dans ce JSON : téléchargez vos fichiers depuis l’espace Fichiers avant une suppression.',
      'Les espaces partagés ne sont pas exportés ici : seul votre espace personnel et les lignes à votre nom le sont.',
      `Au plus ${EXPORT_ROW_CAP} lignes par table ; le champ truncated signale un dépassement.`,
    ],
  };
}

export async function deletionBlockers(who: Who, now = Date.now()) {
  const userId = who.user.userId, blockers: {code: string; message: string}[] = [];
  const activeSub = await db().prepare("SELECT id FROM billing_subscriptions WHERE organization_id=? AND status='active' AND end_at>?").bind(userId, now).first().catch(() => null);
  if (activeSub) blockers.push({code: 'active_subscription', message: 'Un abonnement est encore actif : laissez-le arriver à échéance (il ne se renouvelle pas tout seul) avant de supprimer le compte.'});
  const openOrder = await db().prepare("SELECT id FROM billing_orders WHERE organization_id=? AND status IN ('initializing','pending','verified','needs_reconciliation')").bind(userId).first().catch(() => null);
  if (openOrder) blockers.push({code: 'open_order', message: 'Un paiement est en cours de vérification : attendez son règlement avant de supprimer le compte.'});
  const openHold = await db().prepare("SELECT id FROM credit_holds WHERE organization_id=? AND status NOT IN ('settled','released','cancelled','expired')").bind(userId).first().catch(() => null);
  if (openHold) blockers.push({code: 'open_credit_hold', message: 'Une opération utilise encore des crédits : attendez sa fin avant de supprimer le compte.'});
  const sharedOwned = await db().prepare('SELECT o.id FROM organizations o WHERE o.owner_id=? AND o.id<>? AND EXISTS(SELECT 1 FROM organization_members m WHERE m.organization_id=o.id AND m.user_id<>? AND m.active=1)').bind(userId, userId, userId).first().catch(() => null);
  if (sharedOwned) blockers.push({code: 'owns_shared_organization', message: 'Vous êtes propriétaire d’une organisation partagée avec d’autres membres : transférez-la ou fermez-la avant de supprimer votre compte.'});
  const wallet = await db().prepare('SELECT COALESCE(SUM(balance),0) balance FROM credit_lots WHERE organization_id=?').bind(userId).first<{balance: number}>().catch(() => null);
  return {blockers, creditsForfeited: Number(wallet?.balance || 0) / 100, retained: RETAINED_CATEGORIES};
}

type Scope = {sql: string; args: unknown[]; depth: number};
export async function deleteAccount(who: Who, input: unknown, now = Date.now()) {
  const body = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (body.confirmation !== 'SUPPRIMER') throw new AppError('Tapez SUPPRIMER pour confirmer la suppression définitive du compte.', 400, 'account_delete_confirmation');
  if (typeof body.email !== 'string' || body.email.trim().toLowerCase() !== who.user.email.trim().toLowerCase()) throw new AppError('L’adresse e-mail de confirmation ne correspond pas à celle du compte.', 400, 'account_delete_email_mismatch');
  const {blockers} = await deletionBlockers(who, now);
  if (blockers.length) throw new AppError(blockers.map(b => b.message).join(' '), 409, 'account_delete_blocked:' + blockers.map(b => b.code).join(','));
  const userId = who.user.userId;
  const catalog = await tableCatalog();
  const byName = new Map(catalog.map(t => [t.name, t]));

  // File objects to remove from storage after the database batch commits.
  const fileKeys: string[] = [];
  if (byName.has('files')) {
    const rows = (await db().prepare('SELECT storage_key,thumbnail_key,extraction_key FROM files WHERE workspace_id=?').bind(userId).all<Record<string, string | null>>()).results;
    for (const row of rows) for (const key of Object.values(row)) if (key) fileKeys.push(key);
  }

  // Direct scopes, then child tables reached through foreign keys
  // (messages -> resources, support_messages -> support_tickets, ...).
  const scopes = new Map<string, Scope>();
  const addScope = (table: string, sql: string, args: unknown[], depth: number) => {
    if (!byName.has(table) || RETAINED_TABLES.has(table) || ANONYMISED_TABLES.has(table) || scopes.has(table)) return false;
    scopes.set(table, {sql, args, depth});
    return true;
  };
  for (const table of catalog) {
    if (table.columns.includes('workspace_id')) addScope(table.name, 'workspace_id=?', [userId], 0);
    else if (table.columns.includes('organization_id') && !table.columns.includes('workspace_id')) addScope(table.name, 'organization_id=?', [userId], 0);
    if (table.columns.includes('user_id')) addScope(table.name, 'user_id=?', [userId], 0);
    if (table.columns.includes('author_id')) addScope(table.name, 'author_id=?', [userId], 0);
  }
  addScope('workspaces', 'id=? AND organization_id=?', [userId, userId], 0);
  addScope('auth_users', 'id=?', [userId], 0);
  let grew = true;
  while (grew) {
    grew = false;
    for (const table of catalog) {
      if (scopes.has(table.name) || RETAINED_TABLES.has(table.name) || ANONYMISED_TABLES.has(table.name)) continue;
      for (const fk of table.foreignKeys) {
        const parent = byName.get(fk.table), parentScope = scopes.get(fk.table);
        if (!parent?.primaryKey || !parentScope) continue;
        if (addScope(table.name, `${fk.column} IN (SELECT ${parent.primaryKey} FROM ${fk.table} WHERE ${parentScope.sql})`, [...parentScope.args], parentScope.depth + 1)) { grew = true; break; }
      }
    }
  }

  const receiptId = uid();
  const statements: ReturnType<ReturnType<typeof db>['prepare']>[] = [];
  const deletedTables: Record<string, string> = {};
  // Children first (highest depth), auth_users and workspaces last.
  const ordered = [...scopes.entries()].sort((a, b) => b[1].depth - a[1].depth || (a[0] === 'auth_users' ? 1 : b[0] === 'auth_users' ? -1 : a[0] === 'workspaces' ? 1 : b[0] === 'workspaces' ? -1 : a[0].localeCompare(b[0])));
  for (const [table, scope] of ordered) {
    statements.push(db().prepare(`DELETE FROM ${table} WHERE ${scope.sql}`).bind(...(scope.args as never[])));
    deletedTables[table] = scope.sql;
  }
  // Scrub identity from retained financial rows; the organisation becomes a
  // tombstone so invoices/ledger keep a valid, anonymous anchor.
  const scrub: [string, string][] = [
    ['billing_orders', "UPDATE billing_orders SET actor='deleted',checkout_url=NULL,session_id=NULL,verified=NULL,idempotency_key='deleted:'||id WHERE organization_id=?"],
    ['billing_quotes', "UPDATE billing_quotes SET actor='deleted' WHERE organization_id=?"],
    ['credit_holds', "UPDATE credit_holds SET actor='deleted',workspace_id='deleted' WHERE organization_id=?"],
    ['provider_usage', "UPDATE provider_usage SET workspace_id='deleted',run_id='deleted',request_id=NULL WHERE organization_id=?"],
    ['billing_audit', "UPDATE billing_audit SET actor='deleted',detail='{}' WHERE organization_id=?"],
    ['organizations', "UPDATE organizations SET name='Compte supprimé',owner_id='deleted' WHERE id=?"],
  ];
  for (const [table, sql] of scrub) if (byName.has(table)) statements.push(db().prepare(sql).bind(userId));
  if (byName.has('account_deletions')) {
    statements.push(db().prepare("INSERT INTO account_deletions(id,status,retained,deleted_tables,created_at,completed_at) VALUES (?,'completed',?,?,?,?)").bind(receiptId, JSON.stringify(RETAINED_CATEGORIES), JSON.stringify(Object.keys(deletedTables)), now, now));
  }
  await db().batch(statements as never[]);

  let filesDeleted = 0, filesFailed = 0;
  const bucket = config().BUCKET;
  for (const key of fileKeys) {
    try { if (!bucket) throw new Error('bucket_missing'); await bucket.delete(key); filesDeleted += 1; }
    catch { filesFailed += 1; }
  }
  if (byName.has('account_deletions')) {
    await db().prepare('UPDATE account_deletions SET status=?,files_deleted=?,files_failed=? WHERE id=?').bind(filesFailed ? 'partial' : 'completed', filesDeleted, filesFailed, receiptId).run().catch(() => null);
  }
  return {
    deleted: true,
    receiptId,
    retained: RETAINED_CATEGORIES,
    filesDeleted,
    filesFailed,
    note: filesFailed
      ? 'Compte et données supprimés. Certains fichiers stockés n’ont pas pu être effacés immédiatement : ils sont signalés dans le reçu et seront purgés par l’exploitation.'
      : 'Compte, espace personnel, conversations, fichiers et sessions supprimés. Les pièces financières anonymisées listées sont conservées pour les obligations comptables.',
  };
}
