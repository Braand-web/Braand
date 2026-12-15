---
name: pwa-installable-web-app
description: Turns a deployed site into an installable PWA with manifest, service worker and icons.
---
# PWA Installable Web App

Makes an already-deployed site installable on a phone's home screen: manifest, service worker, icons in normal and maskable variants, registration on every page surface, and the frontend-worker cache rules adjusted so updates can propagate. It does not add native features or push notifications, and it does not deploy (use cloudflare-production-deploy).

## When to Use
- « il faut aussi un PWA », « rends le site installable », « ajoute à l'écran d'accueil ».
- Any request to make an existing deployed web app installable as a progressive web app.

## Procedure
1. Inventory what exists: logo sources (SVG/PNG, which sizes), all HTML pages, the build script (e.g. `scripts/build-pages.mjs`) and its page list, the bootstrap JS, and the frontend worker's cache rules for `.js` assets.
2. Generate icons 192/512 (plus maskable variants) from the brand logo. If no SVG rasterizer is available (`cairosvg` install fails), redraw a simple logo directly with PIL at the exact target dimensions instead of stalling on package installs; visually compare the result against the original before moving on.
3. Write `manifest.webmanifest`: standalone display mode, theme/background colors matching the app, and the 192/512 icons in both normal and maskable variants.
4. Write the service worker: network-first for pages with a cached offline fallback, cache-and-background-refresh for versioned assets (`?v=…`), and never intercept cross-origin requests (API, payments, auth provider, captcha, ad trackers) so checkout and login are untouched.
5. Register the service worker in the bootstrap so it is active on every surface (landing, app, checkout, admin, docs, oauth), and add the manifest `<link>` to every HTML page.
6. Add the new files (manifest, SW, icons) to the build script's output list, and add a `no-cache` exception for the service worker and manifest in the frontend worker — it serves `.js` immutable for one year, which would freeze the SW.
7. Build (`npm run build:pages` or the project build), run the test suite, deploy the frontend (cloudflare-production-deploy).
8. Verify live with curl: each new URL (manifest, SW, each icon) returns 200 with the correct MIME type and no-cache headers, and the home page HTML references the manifest and registers the SW.
9. Commit and push. Tell the user the install path per platform (Android/Chrome « Ajouter à l'écran d'accueil », iOS Safari « Sur l'écran d'accueil ») and that the install prompt cannot be simulated in this environment — a real phone confirms the end result.

## Pitfalls
- Add the `no-cache` exception for the service worker and manifest in the frontend worker in the same change: an SW served with immutable one-year caching can never update, so later fixes silently never reach installed clients.
- A route the frontend worker serves can have no corresponding built page — check the build script's page list against every route the worker handles before building; writing an html file is not enough, it must also be in the build list or the route serves the landing instead (found with `oauth.html` missing from the list while `/oauth` was served).
- Do not block on installing an SVG rasterizer: for a simple logo, redraw with PIL at exact dimensions and compare visually.
- Cross-origin interception by the service worker can break checkout, auth and ad tracking: scope the SW fetch handler to same-origin requests only.

## Verification
curl on the live domain returns 200 with correct MIME and no-cache for the manifest, service worker and each icon; the home page HTML contains the manifest link and SW registration; the test suite passes before deploy.
