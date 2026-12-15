---
name: cloudflare-worker-access-management
description: Updates application administrator access and merchant account status safely.
---
# Cloudflare Worker Access Management

Adds or removes administrator access for an application whose authorization is enforced by a Cloudflare Worker and deployed configuration, and activates merchant accounts (Business status) on request. It preserves existing administrators and verifies the live authorization path; it does not disclose credentials or grant access without the user's explicit request.

## When to Use
- "ajoute ce compte comme admin", "retire cet administrateur", "donne accès au panel admin".
- Requests to change an admin email list for a deployed Cloudflare-backed application.
- "active en business ce compte", "pour qu'il puisse créer des clés API" — merchant Business activation so accounts can create API keys.
- "la clé API ne s'affiche pas", "je ne peux pas copier la clé" — the create-key dialog vanishes after creation.

## Procedure
1. Confirm the exact email addresses and whether the request is to add, remove, or replace access. Treat comma-separated addresses as separate accounts.
2. Read the Worker authorization code and deployment configuration (`wrangler.toml`, Worker source, and documented environment variables). Identify the authoritative admin check before editing.
3. Inventory the current administrator list from the deployed Worker/configuration. Preserve existing entries unless the user explicitly asks to remove or replace them.
4. Update the authoritative configuration with the complete deduplicated administrator list. Do not put account credentials, API tokens, or service keys into source-controlled configuration.
5. Deploy through the established Cloudflare deployment path. If CLI authentication is needed, use `npx.cmd wrangler whoami` to confirm the active account before deployment; otherwise use the connected Cloudflare tool path.
6. Verify the production Worker uses the intended list and that the admin route still requires an authenticated session. State that each newly added account must sign in and complete email confirmation if the application requires it.
7. To reproduce an admin-only page failure, temporarily add the test account's email to the admin allowlist in `wrangler.toml`, redeploy, reproduce in the integrated browser, then remove the entry and redeploy again before reporting done.

## Merchant Business Activation
- Business status lives in the database, not in the admin list: locate the user's merchant through `auth.users` by email, then update its `merchant_approvals` row (status APPROVED, profile_type BUSINESS) with direct database access, and verify with a select of the merchant name, status and profile before reporting.
- After verification, delete any temporary test accounts created in `auth.users` for the reproduction.
- Keys the user created before a display fix may hold secrets that were never shown: tell the user to regenerate those keys or create new ones after reloading the page.

## API Key Display Fix
- When a dialog (new API key, regenerated key, webhook secret) closes immediately after the action, suspect a global page-render handler that closes all open dialogs on every render: reorder the code so the dialog opens after the render instead of before it, for creation, regeneration and secret display alike.
- After the fix, bump the asset version marker and redeploy, then reproduce the creation flow in the integrated browser with a temporary account and confirm the key text and copy button are visible.

## Pitfalls
- Preserve the current admin list when adding accounts: replacing it with only the new emails silently locks out existing administrators.
- Change the authorization source of truth, not only a frontend route guard: client-side changes do not secure or grant production admin access.
- Verify the live deployment after configuration changes: a successful local edit does not prove the Worker serving the panel received it.
- Require a valid signed-in user session even for an approved email: an email allowlist alone must not bypass application authentication.
- A panel blocked by « Accès réservé » for a non-admin test account is the check working, not a failure: the panel gates on session → `/v1/me` → `is_admin`, so confirm the flow with a real admin account or reason from the code rather than treating the message as a bug.
- If users cannot sign in at all, the admin list is not the blocker: fix the authentication flow first (see the supabase-auth-troubleshooting skill) before changing admin configuration, or the new admins still cannot reach the panel.
- A missing created key is not a failed creation: check the database before assuming creation broke — two rows there prove the API works and the bug is display-only.
- « Database request failed » on an admin page is usually a missing production schema object (missing column or RPC function — see the supabase-production-migrations skill), not an authorization bug: test the SQL function directly in the database and curl the API route before blaming the access code.
- Any admin entry added for a reproduction must be removed and the API redeployed before the task is reported done: a left-behind test email grants a throwaway account admin access.

## Verification
The requested emails appear in the live authorization configuration, existing administrators remain unless explicitly removed, and authenticated approved users can open the admin panel while unauthenticated users are blocked; activated Business accounts show APPROVED/BUSINESS on their merchant approval row, and a live reproduction of the key-creation flow shows the key and its copy button.