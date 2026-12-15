---
name: deployed-api-route-contract
description: Audits and fixes frontend-to-worker API route mismatches.
---
# Deployed API Route Contract

Finds API routes a deployed frontend calls that the backend worker does not implement (a 401 from a route the frontend legitimately calls as a fallback), and fixes them test-first with a production deploy. It complements the supabase-auth-troubleshooting skill, which fixes Supabase-side signup, login and email failures — this one covers the relay routes between the frontend and the worker — and the cloudflare-production-deploy skill, which carries the deploy loop.

## When to Use
- "identifie et corrige au niveau de l'authentification" — any fix request on a deployed app's auth or session behavior.
- A frontend auth failure in production while Supabase itself answers from the server: suspect a missing relay route, not Supabase.
- 401 "Authentification requise" on endpoints the frontend calls as fallbacks (session, signup, refresh).

## Procedure
1. Grep the frontend for every endpoint it calls in the failing area (auth, session, refresh, signup), including fallback paths — the frontend may call routes by design that the worker never implemented.
2. For each route, check the worker source, then curl it against the live deployment to capture the real production response before writing any code.
3. Check git history: the routes may have existed and been dropped — recover the old implementation as reference.
4. Red-green: write regression tests for the missing routes first (they must fail), then implement them in the worker, then run the tests green before deploying.
5. Map upstream (Supabase) errors to user-facing French messages from the real response shape: curl the upstream endpoint with the public anon key and read its actual `error.code` and message text — do not write the mapping from an assumed shape.
6. Frontend changes only reach users after the asset version marker is bumped: bump it, then deploy the workers through the cloudflare-production-deploy loop.
7. Re-curl every fixed route in production and confirm the red loop from step 2 now returns correct responses, then commit the changes.

## Pitfalls
- Do not start from Supabase as the culprit: when the frontend has fallback routes, the production failure is just as often a route the worker lacks — verify each endpoint in production first.
- An npm `check`/test script that assumes bash fails on Windows cmd: run the test files directly with `node --test` instead of debugging the script.
- Confirming the served frontend is the new version by grepping the live bundle for your variable names fails after minification: verify via a marker that survives minification or by the new behavior itself.
- A second deploy in the same session needs its own version bump: editing CSS/JS between two deploys without re-incrementing the marker serves the stale CDN asset and the fix appears not to work — bump on every deploy, not once per task.

## Verification
Every route the frontend calls in the failing area answers correctly in production (not the original 401), the regression tests pass, and the served frontend is the newly deployed version.
---