import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canTransitionTool, validateToolPermissions, authorizeToolRun,
  validateToolDefinition, checkDeclaredPermissions, toolQuotaForPlan, toolSlug,
} from '../lib/tools-registry.mjs';

test('machine à états: activation seulement depuis testing, révocation terminale', () => {
  assert.equal(canTransitionTool('draft', 'active'), false);
  assert.equal(canTransitionTool('draft', 'testing'), true);
  assert.equal(canTransitionTool('testing', 'active'), true);
  assert.equal(canTransitionTool('active', 'disabled'), true);
  assert.equal(canTransitionTool('disabled', 'active'), false, 'réactivation = retest');
  assert.equal(canTransitionTool('revoked', 'draft'), false);
  assert.equal(canTransitionTool('active', 'revoked'), true);
});

test('permissions: écriture exige lecture, dépense jamais seule', () => {
  assert.equal(validateToolPermissions(['read']).ok, true);
  assert.equal(validateToolPermissions(['write']).ok, false);
  assert.equal(validateToolPermissions(['spend']).ok, false);
  assert.equal(validateToolPermissions(['read', 'admin']).ok, false);
  assert.equal(validateToolPermissions([]).ok, false);
});

test('run: un outil lecture ne peut physiquement pas écrire ni dépenser', () => {
  const tool = {state: 'active', permissions: ['read']};
  assert.equal(authorizeToolRun(tool, ['read']).ok, true);
  assert.deepEqual(authorizeToolRun(tool, ['write']).denied, ['write']);
  assert.equal(authorizeToolRun(tool, ['spend']).ok, false);
  assert.equal(authorizeToolRun({state: 'draft', permissions: ['read', 'write']}, ['read']).ok, false);
  assert.equal(authorizeToolRun({state: 'revoked', permissions: ['read']}, ['read']).ok, false);
});

test('définitions: secret en clair refusé, clé seulement par référence coffre', () => {
  const skill = {trigger: 'facture reçue', markdown: '# Méthode\n' + 'Classer la facture et résumer. '.repeat(4)};
  assert.equal(validateToolDefinition('skill', skill).ok, true);
  const leaked = {...skill, markdown: skill.markdown + '\napi_key = "sk-1234567890abcdefghij"'};
  assert.ok(validateToolDefinition('skill', leaked).errors.includes('secret_in_definition'));
  const connector = {protocol: 'rest', vaultRef: 'cle-client-1', endpoints: [{url: 'https://api.exemple.com/v1/items', methods: ['GET']}]};
  assert.equal(validateToolDefinition('connector', connector).ok, true);
  assert.ok(validateToolDefinition('connector', {...connector, endpoints: [{url: 'http://api.exemple.com', methods: ['GET']}]}).errors.includes('connector_endpoint_not_https'));
  assert.ok(validateToolDefinition('connector', {...connector, endpoints: [{url: 'https://127.0.0.1/admin', methods: ['GET']}]}).errors.includes('connector_endpoint_internal'));
  assert.ok(validateToolDefinition('widget', {html: '<script src="https://evil.example/x.js"></script>'}).errors.includes('widget_external_script'));
});

test('permissions sous-déclarées refusées selon la définition réelle', () => {
  const writer = {protocol: 'mcp', endpoints: [{url: 'https://api.exemple.com/mcp', methods: ['POST']}]};
  const verdict = checkDeclaredPermissions('connector', writer, ['read']);
  assert.equal(verdict.ok, false);
  assert.ok(verdict.missing.includes('external') && verdict.missing.includes('write'));
  assert.equal(checkDeclaredPermissions('connector', writer, ['read', 'write', 'external']).ok, true);
  assert.equal(checkDeclaredPermissions('workflow', {steps: [{title: 'Étape'}], maxCreditsPerRun: 5}, ['read']).ok, false);
});

test('quotas par plan alignés §9.2, slug stable', () => {
  assert.deepEqual(toolQuotaForPlan('essential'), {activeTools: 5, runsPerDay: 20});
  assert.deepEqual(toolQuotaForPlan('pro'), {activeTools: 25, runsPerDay: 200});
  assert.deepEqual(toolQuotaForPlan('business'), {activeTools: 100, runsPerDay: 1000});
  assert.ok(toolQuotaForPlan('enterprise').activeTools > toolQuotaForPlan('business').activeTools);
  assert.equal(toolSlug('Mon Outil Factures !'), 'mon-outil-factures');
});
