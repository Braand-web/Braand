---
name: rebuild-ui-design-system
description: Rebuilds UI design system and page layouts from references.
---

# Rebuild a UI Design System From Reference Sites

Extracts the visual language (colors, type, spacing, components) and page structure of reference websites, rebuilds it as tokens in the target app's stylesheet, then restyles and re-lays out the pages. It keeps existing data, routing, tracking and business logic untouched, and it does not copy reference markup, copy or images.

## When to Use

- 'clone ce design system', 'refais le design', 'design UI/UX comme ce site', 'refais la page produit', 'refais la boutique' or 'refais la structure'
- Restyling an existing React/Vite app to match one or more reference URLs
- Building a sales page or marketplace page with a given look
- Rebuilding a page of the target app on the structure of a reference URL ('un clone adapté avec la même structure')
- 'corrige le thème sombre' / dark mode looks broken on some pages
- A button, price or label became invisible or lost its colors after a restyle
- 'vérifie que le design system est coherent partout' — a coherence audit of the whole app against the design system

## Procedure

1. Inventory the target before changing anything: read the theme file (for example `src/index.css`) and any token JSON under `src/design-system/`. Note how light/dark is switched (usually a class on the root element).
2. Try the browser first: `agent_browser_open` on each reference URL, then `agent_browser_screenshot`. Use screenshots for layout judgement. If the person takes control of the browser, stop calling browser tools until they hand it back.
3. If screenshots come out black or empty (JS-rendered page), stop retrying them and extract tokens from the raw source:
   - `mkdir -p /tmp/refdesign && cd /tmp/refdesign`
   - `curl -sL -A 'Mozilla/5.0' 'URL' -o page.html`, then fetch the linked stylesheets the same way
   - Colors: `grep -oE '#[0-9a-fA-F]{6}' file.css | sort | uniq -c | sort -rn`
   - Typography: `grep -oE 'font-family:[^;]+' file.css` and the Google Fonts links in `page.html`
   - Custom properties: `grep -oE '--[a-zA-Z0-9-]+:[^;]+' file.css`
   - Component rules (buttons, cards, inputs): `tr '}' '\n' < file.css | grep -E '^\.(btn|card|input)'`
4. Record the system in one place: a token JSON (colors, fonts, radii, shadows, spacing) and the same values as CSS custom properties in the stylesheet. Components read the variables, not hex literals.
5. Restyle component by component. Keep props, hooks, data fetching, URL-synced filters, tracking and cart logic unchanged; change JSX structure and classes only.
6. When the person asks for structure as well as look, first map the reference page into ordered sections (for example hero with search, filter rail, featured block, catalogue, trust strip, footer), then rebuild the page JSX in that order.
7. When the reference page's headings use non-standard markup and screenshots render poorly, script per-section screenshots (a small Node script written with the file tool, scrolling and capturing section by section) and read them as images. When the person supplies a full-page screenshot of the reference, use it as the structure source of truth over partial captures.
8. Before writing a page for a route the person names, read the router and the pages that already exist at or near that route: the marketing landing and the signup flow can be different pages. Rebuild or extend the right one and leave the other untouched.
9. After each rewrite, grep the touched files for imports that are now unused and remove them.
10. Start or reuse the dev server: `npx vite --host 127.0.0.1 --port 5173`. If the port is taken, use the next free port and report the URL Vite prints.
11. Reply in the language the person writes in, and give clickable localhost links for every page you changed (home, product, checkout, marketplace). State that these links only work on this machine.

## Coherence Audit of an Existing Design System

When the person asks to verify the design system is consistent everywhere:

1. Take the person's reference (zip or URL) as the source of truth; extract its palette before touching code.
2. Grep for hardcoded hex colors outside the token definitions and classify each hit: real deviation, or intentional brand use.
3. Grep the components for custom color classes and check each is still defined in the stylesheet. Undefined classes from the previous design system render links, badges and progress bars with no color at all. Map each dead class to its role in the new tokens (links and actions → primary color, highlighted accents → the accent color) and replace all usages in one scripted pass, not file by file.
4. Sweep the artifacts a class rename does not touch: leftover token JSON of the old system under `src/design-system/`, favicon files, `mask-icon` in `index.html`, the webmanifest, and the og-image.
5. Before 'fixing' a legacy style, measure how established it is (count its usages). If it is the site-wide convention, leave it out of scope and say so.
6. When several pages implement the same component (for example a phone field with country selector), factor it into a shared component and switch every implementation to it, instead of restyling each copy.

## Dark Mode Fixes

When the person reports a broken dark theme, audit this way before editing:

1. Grep the pages for hardcoded color classes (`bg-white/`, `text-white/`, `bg-gray-`, literal hex classes) — if the app themes through CSS variables, these ignore the theme and are the bug; a page with no `dark:` variants is not itself broken.
2. Check the live site per page (scroll and screenshot) to find which sections actually break, so the fix list is grounded and small.
3. Replace hardcoded classes with token classes (`background/`, `foreground/`, `card/`, `muted/`) so they follow the theme. If a component sits inside an inverted panel (`bg-foreground text-background`), its inner overlay classes must use the token form (`background/*`, `foreground/*`), not `white/*`, so they flip with the panel in both themes.
4. Verify each formerly broken page in the dark theme in the browser before deploying, then build and deploy the way the project deploys.

## Fixing Elements Broken by a Restyle

When a button, price or label renders wrong after a design-system change:

1. Grep the components for the custom utility classes they use (`btn-`, `shadow-`, `text-accent`, and similar project classes) and check each one still exists in the stylesheet. A class dropped during the restyle renders its element with no background or unreadable color.
2. Recreate the missing utilities in the stylesheet with the current design-system values (background, text color, shadow) instead of inlining styles per component. Why: one definition repairs every page using the class at once, and the stylesheet stays the single source of truth.
3. Re-check the contrast of the token values against the surfaces that use them: a token can have become near-white, leaving a price or label invisible on a light background. Key prices and calls to action use dark ink on light surfaces.
4. Fix the component-level color choice (for example the price class) only after the shared utilities are sound.

## Verifying a Style Fix on the Live Site

1. Build, deploy the way the project deploys, then verify with a throwaway Playwright script: load the affected page at desktop (1440px) and mobile (390px) widths, scroll so the fixed element is visible, read its computed colors, and screenshot both viewports.
2. Read the screenshots as images to confirm, report the measured colors, then delete the script.

## Pitfalls

- Black screenshots of JS-rendered reference sites are a rendering limit, not a reason to stop: switch to the raw-source extraction in step 3 because it yields exact tokens.
- If `agent_browser_open` fails, restart the browser tool once and reopen the URL; if it still fails, continue from the extracted tokens and say visual checks are pending, because the design is still derived from real values.
- Tailwind v4 rejects `@apply` on custom classes that are not utilities; write those rules as plain CSS or as real utility classes. Check the dev server output after every stylesheet edit.
- Repeated identical Edit calls on one file can stall; after one failure, re-read the file and make one consolidated edit.
- Pre-existing TypeScript or build errors in unrelated modules are not caused by the restyle; check only the files you touched before reporting a failure.
- Take only tokens and patterns from reference sites, never their copy, logos or images, because those belong to the other site.
- A color-only pass is not a redesign: when the person asks for structure, UI or UX, rebuild the layout too and name the sections you changed. Why: the person wants the old layout replaced, not only its palette.
- Do not run browser tools while the person is driving the shared browser. Verify with `curl -s -o /dev/null -w '%{http_code}' URL` meanwhile. Why: two controllers on one browser session conflict.
- Write helper scripts (Python, Node) with the file tool, never as shell heredocs. Why: heredocs eat backslashes in Windows paths and regexes.
- Use a plain `<a>` for in-page hash anchors on react-router pages. Why: `Link` to a hash interacts with scroll-to-top and can miss the target.
- When splitting text into per-word spans for a reveal animation, render the spaces between the spans. Why: word-by-word wrapping silently swallows them and the line reads as one word.
- Treat a layout suggestion as the minimal change the words allow: when the person asks for a column count ('3 instead of 4'), keep the existing card component and its dimensions, change only the grid, and cover responsive breakpoints (1 column mobile, 2 tablet, 3 desktop). Do not redesign the card or its content unless asked. Why: a suggested card redesign was narrowed to a grid-count change with normal dimensions.
- White buttons seen on photos or image overlays are often legitimate design, not dark-mode bugs: leave them unless they sit on a themed surface. Why: 'corrige partout' does not mean recolor every white element.
- After a restyle, assume some legacy utility classes died silently: buttons with no background and pale-on-light prices are the symptom, a missing class the cause. Why: the stylesheet was rewritten without an inventory of the classes components reference, and the breakage only shows live.
- 'The logo is not coherent' after a clean class pass almost always means an asset still carries the old palette, not the component: check the favicon PNGs, `favicon.ico`, `apple-touch-icon.png` (a referenced-but-absent file 404s), the `mask-icon` color, the webmanifest's background/theme colors, and the og-image. Why: the class rename and the brand-asset pipeline are separate, and only an asset sweep catches the leftovers.
- `:has-text()` selectors are not supported by the browser tools; locate buttons from an `agent_browser_snapshot` ref, or use `agent_browser_fill` on the field plus `agent_browser_press` (Enter). Why: selector-string clicks fail or act oddly while the same action works natively.
- Do not rely on page state surviving between separate `agent_browser_eval` calls or across turns: re-open the URL and re-fill the form before asserting a result. Why: the browser session drops pages between calls, and a stale assumption reads as an app bug.
- Keep browser eval scripts synchronous and small; split a long verification into several simple evals. Why: a large async eval script can crash the browser daemon and lose the session.

## Verification

- `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:PORT/` returns 200, and every changed route returns 200.
- A screenshot of a restyled page shows the new fonts and accent color, in both themes when the app supports both.
- When structure was requested, the page's sections appear in the order of the mapped reference.
- After a dark-mode fix, the formerly broken sections render with visible text on a dark background in the live browser.
- After a restyle-breakage fix, both desktop and mobile screenshots of the live page show the element with its intended background, text color and a readable price.
- After a coherence audit, no undefined custom color class and no old-palette hex literal remains in `src/`, and the brand assets serve the new palette.