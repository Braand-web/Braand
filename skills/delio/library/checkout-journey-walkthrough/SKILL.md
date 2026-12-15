---
name: checkout-journey-walkthrough
description: Walks a live checkout in the embedded browser and reports each step.
---

# Walk Through a Live Checkout in the Embedded Browser

Answers "what happens after this step" on a live checkout — the person's own site or a reference shop like Chariow — by driving the flow as a real customer without paying, capturing each step, and reporting what is worth copying. It does not change any code and never completes a payment.

## When to Use

- 'verifie ce qui s'affiche ensuite', 'qu'est-ce qui se passe apres le formulaire', 'compare avec le checkout de <reference>'
- Before building or changing a checkout, to benchmark a reference flow step by step
- 'pourquoi les clients n'achetent pas mon produit' — answer by walking the funnel end to end as a customer (storefront → product page → checkout) and reporting the concrete blockers found, not by theorising about marketing

## Procedure

1. Open the shop root, not a remembered product URL — catalogues change. Go through the live product list and click its buy button so the checkout opens with a fresh session.
2. Fill each form with clearly fake data (test email, test phone) and click through each step; take a snapshot after every click to know the current step before acting on it.
3. Capture each step: `agent_browser_snapshot` for structure, `agent_browser_screenshot` for the visual. Copy screenshots from `~/.agent-browser/tmp/screenshots` into the task workspace.
4. On the product page, click the buy button and read the checkout line items: confirm the cart holds the product that was clicked at the announced price. A button wired to the wrong product or amount only shows here.
5. Stop before the final payment confirmation and say so explicitly in the report — no payment was engaged.
6. Attach the screenshots in chat with `mcp_agents.attach_file` and report each step in order: what displays, what is prefilled, what the next click does.
7. Close with the differences that matter for the person's own checkout (prefilled fields, number of steps, where method selection happens), framed as actionable items.
8. Clean up any account, draft order or session the walkthrough created — a checkout form can persist data even without payment.

## Pitfalls

- A tab that dies on navigation (blank page, then repeated stuck calls) is the embedded browser crashing, not the target page being broken. Why: external operator and gateway pages routinely kill the embedded browser. Recovery: reopen the shop root, redo the steps with fresh snapshots, and re-target clicks by fresh element ids — never by ids from the dead session.
- A target page that stays fully black after `wait_for_load` reaches networkidle is that page's render crashing, not a slow load — confirm with a screenshot before reporting it, and re-open the flow once to rule out a one-off.
- When the same browser call fails several times in a row, reload and restart the flow instead of hammering the same call again.
- A page answering HTTP 200 proves nothing about what the customer sees — confirm visually what renders (method selection, amount, country) before reporting it.
- Do not judge a reference flow from its URL alone: the meaningful facts are what is displayed and what is prefilled at each step.

## Verification

- The report names every step in order with attached screenshots, states that the flow was stopped before payment, and no residual account or order remains.