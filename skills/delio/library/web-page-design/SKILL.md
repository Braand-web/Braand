---
name: web-page-design
description: Design single-file HTML landing pages and small web tools.
---
# Web Page Design
Build one self-contained HTML page for a landing page or a small browser tool such as a calculator, and show it in the chat. It does not build multi-page sites, product catalogs, or server-side forms, and it does not report a layout as checked on a phone unless a check ran.

## When to Use
- Requests for a landing page or a "page web" for a shop, offer, or service.
- Requests for a small calculator or tool page, such as a margin or price calculator.
- Requests to change, recolor, or rebuild a page already shown in the chat.
- Requests to apply a named design skill to a page.

## Procedure
1. Confirm the page type. A landing page has one main message, three benefits, and one call to action, with no product grid or catalog unless the person asks for one. Ask one question only when the audience or the call to action is unknown; otherwise build with visible placeholders.
2. When the person names a design skill, locate its search script with the Glob pattern `**/ui-ux-pro-max/scripts/search.py`, then run `python <path> "<query>"`. Run separate queries for product type, palette, and typography. This skill complements the imported `frontend-design-pack/ui-ux-pro-max` skill: that skill supplies the search script, and this one supplies the workflow and the person's rules.
3. Write the page as one HTML file: `<html lang="fr">` for French copy, `<meta name="viewport" content="width=device-width, initial-scale=1">`, CSS in a `<style>` block, and no local image files. Lay out for phone width first. Make buttons at least 44 px tall.
4. Mark missing content visibly: grey boxes where photos go, "Prix sur demande" where prices are unknown, and generic model names flagged as placeholders in the reply. Do not invent product names, prices, or testimonials.
5. For WhatsApp buttons, use `https://wa.me/<country code><number>?text=<url-encoded message>`. Get the country code from the person before writing the link.
6. Show the page with `mcp__agents__show_html`, passing an explicit `height` (640 to 720 suits a landing page). To change a page already shown, pass the `app_id` returned by the earlier call so the page updates in place rather than opening a second copy.
7. Reply briefly: what the page does, the placeholders still open, and the one piece of information needed next. Name any check you ran; reading the code is not a visual check.

## Pitfalls
- Do not turn a landing-page request into a shop grid, because the person asked for one message and one call to action.
- Do not report contrast, touch-target size, or mobile fit as verified unless a check ran, because a claimed check that did not run misleads the person; describe them as design choices instead.
- Do not treat an empty search result as a failed design step, because product-domain queries often return nothing while palette and typography queries return usable results.
- Do not accept a design-system result that does not match the business type, because a theme chosen for another sector makes the page look wrong to its customers; take palette and typography from separate queries instead.
- Do not hardcode a WhatsApp number without its country code, because the link opens the wrong line or fails.
- Label money in the currency the person named, and no other, because mixed currency labels make the calculator's output ambiguous.

## Verification
Confirm `mcp__agents__show_html` returned the page with the expected title and height, and that the reply lists every placeholder still open.
