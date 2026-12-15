---
name: react-web-app-prototype
description: Builds and verifies a multi-page React/Vite web app prototype in the task workspace.
---
# React Web App Prototype

Builds a complete multi-page front-end prototype (Vite + React) in the task workspace, generates its demo assets, verifies every page and key flow in the integrated browser, and ships the production build. On request it publishes the built app online to a public URL. For a single animated landing page, see animated-landing-page-build instead.

## When to Use
- "je veux créer un mini saas", "construis l'application", "construis le prototype" — any request for a real multi-page app or product prototype with several screens and flows.
- A follow-up like "avec un beau design" on an app being built: treat it as a required design pass, not a tweak.
- "publie en ligne", "donne moi le lien" on an app built with this skill: publish the production build (step 9).

## Procedure
1. Restate the product understanding in one short paragraph, pick a working name and say it is changeable, then start building without waiting for confirmation.
2. Check the toolchain first (`node --version && npm --version`), then scaffold the app in the task workspace.
3. Read design guides before writing any UI. Fix a palette, a display font, and at most one animated moment; write every screen to that bar. "Beau design" means a deliberate design pass, never default styles.
4. Generate demo assets alongside the code:
   - Image/video generation tools can refuse on all routes (403). Fall back immediately to local assets — SVG posters plus ffmpeg-generated demo scenes — say so, and do not block on the service.
   - After generating any MP4, extract a frame (`check-N.jpg`) and read it before wiring it in; drawtext and other filters can fail silently.
5. Write the app in one pass: a store (state + persistence), pages, components, then the data files. Keep lockable/premium logic in the store so every screen reads the same source of truth.
6. Start the dev server as a background process (`npm run dev`), but first check whether one already listens on the port (curl the status of the Vite default 5173) and reuse it instead of spawning a second.
7. Verify every page in the integrated browser (mcp_browser open/screenshot/get_text) and click through the key flow end to end (e.g. hit the paywall, activate the pass, confirm the grid unlocks). A build with no errors is not verification.
8. After each fix: edit, re-check in the browser, and for regenerated assets bump a version query in the URL (`?v=2`) or the browser serves the stale cached file.
9. To publish online: build production (`npm run build`), copy the project into the shared workspace folder (so other threads can update the same link later), then call `mcp_agents.publish_app` with `{path: "<project>/dist", project: "<slug>", title: "<title>"}`. It returns a public `*.deliobot.fun` URL that stays identical across republications — republish the same path after every fix and the link does not change. Verify the live site in the browser with a screenshot before announcing it. If publish_app fails, try `mcp_agents.publish_page` on `dist`; if that demands account reconnection, deliver locally: attach a screenshot with mcp_agents.attach_file, give the local URL, and tell the user reconnecting the account is the one step only they can do.
10. Answer in the user's language.

## Pitfalls
- French copy is full of apostrophes: write all user-visible strings in double-quoted JS strings (`"l'héritière"`), never single quotes — a file with `l'héritière` in single quotes breaks at import time.
- Navigate by direct URL, not by CSS selectors containing French text: the typographic apostrophe (') in a title breaks the selector match.
- Prefix ffmpeg commands with `MSYS_NO_PATHCONV=1` in Git Bash: MSYS path conversion corrupts filter arguments (drawtext), the filter fails silently, and the MP4 ships with the wrong content. Always verify by reading an extracted frame, never by exit code.
- An SVG poster with the title baked in works as a card but doubles the title when reused as a hero background; keep a separate text-free hero asset.
- Purchase state and the content grids must read the same store: after activating a pass, re-check the locked grid itself, not just the confirmation modal — a grid that ignores the pass is the classic bug.
- Default the paywall to the plan you actually want pushed (the cheaper impulse option), not the first entry in the list.
- Never lay catalog rows out as fixed-width carousel cards: with few items most of the row stays empty on a wide screen. Use a responsive grid (`auto-fit`/`minmax`) so cards stretch to fill the full width at any viewport, seed enough demo entries (6+) for a full top row, and give each section different content instead of repeating the same items.
- Every bash call is a fresh subprocess: use absolute workspace paths in every command instead of relying on `cd`.

## Verification
Every page opens without errors in the integrated browser, the key flow (paywall → pass → unlock) works end to end, screenshots confirm the design on the final build, and the deliverable is stated with its published URL or attachment.
