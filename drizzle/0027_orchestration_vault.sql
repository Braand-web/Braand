-- Lots 4+5 (orchestration + coffre). Additive only; every feature that reads
-- or writes these objects stays behind a flag that defaults OFF
-- (ORCHESTRATION_CHECKPOINTS_ENABLED, BACKUP_RETENTION_ENABLED), so applying
-- this migration changes no behaviour on its own.
--
-- Idempotent checkpoints: one row per (work, step, phase, run). Replaying a
-- tick after a crash re-inserts the same key and is a no-op, which is what
-- makes resume-from-checkpoint safe to retry. State is sanitized server-side
-- (secret-looking keys dropped, bounded size) before it lands here.
CREATE TABLE IF NOT EXISTS agent_work_checkpoints (
 id TEXT PRIMARY KEY,
 work_id TEXT NOT NULL REFERENCES agent_work(id),
 step_id TEXT,
 phase TEXT NOT NULL CHECK(phase IN ('step_started','step_completed','step_partial','step_failed','work_state')),
 idempotency_key TEXT NOT NULL UNIQUE,
 state TEXT NOT NULL DEFAULT '{}',
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS agent_work_checkpoint_cursor ON agent_work_checkpoints(work_id,created_at);
--> statement-breakpoint
-- B-12: track the SQL snapshot size (the restore ceiling applies to it, not
-- to total stored bytes incl. media) so capacity can alert at 70% before the
-- hard limit kills the backup; pruned_at records retention without deleting
-- the registry row (status CHECK only allows 'completed').
ALTER TABLE operations_backups ADD COLUMN database_bytes INTEGER;
--> statement-breakpoint
ALTER TABLE operations_backups ADD COLUMN pruned_at INTEGER;
