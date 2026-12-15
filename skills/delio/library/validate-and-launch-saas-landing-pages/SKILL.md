---
name: validate-and-launch-saas-landing-pages
description: Build and validate a SaaS landing page with domain research and customer interviews.
---
# Validate and Launch SaaS Landing Pages

This skill covers turning an early SaaS concept into a lightweight validation page, launchable public URL, and interview plan. It does not replace product development or claim traction that has not been measured.

## When to Use

Use when the person asks to validate a SaaS idea, choose a product name, create a landing page, collect a waitlist, or prepare customer interviews.

## Procedure

1. Define the audience, painful problems, core promise, first modules, objections, and validation offer before building.
2. Propose several brand and domain candidates. Check domain availability through registry/RDAP data, following redirects when needed; do not rely on DNS lookup alone.
3. Choose a short, memorable candidate only after availability is verified. Do not purchase the domain without explicit approval.
4. Build a mobile-first landing page with a clear promise, concise feature preview, objection-handling FAQ, and a low-friction waitlist CTA. Keep it fast and usable on limited mobile data when the audience warrants it.
5. Prefer a simple waitlist mechanism that matches the audience's dominant channel. If using WhatsApp, make the form create a prefilled message without requiring a backend.
6. Create a logo as SVG when a generated raster asset is unavailable or unsuitable for an identity mark. Use the SVG as the page favicon where practical.
7. Publish with `mcp_agents.publish_app`. If publication reports that a file changed during publishing, rerun publication after confirming the intended files are saved.
8. Verify the public page with a direct request such as `curl`, checking the title, primary CTA, and waitlist target in the served HTML.
9. Write an interview guide that asks about current pain and behavior first, introduces the proposed product late, and includes a consistent synthesis grid and explicit decision thresholds.
10. Report what is live, what was verified, what remains unpurchased or unvalidated, and where the generated files are located.

## Pitfalls

- Verify domains through registry/RDAP data rather than treating DNS results as proof, because DNS can be inconclusive for registration status.
- Do not invent testimonials, usage figures, or traction, because fabricated proof undermines validation.
- Do not present an available domain as purchased, because availability and ownership are different states.
- Retry publishing after concurrent file changes, because the first failed publication may reflect a stale snapshot rather than a broken page.
- Keep interviews pain-first and product-late, because showing the solution too early biases the feedback.
- Avoid exposing private contact details in reusable documentation; configure the actual destination without copying the number into the skill.
- Prefer vector artwork for logos, because it remains sharp across favicon, mobile, and large-display sizes.

## Verification

Request the published URL and confirm that the expected title, primary promise, and waitlist CTA are present in the returned HTML; confirm that the interview guide exists with ordered questions and decision thresholds.
