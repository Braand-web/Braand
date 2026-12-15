---
name: upwork-account-management
description: Check Upwork access and account status, and manage Connects and proposals.
---
# Upwork Account Management
Check and report the state of the person's Upwork account through the Upwork MCP connector, and plan proposal spending around their Connects balance. Does not send proposals or spend Connects without explicit approval, and does not try to reactivate a suspended account — only Upwork can do that.

## When to Use
- "as-tu accès à Upwork", requests to check what is possible on Upwork.
- Questions about Connects: balance, monthly renewal, earn-back tasks, buying more.
- Requests to find jobs matching the profile, draft proposals, or track applications.
- Requests to read Upwork messages, invitations, contracts, or finances.

## Procedure
1. Discover the connector's functions with `search_tool_functions` (`best_match` for the needed operation).
2. Verify access with a lightweight call. `mcp_upwork.upwork__get_account` may fail; `mcp_upwork.upwork__list_accounts` is the reliable account check and returns both profiles with their role, status, and org id.
3. Use `mcp_upwork.upwork__get_freelancer_dashboard` with the freelancer account's `org_uid` from the account list for dashboard data (proposals, balance, earn-back tasks).
4. Report account status as a small table: account name, role (Freelancer/Client), state. Flag a suspended client account as Upwork-managed — say only Upwork can reactivate it, do not attempt anything.
5. For Connects earn-back tasks, read the task conditions from the dashboard data before presenting them: they are partial refunds of Connects you spend (spend X, get Y back), not free Connects. Compute the net cost (spend minus refunds) and present the plan in spend order, including the prerequisite spending and whether the current balance covers it.
6. Never spend Connects or send a proposal before the person approves each one. Finding and drafting matching offers costs nothing and keeps the pipeline ready.

## Finding Jobs
1. For recent, high-fit offers, use `mcp_upwork.upwork__find_jobs` with `action: "smart_search"`, `mode: "most_recent"`, `days_posted` (for example 1 for last 24 h), and a `limit` around 15. This is the reliable route for "trouve-moi des offres très récentes".
2. Check a single job's detail with `action: "get"`, passing the job id nested as `params: { "id": "<job id>" }` — flat `id` or `job_id` fields and full URLs fail.
3. Before a new call shape, load the correct argument form with `mcp_upwork.upwork__get_tool_help` and `tool_name` set to the function (for example `find_jobs`), instead of guessing field names.
4. Verify each shortlisted job's Connects cost and client history (number of jobs posted, hires) before presenting it, and rank the selection by fit with what the person can deliver, stating Connects cost per application.
5. Always cross-check the final shortlist against the current Connects balance and say how many applications it actually affords now.
6. When the person plans to deliver with a bot, never name the bot in the drafted proposal — keep the origin invisible unless they say otherwise.

## Pitfalls
- Do not present earn-back tasks as free Connects, because they only refund part of the Connects spent on proposals and boosts; state the net cost.
- Do not conclude the connector is broken from one failing function, because other calls in the same connector (list_accounts, dashboard) work; try the account-list call first.
- Do not attempt to fix a suspended account, because suspension is handled only by Upwork.
- Do not use the `search` action's `title` filter as the primary job-search method, because it can be ignored and broad keyword searches return noise; prefer `smart_search` with recency filters.
- Do not fire many `find_jobs` calls in parallel, because repeated identical calls get stuck or fail; run them one at a time and re-read the help when the argument shape is uncertain.

## Verification
The reply states the account status, balance, and net Connects cost of any proposed action, and no proposal was sent or Connect spent without the person's approval. For a job search, each listed offer shows its verified Connects cost and the shortlist is checked against the current balance.