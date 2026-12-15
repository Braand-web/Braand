---
name: supabase-project-migration
description: Migrates a Supabase project to a new one — schema, data, storage, functions and frontend.
---

# Migrate a Supabase Project to a New One

Moves a deployed app from one Supabase project to another: database schema and data, storage objects, edge functions, secrets, auth config, downstream webhooks, and every project reference in the frontend. It does not delete or pause the old project — leave it running until the person asks.

## When to Use

- 'connecte ce nouveau supabase', 'migrer vers un autre projet supabase', or a message supplying a new project URL plus a management token (`sbp_…`)

## Procedure

1. Verify access to both projects first: the new project with the pasted `sbp_` token (write it to a local file, never echo it), the old project with the bearer token in `~/.supabase/access-token`. If the pasted token is for a different account, find the old project's token in `~/.supabase/access-token` or existing deploy scripts.
2. Measure the old project's data volume through the query API (`POST https://api.supabase.com/v1/projects/<ref>/database/query`) to pick the migration method. No local Postgres client is needed for a small DB; do not chase `pg_dump` — the Supabase CLI v3 requires Docker (absent here) and the v1 CLI needs a linked project plus a DB password whose reset endpoint does not exist.
3. Extract everything via the query API (it runs as role `postgres`, not superuser): enums, table definitions, policies with their roles, functions, triggers, views, grants and data. Serialize to JSON, generate ordered SQL scripts (extensions, enums, tables, functions, data, constraints, policies), and replay them with a statement-splitting executor against the new project's query API.
4. Verify parity by counts between projects: tables, policies, functions, foreign keys, row counts per table. Compare the full table lists, not just the ones you know about — a partial copy can silently skip whole tables (user-facing ones like vendors, user_roles, subscriptions, chats, messages) and the app only breaks on them later.
5. Storage: create matching buckets, then list and copy the objects. Listing must be recursive (objects can sit in subfolders), and a private bucket's API listing can return empty — read the `storage.objects` rows directly in the database to enumerate what actually exists.
6. Edge functions: deploy from the local repo (see `supabase-edge-function-deploy`). Recover secret values from local files and prior chat history (`mcp_agents.session_search`), and request any still-missing key with `mcp_agents.request_credential`.
7. Auth config: read it via `GET …/config/auth` and apply it to the new one — but treat `smtp_pass` as masked: the management API returns an imprint, not the value, so it cannot be copied by API. Recover the real SMTP secret from its source (the mail-provider key, via `deliobot-secure-credential-retrieval`) and PATCH it onto the new project directly. A copied-then-overwritten vault file is a real risk: never PATCH a test value over a secret slot before the true value is secured.
8. Re-point downstream webhooks (payment providers, etc.) to the new project URL. Where a signing secret is derived from a worker master secret rather than stored, rotate the master at the source and re-derive the dependent value instead of hunting for the original (see `deliobot-secure-credential-retrieval`).
9. Frontend: replace the old project ref in `.env.production`, `index.html` and the Supabase client; grep the repo for the old ref before building, then build and redeploy the way the project deploys (Cloudflare Pages here).
10. Post-migration data pass: image/file URLs stored in database rows still point at the old project. Scan for the old ref across columns, then SQL-replace to the new project; collect affected rows into a table first because REST/PATCH notices do not surface.
11. Verify end to end live, record the new project ref in team memory, and leave the old project running as a fallback while saying so in the report.

## Pitfalls

- Never verify secrets by reading them back through the management API — values come back masked. Verify by consuming with the anon key or a real user session.
- Splitting SQL by semicolons breaks function bodies that contain semicolons; parse with that in mind, and re-check which patches actually landed in the generated scripts before replaying (a patch applied to the dump script can silently miss the generator).
- Restore missing tables with explicit column lists: exclude generated columns (`is_generated = 'NEVER'` in information_schema, not 'NO') from inserts, and add retry-with-backoff around data replay for API throttling.
- A signature-verification failure right after setting a worker secret is often propagation delay, not a wrong value — re-test before re-deriving anything.
- A clean-looking bundle can still embed the old ref through env injection; grep the built output for the old project ref, not only the source.
- Verify SMTP with a real signup, and use a recipient address the mail provider accepts (Resend refuses example.com): a 500 on signup with a key proven good by a direct SMTP test means the wrong test address, not a broken config.
- When cleaning up test users, delete by exact email or user ID only, after listing what a filter matches. Why: a cleanup keyed on a name fragment swept up the person's admin account and a real customer alongside the test users.

## Verification

- Parity counts match including the full table list (no table absent on the new project), REST and auth answer with the new anon key, a stored image loads with HTTP 200 from the new storage, the deployed bundle contains no old-project reference, and no secret-bearing script remains in the workspace.
