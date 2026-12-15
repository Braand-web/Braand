---
name: payment-tunnel-diagnosis
description: Tests and diagnoses the live payment tunnel of a deployed app.
---

# Diagnose the Live Payment Tunnel

Tests the full payment flow of a deployed app as a real user would — test product, throwaway account, real call to the payment edge function — and pins a failure to the app, the stored key, or the upstream provider. It does not wire the provider in (see `payment-provider-checkout-integration`, which this complements) and does not fix the provider's own outage.

## When to Use

- 'teste le paiement', 'pourquoi le paiement ne marche pas', 'dis-moi si je peux payer'
- Before telling the person a test payment will work
- 'payer maintenant ne doit pas renvoyer ici' — the person reports the client lands on the wrong page after the pay button
- The person supplies a replacement provider key because the stored one is rejected
- 'regarde comment fait <reference>' — walking a reference checkout (Chariow, orqex) to compare journeys; that walkthrough has its own skill (`checkout-journey-walkthrough`)

## Procedure

1. Read the payment edge function first and copy its exact endpoint path, headers and payload shape. Never guess the provider URL from its apparent API naming — the function may use a different route than the one that looks right (hyphenated vs slashed path segments).
2. Get credentials the way the site does: read the project's anon key from its client config, create a throwaway user through the auth signup endpoint, and call the edge function with the returned JWT. A management-token probe cannot replace a user-JWT call, because the function authorizes by user session. For the signup email use an address the SMTP provider accepts (Resend refuses example.com) — a 500 there can be the test address, not the config.
3. For a test product, insert a row modeled on an existing product; on insert failure, list the NOT NULL columns without defaults and fill them. Upload supporting files to the right storage buckets (public for the image, private for a deliverable), then verify the product page renders live with its price.
4. When the function returns 502/internal errors, capture the provider's own logs while reproducing: run `npx wrangler tail <worker-name> --format pretty` as a background process, trigger a session creation from the probe script, then read the tail output. Wrangler refreshes an expired OAuth token itself from the refresh token — do not stop at 'token expired'.
5. Name the failing layer from the logs: an app-level 401 (stored key rejected) is different from a provider gateway error (for example exchange rates unavailable) returned for every network code. A gateway error across all networks is an upstream outage — report it as blocking but not an app bug.
6. When the person supplies a replacement provider key: identify the secret name the consuming function reads (grep `Deno.env` in the function), validate the new key against the provider's cheapest read endpoint plus one write probe BEFORE installing it, then set the function secret — no redeploy is needed, functions read env at call time — and re-run the end-to-end test through the function with the front's exact payload before declaring the fix.
7. Probe third-party endpoints with curl, not Python urllib defaults: a Cloudflare-protected API answers error 1010 to non-browser fingerprints, while curl passes.
8. When a provider response URL must be checked, open it in the browser and confirm what the client actually sees (method selection, amount, country) — a 200 on the URL alone does not prove the page is the right one.
9. Clean up completely: delete the throwaway account and any test orders created (including ones created by browser submits), stop the tail process, disable the test payment link, and `rm` every script or file containing a key or token before closing. Match accounts by exact email or user ID and list what a filter will touch before deleting — never by a name fragment.

## Pitfalls

- Never probe an API with a secret value read back from the management API's secret list: values come back masked to a fixed length, so the probe tests garbage and returns a false 401 that looks like a revoked key. Verify only through the consuming function with a real user session.
- A probe result proves nothing until it byte-matches the edge function's request — endpoint path, headers and payload. A wrong-route 401 says nothing about the real flow. Get the payload shape from the front's actual call, including nested objects (`customer: {name, email, phone}`) and required fields like `network`.
- Distinguish 'submit crashes the page' from 'the network call fails' early: submit the empty form (local validation only, no API call) to isolate which layer breaks before touching the backend.
- Check the database for residual test orders even when the visible flow failed: browser submits can create orders while the UI shows an error.
- Deleting test users by a fuzzy name or pattern match hits real accounts: a first-name search can return the person's admin account and actual customers. Always list the match set and delete by exact identifier.
- When the person says the client must land on the provider's real payment page: an API-created checkout session often redirects to the provider's status page, which is a dead end without method selection (its change-method button only exists for sessions created through the provider's own front). The fix is a per-order payment link from the provider's link API (fixed amount, return_url, order metadata) whose `#/pay/<token>` URL is the real method-selection page — and link-created sessions carry only `payment_link_id`, not the order metadata, so the webhook must correlate payments by link id.
- Some payment methods have no provider payment page at all: Mobile Money works by push request on the phone ('Transaction non confirmée par le client'), so a fallback to a status page there is expected provider behavior, not an app bug.
- Disabling a test payment link can have no API path: the provider's PATCH endpoint may be open only to user accounts and reject API keys — disable the link directly in the provider database instead of hunting for an API route that does not exist.

## Verification

- The failing layer is named from provider-side logs (not inferred from the HTTP status alone), the working parts are confirmed on the live domain, and no test account, test order or secret-bearing file remains.
