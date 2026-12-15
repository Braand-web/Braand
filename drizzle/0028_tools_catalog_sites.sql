-- Lot 7: governed runtime for user-created tools (on the 0024 registry),
-- site publication history (rollback), prepared site orders (SasPay intent
-- only, no payment call, flag OFF) and media pipeline jobs. Additive only.
-- No feature flag is turned on by this migration:
-- TOOLS_REGISTRY_ENABLED, SITE_ORDERS_ENABLED and MEDIA_PIPELINE_ENABLED
-- all stay OFF by default. Secrets never live here: connector keys stay in
-- the vault, referenced by tool_versions.vault_ref.
CREATE TABLE IF NOT EXISTS tools_registry(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 owner_id TEXT NOT NULL,scope TEXT NOT NULL CHECK(scope IN ('personal','workspace')),
 kind TEXT NOT NULL CHECK(kind IN ('skill','connector','workflow','widget')),
 slug TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
 permissions TEXT NOT NULL DEFAULT '["read"]',
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','testing','active','disabled','revoked')),
 current_version INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 UNIQUE(workspace_id,slug)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tool_versions(
 id TEXT PRIMARY KEY,tool_id TEXT NOT NULL REFERENCES tools_registry(id),
 version INTEGER NOT NULL,definition TEXT NOT NULL,
 vault_ref TEXT,created_at INTEGER NOT NULL,UNIQUE(tool_id,version)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tool_runs(
 id TEXT PRIMARY KEY,tool_id TEXT NOT NULL REFERENCES tools_registry(id),
 workspace_id TEXT NOT NULL,actor TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('running','succeeded','failed','blocked')),
 cost_credits REAL NOT NULL DEFAULT 0,summary TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL,finished_at INTEGER
);
--> statement-breakpoint
-- Governance columns on the 0024 registry. SQLite has no ADD COLUMN IF NOT
-- EXISTS: the runtime (lib/tools-runtime.ts) adds each column only when
-- PRAGMA table_info shows it missing, so this file stays replayable on a
-- database where 0024 already ran. The statements below document the shape;
-- they are executed by the runtime guard, not blindly.
-- ALTER TABLE tools_registry ADD COLUMN test_status TEXT NOT NULL DEFAULT 'untested';
-- ALTER TABLE tools_registry ADD COLUMN tested_at INTEGER;
-- ALTER TABLE tools_registry ADD COLUMN test_summary TEXT NOT NULL DEFAULT '';
-- ALTER TABLE tools_registry ADD COLUMN approved_by TEXT;
-- ALTER TABLE tools_registry ADD COLUMN approved_at INTEGER;
-- ALTER TABLE tools_registry ADD COLUMN revoked_by TEXT;
-- ALTER TABLE tools_registry ADD COLUMN revoked_at INTEGER;
-- ALTER TABLE tool_runs ADD COLUMN permissions TEXT NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS tool_events(
 id TEXT PRIMARY KEY,tool_id TEXT NOT NULL REFERENCES tools_registry(id),
 workspace_id TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,
 detail TEXT NOT NULL DEFAULT '{}',created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_events_tool ON tool_events(tool_id,created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tools_registry_workspace ON tools_registry(workspace_id,state);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_runs_tool ON tool_runs(tool_id,created_at);
--> statement-breakpoint
-- Immutable history of what was live, so rollback repoints live_digest to a
-- previously approved digest instead of republishing unapproved content.
CREATE TABLE IF NOT EXISTS site_publication_versions(
 id TEXT PRIMARY KEY,publication_id TEXT NOT NULL,resource_id TEXT NOT NULL,
 workspace_id TEXT NOT NULL,slug TEXT NOT NULL,digest TEXT NOT NULL,
 resource_version INTEGER NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('publish','rollback','suspend')),
 actor TEXT NOT NULL,created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS site_publication_versions_resource
 ON site_publication_versions(resource_id,created_at);
--> statement-breakpoint
-- Prepared orders for published sites. Intent only: no SasPay call, no
-- secret, no amount moves until SITE_ORDERS_ENABLED and a verified webhook
-- flow ship. Amounts are integer XAF (FCFA), never floats.
CREATE TABLE IF NOT EXISTS site_orders(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 publication_id TEXT NOT NULL,resource_id TEXT NOT NULL,slug TEXT NOT NULL,
 item TEXT NOT NULL,amount_xaf INTEGER NOT NULL CHECK(amount_xaf>0),
 currency TEXT NOT NULL DEFAULT 'XAF',
 status TEXT NOT NULL DEFAULT 'prepared'
  CHECK(status IN ('prepared','awaiting_payment','paid','failed','cancelled')),
 provider_ref TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS site_orders_workspace ON site_orders(workspace_id,created_at);
--> statement-breakpoint
-- Media pipeline jobs over existing adapters (render service, fal catalog).
-- credits is NULL until a verified tariff prices the job: never estimated.
CREATE TABLE IF NOT EXISTS media_pipeline_jobs(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 file_id TEXT,plan TEXT NOT NULL,ops TEXT NOT NULL,steps TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'planned'
  CHECK(status IN ('planned','blocked','approved','running','succeeded','failed')),
 credits INTEGER,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS media_pipeline_jobs_workspace
 ON media_pipeline_jobs(workspace_id,created_at);
