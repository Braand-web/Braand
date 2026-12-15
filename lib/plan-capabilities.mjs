// B-14: single source of truth for what each plan may honestly claim.
//
// Reality in code (audit 2026-12-15): the browser is behind readiness gates
// (lib/browser.ts browserReadiness) and is not sold per plan; autonomous
// missions are behind activation flags (lib/durable-missions.ts
// durableReadiness) and are explicitly not tied to a plan tier; support is
// e-mail only, with no priority or dedicated channel. Plan copy must never
// promise those as included. When a capability really ships or becomes
// plan-gated, change CAPABILITY_AVAILABILITY and the copy here, in one place.
export const CAPABILITY_AVAILABILITY = Object.freeze({
  // 'activation_pending': built, gated by readiness flags, not plan-gated.
  browser: 'activation_pending',
  autonomy: 'activation_pending',
  // 'email_only': no differentiated support channel exists.
  support: 'email_only',
  // Team roles, shared balance, spend limits and approvals exist in code.
  team: 'available',
  auditLog: 'available',
});

export const PLAN_COPY = Object.freeze({
  essential: Object.freeze({
    audience: 'Pour démarrer seul',
    intro: 'Vos textes, documents, visuels et sites prêts en quelques minutes, sans rien installer.',
    autonomy: 'Missions guidées, une à la fois',
    support: 'Aide par e-mail',
  }),
  pro: Object.freeze({
    audience: 'Recommandé',
    intro: 'Tout l’Essentiel, avec plus de crédits et plus de travail en parallèle pour vos dossiers importants.',
    autonomy: 'Missions guidées, plusieurs en parallèle',
    support: 'Aide par e-mail',
  }),
  business: Object.freeze({
    audience: 'Pour une petite équipe',
    intro: 'Tout le Pro, plus un solde partagé et des validations : l’équipe avance, vous gardez la main.',
    autonomy: 'Équipe : rôles, budgets, validations',
    support: 'Aide par e-mail',
  }),
  enterprise: Object.freeze({
    audience: 'Pour une organisation',
    intro: 'Tout le Business, à l’échelle de votre organisation, avec les limites les plus larges.',
    autonomy: 'Rôles, budgets, validations et journal d’audit',
    support: 'Aide par e-mail',
  }),
});

// Claims that must not reappear while the matching capability is not
// available as sold. Kept next to the copy so tests can enforce honesty.
export const FORBIDDEN_PLAN_CLAIMS = Object.freeze([
  'navigateur et missions autonomes',
  'missions autonomes',
  'aide prioritaire',
  'support dédié',
  'accompagnement dédié',
  'gouvernance complète',
  // Lot 7 : compteur honnête, jamais le total du catalogue ni la création
  // d’outils tant que le registre n’est pas activé et mesuré.
  '35 familles',
  'créez vos propres outils',
  'vos propres connecteurs',
]);
