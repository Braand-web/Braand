#!/usr/bin/env node
// Mesure sessions production (ordre Franck 16/12) — rapport AGRÉGÉ lecture
// seule sur la D1 de production, imprimé dans le log du workflow
// inspect-sessions.yml (+ résumé GitHub). Zéro contenu, zéro identifiant
// personnel : les requêtes vivent dans lib/inspect-sessions-queries.mjs et
// sont validées par validateAggregateQuery avant tout envoi.
//
// Usage CI : CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID (secrets existants),
// BRAAND_PRODUCTION_D1_ID optionnel (sinon découvert via le binding DB du
// Worker aira-production, comme scripts/prepare-production-deploy.mjs).
// Usage local : node scripts/inspect-sessions.mjs --dry-run (requêtes seules).
// Code de sortie : 0 si au moins une requête a répondu (une table absente
// n'échoue que sa section), 1 si credentials absents ou tout a échoué.
import { appendFileSync } from 'node:fs';
import { INSPECT_QUERIES, formatRows, validateAggregateQuery } from '../lib/inspect-sessions-queries.mjs';

const API = 'https://api.cloudflare.com/client/v4';
const WORKER = 'aira-production';

async function cloudflare(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const codes = Array.isArray(body?.errors)
      ? body.errors.map((e) => `${e.code}: ${e.message}`).join(' | ')
      : 'réponse illisible';
    throw new Error(`Cloudflare HTTP ${response.status} (${codes})`);
  }
  return body.result;
}

async function discoverDatabaseId(account, token) {
  if (process.env.BRAAND_PRODUCTION_D1_ID) return process.env.BRAAND_PRODUCTION_D1_ID;
  const settings = await cloudflare(
    `/accounts/${account}/workers/scripts/${WORKER}/settings`, token);
  const binding = (settings.bindings || []).find((item) => item.name === 'DB');
  if (!binding || binding.type !== 'd1' || !binding.id)
    throw new Error('Binding DB (D1) introuvable sur le Worker de production');
  return binding.id;
}

async function runQuery(account, databaseId, token, sql) {
  const result = await cloudflare(
    `/accounts/${account}/d1/database/${databaseId}/query`, token,
    { method: 'POST', body: JSON.stringify({ sql, params: [] }) });
  const first = Array.isArray(result) ? result[0] : result;
  return first?.results ?? [];
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const lines = [`# Mesure sessions Braand — ${new Date().toISOString()}`, ''];
  let answered = 0;
  let failed = 0;

  // Garde-fou avant tout : une requête non agrégée ou lisant du contenu
  // arrête le rapport entier, elle ne part jamais vers la production.
  for (const query of INSPECT_QUERIES) {
    const problems = validateAggregateQuery(query.sql);
    if (problems.length) throw new Error(`Requête ${query.id} refusée: ${problems.join(', ')}`);
  }

  if (dryRun) {
    for (const query of INSPECT_QUERIES)
      lines.push(`## ${query.title}`, '', '```sql', query.sql.replace(/\s+/g, ' ').trim(), '```', '');
    console.log(lines.join('\n'));
    return;
  }

  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account)
    throw new Error('CLOUDFLARE_API_TOKEN et CLOUDFLARE_ACCOUNT_ID sont requis (secrets GitHub Actions)');
  const databaseId = await discoverDatabaseId(account, token);

  for (const query of INSPECT_QUERIES) {
    lines.push(`## ${query.title}`, '');
    try {
      const rows = await runQuery(account, databaseId, token, query.sql);
      lines.push(formatRows(rows), '');
      answered += 1;
    } catch (error) {
      // Table absente (migration non appliquée) ou colonne renommée : la
      // section le dit, le reste du rapport continue.
      lines.push(`_Section indisponible : ${String(error?.message || error).slice(0, 300)}_`, '');
      failed += 1;
    }
  }
  lines.push(`---`, `Sections répondues : ${answered}/${INSPECT_QUERIES.length} (${failed} indisponibles)`);
  const report = lines.join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
  if (answered === 0) {
    console.error('::error::Mesure sessions : aucune requête n\'a répondu, voir le log ci-dessus');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(`::error::Mesure sessions en échec : ${String(error?.message || error)}`);
  process.exit(1);
});
