# Gigmate event data, coverage and caching

## The live event-search model

Gigmate uses the **free Tickets.dev event catalogue** as its external event-discovery source. It does not call JamBase, does not use the paid AllEvents search endpoints, and does not call Tickets.dev's paid ticket-capture endpoints.

The live search flow is:

1. Search the indexed rows in `public.gigmate_event_catalogue`.
2. If matching gigs are already stored, return them directly from Supabase. No upstream event-catalogue request is needed for that search.
3. If Gigmate has no matching saved events, search Tickets.dev's free `GET /v1/events` catalogue.
4. Filter the returned records by Gigmate's selected city/location, genre and date range.
5. Save matching music results into `gigmate_event_catalogue` using the provider event ID. Matching saved searches use Gigmate's database for 12 hours, then the next search refreshes the results from the free catalogue.
6. The raw provider query pages are also shared in `gigmate_public_feed_cache` for 12 hours, so visitors making the same new search reuse the same result page.

This is a growing on-demand catalogue. It is not a full bulk import of every event in the world. The first search for a band may need a provider lookup; matching saved searches use Gigmate's database for 12 hours, then refresh from the free catalogue.

## Tickets.dev — current source and cost

Official event catalogue documentation: https://tickets.dev/events-api
Official API reference: https://tickets.dev/docs
Pricing: https://tickets.dev/pricing

The `GET /v1/events` endpoint is documented as **free**. It searches events by performer, event name, venue or marketplace URL and returns event names, dates, performers, venues and links across the ticket marketplaces that index each show. Catalogue reads do not consume paid capture credits.

Gigmate only calls:
- `GET https://api.tickets.dev/v1/events` — free event catalogue search.
- `GET https://api.tickets.dev/v1/usage` — free usage/allowance status, where available.

Gigmate does **not** call:
- `/v1/capture`
- `/v1/capture/{source}`

Those are the paid live inventory/price-capture endpoints. Do not buy a capture plan for Gigmate's current event-discovery feature.

The Tickets.dev documentation currently describes a catalogue of more than one million upcoming ticket events and lists support for major primary and resale marketplaces. Marketplace coverage can change; check its live documentation rather than treating that number as a guarantee of every gig in every country.

### Important coverage limitation

This source is a ticket-marketplace event catalogue, not a complete live-music directory. It is useful for ticketed tours and larger shows indexed by supported marketplaces. It can miss:
- small pub, bar and club gigs;
- independent/local bands that sell tickets directly or do not use an indexed marketplace;
- free events and informal shows;
- newly announced events that have not reached the provider's index.

Gigmate's Host submissions and venue/promoter-published events remain important for these missing local shows. No one feed can truthfully promise every gig worldwide.

### API key and limits

The existing `TICKETS_DEV_API_KEY` belongs in Supabase **Edge Function Secrets** only. It must never be placed in `app.js`, `index.html`, `supabase-config.js` or any public GitHub file.

The event catalogue is free, but it still has request-rate and daily read limits. Gigmate shares cached query pages and stores matching events centrally to reduce repeat reads. If the provider returns a rate-limit response, Gigmate should keep serving saved/cached results and retry new external lookups after the provider's limit resets. The precise allowance is account-dependent and should be read from the live usage response, not hard-coded as a permanent 2,500-event limit.

## Central database

- `public.gigmate_event_catalogue`: normalized event rows and provider IDs.
- `public.gigmate_search_event_catalogue`: indexed search by artist/event, venue, city, genre and date.
- `public.gigmate_public_feed_cache`: shared cache of provider result pages.
- `search-open-events`: central-database-first search and free Tickets.dev fallback.

The database uses full-text and trigram indexes, and stores a deduplication key so later sources can be combined without showing the same listing repeatedly.

## Scaling and one million users

This architecture means visitors do not each call the event provider for every search. Once an event/search result has been stored, matching searches are served from Supabase. The first search for a previously unseen artist or event can still require one external catalogue lookup, subject to shared cache and provider rate limits.

This is the low-cost starting point, not a one-million-user capacity guarantee. Supabase compute, database connections, query throughput, Edge Function concurrency and cache hit rate have not been load-tested at that scale. Measure real usage before scaling infrastructure.

## Other event coverage

Gigmate's own public Host submissions can cover independent gigs that are not in the ticket catalogue. A future free/open-data feed can be added only where its licence permits commercial reuse and Gigmate can preserve required source attribution. No provider emails, partnership applications or paid data agreements are part of the current setup.

## Food and drink specials

Gigmate's Community specials search uses Happy Hour Almanac:
- City registry: https://happyhouralmanac.com/api/cities
- Venue/offer endpoint: https://happyhouralmanac.com/api/cities/{country_code}/{city_slug}/venues
- Edge Function: `search-nearby-specials`.

## Member-created events

Members can publish public, private or invite-only events. Invite-only events require a valid invitation code. Exact private addresses are stored separately and protected by Row Level Security.
