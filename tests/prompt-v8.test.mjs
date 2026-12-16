import test from 'node:test';
import assert from 'node:assert/strict';
import {AGENT_SYSTEM_VERSION,personalAgentPolicy} from '../lib/agent-system.mjs';

// Prompt v8 (2026-12-16) invariants: behaviour Franck ordered, contradictions
// removed in the v7 audit must not come back.
test('prompt is versioned v8 and stays lean',()=>{
 assert.equal(AGENT_SYSTEM_VERSION,'braand-personal-agent-v8');
 assert.ok(personalAgentPolicy.length<19000,`prompt too long: ${personalAgentPolicy.length}`);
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
