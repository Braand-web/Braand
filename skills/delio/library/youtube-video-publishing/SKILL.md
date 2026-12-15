---
name: youtube-video-publishing
description: Publish videos and thumbnails to a YouTube channel.
---

# YouTube Video Publishing

Prepares YouTube metadata (title, description, tags) and publishes a video with a custom thumbnail to a specific YouTube channel. It uses connected YouTube API tools when available, and falls back to YouTube Studio in the browser when API quotas are exhausted or the target channel is missing from the API connection. It does not edit the video or generate thumbnails.

## When to Use
- 'publie cette vidéo sur ma chaîne YouTube', 'publish this video to YouTube'
- 'donne-moi le titre, les tags et la description, ou publie-la toi-même'
- Any request to upload a finished video and thumbnail or prepare metadata for YouTube.

## Procedure
1. Before uploading, check YouTube Studio for existing drafts of this video: open `https://studio.youtube.com/`, sign in, switch to the target channel, then open Contenus/Content and look for drafts with matching filename or duration. If found, click "Modifier le brouillon" to resume instead of re-uploading.
2. Locate the final video file and custom thumbnail image, confirm the target YouTube channel name and visibility (public, unlisted, or private), and verify that the video is not already published on the target channel to avoid duplicates.
3. Draft concise SEO metadata before uploading: a title under 100 characters, a clear description with relevant links, and comma-separated tags.
4. Check if Composio YouTube tools (`mcp__composio__COMPOSIO_SEARCH_TOOLS` / `mcp__composio__COMPOSIO_MULTI_EXECUTE_TOOL`) are connected to the requested channel and within quota. If the API returns quota exceeded or only lists other channels, switch immediately to YouTube Studio in the browser.
5. In the browser, open `https://studio.youtube.com/` with `mcp__browser__agent_browser_open` and take `mcp__browser__agent_browser_snapshot`. If a Google sign-in screen appears, use `mcp__agents__fill_login` with the vault login or `mcp__agents__request_sign_in` if missing.
6. Verify the active channel in the top-right account menu before uploading. If a different channel is active, open the channel switcher and click the exact target channel, then confirm via snapshot.
7. Click the upload/create button (`Importer des vidéos`), upload the video file with `mcp__browser__agent_browser_upload`, and wait for the details form.
8. Enter the title using `mcp__browser__agent_browser_type` (not `fill`; see Pitfalls): click the field, clear it with select-all and Backspace via `mcp__browser__agent_browser_press`, and enter the title with `mcp__browser__agent_browser_type`, checking that the counter stays within 100 characters. Then fill the description, set the audience option, and upload the custom thumbnail with `mcp__browser__agent_browser_upload`.
9. Advance through the remaining steps to the Visibility tab, choose the requested visibility, and click Publish.
10. Verify the live watch URL (`https://www.youtube.com/watch?v=<id>`) with `mcp__agents__read_public_url` or a browser check.

## Pitfalls
- Google accounts often own multiple YouTube channels, and both Composio and YouTube Studio default to the wrong one. Always verify and switch to the requested channel before uploading, because publishing to the wrong channel puts content on the wrong brand.
- Using `mcp__browser__agent_browser_fill` on YouTube Studio's title box can concatenate new text onto the auto-populated filename or old title. Click the field, clear it with select-all and Backspace via `mcp__browser__agent_browser_press`, and enter the title with `mcp__browser__agent_browser_type`, checking that the counter stays within 100 characters.
- Do not retry Composio YouTube calls after a quota-exceeded error. Switch to YouTube Studio in the browser immediately, because YouTube API daily quotas do not reset mid-task.
- If the browser restarts or drops the Google session mid-upload, YouTube Studio keeps the video as a draft. Reopen `https://studio.youtube.com/`, sign back in and switch to the target channel if needed, then click `Modifier le brouillon` instead of re-uploading the video file.
- The integrated browser frequently loses Google session during upload or navigation. Always check for existing drafts (step 1) before attempting a new upload to avoid duplicate drafts and wasted steps.

## Verification
The published watch URL opens publicly (or under the requested visibility) with the intended title, custom thumbnail, and channel name confirmed.