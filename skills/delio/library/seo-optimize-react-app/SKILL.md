---
name: seo-optimize-react-app
description: Full SEO pass on a deployed React/Vite site.
---

# Optimize SEO of a React/Vite Site

Audits and fixes everything indexable on a deployed SPA: per-route meta, structured data, sitemap, social image, head hygiene. It does not change copy, design or business logic, and it does not chase external backlinks or ad tools.

## When to Use

- 'optimise le referencement', 'SEO a fond', 'améliore le SEO', or a request to make the site rank
- Before a launch or after adding new pages to an existing site
- 'le logo n'est pas coherent' / brand assets still show the old design after a redesign

## Procedure

1. Audit what already exists before assuming anything is missing: grep for a meta/SEO component (for example `src/components/SEO.tsx`) and list which pages import it. A quick glance often misses existing wiring — verify page by page.
2. For pages genuinely lacking meta, ensure each route sets its own title, description and canonical (dynamic per product or shop, not the home values), reusing the existing SEO component instead of inventing a second one.
3. Check structured data: Product and ProfilePage JSON-LD on the pages that show entities. Add `noindex` to NotFound and other utility pages.
4. Dynamic sitemap: write `scripts/generate-sitemap.mjs` that queries the database at build time (products, shops with their updated timestamps) and writes `sitemap.xml`; wire it into the build command so every deploy regenerates it. Never ship a static, stale sitemap.
5. Social image: generate the og-image at 1200x630 with Python PIL, brand colors and wordmark. Copy the fonts used into the project folder first — `/tmp` paths from the shell may not exist for Python on Windows.
6. Head hygiene in `index.html`: move font `@import` out of the CSS into `<link rel="preconnect">` + `<link rel="stylesheet">` in the head so fonts stop blocking rendering; keep JSON-LD, robots meta and canonical up to date.
7. Build, deploy the way the project deploys, then verify live: `curl -s` the sitemap (URL count and real product URLs), spot-check a product route's meta tags, and confirm the og-image dimensions online.
8. Commit the changes.

## Regenerating Brand Assets (favicon, og-image, manifest)

When brand assets must match a new design system:

1. First check whether the build regenerates them: read `package.json` (prebuild/postbuild scripts) and `scripts/` for asset generators (for example a favicon/brand sync script) with the old palette hardcoded. Fix the generator script's colors at the source, not only the output files.
2. Regenerate the full set in one pass: `favicon.ico`, all favicon PNG sizes, `apple-touch-icon.png` (a referenced-but-absent file 404s), the `mask-icon` color in `index.html`, the webmanifest's background/theme colors, and the 1200x630 og-image.
3. Draw with Python PIL directly (simple geometry with supersampling renders cleanly); `cairosvg` has no native cairo DLL on this Windows setup.
4. Bump the cache version on every icon URL in `index.html` and the webmanifest (`?v=N`), then rebuild, deploy, and re-download each served file from the live domain to confirm the new colors are live.
5. For an icon-color-coherence request, take the exact palette from the design-system reference in the workspace (the unpacked DS folder) before editing anything — primary vs accent roles decide which color leads. Update every surface the brand appears on: the asset-sync generator script, the generated favicon/og/manifest set, AND the React logo component's variants (brand and current). The inline SVG logo is separate from the generated files; fixing only one leaves the other stale.

## Pitfalls

- Do not re-implement meta handling when a SEO component is already wired on most pages — complete the gaps instead. Why: a duplicated system drifts and the audit-says-missing impression was often wrong.
- When updating favicon or icons, version the URLs in `index.html` and the webmanifest (`?v=N`) and bump the version each change. Why: browsers serve cached favicons indefinitely and the person will report the old icon as still live.
- Do not fix only the output files when a prebuild script regenerates them: the next build silently rewrites corrected favicons with its hardcoded old palette. Fix the generator first, then rebuild and verify the served files online.
- Copy fonts into the project directory before running PIL. Why: a `/tmp` path from the shell is not visible to Python on this setup.
- Expect text overflow on the first og-image render; read the PNG back and shrink/recenter the type until every line fits.

## Verification

- The live sitemap lists the real published products, and `curl`ing a product route returns its own title and description, not the home page's.
- After a brand-asset pass, each icon file re-downloaded from the live domain shows the new palette, and the served og-image is 1200x630.
