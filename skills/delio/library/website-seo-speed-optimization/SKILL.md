---
name: website-seo-speed-optimization
description: Runs a deep SEO and page-speed pass on a deployed site.
---
# Website SEO & Speed Optimization

Audits a live deployed site's search visibility and load speed, then applies the on-page SEO and loading optimizations that are actually missing, deploys and verifies what is served. It does not handle Search Console submission (see site-indexing-search-console) and does not change DNS.

## When to Use
- « optimise le referencement a fond », « optimise la vitesse globale », « améliore le SEO du site ».
- Any request to make an already-deployed site rank or load better.

## Procedure
1. Measure the live state before changing anything: curl the response headers (cache-control, compression, cf-cache), check robots.txt, sitemap.xml, the home page's existing SEO head, and asset sizes. Name what is already good and leave it alone — do not re-optimize working cache or minification.
2. Read the build script before adding optimizations: the project's build may already minify JS/CSS. Find the real gaps, typically parallelism of the loading chain, not minification.
3. Preload the landing's critical scripts in the HTML (`rel="preload"`) so they download alongside the CSS instead of waiting two chained round-trips.
4. For structured data: read the page's real FAQ and pitch text FIRST and mirror it word for word in a JSON-LD graph (Organization + WebSite + SoftwareApplication + FAQPage). Never invent FAQ questions that the page does not answer.
5. Add a `<noscript>` fallback with the page's real text (pitch, steps, links to signup/docs/pricing) so crawlers that do not run JavaScript see content instead of an empty page. Grep the page for the actual signup/link URLs before referencing them.
6. Meta pass: `index, follow, max-image-preview:large` robots meta on indexable pages, full Twitter card on docs pages, `lastmod` dates on sitemap entries.
7. Validate the JSON-LD parses (e.g. python json extraction) BEFORE building — invalid structured data fails silently in search results.
8. Build and deploy via cloudflare-production-deploy, then verify live by grepping the served HTML for the new markers (FAQPage, SoftwareApplication, noscript, preload hrefs) and the sitemap for lastmod.

## Pitfalls
- After a frontend deploy the edge cache can serve the OLD HTML on the clean URL: verify with a cache-busting query param and a changed ETag first, then re-check the clean URL — a stale first response is the cache, not a failed deploy.
- A solid-looking head can hide a broken loading chain: check how scripts are loaded (sequential vs preloaded), not just the meta tags.
- Structured data must reflect the page's own text; copied boilerplate FAQ that does not match the visible content earns no rich results.

## Verification
The clean live URL serves HTML containing the new structured-data types, noscript content and preloads (verified after cache-bust), and the sitemap carries lastmod dates.
