---
name: site-indexing-search-console
description: Checks a site's search indexing and submits it via Search Console.
---
# Site Indexing & Search Console

Checks whether a site is indexed by search engines and, on request, submits it through Google Search Console with the user's account. Also handles removal requests for stale indexed pages. It does not write content, change DNS or buy ads.

## When to Use
- « est ce que mon site est indexe », « relayit est indexe ? ».
- « fais-le indexer », « envoie le sitemap », « avec mon compte <email> » — submission on the user's named Google account.
- « supprime cette ancienne page » with a screenshot — a stale/old version of the site appearing in search results that the user wants gone.

## Procedure
1. Check indexability server-side with curl before any browser work: robots.txt (an `Allow: /` and no blocking `Disallow` for crawlers; AI-training bot blocks are irrelevant to Google), sitemap.xml present, home page has a title and description, no `name="robots"` noindex meta tag, and note any Search Console verification meta tag already present.
2. Check actual indexing with a web search `site:<domain>` — zero results means not indexed. For a recent site that is normal crawl delay, not a defect; say so.
3. If submission was requested, open `https://search.google.com/search-console` in the integrated browser and check which Google account is signed in; if the user named another account, open `https://accounts.google.com/AddSession?continue=https://search.google.com/search-console` to add it.
4. If the account asks for a password or 2FA, do not guess: request a sign-in (mcp_agents.request_sign_in) for the already-open browser with clear instructions, then wait for the user to finish.
5. Once signed in: add the property, submit `https://<domain>/sitemap.xml`, then run URL Inspection on the home page and request indexing.
6. Report that crawling takes a few days to two weeks and that the account remains the user's.
7. On a removal request: get the exact URL first — if the screenshot does not show the address bar or the user did not name the path, ask for it before searching anything. Then curl the URL (and obvious variants) with a browser User-Agent: if it serves the current page, the « old page » lives only in the search engine's cache and the fix is Search Console's URL Inspection (request re-crawl) or the Removals tool, not a code or file change.

## Pitfalls
- A missing `site:` result with clean robots/sitemap/noindex setup means « not crawled yet », not « broken »: report each check's evidence instead of promising an indexing fix.
- The integrated browser may hold a different Google session than the account the user named: verify the signed-in account before adding the property.
- If the user says they already requested the indexing or submitted the sitemap themselves, stop the sign-in flow immediately and confirm — do not keep waiting for a Google login that is no longer needed.
- Do not hunt the filesystem, git history and deployed URLs for an « old page » before knowing its exact URL: a screenshot without the address bar is not a location, and a SPA deployment (`not_found_handling = "single-page-application"`) makes every unknown URL serve the current page, so a blind URL-probing pass proves nothing.

## Verification
The `site:<domain>` search result and the robots/sitemap/meta findings are reported to the user, and after submission the sitemap is listed in Search Console with the indexing request placed. On a removal request, the exact URL was confirmed with the user, its live state checked with curl, and the cache fix (re-crawl or Removals) named explicitly.