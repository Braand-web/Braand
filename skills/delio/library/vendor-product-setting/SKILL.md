---
name: vendor-product-setting
description: Adds a vendor-controllable per-product setting end to end on the Supabase shop, and attaches products to vendor accounts.
---

# Add a Vendor-Controlled Product Setting

Implements a per-product toggle the vendor controls from the product form (for example hiding the add-to-cart button): database column, form switch, conditional UI everywhere the feature appears, then deploy and verify live. It also covers attaching existing product rows to a vendor account so they appear in the vendor portal. It does not change pricing or checkout logic.

## When to Use

- 'le vendeur doit pouvoir desactiver <feature>' for a product
- 'desactive <bouton/feature> sur ce produit pour qu'il ne soit plus la' — this usually means add the vendor setting AND turn it off for the named product in the same pass
- 'rattache le produit a <email vendeur>' / 'ajoute le produit au compte <email>' — attaching existing product rows to the vendor's shop so they show up in the vendor portal

## Procedure

1. Map every surface where the feature appears before coding: grep the component, then list its other entry points (the quick-buy popup triggered from shop cards, card variants, etc.) — the visible button on the product page is rarely the only occurrence.
2. Add the DB column through the Supabase management API with a default matching current behavior (feature on for existing products), and set it for the named product in the same pass. Create or pick a control product at the other value for verification.
3. The REST API's schema cache can lag right after DDL: force a schema reload before the first read/PATCH of the new column, or it comes back as an unknown column.
4. Vendor form: model the switch on an existing toggle in the form — wire it into the formState definition, the hydration from an existing product, and the save payload, all three. Place it in the step where related publishing options live (Détails, next to the publication channels).
5. Wire the data layer so the flag reaches the pages: the `Product` type, the mock data file (`src/data/products.ts`) and the mapping in `useProducts`.
6. Conditionally render on every surface from step 1: hide the feature when the setting is off, do not grey it out.
7. Build (`npm run build`), deploy (Cloudflare Pages here), then verify live with a one-off Playwright script at desktop (1440px) and mobile (390px) widths — assert the feature is absent on the product with the setting off and still present on the control product (see `targeted-ui-edits` for the verification pattern).
8. Delete the one-off scripts, then commit only your changed files: the shared workspace holds artifacts from previous sessions, so `git reset` first and `git add` the named files — never `git add -A`.
9. Record the new setting in project memory.

## Attach Products to a Vendor Account

1. Resolve the chain by query, not by guess: find the auth user by email, then the vendor (shop) row linked to that user, then check the products' `vendor_id`.
2. Products with a null `vendor_id` simply do not appear in the vendor portal, with no error anywhere — check the products' `vendor_id` first before investigating auth, roles or the portal code.
3. PATCH each product's `vendor_id` to the vendor row's id, then verify with a REST read filtered by that vendor id returning exactly the expected products.
4. Tell the person to reload the vendor portal, logging out and back in if needed.

## Pitfalls

- Adding the form switch but forgetting one of its three hooks (formState, hydration, save payload) ships a toggle that silently does nothing — check all three before building.
- Hiding the feature on the product page only leaves it reachable from other entry points; the shop-card popup keeps the same button unless conditioned too.
- Existing products keep the column default until the vendor saves the product — say so in the report so the person knows a save is required for the change to apply.
- Resolve the Python interpreter before writing one-off scripts: plain `python`/`python3` may not resolve on this machine and a heredoc `python - <<EOF` fails — locate and use the Deliobot bundled interpreter with `PYTHONIOENCODING=utf-8`, writing results to a JSON file rather than printing.

## Verification

- On the live domain, the feature is gone from every surface on the product with the setting off, still present on the control product, at both desktop and mobile widths (screenshots read back).
- For an attach, a REST read filtered by the vendor id returns exactly the expected products.
