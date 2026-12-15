---
name: frontend-marketing-integration
description: Adds tracking pixels, cookie banners and first-party visitor analytics to a deployed site front.
---
# Frontend Marketing Integration

Installs or replaces third-party tracking pixels and a cookie-information banner on a deployed site's public pages, builds first-party visitor analytics when asked, cleans junk copy while touching the front, and verifies the result live in the browser. It does not manage ad accounts or campaigns (meta-ads-account-management).

## When to Use
- "branche le pixel Meta <ID>" — install or replace a tracking pixel.
- "cree une vraie banniere cookies pro" — replace a crude or missing cookie banner with a professional one.
- "le pixel doit se charger meme sans acceptation" — pixel must fire on page arrival; banner is informational only.
- "je ne veux plus ces textes inutiles" — strip placeholder/junk copy from the public pages.
- "je veux voir le trafic user / les visites / les sources dans le panel admin" — first-party visitor analytics (beacon + storage + admin page), distinct from payment aggregates in a "trafic global" page.

## Procedure
1. Grep the front for existing pixel and consent code before adding anything: an old pixel ID must be replaced everywhere in one pass, not supplemented.
2. Load the pixel in the site's shared bootstrap so it fires on every public page at arrival with no consent gate; keep it out of payment pages and the merchant dashboard.
3. Build the banner as a discreet card in a bottom corner using the existing design tokens: short title, one short sentence, a link to the cookie policy, a single dismiss button ("J'ai compris"), dismissal persisted in localStorage so it stays closed across visits.
4. Remove the old banner's markup, its event handlers and its CSS in the same edit; delete any handler whose control no longer exists.
5. Bump the cache-version marker on every touched asset (script tags and files importing the same version string), copy to the deploy folder and publish.
6. Verify live in mcp_browser: open a public page, confirm the pixel script is served, the banner renders, the dismiss button closes it, and a reload shows it gone.

## First-Party Visitor Analytics
When the user wants visitor traffic (visits, sources, referrers, devices, countries) in the admin panel, build it first-party rather than installing a third-party tracker:
1. Write a D1 migration for the visits table (timestamp, session id, path, source category, referrer, device class, country) and apply it with `npx wrangler d1 execute`.
2. Add a worker endpoint `POST /v1/public/visit` that records the visit, filters bots, and answers only same-site Origins (CORS check on the Origin header).
3. Write a beacon script included in every public page's shared bootstrap: random local session id, page path, referrer mapped to a source category, device class — no cookies, no personal data.
4. Add an admin page (e.g. "Audience", next to "Trafic global") showing: online now (last 5 minutes), visits 24h/7d/total with unique visitors, a 30-day daily chart, traffic sources (search, social, direct, referrers, utm campaigns, internal navigation), top pages, countries and devices — protected by the admin session (401 without).
5. Bump cache-version markers, copy each touched file individually to the served folder (verify with grep — bulk copies can silently miss files), bump the service worker's cache version too when the site has one, then deploy the worker and the front.
6. Verify: POST a test visit to the public endpoint with the site's real Origin header (a foreign or missing Origin must be refused), grep the served HTML for the beacon script, and confirm the admin endpoint returns 401 without a session.

Pitfall: analytics start empty — data exists only from the deployment onward; say so when delivering, the charts fill as visits arrive.

## Pitfalls
- A consent-gated pixel loses all traffic from visitors who never click: load the pixel on page arrival and make the banner informational, unless the user explicitly asks for a real consent gate.
- An old pixel left in the code fires alongside the new one and double-counts events: replace the ID everywhere, not just in the loader.
- Removing a banner without removing its handlers and styles leaves dead code that breaks on later edits: clean markup, JS and CSS together.
- A deployed front JS change is invisible until the cache-version marker is bumped everywhere it is referenced and the front is republished — the browser keeps serving the old file.

## Verification
The live public page serves the new pixel ID and the new banner, the pixel loads without any interaction, payment and merchant pages carry no pixel, and after dismissal the banner stays gone across a reload. For first-party analytics, a test visit sent with the site's real Origin lands in the database, the beacon is served on every public page, and the admin endpoint refuses unauthenticated reads.
---
