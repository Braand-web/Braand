---
name: product-capability-qa
description: Answers how-does-the-product-work questions from verified code and production state.
---
# Product Capability Q&A

Answers questions about where a feature lives in the deployed product's UI, how to create something in it (keys, webhooks, settings) or whether a capability exists at all — by checking the codebase and production state first, then explaining with exact UI steps. It does not change code or deploy unless asked, and it does not guess at planned features.

## When to Use
- « comment je crée la clé webhook », « où est le MCP dans le compte marchand », « est-ce que le produit envoie des notifications aux marchands ».
- Any question about what the deployed product can do today, where a setting is, or how a merchant performs an action in the UI.
- « dis-moi d'abord si tu comprends » — confirm understanding in one line first, then run the check and answer.

## Procedure
1. Grep the repo for the feature's implementation before answering: endpoints, UI labels and tab names, secret prefixes (e.g. `whsec`), and any settings/toggles. The code, not a plan or a memory, defines what the product does.
2. When the explained flow depends on server-side state, verify it in production (e.g. a signing secret configured on the live worker, a table populated) so the steps you give will actually work for the user.
3. Answer with the exact UI path as numbered steps, in the user's language, including one-time-only details (a secret shown only once, copy it now) and recovery when the one-time value is lost (delete and recreate to get a new one).
4. When the user asks whether a whole feature set exists, verify each item in the code and answer with a table: exists / partial / missing per item, plus the gaps you found. Propose building the missing pieces as the next step and wait for a go-ahead before writing code.

## Pitfalls
- Never answer a capability question from memory or from the roadmap: implemented behavior drifts from remembered plans, and a confident wrong answer sends the user hunting for a feature that is not there.
- A feature that exists in code can still fail in production when its server-side configuration is absent — check the live worker/config before telling the user a flow works end to end.

## Verification
Every UI step and capability claim traces to code or a live production check, not to memory; anything unverifiable is stated as unknown rather than asserted.
