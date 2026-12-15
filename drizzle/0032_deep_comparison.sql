-- Comparaison profonde (lot/comparaison-profonde) : latence par modèle et
-- liens de partage expirants. Additif uniquement, aucune table existante touchée.
CREATE TABLE IF NOT EXISTS model_latency_samples (
  id TEXT PRIMARY KEY,
  model TEXT NOT NULL,
  provider TEXT,
  duration_ms INTEGER NOT NULL,
  first_text_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'complete',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS model_latency_model_time ON model_latency_samples (model, created_at);
CREATE INDEX IF NOT EXISTS model_latency_time ON model_latency_samples (created_at);

CREATE TABLE IF NOT EXISTS file_share_links (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  file_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS file_share_workspace ON file_share_links (workspace_id, file_id);
CREATE INDEX IF NOT EXISTS file_share_expiry ON file_share_links (expires_at);
