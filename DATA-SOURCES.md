# Gigmate event data, coverage and caching

## Current central architecture

Gigmate now has a provider-neutral central event catalogue in Supabase:

- Database table: public.gigmate_event_catalogue.
- Provider state and cursors: public.gigmate_event_sync_state.
- Indexed search: public.gigmate_search_event_catalogue.
- Importer: Supabase Edge Function ingest-event-catalogue.
- User-facing search: Supabase Edge Function search-open-events.
- Search UI: app.js.

The importer is deployed but not yet receiving production event data. It requires an AllEvents Enterprise key with Batch API access and an ingestion secret. The database and search path are ready; the catalogue is not populated until the Enterprise contract/key is configured and the scheduled import completes.

Once the first AllEvents import completes, search-open-events queries Gigmate's own catalogue. Visitors do not trigger an AllEvents request per search. This separates provider ingestion from user traffic.

Full setup instructions: [EVENT-CATALOGUE-SETUP.md](EVENT-CATALOGUE-SETUP.md).

## AllEvents: planned primary bulk source

- Developer docs: https://developer.allevents.in/docs
- Bulk endpoint: GET /v1/events/batch
- Maximum batch size: 1,000 event records per request.
- Pagination: opaque next_cursor that must be saved and passed back unchanged.
- Incremental additions: continue from the saved cursor.
- Changed events: start a separate batch pass with updated_after.
- Plan: Enterprise only; not included in the free trial, Basic or Growth.
- Required contract: global / Everywhere coverage and written permission to store, cache and publicly display event data in Gigmate.
- Attribution: AllEvents' sync guide says public listings must be credited as "Data from AllEvents" with a link to allevents.in.

AllEvents markets a large event index, but the provider's total event/city claims are not a promise that every local gig is indexed. Verify exact countries, city coverage, small-venue music coverage, rate limits, credit cost and redistribution rights with AllEvents before buying a plan. Gigmate currently has no Enterprise key and has not completed an AllEvents batch sync.

## Temporary search fallback: Tickets.dev

- Product: https://tickets.dev/ticket-events-api
- API docs: https://tickets.dev/events-api
- Endpoint used by the fallback: GET https://api.tickets.dev/v1/events
- The key is server-side in Supabase as TICKETS_DEV_API_KEY.
- The free account previously tested for Gigmate returned a 2,500 event-record daily allowance. Once exhausted, uncached pages fail until reset.
- This source indexes selected ticket marketplaces. It does not guarantee local pub gigs, independent venues or free community music events.
- Tickets.dev is a temporary fallback only; do not treat its free allowance as a one-million-user production plan.

Do not remove the Tickets.dev key until the AllEvents initial import is complete and city/Anywhere searches have been checked.

## Potential additional providers

Multiple APIs can improve coverage, but only if each provider explicitly permits Gigmate's commercial, multi-artist use and server-side storage/caching:

- Bandsintown: multi-artist / platform access requires approval. A standard artist key is not a general worldwide platform feed.
- Songkick: commercial API access requires a paid licence/partnership. Obtain a current quote and written event-data reuse rights.
- Eventbrite: the old public event-search API is no longer a general public search option; broader distribution access is partner-gated.
- Svents: its site terms restrict reuse to personal/non-commercial purposes unless written permission is granted. Do not scrape it for Gigmate without that permission.
- Ticketmaster: not used by Gigmate; account setup has been blocked and the project must not depend on it.

No additional provider adapters are live today. The central catalogue schema is ready to accept more licensed sources, normalize their event records and deduplicate overlaps.

## One million users: what the design does and does not solve

Central ingestion removes the upstream-provider call from each visitor's search. Provider requests are made by the scheduled importer, with a shared catalogue and search index for every user. That avoids one million users individually consuming event API quotas.

This is necessary but not sufficient to promise one million users. The current Supabase compute, database connections, search throughput and concurrent traffic have not been load-tested at that scale. Growth would require measured load tests, appropriately sized Supabase compute, connection pooling/caching and potentially a separate search service such as OpenSearch or Typesense.

No upstream dataset can guarantee every gig worldwide. For smaller local acts, Gigmate should add approved venue/organizer feeds and make its public Host feature a reliable submission path. Every feed needs rights that permit event data to be stored and shown to Gigmate users.

## Shared event-result cache

The legacy fallback uses public.gigmate_public_feed_cache. It stores provider query pages shared by all visitors. The new central catalogue does not rely on one cache key per user query; it has indexed rows and a server-side search RPC.

## Retired or excluded event sources

- Live Music Locator (Victoria/Melbourne): retired.
- Commusic Center: requests returned HTTP 429 in Gigmate's deployment environment.
- Headliner public city feeds: live tests returned no usable event records for Melbourne/London.
- One Ticket: limited catalogue.
- Brisbane City Council calendars: Brisbane-only.
- OpenWeb Ninja and Musick RapidAPI: not configured.
- StungEvents old endpoints: returned HTTP 410; current Svents terms restrict commercial reuse without written permission.
- Gigora public JSON endpoint: HTTP 402 payment required in the live probe.
- Classical Concert Map: not a general global gig feed.

## Food and drink specials

Gigmate's Community specials search uses the Happy Hour Almanac API:

- City registry: https://happyhouralmanac.com/api/cities
- Venue/offer endpoint: https://happyhouralmanac.com/api/cities/{country_code}/{city_slug}/venues
- Returns venues, suburbs/areas, addresses, official source links and structured offer records.
- Gigmate shows actual offer details, price, schedule, conditions, source-check date and official source URL.
- Only official offers with valid dates and a secure official source are displayed.
- Supabase Edge Function: search-nearby-specials (version 12).
- The feed includes published promotions, not every promotion at every venue.

## Member-created events

Members can publish public, private or invite-only events. Invite-only events require a valid invitation code. Exact private addresses are stored separately and protected by Row Level Security.
