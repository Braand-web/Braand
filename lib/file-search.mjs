// Full-text search over the user's own files: accent-insensitive matching,
// title hits ranked above body hits, bounded snippet around the first match.
export const normalizeForSearch = value => String(value ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase();

export function searchSnippet(text, query, radius = 90) {
  const haystack = normalizeForSearch(text), needle = normalizeForSearch(query).trim();
  if (!needle) return '';
  const at = haystack.indexOf(needle);
  if (at < 0) return String(text ?? '').slice(0, radius * 2);
  const start = Math.max(0, at - radius), end = Math.min(String(text).length, at + needle.length + radius);
  return `${start > 0 ? '…' : ''}${String(text).slice(start, end).replace(/\s+/gu, ' ')}${end < String(text).length ? '…' : ''}`;
}

/** rows: [{id,title,text,updatedAt}] → ranked [{id,title,snippet,score,updatedAt}] */
export function rankFileSearch(rows, query, limit = 20) {
  const needle = normalizeForSearch(query).trim();
  if (needle.length < 2) return [];
  const terms = needle.split(/\s+/u).filter(Boolean);
  return (Array.isArray(rows) ? rows : [])
    .map(row => {
      const title = normalizeForSearch(row.title), body = normalizeForSearch(row.text);
      let score = 0;
      for (const term of terms) {
        if (title.includes(term)) score += 3;
        if (body.includes(term)) score += 1;
      }
      if (title.includes(needle)) score += 2;
      return { id: row.id, title: row.title, updatedAt: row.updatedAt ?? null, score, snippet: searchSnippet(row.text || row.title, terms[0]) };
    })
    .filter(row => row.score > 0)
    .sort((a, b) => b.score - a.score || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, Math.max(1, Math.min(50, limit)));
}
