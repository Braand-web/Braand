-- Lot 8 surfaces: voice notes, side chats, editorial Feed, user goals and
-- commitments, server-side library pins (B-65), fine notification
-- preferences + in-app digest, prepared web-push subscriptions.
-- Additive only. No flag is turned on here: FEED_ENABLED and PUSH_ENABLED
-- stay OFF by default (scripts/cloudflare-config.mjs). Push client keys are
-- only stored when PUSH_ENABLED=true and are never returned by the API.
-- Every row is workspace-scoped; personal surfaces also carry owner_id.
CREATE TABLE IF NOT EXISTS library_pins(
 workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,resource_id TEXT NOT NULL,
 created_at INTEGER NOT NULL,PRIMARY KEY(workspace_id,user_id,resource_id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS user_goals(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 owner_id TEXT NOT NULL,title TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'active'
  CHECK(status IN ('active','paused','done','archived')),
 progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 target_date TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS user_goals_owner
 ON user_goals(workspace_id,owner_id,status,updated_at DESC);
--> statement-breakpoint
-- Goal follow-up: progress notes, status changes and dated commitments
-- ("engagements") the digest can surface when they come due.
CREATE TABLE IF NOT EXISTS goal_events(
 id TEXT PRIMARY KEY,goal_id TEXT NOT NULL REFERENCES user_goals(id),
 workspace_id TEXT NOT NULL,actor TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('note','progress','status','commitment','commitment_done')),
 body TEXT NOT NULL DEFAULT '',progress INTEGER,due_at INTEGER,
 created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS goal_events_goal ON goal_events(goal_id,created_at);
--> statement-breakpoint
-- A side chat is a normal conversation resource plus this link row, so the
-- existing chat runtime, isolation and history apply unchanged.
CREATE TABLE IF NOT EXISTS side_chats(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 owner_id TEXT NOT NULL,conversation_id TEXT NOT NULL UNIQUE,
 parent_conversation_id TEXT,topic TEXT NOT NULL DEFAULT '',
 archived INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS side_chats_owner
 ON side_chats(workspace_id,owner_id,archived,updated_at DESC);
--> statement-breakpoint
-- Editorial Feed units, generated in bounded batches (<=5/day/user) from the
-- user's own workspace only. dedupe_key makes a day's generation idempotent.
CREATE TABLE IF NOT EXISTS feed_units(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 owner_id TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,
 body TEXT NOT NULL DEFAULT '',source_ref TEXT,
 status TEXT NOT NULL DEFAULT 'published'
  CHECK(status IN ('published','hidden','saved')),
 dedupe_key TEXT NOT NULL,created_at INTEGER NOT NULL,
 UNIQUE(workspace_id,owner_id,dedupe_key)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS feed_units_owner
 ON feed_units(workspace_id,owner_id,status,created_at DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS notification_preferences(
 workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,category TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('in_app','email','push')),
 enabled INTEGER NOT NULL DEFAULT 0,
 digest TEXT NOT NULL DEFAULT 'none' CHECK(digest IN ('none','daily','weekly')),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(workspace_id,user_id,category,channel)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS user_notifications(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,
 category TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',
 ref TEXT,status TEXT NOT NULL DEFAULT 'unread'
  CHECK(status IN ('unread','read','dismissed')),
 dedupe_key TEXT,created_at INTEGER NOT NULL,read_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_dedupe
 ON user_notifications(workspace_id,user_id,dedupe_key) WHERE dedupe_key IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS user_notifications_inbox
 ON user_notifications(workspace_id,user_id,status,created_at DESC);
--> statement-breakpoint
-- Prepared push: subscription rows only, no sender yet (PUSH_ENABLED OFF).
CREATE TABLE IF NOT EXISTS push_subscriptions(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,
 endpoint_hash TEXT NOT NULL,endpoint TEXT NOT NULL,
 p256dh TEXT NOT NULL,auth_key TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'prepared'
  CHECK(status IN ('prepared','active','revoked')),
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 UNIQUE(workspace_id,user_id,endpoint_hash)
);
--> statement-breakpoint
-- Voice notes over the existing file pipeline. transcript is only filled by
-- browser dictation today; server ASR stays unavailable until an approved,
-- priced transcription model enters the catalogue (Lot 7 honesty rule).
CREATE TABLE IF NOT EXISTS voice_notes(
 id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,
 owner_id TEXT NOT NULL,file_id TEXT,conversation_id TEXT,
 status TEXT NOT NULL DEFAULT 'uploaded'
  CHECK(status IN ('uploaded','transcribed','transcription_unavailable','transcription_planned','failed')),
 transcript TEXT,transcript_source TEXT,language TEXT NOT NULL DEFAULT 'fr',
 duration_ms INTEGER,reason TEXT,
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_notes_owner
 ON voice_notes(workspace_id,owner_id,created_at DESC);
