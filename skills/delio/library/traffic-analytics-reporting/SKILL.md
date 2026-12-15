---
name: traffic-analytics-reporting
description: Reports site and video traffic from Cloudflare and YouTube.
---
# Traffic Analytics Reporting

Pulls traffic figures over a requested period from every available source — site analytics (Cloudflare), video analytics (each connected YouTube channel) and the product's own public stats — and reports them with the real coverage window and caveats. It does not invent data for periods a source does not retain, and it does not claim access to analytics that are not connected here.

## When to Use
- « dis moi combien de traffic jai eu durant ces 6 mois », « combien de visites », "how much traffic did I get".
- Any request for visits, views, page views or requests over a date range, especially when several sources or channels are connected.
- Follow-ups reconciling product activity with site and video traffic.

## Procedure
1. Restate the requested period with explicit start and end dates, then inventory every source that could hold traffic: site analytics in the integrated browser (Cloudflare dashboard), video analytics for each connected YouTube channel, and the product's public stats endpoint.
2. For the site, open the analytics dashboard and try the requested range. The Cloudflare dashboard retains only about 30 days of traffic; when the range is longer, fetch the series through the account-level analytics API instead of reporting the 30-day window as the whole period.
3. Record the actual coverage start — site traffic data begins at the zone's creation date, not at the requested start date. Report the number of days actually covered alongside the totals.
4. Distinguish requests from page views: requests include automated traffic, page views are the closer proxy for human visits. Report both and label which approximates visits.
5. For YouTube, query analytics for every connected channel over the same period and total them. Verify which channel belongs to which account before attributing figures; do not guess from names.
6. Read the product's public stats for lifetime context (merchants, transactions, volume), and state explicitly when it offers no breakdown over the requested period rather than presenting lifetime totals as period traffic.
7. Present a compact table with the period, per-source figures and a total, then the coverage caveat, the bot-traffic caveat and any source that could not be re-verified. Answer in the user's language.

## Pitfalls
- The Cloudflare dashboard keeps only about 30 days: fetch longer ranges through the account API, never present the 30-day window as the full period.
- Site data starts at zone creation: a six-month request can cover far fewer days — state the real coverage window and day count instead of implying full coverage.
- Requests include bot traffic: page views are the better human-visit proxy; label the two rather than quoting one as "visits".
- Several YouTube channels may be connected: verify ownership before attributing views. If the API answers quotaExceeded, do not retry — rely on the previously established channel association and say it could not be re-verified.
- The product's public stats are lifetime totals: do not present them as traffic for the requested period when no period breakdown exists.
- When the user narrows the question to a single product, report only that product's figures and drop the other sources (other projects, YouTube channels, the user's other apps) instead of presenting a multi-source table they have to filter themselves.

## Verification
The report gives explicit start/end dates, the real coverage window per source, per-source figures plus a total, and names every caveat (retention, bots, unverified channel).