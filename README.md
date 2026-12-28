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

- MALRO public cultural-event database search.
- Live Music Locator public gig API search.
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

Free event feeds are not complete worldwide tour databases. Results only include events provided by MALRO, Live Music Locator and Gigmate users. No JamBase or Ticketmaster dependency is included.

## Security reminder

The Supabase publishable key is intended to be public and safe to use in a browser with Row Level Security enabled. Never add a Supabase secret/service-role key to the website files.
