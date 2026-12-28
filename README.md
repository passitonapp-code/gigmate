# Gigmate

A responsive music and live-event discovery app.

Start with START-HERE.md for the beginner guide.

## Project contents

- index.html, styles.css, app.js: website, gig discovery, community, profiles, event hosting and invitations.
- supabase-config.js: browser-safe Supabase URL and publishable key.
- supabase/migrations/: database schemas, central event catalogue and indexes.
- supabase/functions/search-open-events/index.ts: central-database-first search with free Tickets.dev fallback and write-through storage.
- supabase/functions/search-nearby-specials/index.ts: source-verified food and drink offers.
- EVENT-CATALOGUE-SETUP.md: current event-search design and verification SQL.
- DATA-SOURCES.md: event-source cost, coverage and caching details.
- .github/workflows/: GitHub Pages deployment and automated checks.
- scripts/: source probes and frontend regression checks.
- privacy.html, terms.html: starter legal pages; complete operator/contact details before public launch.

## Event discovery

Gigmate uses Tickets.dev's free `GET /v1/events` catalogue for ticketed event discovery. It does not use the paid ticket-capture endpoints.

Searches check Gigmate's indexed Supabase event table first. When no matching saved events exist, the Edge Function checks the free provider catalogue, filters the response and stores matching music events in Gigmate's own database. Matching searches use the database for 12 hours rather than making another provider request; after that, the next search refreshes those results. Raw provider query pages are also shared in a 12-hour cache.

This is a growing on-demand catalogue, not a full preloaded database of every gig worldwide. Its external coverage comes from supported ticket marketplaces and may miss independent pub/bar shows, free gigs and local artists who do not use those marketplaces. Gigmate Host submissions help fill those gaps.

No JamBase provider approval, JamBase payment, AllEvents Enterprise feed or paid Tickets.dev capture plan is part of the current event-search setup.

## Other features

- Community event search.
- Email/password accounts and editable profiles.
- Public, private and invite-only event hosting.
- Invitation-code access; private addresses are stored separately with Row Level Security.
- Food and drink specials with structured offers and official source links.
- Responsive desktop/mobile layout and installable PWA shell.

## One million users

Central storage means known event searches do not each trigger an upstream provider call. First-time searches for events not yet stored may still use the provider, subject to its rate limits and Gigmate's shared cache.

This is not a one-million-user capacity guarantee. Supabase compute, database connections, query throughput, Edge Function concurrency and cache hit rate still need load testing and sizing.
