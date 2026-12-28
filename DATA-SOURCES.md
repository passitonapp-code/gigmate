# Gigmate event sources and coverage

Gigmate merges public event listings from multiple sources. Search results are filtered by date, location, genre and (where available) artist/title. No single public feed is a complete worldwide gig database.

## Commusic Center — browser-based global feed

- Public endpoint: `GET https://commusicenter.com/api/v1/events`
- The website requests paginated results directly from the visitor's browser, using the source's CORS-enabled public endpoint.
- A city search first uses the city parameter. If that returns no matching events, Gigmate retries its global pages and applies the city filter locally.
- Requests may still be unavailable or challenged by the provider. Gigmate catches provider failures and continues with its other sources.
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
- Brisbane-only source, queried for Brisbane, Queensland and Australia searches.
- Licence: Creative Commons Attribution 4.0.

## MALRO — open cultural-event data

- Website: https://malro.org/
- Source/API documentation: https://github.com/charnould/MALRO
- Public SQLite query endpoint: https://malro.org/sql/query?format=json
- Authentication: no API key.
- Gigmate uses a read-only query joining the `calendar` and `events` tables, with a capped result set.
- The query is URL-encoded with percent-encoded spaces as required by MALRO's SQLite endpoint.
- Event data may include descriptions, featured acts, schedules, city/country and booking links.
- MALRO contains only events entered by participating organisers and publishers; it is not a complete concert catalogue.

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
- Gigmate includes the feed in Anywhere searches for the events it publishes; this does not mean LML covers the world.

## Headliner — venue-calendar music feeds

- Feed documentation: https://headliner.guide/melbourne/feeds
- The JSON feed is free to use without an API key and supports city, date, music type and genre filters.
- Gigmate queries the regional feed for supported cities including Brisbane, Melbourne, Sydney, Perth, Auckland, London, Dublin, Oslo, Berlin, Amsterdam, Prague, Hamburg, Toronto, Montreal, Vancouver, Brussels, Stockholm, Munich, Vienna, Atlanta, Paris and selected other listed cities.
- The structured JSON feed contains shows from venues' own calendars, which can be fewer than Headliner's full website embed. Headliner requires visible credit and a link on each event; Gigmate links to the Headliner event page.
- The provider refreshes feeds every few hours. It is a regional supplement, not a universal worldwide concert database.

## Optional international integration — Ticketmaster Discovery API

- Developer portal: https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/
- Endpoint: `GET https://app.ticketmaster.com/discovery/v2/events.json`
- Requires a Ticketmaster developer API key stored as the Supabase Edge Function secret `TICKETMASTER_API_KEY`.
- Gigmate's integration supports music events and city/country searches. The provider documents a default allowance of 5,000 requests per day.
- A key is not currently configured in Gigmate. The app reports this to the user because it is the broad international source needed for genuinely global searches. The developer portal documents a default quota of 5,000 API calls per day and 5 requests per second. Do not put the key in website JavaScript or a public GitHub file.

SeatGeek is also retained as an optional integration but is not required for the no-key feeds.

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
