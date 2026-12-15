#!/usr/bin/env node
// Smoke test production (B-74) — à lancer après chaque déploiement.
// Usage : node scripts/smoke-prod.mjs [https://braand.fun]
// Lecture seule, aucun secret, code de sortie 1 si un contrôle échoue.
import { evaluateSmoke } from '../lib/smoke-checks.mjs';

const base = (process.argv[2] || 'https://braand.fun').replace(/\/$/u, '');
const timeout = AbortSignal.timeout(15000);

async function fetchCheck(path) {
  try {
    const response = await fetch(base + path, { redirect: 'manual', signal: timeout });
    const headers = Object.fromEntries(response.headers.entries());
    let body = null;
    if (path.includes('health')) { try { body = await response.json(); } catch { body = null; } }
    else await response.body?.cancel().catch(() => undefined);
    return { status: response.status, headers, body };
  } catch (error) {
    return { status: 0, headers: {}, body: null, error: String(error?.message || error) };
  }
}

const [health, home, pricing] = await Promise.all([
  fetchCheck('/api/health'), fetchCheck('/'), fetchCheck('/pricing'),
]);
const result = evaluateSmoke({ health, home, pricing });
for (const check of result.checks)
  console.log(`${check.ok ? 'OK  ' : 'ÉCHEC'} ${check.name} — ${check.detail}`);
console.log(result.ok ? `Smoke OK sur ${base}` : `Smoke EN ÉCHEC sur ${base}`);
process.exit(result.ok ? 0 : 1);
