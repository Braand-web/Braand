-- Lot 7: registry of user-created tools (skills, custom API/MCP connectors,
-- workflows/scripts, widgets/spaces). Draft-only until the hardened sandbox
-- runtime (lot 2) proves execution guardrails; feature flag
-- TOOLS_REGISTRY_ENABLED stays OFF by default. Permissions are declared here
-- and enforced by the platform runtime, never by the tool itself.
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
CREATE INDEX IF NOT EXISTS tools_registry_workspace ON tools_registry(workspace_id,state);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_runs_tool ON tool_runs(tool_id,created_at);
