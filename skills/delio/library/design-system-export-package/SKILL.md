---
name: design-system-export-package
description: Exports a project's design system into a portable package.
---
# Design System Export Package

Extracts an existing project's design system (tokens, fonts, components) into a standalone CSS package another SaaS can adopt as-is. It honors stated exclusions (e.g. drop the dark theme) and does not modify the source project. It complements design-system-clone-reskin, which applies a design system onto an app; this one packages one out.

## When to Use
- "donne moi tout le design systeme de X pour implementer dans un autre saas" — any request to hand over a brand's design system as a portable package.
- The same request with an exclusion: "ne prends pas en compte le theme sombre", "only the light theme".

## Procedure
1. Locate the source theme files in the project (e.g. `relayit-theme.css`, `ui.css`) and read them fully: inventory the `:root` tokens, `@font-face` declarations, component classes and the landing/marketing sections before writing anything.
2. Apply the user's stated exclusions up front: merge the requested theme into a single `:root` block and drop the others entirely — no `data-theme` variants, no `prefers-color-scheme` media queries.
3. Build the package folder: `<brand>-design-system.css` (tokens, all `@font-face`, base typography, every component class, landing sections), a `fonts/` folder with the woff2 files, and a `README.md` documenting the visual world, the token tables and the usage rules.
4. Verify before delivery: `grep -ci "data-theme\|prefers-color-scheme"` on the packaged CSS must return 0, and the font files listed in the `@font-face` rules must all be present in `fonts/`.
5. Deliver: `mcp_agents.attach_file` cannot attach a directory — zip the folder first (`powershell -Command "Compress-Archive -Path <folder>\* -DestinationPath <folder>.zip"`), attach the zip, and also state the folder's full path in the reply.

## Pitfalls
- Do not embed literal colors outside the `:root` token block: every value must route through a token so changing `--brand` reskins the whole system in the adopting SaaS.
- Note in the README any font referenced but not embedded (license or file not available) instead of silently omitting it — the adopting team otherwise ships broken text.
- Keep brand usage rules in the README (which colors may never be a primary button, which typeface is reserved for which context): tokens alone do not carry the taste.
- An `attach_file` call on a folder path fails; the failure is not a tool outage — zip first, attach the zip.

## Verification
The packaged CSS greps 0 for the excluded theme selectors, every `@font-face` file is present in `fonts/`, and the zip is attached to the chat with the folder path stated.