# Gigmate event data, sources and caching

## How search works

Normal Gigmate searches now read only the shared Supabase catalogue and its shared search-result cache. A visitor search does not call Tickets.dev, TicketSea, Ticket Fairy, AllEvents, MALRO, Headliner or the other provider APIs. The catalogue importer is the only component that contacts event sources.

Eligible source data is normalised and upserted into `public.gigmate_event_catalogue`. Multiple provider records for the same gig are grouped by a deduplication key; the search RPC returns one event with a `sourceRefs` array containing the active alternative provider pages, ticket links and licence/attribution details. TicketSea and Ticket Fairy are not part of permanent scheduled imports because their permanent redistribution rights have not been established.

This reduces upstream API spend as users grow. It does not yet certify the app for one million concurrent users; database compute, Edge concurrency, egress, indexing and cache-hit rates still require staged load tests.

## Scheduled catalogue ingestion

Supabase Cron runs `public.gigmate_dispatch_catalogue_ingest()` every minute. Each run handles one location from `public.gigmate_catalogue_ingest_locations`; the queue now has 289 global city/metro targets plus an `Anywhere, Worldwide` pass for global sources. A full location cycle takes about 4 hours 49 minutes. The current queue spans Australia, New Zealand, North America, the UK, Europe, Asia, South America and Africa.

A second independent Cron job runs `public.gigmate_dispatch_malro_bulk()` every minute while its initial or daily snapshot is in progress. It imports MALRO's worldwide open event database in 250-source-record pages using a stable event-ID cursor, expands recurring calendars into separate dated gig occurrences and stores its progress in `public.gigmate_event_sync_state`. It makes one MALRO page request per minute, and after a complete pass it waits at least 23 hours before starting the next daily refresh. This avoids hammering the free source.

Eligible records are saved in `public.gigmate_event_catalogue`. The location table records each target's last attempt, last success, saved row count and source errors; the MALRO sync row records its cursor, pages imported, last completion and errors.

## Capacity status

The current live catalogue count is measured in Supabase rather than inferred from provider totals. The 30,000 upcoming-unique-gig target is not yet verified as reached. Headliner feed expansion and the worldwide MALRO importer are intended to grow the catalogue, but source coverage and licences limit what can be collected. OpenAgenda remains disabled until its free public `oa_pk_` key is added as the `OPENAGENDA_PUBLIC_API_KEY` Edge Function secret.

The shared database/cache design avoids one upstream API call per visitor. It is not yet certified for one million concurrent users; no one-million-user load test has been performed. Supabase compute, database connections, Edge Function concurrency, database throughput and cache hit rates still need staged load testing.

## Event sources currently connected

### 1. Tickets.dev — global ticket-event catalogue

- Public API: https://tickets.dev/events-api
- API endpoint: \`GET https://api.tickets.dev/v1/events\`
- Credential: the existing \`TICKETS_DEV_API_KEY\` is stored only as a Supabase Edge Function Secret.
- Gigmate uses the free event-catalogue read endpoint and checks the account's current usage allowance before uncached searches.
- Gigmate does not call the paid ticket-capture endpoints.
- Query pages are shared for 12 hours and matching event records are saved to Gigmate's catalogue.

Coverage is based on events indexed from the ticketing marketplaces supported by the provider. It can miss free pub gigs, informal gigs, independent venues and events that are not listed by those marketplaces.

### 2. Ticket Fairy — public event listings

- Public API: https://www.ticketfairy.com/developers
- API endpoint: \`GET https://www.ticketfairy.com/api/v1/events/listing\`
- No account, API key or payment is required for public event reads.
- The documented rate limit is 120 requests per minute per caller address.
- Gigmate searches filtered upcoming listings, not the full catalogue, and shares query results for six hours.
- Matching results are shared for six hours in Gigmate's database-backed query cache. They are not copied into the permanent event catalogue; the public documentation does not grant an explicit permanent redistribution licence.

Coverage is limited to public events published through Ticket Fairy. It is a supplementary source, not a complete worldwide gig database. Ticket Fairy's public documentation describes unauthenticated reads and rate limits; it does not clearly spell out a commercial third-party redistribution licence. That uncertainty should be reviewed before treating it as a permanent high-volume commercial feed.

### 3. Live Music Locator — Australian local gigs

- API documentation: https://www.livemusiclocator.com.au/docs
- API endpoint: \`GET https://api.lml.live/gigs/query\`
- The query API is public and does not require authentication for its normal public feed.
- The unauthenticated date window is limited to seven days from \`date_from\`.
- Supported gig-guide areas include Melbourne, Geelong and the Bellarine, Goldfields, Great Ocean Road, High Country, Murray, Grampians, Gippsland, Phillip Island, Daylesford/Macedon Ranges, Mornington Peninsula and Yarra Valley/Dandenong Ranges.
- The special \`anywhere\` location returns locations published in the guide, not necessarily every location held by the source.
- Gigmate requests the first seven days of the user's selected date range, even when the search form is set to one year.
- Results are shared for six hours and matching gigs are saved in Gigmate's central catalogue.
- The source asks users of the dataset to acknowledge it. Gigmate shows the credit beneath Discover: “Australian local listings courtesy of Live Music Locator.”

Coverage is strongest in the listed Victorian areas. It is not a nationwide Australian feed.


### Australia-wide independent-gig supplement — Musick.com.au (new; RapidAPI key required)

- Developer API: https://musick.com.au/developers/
- API listing and interactive docs: https://rapidapi.com/brendan.r.faulds/api/tsn
- Documented endpoint: `GET /v1/gigs`; filters include city, date range, artist and venue. Gigmate uses one national request without a city filter, so events from regional towns are not restricted to the six Australian capital-city ingestion targets.
- Musick advertises 11,000+ upcoming Australian gigs and more than 4,600 venues, including regional place pages. Coverage is best-effort and the feed refreshes nightly.
- The published Basic plan is free for 100 requests per month. Gigmate's new background job is capped at one request per day (about 31 calls in a 31-day month); visitors never trigger this API.
- The initial snapshot requests today through 365 days ahead and asks for up to 20,000 records in that one call. Gigmate records the provider's reported total and the number actually returned. If the provider caps the response below the reported total, the snapshot is marked partial and older Musick records are not deactivated.
- Normalised fields include act names, event title/date/time, venue, city/state, price range, ticket link and provider attribution. Listings are stored under the `musick` provider in the shared catalogue and can then be found by all Gigmate users.
- Required Supabase Edge Function secret: `MUSICK_RAPIDAPI_KEY`. The host defaults to `tsn.p.rapidapi.com` (the TSN API slug on RapidAPI); `MUSICK_RAPIDAPI_HOST` is an optional override if RapidAPI's generated request snippet shows a different host. Never put the key in GitHub or browser code. The daily job safely skips Musick until the key is configured.
- Musick's website says its API is for integration and explicitly warns against automated scraping without permission. Gigmate calls only the documented RapidAPI endpoint; it does not scrape Musick's website.

A second strong candidate is Happy Gigs: https://happymag.tv/gigs/for-radio/. It describes a national feed covering 3,200+ Australian venues and offers it free to community radio and independent music media. Feed access is a partner arrangement, not a documented public API, so Gigmate does not scrape it or pretend it is already connected. It should be pursued as an additional free feed once access is granted.

## Caching and storage

- Tickets.dev query pages: shared 12-hour cache (legacy cached pages remain available; user searches do not trigger new provider reads).
- Ticket Fairy and Live Music Locator query results: shared six-hour cache.
- Normalised event records: saved to `public.gigmate_event_catalogue` with provider IDs and deduplication keys.
- User search results are shared in `public.gigmate_search_result_cache`; visitor requests do not fan out to provider APIs.
- Multiple source records for one gig are returned as one search result with additional source/ticket/attribution links.
- Descriptions are capped at 280 characters and event images are stored only as external HTTP(S) URLs, never copied image files or base64 payloads.
- A daily cleanup job deletes catalogue rows more than 30 days past, public feed cache rows older than 35 days and search-cache rows expired for more than one day.
- Provider-specific refresh jobs deactivate source listings removed upstream.

Only the server-side Supabase Edge Function reads provider credentials. The website does not contain provider secrets.

## Cost and scale limits

The Ticket Fairy and Live Music Locator public read endpoints do not require provider accounts or keys for the access described above. Tickets.dev remains subject to the account's current free allowance. These feeds have different geographic and event coverage and their public rate limits still apply.

### AllEvents — large city music-event search (key required; query-time only)

- Developer API: https://developer.allevents.in/
- Public developer API documentation advertises a catalogue of 200M+ events across 40K+ cities and towns. Coverage is not a promise that 200M music gigs are available in every city.
- Gigmate uses the city music-list endpoint `GET https://developer.allevents.in/v1/events/list_es`, which is available on the free trial. The API key is stored only as the Supabase Edge Function secret `AE_API_KEY`.
- Create a developer key at https://developer.allevents.in/keys. The free trial provides 100 API credits; no credit card is required. City resolution is shared-cached for 30 days, event pages for eight hours, and each filtered city search is capped at two 10-event pages to control credit use.
- The API is used for query-time event display only. AllEvents results are deliberately excluded from permanent catalogue imports until Gigmate has confirmed a plan and reuse rights that permit local event-data synchronisation.
- AllEvents documents its bulk event batch endpoint (up to 1,000 records per page) as Enterprise-only. This is the type of endpoint required for a rapid 50,000-record local catalogue build; the free trial city API is not a bulk-ingestion substitute.
- Events by city require a city and date range. AllEvents city results are merged with Gigmate's other feeds; they do not replace them. Artist/genre matching is performed locally where the provider has no structured sub-genre filter.

This architecture is designed to avoid one upstream API call per visitor. It is not a guarantee that one million simultaneous users can be handled by the current Supabase plan. Database compute, query throughput, edge concurrency, cache hit rates and real-world provider limits still need load testing.

### 4. TicketSea — worldwide public music-event listings

- Developer documentation: https://ticketsea.com/developers/
- API endpoint: `GET https://ticketsea.com/api/v1/events`
- No API key or account is required for public GET requests.
- Supports artist/event/venue text, city, country, music category, date range and offset pagination.
- Results are cached snapshots; original event retrieval timestamps and freshness are returned. Events older than 48 hours are excluded.
- API pages support up to 50 records and offsets up to 1,000. Use the returned next offset and respect scan limits.
- Gigmate uses a six-hour shared query cache and does not bulk-crawl the provider.
- Gigmate links to each TicketSea event page, which carries the event's current seller handoff.
- TicketSea records can include broader nightlife and music-related events, not only concerts by touring bands; Gigmate applies the selected filters and keeps the TicketSea event link.
- Gigmate uses TicketSea's shared short-lived query cache for repeat searches. Any catalogue persistence is subject to TicketSea's current reuse terms; Gigmate retains the TicketSea event page link and does not use TicketSea as a sole source of truth.
- TicketSea does not guarantee complete worldwide coverage or live ticket inventory. Country coverage and listing freshness vary.

### 5. Suumer — licensed US local-music and live-event feed

- API documentation: https://suumer.com/api
- OpenAPI: https://suumer.com/openapi.json
- Endpoint: `GET https://suumer.com/api/v1/events`
- No API key, account or fee is required.
- Suumer's data terms expressly permit showing listings in free or paid apps and keeping a copy for as long as it is needed for display. Attribution is required: name and link Suumer, link each event's own Suumer page, and preserve the original page checked by Suumer.
- Coverage is US towns only. Gigmate resolves common US city/state inputs and uses the `town` parameter.
- The API permits date ranges of up to 62 days, so Gigmate splits a one-year search into six cached windows.
- Gigmate uses the `music` category umbrella, then keeps performance categories such as live music, local bands, DJs, singer-songwriters, jams, orchestras and concerts; music bingo/trivia and unrelated listings are excluded.
- Each event card links to the Suumer event page and separately links the original publisher page.
- Results are cached for six hours and are also saved in Gigmate's central event catalogue under the Suumer provider ID. Suumer allows copies to be retained for display.
- The API uses a default 60-mile search radius around the requested town; it is not a nationwide US browse feed and it does not cover countries outside the United States.

## Food and drink specials

Food and drink specials are a separate Gigmate section, not part of Community. The source-verified specials search uses Happy Hour Almanac:
- City registry: https://happyhouralmanac.com/api/cities
- Venue/offer endpoint: https://happyhouralmanac.com/api/cities/{country_code}/{city_slug}/venues
- Supabase Edge Function: \`search-nearby-specials\`

## Member-created events

Members can publish public, private or invite-only events. Invite-only events require a valid invitation code. Exact private addresses are stored separately and protected by Row Level Security.

## Sources deliberately not used

Gigmate does not use JamBase, a paid AllEvents enterprise feed, Ticketmaster, or paid ticket-capture APIs. No provider emails or paid data agreements are part of the current implementation.


### MALRO — worldwide open cultural and music-event database (bulk import and city feed)

- Project/source: https://malro.org and https://github.com/charnould/malro
- Public read-only API: `GET https://malro.org/sql/<encodeURI-encoded SQLite SELECT>?format=json`; no API key is required. MALRO explicitly asks API consumers to include a `LIMIT` and paginate rather than overload the free database.
- The worldwide bulk importer reads published upcoming music records in 250-source-record pages, using `ORDER BY id` plus a stable ID cursor. One page is requested per scheduled minute and its progress is stored in `gigmate_event_sync_state`. A complete snapshot is refreshed daily.
- Each MALRO event calendar is expanded into separate dated Gigmate gig listings (up to 52 future occurrences per source event in the rolling year). The first occurrence reuses the existing MALRO provider ID to avoid duplicating prior city imports.
- The filters include concerts, opera, orchestra, festivals, rock, hard rock, metal, punk, blues, jazz, folk, hip-hop, country, reggae, soul, pop and other musical types.
- MALRO stores country using ISO-3166 alpha-2 values. Gigmate normalises these for location search.
- MALRO's general open-data licence is CC BY 4.0 unless an individual event says otherwise. Gigmate retains MALRO attribution and original organiser/booking links.
- Events removed from a completed MALRO snapshot are marked inactive rather than being served indefinitely. A live probe on 29 December 2026 found only 25 published records in the entire MALRO database and zero event calendars in 2026 or 2027. The importer therefore currently stores zero MALRO gigs and its city-by-city calls are disabled; one daily global check remains so future additions can be detected. Visitors search the shared Gigmate database and never query MALRO directly.

### 6. Brisbane City Council — public music-event datasets

- Dataset: https://data.brisbane.qld.gov.au/explore/dataset/music-events/
- API: `GET https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/music-events/records`
- Additional datasets checked: `creative-events` and `brisbane-powerhouse-events`, filtered to `primaryeventtype = "Music"`.
- The music dataset is a daily updated extract from Brisbane City Council's Trumba music listings; the source calendar exposes up to 1,000 upcoming records.
- Licence: Creative Commons Attribution 4.0 (CC BY 4.0). Gigmate attributes Brisbane City Council and keeps the Council event page link.
- Gigmate filters out obvious classes, exercise sessions and children's rhyme-time programmes, retaining concerts, bands, live music and other gig listings.
- Results are stored in the shared catalogue and cached for 12 hours. The feed covers Brisbane, Queensland only.

### 7. Helsinki Linked Events — metropolitan public event API

- API: https://api.hel.fi/linkedevents/v1/event/
- Gigmate queries the music keyword `yso:p1808`, includes venue details, and restricts events to the chosen date window.
- The feed includes Helsinki metropolitan listings; venue and municipal location metadata are used for local filtering.
- Licence: City of Helsinki Linked Events data is generally CC BY 4.0. Gigmate does not copy event images because some images carry narrower event-only licences.
- Results are stored in the shared catalogue and cached for six hours. Attribution: Helsinki Linked Events / City of Helsinki.


### 8. Hong Kong LCSD — official music and pop concert programme feed

- Dataset: https://data.gov.hk/en-data/dataset/hk-lcsd-event-event-cultural
- Daily XML event file: https://www.lcsd.gov.hk/datagovhk/event/events.xml
- Daily date file: https://www.lcsd.gov.hk/datagovhk/event/eventDates.xml
- Venue file: https://www.lcsd.gov.hk/datagovhk/event/venues.xml
- Gigmate matches the documented second-level categories `INC4SC1` (Music) and `INC4SC9` (Pop Concerts), joins each programme to its dated occurrences and venue name, and indexes only occurrences in the selected date range.
- Attribution: Leisure and Cultural Services Department, Hong Kong SAR Government / DATA.GOV.HK. DATA.GOV.HK encourages reuse of public datasets; its FAQ says uses are unrestricted except resale of the data and subject to applicable dataset terms.
- Images are not copied. Listings link back to the official LCSD programme catalogue and retain the source XML reference.
- The companion **Events on Sale through URBTIX** dataset is also imported from its daily dated XML batch (`URBTIX_eventBatch_YYYYMMDD.xml`). Gigmate keeps only `MAIN_CAT=Music`, expands each performance into its own dated listing, and retains the official performance URL. Its DATA.GOV.HK page specifies daily updates and provides the dated XML endpoint.
- DATA.GOV.HK says commercial and non-commercial re-use is free, with re-use subject to dataset terms and no resale of the data.
- Feed cache: 12 hours; public catalogue records are persisted for search.


### 9. Commusic Center — disabled after live API access was blocked
- Public API documentation: https://commusicenter.com/developers
- The previous public endpoint returned HTTP 429 security blocks during live tests. It has been removed from interactive search and scheduled ingestion.
- It is not counted as an active Gigmate inventory source. Re-enable only after the provider restores an accessible documented endpoint and confirms reuse terms.

### 10. Nextkt — public concert marketplace and artist directory
- Developer documentation: https://developers.nextkt.com/reference/storefront/browse/
- Public endpoints, no credentials: `GET /storefront/events`, `GET /storefront/artists`, and `GET /storefront/artists/{id}/events`.
- Marketplace events support country, date, city, event-name text, category and artist ID filters. Page size is up to 200. The public artist directory returns artist IDs and names; the artist-events endpoint returns that artist's global upcoming listings.
- Gigmate resolves a named band through the artist directory first, then queries the artist's event pages. It also checks event titles as a fallback.
- Artist directory pages are shared-cached for 24 hours; artist event pages and marketplace searches for 12 hours. Cache keys use the artist ID or global query, not the visitor's city.
- Nextkt only exposes approved, public, on-sale events from live accounts using its marketplace. It is a useful supplementary source, not every gig worldwide.
- Gigmate currently keeps Nextkt results in the shared query cache and does not permanently mirror them into the event catalogue while redistribution terms are reviewed.

### Global artist search and repeat-search behaviour
- Named-artist searches now scan up to 20 Tickets.dev pages (up to 2,000 results when the provider reports that many), including Anywhere searches. Daily provider quota can still stop a scan early.
- TicketSea and Ticket Fairy artist-query cache keys no longer vary by city/country when Gigmate can filter those dimensions locally.
- Exact Gigmate search responses are saved in `gigmate_search_result_cache` for six hours. The provider result pages are saved in `gigmate_public_feed_cache` with source-specific TTLs. This means repeat visitors reuse the saved search response, and searches for the same band in other cities reuse global artist pages where supported.


### OpenAgenda — worldwide public cultural agendas (new, key required)
- Documentation: https://developers.openagenda.com/en/
- API v2: `GET https://api.openagenda.com/v2/agendas` and `GET /v2/agendas/{uid}/events`.
- A free public read-only API key is required. Store it only in Supabase as `OPENAGENDA_PUBLIC_API_KEY`, using the public `oa_pk_` key. Gigmate rejects secret `oa_sk_` keys.
- Agenda discovery is shared-cached for 24 hours; event feeds are shared-cached for 12 hours.
- Discovery includes a broad live-music search plus rock, indie and metal terms, alongside the current user search and city. Event classification also checks agenda title/description so local band shows are not rejected just because the event title does not literally say "rock" or "indie".
- During scheduled ingestion Gigmate limits each location to two selected agenda feeds and 100 events per agenda response, uses a reduced field list, and shares those results for 12 hours. Normal user searches can check up to four local agendas or six global agendas.
- Gigmate accepts only event records with a recognised reusable open licence (for example Etalab/Open Licence, CC BY, CC BY-SA, CC0 or ODC-BY). Unknown or more restrictive event licences are excluded.
- Each accepted event stores the licensor name and URL, licence name and URL, and the provider update timestamp. The result card displays this attribution/licence information.
- The API documents up to 1,000 read requests per minute and 500 MB/day. Its documentation estimates roughly 80,000 full event records at typical response sizes; Gigmate requests fewer fields and caps ingestion fan-out to keep usage controlled.
- The OpenAgenda integration is ready in the Edge Function but is not activated until the public read-only key is set as the Supabase secret `OPENAGENDA_PUBLIC_API_KEY`. The key must begin `oa_pk_`; secret keys beginning `oa_sk_` are rejected.
- Source coverage varies by agenda and country; it is not assumed to include every venue or independent gig.

### Goabase — worldwide psytrance and Goa parties (new, no key)
- API docs: https://www.goabase.net/en/api/party/
- Endpoint: `GET https://www.goabase.net/api/party/json/?limit=500`.
- Public read requires no account or API key. Goabase allows use and publishing of its event data provided the backlink to Goabase is retained.
- Gigmate keeps each event's original Goabase event page link and displays Goabase attribution.
- Global feed plus optional city-radius and artist/text searches are cached for 12 hours and shared across all visitors.
- This is a specialist psytrance/Goa/psychedelic electronic-party source. It contributes to electronic/dance and Psytrance searches, not rock or metal results.


### K-DJ.jp — worldwide live music and DJ event API (new, no key)
- API documentation: https://k-dj.jp/API.md
- Global event endpoint: `GET https://www.k-dj.jp/api/events.php`; DJ endpoint and directory are documented separately.
- Public API reads are free, require no API key and are rate-limited to 60 requests per minute per IP.
- The API documentation says public API users must credit K-DJ.jp. Gigmate shows K-DJ.jp on event cards and links to the original K-DJ event page; when the feed includes a ticket URL, the card can link directly to that ticket page.
- The global event feed is shared-cached for 12 hours in Supabase. It is fetched once for all Gigmate visitors rather than once for every searcher.
- The feed is converted from RSS and provides title, K-DJ event URL, description and publication/event timestamp. Gigmate parses the date/time, applies music/date/genre/location matching, and excludes obvious non-music listings.
- Live probe on 29 December 2026: 1,919 feed records were returned; 733 passed Gigmate's music-event normalisation filter; 711 matched a 14-day global search and were saved in the shared catalogue.
- Location metadata is incomplete in the upstream feed. At the last check, 56 of those 711 records had a parsed city, 25 had a country label, and those labels covered 27 cities across three countries. Gigmate leaves unknown locations blank rather than inventing them. The feed still contributes to global/Anywhere searches, but city-filtered coverage is lower.
- The feed currently exposes a short upcoming window (the live probe covered 29 December 2026 to 12 January 2027). Gigmate does not claim that this source provides a complete long-range tour calendar.


### Jazz Live — regional CC BY 4.0 music feeds (new, no API key)
- Developer documentation: https://clubgre2jazz.com/us/developers/
- Public JSON endpoints:
  - US: `https://clubgre2jazz.com/us/api/v1/events.json`
  - Canada: `https://clubgre2jazz.com/ca/api/v1/events.json`
  - UK: `https://clubgre2jazz.com/uk/api/v1/events.json`
  - France: `https://clubgre2jazz.com/fr/api/v1/events.json`
- All four live probes returned the documented `CC-BY-4.0` licence. Commercial reuse is permitted with attribution to the relevant Jazz Live regional feed.
- Gigmate uses a query-time read-through integration only. Each regional feed response is shared-cached in Supabase for 12 hours, so all Gigmate visitors share the same four upstream reads. The four responses are not bulk-copied into `gigmate_event_catalogue`.
- Each returned event retains its Jazz Live show-page URL, artist, title, venue, city, event date, and source style where supplied. Event cards show the Jazz Live regional attribution and CC BY 4.0 licence.
- Gigmate intentionally excludes photos, direct ticket URLs, ticket prices and third-party event descriptions from the feed response.
- Live probe on 29 December 2026: the four feeds contained 7,254 records; 6,637 were upcoming. A Jazz search for 29 December 2026 to 28 February 2027 matched 3,155 events across the four regional feeds. The combined first search page included 93 Jazz Live results alongside other providers.
- Coverage is limited to the four regions above. This is a specialist jazz/live-music source, not a worldwide general rock/pop/metal feed. The provider's documentation distinguishes normal cached API access from bulk imports or higher-volume integrations; Gigmate therefore keeps this as a 12-hour shared read-through source and does not bulk-import it.


## Event deduplication and retention

The database keeps provider-specific source rows so refreshes can update or withdraw the correct listing. Search results collapse rows sharing the same normalised artist/title, venue, city and date key. The returned gig includes active provider references, so a user can still reach an alternative official event or ticket page without seeing multiple copies of the same gig.

The scheduled `public.gigmate_cleanup_event_storage()` task runs daily. It removes catalogue gigs more than 30 days in the past, feed-cache snapshots older than 35 days and expired search-cache rows after a one-day grace period. It also trims old descriptions and removes invalid/non-HTTP image references. It does not delete user-created private/member events.

## Current volume objective

Gigmate's first target is at least 30,000 unique upcoming gigs, followed by a larger global inventory. Measure it using distinct active upcoming deduplicated search results, not by adding provider totals (which can include the same gig multiple times). A source's reported total, recurring event count or historical listing count is not automatically a unique upcoming Gigmate gig.
