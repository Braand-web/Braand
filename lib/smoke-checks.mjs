// Production smoke checks (B-74): pure evaluation of what the script fetched,
// so the logic is unit-tested without touching the network. Optional inputs
// (authForm, workspaceAnon, revision, home body text) are only checked when
// provided, so older callers keep their exact behaviour.

// Assets de l'ancienne landing visiteur, supprimée le 16/12/2026 : leur
// retour dans le HTML de la home signe une régression de déploiement.
export const LANDING_MARKERS = ['demo-1280', 'demo-poster', '/onboarding/', 'guest-landing'];

export function evaluateSmoke({ health, home, pricing, authForm, workspaceAnon, revision } = {}) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
  add('health status', health?.status === 200 && health?.body?.status === 'ok',
    `HTTP ${health?.status ?? '?'} / ${health?.body?.status ?? 'corps illisible'}`);
  const headers = home?.headers ?? {};
  const header = name => String(headers[name] ?? headers[name.toLowerCase()] ?? '');
  add('home reachable', home?.status >= 200 && home?.status < 400, `HTTP ${home?.status ?? '?'}`);
  if (typeof home?.bodyText === 'string') {
    const found = LANDING_MARKERS.filter(marker => home.bodyText.includes(marker));
    add('home sans landing', found.length === 0,
      found.length ? `marqueurs landing présents: ${found.join(', ')}` : 'aucun marqueur landing');
  }
  add('HSTS', /max-age=\d+/u.test(header('strict-transport-security')), header('strict-transport-security') || 'absent');
  add('CSP frame-ancestors', header('content-security-policy').includes('frame-ancestors'),
    header('content-security-policy') || 'absent');
  add('nosniff', header('x-content-type-options') === 'nosniff', header('x-content-type-options') || 'absent');
  add('pricing reachable', pricing?.status >= 200 && pricing?.status < 400, `HTTP ${pricing?.status ?? '?'}`);
  if (authForm !== undefined) {
    add('auth form anonyme', authForm?.status === 200 && authForm?.body?.authenticated === false,
      `HTTP ${authForm?.status ?? '?'} / authenticated=${authForm?.body?.authenticated ?? 'illisible'}`);
  }
  if (workspaceAnon !== undefined) {
    add('workspace anonyme refusé', workspaceAnon?.status === 401,
      `HTTP ${workspaceAnon?.status ?? '?'} (401 attendu sans session)`);
  }
  if (revision !== undefined) {
    const deployed = String(revision?.deployedSha || '');
    const expected = String(revision?.expectedSha || '');
    if (expected) {
      add('révision déployée', deployed === expected,
        deployed ? `déployée ${deployed.slice(0, 12)} / attendue ${expected.slice(0, 12)}` : 'révision déployée illisible');
    } else {
      add('révision déployée', /^[a-f0-9]{40}$/u.test(deployed),
        deployed ? deployed.slice(0, 12) : 'révision déployée illisible');
    }
  }
  return { ok: checks.every(check => check.ok), checks };
}
