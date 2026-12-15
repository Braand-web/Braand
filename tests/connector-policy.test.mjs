import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {
  CONNECTOR_CATALOG, allowlistEnforced, classifyConnectorCall, classifyWithAllowlist,
  connectorForToolkit, connectorHonestState, hasExternalDestination, isVerifiedReadTool,
} from '../lib/connector-policy.mjs';
import {verifyHmacSha256Signature, payloadDigest} from '../lib/webhook-signature.mjs';
import {
  githubConnectPlan, githubScopesAcceptable, githubScopesAreBroad, parseGithubScopes,
} from '../lib/github-core.mjs';
import {canInviteRole, roleAllows} from '../lib/billing-core.mjs';

test('priority catalogue: FB/IG/WhatsApp/Gmail/Calendar, read by default, write by approval', () => {
  assert.deepEqual(CONNECTOR_CATALOG.map((e) => e.id),
    ['facebook', 'instagram', 'whatsapp', 'gmail', 'google_calendar']);
  for (const entry of CONNECTOR_CATALOG) {
    assert.equal(entry.defaultAccess, 'read', entry.id);
    assert.equal(entry.writeAccess, 'approval', entry.id);
    assert.ok(entry.readScopes.length > 0, entry.id);
    assert.ok(entry.writeScopes.length > 0, entry.id);
    // Read and write scopes are never bundled in the read-only phase.
    assert.deepEqual(entry.readScopes.filter((s) => entry.writeScopes.includes(s)), [], entry.id);
    // No guessed tool slug is silently trusted before shadow validation.
    assert.deepEqual([...entry.readTools], [], entry.id);
    assert.equal(connectorForToolkit(entry.toolkit), entry);
  }
  assert.equal(connectorForToolkit('unknown'), null);
  assert.equal(connectorForToolkit(null), null);
  assert.equal(isVerifiedReadTool('gmail', 'GMAIL_ANYTHING'), false);
});

test('honest states never claim a validated Braand access', () => {
  const gmail = connectorForToolkit('gmail');
  assert.deepEqual(connectorHonestState(gmail, {configured: false}),
    {state: 'not_configured', label: 'Non connecté — service non activé', canConnectHere: false});
  assert.equal(connectorHonestState(gmail, {configured: true}).label, 'Non connecté — revue requise');
  assert.equal(connectorHonestState(gmail, {configured: true, connected: true}).state, 'connected_unvalidated');
  assert.equal(connectorHonestState(gmail, {configured: true, status: 'EXPIRED'}).state, 'needs_reauth');
  assert.equal(connectorHonestState(gmail, {configured: true, status: 'pending'}).state, 'pending');
});

test('B-36 shadow (flag OFF) preserves reads but journals the approval gap', () => {
  assert.equal(allowlistEnforced('true'), true);
  for (const value of [undefined, null, '', 'false', 'TRUE', '1', true]) {
    assert.equal(allowlistEnforced(value), false, String(value));
  }
  const shadow = classifyConnectorCall({
    toolkit: 'gmail', toolSlug: 'GMAIL_FETCH_EMAILS', args: {max_results: 5},
    tags: ['readOnlyHint'], enforced: false,
  });
  assert.deepEqual(shadow, {
    decision: 'allow_read', reason: 'shadow_read_unverified',
    verifiedRead: false, wouldRequireApproval: true, enforced: false,
  });
});

test('B-36 enforced (flag ON): provider tags alone never execute silently', () => {
  for (const entry of CONNECTOR_CATALOG) {
    const decision = classifyConnectorCall({
      toolkit: entry.toolkit, toolSlug: 'SOME_READ_TOOL', args: {},
      tags: ['readOnlyHint'], enforced: true,
    });
    assert.equal(decision.decision, 'approval', entry.id);
    assert.equal(decision.reason, 'read_not_allowlisted', entry.id);
  }
  // Writes and unknown metadata need approval in both modes.
  for (const enforced of [false, true]) {
    for (const tags of [['createHint'], [], undefined, ['readOnlyHint', 'destructiveHint']]) {
      assert.equal(classifyConnectorCall({
        toolkit: 'facebook', toolSlug: 'FACEBOOK_CREATE_POST', args: {message: 'x'}, tags, enforced,
      }).decision, 'approval');
    }
  }
});

test('verified read runs silently only with clean metadata and no external destination', () => {
  const input = {toolkit: 'gmail', toolSlug: 'GMAIL_FETCH_EMAILS', args: {max_results: 5}, tags: ['readOnlyHint'], enforced: true};
  assert.equal(classifyWithAllowlist(input, ['GMAIL_FETCH_EMAILS']).decision, 'allow_read');
  assert.equal(classifyWithAllowlist({...input, tags: []}, ['GMAIL_FETCH_EMAILS']).reason,
    'verified_tool_metadata_changed');
  for (const args of [
    {query: 'see https://evil.example/x'},
    {q: 'from:someone@example.com'},
    {recipient: 'someone'},
    {webhook_url: 'x'},
    {nested: [{to: 'someone'}]},
  ]) {
    const decision = classifyWithAllowlist({...input, args}, ['GMAIL_FETCH_EMAILS']);
    assert.equal(decision.decision, 'approval', JSON.stringify(args));
    assert.equal(decision.reason, 'external_destination', JSON.stringify(args));
    assert.equal(hasExternalDestination(args), true, JSON.stringify(args));
  }
  assert.equal(hasExternalDestination({max_results: 5, label: 'INBOX'}), false);
  assert.equal(hasExternalDestination(null), false);
});

test('generic browser tools are denied in both modes', () => {
  for (const enforced of [false, true]) {
    assert.equal(classifyConnectorCall({
      toolkit: 'browser_tool', toolSlug: 'BROWSER_TOOL_CREATE_TASK', args: {}, tags: ['readOnlyHint'], enforced,
    }).decision, 'deny');
    assert.equal(classifyConnectorCall({
      toolkit: 'gmail', toolSlug: 'BROWSERBASE_TOOL_CREATE_SESSION', args: {}, tags: ['readOnlyHint'], enforced,
    }).decision, 'deny');
  }
});

test('signed webhook verification: exact HMAC only, fail closed', async () => {
  const secret = 'fixture-webhook-secret-not-real';
  const rawBody = '{"object":"whatsapp_business_account","entry":[]}';
  const signature = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  assert.equal(await verifyHmacSha256Signature({secret, rawBody, signature}), true);
  assert.equal(await verifyHmacSha256Signature({secret, rawBody: rawBody + ' ', signature}), false);
  assert.equal(await verifyHmacSha256Signature({secret: 'other-fixture-secret-value', rawBody, signature}), false);
  for (const bad of ['', 'sha256=xyz', signature.slice(7), signature.toUpperCase(), null, undefined]) {
    assert.equal(await verifyHmacSha256Signature({secret, rawBody, signature: bad}), false, String(bad));
  }
  for (const badSecret of ['', 'short', null, undefined]) {
    assert.equal(await verifyHmacSha256Signature({secret: badSecret, rawBody, signature}), false);
  }
  assert.match(await payloadDigest(rawBody), /^[a-f0-9]{64}$/);
  assert.notEqual(await payloadDigest(rawBody), await payloadDigest(rawBody + ' '));
});

test('B-28 GitHub plan: legacy is labelled broad, fine-grained fails closed', () => {
  const legacy = githubConnectPlan({oauthReady: true});
  assert.deepEqual(
    {mode: legacy.mode, canConnect: legacy.canConnect, scopes: legacy.scopes, broad: legacy.broad},
    {mode: 'legacy_oauth', canConnect: true, scopes: 'repo read:user', broad: true},
  );
  assert.equal(githubConnectPlan({oauthReady: false}).canConnect, false);
  for (const appSlug of [undefined, '', 'braand-app']) {
    const plan = githubConnectPlan({fineGrainedEnabled: 'true', appSlug, oauthReady: true});
    assert.equal(plan.mode, 'fine_grained_prepared');
    assert.equal(plan.canConnect, false, 'never falls back to broad scopes');
    assert.equal(plan.broad, false);
    assert.deepEqual({...plan.permissions}, {metadata: 'read', contents: 'write', pull_requests: 'write'});
  }
  assert.deepEqual(parseGithubScopes('repo, read:user'), ['repo', 'read:user']);
  assert.equal(githubScopesAreBroad('repo read:user'), true);
  assert.equal(githubScopesAreBroad('read:user'), false);
  assert.equal(githubScopesAcceptable('repo read:user'), true);
  for (const scopes of ['admin:org', 'repo delete_repo', 'workflow', 'admin:repo_hook']) {
    assert.equal(githubScopesAcceptable(scopes), false, scopes);
    assert.equal(githubScopesAreBroad(scopes), true, scopes);
  }
});

test('B-43 approve role matrix and admin invitation rule', () => {
  for (const role of ['owner', 'admin', 'approver']) assert.equal(roleAllows(role, 'approve'), true, role);
  for (const role of ['editor', 'reader', 'unknown', undefined]) assert.equal(roleAllows(role, 'approve'), false, String(role));
  assert.equal(canInviteRole('owner', 'admin'), true);
  assert.equal(canInviteRole('admin', 'admin'), false);
  assert.equal(canInviteRole('admin', 'editor'), true);
  assert.equal(canInviteRole('admin', 'approver'), true);
  for (const actor of ['editor', 'approver', 'reader']) {
    assert.equal(canInviteRole(actor, 'reader'), false, actor);
  }
  for (const invited of ['owner', 'superadmin', '', undefined]) {
    assert.equal(canInviteRole('owner', invited), false, String(invited));
  }
});
