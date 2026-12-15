---
name: supabase-edge-function-deploy
description: Deploys Supabase edge functions, CLI or management API.
---

# Deploy Supabase Edge Functions

Deploys edge functions to a Supabase project and checks that the live endpoint boots, first with the Supabase CLI and then through the management API when the CLI is blocked. It does not change database schema or secret values.

## When to Use

- 'déploie la fonction', 'mets le webhook en ligne', or any edge function change that must run live
- A `supabase functions` command fails with a token rights error

## Procedure

1. Check the CLI with `supabase --version` and `supabase functions list`. If the list fails with a token rights error, go to step 4.
2. Deploy with `supabase functions deploy <name>`. Add `--no-verify-jwt` for webhooks that providers call without a token.
3. Test the live endpoint: `curl -s -X POST "https://<project-ref>.supabase.co/functions/v1/<name>" -H "Authorization: Bearer $ANON_KEY" -H "Content-Type: application/json" -d "{}"`. A JSON response from your code means the function booted. A BOOT_ERROR means the deploy did not load it.
4. Management API fallback: put the access token from `~/.supabase/access-token` into a shell variable and never print it. Upload with multipart to `https://api.supabase.com/v1/projects/<project-ref>/functions/deploy`: a `metadata` part describing the function and its entrypoint, and the source file part named by its project path, for example `supabase/functions/<name>/index.ts`.
5. Confirm the upload landed: `GET https://api.supabase.com/v1/projects/<project-ref>/functions` with the bearer token and check the function's `updated_at`/version advanced, capturing the full response body of the deploy call. Only then test the live endpoint.
6. If a deployed function returns BOOT_ERROR, deploy a minimal test function through the same path first. If the minimal one also fails, the upload is at fault; if it boots, the code is at fault.
7. Delete test functions afterwards with `DELETE https://api.supabase.com/v1/projects/<project-ref>/functions/<slug>` using the same bearer token.

## Pitfalls

- Upload through `/functions/deploy` (step 4), not the older `/functions` route. Why: the older route rejected the same multipart and JSON payloads that `/functions/deploy` accepted, so the route, not the function code, was at fault.
- Before editing function code for a BOOT_ERROR, isolate the upload path with the minimal test function from step 5. Why: rewriting code to match working functions did not clear BOOT_ERROR when the upload was the cause.
- An empty response body from the deploy route is not a success: capture the full response and confirm `updated_at` moved in the function list before testing. Why: a silent non-deploy sends you debugging stale code on the live endpoint.
- An error message from the live function that does not exist anywhere in the repo's source means the deployed version is not the code you are reading (older deploy or ghost slugs). List the function's versions and `updated_at`, and redeploy from the repo before diagnosing anything. Why: debugging local code that is not what runs wastes the whole round.
- Function logs may not be reachable through the management API; when they are not, read the function's source to enumerate what can fail, or deploy a variant that logs the error detail. Why: an error without its detail cannot be diagnosed remotely.
- Never echo the access token, anon key or service key in output or in committed files. Why: they grant project access.

## Verification

- The live endpoint returns JSON produced by your code (not BOOT_ERROR), and the test function is gone from the function list.
