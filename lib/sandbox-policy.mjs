// Shared sandbox policy (B-07/B-08 hardening): egress allowlist, compute
// metering math, per-plan quotas and command journal redaction. Pure module,
// imported by the main Worker, the sandbox Worker handler and the
// in-container code-mode guardrails so the same rules decide everywhere.
//
// Honest limit: command-string egress checks are defence in depth, not a
// network firewall. A process can still encode a destination or resolve DNS
// itself while container internet is on. The real boundary stays: internet
// OFF by default, and an egress proxy/firewall in front of the container
// before any broad activation (see docs in the implementation journal).

// Registries + GitHub only (audit B-07 recommendation). Exact hosts; a host
// also matches when it is a subdomain of a listed host.
export const SANDBOX_EGRESS_ALLOWLIST = Object.freeze([
  'github.com', 'api.github.com', 'codeload.github.com', 'objects.githubusercontent.com',
  'registry.npmjs.org', 'registry.yarnpkg.com',
  'pypi.org', 'files.pythonhosted.org',
]);
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);
const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** Extra operator-configured hosts (comma/space separated), validated. */
export function parseEgressHosts(value) {
  if (typeof value !== 'string' || !value.trim()) return [];
  return value.split(/[\s,]+/).map(h => h.trim().toLowerCase()).filter(h => HOST_RE.test(h)).slice(0, 50);
}

export function egressHostAllowed(host, extraHosts = []) {
  if (typeof host !== 'string' || !host) return false;
  const h = host.toLowerCase().replace(/\.$/, '');
  if (LOOPBACK.has(h)) return true;
  return [...SANDBOX_EGRESS_ALLOWLIST, ...extraHosts].some(allowed => h === allowed || h.endsWith('.' + allowed));
}

/** First non-allowlisted host referenced by a URL in the text, or null. */
export function urlEgressViolation(text, extraHosts = []) {
  const urls = String(text || '').matchAll(/\b(?:https?|ftp|ssh|git):\/\/([^\s/'"<>@]+@)?([A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\])(?::\d+)?/g);
  for (const match of urls) {
    const host = match[2].replace(/^\[|\]$/g, '');
    if (!egressHostAllowed(host, extraHosts)) return host.toLowerCase();
  }
  const scpLike = String(text || '').matchAll(/\b[\w.-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,}):/g);
  for (const match of scpLike) if (!egressHostAllowed(match[1], extraHosts)) return match[1].toLowerCase();
  return null;
}

const NETWORK_TOOLS = /\b(curl|wget)\b/;
const FORBIDDEN_NETWORK = /\b(nc|netcat|ncat|socat|ssh|scp|sftp|rsync|ftp|telnet)\b|\/dev\/(tcp|udp)\//;

/**
 * Decide whether a shell command may run under the egress allowlist.
 * Returns null when allowed, or {host, reason} when refused. Package
 * managers (npm/pip/…) name no URL: their registries are allowlisted above
 * and the container network stays the operator's switch.
 */
export function commandEgressViolation(command, extraHosts = []) {
  const text = String(command || '');
  const host = urlEgressViolation(text, extraHosts);
  if (host) return {host, reason: 'Sortie réseau refusée : ' + host + ' n’est pas dans la liste autorisée (registres de paquets et GitHub).'};
  if (FORBIDDEN_NETWORK.test(text)) return {host: null, reason: 'Outil réseau refusé dans le bac à sable (ssh/nc/rsync/…).'};
  if (NETWORK_TOOLS.test(text) && !/\bhttps?:\/\//.test(text) && !/127\.0\.0\.1|localhost/.test(text)) {
    return {host: null, reason: 'curl/wget sans URL autorisée explicite refusé dans le bac à sable.'};
  }
  return null;
}

/** WebFetch-style single URL check for the code-mode guardrails. */
export function fetchEgressViolation(url, extraHosts = []) {
  let parsed;
  try { parsed = new URL(String(url || '')); } catch { return {host: null, reason: 'URL invalide.'}; }
  if (!['http:', 'https:'].includes(parsed.protocol)) return {host: parsed.hostname || null, reason: 'Protocole réseau refusé.'};
  if (!egressHostAllowed(parsed.hostname, extraHosts)) return {host: parsed.hostname, reason: 'Sortie réseau refusée : ' + parsed.hostname + ' n’est pas dans la liste autorisée.'};
  return null;
}

// ——— Compute metering ———
// 1 credit = 100 units. Default 5 units/minute (0.05 credit/min) is a
// placeholder to calibrate against the real Cloudflare Containers invoice
// before activation; CODE_SANDBOX_UNITS_PER_MINUTE overrides it.
export const SANDBOX_UNITS_PER_MINUTE_DEFAULT = 5;
export function sandboxUnitsPerMinute(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 1 && n <= 100 ? n : SANDBOX_UNITS_PER_MINUTE_DEFAULT;
}
/** Ceiling units reserved before an exec of `timeoutSeconds`. */
export function sandboxCeilingUnits(timeoutSeconds, unitsPerMinute = SANDBOX_UNITS_PER_MINUTE_DEFAULT) {
  const seconds = Math.max(1, Math.min(3600, Math.ceil(Number(timeoutSeconds) || 0)));
  return Math.max(1, Math.ceil(seconds / 60) * unitsPerMinute);
}
/** Actual units for a finished exec, never above its ceiling. */
export function sandboxActualUnits(durationMs, ceilingUnits, unitsPerMinute = SANDBOX_UNITS_PER_MINUTE_DEFAULT) {
  const seconds = Math.max(1, Math.ceil((Number(durationMs) || 0) / 1000));
  return Math.min(ceilingUnits, Math.max(1, Math.ceil(seconds / 60) * unitsPerMinute));
}

// ——— Per-plan quotas (minutes of compute per billing period + per-run caps) ———
export const SANDBOX_PLAN_QUOTAS = Object.freeze({
  free: Object.freeze({minutesPerPeriod: 30, callsPerRun: 30, commandSecondsPerRun: 450}),
  essential: Object.freeze({minutesPerPeriod: 120, callsPerRun: 60, commandSecondsPerRun: 900}),
  pro: Object.freeze({minutesPerPeriod: 600, callsPerRun: 60, commandSecondsPerRun: 900}),
  business: Object.freeze({minutesPerPeriod: 2000, callsPerRun: 90, commandSecondsPerRun: 1800}),
  enterprise: Object.freeze({minutesPerPeriod: 10000, callsPerRun: 120, commandSecondsPerRun: 3600}),
});
export function sandboxPlanQuota(plan) {
  return SANDBOX_PLAN_QUOTAS[plan] || SANDBOX_PLAN_QUOTAS.free;
}

// ——— Command journal ———
const SECRET_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9_]{8,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{8,}\b/g,
  /\bsk-[A-Za-z0-9_-]{8,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{8,}/gi,
  /([a-z][a-z0-9+.-]*:\/\/)[^/@\s'"]+@/gi,
  /\b([A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|AUTH)[A-Z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g,
];
/** Redacted, bounded one-line summary of a command for the audit journal. */
export function sandboxCommandSummary(command, limit = 200) {
  let text = String(command || '').replace(/\s+/g, ' ').trim();
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, (match, group) => (group && match.startsWith(group) ? group + '[masqué]' : '[masqué]'));
  }
  return text.slice(0, limit);
}

/** True when a code-mode file path stays inside /workspace. */
export function confinedWorkspacePath(value) {
  if (typeof value !== 'string' || !value || value.length > 1024 || value.includes('\0')) return false;
  const parts = [];
  for (const part of (value.startsWith('/') ? value : '/workspace/' + value).split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') { if (!parts.length) return false; parts.pop(); continue; }
    parts.push(part);
  }
  const resolved = '/' + parts.join('/');
  return resolved === '/workspace' || resolved.startsWith('/workspace/');
}
