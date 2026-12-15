---
name: payment-capability-audit
description: Audits payment features against code and production state.
---
# Payment Capability Audit

Answers "can users really do X with their account" for a payment SaaS by reading the authorization code and checking the live service instead of repeating marketing claims. It separates test-mode from real-money flows and states plainly what could not be verified. It does not grant approvals, change limits, or provision payment-provider accounts.

## When to Use
- « est ce que tout le monde ayant vérifié son compte peut créer une API / un lien de paiement et encaisser de l'argent »
- "can verified users actually collect real money", "is feature X really live", "what are the real limits/fees"
- Any request to confirm what a payment or monetization product truly enables in production versus what is advertised.

## Procedure
1. Say in one line that you will answer from the code and the live service, not from marketing or support material.
2. Read the codebase: grep for authorization gates that guard real operations (approval status, team role, account level). Record the exact gate and the exact error returned when it fails.
3. Distinguish account levels: a confirmed email typically unlocks test links/keys only — test payments are excluded from balances, limits and withdrawals. Real-money links/sessions usually require an additional identity or business approval. Name the exact approval status value and the error code.
4. Check the live service: curl public endpoints and public stats to confirm the payment provider is actually connected and active (country/method catalog served, transactions recorded).
5. Report the concrete rules: required KYC documents, post-approval limits, fee structure, and whether payouts/withdrawals are automatic or admin-validated.
6. Separate what you verified (authorization code in the deployed worker, live API responses) from what you could not check without admin access (e.g. how many merchants are approved). State both explicitly instead of bluffing.
7. Answer in the user's language.

## Pitfalls
- Do not answer capability questions from marketing or support material: read the authorization code and the production state, or the answer will overstate what is actually enabled.
- Do not conflate a verified email with real-money access: a test key cannot perform a real payment or manage withdrawals, and test transactions do not count toward balances or limits.
- Real-money capability is not automatic payout: check whether withdrawals require admin validation before claiming users can cash out.
- Do not bluff what you cannot see: without admin access you cannot count approved merchants — say so and list exactly what you did verify.

## Verification
The answer names the exact authorization gate and blocked error, separates confirmed-account from approved-identity capabilities, and explicitly distinguishes verified facts from the items that need admin access.