---
name: deployed-product-health-check
description: Verifies a deployed product is healthy end to end and reports a status table.
---
# Deployed Product Health Check

Checks whether a deployed product is actually working — landing, app pages, API and database — and reports the result as a status table in chat. It does not repair bugs (hand off to deployed-feature-implementation or the repair skills) and does not answer how-does-it-work questions (product-capability-qa); it does cover bounded diagnosis of missing-data reports and production 500 reports (sections below).

## When to Use
- "est-ce que relayit fonctionne bien", "tout marche ?", "verifie que le site est en ligne" — any is-it-healthy status request about a deployed product.
- "montre moi les aperçus de X", "capture les pages" — screenshot walkthroughs of deployed surfaces (checkout pages, links, dashboards), delivered as attached images in chat.
- "je ne vois pas leurs documents / les photos n'apparaissent pas" — a report that records or files expected in an admin panel are missing.
- "je crois qu'il y a un bug" with an error screenshot — a production error report; run the bounded diagnosis in Production 500 Reports before deciding who repairs.

## Procedure
1. Curl the public endpoints with per-request status and timing: landing domain, www variant, API root and API `/health` — the health body must confirm the database (e.g. `"database":"ok"`). Add `-m 20` so one slow endpoint cannot stall the batch.
2. Open the landing in mcp_browser and confirm it renders fully; walk one interactive path (e.g. click through to the login page) rather than trusting the HTML alone.
3. On a previews request, walk each surface in mcp_browser (navigate the normal user path — home → section — instead of opening deep URLs that can render empty), capture each with `mcp_browser.agent_browser_screenshot`, copy the capture into the task workspace, and attach it with `mcp_agents.attach_file` plus one line saying what it shows. Cover desktop and mobile variants when both matter.
4. Confirm the newest known fix or feature is actually served: grep the live assets for a minification-proof marker — "the site works" includes "the latest version is live".
5. Report as a table, one row per checked surface, and separate real incidents from expected behaviors (auth error on an API key–protected root, anti-bot widget on the login page) so the user is not alarmed by normal protections.
6. If a surface fails, stop checking and hand off to the repair skill for that failure class instead of fixing inline.

## Missing-Data Reports
When the user says accounts are pending approval but the documents or photos do not show, run this order before touching any code:
1. Query production data directly (vaulted credentials, a small script in the task workspace): list the pending records and, per record, whether verification documents exist at all. The most common outcome is that the data simply was never submitted by the users — that is not a bug, and the report ends there with a per-record table.
2. When a count or list looks wrong (e.g. six merchants "pending" but only one has submitted documents), read the SQL function or query behind the panel's filter before treating it as a bug: the label can count a different thing than the user assumes (applications awaiting an approval decision vs. verification dossiers actually submitted). If the data is right and the label is what misleads, report the distinction per record and propose the UI fixes (rename the filter, add a dossiers-only filter, restrict the "pending" display to records that actually submitted a dossier with a neutral "registered" state for the others, add an overview alert), then let the user choose which to deploy.
3. If documents exist in the database, verify the files themselves are in storage (name, size, MIME) before blaming the panel.
4. Verify the API routes are deployed: curl a route without a session — a 401 proves the route exists and is protected; an unexpected response means routing trouble. Find the API host the panel actually calls (grep `apiBase` / `API_BASE` in the front code) and probe that host, not the front domain.
5. The panel usually cannot be checked visually without an admin session the assistant does not hold: do not stall there. Report the layer-by-layer verification (data → storage → routes → deployed front), give the user the exact click path to see the documents (list → row → section → examine button), and offer to walk it in the browser if they log in once.

## Production 500 Reports
When the user reports an app page failing with a server-error message, diagnose in this order:
1. Grep the front code for the exact user-visible message to find the failing endpoint, then curl it without a session — a clean 401 means it only fails authenticated and must be reproduced with a real session.
2. Start the log stream in the background before reproducing (`npx wrangler tail` for a worker), then reproduce in mcp_browser. Captcha blocks API-level account creation: create a fresh test account through the browser UI instead — it also reproduces exactly what the user sees. Delete the test account afterwards.
3. If the log shows only the error name, add the error message to the existing log line, redeploy, and reproduce again — a 500 caught and rethrown as a generic message hides its cause until the message is logged.
4. Test each database query the endpoint makes against its backing store one by one before blaming the code: when every query passes, the failure is infrastructure (quota, limits), not SQL.

### Cloudflare D1 Quota Exhaustion
When D1-backed endpoints 500 with generic errors and the code and queries are fine, check the account-wide D1 read quota: on the free plan the daily read-row limit is shared across ALL databases in the Cloudflare account, so another project's database can exhaust it and break this product. Read the OAuth token from the wrangler config (`~/AppData/Roaming/xdg.config/.wrangler/config/default.toml`), call the Cloudflare API metrics/insights endpoints per database, and compare rows read per database to find the guilty one. The quota resets at midnight UTC. Report it as the user's decision: fix the other project's inefficient queries (cursor pagination instead of OFFSET) or upgrade the Workers plan.

## Pitfalls
- Clicking by CSS selector can fail on a page whose markup uses different hooks: after two selector retries, click the element reference from a browser snapshot (`@e…`) instead of guessing more selectors.
- When mcp_browser snapshot/click calls fail or repeat with no effect, the browser is stuck: stop retrying, restart it with `mcp_browser.restart_browser`, and redo the navigation path from the start using element references from a fresh snapshot — old `@e…` references are dead after a restart.
- A documentation site can stall the browser (opens and get_text repeating with no result): stop after the second stall and fetch the site's `llms.txt` or `api-reference/openapi.json` with curl into the task workspace instead — machine-readable docs answer faster than page navigation.
- A page that renders black or empty right after a restart or navigation is usually stale cache or an unfinished render: reload once, or wait for a known text marker with `mcp_browser.agent_browser_wait_for_text` (bounded timeout, e.g. 20s), before concluding the page is broken — and if the marker never appears, report the page as not loading instead of looping snapshots.
- An API root answering 401/403 is expected when it requires an API key: report it as normal, never as an outage.
- An API-level success (endpoint answers, session created, status PENDING) does not prove the client flow works: after a purchase-flow change, walk the complete path from the home page — product, order form, submit — and check what the client actually sees, because a bad field sent at creation only surfaces there.
- A reload or redirect can empty the cart and drop the form state: when the page state is lost mid-flow, restart the path from the home page with fresh snapshots instead of retrying clicks on stale element references.
- API routes can be served on a separate `api.<domain>` host while the front domain answers only for pages: probe the host the front actually calls before concluding a route is missing — a working route on the wrong host looks like a dead endpoint.
- A panel status count can be correct while its label misleads: read the SQL behind the filter to see what it actually aggregates (e.g. applications awaiting a decision vs. verification dossiers submitted) before reporting a bug — the fix may be a renamed filter or a separate dossiers view, not a data repair.
- A 500 caught and rethrown logs only the error name, not its cause: add the message to the log line and redeploy before guessing — one extra reproduction beats hours of code reading.
- On a Cloudflare free plan, the D1 daily read limit is shared by the whole account: another project's database can burn the quota and produce 500s in this product — check per-database metrics before blaming this project's code, and stop the log stream and delete the test account when the diagnosis ends.
- Grep for French feature text in a served minified bundle returns 0 hits even when the feature is live: the minifier escapes accented characters (é becomes `\xE9`). Verify the build with the cache-version marker or an ASCII-only identifier instead, or you will falsely conclude the deploy failed.

## Verification
Every checked surface answers with its expected status, `/health` confirms the database, the newest deployed change is grepped in the served assets, and the summary separates incidents from expected behavior. On a previews request, every captured screenshot is attached in chat with a one-line description. On a missing-data report, the conclusion states what production data actually contains, per record, and which layers were verified. On a 500 report, the root cause is reproduced with the exact logged error message, the test account is deleted and the log stream stopped.
---
