-- Human approval requests raised by the code mode (network tools). The table
-- is the authoritative, single-use decision record; a mirrored resource of
-- kind 'code_access' carries the same state to the conversation UI.
CREATE TABLE IF NOT EXISTS code_access_requests(
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL,
	conversation_id TEXT NOT NULL,
	work_id TEXT NOT NULL,
	tool TEXT NOT NULL,
	input_hash TEXT NOT NULL,
	input_summary TEXT NOT NULL,
	status TEXT DEFAULT 'awaiting_approval' NOT NULL,
	expires_at INTEGER NOT NULL,
	decided_by TEXT,
	decided_at INTEGER,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL,
	FOREIGN KEY (id) REFERENCES resources(id) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS code_access_claim ON code_access_requests(workspace_id, work_id, input_hash, status);
CREATE INDEX IF NOT EXISTS code_access_conversation ON code_access_requests(workspace_id, conversation_id, status);
