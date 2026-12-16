import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import {
  INSPECT_QUERIES,
  formatRows,
  validateAggregateQuery,
} from "../lib/inspect-sessions-queries.mjs";
import { evaluateSmoke } from "../lib/smoke-checks.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");

test("mesure sessions: every query is an aggregate without content or identity", () => {
  assert.ok(INSPECT_QUERIES.length >= 25, `${INSPECT_QUERIES.length} requêtes`);
  assert.equal(new Set(INSPECT_QUERIES.map((q) => q.id)).size, INSPECT_QUERIES.length);
  for (const query of INSPECT_QUERIES) {
    assert.deepEqual(validateAggregateQuery(query.sql), [], query.id);
    // Les identifiants ne vivent que dans COUNT(DISTINCT …), jamais en sortie.
    const withoutDistinct = query.sql
      .replace(/COUNT\(DISTINCT\s+(?:CASE\b.*?END|\w+)\)/gis, "COUNT(*)")
      .replace(/\bON\s+[\w.]+=[\w.]+/gi, "ON jointure");
    assert.doesNotMatch(withoutDistinct, /\b\w+_id\b/i, `${query.id}: identifiant hors COUNT(DISTINCT)`);
  }
  for (const id of ["users", "sessions", "funnel", "runs-by-day", "agent-work",
    "agent-steps-abandoned", "tool-usage", "provider-usage", "model-latency",
    "credit-holds", "credit-ledger", "billing-orders", "support",
    "feedback-satisfaction", "operations-alerts", "traffic-by-day",
    "connections", "browser-sessions"]) {
    assert.ok(INSPECT_QUERIES.some((q) => q.id === id), `section manquante: ${id}`);
  }
  // Le garde-fou refuse vraiment le contenu et l'écriture.
  assert.ok(validateAggregateQuery("SELECT email, COUNT(*) FROM auth_users").length > 0);
  assert.ok(validateAggregateQuery("DELETE FROM runs").length > 0);
  assert.ok(validateAggregateQuery("SELECT * FROM runs").length > 0);
  assert.ok(validateAggregateQuery("SELECT status FROM runs").length > 0);
});

test("mesure sessions: every table exists in the drizzle schema sources", () => {
  const sources = [
    ...readdirSync(path.join(root, "drizzle")).filter((f) => f.endsWith(".sql"))
      .map((f) => read(`drizzle/${f}`)),
    ...readdirSync(path.join(root, "db")).filter((f) => f.endsWith(".ts"))
      .map((f) => read(`db/${f}`)),
  ].join("\n");
  const known = new Set();
  for (const match of sources.matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+`?(\w+)`?/gi))
    known.add(match[1]);
  for (const match of sources.matchAll(/sqliteTable\(\s*['"](\w+)['"]/g))
    known.add(match[1]);
  assert.ok(known.size > 40, `schéma lu: ${known.size} tables`);
  for (const query of INSPECT_QUERIES) {
    const ctes = new Set([...query.sql.matchAll(/\bWITH\s+(\w+)\s+AS\b/gi)].map((m) => m[1]));
    for (const match of query.sql.matchAll(/\b(?:FROM|JOIN)\s+(\w+)/gi)) {
      if (ctes.has(match[1])) continue;
      assert.ok(known.has(match[1]), `${query.id}: table inconnue au schéma: ${match[1]}`);
    }
  }
});

// Schéma minimal (colonnes réellement lues) + quelques lignes : chaque
// requête doit s'exécuter en SQLite, comme sur D1, et rendre des agrégats.
const STUB_SCHEMA = {
  auth_users: "id TEXT, verified_at INTEGER, created_at INTEGER",
  auth_sessions: "user_id TEXT, expires_at INTEGER, created_at INTEGER",
  traffic_daily: "day TEXT, scope TEXT, key TEXT, dim TEXT, value TEXT, n INTEGER",
  traffic_visitors: "day TEXT, scope TEXT, key TEXT, hash TEXT",
  messages: "workspace_id TEXT, role TEXT, created_at INTEGER",
  resources: "workspace_id TEXT, kind TEXT, status TEXT",
  billing_orders: "organization_id TEXT, status TEXT, amount INTEGER, created_at INTEGER",
  workspaces: "id TEXT",
  organizations: "id TEXT",
  organization_members: "active INTEGER",
  runs: "status TEXT, created_at INTEGER",
  agent_work: "id TEXT, status TEXT, error_code TEXT, created_at INTEGER, updated_at INTEGER",
  agent_work_steps: "work_id TEXT, status TEXT",
  agent_tool_usage: "provider TEXT, status TEXT, actual_units INTEGER, created_at INTEGER",
  provider_usage: "provider TEXT, status TEXT, cost_xaf REAL, created_at INTEGER",
  model_latency_samples: "model TEXT, duration_ms INTEGER, first_text_ms INTEGER, created_at INTEGER",
  credit_holds: "status TEXT, units INTEGER, created_at INTEGER",
  credit_lots: "frozen INTEGER, balance INTEGER",
  credit_ledger: "kind TEXT, units INTEGER, created_at INTEGER",
  support_tickets: "category TEXT, status TEXT, first_response_due_at INTEGER",
  response_feedback: "feedback TEXT, updated_at INTEGER",
  feedback_posts: "type TEXT, status TEXT, vote_count INTEGER",
  operations_alerts: "category TEXT, status TEXT, observations INTEGER, last_seen_at INTEGER",
  connections: "provider TEXT, expires_at INTEGER",
  connector_sessions: "mode TEXT",
  browser_sessions: "status TEXT, active INTEGER, created_at INTEGER",
};

test("mesure sessions: every query executes against a stub SQLite schema", () => {
  const db = new DatabaseSync(":memory:");
  const now = Date.now();
  for (const [table, columns] of Object.entries(STUB_SCHEMA))
    db.exec(`CREATE TABLE ${table} (${columns})`);
  db.exec(`INSERT INTO auth_users VALUES ('u1', ${now}, ${now}), ('u2', ${now}, ${now - 40 * 86400000})`);
  db.exec(`INSERT INTO auth_sessions VALUES ('u1', ${now + 86400000}, ${now})`);
  db.exec(`INSERT INTO runs VALUES ('completed', ${now}), ('failed', ${now})`);
  db.exec(`INSERT INTO messages VALUES ('w1', 'user', ${now})`);
  db.exec(`INSERT INTO resources VALUES ('w1', 'deliverable', 'saved')`);
  db.exec(`INSERT INTO billing_orders VALUES ('o1', 'paid', 4900, ${now})`);
  db.exec(`INSERT INTO traffic_daily VALUES (date('now'), 'app', 'public-v2', 'views', '', 12)`);
  db.exec(`INSERT INTO model_latency_samples VALUES ('m1', 1000, 200, ${now}), ('m1', 3000, 400, ${now})`);
  for (const query of INSPECT_QUERIES) {
    const rows = db.prepare(query.sql).all();
    assert.ok(Array.isArray(rows), query.id);
  }
  const funnel = db.prepare(INSPECT_QUERIES.find((q) => q.id === "funnel").sql).all()[0];
  assert.equal(funnel.inscrits, 2);
  assert.equal(funnel.premier_message_espaces, 1);
  assert.equal(funnel.premier_livrable_espaces, 1);
  assert.equal(funnel.premier_paiement_organisations, 1);
  assert.equal(funnel.visites_vues_30j, 12);
  const users = db.prepare(INSPECT_QUERIES.find((q) => q.id === "users").sql).all()[0];
  assert.equal(users.nouveaux_7j, 1);
  assert.equal(users.nouveaux_30j, 1);
  db.close();
});

test("mesure sessions: formatRows renders a bounded markdown table", () => {
  assert.equal(formatRows([]), "_(aucune ligne)_");
  const table = formatRows([{ status: "failed", n: 3 }, { status: null, n: 0 }]);
  assert.match(table, /\| status \| n \|/);
  assert.match(table, /\| failed \| 3 \|/);
  assert.match(table, /∅/);
});

const GOOD_SMOKE = {
  health: { status: 200, body: { status: "ok" } },
  home: {
    status: 200,
    headers: {
      "strict-transport-security": "max-age=31536000",
      "content-security-policy": "frame-ancestors 'self'",
      "x-content-type-options": "nosniff",
    },
    bodyText: "<html>studio Braand</html>",
  },
  pricing: { status: 200 },
  authForm: { status: 200, body: { authenticated: false } },
  workspaceAnon: { status: 401 },
  revision: { deployedSha: "a".repeat(40), expectedSha: "a".repeat(40) },
};

test("smoke B-74: home sans landing, auth, workspace anonyme et révision", () => {
  assert.equal(evaluateSmoke(GOOD_SMOKE).ok, true);
  const landing = evaluateSmoke({
    ...GOOD_SMOKE,
    home: { ...GOOD_SMOKE.home, bodyText: '<video src="/onboarding/demo-1280.mp4">' },
  });
  assert.equal(landing.ok, false);
  assert.ok(landing.checks.some((c) => c.name === "home sans landing" && !c.ok));
  assert.equal(evaluateSmoke({ ...GOOD_SMOKE, workspaceAnon: { status: 200 } }).ok, false);
  assert.equal(evaluateSmoke({ ...GOOD_SMOKE, authForm: { status: 503, body: {} } }).ok, false);
  assert.equal(evaluateSmoke({
    ...GOOD_SMOKE,
    revision: { deployedSha: "b".repeat(40), expectedSha: "a".repeat(40) },
  }).ok, false);
  assert.equal(evaluateSmoke({
    ...GOOD_SMOKE, revision: { deployedSha: "", expectedSha: "a".repeat(40) },
  }).ok, false);
  // Sans révision attendue, une révision lisible suffit ; sans les entrées
  // optionnelles, l'ancien comportement est inchangé.
  assert.equal(evaluateSmoke({
    ...GOOD_SMOKE, revision: { deployedSha: "c".repeat(40), expectedSha: "" },
  }).ok, true);
  const legacy = { health: GOOD_SMOKE.health, home: GOOD_SMOKE.home, pricing: GOOD_SMOKE.pricing };
  assert.equal(evaluateSmoke(legacy).ok, true);
});

test("workflows mesure + smoke: dispatch, schedule, secret existant, lecture seule", () => {
  const inspect = read(".github/workflows/inspect-sessions.yml");
  assert.match(inspect, /workflow_dispatch/);
  assert.match(inspect, /schedule:/);
  assert.match(inspect, /secrets\.CLOUDFLARE_API_TOKEN/);
  assert.match(inspect, /node scripts\/inspect-sessions\.mjs/);
  assert.match(inspect, /permissions:\s*\n\s+contents: read/);
  assert.doesNotMatch(inspect, /contents: write|pull-requests: write/);

  const smoke = read(".github/workflows/smoke-prod.yml");
  assert.match(smoke, /workflow_dispatch/);
  assert.match(smoke, /schedule:/);
  assert.match(smoke, /node scripts\/smoke-prod\.mjs https:\/\/braand\.fun/);

  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /Smoke production after deploy \(B-74\)/);
  assert.match(ci, /EXPECTED_SHA: \$\{\{ github\.sha \}\}/);
});
