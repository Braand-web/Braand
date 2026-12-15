---
name: bulk-email-campaign
description: Sends bulk marketing email via broadcast or Gmail BCC.
---
# Bulk Email Campaign

Writes a marketing message and sends it to every address in an exported user list. Use a dedicated email service's marketing broadcast when one is available; Gmail BCC is the fallback only. It does not buy contacts, and the user authorises any service connection.

## When to Use
- « rédige un message en tant que marketeur et envoie un email à tous les utilisateurs », « envoie un email à toute la liste ».
- Any request to email a whole user base or a CSV of addresses, especially when no email service is connected here.
- « dis-leur que le produit est opérationnel » — inciting an existing user list to use a product that is now live.
- « branche mon compte Resend », « connecte mon service d'email », or any request to send a campaign through a named email provider.
- « active le suivi », « combien de personne ont ouvert mon email », "how many people opened the campaign" — enabling open/click tracking or reporting open rates.

## Procedure
1. Locate the address list (CSV exported from the auth/user project) in the task workspace. Count the raw rows, then deduplicate and validate the addresses; report both the raw count and the unique valid count, since they differ.
2. Before assuming an external sender, check whether the app's backend already has an email provider configured (grep the workers/backend for mail, email, resend, sendgrid). If it does, prefer that route.
3. Inventory the connected tools and honor any service the user names. Prefer a dedicated email service (Resend, etc.): open its site in the integrated browser and log in. A saved connection card may be rejected by the provider — if so, ask the user to sign in themselves in the already-open browser tab, then verify the account is really open (send history, domain list) before proceeding.
4. Choose the sending mode from the account's verified domains and plan limits. Check Settings → Domains for a verified domain and set From and Reply-to on it. On a free tier with a low daily transactional cap (e.g. 100/day), a few hundred recipients cannot go as separate transactional sends — use a marketing broadcast, which also supplies unsubscribe handling.
5. Before sending, enable open and click tracking on the sending domain (Resend → Settings → Domains → the domain → Tracking), or the campaign will produce no open/click metrics. Tracking needs a tracking subdomain CNAME record at the DNS provider; if the provider's automatic configuration panel does not load, add the CNAME manually at the DNS host (e.g. Cloudflare) in DNS-only mode, wait for propagation until the provider shows the record and the domain verified, then confirm both click and open tracking are on.
6. Import the CSV into the service's audience: map the email column, run the import, and confirm the contact count matches the unique valid count.
7. Write the message as a marketer in the user's language: a subject line, a short hook, concrete product benefits (e.g. payment links, collections, dashboard), one clear call-to-action to the live URL, and a sign-off. Save the copy to a file in the workspace so it survives while the connection is authorised.
8. Build the broadcast and go through its review screen: check recipient count, sender, content, and unsubscribe link. If the service flags a missing unsubscribe link, add it before sending. After any rich-text edit, confirm only one copy of the message is present.
9. Send (in Resend, drag « Slide to send »), then read the service's metrics: status Sent, delivered, bounced, unsubscribed, complained. For the Gmail fallback instead, send every recipient in a single message with all addresses in BCC so no recipient sees anyone else's address; leave To as the sender or a neutral address, then confirm in the Sent folder.
10. Save the final HTML/copy and the contact list in the workspace and report the real numbers delivered, bounced and complained — not just the confirmation screen.

## Pitfalls
- Prefer a dedicated service broadcast over Gmail BCC when one is connected: BCC gives no unsubscribe handling and a poor sender reputation, so it is only the fallback for when no service exists.
- Check the plan's transactional daily cap before choosing the send mode: a few hundred recipients exceed a free tier's 100/day transactional limit; use a marketing broadcast.
- Put all recipients in BCC in the Gmail fallback: To or CC exposes every address to every recipient and breaches their privacy.
- Deduplicate and validate the CSV before sending: the raw account count is not the number of usable addresses (e.g. 407 accounts yield 406 unique valid addresses).
- A saved/session connection can be rejected by the provider: ask the user to log in manually in the integrated tab rather than assuming access.
- The review step can flag a missing unsubscribe link; add it before sending — broadcasting to a non-opt-in list without one invites complaints and blocks. Verify the editor did not append a second copy of the message when you meant to replace it.
- A list exported from a different application holds people who never opted in to this product's news: state the deliverability/spam caveat explicitly rather than presenting it as a clean opt-in campaign.
- Enable open/click tracking before the broadcast goes out: a campaign sent with tracking off has no open data that can be recovered later, so answer an open-rate question with that fact rather than a guessed figure.
- If the email provider's automatic DNS configuration panel fails to load, add the tracking CNAME manually at the DNS host in DNS-only mode and wait for propagation to verified — a broken automatic setup is not a reason to leave tracking off.
- Write and answer in the user's language.

## Verification
The unique valid address count is reported, the message copy and contact list are saved, the broadcast is confirmed Sent with its delivered/bounced/complaint metrics read back (or, for Gmail, the send is confirmed in Sent with all recipients in BCC), the deliverability caveat has been stated to the user, and when tracking was requested the sending domain is verified with click and open tracking enabled (with the note that campaigns sent before activation have no open data).
