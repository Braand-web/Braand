---
name: youtube-channel-management
description: Manage connected YouTube channels and inspect channel or Studio data.
---
# YouTube Channel Management

Use this skill to inspect connected YouTube channels, read public channel metrics, and open YouTube Studio when browser authentication is available. It does not bypass Google sign-in or assume that an account connection grants an active browser session. It does not confirm that email addresses or passwords are available unless the approved login flow explicitly exposes that state.

## When to Use

Use when the person asks to:

- list or verify connected YouTube channels;
- inspect subscribers, videos, or public channel information;
- open or use YouTube Studio;
- perform an authorized action on a specific channel.

## Procedure

1. Identify the requested channel and confirm which connected account or channel is the target.
2. For public channel information, open the channel URL with `agent_browser_open`, then open its `/about` page when appropriate and use `agent_browser_eval` with `document.body.innerText` to read the displayed information.
3. Report only the values actually visible in the page, and distinguish displayed subscriber counts from exact totals when YouTube abbreviates them.
4. For YouTube Studio, open `https://studio.youtube.com/` with `agent_browser_open`.
5. If Studio redirects to Google sign-in, use `request_sign_in` for `studio.youtube.com` and explain that the person must complete authentication in the browser.
6. After the person confirms that sign-in is complete, retry opening Studio and check the current URL with `agent_browser_get_url` if needed.
7. If authentication still fails, report that the browser session is not authenticated and ask the person to sign in; do not claim Studio access based only on a connected YouTube account.

## Pitfalls

- Treat a connected YouTube account and an authenticated YouTube Studio browser session as separate states, because Studio may require a fresh Google sign-in.
- Do not claim that stored email or password credentials are visible, available, or sufficient; use only the browser's approved login flow and request interactive sign-in when needed.
- Do not fill or expose credentials unless the browser's approved login flow explicitly provides them; request interactive sign-in instead.
- Do not say that Studio is open until the browser reaches Studio successfully after authentication.
- Keep channel identity explicit when multiple channels are connected, because the default account may not be the requested channel.

## Verification

Verify the result by reading the relevant page with `agent_browser_eval` or confirming the destination with `agent_browser_get_url`; for Studio, the URL must remain on the Studio site after sign-in.
