// Production smoke checks (B-74): pure evaluation of what the script fetched,
// so the logic is unit-tested without touching the network.
export function evaluateSmoke({ health, home, pricing } = {}) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
  add('health status', health?.status === 200 && health?.body?.status === 'ok',
    `HTTP ${health?.status ?? '?'} / ${health?.body?.status ?? 'corps illisible'}`);
  const headers = home?.headers ?? {};
  const header = name => String(headers[name] ?? headers[name.toLowerCase()] ?? '');
  add('home reachable', home?.status >= 200 && home?.status < 400, `HTTP ${home?.status ?? '?'}`);
  add('HSTS', /max-age=\d+/u.test(header('strict-transport-security')), header('strict-transport-security') || 'absent');
  add('CSP frame-ancestors', header('content-security-policy').includes('frame-ancestors'),
    header('content-security-policy') || 'absent');
  add('nosniff', header('x-content-type-options') === 'nosniff', header('x-content-type-options') || 'absent');
  add('pricing reachable', pricing?.status >= 200 && pricing?.status < 400, `HTTP ${pricing?.status ?? '?'}`);
  return { ok: checks.every(check => check.ok), checks };
}
