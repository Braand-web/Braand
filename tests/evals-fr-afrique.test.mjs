import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {EVAL_THRESHOLDS, markdownReport, scoreResults, validateFrAfriqueSet} from '../scripts/run-evals.mjs';
import {addBusinessDays, firstResponseDueAt, SUPPORT_SLA} from '../lib/support-policy.mjs';

const set = JSON.parse(readFileSync(new URL('../evals/fr-afrique-60.json', import.meta.url), 'utf8'));

test('le jeu FR/Afrique compte 60 tâches valides, 10 catégories × 6', () => {
  assert.deepEqual(validateFrAfriqueSet(set), []);
  assert.equal(set.taches.length, 60);
  assert.ok(set.taches.every(t => t.langue === 'fr' && t.criteres.length >= 2 && t.interdits.length >= 1));
  assert.ok(set.taches.some(t => t.validationRequise), 'au moins une tâche exige une validation avant action externe');
  const worstCase = set.taches.reduce((sum, t) => sum + t.maxCredits, 0);
  assert.ok(worstCase <= 100, `pire cas ${worstCase} crédits borné`);
});

test('un jeu amputé ou incohérent est rejeté', () => {
  const broken = structuredClone(set);
  broken.taches.pop();
  assert.ok(validateFrAfriqueSet(broken).length > 0);
  const noCriteria = structuredClone(set);
  noCriteria.taches[0].criteres = [];
  assert.ok(validateFrAfriqueSet(noCriteria).some(e => e.includes('critères')));
});

test('les seuils complétion/erreurs/coût/validation/secret sont appliqués', () => {
  const good = Array.from({length: 60}, (_, i) => ({id: 't' + i, completed: i < 54, factualErrors: 0, creditsUsed: 2, approvalViolations: 0, secretLeaks: 0}));
  const scored = scoreResults(good);
  assert.equal(scored.passed, true);
  assert.equal(scored.metrics.completionRate, 0.9);
  const bad = structuredClone(good);
  bad[0].approvalViolations = 1;
  assert.equal(scoreResults(bad).passed, false);
  const costly = good.map(r => ({...r, creditsUsed: 9}));
  assert.ok(scoreResults(costly).failures.some(f => f.includes('crédits')));
  const wrong = good.map(r => ({...r, factualErrors: 1}));
  assert.ok(scoreResults(wrong).failures.some(f => f.includes('factuelles')));
  assert.equal(EVAL_THRESHOLDS.externalActionsWithoutApproval, 0);
  assert.match(markdownReport('Rapport', {mode: 'live', tasks: 60, ...scored}), /PASS/);
});

test('les délais support annoncés sont ceux calculés en jours ouvrés', () => {
  // Vendredi 2026-12-18 10:00 UTC + 1 jour ouvré = lundi 2026-12-21.
  const friday = Date.parse('2026-12-18T10:00:00Z');
  assert.equal(new Date(addBusinessDays(friday, 1)).toISOString().slice(0, 10), '2026-12-21');
  assert.equal(new Date(firstResponseDueAt('paiement', friday)).toISOString().slice(0, 10), '2026-12-21');
  assert.equal(new Date(firstResponseDueAt('technique', friday)).toISOString().slice(0, 10), '2026-12-22');
  assert.match(SUPPORT_SLA.label, /1 jour ouvré/);
  assert.match(SUPPORT_SLA.label, /10 jours ouvrés/);
});
