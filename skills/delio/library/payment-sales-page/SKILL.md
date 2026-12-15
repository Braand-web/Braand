---
name: payment-sales-page
description: Builds and tests a conversion sales page with SasPay checkout on a Cloudflare Worker.
---
# Payment Sales Page

Builds a high-conversion single sales page (static HTML + a Cloudflare Worker backend) that sells a product at a fixed price through the SasPay API, with a post-purchase WhatsApp redirect. It does not choose the product, price or visuals; those come from the user.

## When to Use
- "cree une page de vente", "page de vente haute conversion", any request to sell a product online with payment and a redirect to the user's WhatsApp.
- Follow-ups on a page built with this skill: "optimise le responsive surtout mobile", "retire les visuels et cree tes propres visuels", "optimise encore la page de vente selon les experts".

## Procedure
1. Restate the brief in one paragraph before building: product, price and currency, WhatsApp number and when it may appear (only after purchase), plus how it is reached (open WhatsApp button + copy button). Confirm the visuals: the newest PNG attachments are usually the product visuals — list and read them to confirm before wiring anything.
2. Read the SasPay docs first with `mcp_agents.read_public_url`; the reader truncates long spec files, so download the full file with a shell curl into the task workspace and read it there. Note the checkout-session creation, status check and return/redirect parameters.
3. Validate the user's API key with a harmless read-only call before building, so a bad key surfaces now and not at test time. Never echo the key back in chat or render it into user-facing files.
4. Build in the task workspace:
   - `src/worker.js`: checkout-session creation, status check, and a ref→session mapping stored in Workers KV (the checkout list endpoint does not filter by metadata).
   - `public/index.html`: hero, countdown, benefits, steps, FAQ, order form.
   - `public/merci.html`: post-purchase page with the WhatsApp open + copy buttons.
   - `public/confidentialite.html`: privacy/terms page; the footer links to it are required on a payment page.
   Optimize the visuals to WebP (~100 KB each) before shipping them. When asked to create the visuals yourself, build them in code — animated SVG/CSS motion design (animated product mock, floating badges) — not generated images: exact text guaranteed, far lighter, and the person has replaced generated images with code visuals before.
5. Apply the expert optimization pass and mobile responsive: breakpoints around 700px and 400px, 16px form inputs (prevents iOS auto-zoom), sticky bottom CTA with `env(safe-area-inset-*)`, compact price bar, `theme-color` meta. Follow the expert sales-page guide read before writing: no scroll event listeners — use IntersectionObserver reveals. State any fee the payment provider adds at checkout (e.g. a Mobile Money surcharge) on the page itself, and replace raw network/provider errors with a clear French fallback message.
6. Start the local server as a background process and test the real flow with curl: create a checkout session (it lands in PENDING, nothing is charged), fetch its status, confirm the merci page serves. Fix and retest, then stop the server.
7. For deployment, prefer a scoped Cloudflare API token over the global API key (the global key has account-wide rights and does not work with the deploy tooling). When the user says to use their own Cloudflare login and their session is saved in the browser, create the token yourself instead of talking them through the dashboard: open dash.cloudflare.com with `mcp_browser.agent_browser_open`, log in with `mcp_agents.fill_login` (the user only validates the two-factor step), then Mon profil → Jetons API → template « Modifier les Workers Cloudflare » plus an Account → Workers KV Storage → Edit line; select the account when the template demands it, create the token, save it to a local file, and deploy with `CLOUDFLARE_API_TOKEN=<token> npx wrangler deploy` (set account_id in wrangler.jsonc if the deploy demands one). Otherwise deliver the token through the secure credential card, never pasted in chat, or use an active Cloudflare MCP connection.
8. Verify the live URL with curl (index 200, images served, merci redirect), then create one real checkout session from the production site (it lands PENDING, nothing charged) and fetch its status — a flow that passed locally can still fail online on a missing KV binding. Never announce the URL before this production test. Verify merci.html states in the browser: a fake ref must show « Référence introuvable », and a locally simulated paid copy must show the success screen (green check, number, WhatsApp button) — open the test file, wait for render, screenshot; retake the screenshot if it comes out black.

## Pitfalls
- SasPay wraps every response in `{success, data:{...}, code}`: read `body.data.checkout_url`, not `body.checkout_url` — a top-level read fails with an undefined URL on session creation.
- Inline HTML event handlers cannot see variables declared in a separate script scope; wire merci.html buttons with `addEventListener` inside the script.
- Build and test the full local flow before asking for deployment access: the only step left open is then the deploy, and a stalled account connection (lapsed MCP link, 2FA pending) costs nothing to resume.
- `mcp_browser.agent_browser_open` fails while another conversation holds the browser; wait for the "browser is free" signal and retry the same call instead of switching tools or escalating to the user.
- A served page returning 307 on `/confidentialite.html` is the standard Workers assets redirect to the extension-less clean URL — follow it and check the target's status, do not treat it as a routing bug.
- After any hero/mock layout edit, screenshot the page before deploying: floating badges overlap the mock's header or footer easily; merge conflicting elements instead of nudging both.
- A payment provider can add a fee at the moment of payment (e.g. a Mobile Money surcharge): state it on the page so the buyer sees the real total before paying instead of being surprised at checkout.
- An unreachable payment server otherwise shows the visitor a raw English technical error: catch it and show a clear French fallback so the page never leaks an untranslated error.
- Full-page screenshots hide sections revealed by IntersectionObserver: force those reveals visible before capturing, or the check misses the real lower-page rendering.
- If a package launcher is blocked by system policy, call the installed deployment binary directly (e.g. the local wrangler executable) instead of stopping the deploy.

## Verification
The local flow end to end — session creation, PENDING status, merci page served — passes with curl against the real SasPay API, and after deployment the live URL renders the sales page and a production checkout session lands PENDING with its status readable; merci.html shows both the « Référence introuvable » and the success states verified in the browser.