# Website metrics: what we measure and how to use it

Goal: show, with real numbers, that the 360° tours bring results (more time on the site, more enquiries, better buyers). Everything here is anonymous.

## What is measured, and what is not

Measured, per visit:

- Which pages were viewed (page address only, never the part after `?`).
- How long the tab was visible ("engaged time").
- Which 360° apartment and which rooms were opened.
- Clicks on contact, phone, WhatsApp, email and PDF links.
- Enquiry forms sent from /kontakt.
- Country (from Cloudflare, two letters like DE, CH, XK) and mobile or desktop.
- The website the visitor came from (for example google.com), first page of the visit only.

Not measured, never stored: IP addresses, browser/user-agent strings, names, emails, phone numbers, anything typed in the form.

Privacy rules:

- No cookies for visitors, and nothing is written to the visitor's device. The random visit id lives only in the browser tab's memory and disappears when the tab closes.
- A staff cookie (`etna_staff`) is set only in a browser where someone logged in to `/admin/metrics`. It tells the server to ignore that browser, so our own browsing does not inflate the numbers. Visitors never get it.
- Cloudflare Web Analytics runs as well. It gives real-visitor page-speed numbers (see the Cloudflare dashboard, Web Analytics). That is separate from this dashboard.

## Open the dashboard

Go to `https://etnagroup-ks.com/admin/metrics`. Browser asks for a login: type any username and the admin password. Page is not indexed by search engines. Use "Download CSV" for the numbers in a spreadsheet.

## What the numbers mean

- Months are UTC calendar months.
- Page views: every page opened. Tour views: pages under /360.
- Session (visit): one browser tab from first page to closing it. A new tab or phone-to-laptop switch is a new session.
- Engaged time: seconds the tab was visible, capped at 30 minutes per page. Only pages with a measured time are averaged (shown next to the number).
- Rooms per tour session: different rooms opened, per visit that viewed a tour.
- "After viewing a tour": the same visit opened a 360° tour before the click or enquiry. Otherwise "no tour".
- Enquiry rate: enquiries divided by sessions, once for visits that viewed a tour and once for the others. This is the key number for a case study. Under about 30 sessions it is only indicative.
- Top apartments and rooms: which layouts and rooms people look at most (useful for sales and for what to photograph next).

Limits to remember:

- Ad blockers and some privacy browsers block the tracker, so every number is a minimum.
- Someone who views a tour on Monday and sends the form on Friday, in a different tab, counts as "no tour". The tour effect is therefore understated, never overstated.
- A visit with no recorded activity shows in the enquiry email as "not recorded".

## Using the numbers in a case study

Template sentence (fill in from the dashboard; never use numbers that are not in it): "In [month], [rate]% of visits that opened a 360° tour became enquiries ([enquiries] of [tour sessions]), against [rate]% of visits without one ([enquiries] of [other sessions]). Time on tour pages averaged [m:ss], against [m:ss] on apartment listings." Always state the month and the counts, and say the figures are minimums.

## Monthly routine (5 minutes)

1. Open `/admin/metrics`, check the new month, click "Download CSV (all months)". Save it in a folder with the date.
2. Fill `docs/metrics/sales-log-template.csv`, one row per reservation or sale. Allowed values:
   - `reserved_or_sold`: `reserved` or `sold`
   - `viewed_tour_before`: `yes`, `no` or `unknown`
   - `visited_in_person_before_reserving`: `yes` or `no`
   - `buyer_location`: `Kosovo` or the country name
3. Ask happy buyers for a quote and keep it in `docs/metrics/testimonials.md` (with permission).
4. Put website numbers next to sales numbers; mention both in the case study.

## For developers

- Tables: `pageviews` and `events` in D1 database `etna-metrics` (binding `METRICS_DB`). Schema: `client/migrations-metrics/0001_metrics.sql`.
- Files: `client/functions/api/track.ts` (receives events), `client/functions/utils/metrics.ts` (shared helpers, tour and room labels), `client/functions/admin/_middleware.ts` (Basic Auth, staff cookie), `client/functions/admin/metrics.ts` (dashboard and CSV), `client/functions/api/contact.ts` (adds the activity block to enquiry emails and records the enquiry). The browser tracker is in `client/src/metrics`.
- The tracker sends events with `sendBeacon` to `POST /api/track`; the server always answers 204. Bots, wrong origins, staff cookie, oversized or invalid events are dropped silently.
- Admin password: `cd client`, then `npx wrangler pages secret put ADMIN_PASSWORD --project-name etnagroup-ks-com` (use the same command to change it). Without it the admin area answers 503.
- Remote setup (once): `npx wrangler d1 create etna-metrics`, put the real id in `client/wrangler.toml`, `npx wrangler d1 migrations apply etna-metrics --remote`.
- Run locally: set `CLOUDFLARE_ACCOUNT_ID` if you have several accounts, create `client/.dev.vars` (gitignored) with `ADMIN_PASSWORD=local-test-password` and `EMAIL_DRY_RUN=1` (emails are only printed to the log), then:
  ```
  cd client
  npx wrangler d1 migrations apply etna-metrics --local
  npx wrangler d1 execute etna-metrics --local --file scripts/metrics-test-seed.sql
  npx wrangler pages dev --port 8788
  ```
  Open `http://localhost:8788/admin/metrics?month=2026-11`. Expected numbers are written at the top of `client/scripts/metrics-test-seed.sql`. The seed is local test data only; never load it with `--remote`.
