---
name: vendor-order-notifications
description: Implements per-vendor order notifications with bell, email and preferences.
---

# Build Vendor Order Notifications

Adds "new order paid" notifications to a marketplace: an in-app bell feed, optional email, and per-vendor on/off preferences in the vendor dashboard. It does not change the payment flow itself beyond hooking notification creation into the functions that mark orders paid.

## When to Use

- 'notifie les vendeurs', 'notification nouvelle commande', 'les vendeurs doivent recevoir une alerte avec possibilité de désactiver'
- When the person asks 'dis moi d'abord si tu comprends', restate the scope (what triggers, which channels, per-vendor control) and confirm before building

## Procedure

1. Inventory what already exists before building: grep for a notifications table (for example `vendor_notifications`) and the bell component in the vendor dashboard, and check whether an email API key is already configured on the machine. Often the UI shell and even the table exist but nothing feeds them.
2. Create or extend the preferences table (per vendor: in-app, email, new orders) with RLS policies so each vendor reads and writes only their own row.
3. Write the notification engine where the order gets marked paid: in the webhook function (primary path) and duplicated in the payment function (fallback when the customer reopens the order). Deduplicate so a single payment creates one notification per vendor.
4. Respect preferences at creation time: skip vendors whose toggle is off, and add a column to suppress notifications for the vendor's own admin orders when that matches how the shop works.
5. Add the toggles to the existing vendor settings page (usually an existing 'Préférences' tab), matching how that page queries the database and its existing component styles.
6. Deploy the touched edge functions with the `supabase-edge-function-deploy` skill, then build and deploy the site the way the project deploys.
7. End-to-end test: trigger a real signed webhook through the provider's test mode rather than hand-signing a payload. If the signing secret is needed, re-request it with `mcp_agents.request_credential` using the same label instead of hunting the filesystem.
8. Email sending needs an email API key (for example Resend); if none exists on the machine, request it via `mcp_agents.request_credential` in the same turn as the other credential so the person answers both at once.

## Pitfalls

- Do not rebuild the bell or the settings UI when they already exist: wire the missing engine and toggles into them. Why: the interface was finished; only nothing created the notifications.
- Do not burn turns hunting for a secret the person already sent: search the filesystem and chat history at most briefly, then request the credential again with the same label via `mcp_agents.request_credential`. Why: secure-card secrets are not recoverable from message history or temp files.
- Trigger the end-to-end test through the provider's own test mode, which sends a genuinely signed webhook, instead of hand-crafting the signature. Why: it validates the real chain without needing the raw secret.
- When a credential request is pending, finish the deployable work first and end the turn asking for the cards. Why: the person can only unblock the test, so the build should already be live.

## Verification

- A paid test order creates exactly one bell notification per eligible vendor, vendors with toggles off get none, and the settings page persists changes.