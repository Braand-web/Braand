---
name: deployed-landing-display-fix
description: Diagnoses and fixes display bugs on a deployed landing page in production.
---
# Deployed Landing Display Fix

Diagnoses broken rendering on a live deployed landing page (empty sections, hidden content, nav losing its links, layout breaking at a width), fixes the source CSS/JS, rebuilds, redeploys and verifies in the browser. It complements ui-ux-audit-fix, which applies design improvements, and cloudflare-production-deploy, which carries the deploy loop.

## When to Use
- "il y a des bugs d'affichage sur la landing page, surtout la section hero" — any report of broken display on the deployed site.
- Sections render as empty blocks, content stays invisible, the nav shows a hamburger at desktop width, or a link wraps badly.
- "voici la nouvelle section hero que devais corriger et non changer" (often with an attached screenshot) — a fix request that pins the target layout: repair the bugs, keep the user's design.

## Procedure
1. Open the live URL with mcp_browser and screenshot (full page) before reading any code: note exactly what is broken and at which widths (missing sections, detached arrow on a link, hamburger at 1280 px).
2. Diagnose in the browser, not from source: use agent_browser_eval to check the suspected cause directly — presence of hiding attributes (`data-reveal`), computed styles, section heights, and which CSS/JS file versions the page's link tags reference.
3. Compare served vs local: curl the live CSS/JS at the versioned URL the page actually references and diff against the local build — the live site can serve old assets (stale version marker) even when the local files are already fixed.
4. Check the source for structural CSS mistakes before patching symptoms: (a) a new CSS block pasted ABOVE the old full stylesheet — the old rules override the new ones, e.g. leftover `opacity: 0` scroll-reveal rules hide every section; (b) a deleted `@media (max-width: Npx) {` opening line, which makes the mobile-only rules (hide nav links, show hamburger) apply at every width.
5. Fix the source, rebuild (`npm run build:pages`), bump the version marker hardcoded in `index.html`, then deploy through the cloudflare-production-deploy loop. Bump on EVERY deploy, including a second one in the same session.
6. Re-verify in the browser at the affected widths (desktop and ~390 px mobile): eval the nav-link visibility and hamburger state, and screenshot full page. Sections that load asynchronously (pricing, coverage) can render ~0.5 s late — re-eval before concluding a section is empty.
7. Run the test suite, then commit the changes.

## Pitfalls
- A display-fix request means repair, not redesign: keep the existing layout and fix only the reported bugs. When the user attaches a screenshot of the section, that screenshot IS the target layout — if an earlier fix restructured it (e.g. a centered hero reflowed into two columns), restore the layout shown in the screenshot while keeping the bug fixes (nowrap link, separated badge).
- Editing a CSS file and redeploying without re-incrementing the version marker serves the stale CDN asset, so the bug survives the fix — grep the page in the browser for the new version string to confirm what is live before judging the result.
- Grep on minified CSS is unreliable (selectors and media queries are merged into different shapes): verify what is served by loading the page at the new version and reading computed styles via agent_browser_eval instead.
- When sections render as empty dark blocks, suspect scroll-reveal CSS (`opacity: 0` rules) whose JS writer no longer sets the attribute: grep for both the CSS rule and the JS that should set `data-reveal` before deciding the content is missing.
- Before deleting a duplicate/old CSS block, confirm the surviving one covers every class the page uses (utilities may live in a separate `ui.css`) — otherwise the cleanup becomes a second bug.

## Verification
The live page renders every section with its content at desktop and mobile widths, browser evals confirm no hidden elements and correct nav state at both widths, and the test suite passes on the fixed source.
---