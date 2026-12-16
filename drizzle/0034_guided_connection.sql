-- Connexion guidée avec reprise automatique : tâches de connexion en attente
-- (lien Composio ou code GitHub device flow) que Braand surveille lui-même
-- pour reprendre la tâche dès la connexion détectée, sans confirmation de
-- l'utilisateur. Additif uniquement.
--
-- Aucun token n'est stocké ici : le token GitHub obtenu va dans
-- github_connections (scellé, comme le flux OAuth existant) et les tokens
-- Composio restent chez Composio. device_code_sealed est le device_code
-- GitHub chiffré par seal() (lib/server), effacé dès la connexion, le refus
-- ou l'expiration. Le journal ne contient aucun secret.
CREATE TABLE IF NOT EXISTS pending_connection_tasks(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('github','composio')),
  toolkit TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  resume_prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK(status IN ('waiting','connected','expired','failed','resumed')),
  user_code TEXT,
  device_code_sealed TEXT,
  verification_url TEXT,
  expires_at INTEGER,
  poll_interval_seconds INTEGER NOT NULL DEFAULT 5,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER,
  resumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS pending_connection_tasks_owner
  ON pending_connection_tasks(workspace_id, user_id, status, created_at);
CREATE INDEX IF NOT EXISTS pending_connection_tasks_conversation
  ON pending_connection_tasks(workspace_id, user_id, conversation_id, status);

-- Journal connexion + reprise (métadonnées seulement, jamais de secret,
-- jamais de code/token : fournisseur, toolkit, événement, horodatage).
CREATE TABLE IF NOT EXISTS guided_connection_events(
  id TEXT PRIMARY KEY,
  pending_id TEXT NOT NULL REFERENCES pending_connection_tasks(id),
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  toolkit TEXT NOT NULL,
  event TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS guided_connection_events_pending
  ON guided_connection_events(pending_id, created_at);
CREATE INDEX IF NOT EXISTS guided_connection_events_owner
  ON guided_connection_events(workspace_id, user_id, created_at);
