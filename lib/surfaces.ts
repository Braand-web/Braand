// Lot 8 surfaces — server side. Voice notes, side chats, Feed (flag OFF),
// user goals + commitments, server library pins (B-65), fine notification
// preferences + in-app digest, prepared push (flag OFF).
// Isolation: every query is workspace-scoped and personal surfaces are also
// owner-scoped. SasPay/auth untouched; no secret is read or returned here
// (push client keys are write-only and only stored when PUSH_ENABLED=true).
import {z} from 'zod';
import {config, db, uid, auditLog, createResource, getResource} from './server';
import {AppError} from './core.mjs';
import type {BillingIdentity} from './billing';
import {latestMemoryReport} from './memory-night';
import {falCatalog, falAvailability} from './providers';
import {planMediaPipeline} from './media-pipeline.mjs';
import {
  NOTIFICATION_CATEGORIES, NOTIFICATION_CHANNELS, DIGEST_MODES, GOAL_STATUSES,
  mergeNotificationPreferences, preferenceAllows, notificationDigest,
  clampProgress, dueCommitments, deriveFeedUnits, voiceCapability,
} from './surfaces-core.mjs';

export const feedEnabled = () => config().FEED_ENABLED === 'true';
export const pushEnabled = () => config().PUSH_ENABLED === 'true';

// Runtime guard mirroring drizzle/0029_surfaces_voice.sql so a deploy that
// lands before the migration degrades to working tables, never a crash.
const DDL = [
  `CREATE TABLE IF NOT EXISTS library_pins(workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,resource_id TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(workspace_id,user_id,resource_id))`,
  `CREATE TABLE IF NOT EXISTS user_goals(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,owner_id TEXT NOT NULL,title TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','done','archived')),progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),target_date TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS goal_events(id TEXT PRIMARY KEY,goal_id TEXT NOT NULL,workspace_id TEXT NOT NULL,actor TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('note','progress','status','commitment','commitment_done')),body TEXT NOT NULL DEFAULT '',progress INTEGER,due_at INTEGER,created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS side_chats(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,owner_id TEXT NOT NULL,conversation_id TEXT NOT NULL UNIQUE,parent_conversation_id TEXT,topic TEXT NOT NULL DEFAULT '',archived INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS feed_units(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,owner_id TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',source_ref TEXT,status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden','saved')),dedupe_key TEXT NOT NULL,created_at INTEGER NOT NULL,UNIQUE(workspace_id,owner_id,dedupe_key))`,
  `CREATE TABLE IF NOT EXISTS notification_preferences(workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,category TEXT NOT NULL,channel TEXT NOT NULL CHECK(channel IN ('in_app','email','push')),enabled INTEGER NOT NULL DEFAULT 0,digest TEXT NOT NULL DEFAULT 'none' CHECK(digest IN ('none','daily','weekly')),updated_at INTEGER NOT NULL,PRIMARY KEY(workspace_id,user_id,category,channel))`,
  `CREATE TABLE IF NOT EXISTS user_notifications(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,category TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',ref TEXT,status TEXT NOT NULL DEFAULT 'unread' CHECK(status IN ('unread','read','dismissed')),dedupe_key TEXT,created_at INTEGER NOT NULL,read_at INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_dedupe ON user_notifications(workspace_id,user_id,dedupe_key) WHERE dedupe_key IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,user_id TEXT NOT NULL,endpoint_hash TEXT NOT NULL,endpoint TEXT NOT NULL,p256dh TEXT NOT NULL,auth_key TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'prepared' CHECK(status IN ('prepared','active','revoked')),created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,UNIQUE(workspace_id,user_id,endpoint_hash))`,
  `CREATE TABLE IF NOT EXISTS voice_notes(id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,organization_id TEXT NOT NULL,owner_id TEXT NOT NULL,file_id TEXT,conversation_id TEXT,status TEXT NOT NULL DEFAULT 'uploaded' CHECK(status IN ('uploaded','transcribed','transcription_unavailable','transcription_planned','failed')),transcript TEXT,transcript_source TEXT,language TEXT NOT NULL DEFAULT 'fr',duration_ms INTEGER,reason TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)`,
];
let ensured: Promise<void> | null = null;
function ensureTables() {
  ensured ??= db().batch(DDL.map((sql) => db().prepare(sql))).then(() => undefined);
  return ensured;
}
const now = () => Date.now();
const id = z.string().min(1).max(160);

/* ---------------- Library pins (B-65, server-synced) ---------------- */

export async function listLibraryPins(who: BillingIdentity) {
  await ensureTables();
  const rows = await db().prepare('SELECT resource_id,created_at FROM library_pins WHERE workspace_id=? AND user_id=? ORDER BY created_at DESC LIMIT 200')
    .bind(who.tenant, who.user.userId).all<{resource_id: string; created_at: number}>();
  return {pins: rows.results.map((row) => row.resource_id)};
}

const pinInput = z.object({resourceId: id, pinned: z.boolean()}).strict();
export async function setLibraryPin(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = pinInput.parse(raw);
  // The pinned resource must exist in this workspace (no cross-tenant pins).
  const resource = await getResource(who.tenant, input.resourceId);
  if (resource.status === 'deleted') throw new AppError('Ressource introuvable.', 404);
  if (input.pinned) {
    await db().prepare('INSERT OR IGNORE INTO library_pins(workspace_id,user_id,resource_id,created_at) VALUES (?,?,?,?)')
      .bind(who.tenant, who.user.userId, input.resourceId, now()).run();
  } else {
    await db().prepare('DELETE FROM library_pins WHERE workspace_id=? AND user_id=? AND resource_id=?')
      .bind(who.tenant, who.user.userId, input.resourceId).run();
  }
  return listLibraryPins(who);
}

/** One-shot migration of device-local pins (B-65): unknown ids are skipped. */
const pinSyncInput = z.object({resourceIds: z.array(id).max(200)}).strict();
export async function syncLibraryPins(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = pinSyncInput.parse(raw);
  let imported = 0;
  for (const resourceId of [...new Set(input.resourceIds)]) {
    const exists = await db().prepare("SELECT 1 x FROM resources WHERE id=? AND workspace_id=? AND status!='deleted'")
      .bind(resourceId, who.tenant).first();
    if (!exists) continue;
    const result = await db().prepare('INSERT OR IGNORE INTO library_pins(workspace_id,user_id,resource_id,created_at) VALUES (?,?,?,?)')
      .bind(who.tenant, who.user.userId, resourceId, now()).run();
    imported += result.meta.changes ? 1 : 0;
  }
  return {...await listLibraryPins(who), imported};
}

/* ---------------- Goals + commitments ---------------- */

type GoalRow = {id: string; title: string; detail: string; status: string; progress: number; target_date: string | null; created_at: number; updated_at: number};
const goalView = (row: GoalRow) => ({id: row.id, title: row.title, detail: row.detail, status: row.status, progress: row.progress, targetDate: row.target_date, createdAt: row.created_at, updatedAt: row.updated_at});

export async function listGoals(who: BillingIdentity) {
  await ensureTables();
  const goals = await db().prepare('SELECT * FROM user_goals WHERE workspace_id=? AND owner_id=? ORDER BY CASE status WHEN \'active\' THEN 0 WHEN \'paused\' THEN 1 ELSE 2 END,updated_at DESC LIMIT 100')
    .bind(who.tenant, who.user.userId).all<GoalRow>();
  const events = await db().prepare('SELECT e.* FROM goal_events e JOIN user_goals g ON g.id=e.goal_id WHERE e.workspace_id=? AND g.owner_id=? ORDER BY e.created_at DESC LIMIT 200')
    .bind(who.tenant, who.user.userId).all<{id: string; goal_id: string; kind: string; body: string; progress: number | null; due_at: number | null; created_at: number}>();
  return {
    goals: goals.results.map(goalView),
    events: events.results.map((e) => ({id: e.id, goalId: e.goal_id, kind: e.kind, body: e.body, progress: e.progress, dueAt: e.due_at, createdAt: e.created_at})),
    dueCommitments: dueCommitments(events.results),
  };
}

const goalInput = z.discriminatedUnion('action', [
  z.object({action: z.literal('create'), title: z.string().trim().min(1).max(200), detail: z.string().max(2000).default(''), targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null)}).strict(),
  z.object({action: z.literal('update'), id, title: z.string().trim().min(1).max(200).optional(), detail: z.string().max(2000).optional(), status: z.enum(GOAL_STATUSES as unknown as [string, ...string[]]).optional(), progress: z.number().min(0).max(100).optional(), targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()}).strict(),
  z.object({action: z.literal('note'), id, body: z.string().trim().min(1).max(2000)}).strict(),
  z.object({action: z.literal('commitment'), id, body: z.string().trim().min(1).max(500), dueAt: z.number().int().positive()}).strict(),
  z.object({action: z.literal('commitment_done'), id, eventId: id}).strict(),
]);

async function ownedGoal(who: BillingIdentity, goalId: string) {
  const row = await db().prepare('SELECT * FROM user_goals WHERE id=? AND workspace_id=? AND owner_id=?')
    .bind(goalId, who.tenant, who.user.userId).first<GoalRow>();
  if (!row) throw new AppError('Objectif introuvable.', 404);
  return row;
}

export async function mutateGoal(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = goalInput.parse(raw);
  const at = now();
  if (input.action === 'create') {
    const goalId = uid();
    await db().batch([
      db().prepare('INSERT INTO user_goals(id,workspace_id,organization_id,owner_id,title,detail,status,progress,target_date,created_at,updated_at) VALUES (?,?,?,?,?,?,\'active\',0,?,?,?)')
        .bind(goalId, who.tenant, who.organization, who.user.userId, input.title, input.detail, input.targetDate, at, at),
      db().prepare('INSERT INTO goal_events(id,goal_id,workspace_id,actor,kind,body,created_at) VALUES (?,?,?,?,?,?,?)')
        .bind(uid(), goalId, who.tenant, who.user.userId, 'note', 'Objectif créé.', at),
    ]);
    await auditLog(who.tenant, who.user.userId, 'goal.create', goalId);
    return listGoals(who);
  }
  const goal = await ownedGoal(who, input.id);
  if (input.action === 'update') {
    const progress = input.progress === undefined ? goal.progress : clampProgress(input.progress);
    const status = input.status ?? (progress >= 100 && goal.status === 'active' ? 'done' : goal.status);
    await db().batch([
      db().prepare('UPDATE user_goals SET title=?,detail=?,status=?,progress=?,target_date=?,updated_at=? WHERE id=? AND workspace_id=? AND owner_id=?')
        .bind(input.title ?? goal.title, input.detail ?? goal.detail, status, progress,
          input.targetDate === undefined ? goal.target_date : input.targetDate, at, goal.id, who.tenant, who.user.userId),
      db().prepare('INSERT INTO goal_events(id,goal_id,workspace_id,actor,kind,body,progress,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .bind(uid(), goal.id, who.tenant, who.user.userId,
          status !== goal.status ? 'status' : 'progress',
          status !== goal.status ? `Statut : ${status}.` : `Progression : ${progress} %.`, progress, at),
    ]);
  } else if (input.action === 'note') {
    await db().prepare('INSERT INTO goal_events(id,goal_id,workspace_id,actor,kind,body,created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(uid(), goal.id, who.tenant, who.user.userId, 'note', input.body, at).run();
  } else if (input.action === 'commitment') {
    await db().prepare('INSERT INTO goal_events(id,goal_id,workspace_id,actor,kind,body,due_at,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(uid(), goal.id, who.tenant, who.user.userId, 'commitment', input.body, input.dueAt, at).run();
  } else {
    // commitment_done references the commitment event id in body (see core).
    const event = await db().prepare("SELECT id FROM goal_events WHERE id=? AND goal_id=? AND workspace_id=? AND kind='commitment'")
      .bind(input.eventId, goal.id, who.tenant).first();
    if (!event) throw new AppError('Engagement introuvable.', 404);
    await db().prepare('INSERT INTO goal_events(id,goal_id,workspace_id,actor,kind,body,created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(uid(), goal.id, who.tenant, who.user.userId, 'commitment_done', input.eventId, at).run();
  }
  await auditLog(who.tenant, who.user.userId, 'goal.' + input.action, goal.id);
  return listGoals(who);
}

/* ---------------- Side chats ---------------- */

export async function listSideChats(who: BillingIdentity) {
  await ensureTables();
  const rows = await db().prepare(`SELECT s.id,s.conversation_id,s.parent_conversation_id,s.topic,s.archived,s.created_at,s.updated_at,r.title
    FROM side_chats s JOIN resources r ON r.id=s.conversation_id AND r.workspace_id=s.workspace_id
    WHERE s.workspace_id=? AND s.owner_id=? AND r.status!='deleted' ORDER BY s.archived,s.updated_at DESC LIMIT 100`)
    .bind(who.tenant, who.user.userId)
    .all<{id: string; conversation_id: string; parent_conversation_id: string | null; topic: string; archived: number; title: string; created_at: number; updated_at: number}>();
  return {sideChats: rows.results.map((row) => ({id: row.id, conversationId: row.conversation_id, parentConversationId: row.parent_conversation_id, topic: row.topic, title: row.title, archived: Boolean(row.archived), createdAt: row.created_at, updatedAt: row.updated_at}))};
}

const sideChatInput = z.discriminatedUnion('action', [
  z.object({action: z.literal('create'), topic: z.string().trim().min(1).max(200), parentConversationId: id.optional()}).strict(),
  z.object({action: z.literal('archive'), id, archived: z.boolean()}).strict(),
]);
export async function mutateSideChat(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = sideChatInput.parse(raw);
  const at = now();
  if (input.action === 'create') {
    if (input.parentConversationId) {
      const parent = await getResource(who.tenant, input.parentConversationId);
      if (parent.kind !== 'conversation' || parent.status === 'deleted') throw new AppError('Discussion parente introuvable.', 404);
    }
    const conversation = await createResource(who.tenant, 'conversation', input.topic,
      {sideChat: true, ownerId: who.user.userId, parentConversationId: input.parentConversationId ?? null, topic: input.topic}, 'saved');
    const sideId = uid();
    await db().prepare('INSERT INTO side_chats(id,workspace_id,organization_id,owner_id,conversation_id,parent_conversation_id,topic,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(sideId, who.tenant, who.organization, who.user.userId, conversation.id, input.parentConversationId ?? null, input.topic, at, at).run();
    await auditLog(who.tenant, who.user.userId, 'side_chat.create', conversation.id);
    return {...await listSideChats(who), created: {id: sideId, conversationId: conversation.id}};
  }
  const result = await db().prepare('UPDATE side_chats SET archived=?,updated_at=? WHERE id=? AND workspace_id=? AND owner_id=?')
    .bind(input.archived ? 1 : 0, at, input.id, who.tenant, who.user.userId).run();
  if (!result.meta.changes) throw new AppError('Discussion annexe introuvable.', 404);
  return listSideChats(who);
}

/* ---------------- Feed (flag OFF by default) ---------------- */

export async function listFeed(who: BillingIdentity) {
  await ensureTables();
  if (!feedEnabled()) return {enabled: false, units: [], note: 'Le fil éditorial n’est pas encore activé sur cet espace.'};
  const rows = await db().prepare("SELECT id,kind,title,body,source_ref,status,created_at FROM feed_units WHERE workspace_id=? AND owner_id=? AND status!='hidden' ORDER BY created_at DESC, rowid DESC LIMIT 50")
    .bind(who.tenant, who.user.userId)
    .all<{id: string; kind: string; title: string; body: string; source_ref: string | null; status: string; created_at: number}>();
  return {enabled: true, units: rows.results.map((row) => ({id: row.id, kind: row.kind, title: row.title, body: row.body, sourceRef: row.source_ref, status: row.status, createdAt: row.created_at}))};
}

export async function generateFeed(who: BillingIdentity) {
  await ensureTables();
  if (!feedEnabled()) throw new AppError('Le fil éditorial n’est pas activé.', 403, 'feed_disabled');
  const [goals, report, ideas] = await Promise.all([
    db().prepare("SELECT id,title,detail,status,progress FROM user_goals WHERE workspace_id=? AND owner_id=? AND status='active' ORDER BY updated_at DESC LIMIT 3")
      .bind(who.tenant, who.user.userId).all<{id: string; title: string; detail: string; status: string; progress: number}>(),
    latestMemoryReport(who.tenant).catch(() => null),
    db().prepare("SELECT id,title,data FROM resources WHERE workspace_id=? AND kind='idea' AND status='proposed' ORDER BY created_at DESC LIMIT 2")
      .bind(who.tenant).all<{id: string; title: string; data: string}>(),
  ]);
  const units = deriveFeedUnits({
    goals: goals.results,
    report: report ? {id: report.id, title: report.title, summary: typeof (report as Record<string, unknown>).summary === 'string' ? String((report as Record<string, unknown>).summary) : ''} : null,
    ideas: ideas.results.map((idea) => {
      let body = '';
      try { const data = JSON.parse(idea.data) as Record<string, unknown>; body = typeof data.content === 'string' ? data.content : ''; } catch { /* keep title only */ }
      return {id: idea.id, title: idea.title, body};
    }),
  });
  let created = 0;
  for (const unit of units) {
    const result = await db().prepare('INSERT OR IGNORE INTO feed_units(id,workspace_id,organization_id,owner_id,kind,title,body,source_ref,dedupe_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(uid(), who.tenant, who.organization, who.user.userId, unit.kind, unit.title, unit.body, unit.sourceRef, unit.dedupeKey, now()).run();
    created += result.meta.changes ? 1 : 0;
  }
  await auditLog(who.tenant, who.user.userId, 'feed.generate', who.tenant, {created});
  return {...await listFeed(who), created, note: 'Synthèse bornée de votre espace (objectifs, rapport, idées) — aucun crédit modèle consommé.'};
}

const feedUnitInput = z.object({id, status: z.enum(['published', 'hidden', 'saved'])}).strict();
export async function mutateFeedUnit(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  if (!feedEnabled()) throw new AppError('Le fil éditorial n’est pas activé.', 403, 'feed_disabled');
  const input = feedUnitInput.parse(raw);
  const result = await db().prepare('UPDATE feed_units SET status=? WHERE id=? AND workspace_id=? AND owner_id=?')
    .bind(input.status, input.id, who.tenant, who.user.userId).run();
  if (!result.meta.changes) throw new AppError('Unité introuvable.', 404);
  return listFeed(who);
}

/* ---------------- Notifications: preferences + digest ---------------- */

export async function notificationState(who: BillingIdentity) {
  await ensureTables();
  const [stored, inbox] = await Promise.all([
    db().prepare('SELECT category,channel,enabled,digest FROM notification_preferences WHERE workspace_id=? AND user_id=?')
      .bind(who.tenant, who.user.userId).all<{category: string; channel: string; enabled: number; digest: string}>(),
    db().prepare('SELECT id,category,title,body,ref,status,created_at FROM user_notifications WHERE workspace_id=? AND user_id=? AND status!=\'dismissed\' ORDER BY created_at DESC LIMIT 100')
      .bind(who.tenant, who.user.userId).all<{id: string; category: string; title: string; body: string; ref: string | null; status: string; created_at: number}>(),
  ]);
  return {
    categories: NOTIFICATION_CATEGORIES,
    channels: NOTIFICATION_CHANNELS,
    preferences: mergeNotificationPreferences(stored.results),
    notifications: inbox.results.map((row) => ({id: row.id, category: row.category, title: row.title, body: row.body, ref: row.ref, status: row.status, createdAt: row.created_at})),
    digest: notificationDigest(inbox.results),
    push: {enabled: pushEnabled(), vapidPublicKey: pushEnabled() ? (config().PUSH_VAPID_PUBLIC_KEY || null) : null,
      note: pushEnabled() ? (config().PUSH_VAPID_PUBLIC_KEY ? 'Notifications push actives sur cet appareil après activation.' : 'Notifications push en cours d’activation sur le serveur.') : 'Notifications push non activées sur cet espace.'},
  };
}

const preferenceInput = z.object({
  preferences: z.array(z.object({
    category: z.enum(NOTIFICATION_CATEGORIES.map((c) => c.id) as [string, ...string[]]),
    channel: z.enum(NOTIFICATION_CHANNELS as unknown as [string, ...string[]]),
    enabled: z.boolean(),
    digest: z.enum(DIGEST_MODES as unknown as [string, ...string[]]),
  }).strict()).max(18),
}).strict();
export async function saveNotificationPreferences(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = preferenceInput.parse(raw);
  const at = now();
  await db().batch(input.preferences.map((pref) => db().prepare(
    `INSERT INTO notification_preferences(workspace_id,user_id,category,channel,enabled,digest,updated_at) VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(workspace_id,user_id,category,channel) DO UPDATE SET enabled=excluded.enabled,digest=excluded.digest,updated_at=excluded.updated_at`)
    .bind(who.tenant, who.user.userId, pref.category, pref.channel, pref.enabled ? 1 : 0, pref.digest, at)));
  await auditLog(who.tenant, who.user.userId, 'notifications.preferences', who.user.userId, {count: input.preferences.length});
  return notificationState(who);
}

const notificationAction = z.discriminatedUnion('action', [
  z.object({action: z.literal('read'), id}).strict(),
  z.object({action: z.literal('dismiss'), id}).strict(),
  z.object({action: z.literal('read_all')}).strict(),
]);
export async function mutateNotification(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = notificationAction.parse(raw);
  const at = now();
  if (input.action === 'read_all') {
    await db().prepare("UPDATE user_notifications SET status='read',read_at=? WHERE workspace_id=? AND user_id=? AND status='unread'")
      .bind(at, who.tenant, who.user.userId).run();
  } else {
    const result = await db().prepare('UPDATE user_notifications SET status=?,read_at=? WHERE id=? AND workspace_id=? AND user_id=?')
      .bind(input.action === 'read' ? 'read' : 'dismissed', at, input.id, who.tenant, who.user.userId).run();
    if (!result.meta.changes) throw new AppError('Notification introuvable.', 404);
  }
  return notificationState(who);
}

/**
 * Enqueue a notification only when the user's fine preferences allow it,
 * per channel. Dedupe-keyed so repeated ticks never spam (a duplicate
 * in-app row also suppresses the push). Push delivery (RFC 8291/8292,
 * lib/push-sender.mjs) runs only when PUSH_ENABLED and the VAPID keypair
 * are provisioned and the user's push preference allows the category;
 * dead subscriptions (404/410) are revoked. Email stays with the
 * existing operational outbox.
 */
export async function enqueueUserNotification(who: {tenant: string; userId: string}, input: {category: string; title: string; body?: string; ref?: string; dedupeKey?: string}) {
  await ensureTables();
  const stored = await db().prepare('SELECT category,channel,enabled,digest FROM notification_preferences WHERE workspace_id=? AND user_id=?')
    .bind(who.tenant, who.userId).all<{category: string; channel: string; enabled: number; digest: string}>();
  const preferences = mergeNotificationPreferences(stored.results);
  const inApp = preferenceAllows(preferences, input.category, 'in_app');
  const push = preferenceAllows(preferences, input.category, 'push');
  if (!inApp && !push) return {queued: false, reason: 'preference_off', pushSent: 0};
  let queued = false;
  if (inApp) {
    const result = await db().prepare('INSERT OR IGNORE INTO user_notifications(id,workspace_id,user_id,category,title,body,ref,dedupe_key,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(uid(), who.tenant, who.userId, input.category, input.title.slice(0, 200), (input.body || '').slice(0, 1000), input.ref || null, input.dedupeKey || null, now()).run();
    queued = Boolean(result.meta.changes);
    if (!queued && input.dedupeKey) return {queued: false, reason: 'duplicate', pushSent: 0};
  }
  let pushSent = 0;
  const c = config();
  if (push && pushEnabled() && c.PUSH_VAPID_PUBLIC_KEY && c.PUSH_VAPID_PRIVATE_KEY) {
    try {
      const {sendPush} = await import('./push-sender.mjs');
      const subs = await db().prepare("SELECT id,endpoint,p256dh,auth_key FROM push_subscriptions WHERE workspace_id=? AND user_id=? AND status!='revoked' LIMIT 10")
        .bind(who.tenant, who.userId).all<{id: string; endpoint: string; p256dh: string; auth_key: string}>();
      for (const sub of subs.results) {
        const sent = await sendPush({
          subscription: {endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth_key},
          payload: {title: input.title.slice(0, 120), body: (input.body || '').slice(0, 500), ref: input.ref || null, category: input.category},
          vapid: {subject: c.PUSH_VAPID_SUBJECT || 'mailto:contact@braand.fun', publicKey: c.PUSH_VAPID_PUBLIC_KEY, privateScalar: c.PUSH_VAPID_PRIVATE_KEY},
        }).catch(() => ({status: 0, gone: false}));
        if (sent.status >= 200 && sent.status < 300) pushSent++;
        if (sent.gone) await db().prepare("UPDATE push_subscriptions SET status='revoked',updated_at=? WHERE id=?").bind(now(), sub.id).run().catch(() => undefined);
      }
    } catch { /* push is best-effort; the in-app row is the record */ }
  }
  return {queued, reason: queued || pushSent ? null : 'preference_off', pushSent};
}

/* ---------------- Push (prepared, flag OFF) ---------------- */

const pushInput = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({p256dh: z.string().min(10).max(500), auth: z.string().min(5).max(500)}).strict(),
}).strict();
export async function registerPushSubscription(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  if (!pushEnabled()) throw new AppError('Les notifications push ne sont pas activées sur cet espace.', 403, 'push_disabled');
  const input = pushInput.parse(raw);
  if (new URL(input.endpoint).protocol !== 'https:') throw new AppError('Point de terminaison push invalide.', 400);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input.endpoint));
  const endpointHash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const at = now();
  await db().prepare(`INSERT INTO push_subscriptions(id,workspace_id,user_id,endpoint_hash,endpoint,p256dh,auth_key,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,'prepared',?,?)
      ON CONFLICT(workspace_id,user_id,endpoint_hash) DO UPDATE SET p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=excluded.updated_at`)
    .bind(uid(), who.tenant, who.user.userId, endpointHash, input.endpoint, input.keys.p256dh, input.keys.auth, at, at).run();
  await auditLog(who.tenant, who.user.userId, 'push.subscribe', who.user.userId);
  return {registered: true, status: 'prepared', note: 'Abonnement enregistré : vous recevrez les notifications choisies dans vos préférences.'};
}

/* ---------------- Voice notes ---------------- */

function asrAvailable() {
  try {
    const catalog = falCatalog();
    const plan = planMediaPipeline({plan: 'essential', bytes: 1, seconds: 1, ops: ['transcribe'], readiness: {fal: falAvailability().ready}, falCatalog: catalog});
    return Boolean(plan.steps[0]?.available);
  } catch { return false; }
}
export const voiceReadiness = () => ({asrAvailable: asrAvailable(), ...voiceCapability({asrAvailable: asrAvailable()})});

export async function listVoiceNotes(who: BillingIdentity) {
  await ensureTables();
  const rows = await db().prepare('SELECT id,file_id,conversation_id,status,transcript,transcript_source,language,duration_ms,reason,created_at FROM voice_notes WHERE workspace_id=? AND owner_id=? ORDER BY created_at DESC, rowid DESC LIMIT 50')
    .bind(who.tenant, who.user.userId)
    .all<{id: string; file_id: string | null; conversation_id: string | null; status: string; transcript: string | null; transcript_source: string | null; language: string; duration_ms: number | null; reason: string | null; created_at: number}>();
  return {readiness: voiceReadiness(), notes: rows.results.map((row) => ({id: row.id, fileId: row.file_id, conversationId: row.conversation_id, status: row.status, transcript: row.transcript, transcriptSource: row.transcript_source, language: row.language, durationMs: row.duration_ms, reason: row.reason, createdAt: row.created_at}))};
}

const voiceNoteInput = z.object({
  fileId: id.optional(),
  conversationId: id.optional(),
  transcript: z.string().max(20000).optional(),
  language: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/).default('fr'),
  durationMs: z.number().int().positive().max(4 * 3600 * 1000).optional(),
}).strict().refine((value) => value.fileId || value.transcript?.trim(), {message: 'file_or_transcript_required'});
export async function createVoiceNote(who: BillingIdentity, raw: unknown) {
  await ensureTables();
  const input = voiceNoteInput.parse(raw);
  if (input.fileId) {
    const file = await db().prepare("SELECT detected_mime FROM files WHERE id=? AND workspace_id=? AND status='ready'")
      .bind(input.fileId, who.tenant).first<{detected_mime: string}>();
    if (!file) throw new AppError('Fichier audio introuvable dans la bibliothèque.', 404, 'file_not_found');
    if (!/^audio\//.test(file.detected_mime || '')) throw new AppError('La note vocale attend un fichier audio.', 415, 'media_type_invalid');
  }
  if (input.conversationId) {
    const conversation = await getResource(who.tenant, input.conversationId);
    if (conversation.kind !== 'conversation' || conversation.status === 'deleted') throw new AppError('Discussion introuvable.', 404);
  }
  const transcript = input.transcript?.trim() || null;
  const available = asrAvailable();
  const status = transcript ? 'transcribed' : available ? 'transcription_planned' : 'transcription_unavailable';
  const reason = transcript ? null : available
    ? 'Transcription planifiable au tarif du catalogue ; elle exigera votre approbation du devis.'
    : 'Aucun modèle de transcription approuvé et tarifé au catalogue : audio conservé, texte non promis.';
  const noteId = uid(), at = now();
  await db().prepare('INSERT INTO voice_notes(id,workspace_id,organization_id,owner_id,file_id,conversation_id,status,transcript,transcript_source,language,duration_ms,reason,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(noteId, who.tenant, who.organization, who.user.userId, input.fileId || null, input.conversationId || null,
      status, transcript, transcript ? 'browser_dictation' : null, input.language, input.durationMs || null, reason, at, at).run();
  await auditLog(who.tenant, who.user.userId, 'voice_note.create', noteId, {status});
  return {...await listVoiceNotes(who), createdId: noteId};
}
