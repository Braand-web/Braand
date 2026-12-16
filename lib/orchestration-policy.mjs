// Pure orchestration policy (lots 4+5): leases, bounded sub-agent budgets,
// idempotent checkpoints, French failure reports, backup capacity/retention.
// No I/O, no secret ever accepted as input to a report: callers pass codes,
// never raw provider messages, so a report cannot leak what it never saw.

/** Execution abort for one work/mission step. */
export const STEP_EXECUTION_MS = 180_000;
/**
 * Lease held while a step runs. 360 s (was 240 s): the lease must outlive the
 * 180 s execution abort plus budget settlement/reconciliation, otherwise a
 * slow-but-alive worker looks dead and a second worker can claim the same
 * step. Heartbeats renew it before every model/tool call; the trade-off is
 * slower detection of a truly dead worker, which is the safe direction
 * (uncertain work is reconciled, never replayed blindly).
 */
export const WORK_LEASE_MS = 360_000;
export const leaseUntil = (now) => now + WORK_LEASE_MS;
export const leaseExpired = (leaseUntilMs, now) => !(leaseUntilMs > now);

/**
 * Floor for a coding specialist's budget, in credits. Measured in production
 * (provider_usage, runs 7fc2c01f/5f717f30): one specialist model round costs
 * 30–42 XAF ≈ 7–10 credits, and writing a file, running it, fixing it and
 * reporting takes 4–6 rounds, so a contract below 40 credits stops the
 * specialist before its first round (observed: a 5-credit contract produced
 * zero billed rounds).
 */
export const SPECIALIST_CODING_MIN_CREDITS = 40;

/**
 * Bounded sub-agent budget, in credit units (100 = 1 credit).
 * With a delegation contract the cap is the contract's maxCredits, clipped to
 * what the parent run has left. Without a contract (legacy delegation) the
 * caller may opt into a default cap: at most a quarter of the parent ceiling
 * (floor 5 credits) so one specialist cannot eat the whole run; the parent
 * keeps the rest for synthesis. minCapUnits raises an undersized cap (e.g. a
 * coding contract the master sized too low), still clipped to what remains.
 * Returns {ok:false} when less than 1 credit remains — the specialist must
 * not start.
 */
export function subagentBudgetUnits({ parentLimitUnits, consumedUnits = 0, contractMaxCredits = null, defaultCap = false, minCapUnits = 0 }) {
  const parent = Math.max(0, Math.floor(parentLimitUnits) || 0);
  const consumed = Math.max(0, Math.floor(consumedUnits) || 0);
  const remaining = parent - consumed;
  if (remaining < 100) return { ok: false, code: 'subagent_budget_exhausted', limitUnits: parent, remainingUnits: Math.max(0, remaining) };
  let cap = remaining;
  if (contractMaxCredits != null) cap = Math.min(remaining, Math.floor(contractMaxCredits) * 100);
  else if (defaultCap) cap = Math.min(remaining, Math.max(500, Math.floor(parent / 4)));
  if (minCapUnits > cap) cap = Math.min(remaining, Math.floor(minCapUnits));
  if (cap < 100) return { ok: false, code: 'subagent_budget_exhausted', limitUnits: parent, remainingUnits: remaining };
  return { ok: true, limitUnits: consumed + cap, capUnits: cap, remainingUnits: remaining };
}

const SECRET_KEY = /(pass(word)?|secret|token|cipher|credential|api[_-]?key|authorization|cookie|otp|wrapped|payload)/i;
/** Deep-copy a checkpoint state, dropping secret-looking keys and bounding size. */
export function sanitizeCheckpointState(value, depth = 0) {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.slice(0, 2000);
  if (depth >= 4) return null;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => sanitizeCheckpointState(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value).slice(0, 50)) {
      if (SECRET_KEY.test(key)) continue;
      out[key] = sanitizeCheckpointState(item, depth + 1);
    }
    return out;
  }
  return null;
}
/** Deterministic idempotency key: replaying the same phase is a no-op. */
export function checkpointKey(workId, stepId, phase, runId) {
  const clean = (v) => String(v ?? '').replace(/[^a-zA-Z0-9:_-]/g, '_').slice(0, 160);
  return [clean(workId), clean(stepId || '-'), clean(phase), clean(runId || '-')].join(':');
}

const FAILURES = {
  worker_interrupted: { titre: 'Le travail a été interrompu en cours d’étape', ou: 'Pendant l’exécution d’une étape, le processus s’est arrêté avant de confirmer le résultat.', quoiFaire: 'Vérifiez le résultat partiel, puis reprenez : aucune action incertaine ne sera répétée automatiquement.', repriseSure: false },
  usage_unknown: { titre: 'Le coût d’une étape reste à rapprocher', ou: 'Après l’appel au modèle, le reçu de coût n’est pas encore confirmé.', quoiFaire: 'Attendez le rapprochement automatique ou vérifiez les crédits réservés avant de reprendre.', repriseSure: false },
  work_budget_exhausted: { titre: 'Le plafond de crédits du travail est atteint', ou: 'L’étape suivante dépasserait le budget approuvé.', quoiFaire: 'Les résultats déjà produits sont conservés. Préparez un nouveau mandat avec un plafond adapté pour continuer.', repriseSure: true },
  budget_exhausted: { titre: 'Le plafond de crédits est atteint', ou: 'La demande dépasserait le plafond de cette exécution.', quoiFaire: 'Reprenez avec un plafond adapté ; rien n’a été facturé au-delà du plafond.', repriseSure: true },
  subagent_budget_exhausted: { titre: 'Le budget du sous-agent est épuisé', ou: 'Le spécialiste délégué a atteint le plafond qui lui était réservé.', quoiFaire: 'L’agent principal conserve le reste du budget pour synthétiser ou déléguer à nouveau avec un plafond explicite.', repriseSure: true },
  work_result_missing: { titre: 'Aucun résultat vérifiable n’a été produit', ou: 'L’étape s’est terminée sans livrable enregistré.', quoiFaire: 'Reprenez l’étape : elle repart du dernier point de contrôle, sans répéter les étapes terminées.', repriseSure: true },
  mandate_expired: { titre: 'Le mandat a expiré', ou: 'L’échéance approuvée est dépassée avant la fin du travail.', quoiFaire: 'Préparez un nouveau mandat pour continuer ; les résultats produits restent disponibles.', repriseSure: true },
  work_expired: { titre: 'Le mandat a expiré', ou: 'L’échéance approuvée est dépassée.', quoiFaire: 'Préparez un nouveau travail pour continuer.', repriseSure: true },
  artifact_uncertain: { titre: 'Un livrable est dans un état incertain', ou: 'Une génération ou une action externe n’a pas confirmé son résultat.', quoiFaire: 'Vérifiez ce livrable avant toute reprise ; il ne sera pas régénéré automatiquement.', repriseSure: false },
  brief_required: { titre: 'Une information de votre part est nécessaire', ou: 'Le travail attend un brief ou une précision pour continuer.', quoiFaire: 'Complétez l’information demandée, le travail reprendra de lui-même.', repriseSure: true },
  proposal_rejected: { titre: 'Une proposition a été refusée', ou: 'La génération proposée n’a pas été approuvée.', quoiFaire: 'Ajustez la demande ou approuvez une nouvelle proposition pour continuer.', repriseSure: true },
  connector_decision_required: { titre: 'Une action connectée attend votre décision', ou: 'Un service connecté a refusé ou mis en attente l’action proposée.', quoiFaire: 'Relisez la proposition connectée, puis reprenez le travail.', repriseSure: true },
  step_limit: { titre: 'La limite d’étapes de cette exécution est atteinte', ou: 'Le travail a avancé mais n’a pas terminé dans le nombre d’étapes autorisé.', quoiFaire: 'Reprenez le travail : il continue depuis le dernier point de contrôle.', repriseSure: true },
  work_stopped: { titre: 'Le travail a été arrêté', ou: 'Une pause, une annulation ou l’échéance a interrompu l’étape en cours.', quoiFaire: 'Reprenez le travail quand vous le souhaitez ; les étapes terminées ne seront pas refaites.', repriseSure: true },
  backup_too_large: { titre: 'La sauvegarde dépasse la limite de restauration', ou: 'Le volume de données dépasse le plafond que la restauration peut appliquer en une transaction.', quoiFaire: 'Alertez l’exploitation : il faut basculer vers l’export natif ou incrémental avant la prochaine sauvegarde.', repriseSure: false },
  vault_request_rejected: { titre: 'Le coffre a refusé la demande', ou: 'La demande au coffre d’identifiants ne respectait pas ses règles (origine, approbation ou version).', quoiFaire: 'Réessayez depuis la saisie sécurisée ; aucun secret n’a été transmis.', repriseSure: true },
};
/**
 * French "où ça a cassé" report from a stable error code only.
 * Unknown codes get a generic report; the raw message is never echoed.
 */
export function failureReportFr(code, context = {}) {
  const safeCode = typeof code === 'string' && /^[a-z0-9_]{1,80}$/.test(code) ? code : 'work_failed';
  const known = FAILURES[safeCode];
  const step = typeof context.stepTitle === 'string' && context.stepTitle.trim() ? context.stepTitle.trim().slice(0, 160) : null;
  const base = known || { titre: 'Le travail s’est arrêté sur une erreur', ou: 'Une étape n’a pas pu se terminer et son état a été conservé.', quoiFaire: 'Reprenez le travail depuis son état conservé ; si l’erreur se répète, transmettez le code ci-dessous au support.', repriseSure: false };
  return { code: safeCode, titre: base.titre, ou: step ? `Étape « ${step} » — ${base.ou}` : base.ou, quoiFaire: base.quoiFaire, repriseSure: base.repriseSure };
}

/** B-12: how close a backup is to the hard restore ceilings. */
export function backupCapacity({ databaseBytes = null, rows = 0, tables = 0 }, limits) {
  const ratio = (value, max) => (value == null || !max ? null : value / max);
  const ratios = {
    databaseBytes: ratio(databaseBytes, limits.sqlBytes),
    rows: ratio(rows, limits.sqlRows),
    tables: ratio(tables, limits.tables),
  };
  const worst = Math.max(0, ...Object.values(ratios).filter((v) => v != null));
  return { ratios, worst, level: worst >= 0.9 ? 'critical' : worst >= 0.7 ? 'warning' : 'ok' };
}

/**
 * B-12 retention: keep the 7 most recent daily backups plus one per week for
 * 4 weeks; everything older is prunable. The newest backup is always kept,
 * whatever its age. Input: [{id, createdAt}] any order.
 */
export function backupRetention(backups, now, { daily = 7, weekly = 4 } = {}) {
  const sorted = [...backups].sort((a, b) => b.createdAt - a.createdAt);
  const keep = new Set();
  if (sorted.length) keep.add(sorted[0].id);
  const day = 86_400_000;
  const seenDays = new Set(), seenWeeks = new Set();
  for (const backup of sorted) {
    const ageDays = Math.floor((now - backup.createdAt) / day);
    if (ageDays < daily) {
      const dayKey = Math.floor(backup.createdAt / day);
      if (!seenDays.has(dayKey)) { seenDays.add(dayKey); keep.add(backup.id); }
    } else if (ageDays < daily + weekly * 7) {
      const weekKey = Math.floor((ageDays - daily) / 7); // age buckets: exactly `weekly` of them
      if (!seenWeeks.has(weekKey)) { seenWeeks.add(weekKey); keep.add(backup.id); }
    }
  }
  return {
    keep: sorted.filter((b) => keep.has(b.id)).map((b) => b.id),
    prune: sorted.filter((b) => !keep.has(b.id)).map((b) => b.id),
  };
}
