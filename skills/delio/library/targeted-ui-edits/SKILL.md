---
name: targeted-ui-edits
description: Applies small targeted UI changes to a deployed React site.
---

# Apply Targeted UI Changes to a Deployed Site

Makes small, precise UI changes the person requests from a screenshot — removing a text block, recoloring a button, tightening spacing — then deploys and verifies live. It does not redesign pages (see `rebuild-ui-design-system`) or audit journeys (`ui-ux-journey-audit`).

## When to Use

- 'supprime cette partie' / 'supprime ce texte' with a screenshot
- 'le prix est illisible', 'le bouton devrait être bleu avec texte blanc'
- 'réduis l'espace' between sections
- 'branche <script> sur le site <domaine>' when the site's source is not on disk

## Procedure

1. Locate the element by grepping its visible text in `src/` (French strings included), then read the component end to end. If the request is a removal, `grep -rn "<ComponentName"` first to list every usage.
2. Scope the removal to what the screenshot shows: 'supprime cette partie' pointing at a text block means remove that text, not the component. Delete the component file only when the person explicitly asked for the component and it has no other purpose.
3. For color or contrast fixes, read the token values and utility classes in the CSS (index.css design tokens) before trusting class names: a token's value may have changed at a restyle (pale accent on white) and a class may no longer exist at all (the button renders transparent).
4. Prefer fixing at the CSS level: redefine a missing utility class once rather than editing each of its call sites. One edit repairs every broken instance.
5. For spacing requests, treat the gap as the sum of both neighbors: read and trim the paddings on both sides of the seam (for example the hero's bottom padding AND the next section's top padding), not just one.
6. Build (`npm run build`), fix errors from removed imports, deploy, then verify live.
7. Verify with a one-off Playwright script: load the page at desktop (1440px) and mobile (390px) widths, assert the removed text is absent and the changed element's computed colors match the request, and save screenshots to a `verify-shots/` folder; read them back before reporting. Delete the script afterwards.

## Pitfalls

- Do not delete a component when the person pointed at one visible part of it. Why: the component often also renders other things the person uses, and deleting it removes those too and costs a revert turn.
- If a deletion went too far, restore the file with `git show HEAD~1:<path>` and re-edit, rather than retyping the component from memory.
- After any design-system restyle, suspect old utility class names and token semantics in components the restyle did not touch. Why: a class removed from the CSS renders as no style at all — no build error, just an invisible or transparent element the person sees as 'illisible'.
- When measuring spacing or computed styles live, target each element by unique visible content (its heading text), never a generic tag or class selector. Why: a generic selector catches the wrong element, and the bad measurement drives the edit in the wrong direction — re-identify and re-measure before changing anything.
- If Playwright cannot launch because its bundled browser is missing, point the launch at the system Chrome (channel or `executablePath`), reusing the launch options of the project's existing headless render scripts — never download browsers during a verification.
- When the target site has no local repository, find where it is deployed before writing code: run `npx wrangler pages project list` and `npx wrangler workers list` from a directory that already has wrangler auth (the mindhubs repo here), and when the site is served by a Worker, fetch its source through the Cloudflare API and edit that. Why: a deployed site is not necessarily a Pages project with a repo on disk — Braand is served entirely by a Worker.
- Before wiring a script into a site, `curl` the live domain to check it is not already installed, and confirm which site is meant when the request names a brand rather than a domain. Why: a brand word in the request (for example 'Braand Pixel') can mean the whole business instead of the site whose name matches it, and starting from the wrong site wastes a full investigation turn.

## Verification

- On the live domain, the requested change is visible at desktop and mobile widths (screenshots read back), and everything else the screenshot showed is still present.
