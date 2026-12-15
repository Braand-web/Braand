import assert from 'node:assert/strict';
import test from 'node:test';
import {CONTENT_UPDATED, LEGAL_CONTENT, publicPage} from '../lib/legal-content.ts';
import {OPERATOR_PLACEHOLDERS} from '../lib/legal-operator.mjs';
import {LEGAL_PATHS} from '../lib/legal-policy.mjs';
import {LEGAL_LINKS} from '../lib/legal-links.mjs';
import {HELP_ARTICLES, searchHelpArticles} from '../lib/help-content.ts';

test('les quatre pages légales existent et sont liées partout', () => {
  assert.deepEqual(LEGAL_CONTENT.map(p => p.path).sort(), ['/conditions-utilisation', '/confidentialite', '/mentions-legales', '/remboursement']);
  for (const page of LEGAL_CONTENT) {
    assert.ok(LEGAL_PATHS.includes(page.path), page.path);
    assert.ok(LEGAL_LINKS.some(link => link.href === page.path), page.path);
    assert.ok(page.sections.length >= 3);
    for (const related of page.related) assert.ok(publicPage(related), `${page.path} -> ${related}`);
  }
  assert.equal(CONTENT_UPDATED, '2026-12-15');
});

test('aucune identité juridique inventée : chaque placeholder est explicite', () => {
  const all = JSON.stringify(LEGAL_CONTENT);
  for (const placeholder of OPERATOR_PLACEHOLDERS) assert.ok(all.includes(placeholder), placeholder);
  assert.doesNotMatch(all, /support@braand\.fun|contact@braand\.fun/iu, 'aucune adresse au domaine présentée comme active');
  assert.match(all, /novacore629@gmail\.com/, 'le contact réellement actif reste affiché');
});

test('remboursement et confidentialité décrivent les mécanismes réels', () => {
  const refund = JSON.stringify(publicPage('/remboursement'));
  assert.match(refund, /10 jours ouvrés/);
  assert.match(refund, /Aucun transfert d’argent n’est exécuté automatiquement/);
  assert.match(refund, /au prorata/);
  const privacy = JSON.stringify(publicPage('/confidentialite'));
  assert.match(privacy, /Exporter|exporter vos données/);
  assert.match(privacy, /SUPPRIMER/);
  assert.match(privacy, /30 jours/);
  assert.match(privacy, /anonymisée/);
});

test('l’aide FR couvre support, remboursement, données et limites réelles', () => {
  const slugs = HELP_ARTICLES.map(a => a.slug);
  for (const slug of ['support-et-delais', 'remboursements', 'vos-donnees', 'capacites-reelles']) assert.ok(slugs.includes(slug), slug);
  assert.ok(searchHelpArticles('remboursement').some(a => a.slug === 'remboursements'));
  assert.ok(searchHelpArticles('supprimer mon compte').some(a => a.slug === 'vos-donnees'));
  const all = JSON.stringify(HELP_ARTICLES);
  assert.match(all, /1 jour ouvré/);
  assert.match(all, /validation explicite/);
  assert.doesNotMatch(all, /openrouter|saspay|fal\.ai/iu);
});
