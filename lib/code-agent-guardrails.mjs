// Shared guardrails for the Braand code mode. Imported both by the main Worker
// (TypeScript) and by the in-container agent runner, so the same rules decide
// everywhere. Pure module: no I/O. Defence in depth (B-08): the real boundary
// is the non-root container, egress allowlist and the budget proxy — a shell
// denylist alone is bypassable and is never presented as containment.
import {commandEgressViolation, confinedWorkspacePath, fetchEgressViolation} from './sandbox-policy.mjs';
// Tools the agent may call without asking: strictly read-only or bookkeeping.
export const CODE_AGENT_SAFE_TOOLS = Object.freeze([
  'Read', 'Glob', 'Grep', 'TaskCreate', 'TaskGet', 'TaskUpdate', 'TaskList', 'ToolSearch',
]);
// The complete tool surface of the code mode (spec of 2026-12-13).
export const CODE_AGENT_TOOLS = Object.freeze([
  ...CODE_AGENT_SAFE_TOOLS, 'Write', 'Edit', 'NotebookEdit', 'Bash', 'WebSearch', 'WebFetch',
  'Agent', 'Skill',
]);
// Shell fragments that destroy work, rewrite history, reach outside or hand the
// machine to remote code. Matched against the exact command string.
const FORBIDDEN = [
  { pattern: /rm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)+|rm\s+-rf?\b/i, reason: 'Suppression récursive ou forcée interdite.' },
  { pattern: /git\s+push\b.*(--force|--delete)|git\s+push\s+-f\b/i, reason: 'git push forcé ou suppression de branche interdit.' },
  { pattern: /\bgit\s+push\b/, reason: 'git push demande une validation humaine.' },
  { pattern: /git\s+(reset\s+--hard|clean\s+-[a-zA-Z]*f|rebase|filter-branch|checkout\s+--\s+\.)/i, reason: 'Réécriture ou écrasement de l\'historique interdit.' },
  { pattern: /\bsudo\b|\bsu\s\b/, reason: 'Élévation de privilèges interdite.' },
  { pattern: /\b(mkfs|dd\s+if=|shutdown|reboot|halt)\b/, reason: 'Commande destructrice du système interdite.' },
  { pattern: /\bchmod\s+(-R\s+)?777\b/, reason: 'Permissions ouvertes sur toute la machine interdites.' },
  { pattern: /:\(\)\s*\{\s*:\|:&\s*\}\s*;:/, reason: 'Fork bomb interdite.' },
  { pattern: /\bcurl\b[^|]*\|\s*(ba)?sh\b|\bwget\b[^|]*\|\s*(ba)?sh\b/i, reason: 'Exécution de code téléchargé interdite.' },
  { pattern: /\b(npm|npx|pip|yarn|pnpm)\s+(publish|login|adduser)\b/i, reason: 'Publication ou connexion à un registre interdite.' },
  { pattern: /\b(drop|truncate)\s+(table|database)\b/i, reason: 'Migration ou suppression de base interdite.' },
  // The session token lives in the runner environment: dumping it is refused.
  { pattern: /(^|[;&|]\s*)(env|printenv|export\s+-p|set)(\s|$|;|\|)/, reason: 'Lecture de l’environnement du processus interdite.' },
  { pattern: /\/proc\/(self|\d+)\/environ|ANTHROPIC_AUTH_TOKEN|CODE_AGENT_PROMPT/, reason: 'Lecture des secrets de session interdite.' },
  { pattern: /\bcat\s+[^|;&]*\.env(\.|\s|$|;)/, reason: 'Lecture des fichiers .env interdite.' },
];
// Tools that always need a human decision through the interface.
export const HUMAN_APPROVAL_TOOLS = Object.freeze(['WebSearch', 'WebFetch']);
// A journal entry is appended for every decided tool call.
export function journalEntry(name, input, decision, reason) {
  return { at: new Date().toISOString(), tool: name, decision, reason: reason || null,
    summary: summarizeInput(name, input) };
}
export function summarizeInput(name, input) {
  if (!input || typeof input !== 'object') return null;
  if (name === 'Bash') return String(input.command || '').slice(0, 200);
  if (name === 'Write' || name === 'Edit' || name === 'Read' || name === 'NotebookEdit') return String(input.file_path || input.path || '').slice(0, 200);
  if (name === 'WebFetch') return String(input.url || '').slice(0, 200);
  return null;
}
// The decision for one tool call: allow, deny (blocked before execution) or ask
// (routed to the human interface through canUseTool).
const FILE_TOOLS = ['Read', 'Write', 'Edit', 'NotebookEdit'];
export function preToolUseDecision(name, input) {
  if (!CODE_AGENT_TOOLS.includes(name)) return { decision: 'deny', reason: 'Outil hors du périmètre du mode code.' };
  if (name === 'Bash') {
    const command = input && typeof input === 'object' ? String(input.command || '') : '';
    for (const rule of FORBIDDEN) if (rule.pattern.test(command)) return { decision: 'deny', reason: rule.reason };
    const egress = commandEgressViolation(command);
    if (egress) return { decision: 'deny', reason: egress.reason };
    return { decision: 'allow' };
  }
  if (FILE_TOOLS.includes(name)) {
    const path = input && typeof input === 'object' ? String(input.file_path || input.path || input.notebook_path || '') : '';
    if (!confinedWorkspacePath(path)) return { decision: 'deny', reason: 'Chemin hors de /workspace refusé.' };
    if (/(^|\/)\.env(\.|$)/.test(path) && !path.endsWith('.env.example')) return { decision: 'deny', reason: 'Fichiers .env hors périmètre.' };
    return { decision: 'allow' };
  }
  if (name === 'WebFetch') {
    const egress = fetchEgressViolation(input && typeof input === 'object' ? input.url : '');
    if (egress) return { decision: 'deny', reason: egress.reason };
    return { decision: 'ask', reason: 'Accès réseau demandé : validation humaine.' };
  }
  if (HUMAN_APPROVAL_TOOLS.includes(name)) return { decision: 'ask', reason: 'Accès réseau demandé : validation humaine.' };
  return { decision: 'allow' };
}
