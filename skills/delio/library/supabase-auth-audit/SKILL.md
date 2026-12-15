---
name: supabase-auth-audit
description: Audits authentication end to end on a deployed Supabase app.
---

# Audit Authentication on a Supabase App

Reviews the whole auth surface of a deployed Supabase app — client code, live provider and SMTP config, RLS coverage, and the schema the auth flows depend on — fixes what blocks real signups, and reports what needs the person's decision. It does not redesign the auth flow, and it complements `supabase-user-auth-troubleshoot` (which handles a single failing login) rather than replacing it.

## When to Use

- 'fais un audit sur l'authentification', 'vérifie que l'inscription et la connexion marchent', or before a launch
- After seeing a signup, confirmation-email or social-login complaint

## Procedure

1. Read prior project notes and the app's auth code first (client config, session handling, route guards, translated errors) so the audit checks what the app actually does, not a generic checklist.
2. Read the server-side auth config through the management API (`GET https://api.supabase.com/v1/projects/<ref>/config/auth`) with the bearer token from `~/.supabase/access-token` held in a shell variable and never printed. Note: external providers enabled/disabled, custom SMTP present, rate limits, redirect URLs.
3. Test the real flows live with the app's anon key from its `.env`: sign-up, forgot password, and each social button. A 429 'too many attempts' on a first-ever signup is not rate abuse — it almost always means no custom SMTP is configured, so the built-in sender's 2-emails/hour cap rejects the confirmation email.
4. Fix SMTP: request an email API key (for example Resend) with `mcp_agents.request_credential` if none is on the machine, then set the custom SMTP through the management API using a sender domain already verified in that account, and raise the email rate limit (for example to 30/hour). Re-test a real signup and confirm the email actually arrives before declaring it fixed.
5. Audit RLS: list tables and their policies through the management API, and cross-check against what the app queries (grep `.from(` across the source). Flag tables with no policy, and — just as important — tables the app queries that do not exist in production.
6. For missing tables, compare `supabase/migrations` in the repo against the live schema. Propose the additive migration (all creates `IF NOT EXISTS`, nothing altered) and wait for the person's go-ahead before applying.
7. Provider mismatch: if the UI shows a sign-in button whose provider is disabled server-side (confirmed by a live call returning 'provider not enabled'), either enable it with the person's OAuth credentials or hide the button while waiting. Report which one needs their decision.
8. Delete any test account created during live tests through the management API, and confirm it is gone.
9. Report per finding: fixed and verified live, versus blocked on the person (credentials, DNS records). Never a blanket 'auth is fine'.

## Pitfalls

- Verify by doing a real signup, not by reading config. Why: a perfectly configured provider that is disabled server-side still shows as a live dead button to every visitor.
- A signup failing on first use with 429 is a missing-SMTP symptom, not suspicious traffic. Why: treating it as rate limiting sends the audit in the wrong direction.
- Configure the SMTP sender on a domain already verified in the email account, even if it is not the app's domain, and say so in the report. Why: an unverified domain silently fails delivery; the person can add the app domain's DNS records later if they want the branded sender.
- Cross-check the tables the app queries against production, not just the migrations folder. Why: features can ship against tables that were never deployed, and pages then fail in ways that look like code bugs.

## Verification

- A real signup returns 200, the confirmation email arrives through the configured SMTP, the test account is deleted, and the report separates fixes verified live from decisions pending on the person.
