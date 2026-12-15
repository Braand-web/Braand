---
name: supabase-product-content-update
description: Updates a product's visual, price and description on the Supabase shop.
---

# Update Product Content on the Shop

Edits a product fiche on the deployed Supabase-backed shop — replace the visual, change price or description, adjust ratings display, or put a product back online — by writing to the database and storage directly. It does not touch edge functions; the frontend is only redeployed for display changes such as forcing star ratings (checkout price is read server-side from the fiche, so a price change needs no redeploy).

## When to Use

- 'remplace le visuel du produit X', 'change le prix', 'mets a jour la description', 'ajoute des etoiles'
- A message with an attached image meant to replace a product's visual
- 'remet ce produit en ligne sur la plateforme' — a product missing from the storefront

## Procedure

1. Read the project notes first, then fetch the product row with a public REST read (`GET https://<ref>.supabase.co/rest/v1/<table>?...` with the anon key) to see the current fiche and column names before editing. Do not assume a `slug` column: fetch with `select=*&limit=1` and identify the product on an existing column (title, id). A 400 on a filter means the column does not exist — read the error body and list the real columns (information_schema) instead of retrying other guessed filters.
2. Upload the new visual to the public product-images bucket with the anon key, then use the returned public URL in the fiche row.
3. Update the row with `PATCH` sending BOTH `Authorization: Bearer <anon>` and `apikey: <anon>` headers — the apikey header is required, not optional.
4. Price: the checkout reads the amount server-side from the fiche, so updating the row is enough; verify the stored format parses as expected (the site's parser reads '9.500 FCFA' as 9500).
5. Verify by a fresh public REST read of the row and `curl` of the image URL (expect 200 with an image content-type). Do not rely on the embedded browser for this site — it is documented unstable here; verify through the data, not the page render.
6. Report what changed on the live fiche (title, price with strikethrough, stars, image weight) and flag any related artifact that now lags, for example the buyer-facing PDF that still names the old offer (see `supabase-product-pdf-update`).
7. Republishing a product: the products row's publication status is only half the picture — check the `product_publications` table (channel 'marketplace', status 'published') for the product before changing anything else, and reinsert or set its rows to 'published' if missing. Then verify with the storefront's exact query (the join the front runs) under the anon key, and only after that confirm visually in a browser.

## Pitfalls

- Omitting the `apikey` header on REST writes fails even with a valid Bearer token. Why: Supabase REST requires both headers on every call.
- Resolve the Python interpreter before writing one-off scripts: plain `python`/`python3` may not resolve on this machine and a heredoc `python - <<EOF` fails — locate and use the Deliobot bundled interpreter with `PYTHONIOENCODING=utf-8`. On Windows, scripts printing accented product text can still die on console encoding: write results to a JSON file in the workspace and read it back instead of printing.
- Stars behave differently by surface: cards render `products.rating` without reviews, but the product page keeps them grey until real reviews exist. Never invent reviews — ask the person whether to force-display. When they say force it, edit the product page's star block to fall back to `products.rating` when there are no real reviews (real reviews keep priority), styled like the shop cards. That is a frontend change: build, deploy (Cloudflare Pages here), then verify live at desktop and mobile widths following `targeted-ui-edits`.
- When a visual announces a different offer than the current fiche, update the whole offer (title, price, strikethrough reference) to match the image and say so in the report — do not silently keep the old price.
- If the supplied image itself carries a typo (wrong word in a headline), flag it in the delivery and offer a corrected version — do not publish a fix unasked, the person owns the artwork.
- A product can be 'published' in its products row yet invisible on the storefront: the shop lists products through `product_publications` (channel 'marketplace', status 'published'), a second table that a migration can leave empty without any error message anywhere. When the storefront shows nothing, read that table first instead of republishing the fiche or debugging the front.
- Compress a heavy product image to WebP before uploading, never post the file as received: the image is served full weight to every visitor on the shop's single origin, and a 700 KB-class JPEG alone saturates the person's slow connection (WebP cut a real product image by about 75%).

## Verification

- A public REST read returns the new values and the stored image URL answers HTTP 200 from the live domain.
- For a republish, the storefront's own listing query under the anon key returns the product, and the live page shows it.