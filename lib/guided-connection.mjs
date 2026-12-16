// Connexion guidée avec reprise automatique — logique pure.
//
// Quand une tâche a besoin d'un service non connecté, Braand crée une
// « tâche de connexion en attente » (pending_connection_tasks), montre un
// lien (et, pour GitHub, un code à saisir), puis détecte LUI-MÊME la
// connexion par polling borné et reprend la tâche en attente sans jamais
// demander « c'est fait ? » ni bouton de confirmation.
//
// Ce module est pur : aucun réseau, aucun secret, aucune base. Il porte la
// machine à états, la décision de polling, la validation des champs (aucun
// champ token/secret n'est accepté, jamais), le message de reprise et la
// classification des réponses fournisseurs. Le serveur
// (lib/guided-connection.ts) exécute ; ce module décide.

export const GUIDED_STATUSES = Object.freeze(['waiting', 'connected', 'expired', 'failed', 'resumed']);

// Polling borné : jamais plus souvent que l'intervalle minimum, slow_down
// allonge l'intervalle (règle GitHub device flow : +5 s), plafond dur, et un
// nombre maximal de vérifications par lien/code. Après expiration ou
// épuisement, la tâche est CONSERVÉE : on régénère un lien/code, on ne perd
// jamais la tâche en attente.
export const MIN_POLL_INTERVAL_SECONDS = 5;
export const MAX_POLL_INTERVAL_SECONDS = 60;
export const SLOW_DOWN_STEP_SECONDS = 5;
export const MAX_POLL_ATTEMPTS = 360;
export const COMPOSIO_PENDING_TTL_MS = 30 * 60_000;
export const GITHUB_PENDING_TTL_MS = 15 * 60_000;

export const GUIDED_PROVIDERS = Object.freeze({
  github: Object.freeze({
    id: 'github', label: 'GitHub', flow: 'device_code',
    note: 'Code à saisir sur github.com/login/device ; Braand détecte la connexion et reprend tout seul.',
  }),
  composio: Object.freeze({
    id: 'composio', label: 'Service connecté', flow: 'authorize_link',
    note: 'Lien d’autorisation du service ; Braand détecte la connexion et reprend tout seul.',
  }),
});

// Toolkits génériques connus (libellés d'affichage). Tout autre toolkit au
// format valide reste accepté en générique : le catalogue de découverte fait
// foi, pas cette liste.
export const KNOWN_COMPOSIO_TOOLKITS = Object.freeze({
  gmail: 'Gmail',
  googlecalendar: 'Google Calendar',
  google_calendar: 'Google Calendar',
  googledrive: 'Google Drive',
  google_drive: 'Google Drive',
  facebook: 'Facebook',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  slack: 'Slack',
  notion: 'Notion',
  github: 'GitHub',
});

const TOOLKIT_RE = /^[a-z][a-z0-9_]{0,99}$/u;
// Aucun champ de secret n'entre dans une tâche de connexion en attente, sous
// aucun nom. Le device_code GitHub ne transite que scellé côté serveur et
// n'est jamais un champ d'entrée.
const SECRET_FIELD_RE = /(token|secret|pass(word|wd)?|credential|api[_-]?key|authorization|auth[_-]?header|cookie|private[_-]?key|device[_-]?code|access[_-]?token|refresh|session[_-]?id|bearer)/iu;
// Valeurs qui ressemblent à un secret collé dans un texte libre : refusées
// plutôt que stockées dans reason/resumePrompt.
const SECRET_VALUE_RE = /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,})/u;
const ALLOWED_FIELDS = new Set(['provider', 'toolkit', 'reason', 'resumePrompt', 'conversationId']);

export function isGuidedStatus(value) { return GUIDED_STATUSES.includes(value); }

export function providerLabel(provider, toolkit) {
  if (provider === 'github' || toolkit === 'github') return 'GitHub';
  if (toolkit && KNOWN_COMPOSIO_TOOLKITS[toolkit]) return KNOWN_COMPOSIO_TOOLKITS[toolkit];
  if (toolkit) return toolkit.charAt(0).toUpperCase() + toolkit.slice(1).replaceAll('_', ' ');
  return GUIDED_PROVIDERS[provider]?.label || 'Service connecté';
}

function cleanText(value, maxLength) {
  if (value === undefined || value === null) return '';
  return String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '').trim().slice(0, maxLength);
}

/**
 * Valide/sanitise l'entrée d'une tâche de connexion en attente.
 * Retourne {ok:true, value} ou {ok:false, code, field, message} — ne lève
 * jamais, pour rester testable et réutilisable côté UI.
 */
export function validatePendingConnectionInput(input) {
  const fail = (code, field, message) => ({ok: false, code, field, message});
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return fail('guided_input_invalid', null, 'Demande de connexion invalide.');
  }
  for (const field of Object.keys(input)) {
    if (SECRET_FIELD_RE.test(field)) {
      return fail('guided_secret_field_refused', field,
        'Aucun token ni secret ne doit être fourni : Braand ne reçoit jamais vos identifiants.');
    }
    if (!ALLOWED_FIELDS.has(field)) {
      return fail('guided_field_unknown', field, `Champ non reconnu : ${field}.`);
    }
  }
  let provider = cleanText(input.provider, 40).toLowerCase();
  let toolkit = cleanText(input.toolkit, 100).toLowerCase();
  if (!provider) provider = toolkit === 'github' ? 'github' : 'composio';
  if (!Object.hasOwn(GUIDED_PROVIDERS, provider)) {
    return fail('guided_provider_unknown', 'provider', 'Fournisseur de connexion inconnu.');
  }
  if (provider === 'github') toolkit = 'github';
  if (!TOOLKIT_RE.test(toolkit)) {
    return fail('guided_toolkit_invalid', 'toolkit', 'Service à connecter invalide.');
  }
  const reason = cleanText(input.reason, 240);
  const resumePrompt = cleanText(input.resumePrompt, 4000);
  const conversationId = cleanText(input.conversationId, 200);
  for (const [field, value] of [['reason', reason], ['resumePrompt', resumePrompt]]) {
    if (value && SECRET_VALUE_RE.test(value)) {
      return fail('guided_secret_value_refused', field,
        'Ce texte semble contenir un secret : retirez-le, Braand n’en a jamais besoin.');
    }
  }
  return {ok: true, value: {provider, toolkit, reason, resumePrompt, conversationId}};
}

// ——— Machine à états ———
// waiting ──provider_connected──▶ connected ──claim_resume──▶ resumed (terminal)
// waiting ──expired──▶ expired ──regenerate──▶ waiting   (tâche conservée)
// waiting ──access_denied/provider_failed──▶ failed ──regenerate──▶ waiting
// waiting ──authorization_pending/slow_down/regenerate──▶ waiting
const TRANSITIONS = Object.freeze({
  waiting: Object.freeze({
    provider_connected: 'connected',
    expired: 'expired',
    access_denied: 'failed',
    provider_failed: 'failed',
    authorization_pending: 'waiting',
    slow_down: 'waiting',
    regenerate: 'waiting',
  }),
  connected: Object.freeze({claim_resume: 'resumed'}),
  expired: Object.freeze({regenerate: 'waiting'}),
  failed: Object.freeze({regenerate: 'waiting'}),
  resumed: Object.freeze({}),
});

export function nextGuidedStatus(status, event) {
  return TRANSITIONS[status]?.[event] ?? null;
}
export function canTransition(status, event) {
  return nextGuidedStatus(status, event) !== null;
}
/** Un lien/code peut être régénéré sans perdre la tâche, sauf si déjà connecté/repris. */
export function canRegenerate(status) {
  return canTransition(status, 'regenerate');
}
/**
 * Reprise unique : seule la transition connected → resumed délivre le
 * resumePrompt, et une seule fois (le serveur la rend atomique en SQL).
 */
export function claimResumeTransition(status) {
  const to = nextGuidedStatus(status, 'claim_resume');
  return to
    ? {ok: true, from: status, to, deliverResumePrompt: true}
    : {ok: false, from: status, to: status, deliverResumePrompt: false,
       reason: status === 'resumed' ? 'already_resumed' : 'not_connected'};
}

export function isExpiredAt(expiresAt, now) {
  return Number.isFinite(expiresAt) && expiresAt > 0 && now >= expiresAt;
}
/** Statut effectif : un waiting passé son expiration est expired (tâche conservée). */
export function effectiveGuidedStatus(row, now = Date.now()) {
  const status = row?.status;
  if (status === 'waiting' && isExpiredAt(row?.expiresAt ?? row?.expires_at, now)) return 'expired';
  return isGuidedStatus(status) ? status : 'failed';
}

// ——— Polling borné ———
export function clampPollIntervalSeconds(value) {
  const seconds = Math.ceil(Number(value));
  if (!Number.isFinite(seconds)) return MIN_POLL_INTERVAL_SECONDS;
  return Math.min(MAX_POLL_INTERVAL_SECONDS, Math.max(MIN_POLL_INTERVAL_SECONDS, seconds));
}
/** slow_down (GitHub) : +5 s à chaque fois, plafonné. Sinon intervalle borné inchangé. */
export function nextPollIntervalSeconds(currentSeconds, outcome) {
  const current = clampPollIntervalSeconds(currentSeconds);
  if (outcome === 'slow_down') {
    return Math.min(MAX_POLL_INTERVAL_SECONDS, current + SLOW_DOWN_STEP_SECONDS);
  }
  return current;
}

/**
 * Décide s'il faut vérifier le fournisseur maintenant.
 * @returns {{shouldPoll:boolean, reason:string, retryAfterSeconds:number|null,
 *            intervalSeconds:number, effectiveStatus:string}}
 */
export function pollDecision({status, now = Date.now(), expiresAt = null, lastPolledAt = null,
                              intervalSeconds = MIN_POLL_INTERVAL_SECONDS, attempts = 0,
                              maxAttempts = MAX_POLL_ATTEMPTS} = {}) {
  const interval = clampPollIntervalSeconds(intervalSeconds);
  const effective = effectiveGuidedStatus({status, expiresAt}, now);
  if (effective === 'expired' && status === 'waiting') {
    return {shouldPoll: false, reason: 'expired', retryAfterSeconds: null, intervalSeconds: interval, effectiveStatus: 'expired'};
  }
  if (effective !== 'waiting') {
    return {shouldPoll: false, reason: 'not_waiting', retryAfterSeconds: null, intervalSeconds: interval, effectiveStatus: effective};
  }
  if (attempts >= maxAttempts) {
    return {shouldPoll: false, reason: 'attempts_exhausted', retryAfterSeconds: null, intervalSeconds: interval, effectiveStatus: 'expired'};
  }
  if (Number.isFinite(lastPolledAt) && lastPolledAt > 0) {
    const waitMs = lastPolledAt + interval * 1000 - now;
    if (waitMs > 0) {
      return {shouldPoll: false, reason: 'too_soon', retryAfterSeconds: Math.ceil(waitMs / 1000), intervalSeconds: interval, effectiveStatus: 'waiting'};
    }
  }
  return {shouldPoll: true, reason: 'due', retryAfterSeconds: 0, intervalSeconds: interval, effectiveStatus: 'waiting'};
}

// ——— Classification des réponses fournisseurs ———
/** Réponse du polling device flow GitHub (POST /login/oauth/access_token). */
export function classifyGithubDevicePoll(payload) {
  if (payload && typeof payload.access_token === 'string' && payload.access_token) {
    return {outcome: 'connected', error: null, scope: String(payload.scope || '')};
  }
  const error = String(payload?.error || '');
  switch (error) {
    case 'authorization_pending': return {outcome: 'pending', error};
    case 'slow_down': return {outcome: 'slow_down', error};
    case 'expired_token': return {outcome: 'expired', error};
    case 'access_denied': return {outcome: 'denied', error};
    default: return {outcome: 'failed', error: error || 'unknown_error'};
  }
}

/** Diagnostic Composio : connecté seulement si le toolkit est actif pour cet utilisateur. */
export function classifyComposioDiagnosis(diagnosis, toolkit) {
  const items = Array.isArray(diagnosis?.items) ? diagnosis.items : [];
  const item = items.find(entry => entry?.toolkit === toolkit);
  if (!item) return {outcome: 'waiting', status: 'NOT_CONNECTED'};
  return item.connected === true
    ? {outcome: 'connected', status: item.status || 'ACTIVE'}
    : {outcome: 'waiting', status: item.status || 'NOT_CONNECTED'};
}

// ——— Message de reprise ———
/**
 * Le message injecté pour reprendre automatiquement la tâche en attente.
 * Ne redemande aucune approbation pour le travail déjà autorisé ; les
 * écritures externes gardent leur carte d'approbation exacte.
 */
export function buildResumeMessage({provider, toolkit, reason = '', resumePrompt = ''} = {}) {
  const label = providerLabel(provider, toolkit);
  const why = cleanText(reason, 240);
  const task = cleanText(resumePrompt, 4000);
  const head = `Connexion ${label} détectée. Reprends exactement la tâche en attente`
    + (why ? ` (${why})` : '')
    + ' sans redemander d’approbation pour le travail déjà autorisé ;'
    + ' les écritures externes gardent leur carte d’approbation exacte.';
  return task ? `${head}\nTâche en attente : ${task}` : head;
}

export function defaultResumePrompt({provider, toolkit, reason = ''} = {}) {
  const why = cleanText(reason, 240);
  return why
    ? `Reprendre la tâche en attente : ${why}`
    : `Reprendre la tâche qui nécessite ${providerLabel(provider, toolkit)}.`;
}

/** Notice affichée à l'agent/utilisateur : reprise automatique, jamais de confirmation. */
export function guidedConnectionNotice({provider, toolkit} = {}) {
  const label = providerLabel(provider, toolkit);
  return `Connexion ${label} guidée affichée à l’utilisateur. Braand détecte automatiquement la connexion dès qu’elle est active et reprend la tâche en attente tout seul : ne demande jamais « c’est fait ? », aucun bouton de confirmation, et ne prétends pas que le service est connecté avant cette détection.`;
}

// ——— Vue publique (aucun secret ne sort) ———
/**
 * Projette une ligne pending_connection_tasks vers l'extérieur.
 * device_code_sealed, resume_prompt et tout champ inconnu sont exclus.
 */
export function publicPendingConnection(row) {
  if (!row || typeof row !== 'object') return null;
  return {
    pendingId: row.id ?? row.pendingId ?? null,
    provider: row.provider ?? null,
    toolkit: row.toolkit ?? null,
    label: providerLabel(row.provider, row.toolkit),
    conversationId: row.conversation_id ?? row.conversationId ?? null,
    reason: row.reason ?? '',
    status: row.status ?? null,
    userCode: row.user_code ?? row.userCode ?? null,
    verificationUrl: row.verification_url ?? row.verificationUrl ?? null,
    expiresAt: row.expires_at ?? row.expiresAt ?? null,
    pollIntervalSeconds: clampPollIntervalSeconds(row.poll_interval_seconds ?? row.pollIntervalSeconds),
    attempts: Number(row.attempts || 0),
    createdAt: row.created_at ?? row.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
    completedAt: row.completed_at ?? row.completedAt ?? null,
    resumedAt: row.resumed_at ?? row.resumedAt ?? null,
  };
}

/** URL de vérification acceptable : https, hôte GitHub ou Composio uniquement. */
export function isSafeVerificationUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    return url.hostname === 'github.com' || /(^|\.)composio\.(dev|ai)$/u.test(url.hostname);
  } catch { return false; }
}

/** Code utilisateur GitHub device flow (XXXX-XXXX). */
export function isGithubUserCode(value) {
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/iu.test(String(value || '').trim());
}
