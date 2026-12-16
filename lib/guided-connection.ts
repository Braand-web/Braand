// Connexion guidée avec reprise automatique (serveur).
//
// Une tâche qui a besoin d'un service non connecté crée une ligne
// pending_connection_tasks, l'utilisateur autorise via le lien (Composio)
// ou saisit le code (GitHub device flow), et Braand détecte LUI-MÊME la
// connexion par polling borné (checkPendingConnection) puis délivre le
// message de reprise une seule fois (claimResume, transition atomique
// connected → resumed). Aucun « c'est fait ? », aucun bouton de confirmation.
//
// Secrets : le token GitHub n'est jamais retourné ni journalisé, il est
// stocké scellé via saveGithubConnection comme le flux OAuth existant. Le
// device_code n'existe en base que scellé (seal()) et est effacé dès la
// connexion, le refus ou l'expiration. Les tokens Composio restent chez
// Composio. Aucun champ token/secret n'est accepté en entrée (validation
// pure dans lib/guided-connection.mjs).
//
// Import circulaire évité : ce module n'importe PAS lib/composio en statique
// (composio importe createPendingConnection d'ici pour braand_connect_toolkit) ;
// diagnoseConnectors / authorizeConnector sont chargés en import dynamique.
import {AppError} from './core.mjs';
import {auditLog, authorize, config, db, seal, uid, unseal} from './server';
import type {BillingIdentity} from './billing';
import {githubPlan, saveGithubConnection} from './github';
import {githubScopesAcceptable} from './github-core.mjs';
import {
  COMPOSIO_PENDING_TTL_MS, buildResumeMessage, canRegenerate, classifyComposioDiagnosis,
  classifyGithubDevicePoll, clampPollIntervalSeconds, defaultResumePrompt,
  guidedConnectionNotice, isGithubUserCode, isSafeVerificationUrl, nextPollIntervalSeconds,
  pollDecision, publicPendingConnection, validatePendingConnectionInput,
  type PublicPendingConnection,
} from './guided-connection.mjs';

type PendingRow = {
  id: string; workspace_id: string; user_id: string; conversation_id: string;
  provider: string; toolkit: string; reason: string; resume_prompt: string;
  status: string; user_code: string | null; device_code_sealed: string | null;
  verification_url: string | null; expires_at: number | null;
  poll_interval_seconds: number; attempts: number;
  created_at: number; updated_at: number;
  completed_at: number | null; resumed_at: number | null;
};

// Même patron fail-safe que github_connections : schéma paresseux en plus de
// la migration 0034, pour qu'une base pré-migration fonctionne quand même.
const PENDING_SCHEMA = `CREATE TABLE IF NOT EXISTS pending_connection_tasks(
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, user_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('github','composio')),
  toolkit TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
  resume_prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK(status IN ('waiting','connected','expired','failed','resumed')),
  user_code TEXT, device_code_sealed TEXT, verification_url TEXT,
  expires_at INTEGER, poll_interval_seconds INTEGER NOT NULL DEFAULT 5,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  completed_at INTEGER, resumed_at INTEGER)`;
const EVENTS_SCHEMA = `CREATE TABLE IF NOT EXISTS guided_connection_events(
  id TEXT PRIMARY KEY, pending_id TEXT NOT NULL REFERENCES pending_connection_tasks(id),
  workspace_id TEXT NOT NULL, user_id TEXT NOT NULL, provider TEXT NOT NULL,
  toolkit TEXT NOT NULL, event TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL)`;
let schemaReady: Promise<void> | null = null;
function ensureSchema() {
  schemaReady ??= (async () => {
    await db().prepare(PENDING_SCHEMA).run();
    await db().prepare(EVENTS_SCHEMA).run();
    await db().prepare('CREATE INDEX IF NOT EXISTS pending_connection_tasks_owner ON pending_connection_tasks(workspace_id,user_id,status,created_at)').run().catch(() => undefined);
    await db().prepare('CREATE INDEX IF NOT EXISTS pending_connection_tasks_conversation ON pending_connection_tasks(workspace_id,user_id,conversation_id,status)').run().catch(() => undefined);
    await db().prepare('CREATE INDEX IF NOT EXISTS guided_connection_events_pending ON guided_connection_events(pending_id,created_at)').run().catch(() => undefined);
  })().catch(error => { schemaReady = null; throw error; });
  return schemaReady;
}

const query = (sql: string, ...values: (string | number | null)[]) => db().prepare(sql).bind(...values);

/** Journal connexion + reprise, sans secret. Best-effort : ne bloque jamais la reprise. */
async function journal(who: BillingIdentity, row: Pick<PendingRow, 'id' | 'provider' | 'toolkit'>,
                       event: string, detail: Record<string, unknown> = {}) {
  await query('INSERT INTO guided_connection_events(id,pending_id,workspace_id,user_id,provider,toolkit,event,detail,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    uid(), row.id, who.tenant, who.user.userId, row.provider, row.toolkit, event,
    JSON.stringify(detail), Date.now()).run().catch(() => undefined);
}

async function loadPending(who: BillingIdentity, pendingId: string): Promise<PendingRow> {
  await ensureSchema();
  const row = await query('SELECT * FROM pending_connection_tasks WHERE id=? AND workspace_id=? AND user_id=?',
    pendingId, who.tenant, who.user.userId).first<PendingRow>();
  if (!row) throw new AppError('Connexion en attente introuvable.', 404, 'guided_pending_not_found');
  return row;
}

export type GuidedCheckResult = PublicPendingConnection & {
  shouldPoll: boolean; retryAfterSeconds: number | null; notice: string;
};
function checkResult(row: PendingRow, shouldPoll: boolean, retryAfterSeconds: number | null): GuidedCheckResult {
  return {...publicPendingConnection(row)!, shouldPoll, retryAfterSeconds,
    notice: guidedConnectionNotice({provider: row.provider, toolkit: row.toolkit})};
}

/**
 * Crée la tâche de connexion en attente. `internal` est réservé au serveur
 * (lien/code déjà obtenus du fournisseur) et n'est jamais une entrée
 * utilisateur : la validation pure rejette tout champ token/secret.
 */
export async function createPendingConnection(
  who: BillingIdentity, conversationId: string,
  input: {provider?: string; toolkit?: string; reason?: string; resumePrompt?: string},
  internal: {verificationUrl?: string | null; userCode?: string | null;
             deviceCodeSealed?: string | null; expiresAt?: number | null;
             pollIntervalSeconds?: number} = {},
): Promise<PublicPendingConnection> {
  const validated = validatePendingConnectionInput({...input, conversationId});
  if (!validated.ok) throw new AppError(validated.message, 400, validated.code);
  const {provider, toolkit, reason} = validated.value;
  const resumePrompt = validated.value.resumePrompt || defaultResumePrompt({provider, toolkit, reason});
  await authorize(who.tenant, who.user.userId, 'write');
  await ensureSchema();
  const now = Date.now(), id = uid();
  const verificationUrl = internal.verificationUrl && isSafeVerificationUrl(internal.verificationUrl)
    ? internal.verificationUrl : null;
  await query(`INSERT INTO pending_connection_tasks(id,workspace_id,user_id,conversation_id,provider,toolkit,reason,resume_prompt,status,user_code,device_code_sealed,verification_url,expires_at,poll_interval_seconds,attempts,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?, 'waiting',?,?,?,?,0,?,?)`,
    id, who.tenant, who.user.userId, conversationId || 'guided-connection', provider, toolkit,
    reason, resumePrompt,
    internal.userCode && isGithubUserCode(internal.userCode) ? internal.userCode.toUpperCase() : null,
    internal.deviceCodeSealed || null, verificationUrl,
    internal.expiresAt ?? (now + COMPOSIO_PENDING_TTL_MS),
    clampPollIntervalSeconds(internal.pollIntervalSeconds), now, now).run();
  const row = await loadPending(who, id);
  await journal(who, row, 'created');
  await auditLog(who.tenant, who.user.userId, 'guided_connection.created', id, {provider, toolkit})
    .catch(() => undefined);
  return publicPendingConnection(row)!;
}

export async function getPendingConnection(who: BillingIdentity, pendingId: string) {
  return publicPendingConnection(await loadPending(who, pendingId))!;
}

/** Tâches encore actives d'une conversation (reprise après rechargement, par ex.). */
export async function listPendingForConversation(who: BillingIdentity, conversationId: string) {
  await ensureSchema();
  const {results} = await query(`SELECT * FROM pending_connection_tasks
    WHERE workspace_id=? AND user_id=? AND conversation_id=? AND status IN ('waiting','connected')
    ORDER BY created_at DESC LIMIT 10`, who.tenant, who.user.userId, conversationId).all<PendingRow>();
  return results.map((row: PendingRow) => publicPendingConnection(row)!);
}

// ——— GitHub device flow ———
type GithubDeviceCode = {deviceCode: string; userCode: string; verificationUrl: string;
                         expiresAt: number; intervalSeconds: number};

async function requestGithubDeviceCode(): Promise<GithubDeviceCode> {
  const plan = githubPlan();
  if (!plan.canConnect || !plan.scopes) {
    // Erreur claire, jamais un faux lien : soit l'OAuth GitHub n'est pas
    // configuré côté Braand, soit le plan fine-grained (GitHub App) est
    // activé sans installation câblée et échoue fermé, comme le flux web.
    throw new AppError(
      'La connexion GitHub guidée n’est pas encore activée sur Braand (configuration GitHub manquante côté serveur). Aucun code ne peut être généré pour le moment.',
      503, 'guided_github_not_configured');
  }
  const clientId = String((config() as Record<string, unknown>).GITHUB_CLIENT_ID || '');
  let response: Response;
  try {
    response = await fetch('https://github.com/login/device/code', {
      method: 'POST',
      headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Braand'},
      body: new URLSearchParams({client_id: clientId, scope: plan.scopes}),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new AppError('GitHub ne répond pas pour le moment. Réessayez dans un instant.', 503, 'guided_github_unavailable');
  }
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  const deviceCode = typeof payload.device_code === 'string' ? payload.device_code : '';
  const userCode = typeof payload.user_code === 'string' ? payload.user_code : '';
  const verificationUrl = typeof payload.verification_uri_complete === 'string' && payload.verification_uri_complete
    ? payload.verification_uri_complete
    : typeof payload.verification_uri === 'string' ? payload.verification_uri : 'https://github.com/login/device';
  if (!response.ok || !deviceCode || !isGithubUserCode(userCode) || !isSafeVerificationUrl(verificationUrl)) {
    // Cause fréquente : « Enable Device Flow » non coché dans l'OAuth App GitHub.
    throw new AppError(
      'GitHub a refusé de générer un code de connexion. Vérifiez que le device flow est activé pour l’application GitHub de Braand, puis réessayez.',
      502, 'guided_github_device_code_failed');
  }
  const expiresIn = Number(payload.expires_in);
  return {
    deviceCode, userCode: userCode.toUpperCase(), verificationUrl,
    expiresAt: Date.now() + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn * 1000 : 15 * 60_000),
    intervalSeconds: clampPollIntervalSeconds(payload.interval),
  };
}

/**
 * Démarre la connexion GitHub guidée : code à saisir sur GitHub, tâche en
 * attente créée, device_code stocké scellé uniquement. Le token n'existe
 * pas encore à ce stade et ne sera jamais retourné.
 */
export async function startGithubDeviceFlow(
  who: BillingIdentity, conversationId: string, reason = '',
  options: {resumePrompt?: string} = {},
) {
  await authorize(who.tenant, who.user.userId, 'write');
  const device = await requestGithubDeviceCode();
  const pending = await createPendingConnection(who, conversationId,
    {provider: 'github', toolkit: 'github', reason, resumePrompt: options.resumePrompt},
    {verificationUrl: device.verificationUrl, userCode: device.userCode,
     deviceCodeSealed: await seal(device.deviceCode), expiresAt: device.expiresAt,
     pollIntervalSeconds: device.intervalSeconds});
  return {
    pendingId: pending.pendingId!, provider: 'github', toolkit: 'github', status: 'waiting',
    userCode: device.userCode, verificationUrl: device.verificationUrl,
    expiresAt: device.expiresAt, intervalSeconds: device.intervalSeconds,
    reason: pending.reason, conversationId: pending.conversationId,
    notice: guidedConnectionNotice({provider: 'github', toolkit: 'github'}),
  };
}

// ——— Vérification (polling borné) ———
async function transition(who: BillingIdentity, row: PendingRow, status: string,
                          extra: Record<string, string | number | null> = {}) {
  const now = Date.now();
  const sets = ['status=?', 'updated_at=?', ...Object.keys(extra).map(key => `${key}=?`)];
  const result = await query(
    `UPDATE pending_connection_tasks SET ${sets.join(',')} WHERE id=? AND workspace_id=? AND user_id=? AND status='waiting'`,
    status, now, ...Object.values(extra), row.id, who.tenant, who.user.userId).run();
  return result.meta.changes > 0;
}

async function markConnected(who: BillingIdentity, row: PendingRow) {
  const now = Date.now();
  const changed = await transition(who, row, 'connected',
    {completed_at: now, device_code_sealed: null, attempts: row.attempts + 1});
  if (changed) {
    await journal(who, row, 'connected');
    await auditLog(who.tenant, who.user.userId, 'guided_connection.connected', row.id,
      {provider: row.provider, toolkit: row.toolkit}).catch(() => undefined);
  }
  return loadPending(who, row.id);
}

async function touchWaiting(who: BillingIdentity, row: PendingRow, intervalSeconds: number) {
  await query(`UPDATE pending_connection_tasks SET attempts=attempts+1, poll_interval_seconds=?, updated_at=?
    WHERE id=? AND workspace_id=? AND user_id=? AND status='waiting'`,
    intervalSeconds, Date.now(), row.id, who.tenant, who.user.userId).run();
  return loadPending(who, row.id);
}

async function checkGithub(who: BillingIdentity, row: PendingRow): Promise<GuidedCheckResult> {
  if (!row.device_code_sealed) {
    await transition(who, row, 'failed', {attempts: row.attempts + 1});
    await journal(who, row, 'failed', {reason: 'device_code_missing'});
    return checkResult(await loadPending(who, row.id), false, null);
  }
  let deviceCode: string;
  try { deviceCode = await unseal(row.device_code_sealed); }
  catch {
    await transition(who, row, 'failed', {device_code_sealed: null, attempts: row.attempts + 1});
    await journal(who, row, 'failed', {reason: 'device_code_unseal_failed'});
    return checkResult(await loadPending(who, row.id), false, null);
  }
  const clientId = String((config() as Record<string, unknown>).GITHUB_CLIENT_ID || '');
  let payload: Record<string, unknown>;
  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Braand'},
      body: JSON.stringify({client_id: clientId, device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code'}),
      signal: AbortSignal.timeout(12000),
    });
    payload = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok && !payload.error) throw new Error('github_poll_http_' + response.status);
  } catch {
    // Panne réseau transitoire : on reste en attente, prochain polling borné.
    const updated = await touchWaiting(who, row, clampPollIntervalSeconds(row.poll_interval_seconds));
    return checkResult(updated, true, updated.poll_interval_seconds);
  }
  const {outcome, error, scope} = classifyGithubDevicePoll(payload);
  const interval = clampPollIntervalSeconds(row.poll_interval_seconds);
  if (outcome === 'pending') {
    const updated = await touchWaiting(who, row, interval);
    return checkResult(updated, true, interval);
  }
  if (outcome === 'slow_down') {
    const slowed = nextPollIntervalSeconds(interval, 'slow_down');
    const updated = await touchWaiting(who, row, slowed);
    await journal(who, row, 'slow_down', {intervalSeconds: slowed});
    return checkResult(updated, true, slowed);
  }
  if (outcome === 'expired') {
    await transition(who, row, 'expired', {device_code_sealed: null, attempts: row.attempts + 1});
    await journal(who, row, 'expired');
    return checkResult(await loadPending(who, row.id), false, null);
  }
  if (outcome === 'denied' || outcome === 'failed') {
    await transition(who, row, 'failed', {device_code_sealed: null, attempts: row.attempts + 1});
    await journal(who, row, outcome === 'denied' ? 'access_denied' : 'failed', {error: error || 'unknown'});
    return checkResult(await loadPending(who, row.id), false, null);
  }
  // Connecté : le token ne quitte jamais le serveur. Mêmes garde-fous que le
  // callback OAuth web : scopes plus larges que demandé = refus de stocker.
  const token = String(payload.access_token);
  if (!githubScopesAcceptable(scope || '')) {
    await transition(who, row, 'failed', {device_code_sealed: null, attempts: row.attempts + 1});
    await journal(who, row, 'failed', {reason: 'scopes_refused'});
    return checkResult(await loadPending(who, row.id), false, null);
  }
  let login = '';
  try {
    const me = await fetch('https://api.github.com/user', {
      headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'Braand'},
      signal: AbortSignal.timeout(12000),
    });
    const profile = await me.json().catch(() => ({})) as {login?: string};
    if (me.ok && typeof profile.login === 'string') login = profile.login;
  } catch { /* traité ci-dessous */ }
  if (!login) {
    // Le device_code est consommé : impossible de re-poller. Échec honnête,
    // la tâche est conservée et un nouveau code peut être régénéré.
    await transition(who, row, 'failed', {device_code_sealed: null, attempts: row.attempts + 1});
    await journal(who, row, 'failed', {reason: 'github_profile_unavailable'});
    return checkResult(await loadPending(who, row.id), false, null);
  }
  await saveGithubConnection(who.user.userId, login, token, scope || '');
  const connected = await markConnected(who, row);
  return checkResult(connected, false, null);
}

async function checkComposio(who: BillingIdentity, row: PendingRow): Promise<GuidedCheckResult> {
  const interval = clampPollIntervalSeconds(row.poll_interval_seconds);
  let diagnosis: unknown;
  try {
    const {diagnoseConnectors} = await import('./composio');
    diagnosis = await diagnoseConnectors(who, {toolkits: [row.toolkit]});
  } catch {
    // Diagnostic indisponible (transitoire) : rester en attente, polling borné.
    const updated = await touchWaiting(who, row, interval);
    return checkResult(updated, true, interval);
  }
  const {outcome, status} = classifyComposioDiagnosis(diagnosis, row.toolkit);
  if (outcome === 'connected') {
    const connected = await markConnected(who, row);
    return checkResult(connected, false, null);
  }
  const updated = await touchWaiting(who, row, interval);
  return {...checkResult(updated, true, interval), notice:
    guidedConnectionNotice({provider: row.provider, toolkit: row.toolkit}) + ` (état actuel : ${status})`};
}

/**
 * Vérifie la connexion en attente, dans les bornes du polling (intervalle
 * minimum respecté côté serveur même si le client martèle, slow_down,
 * expiration, nombre maximal de tentatives). Expiré/épuisé : statut expired,
 * tâche conservée pour régénération.
 */
export async function checkPendingConnection(who: BillingIdentity, pendingId: string): Promise<GuidedCheckResult> {
  const row = await loadPending(who, pendingId);
  const decision = pollDecision({
    status: row.status, expiresAt: row.expires_at,
    // updated_at sert de dernier polling dès la première tentative ; avant,
    // la première vérification est immédiate.
    lastPolledAt: row.attempts > 0 ? row.updated_at : null,
    intervalSeconds: row.poll_interval_seconds, attempts: row.attempts,
  });
  if (!decision.shouldPoll) {
    if (decision.reason === 'expired' || decision.reason === 'attempts_exhausted') {
      const changed = await transition(who, row, 'expired', {device_code_sealed: null});
      if (changed) await journal(who, row, 'expired', {reason: decision.reason});
      return checkResult(await loadPending(who, pendingId), false, null);
    }
    return checkResult(row, decision.reason === 'too_soon', decision.retryAfterSeconds);
  }
  return row.provider === 'github' ? checkGithub(who, row) : checkComposio(who, row);
}

/**
 * Réclame la reprise : transition atomique connected → resumed, le
 * resumePrompt n'est délivré qu'une seule fois, à un seul appelant.
 */
export async function claimResume(who: BillingIdentity, pendingId: string) {
  await ensureSchema();
  const now = Date.now();
  const claimed = await query(`UPDATE pending_connection_tasks
    SET status='resumed', resumed_at=?, updated_at=?
    WHERE id=? AND workspace_id=? AND user_id=? AND status='connected' RETURNING *`,
    now, now, pendingId, who.tenant, who.user.userId).first<PendingRow>();
  if (!claimed) {
    const row = await loadPending(who, pendingId);
    return {...publicPendingConnection(row)!, claimed: false, resumePrompt: null as string | null};
  }
  await journal(who, claimed, 'resumed');
  await auditLog(who.tenant, who.user.userId, 'guided_connection.resumed', claimed.id,
    {provider: claimed.provider, toolkit: claimed.toolkit}).catch(() => undefined);
  return {
    ...publicPendingConnection(claimed)!, claimed: true,
    resumePrompt: buildResumeMessage({provider: claimed.provider, toolkit: claimed.toolkit,
      reason: claimed.reason, resumePrompt: claimed.resume_prompt}),
  };
}

/**
 * Nouveau lien/code sur la MÊME ligne : la tâche en attente (raison,
 * resumePrompt, conversation) est conservée, seul le moyen d'autoriser est
 * régénéré. Refusé si déjà connecté/repris.
 */
export async function regeneratePendingConnection(who: BillingIdentity, pendingId: string) {
  await authorize(who.tenant, who.user.userId, 'write');
  const row = await loadPending(who, pendingId);
  if (!canRegenerate(row.status)) {
    throw new AppError(
      row.status === 'resumed'
        ? 'Cette connexion a déjà été reprise : rien à régénérer.'
        : 'Cette connexion est déjà active : rien à régénérer.',
      409, 'guided_regenerate_not_allowed');
  }
  if (row.provider === 'github') {
    const device = await requestGithubDeviceCode();
    await query(`UPDATE pending_connection_tasks SET status='waiting', user_code=?, device_code_sealed=?,
      verification_url=?, expires_at=?, poll_interval_seconds=?, attempts=0, completed_at=NULL, updated_at=?
      WHERE id=? AND workspace_id=? AND user_id=? AND status IN ('waiting','expired','failed')`,
      device.userCode, await seal(device.deviceCode), device.verificationUrl, device.expiresAt,
      device.intervalSeconds, Date.now(), row.id, who.tenant, who.user.userId).run();
    await journal(who, row, 'regenerated');
    const updated = await loadPending(who, pendingId);
    return {...checkResult(updated, true, device.intervalSeconds),
      userCode: device.userCode, verificationUrl: device.verificationUrl,
      expiresAt: device.expiresAt, intervalSeconds: device.intervalSeconds};
  }
  const {authorizeConnector} = await import('./composio');
  const {redirectUrl} = await authorizeConnector(who, row.toolkit);
  const expiresAt = Date.now() + COMPOSIO_PENDING_TTL_MS;
  await query(`UPDATE pending_connection_tasks SET status='waiting', verification_url=?, expires_at=?,
    attempts=0, completed_at=NULL, updated_at=?
    WHERE id=? AND workspace_id=? AND user_id=? AND status IN ('waiting','expired','failed')`,
    redirectUrl, expiresAt, Date.now(), row.id, who.tenant, who.user.userId).run();
  await journal(who, row, 'regenerated');
  const updated = await loadPending(who, pendingId);
  return {...checkResult(updated, true, updated.poll_interval_seconds),
    redirectUrl, verificationUrl: redirectUrl, expiresAt,
    intervalSeconds: updated.poll_interval_seconds};
}
