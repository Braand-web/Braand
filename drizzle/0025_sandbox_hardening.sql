-- B-07/B-08 sandbox hardening. No feature flag is turned on by this migration.
-- code_env is created lazily by lib/code-env.ts on some deployments; create the
-- per-user shape here when absent. When the legacy (workspace+conversation)
-- table already exists, lib/code-env.ts rebuilds it on first use and legacy
-- rows (user_id='') stop being loaded.
CREATE TABLE IF NOT EXISTS code_env (
  workspace_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, conversation_id, user_id)
);
-- Sandbox compute metering reads agent_tool_usage by provider + period.
CREATE INDEX IF NOT EXISTS agent_tool_usage_provider_period
  ON agent_tool_usage(provider, workspace_id, created_at);
