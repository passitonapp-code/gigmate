# Gigmate event sources and coverage

Gigmate merges public event listings from multiple sources. Search results are filtered by date, location, genre and (where available) artist/title. No single public feed is a complete worldwide gig database.

## Commusic Center — browser-based supplementary feed (unreliable)

- Public endpoint: `GET https://commusicenter.com/api/v1/events`
- The website requests paginated results directly from the visitor's browser, using the source's CORS-enabled public endpoint.
- A city search first uses the city parameter. If that returns no matching events, Gigmate retries its global pages and applies the city filter locally.
- The live endpoint has returned HTTP 429 anti-bot challenges during Gigmate checks. Gigmate catches provider failures and continues with its other sources; do not count this as a dependable global source.
- This is a supplementary event feed, not a guarantee of complete worldwide coverage.

## One Ticket — public event listings

- Developer guide: https://oneticket.com.au/developers
- API: `GET https://oneticket.com.au/api/v1/events`
- Authentication: no API key and no sign-in.
- Search supports keywords, city, date range and cursor pagination.
- Public events only. The service documents a limit of 120 read requests per minute per network and response caching.
- Gigmate recognises the API's `start_at`, `startAt`, `start`, `starts_at` and related date fields.
- This is a supplementary catalogue of events published through One Ticket, not a complete index of all events worldwide.

## Brisbane City Council — music events and full calendar

- Music dataset: https://data.brisbane.qld.gov.au/explore/dataset/music-events/
- Full events dataset: https://data.brisbane.qld.gov.au/explore/dataset/brisbane-city-council-events/
- API: `GET https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/{dataset}/records`
- Authentication: no API key.
- The music dataset is based on Trumba's next 1,000 events and is refreshed daily.
- The full Council calendar is a wider event catalogue and can contain concerts, performances and festivals alongside non-music activities. Gigmate filters it for likely live-music performances.
- Records are requested in 100-record pages. The music dataset is limited to ten pages; the full calendar to twenty pages.
- Brisbane-only source, queried only when the search location names Brisbane. It is excluded from Anywhere and Australia searches.
- Licence: Creative Commons Attribution 4.0.

## MALRO — temporarily disabled

- Website: https://malro.org/
- Source/API documentation: https://github.com/charnould/MALRO
- Gigmate's documented public SQL query returned HTTP 400 during live checks, so this source has been removed from the active provider list until its API accepts the query again.
- It is not counted as a working event source and currently contributes no events.

## Classical Concert Map — classical and opera

- Website and API documentation: https://classicalconcertmap.com/api-docs/
- Authentication: no API key.
- Used for classical, orchestral, opera, chamber and choral searches.
- Coverage varies by country and is not complete.

## Live Music Locator — Victorian live music

- Website: https://lml.live/
- API documentation: https://www.livemusiclocator.com.au/docs
- Endpoint: `GET https://api.lml.live/gigs/query`
- Authentication: no API key for the public endpoint.
- The public API limits each date window to seven days per request.
- This is a Victorian gig guide, not a worldwide source. Its covered regions include Melbourne, Geelong/Bellarine, Goldfields, Great Ocean Road, High Country, Murray, Grampians, Gippsland, Phillip Island, Daylesford/Macedon Ranges, Mornington Peninsula and Yarra Valley/Dandenong Ranges.
- Gigmate only includes this feed for searches in its Victorian coverage. It is excluded from Anywhere and Australia searches.

## Headliner — venue-calendar music feeds

- Feed documentation: https://headliner.guide/melbourne/feeds
- The JSON feed is free to use without an API key and supports city, date, music type and genre filters.
- Gigmate queries the regional feed for supported cities including Brisbane, Melbourne, Sydney, Perth, Auckland, London, Dublin, Oslo, Berlin, Amsterdam, Prague, Hamburg, Toronto, Montreal, Vancouver, Brussels, Stockholm, Munich, Vienna, Atlanta, Paris and selected other listed cities.
- The structured JSON feed contains shows from venues' own calendars, which can be fewer than Headliner's full website embed. Headliner requires visible credit and a link on each event; Gigmate links to the Headliner event page.
- The provider refreshes feeds every few hours. It is a regional supplement, not a universal worldwide concert database.

## Retired providers

- **StungEvents** — the former public API endpoint now returns HTTP 410 and explicitly says the service has moved to Svents and the API was not carried over. Do not use the old `api.stungevents.com` endpoints.
- **Ticketmaster and SeatGeek** — not active integrations and not required for setup.

## Musick — Australian live-music API

- Developer page and API documentation: https://musick.com.au/developers/
- API endpoint: `GET https://tsn.p.rapidapi.com/v1/gigs`
- Filters documented by the provider: city, date range, artist and venue. Gigmate currently fetches one page of up to 100 gigs and applies the selected artist/genre/date/location filters locally.
- The provider advertises more than 11,000 upcoming Australian gigs across more than 4,600 venues. The feed is Australia-only, refreshed nightly and best-effort; it does not replace the international event search.
- Authentication: RapidAPI account and API key. The gateway host was verified as `tsn.p.rapidapi.com`; an unauthenticated probe returned RapidAPI's expected HTTP 401 invalid-key response.
- Save the key only in Supabase Edge Function secrets as `MUSICK_RAPIDAPI_KEY`. Do not put it in the website or GitHub.
- Published limits: Basic Free 100 requests/month; Pro $9.99/month for 10,000 requests; higher plans are available. Confirm current plan pricing at signup.
- Use the official API only; do not scrape the Musick website.

## OpenWeb Ninja — optional international event search

- API: https://www.openwebninja.com/api/real-time-events-search
- Endpoint: `GET https://api.openwebninja.com/realtime-events-data/search-events`
- Authentication: API key sent in the `x-api-key` request header. Store it only as the Supabase Edge Function secret `OPENWEBNINJA_API_KEY`; never put it in browser JavaScript or GitHub.
- Gigmate builds an event-style search query from the selected artist/keyword, genre, location and date range, then enforces the selected dates and filters locally.
- This API reads Google's Events feature. Since August 2026 the Google Events carousel is capped at 10 cards per query, has no pagination, and does not render in every country. Search wording also affects whether Google returns the carousel. It is therefore a supplementary search source, not a complete worldwide gig catalogue.
- Current published pricing: Free Basic is US$0 with 50 requests per month and a hard limit; Pro is US$25/month for 10,000 requests, with metered overage. Prices and limits can change. The free tier is suitable for testing, not high-volume public use.
- The API provider's terms permit commercial use of API data subject to the scope of its rights, but also make the app operator responsible for complying with the original source's terms and third-party rights. Review the terms before monetising or redistributing event content.
- The API requires an OpenWeb Ninja account and key. This is a separate provider and is not a Ticketmaster integration.

## Ticketmaster / SeatGeek

- Neither provider is enabled in Gigmate's active event-search configuration.
- Ticketmaster is not a setup requirement. Do not create a Ticketmaster developer account or add a `TICKETMASTER_API_KEY` for this project.
- SeatGeek is not enabled because it needs separate credentials and is not a suitable worldwide catalogue.

## Nearby food and drink offers — OpenStreetMap

- Users press **Use my location** in Community and grant browser location permission.
- Gigmate searches nearby pubs, bars, restaurants and cafes using the OpenStreetMap Overpass API, with a second global mirror as a fallback if the first endpoint fails.
- It returns only venues with mapped offer tags: `happy_hours`, `happy_hours:kitchen`, related special descriptions, `daily_specials`, `specials`, or `lunch:specials`.
- Where the map data supplies it, Gigmate displays the food/drink offer description, the days and times, the venue address and a direct map link. It also opens any published menu URL recorded for the venue.
- OpenStreetMap's `happy_hours` is a time range for discounted drinks and uses the same day/time syntax as `opening_hours`; `happy_hours:kitchen` records a food happy-hour period. The `lunch:specials` tag indicates discounted lunch offers. These tags are not present for most businesses, so coverage remains incomplete.
- The Overpass public service can rate-limit or become unavailable. Gigmate respects HTTP 429 / Retry-After responses and temporarily stops further map requests rather than switching mirrors to evade a limit.
- When the map service has no data or is unavailable, Community provides links to public Australian specials directories including I'm Keen, Eat Drink Cheap and The Happiest Hour. These are outbound links, not imported Gigmate listings; no public data-feed API or reuse permission was confirmed.
- Exact menu items and prices are only displayed when a venue has actually mapped them. Gigmate does not invent promotions or prices.
- Coordinates are sent to the nearby-search function for that request and are not saved to the user's profile or events.
- Nearby venue data is © OpenStreetMap contributors: https://www.openstreetmap.org/copyright

## Gigmate member-created events

Members can create public, invite-only or private events.

- Public events appear in public search and Community.
- Invite-only events are not listed in public search or Community. The host generates a password, sees it when it is created, and shares it separately from the invitation link.
- Guests must sign in and enter the password before event details can be read. The password is never embedded in the link.
- Private events are visible only to their host.
- Exact addresses for private events are stored separately and protected by database Row Level Security.

## Advertising and community specials

- The banner and advertising enquiry form open a pre-filled Gmail draft to `passitonapp@gmail.com`. The person submitting the form must press **Send** in Gmail; the website does not send email automatically.
- Authenticated owner enquiries can also be stored in Gigmate's private owner inbox.
- Community no longer allows members to post venue specials. Nearby offers are discovered with **Use my location** instead.

## Coverage limitations

One Ticket covers listings published through its platform. Brisbane City Council is Brisbane-only. Live Music Locator is Victoria-only. MALRO and Classical Concert Map depend on their own participating datasets. Commusic Center is a supplementary global feed and can be unavailable or incomplete. Ticketmaster is optional until the owner adds a developer key.

A city search with no results does not mean there are no gigs there. It means the connected public catalogues did not return a matching listing for the selected dates, artist, genre and location. Gigmate cannot guarantee every artist, independent venue or tour date worldwide.

Gigmate does not scrape ticketing platforms and does not use JamBase or Songkick. Check each provider's current terms and keep its attribution visible before monetising or redistributing event data.
