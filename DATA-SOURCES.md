# Gigmate event data, coverage and caching

## Central event catalogue — live implementation status

Gigmate now has a provider-neutral event catalogue in Supabase:

- Database: public.gigmate_event_catalogue.
- Provider cursors and sync status: public.gigmate_event_sync_state.
- Indexed search: public.gigmate_search_event_catalogue.
- Visitor-facing search: Supabase Edge Function search-open-events.
- Bulk importers: ingest-jambase-catalogue (JamBase) and ingest-event-catalogue (AllEvents).
- Search UI and provider attribution: app.js.

The schema, artist/city/genre/date search, duplicate grouping and server-only importer functions are deployed. A database smoke test inserted a temporary Megadeth / Perth / Metal row, confirmed that artist + city + genre search returned it, then removed the test row.

The central catalogue is still empty of real imported event data. No JamBase or AllEvents production API key or commercial data licence has been configured. The live Discover search therefore continues to use the temporary legacy provider fallback. Do not assume the new feed is active or that every city is covered.

## Primary music-data candidate: JamBase Data

Official API documentation: https://data.jambase.com/api/docs

JamBase is the best music-specific candidate currently identified for Gigmate:

- Event records contain concert/festival information, performer line-ups, artist genres, venues, cities, ticket offers and event links.
- Event search supports artistName, event title (name), venueName and geographic filters; the filters can be combined to narrow an artist search to a city.
- Its public FAQ reports 2.8M+ shows, 616k+ artists, 91k+ venues, 20k+ festivals and 60+ reconciled sources. These are provider-reported catalogue metrics, not a guarantee that every event in every country or city is included.
- Paid plans can access all published future events. Its free Developer REST plan is limited to roughly six months ahead.
- Its bulk-ingest guidance recommends an initial paginated local import followed by incremental dateModifiedFrom updates.
- JamBase supports event deletion / merge records so a local copy can be updated when a listing is removed or merged.
- A synced copy is allowed while a qualifying subscription is active, provided updates and removals are applied. Attribution is required unless a white-label arrangement is agreed.

### JamBase costs and licence restriction

Published prices are in USD:

| Plan | Monthly calls | Annual-billed equivalent | Monthly-billed price |
|---|---:|---:|---:|
| Startup | 20,000 | US$500/month (US$6,000/year) | US$600/month |
| Pro | 50,000 | US$1,500/month | US$1,800/month |
| Pro+ | 150,000 | US$2,500/month | US$3,000/month |
| Enterprise | Custom | Custom | Custom |

Enterprise has custom quotas, rate limits, SLA and possible bulk data-feed arrangements. The published default Enterprise rate limit is 120,000 requests/hour and 2,000/minute, but that is not a commitment to Gigmate's specific capacity or total price. Request a quote for the initial worldwide import and ongoing delta syncs. The Startup 20,000-call plan should not be assumed sufficient for a full global seed.

Important legal restriction: JamBase's Commercial API Terms allow certain customer-facing commercial features and synced local copies, but also prohibit creating a competing concert/event data service or substitute dataset. Gigmate is a concert-discovery app, so that restriction may apply directly. Do not use JamBase in production unless JamBase confirms in writing that Gigmate's public discovery/search product and its central catalogue are permitted, or provides an explicit exception in the Enterprise order form.

The deployed importer enforces this restriction. It refuses to call JamBase unless both JAMBASE_API_KEY is configured and JAMBASE_COMMERCIAL_USE_APPROVED is exactly YES. Keep that approval flag unset until written approval has been obtained.

## Secondary broad-event candidate: AllEvents

Official API documentation: https://developer.allevents.in/docs

- The Events in Batch endpoint is Enterprise-only and can return up to 1,000 records per request, with an opaque cursor and updated_after for changed records.
- The batch endpoint is designed for maintaining a server-side event catalogue, but the published guide does not document a music-only filter.
- The documented event fields include title, date, venue, location, organiser, categories, description and ticket links. A dedicated artist / performer field is not documented.
- AllEvents may supplement an artist-focused source, but it is not a sufficient standalone answer for searching every artist in every city.
- Before signing, require worldwide / all-cities coverage and written rights to store, cache and publicly display data commercially. Confirm initial-import credits, daily update costs, rate limits, music classification and small-venue coverage.

Gigmate has an AllEvents batch importer deployed, but no Enterprise key or agreement configured.

## Other potential providers

Every provider must explicitly approve Gigmate's multi-artist / commercial use and permit the exact storage, caching and public-display model before its importer is connected.

- Bandsintown: artist-focused event / line-up data, but platform-wide multi-artist access requires approval. A standard individual artist key is not a global platform feed.
- Songkick: commercial API access requires a partnership / licence. Obtain current availability, pricing and data-reuse rights directly from Songkick.
- Venue and organiser feeds: necessary for pubs, clubs, small venues, local bands and shows that major catalogues miss. Seek permitted feeds or structured exports directly from venues and promoters.
- Gigmate Host submissions: organisers and venues should be able to publish events directly, with moderation, spam protection and duplicate matching.

Do not scrape sources whose terms prohibit commercial reuse. Svents' published terms restrict use to personal / non-commercial purposes unless written permission is granted.

## Why multiple APIs are the right architecture

Several licensed sources can improve coverage. The correct model is:

1. Each source has an independent server-only importer.
2. Each importer normalizes records into the same provider-neutral database.
3. Stable provider IDs are preserved for updates and removals.
4. A shared deduplication key groups the same show from multiple sources.
5. Gigmate searches the local indexed catalogue rather than calling each provider for every visitor.
6. Event cards retain the right provider attribution and event / ticket link.

The central schema is ready for multiple providers. JamBase and AllEvents importer functions are deployed but inactive pending contract approval and API keys. No Bandsintown or Songkick importer is live yet.

## One million users: what this solves and what it does not

Central ingestion separates visitor search traffic from upstream API quota. One million registered users do not each trigger one million JamBase / AllEvents calls; provider usage comes from the scheduled imports and incremental updates. Visitor searches use Gigmate's database and its search index.

This is necessary, but is not a one-million-user capacity guarantee. Supabase compute, database connections, query throughput, cache hit rate, Edge Function concurrency and peak simultaneous searches have not been load-tested at that scale. Growth will need measured load testing, appropriately sized database compute, connection pooling and result caching, and may eventually need a dedicated search service such as OpenSearch or Typesense.

No API can truthfully guarantee every gig in every city. Listings can be absent because an artist / venue is not matched, a local organiser does not publish to the feed, or a show is added late. Multiple licensed feeds, direct venue/promoter partnerships and Gigmate's own public Host submissions are needed to improve the long tail.

## Temporary fallback: Tickets.dev

- Endpoint: GET https://api.tickets.dev/v1/events.
- Server key: TICKETS_DEV_API_KEY in Supabase Edge Function Secrets.
- The account previously tested for Gigmate hit a 2,500 event-record daily allowance. Uncached results stop when the allowance is exhausted.
- It indexes selected ticket marketplaces, not every independent pub gig or free local show.
- It is a temporary fallback only, not the long-term one-million-user data plan.

Do not remove its key until an approved central feed completes its first import and city / Anywhere searches are verified.

## Shared result cache

The legacy fallback uses public.gigmate_public_feed_cache to share cached provider query pages between visitors. The central catalogue uses indexed event rows and a server-side search function rather than one API request or cache fragment for every visitor's query.

## Food and drink specials

Gigmate's Community specials search uses Happy Hour Almanac:

- City registry: https://happyhouralmanac.com/api/cities
- Venue/offer endpoint: https://happyhouralmanac.com/api/cities/{country_code}/{city_slug}/venues
- The feed returns venue names, areas, addresses, structured offer details and official source links.
- The app displays the actual offer, price, schedule, conditions, source-check date and official source URL.
- Edge Function: search-nearby-specials (version 12).

## Member-created events

Members can publish public, private or invite-only events. Invite-only events require a valid invitation code. Exact private addresses are stored separately and protected by Row Level Security.
