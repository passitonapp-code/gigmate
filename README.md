# Gigmate

A responsive music and live-event discovery app.

**Start with [START-HERE.md](START-HERE.md).** It walks a beginner through every step to make the website live.

## Project contents

- `index.html`, `styles.css`, `app.js`: website, discovery UI, auth, profiles, event hosting and invitation UI.
- `supabase-config.js`: public Supabase project URL and publishable browser key.
- `supabase/migrations/001_gigmate.sql`: database tables, Row Level Security and invite-code RPCs.
- `supabase/functions/search-open-events/index.ts`: free event provider search.
- `.github/workflows/deploy-pages.yml`: GitHub Pages deploy workflow.
- `manifest.webmanifest`, `service-worker.js`, `icon.svg`: installable web app shell.
- `DATA-SOURCES.md`: event source coverage and attribution.
- `privacy.html`, `terms.html`: starter legal pages. Complete operator/contact details and review them before public launch.

## Features in this foundation

- Search across currently connected public event feeds, including One Ticket, selected Headliner city feeds, Brisbane-only council data, Classical Concert Map, and the Victorian Live Music Locator.
- Optional OpenWeb Ninja Google Events search (requires a separate API key; 10 results per query and country coverage varies).
- Optional Musick Australia gig search (requires a RapidAPI key; 11,000+ upcoming Australian gigs; refreshed nightly).
- Public Gigmate community event search.
- Supabase email/password account signup and login.
- Editable profile.
- Create, edit and delete event listings.
- Public, private and invite-only visibility.
- Random, expiring invitation codes for invite-only events.
- Separate private event-address table with database Row Level Security.
- Mobile-responsive design and PWA app shell.

## Before it works

The files in GitHub are source code. To run it online you still need to:
1. Run the SQL migration in your Supabase SQL Editor.
2. Deploy the `search-open-events` Edge Function in Supabase.
3. Configure Supabase auth redirect URLs.
4. Enable GitHub Pages with Source set to GitHub Actions.
5. Test signup, search and private invitation access.

See the full guide for exact steps.

## Event data caveat

Gigmate is not a complete worldwide tour database. Its no-key feeds are regional or limited. OpenWeb Ninja is an optional extra source with a 10-card-per-query Google Events limit, variable country coverage, and a separate API key. Musick adds Australian gig coverage but requires a RapidAPI key. Ticketmaster is not enabled or required.

## Security reminder

The Supabase publishable key is intended to be public and safe to use in a browser with Row Level Security enabled. Never add a Supabase secret/service-role key to the website files.
