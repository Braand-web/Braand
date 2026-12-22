// Single source of truth for production feature flags (B-23) and their
// activation contract. Every flag here defaults OFF in
// scripts/cloudflare-config.mjs; production values live as Worker vars
// (keep_vars deploys never reset them). Activation is a deliberate,
// reversible act: scripts/activate-flags.mjs (workflow_dispatch
// activate-flags.yml) flips exactly the vars of one group and can flip
// them back (kill-switch). A flag joins an activatable group only with
// local proof: bounded behaviour, no unmetered spend, failure swallowed
// or fail-closed, and a test that exercises the ON path.
//
// Groups:
// - safe: deterministic / journal-only features, zero model spend.
// - push: needs the VAPID keypair the activation generates (no secret
//   from Franck); sender is lib/push-sender.mjs.
// - computer: persistent sandbox disk + command journal. Bounded R2
//   snapshots; stays OFF until a staging container proves restore.
// - sites-domain: custom domains for published sites. Claim + DNS proof
//   are coded; attaching the hostname to the Worker needs a Cloudflare
//   zone/custom-hostname permission the deploy token may not hold.
// Never activatable from here (documented, stays OFF/shadow):
// - COMPOSIO_ALLOWLIST_ENFORCED: allowlist is empty by design (B-36);
//   enforced today would approval-gate every read. Promote tools only
//   from connector_policy_events shadow evidence, then flip.
// - CODE_SANDBOX_ENABLED: already activated by activate-code-sandbox.yml
//   (container + binding + secrets), not a plain var flip.

export const FLAG_GROUPS = Object.freeze({
  safe: Object.freeze([
    Object.freeze({
      name: 'MEMORY_NIGHT_ENABLED', on: 'true', off: 'false',
      proof: 'Deterministic derivation, 0 credits, idempotent daily journal, candidates/ideas never auto-activated (lib/memory-night.ts, tests/memory-night.integration.mjs).',
    }),
    Object.freeze({
      name: 'MEMORY_NIGHT_MAX_CREDITS', on: '5', off: '5',
      proof: 'Recorded cap for a future model-assisted loop; clamped 0..50 in code.',
    }),
    Object.freeze({
      name: 'ORCHESTRATION_CHECKPOINTS_ENABLED', on: 'true', off: 'false',
      proof: 'Journal-only writes, INSERT OR IGNORE idempotent, failures swallowed so work never breaks (lib/work-checkpoints.ts); migration 0027 applied in prod.',
    }),
    Object.freeze({
      name: 'FEED_ENABLED', on: 'true', off: 'false',
      proof: 'Deterministic bounded synthesis (<=5 units/day/user, dedupe-keyed, 0 model credits) from the user\'s own goals/report/ideas (lib/surfaces.ts, tests/surfaces*).',
    }),
    Object.freeze({
      name: 'TOOLS_REGISTRY_ENABLED', on: 'true', off: 'false',
      proof: 'Governed lifecycle draft->static test->explicit approval->active, plan quotas, revocation, journal; no execution runtime is wired to run created tools yet, so activation exposes creation/governance only (lib/tools-runtime.ts, tests/tools-registry.test.mjs).',
    }),
  ]),
  push: Object.freeze([
    Object.freeze({
      name: 'PUSH_ENABLED', on: 'true', off: 'false',
      proof: 'Web Push sender (VAPID ES256 + RFC 8291 aes128gcm) in lib/push-sender.mjs, proven against the RFC 8291 appendix vector; sends only on enqueueUserNotification when the user\'s push preference allows it, dead subscriptions pruned on 404/410.',
    }),
  ]),
  computer: Object.freeze([
    Object.freeze({
      name: 'COMPUTER_DISK_ENABLED', on: 'true', off: 'false',
      proof: 'Bounded R2 snapshot/restore of /workspace + command journal (lib/sandbox-disk.ts); OFF until restore is proven against a real container (staging), because a bad restore could overwrite user files.',
    }),
  ]),
  brains: Object.freeze([
    Object.freeze({
      name: 'MODEL_ROUTING_POLICY', on: 'two-brains', off: 'adaptive',
      proof: 'Exactly two brains (owner mandate 2026-12-15): Rapide deepseek/deepseek-v4.1-flash by default, Puissant anthropic/claude-opus-5.5 on advanced tier/escalation, escalation approval above 25 credits, routing journal (lib/routing-policy.mjs, tests/gates-routing.test.mjs). Prices fail-closed until the live OpenRouter refresh verifies them; disable restores the adaptive policy.',
    }),
  ]),
  'sites-domain': Object.freeze([
    Object.freeze({
      name: 'SITES_CUSTOM_DOMAIN_ENABLED', on: 'true', off: 'false',
      proof: 'Claim + DNS TXT verification + Host routing coded (lib/site-domains.ts, services/sites/handler.mjs); OFF until the hostname is attached to the Worker (Cloudflare custom hostname / zone route), otherwise verified domains would not resolve to Braand.',
    }),
  ]),
});

// Flags that must exist (OFF) in the base deployment config so a fresh
// environment never inherits an unknown state. Includes the activatable
// ones plus the deliberately-held ones.
export const HELD_FLAGS = Object.freeze([
  Object.freeze({name: 'COMPOSIO_ALLOWLIST_ENFORCED', off: 'false', why: 'B-36: verified-read allowlist is empty; enforced would approval-gate every connector read. Needs shadow evidence per tool first.'}),
  Object.freeze({name: 'GITHUB_FINE_GRAINED_ENABLED', off: 'false', why: 'Needs the GitHub App fine-grained permissions review (Franck).'}),
  Object.freeze({name: 'META_WEBHOOK_ENABLED', off: 'false', why: 'Needs Meta app review + webhook registration (Franck).'}),
]);

export function flagVarsForGroup(group, action) {
  const entries = FLAG_GROUPS[group];
  if (!entries) throw new Error(`Unknown flag group: ${group}. Known: ${Object.keys(FLAG_GROUPS).join(', ')}`);
  if (!['activate', 'disable'].includes(action)) throw new Error(`Unknown action: ${action}`);
  return entries.map((entry) => ({name: entry.name, text: action === 'activate' ? entry.on : entry.off}));
}
