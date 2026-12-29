# Gigmate event catalogue — current setup

## Current status

Gigmate uses a shared Supabase event catalogue plus cached pages from multiple free/public event sources. The search function is deployed as Edge Function v88.

There is no JamBase dependency, no JamBase approval requirement, no paid AllEvents search feed, no Ticketmaster developer-key dependency and no Tickets.dev paid capture usage.

The live search flow is:

- Search `public.gigmate_event_catalogue` first.
- A partial catalogue match does not suppress an exact artist search. The primary provider can be skipped only when the exact query page is already fresh in the shared database cache.
- Provider query pages are saved in `public.gigmate_public_feed_cache`, shared across all visitors. Repeated searches reuse those saved pages until their source-specific freshness window expires.
- Eligible licensed event records are upserted into `public.gigmate_event_catalogue` and become searchable for later visitors.
- TicketSea and Ticket Fairy are kept in short-lived shared cache only; they are not copied permanently into the event catalogue.

Current cache windows: Tickets.dev 12 hours; TicketSea and Ticket Fairy six hours; Live Music Locator six hours; Suumer six hours; MALRO 30 minutes (currently failing the live SQL probe and not counted as usable coverage); Brisbane City Council 12 hours; Helsinki Linked Events six hours; Hong Kong LCSD/URBTIX 12 hours.

The first search for a previously unseen artist or query may need an upstream provider read. Once the exact provider page is cached, repeat searches read the saved database cache rather than calling that provider again, until the cache expires.

## No new provider signup or provider email is required

The project already uses the Supabase Edge Function secret named:

`TICKETS_DEV_API_KEY`

Keep that key in Supabase **Edge Functions → Secrets**. Never put it in any website file or GitHub repository content.

Do not create:
- a JamBase account or paid plan;
- a JamBase approval request;
- an AllEvents Enterprise plan;
- a Tickets.dev capture plan.

Gigmate's current event discovery uses only the free Tickets.dev event-catalogue endpoint. It does not call `/v1/capture` or `/v1/capture/{source}`, which are the paid ticket inventory/price endpoints.

## Check that the catalogue is filling

In Supabase SQL Editor, run:

```sql
select count(*) as saved_events,
       count(distinct city) as cities,
       count(distinct country) as countries,
       min(event_date) as first_event_date,
       max(event_date) as last_event_date
from public.gigmate_event_catalogue
where provider = 'ticketsdev'
  and is_music = true
  and status = 'active'
  and event_date >= current_date;
```

To inspect recent saved events:

```sql
select title, artist, venue, city, country, event_date, event_url, last_seen_at
from public.gigmate_event_catalogue
where provider = 'ticketsdev'
order by last_seen_at desc
limit 50;
```

To see the shared provider cache:

```sql
select source, count(*) as cached_queries, max(fetched_at) as newest_cache
from public.gigmate_public_feed_cache
group by source
order by source;
```

## Test the live website

1. Open https://passitonapp-code.github.io/gigmate/
2. Search a well-known band such as Metallica and select a city, or leave location as Anywhere.
3. Search a second time using the same band/location.
4. Check that the matching event rows exist in `gigmate_event_catalogue`.
5. Search a different band that has not previously been queried. That first search may need a free Tickets.dev catalogue request; matching results should then be saved.
6. Repeat the second band's search. It should now be served by Gigmate's database when matching rows exist.

A database match can only return events already saved. A database miss intentionally falls through to the provider so the catalogue can keep growing.

## Coverage limits

Tickets.dev describes its event catalogue as a free index of upcoming ticket events from supported marketplaces. It is a useful source for ticketed tours and larger live shows, but it is not a directory of every independent gig. It can miss local pub/bar shows, free gigs, artists who sell directly and events not yet indexed.

Gigmate Host submissions remain the route for local/independent events that the upstream catalogue does not contain. A future open-data source can be added only where its licence clearly permits commercial reuse and source attribution.

## Scheduled catalogue ingestion

Supabase Cron runs `public.gigmate_dispatch_catalogue_ingest()` every five minutes. Each run dispatches one location from `public.gigmate_catalogue_ingest_locations` to the authenticated `search-open-events` ingest branch. There are currently 118 active targets: 102 US towns and 14 Australian locations/regions, including Melbourne, Brisbane and the supported Live Music Locator Victorian areas, plus Helsinki and Hong Kong.

The rotation uses free/public or licensed local feeds. It does not call Tickets.dev or paid ticket-capture endpoints. At one location per five-minute run, a full 118-location pass takes about 9 hours 50 minutes. The worker records last attempt, last success, saved row count and source errors in the location table.

## One million users

Known, saved events are searched in Gigmate's database, not by making a provider request for every visitor. Exact provider pages are shared in the database cache, and permanent catalogue records are served to all visitors. This lowers duplicate upstream API usage.

One million registered users is not a guaranteed capacity level. There has not yet been a one-million-user concurrent load test. Supabase compute, database connections, Edge Function concurrency, read throughput, cache hit rate and provider limits still need staged load testing and capacity planning as the app grows.


## Global artist coverage expansion — December 29, 2026
The live search function now includes the Commusic Center global music feed and Nextkt public artist directory/marketplace in addition to the existing providers. Commusic pages are cached by global offset and its permitted event rows are saved to the durable catalogue with visible attribution. Nextkt artist-directory and artist-event pages are cached independently of city; Nextkt results are retained in the shared query cache pending a review of permanent redistribution terms.

Named artist searches scan up to 20 Tickets.dev pages (up to 2,000 provider results), including Anywhere. TicketSea and Ticket Fairy artist-query pages are cached globally and filtered by city in Gigmate. Exact search responses use the versioned six-hour `gigmate_search_result_cache`; provider pages use `gigmate_public_feed_cache`.

The existing background location queue uses the durable source worker. Its provider diagnostics are now scoped correctly, and Commusic is included as a persistent source. This expands coverage but does not guarantee every band's gigs or one-million-user capacity; source coverage and Supabase throughput still require monitoring and staged load tests.
