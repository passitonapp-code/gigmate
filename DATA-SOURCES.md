# Gigmate event data and caching

## City event provider: AllEvents

Gigmate can use AllEvents for city-specific music searches when the server-side `ALL_EVENTS_API_KEY` secret is configured.

- Developer portal/API reference: https://developer.allevents.in/
- City resolver: `GET /v1/geo/city_suggestion`
- City event search: `GET /v1/events/list_es`
- Authentication: `X-API-Key` request header, sent only from the Supabase Edge Function.
- Filters used by Gigmate: resolved city, state/country, start/end dates, `category=music`, and an optional artist/keyword.
- The city endpoint returns up to 10 events per provider page. Gigmate reads successive pages in batches and shares cached results.
- The AllEvents trial advertises 100 credits, with no credit card, and includes city suggestions and city event listings. The global cross-city Events Search endpoint is a paid-plan feature and is not part of the free trial.
- Event records include event title, date/time, venue/city, ticket/event URLs and images where supplied. Coverage is what AllEvents indexes; it is not a guarantee of every independent pub gig or unlisted show.

### AllEvents one-time setup

1. Create a developer account at https://developer.allevents.in/.
2. Generate the free trial key.
3. In Supabase Project → Edge Functions → Secrets, add `ALL_EVENTS_API_KEY`.
4. Keep it server-side. Never place this key in browser code or a public GitHub file.

## Global fallback: Tickets.dev

Tickets.dev remains Gigmate's worldwide/Anywhere fallback when no city-specific AllEvents request applies or the AllEvents key is not configured.

- Product: https://tickets.dev/ticket-events-api
- API reference: https://tickets.dev/events-api
- Endpoint: GET https://api.tickets.dev/v1/events
- Authentication: one API key in the x-api-key header.
- Search: artist, event name, venue, city, marketplace event URL or event ID.
- Filters: date window, marketplace source and page/page size.
- Page size: up to 100 events.
- Coverage: the provider documents more than one million upcoming events indexed across 12 major ticket marketplaces, including Ticketmaster, StubHub, SeatGeek, TickPick, Vivid Seats, Gametime, Viagogo, GoTickets, Paciolan, Telecharge, Broadway Direct and Cirque du Soleil. Coverage is for events indexed from these marketplaces, not every independent pub gig or unlisted show.
- The catalogue returns the event name, venue, city/country, date/time, performers and source marketplace URLs. It does not include ticket prices or inventory.
- Cost: Tickets.dev states that catalogue reads require an API key but are free and never consume paid capture credits. Gigmate only uses /v1/events; paid capture endpoints are not called.

### Tickets.dev setup

1. Create an account/key at https://tickets.dev.
2. In Supabase Project → Edge Functions → Secrets, add `TICKETS_DEV_API_KEY`.
3. Keep the key server-side. Never put it in app.js, index.html or supabase-config.js.

### Shared result cache

- Table: public.gigmate_public_feed_cache.
- Rolling-year event pages are cached by normalized query and page for 12 hours; date filters are applied locally, so visitors choosing different dates share the same raw pages.
- Cache rows are shared by every Gigmate visitor, not stored separately in each browser.
- Normal event browsing requests 100 events at a time.
- A genre search scans up to 20 cached/provider pages (2,000 events) for the selected date and location before applying Gigmate's text/artist genre matcher.
- Tickets.dev does not currently return a structured music genre/category field. Rock and Classic Rock matching uses event/performer text and a curated list of well-known classic-rock acts; it cannot classify every unknown act perfectly.
- The free Tickets.dev account used for Gigmate reported a 2,500 event-record daily catalogue allowance. Check GET /v1/usage for the current account value. Once exhausted, fresh event pages wait until 00:00 UTC; results already in Gigmate's 12-hour shared cache remain available.

## Retired providers

The following sources have been removed from active Gigmate event search. The following sources are not active search providers:

- Live Music Locator (Victoria/Melbourne).
- Commusic Center (server requests returned HTTP 429 in Gigmate's deployment environment).
- Headliner public city feeds (the live probe returned no usable event records for Melbourne/London).
- One Ticket (limited catalogue).
- Brisbane City Council calendar/music feeds (Brisbane-only).
- OpenWeb Ninja and Musick RapidAPI (paid-key services not required by the current design).
- StungEvents (now renamed Svents; old API endpoints returned HTTP 410; Svents' terms restrict reuse to personal/non-commercial unless written permission is granted).
- Gigora public JSON endpoint (HTTP 402 payment required in the live probe).
- Classical Concert Map (not part of the general global gig search).
- OpenStreetMap Overpass (retired for food/drink specials after intermittent HTTP 504/406 and timeouts).

## Food and drink specials

Gigmate's Community specials search is connected to the Happy Hour Almanac data API:

- API city registry: https://happyhouralmanac.com/api/cities
- Venue/offer endpoint: https://happyhouralmanac.com/api/cities/{country_code}/{city_slug}/venues
- The API returns venue names, areas/suburbs, addresses, official website/source links and structured offer records.
- Gigmate displays the venue and actual offer inside the app, including price, serving, schedule, conditions, source-check date and the official venue/source link.
- Only offers marked official, not due for recheck, with valid dates and a secure official source URL are displayed.
- Supabase Edge Function: search-nearby-specials (version 12); shared result cache: six hours.
- The current Australian city registry includes Melbourne, Sydney, Brisbane, Perth, Adelaide and Gold Coast. The directory has broader international coverage; use the city registry to check available locations.
- Suburb aliases are mapped to their indexed metro city and area where available. If a suburb isn't found, enter its nearest supported city.
- The feed contains published offers, not every venue in every suburb. A zero-result response means no qualifying offer was returned for that location/page; Gigmate does not fill gaps with search links or invented deals.

## Member-created events

Members can create public, invite-only or private events. Invite-only events require the host's password; the password is not embedded in the invite link. Exact addresses are held separately and protected by Row Level Security.

## Coverage limitations

Tickets.dev indexes major ticketing marketplaces, not every event published on the open web. Independent pub gigs, local community shows and events without supported ticket listings may be absent. The global search is not city-specific, but its event coverage still depends on the catalogue provider.