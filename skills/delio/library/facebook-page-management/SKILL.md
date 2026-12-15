---
name: facebook-page-management
description: Analyze and set up Facebook pages through the browser.
---
# Facebook Page Management
Analyze an existing Facebook page and create a new one through the connected browser, reading real post timestamps and filling the creation form. Does not copy another brand's name, logo, or content, and does not complete passkey or biometric prompts on the person's behalf.

## When to Use
- Requests to analyze a Facebook page: posting frequency, content mix, bio, audience.
- Requests to create a Facebook page for a new brand or project.
- Requests to check whether a name or page address is free on Facebook.

## Procedure
1. Open the page with `mcp__browser__agent_browser_open`, then run `mcp__browser__agent_browser_wait_for_load` with `state` set to `networkidle`.
2. If Facebook asks for a passkey, biometric, or device confirmation, call `mcp__agents__request_sign_in`, wait for the person to finish in the Browser tab, then reopen the page with `mcp__browser__agent_browser_open`.
3. For analysis, read the profile with `mcp__browser__agent_browser_read`, scroll with `mcp__browser__agent_browser_scroll`, and read again until the posts cover the requested window. Record each post's date and time exactly as shown.
4. Compute frequency from the recorded timestamps over the stated window: count posts, list posting hours, and note the gaps between posts. Report these figures rather than an estimate.
5. To check an address, open `https://www.facebook.com/<name>`. If it resolves to a personal profile, the address is taken; propose variants and check each one the same way.
6. To create a page, open `https://www.facebook.com/pages/creation/`, then run `mcp__browser__agent_browser_snapshot` to get element refs.
7. Fill the page name with `mcp__browser__agent_browser_fill`, set the category with `mcp__browser__agent_browser_click` and `mcp__browser__agent_browser_type`, and fill the bio with `mcp__browser__agent_browser_fill`.
8. Take a new snapshot after every page change or dropdown selection before using an element ref, because refs from an earlier view no longer match.
9. Submit with the Créer une Page button, wait for `networkidle`, and read the result. The setup wizard that follows asks for contact, location, and hours.
10. Fill each setup field only with details the person supplied in this conversation. Ask for anything missing and leave the rest blank.

## Pitfalls
- Build an original name, logo, and content plan for a new page rather than copying another page's identity, because impersonation breaks Facebook's rules.
- Hand passkey and biometric prompts to the person, because only their device can confirm them.
- Take phone numbers, addresses, and contact details only from what the person gave in this conversation, because details recalled from memory may be wrong or private.
- Label AI-generated media as AI-generated in bios and posts, because a bio that calls generated content true stories misleads viewers.
- Derive posting frequency from timestamps read on the page, because an estimate is not a measured frequency.
- Treat a taken facebook.com address as a constraint on the page URL, because the name shown on a page and its web address can differ.

## Verification
Open the new page with `mcp__browser__agent_browser_get_url`, confirm it loads with the chosen display name, then report the setup step shown on screen.