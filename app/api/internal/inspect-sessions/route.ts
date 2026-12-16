import {config, db, failure} from '@/lib/server';
import {AppError} from '@/lib/core.mjs';
import {INSPECT_QUERIES, formatRows, validateAggregateQuery} from '@/lib/inspect-sessions-queries.mjs';

// Aggregate-only session report through the Worker's own D1 binding: the CI
// Cloudflare token has no D1 permission (code 7403). The inspect workflow
// sets a one-shot INSPECT_TOKEN secret, calls this endpoint, then deletes
// the secret. Without the secret the endpoint is closed (503). Queries are
// fixed in code and validated as aggregates before any of them runs.
function tokenMatches(given: string | null, expected: string) {
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function POST(request: Request) {
  try {
    const expected = config().INSPECT_TOKEN;
    if (!expected || expected.length < 32) throw new AppError('Inspection fermée.', 503, 'inspect_closed');
    if (!tokenMatches(request.headers.get('x-inspect-token'), expected)) {
      throw new AppError('Jeton d’inspection invalide.', 403, 'inspect_forbidden');
    }
    for (const query of INSPECT_QUERIES) {
      const problems = validateAggregateQuery(query.sql);
      if (problems.length) throw new AppError(`Requête ${query.id} refusée.`, 500, 'inspect_query_refused');
    }
    const database = db();
    const lines = [`# Mesure sessions Braand — ${new Date().toISOString()}`, ''];
    let answered = 0;
    for (const query of INSPECT_QUERIES) {
      lines.push(`## ${query.title}`, '');
      try {
        const result = await database.prepare(query.sql).all<Record<string, unknown>>();
        lines.push(formatRows(result.results), '');
        answered += 1;
      } catch (error) {
        lines.push(`_Section indisponible : ${String(error instanceof Error ? error.message : error).slice(0, 300)}_`, '');
      }
    }
    lines.push('---', `Sections répondues : ${answered}/${INSPECT_QUERIES.length}`);
    return new Response(lines.join('\n'), {
      status: answered ? 200 : 500,
      headers: {'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store'},
    });
  } catch (error) {
    return failure(error);
  }
}
