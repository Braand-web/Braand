---
name: security-audit-hardening
description: Audits a deployed product's security and applies the fixes in production safely.
---
# Security Audit and Hardening

Audits the security posture of a deployed product (code, database, auth config, live site) and then applies the corrections in production with end-to-end verification. It complements payment-capability-audit (payment features only) and cloudflare-production-deploy (the deploy/verify loop it reuses). It does not scan third-party dependencies or run pentest tooling.

## When to Use
- "identifie les potentielles failles de sécurité dans <produit>" — any request to audit a product's security.
- "corrige" following an audit report — apply the found fixes in production.
- Any request to harden auth: captcha, RLS, password policy, leaked-password checks.

## Procedure
1. Locate the newest repo copy first (task-workspaces and workspaces, most recent clone), confirm `git status` is clean and the branch matches origin before trusting the code.
2. Audit the worker/backend source in priority order: admin authorization, CORS, payment webhooks (replay window, signature), internal cron endpoints, and the database access model (e.g. everything through a service_role worker, zero grants for anon/authenticated).
3. Probe the production database with the anon token: for each table check RLS and grants directly via the Supabase REST API. A table with no grants for anon/authenticated and service_role-only access is safe; RLS missing on anything reachable is a finding.
4. Check the live site and the auth configuration: response headers, whether the captcha is disabled by a dated flag in the code, minimum password length, leaked-password protection, and every auth path in the frontend (signup, login, password reset, password change) for captcha token wiring — grep the served config, not just the repo.
5. Write the report into the workspace (severity-ranked, each finding with proof from live probing) and attach it before fixing anything.
6. On "corrige": fix in this order — auth config (one `PATCH` per setting via the Supabase API, re-read after each to confirm it stuck), then RLS on the remaining tables (SQL through the management API), then the frontend captcha wiring, then server-side captcha enforcement. Re-run the audit probe after each to verify it actually changed.
7. Captcha rollout with zero interruption: remove any dated `captchaDisabledUntil` flag, confirm every auth path sends the token (password change is the one usually forgotten), create a dedicated Turnstile widget via the Cloudflare API (a limited token often cannot read an existing widget's secret, but can create a new widget and return its sitekey + secret — store the secret in the credentials folder, never in chat), deploy the front first, and only then enable server-side verification in Supabase.
8. Verify enforcement by API: a login without a captcha token must be refused with the captcha error. Then run a full end-to-end signup in the integrated browser with a test account, confirm the user exists in Supabase, and delete the test user afterwards.
9. Commit the frontend changes locally with a descriptive message; do not push to origin without the user asking.

## Pitfalls
- Deploy the captcha front before enabling server-side enforcement, or every existing user is locked out mid-deploy.
- Wire the captcha on every auth path, not just signup: a password change or reset form without the token breaks the moment server enforcement turns on — grep each form before deploying.
- A Turnstile checkbox in the integrated browser does not respond to element clicks inside the iframe: use keyboard navigation (Tab to the checkbox, then Space) and confirm the green badge before submitting.
- A config `PATCH` that returns success can still not be the applied value: re-read the setting after writing instead of trusting the response.
- Some fixes are plan-gated (leaked-password protection needs Supabase Pro): apply what is possible, and end by naming the exact remaining step for the user rather than retrying.
- Delete every test account created during end-to-end verification before reporting done.
- Never echo the Turnstile secret or any token into chat or a report; keep them in the credentials folder and reference them by path.

## Verification
The audit probes re-run clean (RLS everywhere, auth config applied, captcha enforced — an untokened login is refused), a real end-to-end signup with the widget succeeds and the test user is deleted, the frontend is deployed and verified live, and the changes are committed locally.