// Legal identity placeholders (B-18). Nothing here is invented: every field
// the operator must supply is named, appears verbatim as a bracketed
// placeholder in lib/legal-content.ts, and is asserted by
// tests/legal-help.test.mjs. Franck completes these, then the bracketed
// texts are replaced and the "provisoire" notices can come off.
export const OPERATOR_PLACEHOLDERS = Object.freeze([
  '[À COMPLÉTER PAR L’EXPLOITANT : identité juridique complète (nom ou dénomination)]',
  '[À COMPLÉTER PAR L’EXPLOITANT : pays d’établissement et adresse professionnelle]',
  '[À COMPLÉTER PAR L’EXPLOITANT : statut et numéro d’immatriculation, si requis]',
  '[À COMPLÉTER PAR L’EXPLOITANT : adresse e-mail au domaine braand.fun, à créer et tester]',
  '[À COMPLÉTER PAR L’EXPLOITANT : responsable du traitement des données et contact confidentialité]',
  '[À COMPLÉTER PAR L’EXPLOITANT : durées de conservation validées par catégorie]',
  '[À COMPLÉTER PAR L’EXPLOITANT : droit applicable et juridiction compétente]',
  '[À COMPLÉTER PAR L’EXPLOITANT : régime de TVA/taxes affiché avant paiement]',
]);
export const CURRENT_CONTACT_EMAIL = 'novacore629@gmail.com';
