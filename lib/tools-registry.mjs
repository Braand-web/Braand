// Lot 7 — gouvernance des outils créés (skills, connecteurs API/MCP,
// workflows/scripts, widgets). Logique pure, testable hors runtime :
// machine à états, permissions, scan de secrets, validation des définitions,
// quotas par plan. Le runtime (lib/tools-runtime.ts) impose ces règles ;
// un outil créé ne peut contourner ni approbations, ni coffre, ni quotas,
// ni metering. Flag TOOLS_REGISTRY_ENABLED OFF par défaut côté runtime.

export const TOOL_KINDS = Object.freeze(['skill', 'connector', 'workflow', 'widget']);
export const TOOL_SCOPES = Object.freeze(['personal', 'workspace']);
export const TOOL_STATES = Object.freeze(['draft', 'testing', 'active', 'disabled', 'revoked']);
// Permissions déclarées, imposées par la plateforme, jamais par l'outil.
export const TOOL_PERMISSIONS = Object.freeze(['read', 'write', 'external', 'spend']);
export const TOOL_PERMISSION_LABELS = Object.freeze({
  read: 'Lire vos données Braand',
  write: 'Écrire dans votre espace Braand',
  external: 'Contacter un service externe',
  spend: 'Dépenser des crédits',
});

// Quotas §9.2 alignés catalogue des plans. Entreprise : plafond explicite
// élevé plutôt qu'« illimité » non gouverné ; le budget crédits borne les runs.
export const TOOL_PLAN_QUOTAS = Object.freeze({
  free: Object.freeze({activeTools: 2, runsPerDay: 5}),
  essential: Object.freeze({activeTools: 5, runsPerDay: 20}),
  pro: Object.freeze({activeTools: 25, runsPerDay: 200}),
  business: Object.freeze({activeTools: 100, runsPerDay: 1000}),
  enterprise: Object.freeze({activeTools: 500, runsPerDay: 10000}),
});
export const toolQuotaForPlan = (plan) => TOOL_PLAN_QUOTAS[plan] || TOOL_PLAN_QUOTAS.free;

// Transitions autorisées. Activation uniquement depuis `testing` avec un
// test sandbox réussi et une approbation explicite (vérifiés par le runtime).
// `revoked` est terminal : un outil révoqué ne revient jamais, on en crée un
// nouveau. Un import repart toujours en `draft`.
export const TOOL_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['testing', 'revoked']),
  testing: Object.freeze(['draft', 'active', 'revoked']),
  active: Object.freeze(['disabled', 'revoked']),
  disabled: Object.freeze(['testing', 'revoked']),
  revoked: Object.freeze([]),
});
export const canTransitionTool = (from, to) =>
  Object.hasOwn(TOOL_TRANSITIONS, from) && TOOL_TRANSITIONS[from].includes(to);

export function validateToolPermissions(permissions) {
  if (!Array.isArray(permissions) || !permissions.length) return {ok: false, reason: 'permissions_required'};
  const unique = [...new Set(permissions)];
  if (unique.some((permission) => !TOOL_PERMISSIONS.includes(permission))) return {ok: false, reason: 'permission_unknown'};
  // Toute écriture suppose la lecture de ce qu'on modifie ; la dépense
  // suppose un contact externe ou une écriture facturée, jamais seule.
  if (unique.includes('write') && !unique.includes('read')) return {ok: false, reason: 'write_requires_read'};
  if (unique.includes('spend') && unique.length === 1) return {ok: false, reason: 'spend_alone'};
  return {ok: true, permissions: unique};
}

/** Un run ne peut exercer que les permissions déclarées et approuvées. */
export function authorizeToolRun(tool, requested) {
  if (!tool || tool.state !== 'active') return {ok: false, reason: 'tool_not_active'};
  const declared = new Set(tool.permissions || []);
  const asked = Array.isArray(requested) && requested.length ? requested : ['read'];
  const denied = asked.filter((permission) => !declared.has(permission));
  if (denied.length) return {ok: false, reason: 'permission_not_declared', denied};
  return {ok: true, permissions: asked};
}

// Scan statique avant test/activation : aucun secret en clair dans une
// définition. Les clés de connecteurs vivent dans le coffre, référencées
// par `vault_ref`, jamais dans le code, le prompt ou les logs.
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{16,}/, /ghp_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/,
  /AKIA[0-9A-Z]{16}/, /xox[baprs]-[A-Za-z0-9-]{10,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bBearer\s+[A-Za-z0-9._-]{20,}/, /\b(?:api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}['"]/i,
];
export function scanToolDefinition(definition) {
  const text = typeof definition === 'string' ? definition : JSON.stringify(definition ?? '');
  const findings = [];
  if (SECRET_PATTERNS.some((pattern) => pattern.test(text))) findings.push('secret_in_definition');
  if (/\b(?:rm\s+-rf|mkfs|shutdown|reboot)\b/.test(text)) findings.push('dangerous_command');
  return {ok: !findings.length, findings};
}

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Validation par type. Retourne {ok, errors[]}. Une définition invalide ou
 * contenant un secret ne quitte jamais l'état draft.
 */
export function validateToolDefinition(kind, definition) {
  const errors = [];
  if (!TOOL_KINDS.includes(kind)) return {ok: false, errors: ['kind_unknown']};
  if (!isRecord(definition)) return {ok: false, errors: ['definition_required']};
  const scan = scanToolDefinition(definition);
  errors.push(...scan.findings);
  if (kind === 'skill') {
    if (typeof definition.markdown !== 'string' || definition.markdown.trim().length < 40) errors.push('skill_markdown_too_short');
    if (typeof definition.trigger !== 'string' || !definition.trigger.trim()) errors.push('skill_trigger_required');
  } else if (kind === 'connector') {
    // API REST ou MCP : allowlist d'endpoints HTTPS et de méthodes, lecture
    // d'abord. Aucune URL interne, aucun identifiant dans l'URL.
    if (!['rest', 'mcp'].includes(definition.protocol)) errors.push('connector_protocol_invalid');
    const endpoints = Array.isArray(definition.endpoints) ? definition.endpoints : [];
    if (!endpoints.length || endpoints.length > 20) errors.push('connector_endpoints_required');
    for (const endpoint of endpoints) {
      let url;
      try { url = new URL(endpoint?.url); } catch { errors.push('connector_endpoint_url_invalid'); continue; }
      if (url.protocol !== 'https:' || url.username || url.password) errors.push('connector_endpoint_not_https');
      if (/^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\])/.test(url.hostname)) errors.push('connector_endpoint_internal');
      const methods = Array.isArray(endpoint?.methods) ? endpoint.methods : [];
      if (!methods.length || methods.some((method) => !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method))) errors.push('connector_methods_invalid');
    }
    if (definition.vaultRef !== undefined && (typeof definition.vaultRef !== 'string' || !/^[A-Za-z0-9_-]{3,80}$/.test(definition.vaultRef))) errors.push('connector_vault_ref_invalid');
  } else if (kind === 'workflow') {
    const steps = Array.isArray(definition.steps) ? definition.steps : [];
    if (!steps.length || steps.length > 20) errors.push('workflow_steps_required');
    if (steps.some((step) => !isRecord(step) || typeof step.title !== 'string' || !step.title.trim())) errors.push('workflow_step_title_required');
    if (definition.maxCreditsPerRun !== undefined && (!Number.isSafeInteger(definition.maxCreditsPerRun) || definition.maxCreditsPerRun <= 0 || definition.maxCreditsPerRun > 1000)) errors.push('workflow_credit_cap_invalid');
  } else if (kind === 'widget') {
    if (typeof definition.html !== 'string' || !definition.html.trim()) errors.push('widget_html_required');
    if (typeof definition.html === 'string' && definition.html.length > 256 * 1024) errors.push('widget_html_too_large');
    // Un widget s'affiche isolé : aucun script externe, aucun formulaire sortant.
    if (typeof definition.html === 'string' && /<script[^>]+src\s*=\s*['"]https?:/i.test(definition.html)) errors.push('widget_external_script');
  }
  return {ok: !errors.length, errors: [...new Set(errors)]};
}

/** Permissions minimales qu'une définition exige de fait. */
export function requiredPermissions(kind, definition) {
  const required = new Set(['read']);
  if (kind === 'connector') {
    required.add('external');
    const writes = (definition?.endpoints || []).some((endpoint) =>
      (endpoint?.methods || []).some((method) => method !== 'GET'));
    if (writes) required.add('write');
  }
  if (kind === 'workflow' && Number(definition?.maxCreditsPerRun) > 0) required.add('spend');
  return [...required];
}

export function checkDeclaredPermissions(kind, definition, declared) {
  const missing = requiredPermissions(kind, definition).filter((permission) => !(declared || []).includes(permission));
  return missing.length ? {ok: false, reason: 'permissions_underdeclared', missing} : {ok: true};
}

export const toolSlug = (value) => String(value || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
