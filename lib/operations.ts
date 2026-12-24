import {config, db, uid, identity} from './server';
import {AppError} from './core.mjs';
import {enqueueOperationalNotification, dispatchOperationalNotifications, emailReadiness,enqueueQualityReport} from './notifications';
import {startBackup, advanceBackup, backupReadiness, latestBackupCapacity, pruneOldBackups} from './backups';
import {browserCleanup} from './browser';
import {browserRPCCleanup} from './browser-runtime';
import {ensureModelPricing} from './model-pricing';
import {reconcileOpenRouterUsage} from './metering';
import {evaluateCostAlerts} from './provider-metering.mjs';

const encoder = new TextEncoder();
const reference = (value: string) => /^[a-zA-Z0-9:_-]{1,180}$/.test(value);
const DAY_MS = 86400000;

// Fixed-size digest comparison: no early-exit string comparison of the scheduler secret.
export async function requireOperationsScheduler(request: Request) {
  const secret = config().SCHEDULER_SECRET;
  if (!secret || secret.length < 32 || secret.length > 512) throw new AppError('Secret du planificateur à configurer.',503,'scheduler_configuration_missing');
  const provided = request.headers.get('authorization') || '';
  if (provided.length > 520) throw new AppError('Accès réservé au planificateur.',401);
  const [expected, actual] = await Promise.all(['Bearer ' + secret,provided].map(async value => new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))));
  let difference = 0;
  for (let index=0;index<expected.length;index++) difference |= expected[index] ^ actual[index];
  if (difference !== 0) throw new AppError('Accès réservé au planificateur.',401);
}
export async function requireOperationsAdmin(request: Request) {
  const who = await identity(request);
  const administrators = (config().OPS_ADMIN_IDS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (!administrators.includes(who.user.userId)) throw new AppError('Administration non autorisée.',403);
  return who;
}

/**
 * One alert per cause: callers pass a STABLE id (task, job name, condition),
 * never a time slot or a per-attempt uuid — a slot id minted a new open row
 * every 5 minutes (3 000 scheduled_task_failed) and nothing ever resolved
 * them. Re-raising bumps observations; raising a resolved alert reopens it
 * (before, INSERT OR IGNORE left it resolved and invisible). Notification:
 * once on open/reopen, then at most one reminder per day for the first week
 * of an episode and one per week after that — a condition nobody can clear
 * (e.g. an uncertain job whose name never runs again) must not mail daily
 * forever: 12 such alerts had accumulated 150 543 observations by 2026-12-24.
 */
export async function raiseOperationalAlert(id: string, category: string, target: string, now = Date.now()) {
  if (![id,category,target].every(reference)) throw new AppError('Référence d’alerte invalide.',400);
  const existing = await db().prepare('SELECT status,first_seen_at,last_seen_at FROM operations_alerts WHERE id=?').bind(id)
    .first<{status:string;first_seen_at:number;last_seen_at:number}>();
  await db().prepare(
    "INSERT INTO operations_alerts(id,category,target,status,observations,first_seen_at,last_seen_at) VALUES (?,?,?,'open',1,?,?) " +
    "ON CONFLICT(id) DO UPDATE SET category=excluded.category,target=excluded.target,status='open'," +
    'observations=operations_alerts.observations+1,last_seen_at=excluded.last_seen_at,' +
    // A reopened alert starts a fresh episode; a continuous one keeps its age.
    "first_seen_at=CASE WHEN operations_alerts.status='resolved' THEN excluded.first_seen_at ELSE operations_alerts.first_seen_at END"
  ).bind(id,category,target,now,now).run();
  // Stable outbox key survives a crash between inserting an alert and queueing its email.
  // An email outage must not recursively generate an email about its own failed alert.
  if (category !== 'email_delivery_unknown') {
    if (!existing) await enqueueOperationalNotification(id,{category,target},now);
    else if (existing.status === 'resolved' && id.length <= 160) await enqueueOperationalNotification(id + ':reopen:' + Math.floor(now / 60000),{category,target},now);
    else if (now - existing.first_seen_at > DAY_MS && id.length <= 160) {
      // Daily reminders only during the first week; weekly after that.
      const age = now - existing.first_seen_at;
      const reminderId = age <= 7 * DAY_MS ? id + ':d' + Math.floor(now / DAY_MS) : id + ':w' + Math.floor(now / (7 * DAY_MS));
      await enqueueOperationalNotification(reminderId,{category,target},now);
    }
  }
  return {id};
}

async function auditAlertResolution(detail: Record<string,unknown>, now: number) {
  await db().prepare('INSERT INTO audit(id,workspace_id,actor,action,target,detail,created_at) VALUES (?,?,?,?,?,?,?)')
    .bind(uid(),'platform','system','ops.alerts_auto_resolved','operations_alerts',JSON.stringify(detail),now).run();
}

/** Auto-resolve when the condition disappears; audited, no-op when already closed. */
export async function resolveOperationalAlert(id: string, now = Date.now(), reason = 'condition_cleared') {
  if (!reference(id)) return {resolved:0};
  const result = await db().prepare("UPDATE operations_alerts SET status='resolved' WHERE id=? AND status='open'").bind(id).run();
  const resolved = Number(result.meta.changes || 0);
  // A never-sent notification for a cleared condition is stale noise.
  if (resolved) await db().prepare("DELETE FROM notification_outbox WHERE status IN ('pending','blocked') AND (id=? OR id LIKE ? OR id LIKE ? OR id LIKE ?)")
    .bind(id,id + ':reopen:%',id + ':d%',id + ':w%').run().catch(() => undefined);
  if (resolved) await auditAlertResolution({ids:[id],reason},now).catch(() => undefined);
  return {resolved};
}

async function resolveOperationalAlerts(ids: string[], now: number, reason: string) {
  const unique = [...new Set(ids)].filter(reference);
  if (!unique.length) return 0;
  let resolved = 0;
  for (let offset = 0; offset < unique.length; offset += 50) {
    const chunk = unique.slice(offset, offset + 50);
    const result = await db().prepare(
      `UPDATE operations_alerts SET status='resolved' WHERE status='open' AND id IN (${chunk.map(() => '?').join(',')})`
    ).bind(...chunk).run();
    resolved += Number(result.meta.changes || 0);
    await db().prepare(
      `DELETE FROM notification_outbox WHERE status IN ('pending','blocked') AND id IN (${chunk.map(() => '?').join(',')})`
    ).bind(...chunk).run().catch(() => undefined);
  }
  if (resolved) await auditAlertResolution({count:resolved,reason,sample:unique.slice(0,10)},now).catch(() => undefined);
  return resolved;
}

export async function runTrackedJob(name: string, id: string, work: () => Promise<unknown>, now = Date.now()) {
  if (!reference(name) || !reference(id)) throw new AppError('Référence de tâche invalide.',400);
  await db().prepare("INSERT OR IGNORE INTO operations_jobs(id,name,status,created_at,updated_at) VALUES (?,?,'pending',?,?)").bind(id,name,now,now).run();
  // Unknown execution is not retried: financial/external work may already have completed.
  await db().prepare("UPDATE operations_jobs SET status='uncertain',error_code='job_interrupted',lease_token=NULL,lease_until=0,updated_at=? WHERE id=? AND status='running' AND lease_until<=?").bind(now,id,now).run();
  const token = uid(), lock = await db().prepare("UPDATE operations_jobs SET status='running',attempts=attempts+1,lease_token=?,lease_until=?,updated_at=? WHERE id=? AND status='pending'").bind(token,now+120000,now,id).run();
  // Alert identity is the job name + outcome, not the 5-minute slot id:
  // a job blocked for a day is one alert with many observations, and the
  // next success resolves it.
  const alertId = (outcome: string) => 'job:' + name + ':' + outcome;
  if (!lock.meta.changes) {
    const row = await db().prepare('SELECT status,error_code FROM operations_jobs WHERE id=?').bind(id).first<{status:string;error_code:string|null}>();
    if (row?.status === 'uncertain') await raiseOperationalAlert(alertId('interrupted'),'job_interrupted',id,now);
    return {id,status:row?.status || 'uncertain',replayed:true};
  }
  // Heartbeat: work longer than the 120 s lease (backup step + scan +
  // notifications in one tick) must not be marked interrupted while alive.
  const heartbeat = setInterval(() => {
    void db().prepare('UPDATE operations_jobs SET lease_until=? WHERE id=? AND lease_token=? AND status=\'running\'')
      .bind(Date.now() + 120000, id, token).run().catch(() => undefined);
  }, 30000);
  (heartbeat as unknown as {unref?: () => void}).unref?.();
  try {
    await work();
    await db().prepare("UPDATE operations_jobs SET status='completed',result='{}',lease_token=NULL,lease_until=0,updated_at=? WHERE id=? AND lease_token=? AND status='running'").bind(Date.now(),id,token).run();
    await resolveOperationalAlerts([alertId('blocked'),alertId('failed'),alertId('interrupted')],Date.now(),'job_succeeded:' + name).catch(() => undefined);
    return {id,status:'completed',replayed:false};
  } catch (error) {
    const blocked = error instanceof AppError && error.status === 503;
    await db().prepare('UPDATE operations_jobs SET status=?,error_code=?,lease_token=NULL,lease_until=0,updated_at=? WHERE id=? AND lease_token=?')
      .bind(blocked?'blocked':'failed',blocked?'job_configuration_missing':'job_failed',Date.now(),id,token).run();
    await raiseOperationalAlert(alertId(blocked?'blocked':'failed'),blocked?'job_blocked':'job_failed',id,now);
    return {id,status:blocked?'blocked':'failed',replayed:false};
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Audited cleanup of pre-fix alert noise. Legacy ids embedded a time slot,
 * a day or a per-attempt uuid, so each occurrence is a separate open row
 * that no success path can ever resolve; the stable-id alert raised by the
 * current code replaces them. Conditional families (backup_failed, job_*)
 * are only swept once superseded or stale, never while they are the sole
 * signal of a live failure. Resolved rows older than 90 days are deleted,
 * as are never-sent outbox entries of swept legacy alerts.
 */
export async function sweepLegacyOperationalAlerts(now = Date.now()) {
  const legacyPatterns = [
    // cron:<slot>:<task> and platform:<minute> (scheduled_task_failed)
    "id GLOB 'cron:[0-9]*:*'", "id GLOB 'platform:[0-9]*'",
    // backup:start:<yyyymmdd> / backup:prune:<yyyymmdd>
    "id GLOB 'backup:start:[0-9]*'", "id GLOB 'backup:prune:[0-9]*'",
    // backup_capacity:<backup-uuid> (stable form is backup_capacity:warning|critical)
    "(category='backup_capacity' AND id NOT IN ('backup_capacity:warning','backup_capacity:critical'))",
    // <threshold-category>:<yyyy-mm-dd>
    "id GLOB 'provider_cost_threshold:[0-9]*'", "id GLOB 'signup_threshold:[0-9]*'",
  ];
  const legacyWhere = `status='open' AND (${legacyPatterns.join(' OR ')})`;
  const counts = await db().prepare(
    `SELECT category,COUNT(*) n FROM operations_alerts WHERE ${legacyWhere} GROUP BY category`
  ).all<{category:string;n:number}>();
  const legacyTotal = counts.results.reduce((sum,row) => sum + Number(row.n),0);
  const outbox = await db().prepare(
    `SELECT COUNT(*) n FROM notification_outbox WHERE status IN ('pending','blocked') AND id IN (SELECT id FROM operations_alerts WHERE ${legacyWhere})`
  ).first<{n:number}>();
  let resolved = 0;
  if (legacyTotal) {
    // Audit row, outbox purge and resolution land in one atomic batch.
    await db().batch([
      db().prepare('INSERT INTO audit(id,workspace_id,actor,action,target,detail,created_at) VALUES (?,?,?,?,?,?,?)')
        .bind(uid(),'platform','system','ops.alerts_auto_resolved','operations_alerts',
          JSON.stringify({reason:'legacy_slot_ids_superseded',byCategory:Object.fromEntries(counts.results.map(row => [row.category,Number(row.n)])),outboxPurged:Number(outbox?.n || 0)}),now),
      db().prepare(`DELETE FROM notification_outbox WHERE status IN ('pending','blocked') AND id IN (SELECT id FROM operations_alerts WHERE ${legacyWhere})`),
      db().prepare(`UPDATE operations_alerts SET status='resolved' WHERE ${legacyWhere}`),
    ]);
    resolved += legacyTotal;
  }
  // backup_failed:<uuid> — sweep once a backup completed after the alert was
  // last seen, once the stable backup:failed alert carries the live signal,
  // or once the row is a week old with no recurrence.
  const staleBackups = await db().prepare(
    "SELECT id FROM operations_alerts WHERE status='open' AND category='backup_failed' AND id<>'backup:failed' AND (" +
    'last_seen_at<? OR EXISTS (SELECT 1 FROM operations_backups WHERE status=\'completed\' AND created_at>operations_alerts.last_seen_at) ' +
    "OR EXISTS (SELECT 1 FROM operations_alerts stable WHERE stable.id='backup:failed' AND stable.status='open')) LIMIT 500"
  ).bind(now - 7 * DAY_MS).all<{id:string}>();
  resolved += await resolveOperationalAlerts(staleBackups.results.map(row => row.id),now,'backup_failed_superseded');
  // job:<slot-id> — sweep once a same-name job completed after the alert was
  // last seen, or after 24 h without recurrence (stable job alerts replace them).
  const staleJobs = await db().prepare(
    "SELECT id,target,last_seen_at FROM operations_alerts WHERE status='open' AND category IN ('job_blocked','job_failed','job_interrupted') " +
    "AND id LIKE 'job:%' AND id NOT GLOB 'job:*:[a-z]*' LIMIT 500"
  ).all<{id:string;target:string;last_seen_at:number}>();
  const jobIds: string[] = [];
  for (const row of staleJobs.results) {
    if (/^job:[a-z_]+:(blocked|failed|interrupted)$/.test(row.id)) continue;
    const lastSeen = Number(row.last_seen_at || 0);
    if (now - lastSeen > DAY_MS) {jobIds.push(row.id);continue;}
    const name = row.target.includes(':') ? row.target.slice(0,row.target.lastIndexOf(':')) : row.target;
    const newer = await db().prepare(
      "SELECT 1 x FROM operations_jobs WHERE name=? AND status='completed' AND created_at>? LIMIT 1"
    ).bind(name,lastSeen).first().catch(() => null);
    if (newer) jobIds.push(row.id);
  }
  resolved += await resolveOperationalAlerts(jobIds,now,'job_alert_superseded');
  // Retention: resolved alerts are history for 90 days, then deleted (audited).
  const expired = await db().prepare("SELECT COUNT(*) n FROM operations_alerts WHERE status='resolved' AND last_seen_at<?")
    .bind(now - 90 * DAY_MS).first<{n:number}>();
  let deleted = 0;
  if (Number(expired?.n || 0)) {
    await db().batch([
      db().prepare('INSERT INTO audit(id,workspace_id,actor,action,target,detail,created_at) VALUES (?,?,?,?,?,?,?)')
        .bind(uid(),'platform','system','ops.alerts_purged','operations_alerts',
          JSON.stringify({reason:'resolved_over_90d',count:Number(expired?.n || 0)}),now),
      db().prepare("DELETE FROM operations_alerts WHERE status='resolved' AND last_seen_at<?").bind(now - 90 * DAY_MS),
    ]);
    deleted = Number(expired?.n || 0);
  }
  return {resolved,deleted,outboxPurged:Number(outbox?.n || 0)};
}

export async function scanOperationalIncidents(now = Date.now()) {
  // Periodic jobs use a fresh slot ID. Recover all expired leases, not just the
  // current slot, and retain uncertainty instead of replaying external effects.
  await db().prepare("UPDATE operations_jobs SET status='uncertain',error_code='job_interrupted',lease_token=NULL,lease_until=0,updated_at=? WHERE status='running' AND lease_until<=?").bind(now,now).run();
  const checks = [
    {category:'payment_event_failed',query:"SELECT id FROM billing_events WHERE status='dead' ORDER BY created_at LIMIT 50",args:[] as number[]},
    {category:'provider_cost_unknown',query:"SELECT id FROM provider_usage WHERE status IN ('unknown','pending') AND created_at<? ORDER BY created_at LIMIT 50",args:[now-3600000]},
    {category:'provider_cost_unknown',query:"SELECT 'hold:'||id id FROM credit_holds WHERE status='needs_reconciliation' AND created_at<? ORDER BY created_at LIMIT 50",args:[now-3600000]},
    // B-06: a reservation still open after 24 h blocks customer credits;
    // surface it instead of letting it age silently.
    {category:'provider_cost_unknown',query:"SELECT 'stale-hold:'||id id FROM credit_holds WHERE status='reserved' AND created_at<? ORDER BY created_at LIMIT 50",args:[now-86400000]},
    // An interrupted periodic job superseded by a later completed run of the
    // same name no longer needs an alert (the uncertain row stays for audit).
    // Same after 30 days: the unknown external effect of a job interrupted
    // two months ago is no longer actionable, and 12 such alerts (oldest
    // uncertain job 59.5 days, 2026-12-24) only trained operators to ignore
    // the channel. The row and the resolved alert remain as the audit trail.
    {category:'job_interrupted',query:"SELECT id FROM operations_jobs WHERE status='uncertain' AND created_at>? AND NOT EXISTS (SELECT 1 FROM operations_jobs newer WHERE newer.name=operations_jobs.name AND newer.status='completed' AND newer.created_at>operations_jobs.created_at) ORDER BY updated_at LIMIT 50",args:[now-30*86400000]},
    {category:'job_interrupted',query:"SELECT 'work:'||id id FROM agent_work WHERE status='needs_reconciliation' ORDER BY updated_at LIMIT 50",args:[] as number[]},
    {category:'job_interrupted',query:"SELECT 'work-outbox:'||id id FROM agent_work_outbox WHERE status='failed' ORDER BY created_at LIMIT 50",args:[] as number[]},
    {category:'job_interrupted',query:"SELECT 'social:'||id id FROM social_posts WHERE status='uncertain' ORDER BY updated_at LIMIT 50",args:[] as number[]},
    {category:'provider_cost_unknown',query:"SELECT 'tool:'||id id FROM agent_tool_usage WHERE status IN ('unknown','pending') AND created_at<? ORDER BY created_at LIMIT 50",args:[now-3600000]},
    {category:'email_delivery_unknown',query:"SELECT id FROM notification_outbox WHERE status IN ('uncertain','failed') ORDER BY created_at LIMIT 50",args:[] as number[]},
  ];
  let observed = 0;
  const currentByCategory = new Map<string,Set<string>>();
  const truncatedCategories = new Set<string>();
  for (const check of checks) {
    const result = await db().prepare(check.query).bind(...check.args).all<{id:string}>();
    if (result.results.length >= 50) truncatedCategories.add(check.category);
    const current = currentByCategory.get(check.category) || new Set<string>();
    currentByCategory.set(check.category,current);
    for (const row of result.results) {
      // The identifier enters notifications, never a supplier payload, key, address or error body.
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(row.id)))).map(value => value.toString(16).padStart(2,'0')).join('');
      current.add(check.category + ':' + hash);
      await raiseOperationalAlert(check.category + ':' + hash,check.category,hash,now); observed++;
    }
  }
  // Auto-resolve entity alerts whose condition disappeared (reconciled hold,
  // settled usage, superseded job…). Skipped for a category whose check hit
  // the LIMIT, where absence may only mean truncation.
  let autoResolved = 0;
  for (const [category,current] of currentByCategory) {
    if (truncatedCategories.has(category)) continue;
    const open = await db().prepare("SELECT id FROM operations_alerts WHERE status='open' AND category=?").bind(category).all<{id:string}>();
    const hashForm = new RegExp('^' + category + ':[0-9a-f]{64}$');
    autoResolved += await resolveOperationalAlerts(
      open.results.map(row => row.id).filter(id => hashForm.test(id) && !current.has(id)),now,'condition_cleared:' + category);
  }
  // B-32: daily provider-cost and signup thresholds (env-tunable). Stable id
  // per threshold; resolved as soon as the 24 h window drops back under it.
  try {
    const since=now-86400000;
    const cost=await db().prepare("SELECT COALESCE(SUM(cost_xaf),0) xaf FROM provider_usage WHERE created_at>? AND status IN ('complete','estimated')").bind(since).first<{xaf:number}>();
    const signups=await db().prepare('SELECT COUNT(*) n FROM auth_users WHERE created_at>?').bind(since).first<{n:number}>().catch(()=>({n:0}));
    const day=new Date(now).toISOString().slice(0,10);
    const active=new Set<string>();
    for(const alert of evaluateCostAlerts({costXaf24h:Number(cost?.xaf||0),signups24h:Number(signups?.n||0),config:config() as unknown as Record<string,unknown>})){
      active.add(alert.category);
      await raiseOperationalAlert(alert.category,alert.category,day,now);observed++;
    }
    for(const category of ['provider_cost_threshold','signup_threshold'])
      if(!active.has(category)) autoResolved += (await resolveOperationalAlert(category,now,'threshold_cleared')).resolved;
  } catch { /* threshold alerts are best-effort; never block incident scanning */ }
  // B-12: warn at 70% of a hard restore ceiling, long before the backup
  // starts failing outright. One alert per level, resolved when back to ok;
  // target names the binding dimension, never a backup uuid per day.
  try {
    const capacity = await latestBackupCapacity();
    if (capacity && capacity.level !== 'ok') {
      const ratios = capacity.ratios as Record<string,number|null>;
      const dimension = Object.entries(ratios).sort((a,b) => (b[1] || 0) - (a[1] || 0))[0]?.[0] || 'capacity';
      await raiseOperationalAlert('backup_capacity:' + capacity.level, 'backup_capacity', dimension + ':' + Math.round(capacity.worst * 100), now);
      await resolveOperationalAlert('backup_capacity:' + (capacity.level === 'warning' ? 'critical' : 'warning'),now,'capacity_level_changed');
      observed++;
    } else {
      autoResolved += (await resolveOperationalAlert('backup_capacity:warning',now,'capacity_ok')).resolved;
      autoResolved += (await resolveOperationalAlert('backup_capacity:critical',now,'capacity_ok')).resolved;
    }
  } catch { /* capacity is best-effort; never block incident scanning */ }
  // Legacy noise sweep (audited); never let cleanup break the monitor job.
  let swept = {resolved:0,deleted:0,outboxPurged:0};
  try {swept = await sweepLegacyOperationalAlerts(now);} catch {console.error('Braand legacy alert sweep failed.');}
  // Completed periodic jobs are scheduling receipts, not history: at one row
  // per job per 5-minute slot they reached 65 881 rows and pushed the SQL
  // backup snapshot over its 24 MiB restore ceiling (backup_too_large since
  // 2026-12-14). Keep 7 days of completed rows for diagnosis; failed,
  // blocked and uncertain rows stay (alerts reference them). Bounded per
  // tick so a backlog drains over ~1 h without a long delete; audited only
  // for backlog-sized batches to avoid an audit row every tick.
  let jobsPruned = 0;
  try {
    const pruned = await db().prepare(
      "DELETE FROM operations_jobs WHERE id IN (SELECT id FROM operations_jobs WHERE status='completed' AND updated_at<? ORDER BY updated_at LIMIT 5000)"
    ).bind(now - 7 * DAY_MS).run();
    jobsPruned = Number(pruned.meta?.changes || 0);
    if (jobsPruned >= 1000) {
      await db().prepare('INSERT INTO audit(id,workspace_id,actor,action,target,detail,created_at) VALUES (?,?,?,?,?,?,?)')
        .bind(uid(),'platform','system','ops.jobs_pruned','operations_jobs',
          JSON.stringify({reason:'completed_over_7d',count:jobsPruned}),now).run().catch(() => undefined);
    }
  } catch {console.error('Braand completed-jobs prune failed.');}
  return {observed,autoResolved,swept,jobsPruned};
}
export async function runOperationsTick(now = Date.now()) {
  const slot = Math.floor(now / 300000);
  const pricing=config().MODEL_PRICING_REFRESH_JSON?await runTrackedJob('model_pricing','model_pricing:'+slot,()=>ensureModelPricing(now),now):{status:'disabled'};
  const usage=await runTrackedJob('model_usage','model_usage:'+slot,()=>reconcileOpenRouterUsage(undefined,10),now);
  const monitor = await runTrackedJob('monitor','monitor:' + slot,() => scanOperationalIncidents(now),now);
  const browser = await runTrackedJob('browser_cleanup','browser_cleanup:' + slot,async() => {await browserCleanup(now);await browserRPCCleanup(now);},now);
  let backup: {id?:string;status:string;replayed?:boolean;step?:unknown} = {status:'disabled'};
  if (config().BACKUP_ENABLED === 'true') {
    // Each tick opens a backup when none succeeded in the last 20 hours, then
    // advances the one in progress by a bounded step. A failed backup backs
    // off inside startBackup instead of restarting every tick.
    try {backup = await startBackup(now);await resolveOperationalAlert('backup:start',now,'backup_started').catch(() => undefined);}
    catch (error) {
      const code = error instanceof AppError && error.code ? error.code : 'backup_start_failed';
      backup = {status:'blocked'};
      await raiseOperationalAlert('backup:start','job_blocked',code,now);
    }
    try {backup = {...backup,step:await advanceBackup(now)};} catch {backup = {...backup,step:{status:'step_error'}};}
    // Retention is flag-gated inside pruneOldBackups (default OFF).
    try {await pruneOldBackups(now);await resolveOperationalAlert('backup:prune',now,'backup_prune_ok').catch(() => undefined);}
    catch {await raiseOperationalAlert('backup:prune','job_failed','backup_prune',now);}
  }
  // Weekly agent quality report, Mondays from 06:00 UTC, once per ISO week.
  let quality: {status:string;replayed?:boolean} = {status:'skipped'};
  const date = new Date(now);
  if (date.getUTCDay() === 1 && date.getUTCHours() >= 6) {
    const week = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())).toISOString().slice(0,10).replaceAll('-','');
    quality = await runTrackedJob('quality_report','quality:' + week,async() => {const {agentQualityReport,qualitySummaryText}=await import('./agent-quality');const report=await agentQualityReport(7,now);await enqueueQualityReport('quality:' + week,qualitySummaryText(report),now);return {total:report.total};},now) as {status:string};
  }
  const notifications = await dispatchOperationalNotifications(10,now);
  return {monitor,backup,notifications,browser,pricing,usage,quality};
}
export async function operationsSummary() {
  const [jobs,alerts,notifications,backups] = await Promise.all([
    db().prepare('SELECT id,name,status,attempts,error_code,created_at,updated_at FROM operations_jobs ORDER BY updated_at DESC LIMIT 100').all(),
    db().prepare('SELECT id,category,target,status,observations,first_seen_at,last_seen_at FROM operations_alerts ORDER BY status=\'resolved\',last_seen_at DESC LIMIT 100').all(),
    db().prepare('SELECT id,status,attempts,error_code,created_at,updated_at FROM notification_outbox ORDER BY created_at DESC LIMIT 100').all(),
    db().prepare('SELECT id,status,bytes,tables_count,rows_count,objects_count,created_at FROM operations_backups ORDER BY created_at DESC LIMIT 20').all(),
  ]);
  return {readiness:{email:emailReadiness(),backup:backupReadiness()},jobs:jobs.results,alerts:alerts.results,notifications:notifications.results,backups:backups.results};
}
