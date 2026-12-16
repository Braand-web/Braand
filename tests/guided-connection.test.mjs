import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  GUIDED_PROVIDERS, KNOWN_COMPOSIO_TOOLKITS, MAX_POLL_ATTEMPTS,
  MAX_POLL_INTERVAL_SECONDS, MIN_POLL_INTERVAL_SECONDS,
  buildResumeMessage, canRegenerate, canTransition, claimResumeTransition,
  classifyComposioDiagnosis, classifyGithubDevicePoll, clampPollIntervalSeconds,
  defaultResumePrompt, effectiveGuidedStatus, guidedConnectionNotice,
  isGithubUserCode, isSafeVerificationUrl, nextGuidedStatus,
  nextPollIntervalSeconds, pollDecision, providerLabel, publicPendingConnection,
  validatePendingConnectionInput,
} from '../lib/guided-connection.mjs';

test('machine à états : waiting → connected → resumed, expiration/refus régénérables', () => {
  assert.equal(nextGuidedStatus('waiting', 'provider_connected'), 'connected');
  assert.equal(nextGuidedStatus('connected', 'claim_resume'), 'resumed');
  assert.equal(nextGuidedStatus('waiting', 'expired'), 'expired');
  assert.equal(nextGuidedStatus('waiting', 'access_denied'), 'failed');
  assert.equal(nextGuidedStatus('waiting', 'provider_failed'), 'failed');
  assert.equal(nextGuidedStatus('waiting', 'authorization_pending'), 'waiting');
  assert.equal(nextGuidedStatus('waiting', 'slow_down'), 'waiting');
  // Expiré ou refusé : la tâche est conservée, un nouveau lien/code repart en waiting.
  assert.equal(nextGuidedStatus('expired', 'regenerate'), 'waiting');
  assert.equal(nextGuidedStatus('failed', 'regenerate'), 'waiting');
  assert.equal(nextGuidedStatus('waiting', 'regenerate'), 'waiting');
  // Transitions interdites : pas de saut, pas de retour en arrière, resumed terminal.
  for (const [status, event] of [
    ['waiting', 'claim_resume'], ['connected', 'regenerate'], ['connected', 'expired'],
    ['expired', 'provider_connected'], ['expired', 'claim_resume'],
    ['failed', 'claim_resume'], ['resumed', 'regenerate'], ['resumed', 'claim_resume'],
    ['resumed', 'provider_connected'], ['inconnu', 'regenerate'],
  ]) {
    assert.equal(canTransition(status, event), false, `${status} + ${event}`);
    assert.equal(nextGuidedStatus(status, event), null, `${status} + ${event}`);
  }
  assert.equal(canRegenerate('waiting'), true);
  assert.equal(canRegenerate('expired'), true);
  assert.equal(canRegenerate('failed'), true);
  assert.equal(canRegenerate('connected'), false);
  assert.equal(canRegenerate('resumed'), false);
});

test('claim unique : seul connected délivre le resumePrompt, une seule fois', () => {
  const first = claimResumeTransition('connected');
  assert.deepEqual(first, {ok: true, from: 'connected', to: 'resumed', deliverResumePrompt: true});
  // Deuxième réclamation sur l'état résultant : refusée, aucun prompt redélivré.
  const second = claimResumeTransition(first.to);
  assert.equal(second.ok, false);
  assert.equal(second.deliverResumePrompt, false);
  assert.equal(second.reason, 'already_resumed');
  for (const status of ['waiting', 'expired', 'failed']) {
    const claim = claimResumeTransition(status);
    assert.equal(claim.ok, false, status);
    assert.equal(claim.deliverResumePrompt, false, status);
    assert.equal(claim.reason, 'not_connected', status);
  }
});

test('polling borné : intervalle minimum, too_soon, slow_down plafonné, tentatives max', () => {
  const now = 1_000_000;
  assert.equal(clampPollIntervalSeconds(1), MIN_POLL_INTERVAL_SECONDS);
  assert.equal(clampPollIntervalSeconds(9999), MAX_POLL_INTERVAL_SECONDS);
  assert.equal(clampPollIntervalSeconds('nimporte'), MIN_POLL_INTERVAL_SECONDS);
  assert.equal(clampPollIntervalSeconds(undefined), MIN_POLL_INTERVAL_SECONDS);

  // Première vérification immédiate, puis jamais avant l'intervalle.
  assert.deepEqual(
    pollDecision({status: 'waiting', now, expiresAt: now + 60_000, lastPolledAt: null, intervalSeconds: 5, attempts: 0}),
    {shouldPoll: true, reason: 'due', retryAfterSeconds: 0, intervalSeconds: 5, effectiveStatus: 'waiting'});
  const tooSoon = pollDecision({status: 'waiting', now, expiresAt: now + 60_000, lastPolledAt: now - 2_000, intervalSeconds: 5, attempts: 1});
  assert.equal(tooSoon.shouldPoll, false);
  assert.equal(tooSoon.reason, 'too_soon');
  assert.equal(tooSoon.retryAfterSeconds, 3);
  // Un client qui demande 1 s est borné au minimum serveur.
  const hammering = pollDecision({status: 'waiting', now, expiresAt: now + 60_000, lastPolledAt: now - 1_000, intervalSeconds: 1, attempts: 1});
  assert.equal(hammering.shouldPoll, false);
  assert.equal(hammering.intervalSeconds, MIN_POLL_INTERVAL_SECONDS);

  // slow_down GitHub : +5 s à chaque fois, plafond dur.
  assert.equal(nextPollIntervalSeconds(5, 'slow_down'), 10);
  assert.equal(nextPollIntervalSeconds(10, 'slow_down'), 15);
  assert.equal(nextPollIntervalSeconds(MAX_POLL_INTERVAL_SECONDS, 'slow_down'), MAX_POLL_INTERVAL_SECONDS);
  assert.equal(nextPollIntervalSeconds(5, 'pending'), 5);

  // Nombre maximal de tentatives : on arrête de poller (→ expired, régénérable).
  const exhausted = pollDecision({status: 'waiting', now, expiresAt: now + 60_000, attempts: MAX_POLL_ATTEMPTS, intervalSeconds: 5});
  assert.equal(exhausted.shouldPoll, false);
  assert.equal(exhausted.reason, 'attempts_exhausted');
  assert.equal(exhausted.effectiveStatus, 'expired');

  // Hors waiting, on ne polle plus.
  for (const status of ['connected', 'expired', 'failed', 'resumed']) {
    const decision = pollDecision({status, now, expiresAt: now + 60_000, attempts: 0});
    assert.equal(decision.shouldPoll, false, status);
    assert.equal(decision.reason, 'not_waiting', status);
  }
});

test('expiration : waiting passé expiresAt devient expired, tâche conservée pour régénérer', () => {
  const now = 2_000_000;
  assert.equal(effectiveGuidedStatus({status: 'waiting', expiresAt: now - 1}, now), 'expired');
  assert.equal(effectiveGuidedStatus({status: 'waiting', expires_at: now}, now), 'expired');
  assert.equal(effectiveGuidedStatus({status: 'waiting', expiresAt: now + 1}, now), 'waiting');
  assert.equal(effectiveGuidedStatus({status: 'connected', expiresAt: now - 1}, now), 'connected');
  const decision = pollDecision({status: 'waiting', now, expiresAt: now - 1, attempts: 3, intervalSeconds: 5});
  assert.deepEqual(
    {shouldPoll: decision.shouldPoll, reason: decision.reason, effectiveStatus: decision.effectiveStatus},
    {shouldPoll: false, reason: 'expired', effectiveStatus: 'expired'});
  // Après expiration, la régénération repart en waiting sans perdre la tâche.
  assert.equal(nextGuidedStatus(decision.effectiveStatus, 'regenerate'), 'waiting');
});

test('classification GitHub device flow et diagnostic Composio', () => {
  assert.equal(classifyGithubDevicePoll({error: 'authorization_pending'}).outcome, 'pending');
  assert.equal(classifyGithubDevicePoll({error: 'slow_down'}).outcome, 'slow_down');
  assert.equal(classifyGithubDevicePoll({error: 'expired_token'}).outcome, 'expired');
  assert.equal(classifyGithubDevicePoll({error: 'access_denied'}).outcome, 'denied');
  assert.equal(classifyGithubDevicePoll({error: 'incorrect_device_code'}).outcome, 'failed');
  assert.equal(classifyGithubDevicePoll({}).outcome, 'failed');
  assert.equal(classifyGithubDevicePoll(null).outcome, 'failed');
  const connected = classifyGithubDevicePoll({access_token: 'valeur-de-test-non-reelle', scope: 'repo read:user'});
  assert.equal(connected.outcome, 'connected');
  assert.equal(connected.scope, 'repo read:user');

  assert.deepEqual(
    classifyComposioDiagnosis({items: [{toolkit: 'gmail', connected: true, status: 'ACTIVE'}]}, 'gmail'),
    {outcome: 'connected', status: 'ACTIVE'});
  assert.deepEqual(
    classifyComposioDiagnosis({items: [{toolkit: 'gmail', connected: false, status: 'EXPIRED'}]}, 'gmail'),
    {outcome: 'waiting', status: 'EXPIRED'});
  assert.equal(classifyComposioDiagnosis({items: []}, 'gmail').outcome, 'waiting');
  assert.equal(classifyComposioDiagnosis(null, 'gmail').outcome, 'waiting');
  // Un autre toolkit connecté ne connecte pas celui-ci.
  assert.equal(
    classifyComposioDiagnosis({items: [{toolkit: 'facebook', connected: true}]}, 'gmail').outcome, 'waiting');
});

test('message de reprise FR : reprise exacte, aucune ré-approbation, écritures protégées', () => {
  const message = buildResumeMessage({
    provider: 'composio', toolkit: 'gmail',
    reason: 'lire les e-mails de la facture', resumePrompt: 'Retrouver la facture de mars et la résumer.',
  });
  assert.match(message, /^Connexion Gmail détectée\. Reprends exactement la tâche en attente/);
  assert.match(message, /sans redemander d’approbation pour le travail déjà autorisé/);
  assert.match(message, /les écritures externes gardent leur carte d’approbation exacte/);
  assert.match(message, /Tâche en attente : Retrouver la facture de mars et la résumer\./);

  const github = buildResumeMessage({provider: 'github', toolkit: 'github'});
  assert.match(github, /^Connexion GitHub détectée\./);
  assert.doesNotMatch(github, /Tâche en attente :/);

  assert.equal(providerLabel('composio', 'googlecalendar'), 'Google Calendar');
  assert.equal(providerLabel('composio', 'whatsapp'), 'WhatsApp');
  assert.equal(providerLabel('composio', 'outil_inconnu'), 'Outil inconnu');
  assert.match(defaultResumePrompt({provider: 'composio', toolkit: 'facebook', reason: 'publier le post'}),
    /Reprendre la tâche en attente : publier le post/);

  const notice = guidedConnectionNotice({provider: 'composio', toolkit: 'instagram'});
  assert.match(notice, /détecte automatiquement/);
  assert.match(notice, /ne demande jamais « c’est fait \? »/);
  assert.match(notice, /aucun bouton de confirmation/);
});

test('validation : aucun champ token/secret accepté, fournisseurs connus et génériques', () => {
  const ok = validatePendingConnectionInput({
    provider: 'composio', toolkit: 'Gmail', reason: ' lire les e-mails ',
    resumePrompt: 'Résumer les e-mails non lus.', conversationId: 'conv-1',
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, {
    provider: 'composio', toolkit: 'gmail', reason: 'lire les e-mails',
    resumePrompt: 'Résumer les e-mails non lus.', conversationId: 'conv-1',
  });

  // Inférence du fournisseur et toolkits génériques connus.
  assert.equal(validatePendingConnectionInput({toolkit: 'github'}).value.provider, 'github');
  assert.equal(validatePendingConnectionInput({toolkit: 'whatsapp'}).value.provider, 'composio');
  for (const toolkit of ['gmail', 'googlecalendar', 'facebook', 'instagram', 'whatsapp']) {
    assert.ok(KNOWN_COMPOSIO_TOOLKITS[toolkit], toolkit);
    assert.equal(validatePendingConnectionInput({toolkit}).ok, true, toolkit);
  }
  assert.equal(GUIDED_PROVIDERS.github.flow, 'device_code');
  assert.equal(validatePendingConnectionInput({provider: 'github', toolkit: 'gmail'}).value.toolkit, 'github');
  // Toolkit générique hors liste connue : accepté au format valide.
  assert.equal(validatePendingConnectionInput({toolkit: 'some_new_toolkit'}).ok, true);

  // Tout champ de secret est rejeté, sous n'importe quel nom.
  for (const field of ['token', 'accessToken', 'access_token', 'refresh_token', 'secret',
                       'client_secret', 'password', 'apiKey', 'api_key', 'credential',
                       'credentials', 'device_code', 'deviceCode', 'cookie', 'authorization']) {
    const result = validatePendingConnectionInput({toolkit: 'gmail', [field]: 'valeur-de-test'});
    assert.equal(result.ok, false, field);
    assert.equal(result.code, 'guided_secret_field_refused', field);
  }
  // Champ inconnu, fournisseur inconnu, toolkit invalide, entrée non-objet.
  assert.equal(validatePendingConnectionInput({toolkit: 'gmail', autre: 1}).code, 'guided_field_unknown');
  assert.equal(validatePendingConnectionInput({provider: 'inconnu', toolkit: 'gmail'}).ok, false);
  assert.equal(validatePendingConnectionInput({toolkit: 'Gmail!'}).ok, false);
  assert.equal(validatePendingConnectionInput({toolkit: ''}).ok, false);
  assert.equal(validatePendingConnectionInput(null).ok, false);
  assert.equal(validatePendingConnectionInput('gmail').ok, false);

  // Secret collé dans un texte libre : refusé plutôt que stocké.
  for (const resumePrompt of [
    'Utilise ghp_0123456789abcdefghijklmnopqrstuv pour continuer',
    'Authorization: Bearer abcdef0123456789abcdef',
    'clé sk-0123456789abcdefghijklmnopqrstuv',
  ]) {
    const result = validatePendingConnectionInput({toolkit: 'gmail', resumePrompt});
    assert.equal(result.ok, false, resumePrompt);
    assert.equal(result.code, 'guided_secret_value_refused');
  }
});

test('vue publique : device_code scellé et resume_prompt ne sortent jamais', () => {
  const view = publicPendingConnection({
    id: 'pending-1', workspace_id: 'ws', user_id: 'user', conversation_id: 'conv-1',
    provider: 'github', toolkit: 'github', reason: 'lire le dépôt privé',
    resume_prompt: 'Relire le dépôt.', status: 'waiting', user_code: 'ABCD-1234',
    device_code_sealed: 'valeur-scellee-ne-doit-pas-sortir',
    verification_url: 'https://github.com/login/device', expires_at: 123,
    poll_interval_seconds: 1, attempts: 2, created_at: 1, updated_at: 2,
    completed_at: null, resumed_at: null, token: 'ne-doit-pas-sortir',
  });
  assert.equal(view.pendingId, 'pending-1');
  assert.equal(view.userCode, 'ABCD-1234');
  assert.equal(view.pollIntervalSeconds, MIN_POLL_INTERVAL_SECONDS);
  const serialized = JSON.stringify(view);
  assert.doesNotMatch(serialized, /valeur-scellee|ne-doit-pas-sortir|device_code|resume_prompt|Relire le dépôt/);
  assert.equal(publicPendingConnection(null), null);
});

test('URLs de vérification et code utilisateur GitHub bornés', () => {
  assert.equal(isSafeVerificationUrl('https://github.com/login/device'), true);
  assert.equal(isSafeVerificationUrl('https://github.com/login/device?user_code=ABCD-1234'), true);
  assert.equal(isSafeVerificationUrl('https://app.composio.dev/authorize/x'), true);
  for (const bad of ['http://github.com/login/device', 'https://github.com.evil.example/login',
                     'https://evil.example/login', 'https://user:pass@github.com/login/device',
                     'pas-une-url', '', null]) {
    assert.equal(isSafeVerificationUrl(bad), false, String(bad));
  }
  assert.equal(isGithubUserCode('ABCD-1234'), true);
  assert.equal(isGithubUserCode('abcd-1234'), true);
  for (const bad of ['ABCD1234', 'ABC-1234', 'ABCD-12345', '', null]) {
    assert.equal(isGithubUserCode(bad), false, String(bad));
  }
});

test('migration 0034 additive : tables, statuts et index, aucun token en clair', () => {
  const sql = readFileSync(new URL('../drizzle/0034_guided_connection.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS pending_connection_tasks/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS guided_connection_events/);
  for (const column of ['workspace_id', 'user_id', 'conversation_id', 'provider', 'toolkit',
                        'reason', 'resume_prompt', 'status', 'user_code', 'device_code_sealed',
                        'verification_url', 'expires_at', 'poll_interval_seconds', 'attempts',
                        'created_at', 'updated_at', 'completed_at', 'resumed_at']) {
    assert.match(sql, new RegExp(`\\b${column}\\b`), column);
  }
  assert.match(sql, /'waiting','connected','expired','failed','resumed'/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS pending_connection_tasks_owner/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS guided_connection_events_pending/);
  // Additif uniquement, et aucun champ token : seul le device_code scellé existe.
  assert.doesNotMatch(sql, /\b(DROP|ALTER|DELETE|UPDATE)\b/);
  assert.doesNotMatch(sql, /\b(access_token|refresh_token|token)\b\s+TEXT/);
});
