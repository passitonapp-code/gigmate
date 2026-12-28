# Gigmate

A responsive music and live-event discovery app.

Start with START-HERE.md for the beginner guide.

## Project contents

- index.html, styles.css, app.js: website, gig discovery, community, profiles, event hosting and invitations.
- supabase-config.js: browser-safe Supabase URL and publishable key.
- supabase/migrations/: database schemas, central event catalogue, indexes and provider sync state.
- supabase/functions/search-open-events/index.ts: searches the central Gigmate catalogue first, then uses the temporary legacy fallback until an approved provider import completes.
- supabase/functions/ingest-jambase-catalogue/index.ts: JamBase concert/festival importer with a hard commercial-approval gate.
- supabase/functions/ingest-event-catalogue/index.ts: AllEvents Enterprise batch importer.
- supabase/functions/search-nearby-specials/index.ts: source-verified food and drink offers.
- EVENT-CATALOGUE-SETUP.md: provider terms, licence checks, secrets and scheduled sync setup.
- DATA-SOURCES.md: provider coverage, current status and costs.
- .github/workflows/: GitHub Pages deployment and automated checks.
- scripts/: source probes and frontend regression checks.
- privacy.html, terms.html: starter legal pages; complete operator/contact details before public launch.

## Features

- Global discovery by artist, event, venue, city, genre and date.
- Central provider-neutral catalogue with full-text/trigram indexes and duplicate grouping.
- Scheduled provider ingestion and incremental updates; visitors search Gigmate's own catalogue.
- Public Gigmate community event search.
- Email/password accounts and editable profiles.
- Public, private and invite-only event hosting.
- Invitation-code access; private addresses are stored separately with Row Level Security.
- Food and drink specials with structured offers and official source links.
- Responsive desktop/mobile layout and installable PWA shell.

## Event data status

The central database, search function and two provider importer functions are deployed. The central catalogue currently has no real imported events: no paid provider key or commercial agreement has been configured.

JamBase is the best music-focused provider candidate. Its API includes performers, line-ups, artist genres, venues, cities and ticket links. However, its Commercial API Terms restrict competing concert/event data services. Gigmate needs written approval or an explicit Enterprise contract exception before JamBase is activated. The importer enforces this and will not call JamBase until the approval flag is set.

AllEvents has an Enterprise batch API but does not document a dedicated artist field or music-only batch filter. It may supplement a music-focused source after its worldwide coverage and commercial storage/display rights are confirmed.

Read EVENT-CATALOGUE-SETUP.md before paying. Confirm global coverage, commercial display and server-side storage rights, monthly limits, initial-import cost and update-sync costs in writing.

## One million users and complete coverage

Central ingestion separates provider requests from visitor searches, so a million users do not each call the event APIs. The current Supabase deployment has not been load-tested at one million users or any specified concurrency. Database scaling, pooling, caching and potentially a dedicated search service will be required based on measured loads.

No single provider can promise every gig worldwide. Smaller pub shows, local bands and independent events require additional licensed venue/promoter feeds and public Gigmate Host submissions.
