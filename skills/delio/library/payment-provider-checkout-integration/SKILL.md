---
name: payment-provider-checkout-integration
description: Wires a hosted payment provider into a Supabase checkout.
---

# Payment Provider Checkout Integration

Connects a hosted checkout (the provider creates a payment page and sends a signed webhook) to an existing app's checkout, with the total and order status owned by the server. It does not put provider keys in code and does not mark orders paid from the return redirect.

## When to Use

- 'branche un encaissement', 'intègre le paiement', 'checkout Mobile Money', or 'brancher <provider>' on an app that already has a checkout page
- Any flow where the customer pays on the provider's page and the app delivers after payment
- 'fais le parcours jusqu'au checkout comme un acheteur et implémente la même chose' on a reference store

## Procedure

1. Read the provider's API docs (fetch the page; use the browser tool if it is JS-rendered). Note the session-creation endpoint, the auth header, the response field holding the payment URL, the webhook event names, the signature scheme, and the supported countries and networks. Query the public catalogue endpoint for exact network codes and currency before coding.
2. Read the current checkout page and the `orders` table: grep `create table` under `supabase/migrations`, and check the column type of product price.
3. Add a migration for the provider columns (session id, payment status, paid-at timestamp) and the statuses the webhook will set.
4. Write the create-payment function: load products by id from the database, recompute the total there, insert the order as pending, call the provider session endpoint with the secret key from a function secret, and return the payment URL. Send an idempotency key with each session creation (the header name is in the provider's docs), derived from the order id, so a retry reuses the first session. The browser sends only product ids, customer fields and the chosen network.
5. Write the webhook function: read the raw request body, verify the HMAC signature with the signing secret, reject timestamps outside a short window, and mark the order paid only on the success event. Trigger delivery from there.
6. Deploy the webhook with JWT verification off, because the provider calls it without a Supabase token. Keep it on for the create function. Deploy both with the `supabase-edge-function-deploy` skill.
7. Update the checkout UI: do not show a payment-method or network selector — the person had it removed. Derive the network automatically from the country of the phone field (Mobile Money network of that country, card fallback when the country has none) and pass it internally to the create function, submit to it, then send the browser to the returned payment URL.
8. Add a return page that reads the order status from the database and shows pending, confirmed or failed. Fire purchase tracking only when the status is confirmed.
9. Store the provider keys as function secrets, never in source. Start with the provider's test key and run one test payment end to end before switching to live keys.
10. When the provider's dashboard asks for a webhook URL, give the app's endpoint `https://<project-ref>.supabase.co/functions/v1/<webhook-name>`. The signing secret is displayed once at webhook creation — set it as a function secret immediately, before any other step.
11. Test the webhook before relying on it, with a small scripted HMAC client: (a) request without a signature, (b) request with a forged signature, (c) request signed exactly the way the provider's sending code does — same secret value including any prefix, same header names and timestamp scheme. Then compare with the provider worker's sending code to confirm the headers match what the webhook expects.

## Replicating a Competitor Checkout

1. Walk the reference store as a buyer in BOTH desktop and mobile on the first pass — never wait to be reminded about mobile; the mobile pattern (full-screen sheet, sticky pay button at the bottom) usually differs from desktop (side panel).
2. Capture the journey with a Playwright script (one screenshot per step, both viewports) rather than the embedded browser: the script survives the browser losing the page and context compaction, and gives comparable desktop/mobile evidence.
3. Before writing a new component, check the existing buy/checkout components — a small buy modal or sticky CTA may already cover part of the flow and should be replaced or rebranched, not duplicated.
4. Read what the payment function expects before designing the sheet (for example a payment method required before redirect) and keep a compact selector inside the panel so the reference pattern still works.
5. Adopt the reference pattern: checkout opens as a side panel on the product page (full-screen sheet on mobile), collapsible order summary, sticky pay button at the bottom, promo-code field and contact fields (including WhatsApp number where the reference asks for it). For the phone field, use a flag-in-field country dropdown (with search when the reference has one) instead of a separate country selector.
6. Discount codes and gifting: validate the code and apply the reduction inside the payment function (server-side), send the reduced amount to the provider, and store the gift recipient fields on the order. In the panel, match the reference's links ('Offer this product', 'Add a discount code') and a summary with code field, subtotal and total.
7. Verify the new sheet live in both viewports with a scripted flow, keeping the failure screenshot when the redirect does not happen; then call the create function directly to tell a UI bug from an upstream 5xx before touching the UI.

## Pitfalls

- Never trust a price sent by the browser: recompute the total on the server. Why: the client can change any value it sends.
- Compute the product total from the price source the rest of the site uses — parse the `price` display string with the shared helper — not from a numeric column like `priceAmount` that can be empty on some products. Why: an empty numeric column silently renders a total of 0.
- Prices stored as display text (for example '25 000 FCFA') must be parsed to digits on the server before summing. Why: text cannot be added safely.
- The return redirect does not prove payment: the webhook is the source of truth. Why: customers are redirected back whether the payment succeeded or failed.
- Send an idempotency key on every session creation. Why: a provider can create the session and still fail the response with a 5xx, and an unkeyed retry duplicates it.
- After a 5xx from session creation, list the provider's sessions in the same mode before retrying the order. Why: the session may already exist as pending, and a blind retry creates a second one.
- After a large edit to a checkout component, check that each state still renders (cart empty, loading, error, confirmed). Why: a bulk replacement can silently delete a branch.
- Run the first end-to-end payment with the provider's test key, even when the person has supplied a live key. Why: a live session creates a real pending payment, while test keys make no real charge.
- Remove any temporary test rows inserted for an end-to-end check, then confirm the row count is back to its prior value. Why: test data left in the live database appears in the shop.
- Before answering whether customers can buy and receive, audit the live chain, not one code path: (1) find where the shop's product list actually comes from — a hardcoded catalog in source can carry old provider checkout links and bypass the new tunnel entirely; (2) check each database product has a deliverable file attached, because the purchases page keeps the download button disabled without one, so a paid customer sees 'confirmed' with nothing to receive; (3) confirm the webhook function's secret is present in the live project's function secrets, because without it paid orders stay pending forever when the customer closes the return page; (4) confirm every live product row is attached to a vendor/shop, because an unattached product still sells but the sale appears on no vendor account.
- Reject invalid webhook signatures with a clean 4xx, never a 500. Why: a 500 on the unsigned or forged cases means the function itself is broken, and it masks whether the valid signature case works.
- A 5xx from the provider's session endpoint can originate in the provider's own infrastructure, not the app: test the provider endpoint directly and, when the provider's worker source is available, capture the real upstream error with `wrangler tail <worker>` while replaying the failing call, then fix it at the source. Before debugging any deployed code, confirm the deployed version matches the repo — an outdated deploy can lack both the fix and the detailed logging, and error messages that do not exist in local source mean the deployed version differs: redeploy the local version to restore detailed errors, then re-run the failing call. Cloudflare Workers cap at 50 subrequests per request — upstream catalog pagination can burn that budget before session creation ever runs.
- When the person says an old provider 'no longer exists', check whether it survives as the new provider's internal upstream gateway before removing anything. Why: the customer-facing brand and the banking gateway are different layers — the app code can be clean of the old name while the infrastructure still depends on it, and deleting the upstream breaks the live payment chain.
- Provider keys stored through a dashboard API may come back hashed: calling the provider directly with the stored key is not a valid test. Why: the hash is unreadable to the provider, so the failure proves nothing. Test through the app function's own read-only action (for example a `status` lookup of a known session), which uses the real key server-side.
- When redeploying a Supabase edge function through the management API, pass the explicit `slug` parameter; an update posted without it creates a duplicate ghost function instead of replacing the existing one. Why: the panel then calls the old version and the new action looks missing — delete the ghost and redeploy with the slug.
- Check the actual column types of existing tables before writing a migration (for example `products.id` can be text, not uuid). Why: a migration assuming the wrong type fails on apply and costs a fix-retry cycle.
- If the signing secret was exposed in a screenshot or in chat, note that it should be rotated later by recreating the webhook and updating the function secret. Why: anyone who saw it can forge paid notifications.
- To re-test the webhook after the setup session, a signing secret delivered by secure card is not recoverable from chat history or temp files: re-request it with `mcp_agents.request_credential` under the same label, or use the provider's test mode, which sends a genuinely signed webhook through the real chain. Why: hunting the filesystem for the secret burns turns and finds nothing.
- When driving the checkout in the embedded browser, submit with a fill + Enter key press instead of the click tool, run the whole journey (open, wait, fill, press, verify) in one program, and target elements by snapshot refs rather than text selectors like `:has-text`. Why: the click tool can crash the page to about:blank, page state is lost between separate tool executions, and text selectors are unsupported there.

## Verification

- The create function returns a payment URL with a test key, and a test payment flips the order to confirmed through the webhook while the return page shows the confirmed state and the purchased file is downloadable from the purchases page.
- The webhook accepts a validly signed test notification and cleanly rejects unsigned and forged ones (4xx, not 500).
- A discount code validated in the payment function returns the reduced amount and the panel displays the discounted total; an invalid code is refused.
- The checkout shows no payment-method selector, and the network reaches the create function correctly from the phone-field country alone.
