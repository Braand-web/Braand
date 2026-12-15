---
name: connected-account-lookup
description: Identify the account connected to an online service.
---
# Connected Account Lookup
Determine which account or email address is currently signed into a third-party service when the person asks what account is connected on it. Does not expose credentials and does not assume the app's integrated browser shares the session that performed the sign-in.

## When to Use
- "dis moi quel est l'adresse mail connectée sur Mistral", "what account is logged into X".
- Requests to identify which account, profile, or email is attached to a connected service or provider.
- Cases where the current account must be distinguished from an older one that was disconnected.

## Procedure
1. Check the application's connection/settings view for the provider entry and any stored account label (in Delio, Réglages → connexions).
2. Check for local account or profile files that record the connected identity, reading only enough to identify the account, never credentials.
3. Open the service's account page in the connected browser and try to read the signed-in identity. If a terms or consent gate blocks it, accept the terms to reach the account info, then read it.
4. If the page shows no connected session, do not conclude the service is disconnected. Inspect the connection trace or sign-in history instead: identify the sign-in method used (for example "Se connecter avec Google") and which provider account is connected in the relevant browser profile.
5. When an old account was disconnected and a new one connected, use the most recent successful sign-in event as the current account; do not report a stale stored account.
6. Report the email or account asked for with a one- or two-sentence verification basis (sign-in time, sign-in method, browser profile), without listing unrelated private details.

## Pitfalls
- Do not treat the integrated browser's lack of a session as proof the service is disconnected, because the connection may live in a different browser profile or be recorded only in the sign-in trace.
- Do not report an older stored account when a newer sign-in replaced it, because the current account is the one from the latest successful connection.
- Do not stop at a terms or consent gate without handling it, because the account info sits behind it.
- Do not embed the discovered email or any credentials into notes, files, or future replies beyond answering the person's direct question, because that is private identity data.

## Verification
State the account together with the concrete evidence used (sign-in timestamp, sign-in method, browser profile), and confirm the evidence points to one account rather than a stale one.