#!/usr/bin/env node
// Smoke test production (B-74) — après chaque déploiement (étape CI) et
// toutes les 6 h (workflow smoke-prod.yml).
// Usage : node scripts/smoke-prod.mjs [https://braand.fun]
// Lecture seule. Contrôles : health, home sans landing, en-têtes de
// sécurité, pricing, /auth/form anonyme, /api/workspace refusé sans session,
// et révision déployée si CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID sont
// présents (EXPECTED_SHA, optionnel, exige cette révision exacte — c'est le
// cas en post-déploiement CI). Code de sortie 1 + ::error:: si un contrôle
// échoue : le run GitHub échoue, c'est l'alerte.
import { appendFileSync } from 'node:fs';
import { evaluateSmoke } from '../lib/smoke-checks.mjs';
import { productionSourceAnnotation } from './production-source-policy.mjs';

const base = (process.argv[2] || 'https://braand.fun').replace(/\/$/u, '');

async function fetchCheck(path, { json = false, text = false } = {}) {
  try {
    const response = await fetch(base + path, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    const headers = Object.fromEntries(response.headers.entries());
    let body = null;
    let bodyText;
    if (json) { try { body = await response.json(); } catch { body = null; } }
    else if (text) bodyText = (await response.text().catch(() => '')).slice(0, 512000);
    else await response.body?.cancel().catch(() => undefined);
    return { status: response.status, headers, body, bodyText };
  } catch (error) {
    return { status: 0, headers: {}, body: null, error: String(error?.message || error) };
  }
}

// Révision réellement déployée, via l'annotation du Worker (même méthode que
// scripts/inspect-production-source.mjs). Sans credentials Cloudflare, le
// contrôle est simplement absent (smoke local) — sauf si EXPECTED_SHA est
// exigé, auquel cas une révision illisible fait échouer le smoke.
async function deployedRevision() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const expectedSha = process.env.EXPECTED_SHA || '';
  if (!token || !account) return expectedSha ? { deployedSha: '', expectedSha } : undefined;
  try {
    const root = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/aira-production`;
    const read = async (suffix) => {
      const response = await fetch(root + suffix, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) throw new Error(`Cloudflare HTTP ${response.status}`);
      return body.result;
    };
    const deployments = (await read('/deployments')).deployments;
    const active = deployments[0];
    if (!active || active.versions.length !== 1 || active.versions[0].percentage !== 100)
      throw new Error('trafic de production partagé entre versions');
    const current = await read(`/versions/${active.versions[0].version_id}`);
    let annotation;
    try {
      annotation = productionSourceAnnotation(current);
    } catch {
      const history = [];
      const ids = [...new Set(deployments.flatMap((d) => d.versions.map((v) => v.version_id)))]
        .filter((id) => id !== current.id).slice(0, 10);
      for (const id of ids) history.push(await read(`/versions/${id}`));
      annotation = productionSourceAnnotation(current, history);
    }
    const deployedSha = annotation.match(/\b[a-f0-9]{40}\b/u)?.[0] || '';
    return { deployedSha, expectedSha };
  } catch {
    return { deployedSha: '', expectedSha };
  }
}

const [health, home, pricing, authForm, workspaceAnon, revision] = await Promise.all([
  fetchCheck('/api/health', { json: true }),
  fetchCheck('/', { text: true }),
  fetchCheck('/pricing'),
  fetchCheck('/auth/form', { json: true }),
  fetchCheck('/api/workspace'),
  deployedRevision(),
]);
const result = evaluateSmoke({ health, home, pricing, authForm, workspaceAnon, revision });
const lines = result.checks.map(
  (check) => `${check.ok ? 'OK  ' : 'ÉCHEC'} ${check.name} — ${check.detail}`);
for (const line of lines) console.log(line);
console.log(result.ok ? `Smoke OK sur ${base}` : `Smoke EN ÉCHEC sur ${base}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    `## Smoke production ${result.ok ? 'OK' : 'EN ÉCHEC'} — ${base}\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
if (!result.ok) {
  const failed = result.checks.filter((check) => !check.ok).map((check) => check.name).join(', ');
  console.error(`::error::Smoke production EN ÉCHEC sur ${base} : ${failed}`);
}
process.exit(result.ok ? 0 : 1);
