// Clickable citation for an external fact: only a real http(s) URL without
// credentials becomes a link; anything else yields null, never a fake source.
export function safeSourceUrl(raw) {
  if (typeof raw !== 'string') return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
  return url.href;
}

export function markdownCitation({ title, url, accessedAt } = {}) {
  const href = safeSourceUrl(url);
  if (!href) return null;
  const domain = new URL(href).hostname.replace(/^www\./u, '');
  const label = (typeof title === 'string' && title.trim() ? title.trim() : domain)
    .replace(/[\[\]()]/gu, ' ').replace(/\s+/gu, ' ').slice(0, 160);
  const date = Number.isFinite(accessedAt)
    ? ` (consulté le ${new Date(accessedAt).toISOString().slice(0, 10)})` : '';
  return `[${label}](${href})${date}`;
}
