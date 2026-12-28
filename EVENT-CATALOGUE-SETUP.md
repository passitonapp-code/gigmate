# Gigmate event catalogue — current setup

## Current status

Gigmate's live event search uses the free Tickets.dev event catalogue and the Supabase database.

There is no JamBase dependency, no JamBase approval requirement, no paid AllEvents search feed and no Tickets.dev paid capture usage in this setup.

The live flow is:

- Search `public.gigmate_event_catalogue` first.
- When a search has no matching saved events, use Tickets.dev's free `GET /v1/events` event catalogue.
- Filter the results in the Edge Function by artist/event, location, genre and date.
- Store matching music events in `gigmate_event_catalogue`.
- Serve matching searches from Gigmate's database for 12 hours; refresh them from the free catalogue after that window.
- Keep provider query pages in the shared cache for 12 hours.

This means a first search for a previously unseen band can call the external free catalogue. Once the event results are stored, matching searches use Gigmate's own database for 12 hours; the next search after that freshness window refreshes the results from the free catalogue.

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

## One million users

Known, saved events are searched in Gigmate's database, not by making a provider request for every visitor. New or unseen searches can still trigger a provider read, with a shared 12-hour query cache to prevent duplicate lookups.

This architecture lowers upstream API use, but one million registered users is not a guaranteed capacity level. Supabase compute, database connections, Edge Function concurrency, read throughput and cache performance still need load testing as the app grows.
