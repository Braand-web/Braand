---
name: supabase-schema-drift-repair
description: Diagnoses and repairs production Supabase schema drift behind database errors.
---
# Supabase Schema Drift Repair

Finds and fixes production Supabase tables, columns and RPC functions that lag behind the repo's migrations when a deployed app throws database errors ("Database request failed", PostgREST "column not found"). It complements supabase-production-migrations, which applies pending migrations wholesale via the pooler — this one audits actual drift and reconciles it surgically through the management SQL endpoint.

## When to Use
- "Database request failed, corrige partout" (often with a screenshot) — a generic database error from a deployed app page.
- PostgREST errors naming unknown columns or missing functions when the repo's migrations already define them.
- A feature that passed tests but fails live, suspecting the production database was never migrated for it.

## Procedure
1. Grep the worker/frontend for the exact user-facing message to locate the failing call sites, and list every table and RPC function those queries touch.
2. Extract the expected schema from the repo's migration files, then dump the production schema via the management API SQL endpoint (the `pgapi.py` helper pattern) and diff the two. Tables that exist with an old column set are the usual finding: later migrations were never applied to production.
3. Before altering, count rows in the drifted tables. Empty tables: recreate them at the migration schema (drop + create) with no data loss. Non-empty: add the missing columns idempotently (`alter table ... add column if not exists`) instead of recreating.
4. Write one idempotent SQL script covering every gap (columns, functions, buckets the code expects) and apply it through the management SQL endpoint; verify the resulting schema in the same pass.
5. Reload the PostgREST schema cache: `notify pgrst, 'reload schema';` — otherwise the REST API keeps answering "column not found" for columns that now exist.
6. Verify like the app, not like a DBA: send the worker's exact select column lists against the production REST endpoint and check every `rpc/<name>` the worker calls exists in production.
7. Curl the failing app routes without a session: the correct auth status (401) proves the route is healthy again, not a 500.
8. Run a fresh full expected-vs-production diff to confirm zero drift, then report what was fixed and name the one check only the user can do (a full authenticated flow in the UI).

## Pitfalls
- Do not conclude "missing table" from a failed query: production tables usually exist with an old schema — compare column lists, not table existence.
- Skipping the PostgREST cache reload leaves the error in place after the schema is fixed, making the correct fix look failed.
- Service-role-only tables answer 401/403 to anon-key REST probes: a permission error proves the columns are recognized; only "column not found" means drift remains.
- Node scripts cannot read `/tmp` paths in this Windows setup: run schema-diff helpers and SQL scripts from the task workspace directory.
- Grep the repo for every RPC and storage bucket the worker touches, not only the tables in the failing view: drift found late is drift that breaks a different page later.

## Verification
A fresh expected-vs-production schema diff reports zero drift, every RPC the worker calls exists, the worker's exact REST selections return no unknown-column errors, and the failing app route answers 401 without a session instead of erroring.
---