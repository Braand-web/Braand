-- Lot gates/routing : limites applicatives (B-32) et journal de routage
-- deux cerveaux. Aucun contenu utilisateur, prompt ou secret dans ces tables :
-- buckets hachés pour les limites, métadonnées de décision pour le journal.
CREATE TABLE IF NOT EXISTS api_rate_limits(
  bucket TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS model_routing_journal(
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  hold_id TEXT NOT NULL,
  brain TEXT NOT NULL,
  model_key TEXT,
  task TEXT,
  tier TEXT,
  rule TEXT NOT NULL,
  escalation_reason TEXT,
  input_estimate INTEGER,
  estimated_units INTEGER,
  approval_required INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'decided',
  actual_units INTEGER,
  cost_xaf INTEGER,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);
CREATE INDEX IF NOT EXISTS model_routing_journal_run ON model_routing_journal(run_id, created_at);
