-- Lot évals/légal (B-13, B-18, support dans l'app). Additive only.
-- Support tickets: one row per ticket, messages appended. No secret is ever
-- stored here; the API rejects credential-shaped content before insert.
CREATE TABLE IF NOT EXISTS support_tickets(
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 workspace_id TEXT NOT NULL,
 organization_id TEXT NOT NULL,
 category TEXT NOT NULL CHECK(category IN ('compte','paiement','remboursement','credits','technique','confidentialite','autre')),
 subject TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','answered','closed')),
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','urgent')),
 first_response_due_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 closed_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS support_tickets_user ON support_tickets(user_id,created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS support_tickets_status ON support_tickets(status,first_response_due_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS support_messages(
 id TEXT PRIMARY KEY,
 ticket_id TEXT NOT NULL REFERENCES support_tickets(id),
 author TEXT NOT NULL CHECK(author IN ('user','support')),
 body TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS support_messages_ticket ON support_messages(ticket_id,created_at);
--> statement-breakpoint
-- Account deletion receipts (B-13). Deliberately carries NO user identifier:
-- the receipt id is handed to the user once, retained categories are named
-- (financial records that immutable triggers / accounting duties keep), and
-- nothing here can be joined back to the deleted account.
CREATE TABLE IF NOT EXISTS account_deletions(
 id TEXT PRIMARY KEY,
 status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed','partial')),
 retained TEXT NOT NULL DEFAULT '[]',
 deleted_tables TEXT NOT NULL DEFAULT '{}',
 files_deleted INTEGER NOT NULL DEFAULT 0,
 files_failed INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,
 completed_at INTEGER
);
