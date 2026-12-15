---
name: supabase-production-schema-update
description: Applies pending or missing schema changes to a live Supabase production database.
---

# Apply Schema Changes to a Production Supabase Project

Applies additive schema changes to the production Supabase project — a pending migration file, a table or column a feature needs — then verifies the app's reads stop failing. It does not run destructive or non-additive migrations, and does not deploy code (see the other Supabase skills for functions and frontend).

## When to Use

- 'mets a jour le panel admin', 'applique la migration en prod'
- A page or feature reads objects the live project does not have (REST errors 'relation does not exist' / 'column not found')
- A feature request needs a new column or table on the running shop

## Procedure

1. Read the project memory note first — a previous audit may already list what is missing and which app surfaces depend on it.
2. Check the actual production state through the management query API (`POST https://api.supabase.com/v1/projects/<ref>/database/query`): list the tables and compare against what the app code reads. Never take the migration files as proof of what exists on prod.
3. Locate each missing object's creation SQL by grepping `supabase/migrations/` for `CREATE TABLE <name>`. If a table the app reads exists in no migration file, recreate it from the code's real usage: grep the frontend and edge functions for every column accessed and build the table to that exact shape.
4. Apply in one transaction via the query API, additive only: tables, columns with defaults matching current behavior, functions, then RLS policies.
5. Enable RLS on every new table and restrict reads/writes to the admin role: an unauthenticated visitor must get an empty list, not an error and not the data.
6. Force the REST schema-cache reload after the DDL, before the first read or PATCH of a new column or table.
7. Verify each new table answers 200 with the anon key (an empty list, not 404/403), delete the one-off scripts, and record the change in project memory.
8. Report which pages or tabs should now work, and name what still needs the person's own session to confirm (for example clicking through the admin panel live).

## Pitfalls

- Tables the app reads can exist in no migration at all — admin-panel tables like api_configs, audit_logs or profiles may have only ever been created by hand. Rebuild them from the code's column usage, not from a guessed schema; a table with wrong columns silently breaks the tab it feeds.
- The REST schema cache lags after DDL: a fresh column returns 'unknown column' until the reload is forced. That is not a failed migration — force the reload and retry before investigating deeper.
- Treat additive changes only as the default scope: apply a full additive migration the app depends on, but never drop or alter existing tables or columns without an explicit ask.
- After applying a migration, verify the app's key data reads return actual rows, not just a 200: a recreated or reseeded table can come back structurally correct but empty, and the feature that reads it then fails silently (an empty publications table takes every product off the storefront with no error). Reinsert the expected rows when the migration wiped them.

## Verification

- Every table the app reads answers 200 (empty list where appropriate) with the anon key on the live project, the anonymous role is blocked from restricted rows by RLS, and the data-dependent surfaces show real rows.