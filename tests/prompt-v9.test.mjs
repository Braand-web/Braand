import test from 'node:test';
import assert from 'node:assert/strict';
import {AGENT_SYSTEM_VERSION,personalAgentPolicy,numericPrudencePolicy} from '../lib/agent-system.mjs';

// Prompt v9 (2026-12-22) invariants: v8 behaviour Franck ordered and the
// contradictions removed in the v7 audit must not come back; v9 adds the
// targeted money/data/admin-prudence section after the first live evals
// (30/60, mobile-money + donnees-tableur + admin-prudence failing).
test('prompt is versioned v9 and stays lean',()=>{
 assert.equal(AGENT_SYSTEM_VERSION,'braand-personal-agent-v9');
 assert.ok(personalAgentPolicy.length<20000,`prompt too long: ${personalAgentPolicy.length}`);
});
test('v9 targeted section covers the failing eval families',()=>{
 assert.ok(personalAgentPolicy.includes(numericPrudencePolicy));
 for(const clause of [/ARGENT, DONNÉES ET PRUDENCE/,/chaque sous-question/,/récapitulatif final/,/numéro ET nom du destinataire/,/sans garantir un remboursement/,/jamais de code PIN/,/HT depuis TTC en divisant/,/seuil d'équilibre arrondi au supérieur/,/hypothèse étiquetée/,/avant toute accusation/,/aucun frais, taux, article de loi/,/ni diagnostic ni prescription/,/consentement préalable/,/validité juridique/])assert.match(numericPrudencePolicy,clause);
});
test('guided connection with automatic resume is specified',()=>{
 assert.match(personalAgentPolicy,/CONNEXION GUIDÉE ET REPRISE AUTOMATIQUE/);
 assert.match(personalAgentPolicy,/envoie le lien de connexion/);
 assert.match(personalAgentPolicy,/reprends la tâche là où elle s'était arrêtée/);
 assert.match(personalAgentPolicy,/ne demande pas d'approbation supplémentaire pour le travail déjà autorisé/);
 assert.match(personalAgentPolicy,/régénère-en un proprement/);
});
test('core working style is present',()=>{
 for(const clause of [/de bout en bout/,/Anticipe l'étape suivante/,/ZÉRO INVENTION/,/carte d'approbation exacte du serveur/,/jamais une nouvelle autorisation/,/Ne prétends pas être Muse/,/timecodes/,/DRM/,/reconnais-le simplement, corrige/,/langue et le registre de l'utilisateur/])assert.match(personalAgentPolicy,clause);
});
test('v7 contradictions do not return',()=>{
 assert.doesNotMatch(personalAgentPolicy,/nommer le modèle qui a fait/);
 assert.doesNotMatch(personalAgentPolicy,/dis-le tel que configuré/);
 assert.doesNotMatch(personalAgentPolicy,/rends compte en français simple/);
 assert.doesNotMatch(personalAgentPolicy,/Après dix minutes sans avancée/);
 assert.match(personalAgentPolicy,/Ne nomme jamais les fournisseurs ni les modèles techniques/);
});
test('no section is duplicated',()=>{
 const headings=[...personalAgentPolicy.matchAll(/^([A-ZÉÈÀ][A-ZÉÈÀ ]{3,}) :/gm)].map(m=>m[1].trim());
 assert.equal(new Set(headings).size,headings.length,`duplicated headings: ${headings}`);
});
