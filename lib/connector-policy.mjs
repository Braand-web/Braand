// Lot 6 — connector policy (B-36/B-43 preparation, flags OFF by default).
//
// Pure module: no network, no secret, safe to import from the settings UI.
// Braand's own allowlist is the authority for silent reads. A provider
// `readOnlyHint` tag alone never proves a tool is read-only (B-36): in
// shadow mode (flag OFF, current behaviour) such a call still runs but is
// journaled as "would require approval"; in enforced mode
// (COMPOSIO_ALLOWLIST_ENFORCED=true) only a Braand-verified read tool with
// no external destination runs silently, everything else goes through the
// exact-arguments approval card.
//
// `readTools` starts empty on purpose for every priority connector: an
// entry may only be added after shadow journaling + a real staging read
// prove the exact tool slug is read-only for the granted scopes. Adding a
// guessed slug here would re-create the B-36 hole. Write tools are never
// allowlisted: writes always require approval, whatever the tags say.
//
// Scopes below are the documented minimal targets for the provider
// reviews, NOT scopes Braand currently holds. Read scopes are requested
// first; write scopes are a separate, later review and are never bundled
// into the read-only phase.

/**
 * @typedef {Readonly<{
 *   id: string, toolkit: string, label: string, provider: string,
 *   reviewKind: string, reviewLabel: string,
 *   readScopes: readonly string[], writeScopes: readonly string[],
 *   readTools: readonly string[],
 *   defaultAccess: 'read', writeAccess: 'approval',
 * }>} ConnectorPolicyEntry
 */

/** @type {readonly ConnectorPolicyEntry[]} */
export const CONNECTOR_CATALOG = Object.freeze([
  Object.freeze({
    id: 'facebook',
    toolkit: 'facebook',
    label: 'Facebook (Page)',
    provider: 'meta',
    reviewKind: 'meta_app_review',
    reviewLabel: 'Revue Meta (App Review) requise',
    // Page discovery + engagement reads only. No profile/personal scopes.
    readScopes: Object.freeze(['pages_show_list', 'pages_read_engagement']),
    writeScopes: Object.freeze(['pages_manage_posts', 'pages_manage_engagement']),
    readTools: Object.freeze([]),
    defaultAccess: 'read',
    writeAccess: 'approval',
  }),
  Object.freeze({
    id: 'instagram',
    toolkit: 'instagram',
    label: 'Instagram',
    provider: 'meta',
    reviewKind: 'meta_app_review',
    reviewLabel: 'Revue Meta (App Review) requise',
    readScopes: Object.freeze(['instagram_basic', 'pages_show_list']),
    writeScopes: Object.freeze(['instagram_content_publish', 'instagram_manage_comments']),
    readTools: Object.freeze([]),
    defaultAccess: 'read',
    writeAccess: 'approval',
  }),
  Object.freeze({
    id: 'whatsapp',
    toolkit: 'whatsapp',
    label: 'WhatsApp Business',
    provider: 'meta',
    reviewKind: 'whatsapp_business_verification',
    reviewLabel: 'Vérification WhatsApp Business requise',
    // WhatsApp has no pure read-only scope: management covers templates and
    // phone-number reads, messaging is a write and stays approval-gated
    // (approved template + 24 h window rules apply provider-side).
    readScopes: Object.freeze(['whatsapp_business_management']),
    writeScopes: Object.freeze(['whatsapp_business_messaging']),
    readTools: Object.freeze([]),
    defaultAccess: 'read',
    writeAccess: 'approval',
  }),
  Object.freeze({
    id: 'gmail',
    toolkit: 'gmail',
    label: 'Gmail',
    provider: 'google',
    reviewKind: 'google_oauth_verification',
    reviewLabel: 'Vérification OAuth Google requise (scope restreint)',
    // gmail.readonly is a Google *restricted* scope: verification plus a
    // security assessment are required before public use. Send/modify are
    // separate scopes, requested only in a later write phase.
    readScopes: Object.freeze(['https://www.googleapis.com/auth/gmail.readonly']),
    writeScopes: Object.freeze([
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.modify',
    ]),
    readTools: Object.freeze([]),
    defaultAccess: 'read',
    writeAccess: 'approval',
  }),
  Object.freeze({
    id: 'google_calendar',
    toolkit: 'googlecalendar',
    label: 'Google Agenda',
    provider: 'google',
    reviewKind: 'google_oauth_verification',
    reviewLabel: 'Vérification OAuth Google requise',
    readScopes: Object.freeze(['https://www.googleapis.com/auth/calendar.readonly']),
    writeScopes: Object.freeze(['https://www.googleapis.com/auth/calendar.events']),
    readTools: Object.freeze([]),
    defaultAccess: 'read',
    writeAccess: 'approval',
  }),
]);

const BY_TOOLKIT = new Map(CONNECTOR_CATALOG.map((entry) => [entry.toolkit, entry]));

/** @param {unknown} toolkit */
export function connectorForToolkit(toolkit) {
  return typeof toolkit === 'string' ? BY_TOOLKIT.get(toolkit) ?? null : null;
}

/** Only the exact string 'true' enables enforcement; anything else is shadow. */
export function allowlistEnforced(value) {
  return value === 'true';
}

/** Braand-verified silent-read tools for a toolkit (empty until proven). */
export function verifiedReadTools(toolkit) {
  return connectorForToolkit(toolkit)?.readTools ?? Object.freeze([]);
}

export function isVerifiedReadTool(toolkit, toolSlug) {
  return typeof toolSlug === 'string' && verifiedReadTools(toolkit).includes(toolSlug);
}

const DESTINATION_KEY = /(^|_)(to|cc|bcc|recipient|recipients|destination|webhook|callback|url|email|phone|number)($|_)/iu;

/**
 * An argument pointing outside (URL, e-mail address, or a destination-shaped
 * field) turns even a verified read into an approval: reads must not become
 * an exfiltration or contact channel. Conservative by design.
 */
export function hasExternalDestination(args) {
  let text;
  try {
    text = JSON.stringify(args ?? {});
  } catch {
    return true;
  }
  if (typeof text !== 'string') return true;
  if (/https?:\/\//iu.test(text) || /[^\s"@]+@[^\s"@]+\.[^\s"@]+/u.test(text)) return true;
  const seen = new Set();
  const walk = (value, depth) => {
    if (depth > 20 || value === null || typeof value !== 'object') return false;
    if (seen.has(value)) return true;
    seen.add(value);
    for (const [key, child] of Object.entries(value)) {
      if (DESTINATION_KEY.test(key) && typeof child === 'string' && child.trim()) return true;
      if (walk(child, depth + 1)) return true;
    }
    seen.delete(value);
    return false;
  };
  return walk(args ?? {}, 0);
}

const READ_ONLY_TAGS = new Set(['readOnlyHint', 'idempotentHint']);

/** Provider metadata hint only; never sufficient on its own under enforcement. */
export function hasReadOnlyHint(tags) {
  return Array.isArray(tags) && tags.includes('readOnlyHint')
    && tags.every((tag) => typeof tag === 'string' && READ_ONLY_TAGS.has(tag));
}

/**
 * Classify one connector call.
 * @returns {{decision:'allow_read'|'approval'|'deny', reason:string,
 *   verifiedRead:boolean, wouldRequireApproval:boolean, enforced:boolean}}
 * - deny: generic browser tools must use Braand's browser boundary.
 * - allow_read: silent execution is permitted.
 * - approval: exact-arguments approval card required (every write, every
 *   unverified tool under enforcement, every external destination).
 * In shadow mode an unverified readOnlyHint call returns allow_read with
 * wouldRequireApproval=true so the caller can journal it before the flag
 * is ever turned on.
 */
export function classifyConnectorCall(input = {}) {
  return classifyWithAllowlist(input, verifiedReadTools(input.toolkit));
}

/** Same classification against an explicit verified-read list (test seam). */
export function classifyWithAllowlist({toolkit, toolSlug, args, tags, enforced} = {}, readTools = []) {
  const isEnforced = enforced === true;
  if (['browser_tool', 'browserbase_tool', 'anchor_browser'].includes(toolkit)
    || (typeof toolSlug === 'string' && /^(?:BROWSER_TOOL|BROWSERBASE_TOOL|ANCHOR_BROWSER)_/u.test(toolSlug))) {
    return {decision: 'deny', reason: 'generic_browser_tool', verifiedRead: false, wouldRequireApproval: true, enforced: isEnforced};
  }
  const verifiedRead = Array.isArray(readTools) && readTools.includes(toolSlug);
  const hintedRead = hasReadOnlyHint(tags);
  const external = hasExternalDestination(args);
  if (verifiedRead && hintedRead && !external) {
    return {decision: 'allow_read', reason: 'verified_read_allowlist', verifiedRead: true, wouldRequireApproval: false, enforced: isEnforced};
  }
  if (!isEnforced && hintedRead && !verifiedRead) {
    // Shadow: preserve today's behaviour, but make the gap journalable.
    // An external destination is journaled too; enforcement will gate it.
    return {decision: 'allow_read', reason: external ? 'shadow_read_external_destination' : 'shadow_read_unverified', verifiedRead: false, wouldRequireApproval: true, enforced: false};
  }
  const reason = external && (verifiedRead || hintedRead)
    ? 'external_destination'
    : verifiedRead && !hintedRead
      ? 'verified_tool_metadata_changed'
      : hintedRead
        ? 'read_not_allowlisted'
        : 'write_or_unknown';
  return {decision: 'approval', reason, verifiedRead, wouldRequireApproval: true, enforced: isEnforced};
}

/**
 * Honest settings state for a priority connector. Never claims a Braand
 * validated access that does not exist: until the provider review and the
 * allowlist validation are done, a non-connected connector reads
 * "Non connecté — revue requise", and a catalogue connection is labelled
 * as such (it does not prove the minimal scopes above were granted).
 * @param {ConnectorPolicyEntry} entry
 * @param {{configured?: boolean|null, connected?: boolean, status?: string}} [observed]
 */
export function connectorHonestState(entry, observed = {}) {
  const status = typeof observed.status === 'string' ? observed.status.toLowerCase() : '';
  if (observed.configured === false) {
    return {state: 'not_configured', label: 'Non connecté — service non activé', canConnectHere: false};
  }
  if (['expired', 'inactive', 'failed', 'revoked', 'invalid', 'disconnected'].includes(status)) {
    return {state: 'needs_reauth', label: 'À reconnecter — revue des accès requise', canConnectHere: false};
  }
  if (observed.connected) {
    return {state: 'connected_unvalidated', label: 'Connecté via le catalogue — accès Braand à valider', canConnectHere: false};
  }
  if (['pending', 'initiated', 'initializing'].includes(status)) {
    return {state: 'pending', label: 'Connexion en attente — revue requise', canConnectHere: false};
  }
  return {state: 'review_required', label: 'Non connecté — revue requise', canConnectHere: false};
}
