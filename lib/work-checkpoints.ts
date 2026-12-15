import {config, db, uid} from './server';
import {checkpointKey, sanitizeCheckpointState} from './orchestration-policy.mjs';

// Durable, idempotent checkpoints for agent work (lot 4). Behind
// ORCHESTRATION_CHECKPOINTS_ENABLED (default OFF): enable only after
// migration 0027 is applied. A checkpoint write must never break the work
// itself, so failures are swallowed here — the step/event tables remain the
// source of truth, checkpoints are the resume/audit trail on top.
export const checkpointsEnabled = () => config().ORCHESTRATION_CHECKPOINTS_ENABLED === 'true';

export async function recordCheckpoint(workId: string, stepId: string | null, phase: 'step_started' | 'step_completed' | 'step_partial' | 'step_failed' | 'work_state', runId: string | null, state: unknown = {}) {
  if (!checkpointsEnabled()) return {recorded: false, reason: 'disabled' as const};
  try {
    const key = checkpointKey(workId, stepId, phase, runId);
    const result = await db().prepare('INSERT OR IGNORE INTO agent_work_checkpoints(id,work_id,step_id,phase,idempotency_key,state,created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(uid(), workId, stepId, phase, key, JSON.stringify(sanitizeCheckpointState(state)), Date.now()).run();
    return {recorded: !!result.meta.changes, reason: result.meta.changes ? 'inserted' as const : 'duplicate' as const};
  } catch {
    return {recorded: false, reason: 'unavailable' as const};
  }
}

export async function latestCheckpoint(workId: string) {
  if (!checkpointsEnabled()) return null;
  try {
    const row = await db().prepare('SELECT step_id,phase,state,created_at FROM agent_work_checkpoints WHERE work_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1')
      .bind(workId).first<{step_id: string | null; phase: string; state: string; created_at: number}>();
    return row ? {stepId: row.step_id, phase: row.phase, state: JSON.parse(row.state || '{}') as unknown, createdAt: row.created_at} : null;
  } catch {
    return null;
  }
}
