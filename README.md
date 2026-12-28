# Gigmate

A responsive music and live-event discovery app.

**Start with [START-HERE.md](START-HERE.md).** It explains the live project and beginner setup.

## Project contents

- index.html, styles.css, app.js: website, gig discovery, community, profiles, event hosting and invitations.
- supabase-config.js: public Supabase project URL and browser-safe publishable key.
- supabase/migrations/: database schemas and search indexes.
- supabase/functions/search-open-events/index.ts: searches the central Gigmate event catalogue first, then uses the temporary legacy provider fallback until the initial batch import is complete.
- supabase/functions/ingest-event-catalogue/index.ts: private, server-side AllEvents batch importer.
- supabase/functions/search-nearby-specials/index.ts: source-verified food and drink offers.
- EVENT-CATALOGUE-SETUP.md: Enterprise feed requirements, secrets and scheduled sync setup.
- DATA-SOURCES.md: provider status, event coverage and licensing notes.
- .github/workflows/deploy-pages.yml: GitHub Pages deployment and automated checks.
- scripts/check-event-sources.ts: source probes and frontend regression checks.
- privacy.html, terms.html: starter legal pages; complete operator/contact details before public launch.

## Features

- Global event search by artist, event, venue, city, genre and date.
- Central provider-neutral catalogue with full-text/trigram indexes and cross-provider duplicate grouping.
- Scheduled batch ingestion and cursor-based updates; one shared catalogue for all visitors.
- Public Gigmate community event search.
- Email/password accounts and editable profiles.
- Create, edit and delete public, private and invite-only events.
- Password-style invite-only access; private addresses are kept separate behind Row Level Security.
- Food and drink specials with actual offers, prices, schedules and official source links.
- Responsive desktop/mobile layout and installable PWA shell.

## Event data status

The central database/search layer and the private AllEvents batch-import function are deployed. **The catalogue is not populated yet.** AllEvents' Events in Batch API is Enterprise-only and is not part of the free trial. Gigmate does not yet have an AllEvents Enterprise key or a worldwide coverage/data-display agreement.

Until that is arranged and the initial full sync completes, Discover retains its previous Tickets.dev / city-search fallback. The previously tested Tickets.dev free account had a 2,500 event-record daily allowance; it is not the final one-million-user solution.

Read [EVENT-CATALOGUE-SETUP.md](EVENT-CATALOGUE-SETUP.md) before buying a provider plan. Confirm worldwide coverage, batch access, storage/public-display rights, rates and costs in writing.

## One million users and coverage

Central ingestion separates provider API usage from visitor searches, which is the right architecture for scaling. It does not mean the current Supabase project has been load-tested or is guaranteed to handle one million concurrent users. That requires capacity planning and load testing. Multiple licensed sources can be added to improve coverage, but there is no API that can promise every pub gig or independent local show. Venue/organizer feeds and public community submissions are needed for the long tail.

## Food and drink specials

The Community specials search uses the Happy Hour Almanac feed and displays actual current official-source offers. It does not invent promotions or substitute generic search links for missing data.

## Before public launch

1. Confirm Supabase authentication redirect URLs.
2. Confirm GitHub Pages uses GitHub Actions.
3. Complete operator/contact information and review privacy and terms pages.
4. Obtain the necessary commercial rights for each event provider.
5. Complete the AllEvents initial batch import and verify coverage in multiple countries/cities.
6. Run realistic database and edge-function load tests before marketing any one-million-user capacity.
