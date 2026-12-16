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
      ROUND(MAX((${NOW}-last_seen_at)/3600000.0),1) AS derniere_vue_heures
      FROM operations_alerts WHERE status='open'
      GROUP BY category ORDER BY ouvertes DESC LIMIT 30`,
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
  for (const column of FORBIDDEN_COLUMNS) {
    if (new RegExp(`\\b${column}\\b`, 'i').test(text))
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
