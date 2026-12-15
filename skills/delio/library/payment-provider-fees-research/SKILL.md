---
name: payment-provider-fees-research
description: Researches a payment provider's fees and limits from official sources and reports comparison tables.
---
# Payment Provider Fees Research

Answers questions about an external payment provider's fees, transaction ceilings and withdrawal costs (SasPay, FedaPay, …) by reading their official pricing pages live, and reports them as comparison tables. It does not change the product's own fee configuration, and for profitability questions it computes margins from the product's real transaction data rather than estimating.

## When to Use
- "dis moi quels sont les frais chez <fournisseur>" — fee schedule for a payment provider.
- "quels sont les plafonds chez mon fournisseur" — transaction/withdrawal ceilings for the aggregator behind the product.
- "et dans mon api <fournisseur>" / "verifie via mon api branche directement" — the rates actually applied to the user's own provider account, read from the provider API with the account's key.
- "est ce que je suis rentable / ai je une bonne marge" — combine the provider's fee grid with the product's real commission data to compute the margin.
- Any comparison request between the product's fees and a competitor provider's (e.g. before a sales-page or pricing decision).

## Procedure
1. Check what the product's code and backend already know first (fee/limit config, provider catalog endpoint): distinguish what is configured in the product from what the provider publishes, and never quote limits from memory.
2. Fetch the provider's official pricing page with `mcp_agents.read_public_url`; only fall back to mcp_browser when the page needs interaction to show the data.
3. When the question is about the rates actually applied to the user's own account ("mon api", "mes tarifs réels"), the marketing site is not the source: query the provider's account-scoped rates endpoint with the live key stored in the project's env files (grep `*.vars` / env config for e.g. `SASPAY_KEY`), reading the endpoint shape from the provider's API spec first (e.g. SasPay `GET /api/v1/pricing/my-rates/`). Keep the key in a shell variable and never echo it to the user or in output.
4. Pricing pages usually default to one country: switch the country/tab in the browser and read each grid. After two failed selector clicks, click the element reference from a browser snapshot (`@e…`) instead of guessing more selectors.
5. If the site stalls the browser (snapshot/click/get_text repeating with no result), stop after the second stall and fetch machine-readable docs (`llms.txt`, `api-reference/openapi.json`) with curl into the task workspace instead.
6. Report as a table: country × operator × fee, plus withdrawal costs (mobile money vs bank transfer) and per-transaction minimums/maximums where published. Distinguish fee tiers (barèmes) from actual ceilings (plafonds) — a grid that looks like limits is often a fee scale, and the API can publish a different ceiling than the site.
7. For profitability or margin questions, pull the product's real transactions from production per transaction (not just the success aggregates) and compute the margin before answering: include the provider's fees on FAILED/unconfirmed attempts — some aggregators bill every attempt, and failed-attempt fees can dominate the whole P&L while the successful payments alone look healthy. State when the current volume makes the margin figure not yet meaningful.
8. When the research feeds a comparison with the product's own rates, note explicitly which figures are the provider's best case and which are representative, flag markets the provider does not cover that the product does, and flag any market where the provider's fee exceeds the product's margin — with the per-market break-even transaction amount (the size above which the margin covers the provider's fee).

## Pitfalls
- A pricing page's default country shows the best case, not the representative rate: read every country grid before summarizing, or the comparison comes out optimistic.
- Paliers in a fee grid are fee scales, not transaction ceilings: check what the numbers actually gate before calling them plafonds.
- A provider's published grid can omit countries the product serves: verify coverage per country instead of assuming the grid applies everywhere.
- The product's own catalog endpoint lacking per-network limits does not mean the provider has none: check the provider's official documentation before reporting "no limits known".
- A provider site built as a JS app can render empty in the browser and its rates may only exist inside the minified bundle: do not mine the bundle for numbers — call the account rates API instead, it is faster and authoritative.
- The site's showcase grid and the account's real API grid can disagree on both rates and ceilings: when both were read, present the API grid as what actually applies to the account.
- A margin computed on successful payments only hides the dominant cost: when the provider bills failed attempts, pull every transaction including unconfirmed ones before declaring profitability.
- `python3` may not resolve on Windows Git Bash for ad-hoc JSON analysis: run the script with `uv run python` instead.

## Verification
Every figure in the report was fetched live in this session (official page, account API or production data), the table covers all countries the provider publishes, and the answer distinguishes what varies by country from what is uniform instead of quoting a single rate. For account-API reads, the response was HTTP 200 with the account's key and the key never appeared in visible output. For a margin answer, the per-transaction query included failed attempts and the P&L separates fees on successful payments from fees on failed ones.
---
