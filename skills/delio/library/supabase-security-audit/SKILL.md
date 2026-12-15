---
name: supabase-security-audit
description: Finds and proves security holes in a deployed Supabase app.
---

# Audit Security on a Supabase App

Reviews the attack surface beyond authentication: edge-function caller checks, secrets shipped in the client bundle, and RLS policies on the money and delivery paths. Proves each critical finding with a real live test, then restores the data. It complements `supabase-auth-audit` (which covers the auth surface itself) and never leaves test rows behind.

## When to Use

- 'identifie les failles de securite', 'verifie la securite du site/projet'
- 'corrige' after a security report from a previous session
- Before a launch, or after adding a payment function or a billable AI/media feature

## Procedure

1. Read prior project notes (past auth audit, project memory) for the project ref and known state before auditing anything.
2. Read every edge function source under `supabase/functions/*/index.ts` and ask of each: who can call it and what does it cost? Check that payment amounts are recalculated server-side, webhooks verify signatures, and any function spending paid credits (AI, media generation) rejects unauthenticated callers. An open billable function is an active drain, not a theoretical risk.
3. Secrets: grep `.env` for `VITE_`-prefixed keys of billable services — anything with that prefix is bundled into the public JavaScript. Confirm the production bundle actually contains it, and check for a `!PROD` guard before calling a string in the bundle a live leak.
4. RLS through the management API: list tables and policies, cross-check against what the app queries (grep `.from(` across the source). Focus on: INSERT policies open to anon/auth on money tables (orders), seller/owner UPDATE policies that expose every column (status can be flipped to paid), system-only tables whose policies are readable by everyone (emails leak), and download policies that trust a status column an open INSERT can write.
5. Trace the delivery path end to end: which table proves a purchase, and who inserts its rows — client, payment function, or trigger. If nothing fills it, digital delivery is broken for real buyers even with no attacker involved; grep the client for direct inserts to know whether an open order policy has any legitimate writer (if checkout goes through a payment function with the service key, the open policy is pure risk and can be dropped).
6. Prove each critical finding live using the app's public anon key from `.env` (held in a shell variable, never printed): insert a "paid" order anonymously and call the billable function anonymously. HTTP 201 on the insert is the proof.
7. Restore: delete every test row through the management API and verify the table is back to its prior state before writing the report.
8. Report findings in a table (finding, severity, the test that proved it), separate proven-exploitable from theoretical, list what was verified healthy, and give fixes in priority order. Mark what needs the person's decision.
9. When the person answers the report with 'corrige': apply all fixes in one pass — DB policy changes via the management API, then function sources — pull the needed details first (which columns sellers actually update, whether a hardcoded admin email matches a real account), redeploy the touched functions (see `supabase-edge-function-deploy`), and re-run the original probes as regression tests: anonymous insert now rejected, billable functions now 401, plus one full purchase through the real payment function (order created, order item row written, session obtained). Delete every test row and confirm the counts are back.

## Pitfalls

- An insert that errors may be the RETURNING clause, not the policy: RLS can block reading back the row you just created. Retest without requesting the row back, then check in the database whether it landed. Why: a real payment-bypass hole was nearly reported as blocked by RLS.
- Never declare a `VITE_` key leaked from the `.env` alone: check the production bundle and any PROD guard first. Why: a demo-mode-style string in the bundle can be inert in production, and crying wolf erodes the report.
- Delete test rows in the same session and confirm deletion by count. Why: a proven exploit leaves a fake paid order in the person's real data.
- An empty proof table with no writer is itself a finding: delivery broken for honest buyers matters as much as fraud. Why: the person would only learn of it when the first paying customer cannot download.
- Deploying fixed functions through the management API: the function slug goes in the URL path — a deploy posted without it creates duplicate functions under UUID slugs, and the multipart part carrying the file must be named exactly the value of `entrypoint_path`. List and delete any orphan duplicate deployments afterwards. Why: mis-addressed deploys leave old duplicates that clutter the project and mask which version actually serves.
- When committing the fixes, reuse the author identity from the repo's previous commits. Why: the person's git rejects commits with no identity and mixed authors pollute the history.

## Verification

- Every critical finding cites a live test result (or is explicitly marked theoretical), all test rows are deleted and confirmed gone, and the report ends with prioritized fixes.
- After a fix pass, the original proofs were re-run live as regression tests and the full purchase tunnel works end to end.
