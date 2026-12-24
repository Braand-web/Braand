// Mesure sessions production (ordre Franck 16/12) — requêtes D1 AGRÉGÉES
// UNIQUEMENT : COUNT / SUM / GROUP BY sur des dimensions grossières
// (statut, provider, catégorie, jour). Zéro contenu, zéro identifiant
// personnel : aucune colonne email/contenu/objectif/sujet/token n'est lue,
// les identifiants ne servent qu'à l'intérieur de COUNT(DISTINCT …).
// Tables/colonnes vérifiées contre db/*-schema.ts et drizzle/*.sql.
// Horodatages : millisecondes epoch (convention du code, cf. platform-admin).
// Chaque requête est indépendante : le script tolère une table absente
// (migration pas encore appliquée) sans casser le reste du rapport.

const NOW = "CAST(strftime('%s','now') AS INTEGER)*1000";
const DAYS = (n) => `(${NOW}-${n}*86400000)`;
const PAID = "('verified','fulfilled','paid','completed')";

export const INSPECT_QUERIES = [
  {
    id: 'users',
    title: 'Utilisateurs (auth_users) : total, vérifiés, nouveaux 7/30 j',
    sql: `SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN verified_at IS NOT NULL THEN 1 ELSE 0 END),0) AS verifies,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(7)} THEN 1 ELSE 0 END),0) AS nouveaux_7j,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(30)} THEN 1 ELSE 0 END),0) AS nouveaux_30j
      FROM auth_users`,
  },
  {
    id: 'sessions',
    title: 'Sessions auth (auth_sessions) : actives, utilisateurs distincts, créées 7 j',
    sql: `SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN expires_at>${NOW} THEN 1 ELSE 0 END),0) AS actives,
      COUNT(DISTINCT CASE WHEN expires_at>${NOW} THEN user_id END) AS utilisateurs_actifs,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(7)} THEN 1 ELSE 0 END),0) AS creees_7j
      FROM auth_sessions`,
  },
  {
    id: 'funnel',
    title: 'Funnel B-64 : visite (30 j) → inscrit → 1er message → 1er livrable → 1er paiement (unités : vues/visiteurs-jours, comptes, espaces, espaces, organisations)',
    sql: `SELECT
      (SELECT COALESCE(SUM(n),0) FROM traffic_daily WHERE scope='app' AND key='public-v2' AND dim='views' AND day>=date('now','-30 days')) AS visites_vues_30j,
      (SELECT COUNT(*) FROM traffic_visitors WHERE scope='app' AND key='public-v2' AND day>=date('now','-30 days')) AS visites_visiteurs_jours_30j,
      (SELECT COUNT(*) FROM auth_users) AS inscrits,
      (SELECT COUNT(*) FROM auth_users WHERE verified_at IS NOT NULL) AS verifies,
      (SELECT COUNT(DISTINCT workspace_id) FROM messages WHERE role='user') AS premier_message_espaces,
      (SELECT COUNT(DISTINCT workspace_id) FROM resources WHERE kind='deliverable' AND status!='deleted') AS premier_livrable_espaces,
      (SELECT COUNT(DISTINCT organization_id) FROM billing_orders WHERE status IN ${PAID}) AS premier_paiement_organisations`,
  },
  {
    id: 'workspaces',
    title: 'Espaces et organisations',
    sql: `SELECT (SELECT COUNT(*) FROM workspaces) AS espaces,
      (SELECT COUNT(*) FROM organizations) AS organisations,
      (SELECT COUNT(*) FROM organization_members WHERE active=1) AS membres_actifs`,
  },
  {
    id: 'runs-by-status',
    title: 'Runs par statut (30 j)',
    sql: `SELECT status, COUNT(*) AS n FROM runs
      WHERE created_at>=${DAYS(30)} GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'runs-by-day',
    title: 'Runs par jour et taux failed (14 j)',
    sql: `SELECT date(created_at/1000,'unixepoch') AS jour, COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN status IN ('failed','error') THEN 1 ELSE 0 END),0) AS failed,
      ROUND(100.0*SUM(CASE WHEN status IN ('failed','error') THEN 1 ELSE 0 END)/COUNT(*),1) AS failed_pct
      FROM runs WHERE created_at>=${DAYS(14)} GROUP BY jour ORDER BY jour`,
  },
  {
    id: 'messages-by-role',
    title: 'Messages par rôle (30 j, volume seulement)',
    sql: `SELECT role, COUNT(*) AS n, COUNT(DISTINCT workspace_id) AS espaces
      FROM messages WHERE created_at>=${DAYS(30)} GROUP BY role ORDER BY n DESC`,
  },
  {
    id: 'agent-work',
    title: 'Agent work par statut + error_code (30 j)',
    sql: `SELECT status, COALESCE(error_code,'-') AS error_code, COUNT(*) AS n
      FROM agent_work WHERE created_at>=${DAYS(30)}
      GROUP BY status, error_code ORDER BY n DESC LIMIT 50`,
  },
  {
    id: 'agent-work-stuck',
    title: 'Agent work non terminaux sans mise à jour depuis > 24 h (bloqués)',
    sql: `SELECT status, COUNT(*) AS n,
      ROUND(MAX((${NOW}-updated_at)/3600000.0),1) AS plus_ancien_heures
      FROM agent_work
      WHERE status IN ('running','waiting_input','waiting_approval','waiting_external','paused','needs_reconciliation')
        AND updated_at<${DAYS(1)}
      GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'agent-steps',
    title: 'Étapes agent par statut (toutes)',
    sql: `SELECT status, COUNT(*) AS n FROM agent_work_steps GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'agent-steps-abandoned',
    title: 'Étapes abandonnées : non terminales alors que le travail parent est terminal',
    sql: `SELECT s.status AS step_status, w.status AS work_status, COUNT(*) AS n
      FROM agent_work_steps s JOIN agent_work w ON w.id=s.work_id
      WHERE s.status IN ('pending','running','waiting_input','waiting_approval','waiting_external')
        AND w.status IN ('completed','partial','failed','cancelled','expired')
      GROUP BY s.status, w.status ORDER BY n DESC`,
  },
  {
    id: 'tool-usage',
    title: 'Usage outils par provider/statut (30 j)',
    sql: `SELECT provider, status, COUNT(*) AS n,
      COALESCE(SUM(actual_units),0) AS unites_reelles
      FROM agent_tool_usage WHERE created_at>=${DAYS(30)}
      GROUP BY provider, status ORDER BY n DESC LIMIT 50`,
  },
  {
    id: 'provider-usage',
    title: 'Coût provider XAF par provider/statut (30 j)',
    sql: `SELECT provider, status, COUNT(*) AS appels,
      ROUND(COALESCE(SUM(cost_xaf),0),2) AS cout_xaf
      FROM provider_usage WHERE created_at>=${DAYS(30)}
      GROUP BY provider, status ORDER BY cout_xaf DESC LIMIT 50`,
  },
  {
    id: 'model-latency',
    title: 'Latence modèle p50/p95 (30 j, ms)',
    sql: `WITH ranked AS (
        SELECT model, duration_ms, first_text_ms,
          ROW_NUMBER() OVER (PARTITION BY model ORDER BY duration_ms) AS rn,
          COUNT(*) OVER (PARTITION BY model) AS c
        FROM model_latency_samples
        WHERE created_at>=${DAYS(30)} AND duration_ms IS NOT NULL)
      SELECT model, MAX(c) AS echantillons,
        MAX(CASE WHEN rn=CAST(c*0.50 AS INTEGER)+1 THEN duration_ms END) AS p50_ms,
        MAX(CASE WHEN rn=CAST(c*0.95 AS INTEGER)+1 THEN duration_ms END) AS p95_ms,
        ROUND(AVG(duration_ms)) AS moyenne_ms,
        ROUND(AVG(first_text_ms)) AS premier_texte_moy_ms
      FROM ranked GROUP BY model ORDER BY echantillons DESC LIMIT 30`,
  },
  {
    id: 'credit-holds',
    title: 'Credit holds par statut (gelés = reserved > 24 h ou needs_reconciliation)',
    sql: `SELECT status, COUNT(*) AS n, COALESCE(SUM(units),0) AS unites,
      COALESCE(SUM(CASE WHEN status='reserved' AND created_at<${DAYS(1)} THEN 1 ELSE 0 END),0) AS geles_plus_24h,
      ROUND(MAX((${NOW}-created_at)/86400000.0),1) AS plus_ancien_jours
      FROM credit_holds GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'credit-lots-frozen',
    title: 'Lots de crédits gelés (credit_lots.frozen)',
    sql: `SELECT COALESCE(SUM(CASE WHEN frozen=1 THEN 1 ELSE 0 END),0) AS lots_geles,
      COALESCE(SUM(CASE WHEN frozen=1 THEN balance ELSE 0 END),0) AS unites_gelees,
      COUNT(*) AS lots_total
      FROM credit_lots`,
  },
  {
    id: 'credit-ledger',
    title: 'Credit ledger par kind (30 j)',
    sql: `SELECT kind, COUNT(*) AS n, COALESCE(SUM(units),0) AS unites
      FROM credit_ledger WHERE created_at>=${DAYS(30)}
      GROUP BY kind ORDER BY n DESC LIMIT 30`,
  },
  {
    id: 'billing-orders',
    title: 'Commandes par statut (toutes, montant XAF)',
    sql: `SELECT status, COUNT(*) AS n, COALESCE(SUM(amount),0) AS montant_xaf,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(30)} THEN 1 ELSE 0 END),0) AS dont_30j
      FROM billing_orders GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'billing-orders-by-product',
    title: 'Commandes par produit/forfait/cycle et statut (kind/plan/cycle grossiers du JSON produit, montant XAF)',
    sql: `SELECT COALESCE(json_extract(product,'$.kind'),'inconnu') AS kind,
      COALESCE(json_extract(product,'$.plan'),'-') AS plan,
      COALESCE(json_extract(product,'$.cycle'),'-') AS cycle,
      status, COUNT(*) AS n, COALESCE(SUM(amount),0) AS montant_xaf,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(30)} THEN 1 ELSE 0 END),0) AS dont_30j
      FROM billing_orders GROUP BY kind, plan, cycle, status ORDER BY n DESC LIMIT 60`,
  },
  {
    id: 'billing-orders-environment',
    title: 'Commandes par environnement de paiement (sandbox/live) et statut — écarte les commandes de test',
    sql: `SELECT COALESCE(payment_environment,'inconnu') AS environnement, status,
      COUNT(*) AS n, COALESCE(SUM(amount),0) AS montant_xaf
      FROM billing_orders GROUP BY environnement, status ORDER BY n DESC`,
  },
  {
    id: 'billing-abandon-stage',
    title: 'Étape d’abandon : sans session (jamais redirigé SasPay) / session sans transaction (abandon page SasPay) / transaction présente (tentative aboutie ou échouée) — présence booléenne seulement, aucun identifiant lu',
    sql: `SELECT status,
      CASE WHEN session_id IS NULL THEN 'sans_session'
           WHEN transaction_id IS NULL THEN 'session_sans_transaction'
           ELSE 'transaction_presente' END AS etape,
      COUNT(*) AS n, COALESCE(SUM(amount),0) AS montant_xaf,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(30)} THEN 1 ELSE 0 END),0) AS dont_30j
      FROM billing_orders GROUP BY status, etape ORDER BY n DESC`,
  },
  {
    id: 'billing-expired-delay',
    title: 'Délai création → dernier changement de statut (updated_at) des commandes expirées/échouées/annulées, par tranche — borne haute, updated_at peut être retouché par une erreur de rapprochement',
    sql: `SELECT status,
      CASE WHEN updated_at-created_at<300000 THEN '<5min'
           WHEN updated_at-created_at<1800000 THEN '5-30min'
           WHEN updated_at-created_at<3600000 THEN '30-60min'
           WHEN updated_at-created_at<21600000 THEN '1-6h'
           WHEN updated_at-created_at<86400000 THEN '6-24h'
           ELSE '>24h' END AS tranche,
      COUNT(*) AS n,
      ROUND(AVG((updated_at-created_at)/60000.0),1) AS delai_moyen_min
      FROM billing_orders WHERE status IN ('expired','failed','cancelled')
      GROUP BY status, tranche ORDER BY status, MIN(updated_at-created_at)`,
  },
  {
    id: 'billing-orders-repeat',
    title: 'Répétition : distribution du nombre de commandes par organisation (agrégé, aucune organisation nommée)',
    sql: `WITH per_org AS (
        SELECT COUNT(*) AS c FROM billing_orders GROUP BY organization_id)
      SELECT c AS commandes_par_organisation, COUNT(*) AS organisations
      FROM per_org GROUP BY c ORDER BY c`,
  },
  {
    id: 'billing-quotes-funnel',
    title: 'Devis (30 j) : créés, convertis en commande, expirés sans commande (abandon avant redirection), encore valables',
    sql: `SELECT COUNT(*) AS devis_30j,
      COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN 1 ELSE 0 END),0) AS convertis_en_commande,
      COALESCE(SUM(CASE WHEN o.id IS NULL AND q.expires_at<=${NOW} THEN 1 ELSE 0 END),0) AS expires_sans_commande,
      COALESCE(SUM(CASE WHEN o.id IS NULL AND q.expires_at>${NOW} THEN 1 ELSE 0 END),0) AS encore_valables_sans_commande
      FROM billing_quotes q LEFT JOIN billing_orders o ON o.quote_id=q.id
      WHERE q.created_at>=${DAYS(30)}`,
  },
  {
    id: 'billing-price-gap',
    title: 'Écart prix affiché (total du devis figé dans le produit) vs montant de commande, par statut',
    sql: `SELECT status, COUNT(*) AS n,
      COALESCE(SUM(CASE WHEN amount!=COALESCE(json_extract(product,'$.total'),json_extract(product,'$.amount'),amount) THEN 1 ELSE 0 END),0) AS ecarts,
      COALESCE(SUM(ABS(amount-COALESCE(json_extract(product,'$.total'),json_extract(product,'$.amount'),amount))),0) AS ecart_absolu_xaf
      FROM billing_orders GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'billing-webhook-events',
    title: 'Événements webhook SasPay reçus par type/statut de traitement (corps jamais lu ; 0 ligne = webhook jamais reçu)',
    sql: `SELECT event_type, status, COUNT(*) AS n,
      ROUND(AVG(attempts),1) AS tentatives_moy,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(30)} THEN 1 ELSE 0 END),0) AS dont_30j
      FROM billing_events GROUP BY event_type, status ORDER BY n DESC LIMIT 40`,
  },
  {
    id: 'billing-reconcile-state',
    title: 'Rapprochement des commandes non payées : tentatives et retards (next_reconcile_at dépassé)',
    sql: `SELECT status, COUNT(*) AS n,
      ROUND(AVG(reconcile_attempts),1) AS tentatives_moy, MAX(reconcile_attempts) AS tentatives_max,
      COALESCE(SUM(CASE WHEN next_reconcile_at<=${NOW} THEN 1 ELSE 0 END),0) AS en_attente_de_rapprochement
      FROM billing_orders
      WHERE status IN ('initializing','pending','verified','needs_reconciliation','expired','cancelled','failed')
      GROUP BY status ORDER BY n DESC`,
  },
  {
    id: 'support',
    title: 'Tickets support par catégorie/statut (+ ouverts en retard de 1re réponse)',
    sql: `SELECT category, status, COUNT(*) AS n,
      COALESCE(SUM(CASE WHEN status='open' AND first_response_due_at<${NOW} THEN 1 ELSE 0 END),0) AS en_retard
      FROM support_tickets GROUP BY category, status ORDER BY n DESC LIMIT 50`,
  },
  {
    id: 'feedback-satisfaction',
    title: 'Satisfaction réponses (response_feedback up/down, 30 j)',
    sql: `SELECT COALESCE(feedback,'aucun') AS feedback, COUNT(*) AS n
      FROM response_feedback WHERE updated_at>=${DAYS(30)}
      GROUP BY feedback ORDER BY n DESC`,
  },
  {
    id: 'feedback-posts',
    title: 'Suggestions par type/statut (feedback_posts)',
    sql: `SELECT type, status, COUNT(*) AS n, COALESCE(SUM(vote_count),0) AS votes
      FROM feedback_posts GROUP BY type, status ORDER BY n DESC LIMIT 30`,
  },
  {
    id: 'operations-alerts',
    title: 'Alertes opérations ouvertes par catégorie (cible jamais lue)',
    sql: `SELECT category, COUNT(*) AS ouvertes, COALESCE(SUM(observations),0) AS observations,
      ROUND(MIN((${NOW}-last_seen_at)/3600000.0),1) AS derniere_vue_heures,
      ROUND(MAX((${NOW}-last_seen_at)/3600000.0),1) AS plus_ancienne_vue_heures
      FROM operations_alerts WHERE status='open'
      GROUP BY category ORDER BY ouvertes DESC LIMIT 30`,
  },
  {
    // Backup health without reading any archive key: how many completed
    // backups exist and how old the newest one is (daily cadence expected).
    id: 'backups-completed',
    title: 'Sauvegardes terminées : nombre, âge de la plus récente (heures), taille totale',
    sql: `SELECT COUNT(*) AS terminees,
      ROUND((${NOW}-MAX(created_at))/3600000.0,1) AS age_plus_recente_heures,
      COALESCE(SUM(bytes),0) AS octets_total
      FROM operations_backups WHERE status='completed'`,
  },
  {
    // Interrupted/failed background jobs by coarse status + error code
    // (job name and payload are never read: 'name' is a forbidden column).
    id: 'operations-jobs',
    title: 'Jobs opérations par statut et code d’erreur (7 j, nom jamais lu)',
    sql: `SELECT status, COALESCE(error_code,'-') AS error_code, COUNT(*) AS n,
      ROUND(MIN((${NOW}-updated_at)/3600000.0),1) AS derniere_maj_heures
      FROM operations_jobs WHERE updated_at>=${DAYS(7)}
      GROUP BY status, error_code ORDER BY n DESC LIMIT 30`,
  },
  {
    // Why backups fail: phase + error code of every attempt (state JSON,
    // which holds listing cursors, is never read).
    id: 'backup-progress',
    title: 'Tentatives de sauvegarde par phase et code d’erreur (état jamais lu)',
    sql: `SELECT phase, COALESCE(error_code,'-') AS error_code, COUNT(*) AS n,
      MAX(attempts) AS tentatives_max,
      ROUND(MIN((${NOW}-updated_at)/3600000.0),1) AS derniere_maj_heures
      FROM operations_backup_progress
      GROUP BY phase, error_code ORDER BY n DESC LIMIT 30`,
  },
  {
    // Sources of the job_interrupted alerts the operations-jobs section
    // cannot explain: uncertain social posts and failed work outbox rows.
    id: 'interrupted-sources',
    title: 'Sources job_interrupted : posts sociaux et outbox agent par statut',
    sql: `SELECT 'social_posts' AS source, status, COUNT(*) AS n FROM social_posts GROUP BY status
      UNION ALL
      SELECT 'agent_work_outbox' AS source, status, COUNT(*) AS n FROM agent_work_outbox GROUP BY status
      ORDER BY source, n DESC LIMIT 30`,
  },
  {
    // Age of the uncertain jobs behind the eternal job_interrupted alerts
    // (12 open, 150 543 observations on 2026-12-24, social/outbox empty):
    // buckets only, name/payload never read.
    id: 'uncertain-jobs-age',
    title: 'Jobs uncertain (source job_interrupted) par tranche d’âge',
    sql: `SELECT COUNT(*) AS n,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(7)} THEN 1 ELSE 0 END),0) AS moins_7j,
      COALESCE(SUM(CASE WHEN created_at<${DAYS(7)} AND created_at>=${DAYS(30)} THEN 1 ELSE 0 END),0) AS de_7_a_30j,
      COALESCE(SUM(CASE WHEN created_at<${DAYS(30)} AND created_at>=${DAYS(90)} THEN 1 ELSE 0 END),0) AS de_30_a_90j,
      COALESCE(SUM(CASE WHEN created_at<${DAYS(90)} THEN 1 ELSE 0 END),0) AS plus_90j,
      ROUND(COALESCE(MAX((${NOW}-created_at)/86400000.0),0),1) AS plus_ancien_jours
      FROM operations_jobs WHERE status='uncertain'`,
  },
  {
    // Which tables push the SQL snapshot over its restore ceilings
    // (24 MiB / 250 000 rows): counts only, for the backup_too_large
    // failures observed since 2026-12-14.
    id: 'big-tables',
    title: 'Grosses tables candidates au dépassement sauvegarde (lignes, comptage seul)',
    // Scalar subqueries, not UNION ALL: D1 caps compound SELECT terms.
    sql: `SELECT
      (SELECT COUNT(*) FROM operations_jobs) AS operations_jobs,
      (SELECT COUNT(*) FROM operations_alerts) AS operations_alerts,
      (SELECT COUNT(*) FROM traffic_daily) AS traffic_daily,
      (SELECT COUNT(*) FROM traffic_visitors) AS traffic_visitors,
      (SELECT COUNT(*) FROM messages) AS messages,
      (SELECT COUNT(*) FROM resources) AS resources,
      (SELECT COUNT(*) FROM runs) AS runs,
      (SELECT COUNT(*) FROM model_latency_samples) AS model_latency_samples,
      (SELECT COUNT(*) FROM model_routing_journal) AS model_routing_journal,
      (SELECT COUNT(*) FROM connector_policy_events) AS connector_policy_events,
      (SELECT COUNT(*) FROM provider_usage) AS provider_usage,
      (SELECT COUNT(*) FROM credit_ledger) AS credit_ledger,
      (SELECT COUNT(*) FROM agent_work_events) AS agent_work_events,
      (SELECT COUNT(*) FROM tool_events) AS tool_events,
      (SELECT COUNT(*) FROM browser_events) AS browser_events,
      (SELECT COUNT(*) FROM api_rate_limits) AS api_rate_limits,
      (SELECT COUNT(*) FROM notification_outbox) AS notification_outbox,
      (SELECT COUNT(*) FROM user_notifications) AS user_notifications,
      (SELECT COUNT(*) FROM billing_events) AS billing_events,
      (SELECT COUNT(*) FROM feed_units) AS feed_units,
      (SELECT COUNT(*) FROM operations_backup_progress) AS operations_backup_progress`,
  },
  {
    id: 'traffic-by-day',
    title: 'Trafic app par jour (14 j : vues, bots, interne)',
    sql: `SELECT day AS jour,
      COALESCE(SUM(CASE WHEN dim='views' THEN n ELSE 0 END),0) AS vues,
      COALESCE(SUM(CASE WHEN dim='bot' THEN n ELSE 0 END),0) AS bots,
      COALESCE(SUM(CASE WHEN dim='internal' THEN n ELSE 0 END),0) AS interne
      FROM traffic_daily
      WHERE scope='app' AND key='public-v2' AND day>=date('now','-14 days')
      GROUP BY day ORDER BY day`,
  },
  {
    id: 'traffic-sources',
    title: 'Trafic app par source et appareil (30 j, valeurs grossières)',
    sql: `SELECT dim, value, SUM(n) AS n FROM traffic_daily
      WHERE scope='app' AND key='public-v2' AND dim IN ('source','device')
        AND day>=date('now','-30 days')
      GROUP BY dim, value ORDER BY dim, n DESC LIMIT 40`,
  },
  {
    id: 'connections',
    title: 'Connexions par provider (expirées incluses, token jamais lu)',
    sql: `SELECT provider, COUNT(*) AS n,
      COALESCE(SUM(CASE WHEN expires_at IS NOT NULL AND expires_at<${NOW} THEN 1 ELSE 0 END),0) AS expirees
      FROM connections GROUP BY provider ORDER BY n DESC LIMIT 30`,
  },
  {
    id: 'connector-sessions',
    title: 'Sessions connecteurs par mode',
    sql: `SELECT mode, COUNT(*) AS n FROM connector_sessions GROUP BY mode ORDER BY n DESC`,
  },
  {
    // B-36 shadow evidence: which connector tools actually ran, how they
    // were classified, and whether enforced mode ever fired. This is the
    // only basis on which a read tool may join the verified allowlist
    // before COMPOSIO_ALLOWLIST_ENFORCED can flip.
    id: 'connector-policy-shadow',
    title: 'Politique connecteurs B-36 (shadow : appels par outil/décision, 30 j)',
    sql: `SELECT toolkit, tool_slug, decision, reason, enforced, COUNT(*) AS n,
      MAX(created_at) AS dernier_appel
      FROM connector_policy_events WHERE created_at>=${DAYS(30)}
      GROUP BY toolkit, tool_slug, decision, reason, enforced
      ORDER BY n DESC LIMIT 60`,
  },
  {
    id: 'browser-sessions',
    title: 'Sessions navigateur par statut',
    sql: `SELECT status, COUNT(*) AS n, COALESCE(SUM(active),0) AS actives,
      COALESCE(SUM(CASE WHEN created_at>=${DAYS(7)} THEN 1 ELSE 0 END),0) AS creees_7j
      FROM browser_sessions GROUP BY status ORDER BY n DESC LIMIT 30`,
  },
  {
    id: 'resources-by-kind',
    title: 'Ressources par kind/statut (livrables inclus, titres jamais lus)',
    sql: `SELECT kind, status, COUNT(*) AS n FROM resources
      GROUP BY kind, status ORDER BY n DESC LIMIT 40`,
  },
];

// Colonnes de contenu ou d'identité : interdites dans toute requête de mesure,
// même en WHERE/GROUP BY. Les identifiants techniques ne sont tolérés qu'à
// l'intérieur d'un COUNT(DISTINCT …) (vérifié par le test du lot).
export const FORBIDDEN_COLUMNS = [
  'email', 'content', 'objective', 'subject', 'body', 'title', 'instruction',
  'criteria', 'token_hash', 'encrypted_token', 'payload', 'detail', 'data',
  'result', 'hash', 'author_name', 'author_id', 'name', 'rate',
  'usage', 'observation', 'last_error', 'target', 'reference', 'actor',
  'checkout_url', 'transaction_id', 'session_id', 'request_id',
];

/** Garde-fou : une requête de mesure est un SELECT agrégé unique, sans contenu. */
export function validateAggregateQuery(sql) {
  const problems = [];
  const text = String(sql || '').trim();
  if (!/^SELECT\b/i.test(text) && !/^WITH\b/i.test(text)) problems.push('doit commencer par SELECT/WITH');
  if (text.includes(';')) problems.push('point-virgule interdit (une seule requête)');
  if (/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|PRAGMA|ATTACH|REPLACE|VACUUM)\b/i.test(text))
    problems.push('écriture interdite');
  if (/SELECT\s+\*/i.test(text)) problems.push('SELECT * interdit');
  if (!/\b(COUNT|SUM|AVG|MAX|MIN)\s*\(/i.test(text)) problems.push('aucun agrégat');
  // Présence booléenne seulement : « session_id IS NULL » mesure une étape
  // du funnel sans jamais lire ni sortir la valeur de l'identifiant.
  const scanned = text.replace(/\b(session_id|transaction_id|checkout_url)\s+IS\s+(NOT\s+)?NULL\b/gi, 'presence');
  for (const column of FORBIDDEN_COLUMNS) {
    if (new RegExp(`\\b${column}\\b`, 'i').test(scanned))
      problems.push(`colonne interdite: ${column}`);
  }
  return problems;
}

/** Rend des lignes D1 en tableau markdown borné (log + résumé GitHub). */
export function formatRows(rows, maxRows = 60) {
  if (!Array.isArray(rows) || rows.length === 0) return '_(aucune ligne)_';
  const columns = Object.keys(rows[0]);
  const cell = (value) => String(value ?? '∅').replace(/\|/g, '\\|').slice(0, 80);
  const lines = [
    `| ${columns.join(' | ')} |`,
    `| ${columns.map(() => '---').join(' | ')} |`,
    ...rows.slice(0, maxRows).map((row) => `| ${columns.map((c) => cell(row[c])).join(' | ')} |`),
  ];
  if (rows.length > maxRows) lines.push(`_… ${rows.length - maxRows} lignes de plus (tronqué)_`);
  return lines.join('\n');
}
