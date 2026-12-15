---
name: brand-palette-rebrand
description: Swaps a brand color across theme, logo, favicon and images coherently.
---
# Brand Palette Rebrand

Replaces a product's accent color everywhere — theme tokens (light and dark), buttons, links, logo, favicons, PWA icons, OG image, manifest — so all brand surfaces stay coherent. It does not redesign layouts (ui-ux-audit-fix) or deploy (cloudflare-production-deploy).

## When to Use
- "remplace le violet par le bleu du bouton checkout" — any swap-color-X-for-color-Y request that names a reference element.
- "le favicon et le logo doivent etre coherents" — brand-image consistency follow-ups.

## Procedure
1. Take the target color from the source of truth, not from the code: if the user names a rendered element (e.g. the checkout button), read the color actually configured for it in the backend (brand color stored in the database or payment config) — code constants can diverge from what is served.
2. Grep the repo for the old palette (all hex variants, theme tokens, theme.js, manifest, comments) to inventory every surface before editing.
3. Check the favicon and logo for divergence: they can already carry a different color than the theme — that mismatch is part of the request.
4. Apply the token swap with a small scripted pass over the repo (a Python script holding the old-to-new mapping), then grep for leftovers of the old palette.
5. Regenerate the brand images from the new color with a dedicated script: logo SVG, favicon set, PWA icons, OG image.
6. Bump the cache-version markers in the HTML, rebuild, deploy (cloudflare-production-deploy loop) and verify the live pages and favicon in the browser.

## Pitfalls
- A scripted rebrand that reports 0 files modified is a script bug (wrong root path), never a clean repo: fix the root and rerun.
- Regenerating logo, favicon, icons and OG image is part of the palette change: a recolored theme with old-color images fails the coherence requirement.
- Bump versioned asset URLs when replacing images, or returning visitors keep the old favicon and logo.

## Verification
Zero occurrences of the old palette in the repo, the live page serves the new color and favicon, and the brand images match the theme color.
