---
name: check-site-api-availability
description: Check whether a website offers a public API or an assistant integration such as MCP.
---

# Check a Site's API Availability

Determines whether a given website exposes a public API or an official integration route for assistants, and reports what is actually documented. It does not test API keys, quota, or paid tiers, and does not integrate the API — only establishes what exists.

## When to Use

- "est-ce que <site> a une API ?" / "does this site have an API?"
- "can you connect to <service>?" — before promising an integration, verify what the site officially offers.

## Procedure

1. Try the obvious API paths first by direct fetch: `https://<site>/api/` and `https://<site>/docs/`. A 404 on `/api/` is a real signal, not a tool failure — do not retry it.
2. If the fetch or browser open fails or the page is a JS app, use the browser (`mcp_browser.agent_browser_open`) and read the page with `mcp_browser.agent_browser_get_text` on `body` rather than clicking.
3. If the site is an AI product or directory, also check `https://<site>/mcp/` — many now ship an MCP server as their official assistant integration instead of a REST API.
4. If still unclear, search the web for `"<site>" API documentation` and check the site's footer/docs links for a developer section.
5. Report three things: whether a public REST API exists, what the official integration route is (e.g. an MCP server URL), and whether an older API is documented or deprecated. Offer the concrete next step (e.g. inspect what the MCP server exposes).

## Pitfalls

- Do not conclude "no API" from one 404: check `/mcp/` and `/docs/` too — the integration may live at a nonstandard path.
- Prefer guessing direct URLs and reading page text over clicking through the site: click attempts by ref or guessed selector often fail on JS-heavy pages and waste turns.
- Report what is documented today, not what used to exist; if an API is no longer surfaced on the site, say so explicitly rather than citing stale third-party pages.

## Verification

The answer names the checked URLs and states, for each, whether it exists and what it contains — no claim about an API without a page actually read.
