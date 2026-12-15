-- Lot 3 structured memory + nightly loop. Additive only; the loop stays OFF
-- until MEMORY_NIGHT_ENABLED=true is set in the environment.
-- Typed memory itself lives in resources.data (category/provenance/confidence),
-- so no column change is needed. This table is the nightly journal and the
-- idempotency claim: one row per workspace per UTC day, inserted before any
-- candidate/idea/report is derived, so repeated platform-tick runs (or a
-- crash mid-run) can never duplicate a night's work.
CREATE TABLE IF NOT EXISTS memory_night_runs (
  workspace_id TEXT NOT NULL,
  run_date TEXT NOT NULL,
  report_id TEXT NOT NULL,
  credits_used INTEGER NOT NULL DEFAULT 0,
  credit_cap INTEGER NOT NULL DEFAULT 0,
  candidates INTEGER NOT NULL DEFAULT 0,
  ideas INTEGER NOT NULL DEFAULT 0,
  proposed_pending INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, run_date)
);
-- Nightly scan: recent saved/proposed knowledge per workspace.
CREATE INDEX IF NOT EXISTS resources_knowledge_status_updated
  ON resources(workspace_id, kind, status, updated_at DESC);
