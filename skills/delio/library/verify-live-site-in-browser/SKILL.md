---
name: verify-live-site-in-browser
description: Verifies a deployed site's pages and flows in the live browser.
---

# Verify a Live Site in the Browser

Walks a deployed site's pages and end-to-end flows (product page, checkout, account) in the shared browser tool, and separates real site bugs from browser-tool glitches before touching code. It does not change code on its own.

## When to Use

- 'vérifie que les clients peuvent acheter', 'teste le site', or any request to confirm a deployed page or flow actually works
- After a deploy, before declaring a feature done

## Procedure

1. Open each page with `agent_browser_open`, then wait (`agent_browser_wait_for_load` and/or `agent_browser_wait_ms`) before reading anything. Reading too early produces black screens and empty trees that look like crashes.
2. Read page content with `agent_browser_get_text`; use the accessibility snapshot only as a secondary source. Confirm the URL with `agent_browser_get_url` after each navigation.
3. If the snapshot's accessibility tree is empty but `get_text` shows the content is there, drive the page with CSS selectors instead: click via `agent_browser_click` on a selector or `agent_browser_eval`, and read via `get_text`. This is a reading-tool limit, not a site bug.
4. If the browser drops the page or restarts between tool calls, run the whole journey in a single program (one script: open, wait, act, read per step) instead of separate calls. Losing state across calls is a tool-session issue, not a route bug.
5. If navigation keeps failing, call `mcp_browser.restart_browser` once, reopen, and redo the journey with an immediate read after every step.
6. If a page really does fail to render while others work, read its source (the page component and its hooks/data fetches) and test its exact queries directly against the database or API with timed calls. Then report whether the fault is in the page, its data, or an upstream API.
7. When the flow creates data (order, session, account), confirm the result in the database or by calling the backing function directly, since the browser may drop the final redirect.
8. Report what was verified page by page (rendered content, actions taken, data effects), not a blanket 'it works'.

## Pitfalls

- A black or empty page right after a navigation is usually a failed bundle load or a tool glitch: reload and re-read before diagnosing a crash. Why: the same page renders fine on the next open, and a false crash report sends the work into pointless debugging.
- A black screenshot can be a stale capture surface, not a black page: before instrumenting the code or hunting a crash, check the DOM (element visibility via `agent_browser_eval`, text via `get_text`), then take a fresh screenshot — and if the suspicion persists, `mcp_browser.restart_browser`, reopen, and look again. Why: a healthy product page was declared blank and whole sessions were spent debugging rendering, error boundaries and query code that was never at fault.
- Never conclude 'the site is broken' from a single browser-tool failure mode: an empty accessibility tree with visible text, a lost page between calls, or a stale screenshot are tool limits. Why: whole diagnosis rounds were spent on a healthy site.
- Browser state (open page, eval context) does not survive across tool calls, and the eval surface can detach from the navigation surface: run each diagnostic as one open + eval sequence right after opening, and re-open the page before every probe. Why: separate calls read a detached or `about:blank` page and the readings contradict each other.
- After a deploy, restart the shared browser once before the audit pass. Why: a stale surface keeps serving the old bundle and old DOM, so fresh fixes read as absent.
- If the browser tool reports being busy with another conversation, do not block on it: continue the code-side analysis, then retry. Why: the browser is shared, and the wait is outside your control.
- A form submit that vanishes with the page is not evidence of failure: check the database or call the backing function directly. Why: the click may have landed even though the browser lost the response.

## Verification

- The full journey (open, act, read) completes with the expected URL and content, and any data it creates is confirmed in the database or by calling the backing function.
