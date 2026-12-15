// Two-brain routing policy (Rapide / Puissant) as pure decisions, shared by
// the metering choke point and its tests. The journal built from these
// decisions contains no user content, prompt, or credential: only the brain,
// the rule that fired, token estimates and credit amounts.
export const ESCALATION_APPROVAL_CREDITS = 25;
export const ESCALATION_APPROVAL_TTL_MS = 30 * 60_000;

/** Which brain a routed model key belongs to, for the journal. */
export function brainOf(modelKey) {
  if (modelKey === 'rapide') return 'rapide';
  if (modelKey === 'puissant') return 'puissant';
  return 'autre';
}

/**
 * The rule that produced this selection, from server-owned routing inputs
 * only (policy, task, tier, escalation reason). Never from user text.
 */
export function routingRule({policy, task, tier, escalation, modelKey} = {}) {
  if (modelKey) return 'modele_serveur';
  if (escalation) return 'escalade_' + escalation.reason;
  if (policy === 'two-brains') {
    if (task === 'video_motion') return 'video_motion';
    return tier === 'advanced' ? 'capacite_avancee' : 'defaut_rapide';
  }
  if (policy === 'adaptive') return tier ? 'capacite_' + tier : 'tache_adaptative';
  return 'tache';
}

/**
 * An escalation to Puissant whose estimated ceiling exceeds the threshold
 * needs the user's exact approval card before the provider call. The
 * estimate is the same credit ceiling metering reserves (input estimate
 * with margin + requested output), expressed in credits (100 units each).
 */
export function escalationNeedsApproval({policy, modelKey, estimatedUnits, thresholdCredits = ESCALATION_APPROVAL_CREDITS} = {}) {
  if (policy !== 'two-brains' || modelKey !== 'puissant') return false;
  if (!Number.isFinite(estimatedUnits) || estimatedUnits < 0) return true; // unknown estimate: ask
  return estimatedUnits > thresholdCredits * 100;
}

const SAFE_TEXT = /^[a-z0-9_.-]{1,64}$/i;
function safeText(value, fallback = null) {
  return typeof value === 'string' && SAFE_TEXT.test(value) ? value : fallback;
}
function safeInt(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/**
 * Sanitize a journal entry to an allowlist of non-sensitive fields. Anything
 * else (content, prompts, keys, URLs) is dropped, never stored.
 */
export function routingJournalEntry(input = {}) {
  return {
    brain: ['rapide', 'puissant', 'autre'].includes(input.brain) ? input.brain : 'autre',
    modelKey: safeText(input.modelKey),
    task: safeText(input.task),
    tier: safeText(input.tier),
    rule: safeText(input.rule, 'inconnue'),
    escalationReason: safeText(input.escalationReason),
    inputEstimate: safeInt(input.inputEstimate),
    estimatedUnits: safeInt(input.estimatedUnits),
    approvalRequired: input.approvalRequired === true,
  };
}
