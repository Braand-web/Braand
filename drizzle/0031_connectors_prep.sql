-- Lot 6 connecteurs (préparation, flags OFF). Additive only.
-- No feature flag is turned on by this migration:
-- COMPOSIO_ALLOWLIST_ENFORCED, GITHUB_FINE_GRAINED_ENABLED and
-- META_WEBHOOK_ENABLED all stay OFF by default. No secret, token or
-- provider payload is stored here: OAuth states and webhook payloads are
-- kept as SHA-256 hashes only, policy events carry no arguments/results.
--
-- B-28: single-use OAuth states bound to user + workspace + browser.
-- Consumption is DELETE ... RETURNING in lib/github.ts; a replayed,
-- expired or foreign state matches nothing.
CREATE TABLE IF NOT EXISTS connector_oauth_states(
 state_hash TEXT PRIMARY KEY,
 provider TEXT NOT NULL,
 workspace_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 browser_hash TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS connector_oauth_states_expiry
 ON connector_oauth_states(provider,user_id,expires_at);
--> statement-breakpoint
-- B-36: shadow/enforced allowlist journal. One row per classified
-- connector call (toolkit, tool, decision, reason) so a read tool can be
-- promoted to the verified allowlist only from observed evidence.
CREATE TABLE IF NOT EXISTS connector_policy_events(
 id TEXT PRIMARY KEY,
 workspace_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 toolkit TEXT NOT NULL,
 tool_slug TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('allow_read','approval','deny')),
 reason TEXT NOT NULL,
 enforced INTEGER NOT NULL DEFAULT 0 CHECK(enforced IN (0,1)),
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS connector_policy_events_tool
 ON connector_policy_events(toolkit,tool_slug,created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS connector_policy_events_workspace
 ON connector_policy_events(workspace_id,created_at);
--> statement-breakpoint
-- Signed connector webhooks (Meta/WhatsApp prepared): dedup by payload
-- digest, metadata only. Processing stays unimplemented until the flag is
-- enabled after provider registration and review.
CREATE TABLE IF NOT EXISTS connector_webhook_events(
 id TEXT PRIMARY KEY,
 provider TEXT NOT NULL,
 payload_digest TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'received_unprocessed'
  CHECK(status IN ('received_unprocessed','processed','rejected')),
 created_at INTEGER NOT NULL,
 UNIQUE(provider,payload_digest)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS connector_webhook_events_provider
 ON connector_webhook_events(provider,created_at);
