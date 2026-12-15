// Lot 8 surfaces — pure logic: anti-spam notification defaults, actionable
// digest, due commitments, bounded Feed derivation, honest voice wording.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultNotificationPreferences, mergeNotificationPreferences, preferenceAllows,
  notificationDigest, dueCommitments, deriveFeedUnits, voiceCapability, FEED_DAILY_LIMIT,
} from '../lib/surfaces-core.mjs';

test('notification defaults are anti-spam: in-app only where it matters', () => {
  const prefs = defaultNotificationPreferences();
  assert.equal(prefs.length, 18);
  assert.ok(prefs.filter((p) => p.channel !== 'in_app').every((p) => !p.enabled));
  assert.equal(preferenceAllows(prefs, 'approval_needed', 'in_app'), true);
  assert.equal(preferenceAllows(prefs, 'feed_digest', 'in_app'), false);
  assert.equal(preferenceAllows(prefs, 'billing', 'email'), false);
});

test('stored preferences merge over defaults, unknown digest falls back', () => {
  const merged = mergeNotificationPreferences([
    {category: 'billing', channel: 'email', enabled: 1, digest: 'weekly'},
    {category: 'work_done', channel: 'in_app', enabled: 0, digest: 'bogus'},
  ]);
  assert.equal(preferenceAllows(merged, 'billing', 'email'), true);
  assert.equal(preferenceAllows(merged, 'work_done', 'in_app'), false);
  assert.equal(merged.find((p) => p.category === 'work_done' && p.channel === 'in_app').digest, 'none');
});

test('digest counts unread, prioritises approvals, says empty honestly', () => {
  const now = 1_700_000_000_000;
  const digest = notificationDigest([
    {id: 'a', category: 'work_done', title: 'Livrable prêt', status: 'unread', created_at: now},
    {id: 'b', category: 'approval_needed', title: 'Valider le devis', status: 'unread', created_at: now - 1000},
    {id: 'c', category: 'approval_needed', title: 'Déjà lu', status: 'read', created_at: now},
  ], {now});
  assert.equal(digest.unread, 2);
  assert.equal(digest.actionable[0].id, 'b');
  assert.match(digest.summary, /1 × Validations à faire/);
  assert.match(notificationDigest([], {now}).summary, /Rien en attente/);
});

test('due commitments surface overdue first and hide completed ones', () => {
  const now = 1_700_000_000_000;
  const due = dueCommitments([
    {id: 'e1', goal_id: 'g1', kind: 'commitment', body: 'Relancer', due_at: now - 1000},
    {id: 'e2', goal_id: 'g1', kind: 'commitment', body: 'Envoyer', due_at: now + 1000},
    {id: 'e3', goal_id: 'g1', kind: 'commitment', body: 'Lointain', due_at: now + 30 * 86_400_000},
    {id: 'e4', goal_id: 'g1', kind: 'commitment_done', body: 'e2', due_at: null},
  ], {now});
  assert.deepEqual(due.map((d) => d.id), ['e1']);
  assert.equal(due[0].overdue, true);
});

test('feed derivation is bounded, dedupe-keyed and workspace-only material', () => {
  const units = deriveFeedUnits({
    date: '2026-12-16',
    goals: [1, 2, 3, 4].map((n) => ({id: `g${n}`, title: `Objectif ${n}`, detail: '', status: 'active', progress: n * 10})),
    report: {id: 'r1', title: 'Rapport du matin', summary: 'Résumé.'},
    ideas: [{id: 'i1', title: 'Idée A', body: 'Corps A'}, {id: 'i2', title: 'Idée B', body: 'Corps B'}],
  });
  assert.equal(units.length, FEED_DAILY_LIMIT);
  assert.equal(new Set(units.map((u) => u.dedupeKey)).size, units.length);
  assert.ok(units.every((u) => u.dedupeKey.startsWith('feed:2026-12-16:')));
  assert.deepEqual(deriveFeedUnits({date: '2026-12-16'}), []);
});

test('voice capability never promises server transcription without ASR', () => {
  assert.match(voiceCapability({asrAvailable: false}).serverTranscription, /indisponible/);
  assert.match(voiceCapability({browserDictation: false}).dictation, /non proposée/);
  assert.match(voiceCapability({browserDictation: true}).dictation, /disponible/);
});
