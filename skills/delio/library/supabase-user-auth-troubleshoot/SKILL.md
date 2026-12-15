---
name: supabase-user-auth-troubleshoot
description: Diagnoses and fixes user login failures on a Supabase app.
---

# Troubleshoot User Login on a Supabase App

Finds why a real user cannot sign in on a deployed app and fixes it: wrong project mapping, missing account, wrong password. It does not touch schema, edge functions or payments.

## When to Use

- 'la connexion ne marche pas', 'je ne peux pas me connecter', 'identifiants invalides', or a screenshot of a login error the person says persists

## Procedure

1. Read the app's client config to confirm which Supabase project the deployed site actually points to. A stale URL or anon key in the bundle sends every login to a different project than the one you are inspecting.
2. Confirm the account exists: query the users table through the management API (`POST https://api.supabase.com/v1/projects/<ref>/database/query`), with the bearer token from `~/.supabase/access-token` held in a shell variable and never printed.
3. With the account confirmed, test the credentials the person supplies directly against the auth token endpoint. An `invalid_credentials` response for an existing account means the password is the problem, not the site setup.
4. Reset the password for the person by writing a new password hash to the user row through the management API, then immediately test a sign-in for that account.
5. Report the new password to the person in chat and suggest they change it via 'Mot de passe oublié ?'.

## Pitfalls

- When writing a password hash directly into the auth users table, store a real bcrypt hash with a bcrypt-format salt, not a hash built from an arbitrary salt string. Why: a non-bcrypt hash is unreadable to the auth server and sign-in returns 500 instead of the original error.
- After any credential fix, test an actual sign-in before reporting success. Why: a broken reset surfaces as a different error (500) that can look like progress over `invalid_credentials`.
- Do not assume the deployed site and the local code point at the same project. Why: a login 'bug' report may be about a project you are not looking at.

## Verification

- A sign-in request for the account returns a session (access token), not an error.
