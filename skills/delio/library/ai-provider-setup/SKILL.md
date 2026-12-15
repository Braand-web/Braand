---
name: ai-provider-setup
description: Set up AI providers and models and explain free tiers.
---

# AI Provider and Model Setup
Choose and configure which AI model the bot and its sub-bots run on, connect or replace provider accounts, and say plainly what is actually free. Does not create or delete the person's provider accounts, and does not help reset a free tier by opening extra accounts.

## When to Use
- Requests to get a model, especially "gratuit" ("aide-moi à obtenir <modèle>", "je veux <modèle>").
- Questions about which account a model is connected with.
- Requests to remove a provider, or to reconnect with another email address.
- A prompt that failed on a budget or quota error (402, "budget exhausted", usage limit).
- The person cannot find a provider's sign-in card or asks how to disconnect a provider.
- A model that should be active does not answer, or a provider shows as disconnected after a sign-in.
- A model failing inside a third-party client (for example OpenCode) on a missing or rejected key, or a "not available on the free plan" error.
- The person asks for a model to be connected in their own locally installed client (for example OpenCode) rather than in Delio's engine.

## Procedure
1. On a budget or quota failure, do not resend the same message: name the provider whose budget is exhausted and treat it as a configuration decision, not a transient error.
2. Read the saved configuration before changing anything: which provider and model each sub-bot and the main session use (Réglages → IA → Fournisseurs, or the config file). Quote the real provider and model ids rather than a name you assume.
3. Establish what "free" means for each requested model before promising it: a model is free only when its provider has a free tier (a monthly free budget, or a variant whose id ends in `-free`). A model covered by a paid subscription is not free — it draws on the person's quota. Say which case applies to each model.
4. Check the bot's own model catalog before routing the request through a third-party provider account, unless the person explicitly asked for the setup in a specific client (for example their own installed OpenCode) — honor that named target instead of substituting Delio's engine. Models such as `z-ai/glm-5.3-flash` run on Delio's own engine with no external sign-in and no provider quota; when the requested model exists there and no client was specified, switch the sub-bot to that id and say the provider account is not needed for it.
5. Before recommending a new or different account to obtain a model, confirm the model is included in that provider's plan at all: read the provider's current model list and the engine log, which names the fallback it ran instead ("Modèle `<id>` non disponible → exécution de `<autre>`"). Confirm with an actual model launch, because a catalog entry alone does not prove the free plan serves the model. A missing model is a plan limitation, and a new email changes the monthly quota, never the plan's model catalog.
6. If an already-connected account can serve the model, switch the configuration to it and set a free model as automatic fallback, so a quota failure retries once on the fallback instead of surfacing an error to the person.
7. Before minting a new token or key for a provider or third-party client, test the credential already configured there — if it still works, skip the new one and avoid leaving an extra access to clean up.
8. Verify a connection with an actual model inference call, not only a token-validation endpoint: a token can validate yet fail at inference when the configured account id is wrong. When inference fails on a fresh credential, compare it with a known-working key to isolate the difference before changing anything else.
9. If a provider account must be added or replaced, hand the sign-in to the person. Check which providers the in-chat AI sign-in card actually lists and use it only for those; for any provider absent from the card, give the settings path Réglages → IA → Fournisseurs → <provider>. Never type or ask for their credentials.
10. When the person asks to delete an account or reconnect with a new email to regain quota, answer in one short paragraph: the quota is monthly and per account, it returns by itself at the next cycle, and opening extra accounts to reset it breaks the provider's terms and can suspend every account involved. Say plainly that a new account does not add models missing from the plan (step 5). Then give the legitimate options — wait for the reset, run the model on Delio's own engine (step 4), or upgrade.
11. Before removing a provider connection, list which bots and sessions depend on it, because removing it takes all of them down; replace the sign-in instead of deleting the connection.
12. If the person explicitly asks to disconnect a provider rather than delete their account, remove only the local sign-in after naming the dependent bots. For Mistral (Vibe), back up and delete `~/.vibe/whoami_cache.json` and the Windows vault entry `ai.mistral.vibe`, then verify a fresh read finds no old credential; have the person sign in again from Réglages → IA → Fournisseurs → Mistral (Vibe).
13. After a replaced credential, refresh the state Delio itself reads: the provider status shown in Réglages comes from a profile file the engine rewrites after a conversation, not from the Windows vault, so re-read that file and restore it if needed, then reopen the provider list and confirm the provider is no longer marked offline. A vault key alone does not clear a "disconnected" badge.
14. Tell the person that a model change applies to new conversations only: the open thread keeps the model it started with. Ask them to send a message from a new thread to confirm it answers.

### Provider sign-in paths
- Claude, ChatGPT, Gemini: use the in-chat AI sign-in card only when it lists that provider.
- Mistral (Vibe): sign in from Réglages → IA → Fournisseurs → Mistral (Vibe), which opens the Mistral page in the browser. Do not send the person to the in-chat card for Mistral when the card does not list it.
- Removing the provider engine from settings is different from replacing the sign-in: it takes down every bot that uses that engine.
- Cloudflare Workers AI (used by OpenCode as a fallback): create a Workers AI token in the Cloudflare dashboard (Profil → API Tokens → Create Token, "Workers AI (2 permissions)" template). Cloudflare reveals a token's value only once at creation; capture it then or roll the token to get a new visible value. Configure both the token and the correct Cloudflare account id in the client, because a token that validates still fails inference on the wrong account. On the free plan `@cf/zai-org/glm-4.7-flash` serves, while `@cf/zai-org/glm-5.3` is a paid model that rejects the free plan — changing tokens or accounts will not unlock it.

### Locally installed OpenCode
- When the person asks for a model to be connected in their own installed OpenCode rather than Delio's engine, switch to their computer and honor that named target; do not satisfy the request by switching Delio's own model instead.
- The `opencode` command may not be found by the standard launcher even though the app is installed. Look for OpenCode Desktop under `@open\code-ai\desktop` in the person's programs and use the CLI embedded in its resources (`opencode-cli.exe`); the config file and auth storage exist even when the command is not on PATH.
- Read the saved OpenCode config and its auth storage first to see which accounts are already connected and which model ids that version knows (for example Cloudflare Workers AI serving only `glm-4.7-flash`), before adding anything.
- For the official Z.ai route: check for an existing Z.ai browser session, sign in through the person's Google account in the browser (hand credentials to them, never enter them), create a standard API key in the Z.ai account, then configure the `zai` provider in OpenCode with that key.
- On Z.ai, GLM-4.7-Flash is the free model and GLM-5.3-Flash is paid (about 0.15 $/M input, 0.50 $/M output). Set the free GLM-4.7-Flash as the default, leave GLM-5.3-Flash selectable but not default, and state the prices when explaining what is free.
- Back up the previous OpenCode config and leave existing provider access (for example Cloudflare) intact rather than removing it. Keep the API key out of the reply — it lives only in the config on the person's machine.
- Verify with a real inference call inside OpenCode, retrying a few times on a temporary upstream overload, and report the model id that actually answered.

## Pitfalls
- Do not resend a prompt that failed on a quota error, because the same request fails again and only a configuration change fixes it.
- Do not call a subscription-covered model free, because it consumes the person's quota; state that consequence next to the setup.
- Do not promise that a new account will unlock a model before checking the provider's plan, because quota and plan are separate and the person ends up paying attention and time for the same refusal.
- Do not flip to "yes, a new account will work" when the person pushes back, because the quota may reset while the model stays absent; check availability first and answer from the model list and the engine log.
- Do not route a model through an external provider account when the same model exists in Delio's own catalog, because that adds a sign-in and a quota for nothing.
- Do not substitute Delio's own engine when the person explicitly asked for their own installed client, because that ignores the target they named even if the model is available on Delio.
- Do not delete the provider engine in settings just to switch accounts, because other bots and sessions depend on it; replace the sign-in instead, and reset a local credential only when the person explicitly asks.
- Do not present account multiplication as a way around a free tier, because it violates the provider's terms and risks suspending every account.
- Do not say the new model is active in the current conversation, because a running thread keeps the model it started with.
- Do not state that a model is active until the saved provider and model id confirm it, because a name in the reply is not proof and an unsupported model leaves the bot on the old one.
- Do not enter provider credentials yourself, because sign-in belongs to the person in the settings or the sign-in card.
- Do not tell the person to use the in-chat card for a provider the card does not list, because they will look for an option that is not there; give the settings path instead.
- Do not remove a local credential without a backup and a named list of dependent bots, because the disconnect pauses every bot on that provider until sign-in is restored.
- Do not stop at a vault key when the provider still shows as disconnected in Réglages, because Delio reads its own profile file; refresh that file and re-open the provider list before reporting success.
- Do not skip testing an already-configured credential before minting a new token, because an existing valid key makes the new token unnecessary and leaves an extra access to remove.
- Do not treat a passing token verification as proof the model works, because inference can still fail on a wrong account id; run a real model call before reporting success.
- Do not conclude the `opencode` command is missing when the app is installed, because its CLI is embedded in the Desktop app's resources; locate that executable before reporting a blocker.
- Do not remove existing provider access when adding a new one, because that destroys a working fallback; back up the config and leave the old access intact.

## Verification
Report the provider and model id actually saved in settings and in the bot list, state for each model whether it is free-tier, plan-covered, or quota-consuming, and confirm that every bot that used a replaced provider still has a working model. Confirm the sign-in path you gave exists for that provider, that the provider is no longer shown as offline in Réglages → IA → Fournisseurs, and that any credential removal left a backup and a fresh read finds no old credential. Confirm any newly created token was actually needed (existing key tested first) and that a real inference call, not just token validation, succeeded on a free-tier model. When the person named a specific client (for example their local OpenCode), confirm the model id was saved and answered in that client, not only in Delio's settings.
