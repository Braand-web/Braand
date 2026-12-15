---
name: animated-landing-page-build
description: Builds an animated landing page, previews it in chat and opens it as a site in Chrome.
---
# Animated Landing Page Build

Creates a single-page animated site as JSX shown in the chat via mcp_agents.show_html, and on request turns it into real HTML/JS files opened in Chrome, keeping the chat preview and the external site in sync. It does not deploy online or publish anything.

## When to Use
- "cree moi une jolie landing page", "page animée", or any website/landing request without a named subject: default to the user's own brand and say so in one line, inviting correction.
- "ouvre le site en externe", "ouvre dans chrome", "mets-le en vrai site".
- "cree un telephone virtuel pour me montrer le site sur mobile", "montre-moi le site sur mobile" — show an existing site in a phone frame in the chat.
- "arrange le header sur mobile", "met le menu dans le coin" — mobile header/header-layout fixes on a landing page.

## Procedure
1. State the chosen subject in one line, then read design guides before writing anything.
2. Write the page as JSX and display it with mcp_agents.show_html; a compile-clean render is the check before showing it to the user.
3. On "ouvre le site en externe": check node, npm and Chrome (`node --version; npm --version; where chrome`), scaffold the real site in the task workspace (index.html + bundled JS), build with the project's npm build, then launch Chrome on the built file.
4. Verify visually with mcp_computer.get_desktop_state; never trust the build alone.
5. On any later edit: update the source, rebuild, re-verify on screen, then re-send the page with mcp_agents.show_html so the chat preview matches the Chrome site.
6. For avatars or photos: try mcp_agents.generate_image; if it fails, draw inline SVG vector portraits (distinct features, realistic skin tones, brand-colored rings) instead of leaving empty or broken placeholders, and offer to swap in real user photos later.
7. On a "virtual phone / show me on mobile" request, render the real page inside a phone frame at mobile width (e.g. 390 px) in the chat: the chat HTML preview has no network access, so embed the actual page content inline instead of pointing an iframe at the live URL. Include a tab for the post-purchase/confirmation screen and a link to the real site, and make the card self-contained with a dark background so its title stays readable whatever the surrounding chat theme.
8. On a mobile header fix, give mobile its own layout instead of reusing the desktop grid: a full-width mobile bar with the hamburger in the top corner and a large tap zone, the menu opening as a full-width drawer with the icon switching to a X (and closable with Échap). Verify at 390 px in the browser with eval and screenshots before and after the change.
9. Answer in the user's language.

## Pitfalls
- In French text, put non-breaking spaces inside formatted numbers ("10 000 FCFA"): a normal space lets the number break across lines at the container edge. Fix every number, rebuild, re-check on screen.
- A change applied only to files leaves the chat preview stale: re-send via mcp_agents.show_html after every external-site edit.
- When image generation fails, do not block or leave broken image links; ship a styled vector fallback in the same edit.
- The chat HTML preview has no network access: an iframe pointing at the live URL renders empty — embed the page content inline in the phone frame instead.
- A light chat background makes a dark preview card's title unreadable: give the card its own dark background rather than relying on the theme around it.
- Leaving a header button inside the desktop grid on mobile renders it cramped and mispositioned: treat the mobile header as its own full-width bar with the hamburger in the top corner, and confirm the result at 390 px in the browser rather than trusting the desktop screenshot.

## Verification
mcp_computer.get_desktop_state shows the updated page rendering fully in Chrome (nav, sections, buttons or avatars), the chat preview shows the same version, and any virtual-phone preview shows the page at mobile width with readable text and working tabs.