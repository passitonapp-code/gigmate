# Gigmate event sources and coverage

Gigmate searches several public sources in parallel. No single open source is a complete worldwide concert database, so the app shows event counts and errors for each provider rather than claiming complete coverage.

## Commusic Center — paused

Gigmate's requests to the Commusic public endpoint received HTTP 429 responses with an anti-bot challenge ("This request requires a challenge to be completed"). That endpoint is therefore **not an active search source**. We have removed it from live searches rather than allowing it to dominate the results with a false empty response.

## One Ticket — public event listings

- Developer guide: https://oneticket.com.au/developers
- API: `GET https://oneticket.com.au/api/v1/events`
- Authentication: no API key and no sign-in.
- Search supports keywords, city, date range and cursor pagination.
- Public events only. The service documents a limit of 120 read requests per minute per network and response caching.
- Gigmate filters out classes, workshops and other non-performance activities. It includes only entries with clear live-music/performance signals or matching a specific artist query.
- This is a supplementary catalogue of events published through One Ticket, not a complete index of all events worldwide.

## Brisbane City Council — Brisbane music events

- Dataset: https://data.brisbane.qld.gov.au/explore/dataset/music-events/
- API: `GET https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/music-events/records`
- Authentication: no API key.
- Contains Brisbane music event titles, locations, start/end times, descriptions, costs, booking requirements and venue details.
- The dataset is based on Trumba's next 1,000 events and is refreshed daily by Brisbane City Council.
- The Explore API is requested in 100-record pages, with up to ten pages per search.
- Gigmate filters out classes, workshops and other non-performance activities, keeping concerts, gigs, bands, festivals and live music performances.
- Licence: Creative Commons Attribution 4.0. Attribution is shown on Gigmate event listings.
- Brisbane-only source. It is searched for Brisbane, Queensland, Australia and Anywhere queries.

## MALRO — open cultural-event data

- Website: https://malro.org/
- Source/API documentation: https://github.com/charnould/MALRO
- Public SQLite query endpoint: https://malro.org/sql/query?format=json
- Authentication: no API key.
- Gigmate uses a read-only query joining the `calendar` and `events` tables.
- Event data may include description, featured acts, schedule, city/country and booking link.
- MALRO contains only events entered by participating organisers and publishers; it is not a complete concert catalogue.

## Classical Concert Map — classical and opera

- Website and API documentation: https://classicalconcertmap.com/api-docs/
- Endpoint: `GET https://classicalconcertmap.com/api/concerts`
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
- On Gigmate, Anywhere includes the Victorian listings published by this guide; it does not mean LML covers the world.

## Nearby food and drink offers — OpenStreetMap

- Users press **Use my location** in Community and grant the browser location permission.
- Gigmate searches nearby pubs, bars, restaurants and cafes using the OpenStreetMap Overpass API.
- It displays happy-hour details only when the venue has mapped `happy_hours`, `happy_hours:kitchen` or related tags in OpenStreetMap.
- Many venues do not have offer information mapped. Those are shown as nearby venues with a link to search for current offers; Gigmate does not invent promotions or prices.
- Coordinates are sent to the nearby-search function for that request and are not saved to the user's profile or events.
- Nearby venue data is © OpenStreetMap contributors: https://www.openstreetmap.org/copyright
- Overpass service: https://overpass.private.coffee/

## Gigmate member-created events

Members can create public, invite-only or private events.

- Public events appear in public search and Community.
- Invite-only events are not visible to other users until they sign in and enter the password separately provided by the host.
- The host generates an invitation password and shares it separately from the event link. The password is never embedded in the link.
- Private events are visible only to their host.
- Exact addresses for private events are stored separately and protected by database Row Level Security.

## Optional integrations

Ticketmaster and SeatGeek integrations remain in the code as optional sources, but Gigmate does not require either provider and the current no-key sources operate without them. Do not add keys or rely on these integrations unless the provider actually approves access and the current commercial terms suit the project.

## Coverage limitations

The sources have different geographic strengths. One Ticket is a public catalogue of events listed through that platform. Brisbane City Council is Brisbane-only. Live Music Locator is Victoria-only. MALRO and Classical Concert Map depend on their own participating datasets. Commusic Center is currently paused because its public API is presenting an anti-bot challenge to Gigmate's server requests.

A city search with no results does not mean there are no gigs there. It means the connected public catalogues did not return an event matching the selected dates, artist, genre and location. Gigmate cannot guarantee every artist, independent venue or tour date worldwide.

Gigmate does not scrape ticketing platforms and does not use JamBase or Songkick. Check each provider's current terms and keep its attribution visible before monetising or redistributing event data.
