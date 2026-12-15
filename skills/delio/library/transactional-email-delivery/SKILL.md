---
name: transactional-email-delivery
description: Fixes transactional email sending — SMTP, sender domains, limits.
---
# Transactional Email Delivery

Diagnoses why a product's emails (signup confirmation, notifications) are never delivered: SMTP configuration, sender-domain verification, per-hour rate limits and templates. It complements supabase-auth-troubleshooting, which covers the signup/login flow itself; this one covers the sending infrastructure behind it.

## When to Use
- "les users ne recoivent pas lemail lors de linscription" — confirmation or notification emails never arrive.
- Email sends configured but failing silently, or failing only beyond a few sends per hour.
- "cree sur resend jai supprime un domaine" — add and verify a new sender domain now that a plan slot is free, then switch all senders to it.

## Procedure
1. Request the project's management and email-provider credentials with `mcp_agents.request_credential`, then read the current SMTP/auth config through the management API: sender address, SMTP host, stored credentials.
2. Test the provider key directly: list verified domains and send a test from each candidate sender domain. A domain absent from the verified list fails every send even with valid SMTP credentials.
3. Check the app's own notification sender in the worker config (`wrangler.toml`): it can differ from the auth sender and fail separately.
4. Check the auth email rate limits: a low per-hour cap makes sends fail silently past a few signups; raise it.
5. Fix in this order: switch all senders to an already-verified domain, refresh a stale SMTP key, raise the rate limit, then translate or customize templates.
6. Test with a real signup through the auth API: temporarily disable the captcha protection, POST a signup, confirm the send happened, then re-enable protection and delete the test user.
7. When updating email templates through the management API, include the required personalization variables, then re-read the config to confirm the update actually took.
8. Record the final email configuration in team memory (`mcp_agents.propose_team_memory`) so other bots use the verified sender.

## Verify a New Sender Domain (Resend + Cloudflare)
When the user frees a plan slot (e.g. deletes a domain) to make room for the product's domain:
1. In the provider dashboard (browser), confirm the freed slot, then add the product's domain and open its page to get the DNS records (DKIM TXT, 2 SPF CNAMEs, DMARC TXT).
2. Try the provider's automatic Cloudflare setup once; if the OAuth flow stalls on an empty page, switch to manual without retrying it.
3. Fetch the full record values through the provider's API with the vaulted key — the dashboard truncates long DKIM values, and a truncated value in Cloudflare never verifies.
4. Add the four records in the Cloudflare DNS zone for the domain (browser: connect via `mcp_agents.fill_login`, open the zone, add each record by type/name/value, then list the zone to confirm all four landed).
5. Click verify in the provider dashboard and wait for the verified status (poll with bounded waits rather than repeated snapshots).
6. Once verified, switch every sender to the new domain in the same pass: the auth SMTP sender (management API) and the app's notification sender (`wrangler.toml`) — then redeploy the worker and send one real test email from the new sender.

## Pitfalls
- An unverified sender domain fails every send silently: verify the exact domain each sender uses — both the auth SMTP sender and the app's own notification sender.
- The signup-confirmation sender and the app's notification sender are configured in different places; fixing one does not fix the other.
- A low email rate limit produces "account created but no email" with no error shown to anyone: check the limit before blaming SMTP.
- An API-level signup test is blocked while captcha protection is on: disable it for the test only, restore it immediately after, and delete the test account.
- A template update can end without applying when a required personalization variable is missing: re-read the config before claiming the change is in.
- Adding a sender domain can hit the provider plan's domain cap: surface the paid upgrade to the user as their decision, and meanwhile switch all sending to an already-verified domain instead of stalling.
- After a domain is verified the senders do not move by themselves: switch the auth sender and the worker's notification sender to the new domain explicitly and redeploy, or emails keep going out under the old domain.

## Verification
A real signup through the live auth API triggers the confirmation email from a verified sender, the rate limit exceeds the observed failure threshold, captcha is restored and the test user deleted, and the app's own notification sender uses the verified domain.
---
