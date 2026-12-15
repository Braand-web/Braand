---
name: ui-ux-audit-fix
description: Audits a product's UI/UX pages and applies the design fixes.
---
# UI/UX Audit and Fix

Audits the design of a deployed product's public pages and user dashboards (visual inspection in the integrated browser plus source reading), delivers a severity-ranked report, then applies the fixes on request. It does not cover security (security-audit-hardening), payment features (payment-capability-audit) or the deploy loop itself (cloudflare-production-deploy, which it reuses to ship fixes).

## When to Use
- "fais un audit design UI/UX landing page" or any audit of the public pages.
- "fais un audit UI/UX design dashboard user" — the logged-in screens.
- "corrige" following a design report — apply the fixes and redeploy.

## Procedure
1. Read the project's existing design context first (style guides, tokens, prior audit notes in the workspace) before judging anything.
2. If the user names community skill packs as audit criteria (installed with `npx skills add owner/pack@skill`): run the installs in one pass with the command's non-interactive mode (it prompts for confirmation per pack otherwise), then read only the SKILL.md files relevant to the audit — a pack installs its whole collection (dozens of skills), not a single one.
3. Public pages: open the live URL in the integrated browser and take a FULL-PAGE screenshot first — it exposes whole sections missing or unrendered that a hero-only viewport shot hides. Then really scroll the page (keyboard PageDown, screenshot per step) to check sections reveal on scroll.
4. Back every visual finding with the source: read the corresponding HTML/CSS/JS (scroll-reveal script, build script) so the report names the cause, not just the symptom.
5. Dashboards: look for a built-in demo mode (fictitious data, no login) in the repo; launch the local dev/demo server on a free port and walk every route in the browser in both light and dark themes, capturing a screenshot per screen.
6. Code-level checks: focus states, accessibility, responsive behavior, and hardcoded colors versus theme tokens (grep hex values outside the token file).
7. Deliver a severity-ranked report naming page, problem, cause and fix.
8. On "corrige", prefer structural fixes: pre-render the page content as static HTML in the build so it renders without JavaScript and keep the scroll-reveal JS as an enhancement on top; give any dismissible banner (cookies) a position-fixed bottom bar with a polished design and clear accept/refuse actions.
9. Rebuild, deploy through the cloudflare-production-deploy loop, verify the exact reported pages in the live browser, then commit.

## Pitfalls
- Never judge a page from the above-the-fold screenshot alone: a JS-gated scroll reveal leaves everything below the hero blank in a static capture and reads as a broken page.
- After adding a pre-render, click an in-app navigation link in the live browser — the landing can look perfect while the app behind it is broken (see cloudflare-production-deploy).
- Audit authenticated screens through the demo mode on a local server instead of a real account: full coverage with no side effects in production.
- "trop saturé" on a hero or section means too much TEXT, not color intensity: trim the copy (one tagline, short bullets, drop anything a section below already covers) while keeping the CTAs and the trust markers — start editing the markup, not the CSS palette. Confirm the trimmed hero with a live screenshot before reporting done.

## Verification
Full-page screenshots of every audited page (public pages and dashboards, both themes where applicable) show all sections rendered, and each applied fix is confirmed in the live browser before the report says done.