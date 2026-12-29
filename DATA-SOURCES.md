# Gigmate event data, sources and caching

## How search works

Gigmate uses a shared event catalogue in Supabase. Visitors search Gigmate's database first; they do not each receive a separate set of paid API requests. When the database has fresh matching rows, Gigmate returns those rows and checks the supplemental public feeds through a shared six-hour cache. When the catalogue has no fresh match, it also queries the primary ticket-event provider.

Results from supported sources are normalised into \`public.gigmate_event_catalogue\`, deduplicated, and reused by future searches. Provider query pages are shared in \`public.gigmate_public_feed_cache\`. This reduces repeated upstream requests, but it does not create a complete worldwide inventory or guarantee one-million-user capacity.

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

## Caching and storage

- Tickets.dev query pages: shared 12-hour cache.
- Ticket Fairy and Live Music Locator query results: shared six-hour cache.
- Normalised event records: saved to \`public.gigmate_event_catalogue\` with provider IDs and deduplication keys.
- Repeated searches use the central catalogue while matching records are fresh; supplemental public feeds are refreshed through the shared cache.
- Events are date-filtered in Gigmate and provider event IDs prevent repeat inserts.

Only the server-side Supabase Edge Function reads provider credentials. The website does not contain the Tickets.dev secret.

## Cost and scale limits

The Ticket Fairy and Live Music Locator public read endpoints do not require provider accounts or keys for the access described above. Tickets.dev remains subject to the account's current free allowance. These feeds have different geographic and event coverage and their public rate limits still apply.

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
- Gigmate does not permanently copy TicketSea data into its central event catalogue. Its public guidance recommends brief reuse of recent snapshots, and the underlying listing/artist/venue material remains subject to original provider rights.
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


### MALRO (open cultural event data)
- Public no-auth read-only SQLite API: https://malro.org/sql/query?query=...&format=json
- Query upcoming published music-related events only; use a short shared query cache and retain organiser/booking links.
- MALRO site content is CC BY 4.0 except where a record states otherwise. Gigmate credits MALRO and does not bulk mirror its database.
- Source: https://malro.org and https://github.com/charnould/malro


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
