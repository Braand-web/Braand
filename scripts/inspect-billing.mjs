#!/usr/bin/env node
// Diagnostic lecture seule du métrage et du rapprochement en production D1.
// Requêtes fixes (aucun input utilisateur) : identifiants, statuts,
// compteurs, horodatages — jamais de contenu de conversation ni de secret.
const API = 'https://api.cloudflare.com/client/v4';
const WORKER = 'aira-production';
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !token) { console.error('Credentials missing'); process.exit(1); }

async function cloudflare(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const codes = Array.isArray(body?.errors) ? body.errors.map((e) => e.code + ': ' + e.message).join(' | ') : 'unreadable response';
    throw new Error('Cloudflare HTTP ' + response.status + ' (' + codes + ')');
  }
  return body.result;
}

const QUERIES = [
  ['jobs', "SELECT id,name,status,error_code,datetime(created_at/1000,'unixepoch') AS created,datetime(updated_at/1000,'unixepoch') AS updated FROM operations_jobs ORDER BY created_at DESC LIMIT 8"],
  ['provider_usage_recent', "SELECT provider,role,status,request_id IS NOT NULL AS has_request,cost_xaf IS NOT NULL AS has_cost,datetime(created_at/1000,'unixepoch') AS created FROM provider_usage ORDER BY created_at DESC LIMIT 10"],
  ['provider_usage_by_status', "SELECT status, COUNT(*) AS n, MAX(datetime(created_at/1000,'unixepoch')) AS newest FROM provider_usage GROUP BY status"],
  ['holds', "SELECT id,status,units,reference,datetime(created_at/1000,'unixepoch') AS created,datetime(updated_at/1000,'unixepoch') AS updated FROM credit_holds ORDER BY created_at DESC LIMIT 8"],
  ['runs', "SELECT id,status,error_code IS NOT NULL AS has_error,datetime(created_at/1000,'unixepoch') AS created,datetime(updated_at/1000,'unixepoch') AS updated FROM runs ORDER BY created_at DESC LIMIT 8"],
];

async function main() {
  const settings = await cloudflare('/accounts/' + account + '/workers/scripts/' + WORKER + '/settings');
  const db = (settings.bindings || []).find((b) => b.name === 'DB');
  if (!db || db.type !== 'd1') throw new Error('DB binding not found');
  for (const [name, sql] of QUERIES) {
    try {
      const result = await cloudflare('/accounts/' + account + '/d1/database/' + db.id + '/query', { method: 'POST', body: JSON.stringify({ sql, params: [] }) });
      const first = Array.isArray(result) ? result[0] : result;
      const rows = first?.results ?? [];
      console.log('## ' + name + ' (' + rows.length + ' rows)');
      if (rows.length) console.log(Object.keys(rows[0]).join(' | '));
      for (const row of rows) console.log(Object.values(row).map((v) => v === null ? '·' : String(v)).join(' | '));
    } catch (error) { console.log('## ' + name + ' FAILED: ' + error.message); }
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
