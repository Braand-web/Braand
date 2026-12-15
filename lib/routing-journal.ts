// Two-brain routing journal + Puissant escalation approval gate.
//
// Journal: one row per routed model call with the brain, the rule that
// fired, token/credit estimates and, once settled, the real cost. No user
// content, prompt, URL or credential is ever written (allowlist in
// lib/routing-policy.mjs). A journal failure never breaks the answer.
//
// Gate: under the two-brains policy, an escalation to Puissant whose
// estimated ceiling exceeds ESCALATION_APPROVAL_CREDITS needs the user's
// exact approval card first. The card is the existing proposal system
// (resource kind 'proposal', data.kind 'model_escalation', decided through
// POST /api/proposals/[id] with its exact version). Approval is bound to
// the conversation, the approved ceiling and an expiry, and is consumed by
// the first call it authorizes.
import {db, uid, createResource, auditLog} from './server';
import {AppError} from './core.mjs';
import {proposalSchema} from './contracts';
import {
  ESCALATION_APPROVAL_CREDITS,
  ESCALATION_APPROVAL_TTL_MS,
  brainOf,
  routingRule,
  escalationNeedsApproval,
  routingJournalEntry,
} from './routing-policy.mjs';
import type {RoutedModel} from './model-router';

const SCHEMA = `CREATE TABLE IF NOT EXISTS model_routing_journal(
  id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,workspace_id TEXT NOT NULL,
  run_id TEXT NOT NULL,hold_id TEXT NOT NULL,brain TEXT NOT NULL,model_key TEXT,
  task TEXT,tier TEXT,rule TEXT NOT NULL,escalation_reason TEXT,
  input_estimate INTEGER,estimated_units INTEGER,approval_required INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'decided',actual_units INTEGER,cost_xaf INTEGER,
  created_at INTEGER NOT NULL,settled_at INTEGER)`;
const INDEX = 'CREATE INDEX IF NOT EXISTS model_routing_journal_run ON model_routing_journal(run_id,created_at)';
let ready: Promise<void> | null = null;
function ensureSchema() {
  ready ??= db().batch([db().prepare(SCHEMA), db().prepare(INDEX)]).then(() => undefined)
    .catch(error => { ready = null; throw error; });
  return ready;
}

export type RoutingJournalContext = {
  organization: string; tenant: string; runId: string; holdId: string;
  policy: string | undefined; selected: RoutedModel;
  inputEstimate: number; estimatedUnits: number;
};

/** Record the routing decision. Returns the journal id, or null on failure. */
export async function recordRoutingDecision(ctx: RoutingJournalContext): Promise<string | null> {
  try {
    await ensureSchema();
    const entry = routingJournalEntry({
      brain: brainOf(ctx.selected.key),
      modelKey: ctx.selected.key,
      task: ctx.selected.routing.task,
      tier: ctx.selected.routing.tier,
      rule: routingRule({
        policy: ctx.policy,
        task: ctx.selected.routing.task,
        tier: ctx.selected.routing.tier,
        escalation: ctx.selected.routing.escalation,
        modelKey: ctx.selected.routing.modelKey,
      }),
      escalationReason: ctx.selected.routing.escalation?.reason,
      inputEstimate: ctx.inputEstimate,
      estimatedUnits: ctx.estimatedUnits,
      approvalRequired: escalationNeedsApproval({
        policy: ctx.policy, modelKey: ctx.selected.key, estimatedUnits: ctx.estimatedUnits,
      }),
    });
    const id = uid();
    await db().prepare(`INSERT INTO model_routing_journal
      (id,organization_id,workspace_id,run_id,hold_id,brain,model_key,task,tier,rule,escalation_reason,input_estimate,estimated_units,approval_required,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id, ctx.organization, ctx.tenant, ctx.runId, ctx.holdId, entry.brain, entry.modelKey,
        entry.task, entry.tier, entry.rule, entry.escalationReason, entry.inputEstimate,
        entry.estimatedUnits, entry.approvalRequired ? 1 : 0, Date.now()).run();
    return id;
  } catch {
    return null; // The journal observes; it never blocks the answer.
  }
}

/** Attach the settled outcome (real units/cost) to a journal row. */
export async function settleRoutingDecision(id: string | null, outcome: {status: string; actualUnits?: number | null; costXaf?: number | null}) {
  if (!id) return;
  try {
    const status = ['complete', 'estimated', 'unknown', 'rejected'].includes(outcome.status) ? outcome.status : 'unknown';
    await db().prepare('UPDATE model_routing_journal SET status=?,actual_units=?,cost_xaf=?,settled_at=? WHERE id=? AND status=\'decided\'')
      .bind(status, outcome.actualUnits ?? null, outcome.costXaf ?? null, Date.now(), id).run();
  } catch { /* observability only */ }
}

type EscalationCard = {id: string; version: number; status: string; data: string};

/**
 * Enforce the Puissant approval gate before the provider call. Throws
 * 'escalation_approval_required' with a pending exact card when the user
 * has not approved this ceiling for this conversation yet.
 */
export async function enforceEscalationApproval(ctx: RoutingJournalContext & {userId: string}) {
  if (!escalationNeedsApproval({policy: ctx.policy, modelKey: ctx.selected.key, estimatedUnits: ctx.estimatedUnits})) return;
  const run = await db().prepare('SELECT conversation_id FROM runs WHERE id=? AND workspace_id=?')
    .bind(ctx.runId, ctx.tenant).first<{conversation_id: string}>();
  const conversationId = run?.conversation_id || null;
  const now = Date.now();
  // An approved, unexpired card covering this ceiling authorizes one call.
  const approved = await db().prepare(`SELECT id,version,status,data FROM resources
    WHERE workspace_id=? AND kind='proposal' AND status='approved'
      AND json_extract(data,'$.kind')='model_escalation'
      AND json_extract(data,'$.payload.conversationId') IS ?
      AND CAST(json_extract(data,'$.payload.ceilingUnits') AS INTEGER)>=?
      AND CAST(json_extract(data,'$.payload.expiresAt') AS INTEGER)>?
    ORDER BY created_at LIMIT 1`)
    .bind(ctx.tenant, conversationId, ctx.estimatedUnits, now).first<EscalationCard>();
  if (approved) {
    const data = JSON.parse(approved.data) as Record<string, unknown>;
    const payload = {...(data.payload as Record<string, unknown>), consumedByRunId: ctx.runId, consumedAt: now};
    const claimed = await db().prepare("UPDATE resources SET status='completed',data=?,version=version+1,updated_at=? WHERE id=? AND workspace_id=? AND version=? AND status='approved'")
      .bind(JSON.stringify({...data, payload}), now, approved.id, ctx.tenant, approved.version).run();
    if (claimed.meta.changes) {
      await auditLog(ctx.tenant, ctx.userId, 'model.escalation_consumed', approved.id,
        {runId: ctx.runId, estimatedUnits: ctx.estimatedUnits}).catch(() => undefined);
      return;
    }
  }
  // Reuse a pending card for the same conversation/ceiling instead of
  // stacking duplicates; otherwise create the exact card server-side.
  const pending = await db().prepare(`SELECT id,version,status,data FROM resources
    WHERE workspace_id=? AND kind='proposal' AND status='awaiting_approval'
      AND json_extract(data,'$.kind')='model_escalation'
      AND json_extract(data,'$.payload.conversationId') IS ?
      AND CAST(json_extract(data,'$.payload.ceilingUnits') AS INTEGER)>=?
      AND CAST(json_extract(data,'$.payload.expiresAt') AS INTEGER)>?
    ORDER BY created_at LIMIT 1`)
    .bind(ctx.tenant, conversationId, ctx.estimatedUnits, now).first<EscalationCard>();
  const estimatedCredits = Math.ceil(ctx.estimatedUnits / 100);
  let cardId = pending?.id;
  if (!cardId) {
    const card = await createResource(ctx.tenant, 'proposal', 'Capacité avancée pour cette demande',
      proposalSchema.parse({
        kind: 'model_escalation',
        title: 'Capacité avancée pour cette demande',
        rationale: `Cette demande peut coûter jusqu’à environ ${estimatedCredits} crédits en capacité avancée (au-delà du seuil de ${ESCALATION_APPROVAL_CREDITS} crédits). Autorisez ce plafond exact, puis relancez votre demande : rien n’a été dépensé.`,
        maxCredits: estimatedCredits,
        payload: {
          conversationId,
          ceilingUnits: ctx.estimatedUnits,
          estimatedCredits,
          thresholdCredits: ESCALATION_APPROVAL_CREDITS,
          expiresAt: now + ESCALATION_APPROVAL_TTL_MS,
          requestedByRunId: ctx.runId,
        },
      }), 'awaiting_approval');
    cardId = card.id;
    await auditLog(ctx.tenant, ctx.userId, 'model.escalation_approval_requested', cardId,
      {runId: ctx.runId, estimatedUnits: ctx.estimatedUnits}).catch(() => undefined);
  }
  throw new AppError(
    `Cette étape en capacité avancée peut coûter jusqu’à environ ${estimatedCredits} crédits. Une carte d’autorisation exacte vous attend dans la discussion : validez-la, puis relancez votre demande. Rien n’a été dépensé.`,
    409, 'escalation_approval_required');
}
