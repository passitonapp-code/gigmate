# Gigmate

A responsive music and live-event discovery app.

**Start with [START-HERE.md](START-HERE.md).** It walks a beginner through every step to make the website live.

## Project contents

- `index.html`, `styles.css`, `app.js`: website, gig discovery, community, profiles, event hosting and invitation UI.
- `supabase-config.js`: public Supabase project URL and publishable browser key.
- `supabase/migrations/`: database tables, Row Level Security, invite-code RPCs and the shared public-feed cache.
- `supabase/functions/search-open-events/index.ts`: no-key public event search with persistent shared feed caching.
- `supabase/functions/search-nearby-specials/index.ts`: compatibility response for the retired Overpass lookup; the website now uses direct local search links.
- `.github/workflows/deploy-pages.yml`: GitHub Pages deploy workflow and live smoke checks.
- `manifest.webmanifest`, `service-worker.js`, `icon.svg`: installable web app shell.
- `DATA-SOURCES.md`: event source coverage and attribution.
- `privacy.html`, `terms.html`: starter legal pages. Complete operator/contact details and review them before public launch.

## Features

- Gig search using free public feeds: Commusic Center, Headliner regional feeds, One Ticket, Brisbane City Council, Live Music Locator (Victoria), and Classical Concert Map for selected classical searches.
- Search results are filtered by city, country, artist, genre and date.
- Provider responses are stored in a private Supabase shared cache so repeat searches reuse collected feed data rather than calling every provider for every filter change.
- Public Gigmate community event search.
- Supabase email/password account signup and login.
- Editable profile.
- Create, edit and delete event listings.
- Public, private and invite-only visibility.
- Random, expiring invitation codes for invite-only events.
- Separate private event-address table with database Row Level Security.
- Food and drink discovery with suburb/city search, map search links and Australian specials directories. Gigmate does not invent offers or label unverified promotions as confirmed.
- Mobile-responsive design and PWA app shell.

## Event data and cost

Gigmate's default event search does not require OpenWeb Ninja, Musick, Ticketmaster or another paid event API key. It uses the connected public feeds listed in [DATA-SOURCES.md](DATA-SOURCES.md).

The Edge Function caches raw provider datasets in `gigmate_public_feed_cache`:
- Commusic Center: 6 hours.
- Headliner regional feeds: 2 hours.
- One Ticket: 1 hour.
- Brisbane Council music data: 24 hours.
- Live Music Locator weekly windows: 12 hours.

The cache is shared between visitors and search filters. A visitor changing the artist or genre does not create a new upstream fetch while the cached city feed is fresh. Different regions may still require their own first fetch, and coverage remains dependent on what each public source publishes.

The cache table is created by `supabase/migrations/002_gigmate_public_feed_cache.sql`. Its rows are private to the Edge Function; browser users cannot read or modify the cache table directly.

## Before launch

1. Run the SQL migrations in your Supabase SQL Editor (the existing live project already has the feed-cache migration).
2. Deploy the `search-open-events` Edge Function.
3. Configure Supabase auth redirect URLs.
4. Enable GitHub Pages with Source set to GitHub Actions.
5. Check the GitHub Actions workflow for JavaScript, TypeScript and live-feed smoke-test results.
6. Test signup, public search and private invitation access.

## Security reminder

The Supabase publishable key is intended to be public and safe to use in a browser with Row Level Security enabled. Never add a Supabase secret/service-role key to the website files or GitHub.
