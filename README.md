# Gigmate

A responsive music and live-event discovery app.

**Start with [START-HERE.md](START-HERE.md).** It walks a beginner through setup and launch.

## Project contents

- index.html, styles.css, app.js: website, gig discovery, community, profiles, event hosting and invitations.
- supabase-config.js: public Supabase project URL and publishable browser key.
- supabase/migrations/: database tables, Row Level Security, invite-code RPCs and the shared public-feed cache.
- supabase/functions/search-open-events/index.ts: AllEvents city search plus the Tickets.dev global fallback, with shared caching.
- supabase/functions/search-nearby-specials/index.ts: retired Overpass compatibility endpoint; the frontend no longer calls it.
- .github/workflows/deploy-pages.yml: GitHub Pages deployment and automated checks.
- scripts/check-event-sources.ts: live API sandbox and frontend regression checks.
- manifest.webmanifest, service-worker.js, icon.svg: installable web app shell.
- DATA-SOURCES.md: active event provider, setup and coverage details.
- privacy.html, terms.html: starter legal pages. Complete operator/contact details and review them before public launch.

## Features

- Event discovery from AllEvents city listings and the Tickets.dev global catalogue fallback.
- Search by artist, event, venue or city, with local date, city/country and genre filtering.
- A private Supabase cache shares event pages between visitors (AllEvents city pages for 8 hours; Tickets.dev query pages for 12 hours).
- Free Tickets.dev catalogue reads. No paid captures are used by Gigmate's event search.
- Public Gigmate community event search.
- Supabase email/password account signup and login.
- Editable profile.
- Create, edit and delete event listings.
- Public, private and invite-only visibility.
- Password-protected invite-only events; hosts see and share the password separately from the invitation link.
- Food and drink specials imported from Happy Hour Almanac's official-source feed. Gigmate displays the venue, suburb, actual offer, price, schedule, source-check date and official source link inside the app.
- Responsive desktop/mobile design and PWA app shell.

## Event search providers and setup

Gigmate uses two server-side event sources:

- **Tickets.dev** is the worldwide fallback for global/Anywhere searches. Its free account has a daily event-record read allowance; when that allowance is exhausted, uncached global searches cannot be completed until reset.
- **AllEvents** is the city-specific search provider. For a selected city, it can search music events by date and artist/keyword and is not dependent on Tickets.dev's daily catalogue allowance. It is the preferred provider when its key is configured.

To activate the city-specific provider:

1. Create an AllEvents developer account at https://developer.allevents.in/.
2. Generate the free trial API key. The trial advertises 100 credits and does not require a credit card.
3. In the Supabase dashboard for the Gigmate project, open **Edge Functions → Secrets**.
4. Add a secret named `ALL_EVENTS_API_KEY` and paste the key as its value.
5. Save the secret. The deployed `search-open-events` function reads it server-side.

The key must stay in Supabase. Never put it in `app.js`, `index.html`, or `supabase-config.js`, and do not paste it into GitHub. The AllEvents free trial includes city suggestion and city event listings; its global cross-city Events Search endpoint is a paid-plan feature. Do not assume worldwide Anywhere searches are covered by the free trial.

Tickets.dev remains configured as a separate fallback and its key is stored as `TICKETS_DEV_API_KEY`. Neither provider returns guaranteed coverage of every independent pub gig or unlisted show.

## Shared caching and costs

The Edge Function queries a global search phrase such as an artist name or city and stores rolling-year query pages in gigmate_public_feed_cache for 12 hours. Date filters are applied locally, so visitors choosing different dates reuse the same shared raw page.

A normal browse loads one page of up to 100 events. A genre search scans up to 20 pages (2,000 events) for the selected date range and city before applying the genre matcher, so it does not decide that a city has no Rock events just because page 1 did not contain them. Results are still limited to events that Tickets.dev actually indexes.

The event search does not call Ticketmaster directly, and does not require OpenWeb Ninja, Musick, Commusic, Headliner or a Melbourne-only API key. It uses one Tickets.dev key for the unified catalogue. No ticket capture, live price lookup or paid capture endpoint is used. The free account tested for Gigmate returned a daily catalogue read allowance of 2,500 event records; check `/v1/usage` for the account's current allowance and remaining records. The allowance resets at 00:00 UTC. Shared cache entries continue to work after the daily limit is reached.

The cache table is private to Edge Functions: Row Level Security is enabled and direct access is revoked from browser roles.

## Food and drink specials

The Community page calls the `search-nearby-specials` Supabase function, which reads Happy Hour Almanac's machine-readable venue/offer feed. Gigmate displays actual current official-source offers inside the page: venue name, suburb, address, deal, price, serving, schedule, conditions, source-check date and an official source link. It does not create Google/Maps search cards or invent a promotion.

The current Australian city index includes Melbourne, Sydney, Brisbane, Perth, Adelaide and Gold Coast. Users can enter a supported metro city or a mapped suburb; for a suburb not mapped by the source, enter the nearest indexed city. Results are cached in Supabase for six hours and paginated.

## Member-created events

Members can create public, invite-only or private events.

- Public events appear in public search and Community.
- Invite-only events are not listed in public search or Community. The host generates a password and shares it separately from the invitation link.
- Guests must sign in and enter the password before event details can be read.
- Exact private addresses are stored separately and protected by Row Level Security.

## Before launch

1. Apply the SQL migrations in supabase/migrations/ (the private feed-cache migration is already applied to the connected live project).
2. Save the free TICKETS_DEV_API_KEY in Supabase Edge Function secrets.
3. Confirm Supabase auth redirect URLs.
4. Enable GitHub Pages with Source set to GitHub Actions.
5. Check the latest GitHub Actions run for JavaScript, TypeScript, sandbox response-contract and frontend regression tests.
6. Test signup, public search, public community events and private invitation access.

## Security reminder

The Supabase publishable key is intended to be public when Row Level Security is enabled. Never add a Supabase secret/service-role key or the Tickets.dev API key to website files or GitHub.