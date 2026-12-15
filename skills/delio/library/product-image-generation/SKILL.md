---
name: product-image-generation
description: Produces a product image or brand visual as a delivered PNG.
---

# Generate a Product Image or Brand Visual

Produces a product image for the site (fiche produit, banner, card visual) by trying the available image APIs in order, and falling back to an HTML/CSS design rendered headlessly when no API is usable. It does not edit photos the person supplies.

## When to Use

- 'genere une nouvelle image du produit', 'cree un visuel pour la boutique'
- A request naming a specific model (for example 'gpt image 2.5 via ma cle elevenlabs')

## Procedure

1. Before claiming anything about a provider's capabilities, read its official docs (for example `mcp_agents.read_public_url` on the provider's API cookbook). Providers update their surface; the docs are the source of truth, not memory.
2. Retrieve the person's key through the encrypted-store path (see `deliobot-secure-credential-retrieval`); never print it.
3. Call the provider's image endpoint with the model the person named (ElevenLabs image models: `gpt-image-2.5-sunburst` / `gpt-image-2.5-flare`). Read the error body: `paid_plan_required` and credit errors are account limits, not dead ends.
4. If the primary provider is blocked, fall back in order: other image models available to you, then other keys the person has (OpenRouter image models). Report precisely which plan or credit unlocks the original request instead of silently substituting.
5. When no image API works, design the visual in code: an HTML/CSS card in the project's brand (colors, wordmark, price badge, feature panels), then render it to PNG with Playwright at the target size (for example 2048x2048).
6. If Playwright cannot launch because its bundled browser is absent, point the launch at a system browser (Chrome or Edge executable / channel) rather than downloading browsers.
7. Read the rendered PNG back, fix visual artifacts in the HTML source (stray dots, clipped text), and re-render until clean.
8. Attach the PNG in chat, save it where the site build can use it, and note in the delivery what each blocked API needs (plan upgrade, credits) so the person can choose.

## Pitfalls

- Never state that a provider 'does not do images' from memory. Why: a wrong claim gets corrected by the person with a doc link and costs trust plus a turn.
- Treat plan/credit refusals as routing information, not failures: name the exact error and the plan that unlocks it. Why: the person can act on that immediately.
- Do not post-process the rendered PNG for visual defects; edit the HTML/CSS source and re-render. Why: the editable source is the single source of truth for future variants (other text, 16:9 banner).
- Keep the render script and HTML alongside the PNG so a variant is a quick edit, not a rebuild.

## Verification

- The delivered PNG reads back at the requested dimensions with no artifacts, and the delivery states which API path was used or exactly what unblocks the requested one.
