// Lot 7 — runtime gouverné des outils créés, sur le registre 0024 (+0028).
// Boucle : draft -> test sandbox -> approbation explicite -> activation.
// Permissions déclarées et imposées ici, révocation immédiate, journal
// complet (tool_events + audit), quotas par plan. Flag
// TOOLS_REGISTRY_ENABLED OFF par défaut : sans lui, lecture du catalogue
// seulement, aucune création ni exécution. Aucun secret en clair : les clés
// de connecteurs vivent dans le coffre (vault_ref), jamais dans la
// définition, le prompt ou les logs.
import {z} from 'zod';
import {authorize, config, db, uid, auditLog} from './server';
import {AppError} from './core.mjs';
import {currentSubscription, type BillingIdentity} from './billing';
import {
  TOOL_KINDS, TOOL_SCOPES, TOOL_PERMISSIONS, canTransitionTool,
  validateToolPermissions, validateToolDefinition, checkDeclaredPermissions,
  authorizeToolRun, toolQuotaForPlan, toolSlug,
} from './tools-registry.mjs';

export const toolsRegistryEnabled = () => config().TOOLS_REGISTRY_ENABLED === 'true';
function requireEnabled() {
  if (!toolsRegistryEnabled())
    throw new AppError('La création d’outils n’est pas encore activée sur Braand. Le catalogue reste consultable.', 503, 'tools_registry_disabled');
}

const BASE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS tools_registry(
    id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
    owner_id TEXT NOT NULL,scope TEXT NOT NULL CHECK(scope IN ('personal','workspace')),
    kind TEXT NOT NULL CHECK(kind IN ('skill','connector','workflow','widget')),
    slug TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
    permissions TEXT NOT NULL DEFAULT '["read"]',
    state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','testing','active','disabled','revoked')),
    current_version INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
    UNIQUE(workspace_id,slug))`,
  `CREATE TABLE IF NOT EXISTS tool_versions(
    id TEXT PRIMARY KEY,tool_id TEXT NOT NULL REFERENCES tools_registry(id),
    version INTEGER NOT NULL,definition TEXT NOT NULL,
    vault_ref TEXT,created_at INTEGER NOT NULL,UNIQUE(tool_id,version))`,
  `CREATE TABLE IF NOT EXISTS tool_runs(
    id TEXT PRIMARY KEY,tool_id TEXT NOT NULL REFERENCES tools_registry(id),
    workspace_id TEXT NOT NULL,actor TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('running','succeeded','failed','blocked')),
    cost_credits REAL NOT NULL DEFAULT 0,summary TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,finished_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS tool_events(
    id TEXT PRIMARY KEY,tool_id TEXT NOT NULL REFERENCES tools_registry(id),
    workspace_id TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '{}',created_at INTEGER NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS tools_registry_workspace ON tools_registry(workspace_id,state)',
  'CREATE INDEX IF NOT EXISTS tool_runs_tool ON tool_runs(tool_id,created_at)',
  'CREATE INDEX IF NOT EXISTS tool_events_tool ON tool_events(tool_id,created_at)',
];
// Colonnes 0028 ajoutées seulement si absentes (SQLite : pas d'ADD COLUMN
// IF NOT EXISTS), pour rester rejouable sur une base où 0024 a déjà tourné.
const GOVERNANCE_COLUMNS: Record<string, string> = {
  test_status: "TEXT NOT NULL DEFAULT 'untested'",
  tested_at: 'INTEGER',
  test_summary: "TEXT NOT NULL DEFAULT ''",
  approved_by: 'TEXT',
  approved_at: 'INTEGER',
  revoked_by: 'TEXT',
  revoked_at: 'INTEGER',
};

let schemaReady: Promise<void> | null = null;
export function ensureToolsSchema() {
  schemaReady ??= (async () => {
    await db().batch(BASE_SCHEMA.map((sql) => db().prepare(sql)));
    const columns = (await db().prepare('PRAGMA table_info(tools_registry)').all<{name: string}>()).results;
    const present = new Set(columns.map((column) => column.name));
    for (const [name, type] of Object.entries(GOVERNANCE_COLUMNS))
      if (!present.has(name)) await db().prepare(`ALTER TABLE tools_registry ADD COLUMN ${name} ${type}`).run();
    const runColumns = (await db().prepare('PRAGMA table_info(tool_runs)').all<{name: string}>()).results;
    if (!runColumns.some((column) => column.name === 'permissions'))
      await db().prepare("ALTER TABLE tool_runs ADD COLUMN permissions TEXT NOT NULL DEFAULT '[]'").run();
  })().catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}

type ToolRow = {
  id: string; workspace_id: string; organization_id: string; owner_id: string;
  scope: string; kind: string; slug: string; name: string; description: string;
  permissions: string; state: string; current_version: number;
  test_status: string; tested_at: number | null; test_summary: string;
  approved_by: string | null; approved_at: number | null;
  revoked_by: string | null; revoked_at: number | null;
  created_at: number; updated_at: number;
};
const parsePermissions = (raw: string): string[] => {
  try { const value = JSON.parse(raw); return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []; }
  catch { return []; }
};
const publicTool = (row: ToolRow) => ({
  id: row.id, kind: row.kind, scope: row.scope, slug: row.slug, name: row.name,
  description: row.description, permissions: parsePermissions(row.permissions),
  state: row.state, version: row.current_version,
  test: {status: row.test_status, testedAt: row.tested_at, summary: row.test_summary},
  approvedBy: row.approved_by, approvedAt: row.approved_at,
  revokedBy: row.revoked_by, revokedAt: row.revoked_at,
  createdAt: row.created_at, updatedAt: row.updated_at,
});

async function toolRow(who: BillingIdentity, toolId: string): Promise<ToolRow> {
  await ensureToolsSchema();
  const row = await db().prepare('SELECT * FROM tools_registry WHERE id=? AND workspace_id=?')
    .bind(toolId, who.tenant).first<ToolRow>();
  // Isolation : un outil d'un autre espace est introuvable, jamais divulgué.
  if (!row) throw new AppError('Outil introuvable dans cet espace.', 404, 'tool_not_found');
  return row;
}
async function journal(who: BillingIdentity, toolId: string, action: string, detail: Record<string, unknown> = {}) {
  await db().prepare('INSERT INTO tool_events(id,tool_id,workspace_id,actor,action,detail,created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(uid(), toolId, who.tenant, who.user.userId, action, JSON.stringify(detail), Date.now()).run();
  await auditLog(who.tenant, who.user.userId, `tool.${action}`, toolId, detail);
}
async function planOf(who: BillingIdentity) {
  const sub = await currentSubscription(who.organization).catch(() => null);
  return sub?.plan || 'free';
}

const createInput = z.object({
  kind: z.enum(TOOL_KINDS as unknown as [string, ...string[]]),
  scope: z.enum(TOOL_SCOPES as unknown as [string, ...string[]]).default('personal'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).default(''),
  permissions: z.array(z.enum(TOOL_PERMISSIONS as unknown as [string, ...string[]])).min(1).max(4),
  definition: z.record(z.unknown()),
  imported: z.boolean().default(false),
}).strict();

/** Crée un outil en draft. Un import repart toujours en draft, jamais actif. */
export async function createTool(who: BillingIdentity, raw: unknown) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'write');
  await ensureToolsSchema();
  const p = createInput.parse(raw);
  const permissions = validateToolPermissions(p.permissions);
  if (!permissions.ok) throw new AppError('Permissions invalides : déclarez au minimum la lecture, et la lecture avec toute écriture.', 400, permissions.reason);
  const definition = validateToolDefinition(p.kind, p.definition);
  if (!definition.ok) throw new AppError(`Définition refusée (${definition.errors.join(', ')}). Aucun secret en clair : les clés vivent dans le coffre.`, 400, 'tool_definition_invalid');
  const declared = checkDeclaredPermissions(p.kind, p.definition, permissions.permissions);
  if (!declared.ok) throw new AppError(`Permissions sous-déclarées : cet outil exige aussi ${(declared.missing || []).join(', ')}.`, 400, declared.reason);
  const slug = toolSlug(p.name);
  if (slug.length < 2) throw new AppError('Nom d’outil trop court.', 400, 'tool_name_invalid');
  const id = uid(), now = Date.now();
  const vaultRef = p.kind === 'connector' && typeof p.definition.vaultRef === 'string' ? p.definition.vaultRef : null;
  try {
    await db().batch([
      db().prepare(`INSERT INTO tools_registry(id,workspace_id,organization_id,owner_id,scope,kind,slug,name,description,permissions,state,current_version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,'draft',1,?,?)`)
        .bind(id, who.tenant, who.organization, who.user.userId, p.scope, p.kind, slug, p.name, p.description, JSON.stringify(permissions.permissions), now, now),
      db().prepare('INSERT INTO tool_versions(id,tool_id,version,definition,vault_ref,created_at) VALUES (?,?,1,?,?,?)')
        .bind(uid(), id, JSON.stringify(p.definition), vaultRef, now),
    ]);
  } catch (error) {
    if (String(error).includes('UNIQUE')) throw new AppError('Un outil porte déjà ce nom dans cet espace.', 409, 'tool_slug_taken');
    throw error;
  }
  await journal(who, id, p.imported ? 'imported' : 'created', {kind: p.kind, scope: p.scope, permissions: permissions.permissions});
  return publicTool(await toolRow(who, id));
}

export async function listTools(who: BillingIdentity) {
  await ensureToolsSchema();
  const rows = (await db().prepare('SELECT * FROM tools_registry WHERE workspace_id=? ORDER BY updated_at DESC LIMIT 200')
    .bind(who.tenant).all<ToolRow>()).results;
  const plan = await planOf(who);
  return {enabled: toolsRegistryEnabled(), plan, quota: toolQuotaForPlan(plan), tools: rows.map(publicTool)};
}

export async function toolJournal(who: BillingIdentity, toolId: string) {
  const row = await toolRow(who, toolId);
  const events = (await db().prepare('SELECT actor,action,detail,created_at FROM tool_events WHERE tool_id=? AND workspace_id=? ORDER BY created_at DESC LIMIT 100')
    .bind(row.id, who.tenant).all()).results;
  const runs = (await db().prepare('SELECT actor,status,cost_credits,summary,permissions,created_at,finished_at FROM tool_runs WHERE tool_id=? AND workspace_id=? ORDER BY created_at DESC LIMIT 100')
    .bind(row.id, who.tenant).all()).results;
  return {tool: publicTool(row), events, runs};
}

async function transition(who: BillingIdentity, toolId: string, to: string, action: string, detail: Record<string, unknown> = {}) {
  const row = await toolRow(who, toolId);
  if (!canTransitionTool(row.state, to))
    throw new AppError(`Transition impossible : ${row.state} -> ${to}.`, 409, 'tool_transition_invalid');
  await db().prepare('UPDATE tools_registry SET state=?,updated_at=? WHERE id=? AND workspace_id=? AND state=?')
    .bind(to, Date.now(), row.id, who.tenant, row.state).run();
  await journal(who, row.id, action, {from: row.state, to, ...detail});
  return publicTool(await toolRow(who, row.id));
}

/**
 * Test sandbox : validation statique complète + définition relue, sans
 * aucun effet externe. C'est le passage obligé avant approbation ; un échec
 * ramène en draft avec le résumé. L'exécution réelle en sandbox durcie
 * (lot 2) reste derrière son propre flag.
 */
export async function testTool(who: BillingIdentity, toolId: string) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'write');
  const row = await toolRow(who, toolId);
  if (!['draft', 'disabled'].includes(row.state))
    throw new AppError('Seul un outil en brouillon ou désactivé peut passer en test.', 409, 'tool_transition_invalid');
  await transition(who, toolId, 'testing', 'test_started');
  const version = await db().prepare('SELECT definition FROM tool_versions WHERE tool_id=? AND version=?')
    .bind(row.id, row.current_version).first<{definition: string}>();
  let definition: Record<string, unknown> = {};
  try { definition = JSON.parse(version?.definition || '{}'); } catch { /* traité ci-dessous */ }
  const check = validateToolDefinition(row.kind, definition);
  const declared = checkDeclaredPermissions(row.kind, definition, parsePermissions(row.permissions));
  const ok = check.ok && declared.ok;
  const summary = ok
    ? 'Test sandbox réussi : définition valide, aucun secret, permissions déclarées suffisantes, aucun effet externe.'
    : `Test sandbox échoué : ${[...check.errors, ...(declared.ok ? [] : [`permissions manquantes ${(declared.missing || []).join(', ')}`])].join(', ')}.`;
  await db().prepare('UPDATE tools_registry SET test_status=?,tested_at=?,test_summary=?,state=?,updated_at=? WHERE id=? AND workspace_id=?')
    .bind(ok ? 'passed' : 'failed', Date.now(), summary, ok ? 'testing' : 'draft', Date.now(), row.id, who.tenant).run();
  await journal(who, row.id, ok ? 'test_passed' : 'test_failed', {summary});
  return publicTool(await toolRow(who, row.id));
}

/** Activation : test réussi + approbation explicite + quota du plan. */
export async function approveTool(who: BillingIdentity, toolId: string, raw: unknown) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'approve');
  const p = z.object({approved: z.literal(true)}).strict().parse(raw);
  void p;
  const row = await toolRow(who, toolId);
  if (row.state !== 'testing' || row.test_status !== 'passed')
    throw new AppError('Activation impossible : le test sandbox doit d’abord réussir.', 409, 'tool_test_required');
  const quota = toolQuotaForPlan(await planOf(who));
  const active = await db().prepare("SELECT COUNT(*) n FROM tools_registry WHERE workspace_id=? AND state='active'")
    .bind(who.tenant).first<{n: number}>();
  if ((active?.n || 0) >= quota.activeTools)
    throw new AppError(`Votre offre permet ${quota.activeTools} outils actifs. Désactivez-en un pour activer celui-ci.`, 402, 'tool_quota_reached');
  await db().prepare('UPDATE tools_registry SET approved_by=?,approved_at=? WHERE id=? AND workspace_id=?')
    .bind(who.user.userId, Date.now(), row.id, who.tenant).run();
  return transition(who, toolId, 'active', 'approved', {permissions: parsePermissions(row.permissions)});
}

export async function disableTool(who: BillingIdentity, toolId: string) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'write');
  return transition(who, toolId, 'disabled', 'disabled');
}

/** Révocation immédiate et terminale, par le propriétaire ou un approbateur. */
export async function revokeTool(who: BillingIdentity, toolId: string) {
  requireEnabled();
  await authorize(who.tenant, who.user.userId, 'approve');
  const row = await toolRow(who, toolId);
  if (row.state === 'revoked') return publicTool(row);
  await db().prepare('UPDATE tools_registry SET revoked_by=?,revoked_at=? WHERE id=? AND workspace_id=?')
    .bind(who.user.userId, Date.now(), row.id, who.tenant).run();
  return transition(who, toolId, 'revoked', 'revoked');
}

/**
 * Garde d'exécution : appelée par tout runtime avant d'exercer un outil.
 * Refuse si flag OFF, outil non actif, permission non déclarée ou quota de
 * runs du jour atteint. Journalise le run (bloqué compris), sans secret.
 */
export async function guardToolRun(who: BillingIdentity, toolId: string, requested: string[]) {
  const row = await toolRow(who, toolId);
  const record = async (status: string, summary: string) => {
    await db().prepare('INSERT INTO tool_runs(id,tool_id,workspace_id,actor,status,cost_credits,summary,permissions,created_at,finished_at) VALUES (?,?,?,?,?,0,?,?,?,?)')
      .bind(uid(), row.id, who.tenant, who.user.userId, status, summary, JSON.stringify(requested), Date.now(), Date.now()).run();
  };
  if (!toolsRegistryEnabled()) { await record('blocked', 'Registre d’outils désactivé (flag OFF).'); throw new AppError('La création d’outils n’est pas encore activée sur Braand.', 503, 'tools_registry_disabled'); }
  const verdict = authorizeToolRun({state: row.state, permissions: parsePermissions(row.permissions)}, requested);
  if (!verdict.ok) {
    await record('blocked', `Permission refusée : ${(verdict.denied || [verdict.reason]).join(', ')}.`);
    await journal(who, row.id, 'run_blocked', {reason: verdict.reason, denied: verdict.denied || []});
    throw new AppError('Cet outil n’a pas la permission demandée. Un outil en lecture ne peut pas écrire.', 403, verdict.reason);
  }
  const quota = toolQuotaForPlan(await planOf(who));
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const runs = await db().prepare("SELECT COUNT(*) n FROM tool_runs WHERE workspace_id=? AND created_at>=? AND status!='blocked'")
    .bind(who.tenant, dayStart.getTime()).first<{n: number}>();
  if ((runs?.n || 0) >= quota.runsPerDay) {
    await record('blocked', 'Quota de runs du jour atteint.');
    throw new AppError(`Quota du jour atteint (${quota.runsPerDay} exécutions d’outils). Réessayez demain ou changez d’offre.`, 402, 'tool_run_quota_reached');
  }
  return {tool: publicTool(row), permissions: verdict.permissions};
}
