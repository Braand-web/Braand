---
name: meta-ads-account-management
description: Manages Meta Ads accounts via Composio: connections, campaigns, balances, billing.
---
# Meta Ads Account Management

Checks and repairs the Meta Ads connection, then manages campaigns and ad objects (status, insights, balances) through the Composio Meta Ads tools. It does not pay invoices by itself: payment happens in the browser on Meta Business, with the user logged in.

## When to Use
- "as tu encore acces a mon compte Meta ads", "relance la connexion", any Meta/Facebook Ads connection question.
- "relance <campagne>", "paye la facture", "quel compte a une campagne avec objectif X" — any campaign, spend, or billing action on the ad accounts.

## Procedure
1. Check the connection first with `mcp_composio.COMPOSIO_MANAGE_CONNECTIONS` before assuming access. If disconnected, trigger the reconnection, tell the user to click the connection card and authorize with their Meta account, then wait for their confirmation.
2. After reconnection, verify real access: confirm the connection is active and list the ad accounts via `COMPOSIO_GET_TOOL_SCHEMAS` + `COMPOSIO_MULTI_EXECUTE_TOOL`. A connection marked active without visible ad accounts is not verification.
3. To find a campaign, query the campaigns of all ad accounts with `COMPOSIO_MULTI_EXECUTE_TOOL` (fields: id, name, objective, status, effective_status, daily_budget, created_time), filtering on the requested date window. If nothing matches on the campaign objective, also check the ad set level: a WhatsApp-destination campaign can sit under a sales/outcome objective with the WhatsApp destination on the ad set.
4. Before resuming a paused campaign or ad, fetch `METAADS_GET_OBJECT` on the campaign and its ad sets plus `METAADS_GET_INSIGHTS` (last_7d and today, level campaign) to see what is actually running.
5. When nothing spends today, check the unpaid balance first: an outstanding balance makes Meta reject every write (even reactivating a single paused ad) with no explicit reason. Diagnose balance before touching statuses.
6. For billing or payment, open `https://business.facebook.com/billing/history?act=<account_id>` with `mcp_browser.agent_browser_open`. The integrated browser has no Facebook session, so the user must click "Continue with Facebook" and log in in that tab. Attaching to the user's own Chrome needs their explicit approval each time; prefer asking them to log in in the integrated tab.
7. When a login wall blocks the flow in the integrated browser, fill the user's saved credentials yourself with `mcp_agents.fill_login` (email + submit): the user then only validates the two-factor step. Do not ask them to redo the whole login by hand.
8. After payment succeeds, redo the write that was blocked (reactivate the ad or campaign), then confirm with `METAADS_GET_INSIGHTS` for today that spend has resumed.
9. Answer in the user's language (French here), with short tables for connection status, ad accounts, or campaign findings.

## Pitfalls
- An unpaid balance blocks all API writes silently: when a status update fails, re-check the balance before retrying the call or suspecting the tool.
- Campaign-level status can all read ACTIVE while nothing diffuses: verify spend via insights for today, not the status fields alone.
- Searching only the campaign objective misses destination-based campaigns: check the ad set level before reporting that no such campaign exists.
- The integrated browser has no Facebook session; the billing page will demand a login. Have the user log in in the already-open tab instead of trying to attach to their desktop browser.
- `mcp_browser.agent_browser_open` fails while another conversation holds the browser: wait and retry the same call rather than switching tools or escalating to the user.

## Verification
The connection shows active with the ad accounts listed, the requested write is accepted by the API, and insights for today show spend resumed on the reactivated campaign.
