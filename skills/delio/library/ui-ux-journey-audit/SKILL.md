---
name: ui-ux-journey-audit
description: Audits UI, UX and user journey on a live deployed site.
---

# Audit UI, UX and User Journey on a Live Site

Walks the site like a real visitor — desktop in the embedded browser, mobile via a Playwright script — grades each UX axis, and reports findings by severity with recommendations. It does not change any code. When the goal is only to confirm pages still work after a deploy, use `verify-live-site-in-browser` instead.

## When to Use

- 'fais un audit UI/UX', 'audit parcours user', 'rendre le site plus user friendly'
- 'audit responsive' — run the multi-viewport sweep
- 'audit design' — run the design-audit recipe below instead of the journey walk
- Before a launch, or after a redesign of the buyer flow

## Procedure

1. Read the project notes first for known context (past audits, known tool glitches, pages to cover).
2. Check which browser tools are actually available (open, wait, eval, screenshot, click) before planning the run.
3. Run each journey — home → shop → product → cart → checkout → account → legal pages — in ONE batched program per page: open, wait ~2s, one `eval` collecting (url, title, h1, key text excerpt, targeted UI checks), screenshot. The embedded browser loses the page between isolated calls, so never spread one page visit across separate calls.
4. For mobile, the embedded browser has no emulation: write a Playwright script at 390×844 (the project already has one from prior audits) and on every page tested check horizontal overflow and broken images, plus a screenshot per page. For a full responsive sweep, run one Playwright script over every key page at five viewports (360, 390, 768, 1024, 1440) and per combination check horizontal overflow, broken images, text under 12px, form inputs under 16px (focus triggers iOS zoom), and small touch targets; keep screenshots of the smallest and largest viewports.
5. Before reporting a broken link or a 404, read the real href of the nav button in the DOM — never test a guessed URL. A '/connexion' 404 can just be the wrong guess for a button that points to '/mon-compte'.
6. Clear persistent browser state before journey tests (cart badge, stored session from earlier work in the same browser otherwise leaks in and shows a pre-seeded count).
7. Test form validation without creating data: submit empty fields, read the toast, and confirm in the source that no session or order is created.
8. On the content and contact pages, flag placeholder data — dummy phone numbers, fake addresses, lorem text — as reportable findings, not just visual issues.
9. Report: a verdict table grading the axes (clarté du parcours, confiance/réassurance, checkout, mobile, contenu & pages légales), a 'what works' list of things verified live, then a findings table with severity (majeur/mineur), the problem, and a concrete recommendation per row.
10. When the person answers an audit report with 'corrige': apply the fixes in one pass, run `npm run build`, deploy with `npx wrangler pages deploy <project>`, then verify the site actually serves the change: curl each changed page's deployed asset bundle (filename from `dist/assets`) and grep for a string of each fix. Report only what is confirmed live.
11. Committing the fix pass: review `git status` and `git diff --stat` first — improvements made earlier in the session ride along with the audit fixes, so commit them together rather than leaving them stranded. Reuse the author identity from the repo's previous commits (git refuses commits with none). Run verification scripts from a scratch location, not the project root, and never commit or deploy them.

## Design Audit (recipe for 'audit UI / UX design')

1. If design-taste skills are installed in `.agents/skills` (for example `design-taste-frontend`), read one and apply it as a judgment grid — its criteria, not its scripts, which target their own kit.
2. Capture FULL-PAGE screenshots at 1440 and 390 with a Playwright script and read both before judging; judge the rendered page, never the code alone.
3. Read the style system in source: type scale, colors and contrast ratios, radius scale (flag a scattered radius set), and hover/press micro-interaction states.
4. Check known layout-bug patterns: a scrollable row combining `justify-center` with `overflow-x-auto` clips overflowing content on both sides, making the left items unreachable on mobile (align left instead); a price + CTA row in a narrow card overflows with the button covering the price (stack them or enforce a minimum card width around 260px); a small catalog rendered in a multi-column grid leaves a large empty area (center the single product or render it as a featured card, and return to the normal grid once there are about four products).
5. Report a verdict table per design axis (direction artistique, typographie, couleur & contraste, micro-interactions, système & cohérence, composition), then findings with severity, the proof, and the fix; cite `file:line` for layout bugs and name the screenshot that shows each visual finding.

## Pitfalls

- A blank page or a black screenshot is a known glitch of the browser tool, not a site bug. Re-read the page, or open the shop and click the real product card instead of navigating directly; if the browser still fails, verify the behavior in the code before concluding anything. Why: reporting a tool glitch as a site bug destroys trust in the whole report.
- The click target can be lost after a click (same tool glitch). Fall back to reading the click handler in source rather than retrying blind.
- Do not judge checkout friction from code alone: read the rendered page end to end (full operator list, labels, footer) — an alphabetized 50+ operator dropdown only shows up live.
- Never declare 'zero issues' from a result summary that a display limit cut off: re-list the filtered problem rows in full before concluding. Why: a truncated results output showed zero problems while 30 page × viewport combinations actually had findings.
- Target Playwright selectors by the exact visible text of the intended control: a loose selector can catch a sibling button (a reset button instead of the filters drawer) and silently test the wrong element.
- A social-login button that fails with a raw provider error (for example 'provider is not enabled') usually means the OAuth provider is disabled server-side, not a frontend bug: confirm from the provider's own response, check the project notes for when it was disabled, and report the fix as hiding the button until the person supplies an OAuth client — re-enabling the provider needs client credentials only the person can create.
- Test auth flows in a clean browser context with a scripted client (wrong credentials must return the expected error, real signup must reach the email-verification state) before declaring login broken; a honeypot field silently blocking submit matches 'the button does nothing', so suspect it too.

## Verification

- Every finding in the report traces to a live observation or an explicit code check, no test data was created, and mobile coverage includes an overflow and broken-image check on every page.
- After a fix pass, each fix is confirmed in the bundle actually served by the live site, not just in the local build.