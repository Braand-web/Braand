---
name: meta-ads-management
description: Reads and manages Meta Ads accounts through Composio.
---
# Meta Ads Management

Inspects Meta (Facebook) ad accounts and campaigns through the connected Composio toolkit, and prepares campaign launches. It does not settle billing or guarantee that a campaign will perform.

## When to Use
- "as tu acces a mes campagnes pub sur facebook", "liste mes comptes pub Meta"
- "lance une campagne Facebook", "est-ce que tu peux creer une campagne Meta Ads"
- "pourquoi mon compte pub est bloque"
- "mes ventes", "performance de mes campagnes", "resultats publicitaires"
- "creer des pubs video UGC", "lance une campagne avec video"

## Procedure
1. Load the deferred Composio tools first with ToolSearch, query `select:mcp__composio__COMPOSIO_SEARCH_TOOLS,mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL`. Their schemas cannot be called until loaded.
2. Find the tool for the goal: call `mcp__composio__COMPOSIO_SEARCH_TOOLS` with `queries: [{"use_case": "<goal in plain words>", "known_fields": "toolkit:metaads"}]` and `session: {"generate_id": true}`.
3. List ad accounts: call `mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL` with `tools: [{"tool_slug": "METAADS_GET_AD_ACCOUNTS", "arguments": {"fields": "id,account_id,name,currency,account_status,disable_reason"}}]`. Request `disable_reason` so blocked accounts explain themselves.
4. Report the accounts as a short list: name, id (act_...), status, and disable reason if any. Mark which account is active.
5. To check sales or campaign metrics, call `METAADS_LIST_CAMPAIGNS` and insights tools on the active account with `date_preset: "last_30d"`. If no campaigns exist, state clearly that no campaigns or sales have been recorded.
6. Before any campaign write, collect: ad account, Facebook page, objective (sales, leads, traffic, awareness), daily budget and duration, targeting (country, age, interests), the link or product, and an image or video creative.
7. For creatives, write ad copy and UGC scripts, or generate static ad images. If video or UGC video is requested, clarify that video generation requires an external tool or human creator, and provide the script and static image creative.
8. Create the campaign with status PAUSED for review unless the person asks for ACTIVE, so no money is spent before they have checked it.

## Pitfalls
- Do not assume a Meta tool or slug from memory; take the slug from the search step.
- Do not promise a campaign will be "winning". Offer to adjust budget, targeting and creative from real results, because no initial setup guarantees performance.
- For disabled, pending-payment or closed accounts, report `account_status` and `disable_reason` and stop. Payment and account appeals are done by the person in Meta Ads Manager (Payments section); do not attempt to pay or work around the block.
- Confirm the target account before any create or update call, since a write to the wrong account is hard to undo.
- Do not promise or attempt AI video or UGC generation when no video generator is connected; provide the video script and static ad visuals instead.

## Verification
The accounts reported to the person match the array returned by METAADS_GET_AD_ACCOUNTS, with each status and disable reason copied from that response.
