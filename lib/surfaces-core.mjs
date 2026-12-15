// Lot 8 surfaces — pure logic shared by the server lib and unit tests.
// No I/O, no provider call, no invented capability: Feed units are a bounded
// deterministic synthesis of the user's own workspace (0 model credits),
// notification defaults are anti-spam, and every bound is explicit.

export const NOTIFICATION_CATEGORIES = Object.freeze([
  {id: 'approval_needed', label: 'Validations à faire', hint: 'Une action attend votre approbation.'},
  {id: 'work_done', label: 'Travaux terminés', hint: 'Une mission ou un livrable est prêt.'},
  {id: 'goal_reminder', label: 'Objectifs et engagements', hint: 'Échéances de vos objectifs et engagements datés.'},
  {id: 'feed_digest', label: 'Résumé du fil', hint: 'Les nouvelles unités de votre fil éditorial.'},
  {id: 'billing', label: 'Crédits et facturation', hint: 'Solde bas, renouvellement, paiement.'},
  {id: 'system', label: 'Compte et sécurité', hint: 'Connexions et alertes de compte.'},
]);
export const NOTIFICATION_CHANNELS = Object.freeze(['in_app', 'email', 'push']);
export const DIGEST_MODES = Object.freeze(['none', 'daily', 'weekly']);

// Anti-spam defaults: in-app only, and only for categories that need the
// user. Email and push are opt-in per category, never on by default.
export function defaultNotificationPreferences() {
  const rows = [];
  for (const {id} of NOTIFICATION_CATEGORIES) {
    rows.push({category: id, channel: 'in_app', enabled: ['approval_needed', 'work_done', 'system'].includes(id), digest: id === 'feed_digest' ? 'daily' : 'none'});
    rows.push({category: id, channel: 'email', enabled: false, digest: 'none'});
    rows.push({category: id, channel: 'push', enabled: false, digest: 'none'});
  }
  return rows;
}

export function mergeNotificationPreferences(stored = []) {
  const byKey = new Map(stored.map((row) => [`${row.category}:${row.channel}`, row]));
  return defaultNotificationPreferences().map((fallback) => {
    const row = byKey.get(`${fallback.category}:${fallback.channel}`);
    if (!row) return fallback;
    return {
      category: fallback.category,
      channel: fallback.channel,
      enabled: Boolean(row.enabled),
      digest: DIGEST_MODES.includes(row.digest) ? row.digest : 'none',
    };
  });
}

export function preferenceAllows(preferences, category, channel) {
  const row = preferences.find((item) => item.category === category && item.channel === channel);
  return Boolean(row?.enabled);
}

/** Actionable digest: counts first, then the few items that need a decision. */
export function notificationDigest(notifications = [], {now = Date.now(), limit = 5} = {}) {
  const unread = notifications.filter((item) => item.status === 'unread');
  const byCategory = {};
  for (const item of unread) byCategory[item.category] = (byCategory[item.category] || 0) + 1;
  const priority = {approval_needed: 0, system: 1, billing: 2, goal_reminder: 3, work_done: 4, feed_digest: 5};
  const actionable = [...unread]
    .sort((a, b) => (priority[a.category] ?? 9) - (priority[b.category] ?? 9) || b.created_at - a.created_at)
    .slice(0, Math.max(1, Math.min(10, limit)))
    .map((item) => ({id: item.id, category: item.category, title: item.title, createdAt: item.created_at}));
  const labels = Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c.id, c.label]));
  const lines = Object.entries(byCategory)
    .sort((a, b) => (priority[a[0]] ?? 9) - (priority[b[0]] ?? 9))
    .map(([category, count]) => `${count} × ${labels[category] || category}`);
  return {
    generatedAt: now,
    unread: unread.length,
    byCategory,
    actionable,
    summary: unread.length ? `À traiter : ${lines.join(' · ')}.` : 'Rien en attente : votre résumé est vide.',
  };
}

export const GOAL_STATUSES = Object.freeze(['active', 'paused', 'done', 'archived']);
export const clampProgress = (value) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

/** Commitments coming due (or overdue) — the "engagements" follow-up. */
export function dueCommitments(events = [], {now = Date.now(), horizonMs = 7 * 86_400_000} = {}) {
  const done = new Set(events.filter((e) => e.kind === 'commitment_done').map((e) => e.body));
  return events
    .filter((e) => e.kind === 'commitment' && e.due_at && e.due_at <= now + horizonMs && !done.has(e.id))
    .map((e) => ({id: e.id, goalId: e.goal_id, body: e.body, dueAt: e.due_at, overdue: e.due_at < now}))
    .sort((a, b) => a.dueAt - b.dueAt);
}

export const FEED_DAILY_LIMIT = 5;
const clean = (value, max) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Bounded editorial units derived only from the user's own workspace:
 * active goals, the latest morning memory report, proposed ideas.
 * Deterministic, dedupe-keyed per UTC day, capped at FEED_DAILY_LIMIT.
 * This is a synthesis of existing material, not model generation.
 */
export function deriveFeedUnits({goals = [], report = null, ideas = [], date}) {
  const day = date || new Date().toISOString().slice(0, 10);
  const units = [];
  for (const goal of goals.filter((g) => g.status === 'active').slice(0, 3)) {
    units.push({
      kind: 'goal_focus',
      title: clean(`Objectif du jour : ${goal.title}`, 160),
      body: clean(goal.detail || `Progression actuelle : ${clampProgress(goal.progress)} %. Un pas concret aujourd’hui vaut mieux qu’un plan parfait.`, 600),
      sourceRef: goal.id,
      dedupeKey: `feed:${day}:goal:${goal.id}`,
    });
  }
  if (report?.summary || report?.title) {
    units.push({
      kind: 'morning_report',
      title: clean(report.title || 'Votre rapport du matin', 160),
      body: clean(report.summary || '', 600),
      sourceRef: report.id || null,
      dedupeKey: `feed:${day}:report:${report.id || day}`,
    });
  }
  for (const idea of ideas.slice(0, 2)) {
    units.push({
      kind: 'idea',
      title: clean(idea.title, 160),
      body: clean(idea.body || idea.summary || '', 600),
      sourceRef: idea.id || null,
      dedupeKey: `feed:${day}:idea:${idea.id || clean(idea.title, 40)}`,
    });
  }
  return units.filter((unit) => unit.title).slice(0, FEED_DAILY_LIMIT);
}

/** Honest voice capability statement for UI/API, from real availability. */
export function voiceCapability({browserDictation = null, asrAvailable = false} = {}) {
  return {
    dictation: browserDictation === null
      ? 'Dictée du navigateur si votre appareil la propose (Web Speech, français).'
      : browserDictation
        ? 'Dictée du navigateur disponible sur cet appareil.'
        : 'Dictée non proposée par ce navigateur : importez une note vocale audio, ou tapez votre demande.',
    serverTranscription: asrAvailable
      ? 'Transcription serveur planifiable au tarif du catalogue approuvé.'
      : 'Transcription serveur indisponible : aucun modèle de transcription approuvé et tarifé au catalogue. Votre audio est conservé, sans promesse de texte.',
  };
}
