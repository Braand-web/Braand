---
name: mcp-agent-payment-integration
description: Plans safe AI-agent MCP access to a payments platform.
---
# MCP Agent Payment Integration

Plans and extends a payments platform's MCP server so AI agents can connect to merchant APIs and create payment links without endangering merchant funds. It always audits what already exists in code and production before proposing, and never writes code before the proposal is approved. When the user approves the full scope, implementation, tests, production migration and deploy follow in the same conversation, using the supabase-production-migrations and cloudflare-production-deploy skills.

## When to Use
- « ajoute un MCP pour que les agents puissent créer des liens de paiement ».
- « connecte les API des marchands pour les agents IA », or any request to give AI agents tool access to a payments backend.
- Resuming agent-access work on a payments product where a previous proposal was approved.

## Procedure
1. Audit before proposing: grep the worker source for existing MCP code (e.g. `grep -n "mcp" <worker>.mjs`, read the tool-definition block), then confirm what is actually deployed with `curl -s --max-time 10 -X POST https://<api-domain>/mcp -H "content-type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`. Compare the live tool list against the code's tool set.
2. If an MCP server already exists and is live, the task is to make it useful, not to add it: state that finding first, then propose gaps (missing tools, connection friction, safeguards).
3. Present the proposal BEFORE coding — the user explicitly wants to approve the plan first — as a short deliverable-ordered plan: quick win first, standard later.
4. Frame connection in two tiers: tier A, a merchant-dashboard page that generates a scoped agent key plus ready-to-copy MCP config blocks (Claude, Cursor, Vibe); tier B, OAuth 2.1 per the MCP spec for universal one-click connection. Deliver A before B.
5. List the missing agent tools the flow needs end to end (e.g. a single-transaction status lookup, a one-shot checkout session alongside reusable links) and keep payouts out of the offer.
6. On « je veux tout », write the full scope as a todo list and work on a fresh clone in the current task's own workspace.
7. After approval, implement in this order: SQL migration file → worker edits (identity/scopes, caps, audit, OAuth block, MCP tools, dashboard routes) → frontend (API client, dashboard pages, OAuth consent page) → public docs → tests. Run `node --check <file>` on each edited file after every batch of edits, before moving to the next file.
8. Before any git command that discards changes (`git checkout --`, `git reset --hard`, `git clean`), commit a checkpoint or copy the file to the scratchpad; never run one over uncommitted work.
9. After the full test suite passes, apply the migration to production (supabase-production-migrations), deploy both workers (cloudflare-production-deploy), then verify live: `/health`, both OAuth metadata endpoints, MCP `tools/list` tool count, and the consent page returning 200.

## Merchant Security Constraints
These are the approved design for agent access; apply them in every implementation:
- Payouts (décaissements) stay OUT of the MCP entirely: an agent must never be able to move money out.
- Agent keys get a dedicated read-only scope, separate from collect/payout — an agent key never holds `payout`.
- Per-key caps: maximum amount per link and a maximum daily creation budget.
- Audit trail: every link created via MCP is recorded with the key that created it.
- Idempotency: reuse the API's idempotency key mechanism so a repeated agent call cannot create the same link twice.
- Keep any existing confirm-gate (e.g. `confirm=true`) before creation calls.

## Pitfalls
- Never propose building a capability that already exists in production: verify the code AND hit the live endpoint first, or the plan starts from a false premise.
- Do not skip the proposal step: the user wants to approve scope before any code is written.
- A live check beats a code read: the deployed worker may be ahead of or behind the clone — compare both before stating what exists.
- A discard command over uncommitted work is unrecoverable: a `git checkout --` on the worker file wiped a whole day's edits, which then had to be rewritten from the surviving tests, migration and frontend files. Commit first, or save the file to the scratchpad first.
- After a long series of small edits to one large file, run `node --check` before the tests: an edit batch left an orphaned function-opening line that only surfaced at test time.
- New test files must copy the provider environment variables that sibling tests set, or they fail on missing config rather than real bugs.

## Verification
The live endpoint's tools/list matches the code's tool set, the proposal names the gaps (missing tools, connection tier A/B, safeguards) without proposing anything already live, and the user has approved the scope before implementation starts.
