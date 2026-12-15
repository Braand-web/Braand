---
name: supabase-production-migrations
description: Applies missing Supabase migrations to a live production database via the pooler.
---
# Supabase Production Migrations

Applies missing SQL migrations to a live Supabase production project when its schema is incomplete — missing tables, columns or RPC functions — using direct database access through the Supabase pooler, or the Management API when pooler credentials fail. Complements the supabase-auth-troubleshooting skill. It does not redesign schema and does not run destructive changes without listing them to the user first.

## When to Use
- « Database request failed » on a page whose other endpoints work: a SQL function or column is missing in production.
- Errors from the worker naming a missing column (`column X does not exist`) or a missing function (`Could not find the function`) on an RPC call.
- « applique les migrations sur la base de prod », « le nouveau projet Supabase n'a pas toutes les tables ».

## Procedure
1. Name the missing object before touching the database: curl the failing API route and read the worker logs (add a table-level error trace if the response is too generic) to identify the exact column, table or function at fault.
2. Confirm which project is actually production before applying anything: read the Supabase URL from the deployed worker's config (wrangler.toml aligned with production, or the deployed settings via the Cloudflare API), not from notes or an old summary — the repo may still reference a superseded project. If in doubt, check data freshness (recent row timestamps) on the candidate project. Also check the frontend: the served frontend config can name a different, superseded project than the API worker — a login that fails repeatedly with valid, confirmed credentials is the signature of that split.
3. Locate the database password in the saved project secrets in the task workspace; keep it out of source-controlled files and out of the report.
4. Connect with Python: `python -m pip install --user "psycopg[binary]"`, then `psycopg.connect` to the Supabase pooler — host `aws-0-<region>.pooler.supabase.com`, user `postgres.<project-ref>`, database `postgres`.
5. If the pooler rejects the project as unknown, the region is wrong, not the credentials: iterate candidate regions (the project may sit in an unusual one, e.g. eu-north-1) until one connects. If the saved password is refused, switch to the Management API: get an access token from the user with `mcp_agents.request_credential`, `GET /v1/projects` to list projects, verify the target, then execute the migration statement by statement through the Management API's SQL endpoint. When the user themselves supplies an access token (`sbp_...`), verify it with `GET /v1/projects` and use the same Management API path; once the official project is settled, save the token as the project's permanent connection in the workspace and record the official project ref in team memory so later sessions do not re-derive it.
6. Inspect state: check the applied-migrations registry table if one exists, compare against the local `supabase/migrations` directory, and list the columns and functions the worker's RPC calls actually reference.
7. Apply the pending migrations in chronological order, each in its own transaction, so one failure does not roll back the rest. Read each file and apply only the objects that are genuinely absent. When applying through the Management API, split the file into statements and run them one by one, then verify the objects.
8. On a failure like `column X does not exist` inside an otherwise-applied wave: the table exists from an earlier partial application — inspect its real columns, add the missing ones with ALTER TABLE, then rerun that migration.
9. Verify in order: query that every RPC function the worker calls exists, then curl the previously failing API route end-to-end expecting 200 with data.

## Pitfalls
- An « unknown project » error from the pooler means the wrong region, not wrong credentials — try other regions before hunting for a management token.
- A saved database password can belong to a superseded project or be stale: when the Management API path is available, prefer it over hunting for more passwords — it needs only an access token and works regardless of region.
- Do not assume a missing column means a missing table: the table often exists from an earlier partial wave, so ALTER the column in instead of recreating or skipping the migration.
- Do not rerun a whole CREATE TABLE wave against a partially migrated database: it fails midway on existing objects and wastes the transaction — apply only absent objects.
- The worker may reference a table only through one column (e.g. merchant_id): check actual usage before adding objects a migration defines but nothing calls.
- Direct Postgres access needs IPv6 or the pooler: without local IPv6, the pooler is the path, not the direct `db.<ref>.supabase.co` host.
- Python run from Git Bash on Windows cannot open `/tmp` paths: write helper scripts to a Windows-visible path (e.g. under the task workspace), not `/tmp`.

## Verification
The previously failing API route returns 200 with data, the missing columns and RPC functions exist in the database, and the applied migrations match the local files in order.
