---
name: deployed-feature-implementation
description: Ships a new end-to-end feature on the deployed SaaS stack, from proposal to production verification.
---
# Deployed Feature Implementation

Implements a new product capability end to end on the deployed Relayit stack — Cloudflare Worker routes, D1 migration, dashboard UI, public checkout page — test-first, then deploys and verifies live. It complements deployed-api-route-contract (fixing existing route mismatches), cloudflare-production-deploy (the deploy loop) and supabase-production-migrations. It does not cover auth repair or display-bug triage.

## When to Use
- "j'aimerais que chaque marchand puisse personnaliser son checkout, logo, couleur…" — any new feature spanning worker, database, dashboard and public page.
- "dis-moi d'abord ce que tu proposes" — a propose-before-build request.
- "go et 1 et 2" — approval of selected numbered phases from a proposal.
- "rien ne marche, aucun bouton ne marche, teste tout et corrige" (often with a screenshot) — a whole dashboard section whose interactions are dead; triage it with the procedure below before touching code.

## Procedure
1. Read the existing code before proposing anything and inventory the reusable pieces (storage helper `supabaseStorage`, multipart parsing `requireMultipart`, merchant capability checks, D1-backed settings): the proposal builds on what exists instead of redesigning it.
2. On a propose-first request, deliver a proposal with numbered phases and stop. "go et 1 et 2" means build exactly those phases, nothing more.
3. Implementation order: D1 migration file (`d1/migrations/`) → apply it to the production D1 (`npx wrangler d1 execute`) → worker routes → frontend-worker CSP → dashboard form with live preview → public page rendering → CSS → tests → build and deploy → live verification → commit.
4. Any new image/media domain the frontend loads must be added to the frontend worker's CSP (`img-src`) in the same change, or the feature renders broken in production despite green tests.
5. Write tests before the implementation for new routes (red-green), mocking the D1 prepared-statement `bind` calls with the parameter order the real code uses — read the bind call first, not after the first failure.
6. Bump the asset version marker on every deploy and verify in production: grep the served bundles for a string literal that survives minification (a CSS class or user-visible string, never a local variable name), and curl each new route expecting correct status codes without a session (401, not 404).
7. If the feature reads Supabase tables (not D1), confirm the production tables carry the columns the new code selects — production can lag the repo's migrations — and run the supabase-schema-drift-repair audit if a "Database request failed" appears.
8. On "nothing works / no button reacts": locate the break before editing, in this order — (a) serve the repo's local demo mode and walk the failing section in mcp_browser to check the code is sane; (b) serve an exact replica of the deployed minified files with the same demo data on a spare port and walk it again; (c) in the replica that misbehaves, trigger the failing click with `mcp_browser.agent_browser_eval` and read the actual runtime error. If the repo build also fails the click, the bug is in the source — read the relevant handler code from there.
9. Commit the changes locally.

## Pitfalls
- Merchant settings live in Cloudflare D1 (`RELAYIT_SETTINGS`), not Supabase: check the wrangler config and `d1/migrations/` before deciding where a new setting belongs.
- Module-level constants that reference later declarations throw at import time when tests load the module (e.g. a map defined from a later constant): make such constants lazy instead of reordering declarations.
- A delegated click handler aimed at elements like `[data-profile]` cards kills every interaction in the form if the `<form>` itself carries the same attribute: each click (field, date, button) bubbles up to the form, which re-renders it and wipes in-progress input, so all buttons look dead. Scope delegated handlers to the precise target selector and give the container a distinct attribute (`data-form-profile` vs `data-profile`).
- Attaching to the user's own browser session needs an approval only the owner can grant — do not wait on it; reproduce with the demo mode or a local replica instead of blocking the diagnosis.
- Storage buckets can be created lazily on first upload — do not add a manual provisioning step unless the platform requires one.
- When the same edit call repeats without applying (stuck), stop retrying it: re-read the file fresh and apply the change with a full-file write in UTF-8.
- A feature can be verified everywhere except a real authenticated end-to-end use (no merchant session at hand): say so explicitly in the summary and give the user the exact manual steps to try it, rather than claiming full validation.
- A dashboard section backed by Supabase can ship green while the production tables still run an old schema ("Database request failed", PostgREST "column not found"): verify the production columns the feature selects before declaring it live.
- Before starting a demo or replica server, check the port is not already held by a server from an earlier session: if it is, verify the running server serves the mode you need (e.g. demo data) and reuse it instead of starting a duplicate that dies on a busy port.
- Do not use test-account signup as a reproduction path when it demands email confirmation — it blocks the diagnosis; reproduce via demo mode or a local replica instead.
- When verification is done, stop the test servers and stray node processes you started (and any leftover process still holding a port) so the next session does not inherit zombie servers on the same ports.

## Verification
All tests pass (including the new red-green route tests), the migration is applied in production, the served bundles carry a minification-proof marker of the new feature, every new route answers with correct status codes without a session, the fixed interactions are walked button-by-button in a replica of the deployed minified build before and after deploy, and the changes are committed.
---
