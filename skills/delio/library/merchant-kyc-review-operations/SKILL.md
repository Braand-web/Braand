---
name: merchant-kyc-review-operations
description: Reviews merchant KYC dossiers in production — request corrections or approve as the admin panel would.
---
# Merchant KYC Review Operations

Performs admin review actions on merchant verification dossiers — request corrections or approve — directly in production data, reproducing exactly the writes the admin panel makes. It does not make the business judgment: the assistant verifies the dossier exists and applies the user's decision as given.

## When to Use
- "approuve <marchand> en <profil>" (business, particulier…) — approve a pending merchant application under the given profile.
- "approuve avec condition / ses documents sont incomplets, refaire sous N mois sinon fermeture du compte" — conditional approval with a correction deadline the admin must be able to track.
- "redige un message pour demander des corrections a <marchand>" — send a corrections request on a submitted dossier (blurry/illegible documents, missing pieces).
- Follow-up to a missing-documents diagnosis once production data confirms a dossier actually exists.

## Procedure
1. Read the merchant's real production data first (vaulted credentials, a small script in the task workspace): the application row, the verification dossier status, and the documents (existence, count, file sizes). Confirm a dossier actually exists before acting on it.
2. Grep the repo for how the admin panel records the action (e.g. `merchant_approv` writes) and reproduce exactly those writes in one pass: the approval decision, the verification-dossier status change, and the audit events with the admin account as examiner and a short note. Writing the same records keeps the panel display identical to an in-panel action.
3. For a corrections request, use the product's existing "demande de corrections" API rather than inventing a message channel: it sets the dossier back to corrections-requested with a motif the merchant sees in their console (a "Corrections demandées" box with a "Corriger" button) on their next connection.
4. For a conditional approval (documents incomplete, redo within a fixed delay or the account closes), one pass must also: store the deadline date and the condition note on the dossier, surface the deadline in the admin panel (the user must see it without remembering it), and verify the worker has a scheduled job for the automatic reminder and account closure before promising "envoyé de manière auto" — if none exists, add it as part of the change rather than leaving the deadline in prose only.
5. Write the French note with proper accents, then re-read the stored text and compare it programmatically: raw console output mangles accents, so judge the stored bytes, not the terminal display.
6. Report what the panel will show: application, dossier state, examiner, note, deadline (when conditional), and the business ceiling applied (e.g. the profile's monthly cap) — offer a special ceiling if the user wants one.
7. Record recurring causes or configurations in team memory via `mcp_agents.propose_team_memory` with the payload shape `{kind, name, detail}` plus optional `aliases`; other payload shapes (e.g. `title` or `content`) are rejected.

## Scheduled Sweep on a Cron-Limited Plan
When step 4 needs a scheduled job and the account is on the Cloudflare free plan:
1. Adding a `triggers.crons` entry can fail at deploy because the free plan caps 5 crons per ACCOUNT, shared across all workers — check existing crons (`npx wrangler` triggers / config) before assuming the trigger is free to add.
2. Fallback: drop the cron trigger and derive the sweep from incoming requests — a throttled check (e.g. at most once per 30 minutes, remembered via a stored last-run marker) invoked from the request path, with the real work run via `context.waitUntil`. For month-scale deadlines this is precise enough; say so when reporting, and name the paid-plan upgrade as the path to a true cron.
3. Guard the `waitUntil` call — test contexts do not provide it: call it only when present, or the test suite fails en masse after the sweep is wired.
4. Throttling via module-level state makes tests share state between cases: give the tests a direct entry point (call the sweep function itself) instead of only the throttled request path.

## Merchant App Policy Changes
When the user asks to stop "the same email creating two accounts" or to cap how many merchant apps one account may hold:
1. Diagnose in production data before coding: the reported duplicate is often one login account owning several merchant applications (app creation with no ownership check), not duplicate signups — Supabase Auth already refuses duplicate signups. Count the real violations and what data each duplicate carries.
2. Never delete an existing duplicate that has real attached data (transactions, a live site integration): grandfather it in the constraint and offer merging as the user's decision instead.
3. Enforce the rule in two layers: the API path returning a clear merchant-facing error, and a DB trigger (with a lock) so even concurrent creations cannot exceed the cap.
4. Confirm the rule's exact scope before writing it — profile type (particulier vs business) and the number. When the user revises the rule mid-task, replace the earlier constraint and migration entirely instead of stacking a second one on top, and state in the report any scope the user did not cover (e.g. business left uncapped by default).
5. Test the trigger boundary (the Nth creation passes, the N+1th is refused) inside a rolled-back transaction, then confirm the base is clean — a live trigger test must leave no test rows behind.

## Pitfalls
- Do not stall because the documents cannot be visually opened: verify existence and metadata (name, size, MIME), state explicitly that visual review was not done, and apply the user's business decision as given — the judgment is theirs.
- An approval written under the wrong profile (business instead of particulier, or the reverse) is a production write to undo: when the user names the merchant without a profile, confirm the profile before writing the approval — reading the dossier and code first is fine, the approval writes are not.
- A console-mangled accent is not corrupt data: verify stored text by re-reading it in code, never by eye on raw output.
- The application approval and the verification-dossier status are separate records: update both plus the audit events, or the panel shows an inconsistent merchant state.
- A conditional approval is not done when the note is written: without a stored deadline and a wired reminder/closure check, the condition exists only in prose and nothing fires at the delay — persist the date and confirm the scheduled job before reporting completion.

## Verification
Re-read the records the way the admin panel reads them (its SQL function or API listing) and confirm the merchant shows the new state under the profile the user asked for; for a corrections request, the stored motif matches the written text character for character; for a conditional approval, the deadline is readable from the dossier the way the panel reads it and the reminder/closure sweep exists (cron or throttled traffic-driven) with tests covering deadline storage, invalid deadlines and the automatic closure; for an app-cap change, the boundary test proved the cap fires and the base was left clean.
---
