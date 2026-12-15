import assert from 'node:assert/strict';
import test from 'node:test';
import {planMediaPipeline} from '../lib/media-pipeline.mjs';

const base = {plan: 'essential', bytes: 10 * 1024 ** 2, seconds: 600};

test('quotas ingestion par plan appliqués avant tout plan', () => {
  assert.equal(planMediaPipeline({...base, seconds: 3600, ops: ['probe']}).ok, false);
  assert.equal(planMediaPipeline({...base, plan: 'enterprise', seconds: 3600, ops: ['probe']}).ok, true);
  assert.equal(planMediaPipeline({...base, ops: ['teleport']}).reason, 'media_op_unknown');
});

test('transcription honnête: indisponible sans modèle ASR approuvé et tarifé', () => {
  const plan = planMediaPipeline({...base, ops: ['transcribe', 'subtitles'], readiness: {fal: true}, falCatalog: []});
  assert.equal(plan.ok, false);
  const step = plan.steps.find((s) => s.op === 'transcribe');
  assert.equal(step.available, false);
  assert.equal(step.reason, 'asr_not_configured');
  assert.equal(step.credits, null, 'aucun prix inventé');
  assert.equal(plan.totalCredits, null);
});

test('transcription metered quand un modèle ASR tarifé entre au catalogue', () => {
  const catalog = [{id: 'fal-ai/whisper', tasks: ['transcription'], credits: 3}];
  const plan = planMediaPipeline({...base, seconds: 1200, ops: ['transcribe'], readiness: {fal: true}, falCatalog: catalog});
  assert.equal(plan.ok, true);
  assert.equal(plan.steps[0].adapter, 'fal');
  assert.ok(plan.steps[0].chunks >= 2, 'morceaux bornés reprenables');
  assert.equal(plan.totalCredits, 3 * plan.steps[0].chunks);
});

test('montage via service de rendu existant, seulement si vérifié prêt', () => {
  const off = planMediaPipeline({...base, ops: ['edit'], readiness: {videoEditing: false}});
  assert.equal(off.steps[0].available, false);
  assert.equal(off.steps[0].reason, 'render_unavailable');
  const on = planMediaPipeline({...base, ops: ['edit'], readiness: {videoEditing: true}});
  assert.equal(on.steps[0].available, true);
  assert.equal(on.steps[0].adapter, 'media-render');
  assert.equal(on.steps[0].credits, null, 'devis tarif vérifié avant approbation, pas d’estimation');
});
