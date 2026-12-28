# Gigmate event sources and coverage

## Ticketmaster Discovery API — major artist and touring events

- Website: https://developer.ticketmaster.com/
- API: `GET https://app.ticketmaster.com/discovery/v2/events.json`
- Authentication: a Ticketmaster developer API key stored in Supabase Edge Function Secrets as `TICKETMASTER_API_KEY`.
- Search supports artist/keyword, music classification, city or country, and date range.
- The public developer documentation states a default quota of 5,000 requests/day; Ticketmaster's FAQ gives a conservative rate limit of 2 requests/second.
- Source listings can include Ticketmaster and other platforms such as TicketWeb, Universe and Front Gate, depending on market.
- Ticketmaster's general API terms restrict deriving revenue from use/provision of the API except where separately permitted. Obtain written approval or an applicable commercial/affiliate arrangement before monetising placements or advertising associated with this feed. The terms also require appropriate visitor-data and advertising disclosure in the application's privacy policy or footer.
- Results are subject to Ticketmaster's API terms, supported markets and the inventory published by participating organisers. They are not a complete list of every live show.
- The API key is never sent to the browser; it is read only by the Supabase Edge Function.
- Ticketmaster usage is not enabled until the project owner adds the key in Supabase Dashboard > Edge Function Secrets.

## Commusic Center — international live-music listings

- Website and API documentation: https://commusicenter.com/developers
- Endpoint: `GET https://commusicenter.com/api/v1/events`
- Authentication: no API key required.
- Parameters: `city`, `limit` (maximum 50), and `offset`.
- Responses are cached for ten minutes by Gigmate; the API asks clients to keep request volume reasonable.
- Attribution: Gigmate links to Commusic Center data in the site footer.
- The API supports `offset` pagination, returning up to 50 listings per page. Gigmate now fetches up to three pages for a general Anywhere search and up to five pages for an artist/band search, or five pages for a city-specific artist search. Requests are cached for ten minutes per page to reduce repeated calls.
- The developer page describes this as a global dataset with upcoming events and city filtering. Coverage is based on its open-source inputs and is not guaranteed for every city or artist.
- The API documentation asks clients to keep request volume reasonable and requires a visible attribution link to Commusic Center. Automated access should use this API only; do not scrape the website.

## MALRO — open cultural-event data

- Website: https://malro.org/
- Source/API documentation: https://github.com/charnould/MALRO
- Public SQLite query endpoint: https://malro.org/sql/query?format=json
- Authentication: no API key.
- Gigmate uses a read-only SQLite query joining the `calendar` and `events` tables, with a result limit.
- Event data may include event name/description, featured acts, schedule, city/country, booking link and image.
- MALRO only contains events entered by participating organisers and publishers. Its open dataset is not a complete commercial concert or touring-artist feed.

## Classical Concert Map — classical and opera listings

- Website and API documentation: https://classicalconcertmap.com/api-docs/
- Endpoint: `GET https://classicalconcertmap.com/api/concerts`
- Authentication: no API key required.
- Gigmate uses this source only when a classical, orchestral, opera, chamber or choral genre is selected.
- Coverage is not complete and varies by country. Credit Classical Concert Map when using its listings.

## Live Music Locator — Victorian live-music listings

- Website: https://lml.live/
- API documentation: https://www.livemusiclocator.com.au/docs
- API base: https://api.lml.live
- Authentication: no API key for the public endpoint.
- Endpoint: `GET /gigs/query`
- Parameters: `location`, `date_from`, and `date_to`.
- The public unauthenticated date window is limited to seven days per request.
- This is a Victorian gig guide, not a worldwide source. Its documented region keys include Melbourne, Geelong/Bellarine, Goldfields, Great Ocean Road, High Country, the Murray, Grampians, Gippsland, Phillip Island, Daylesford/Macedon Ranges, Mornington Peninsula and Yarra Valley/Dandenong Ranges.
- `Anywhere` returns the published gig guide's covered Victorian listings only; it does not mean worldwide. Gigmate includes those listings as one regional source in the global search.
- Attribution: "Data courtesy of Live Music Locator: https://lml.live".

## Gigmate community event listings

Members can create public, invite-only or private events. Only published events with Public visibility appear in public search. Invite-only events require sign-in and redemption of an invitation code; private events are visible only to their host.

The exact address for a private event is held in a separate database table protected by Row Level Security. Public search does not query that table. An invited guest must be approved through the invitation function before the database permits them to read an invite-only event or its private address.

## Coverage limitations

Gigmate's no-key event sources are Commusic Center (global open feed, paginated), MALRO (open cultural listings), Classical Concert Map (classical only), and Live Music Locator (Victoria only), alongside events posted by Gigmate members. Ticketmaster and SeatGeek remain optional integrations and are not required or enabled unless approved API credentials are supplied.

No included source guarantees every gig or tour date worldwide. In particular, open feeds may not contain small venue shows, independently promoted gigs or every event in Tokyo, Singapore and other cities. A city search with no results does not prove that no gigs are taking place; it means the connected feeds did not return a matching listing for that date range.

Gigmate does not scrape ticketing platforms and does not use JamBase or Songkick. Search coverage depends on public data supplied by providers and on events submitted by Gigmate users.

Check each provider's current terms and attribution requirements before commercialising or redistributing provider data.


## SeatGeek Platform API — optional major-artist search

- Website: https://seatgeek.com/
- Developer portal: https://developer.seatgeek.com/
- API: `GET https://api.seatgeek.com/2/events`
- Authentication: a SeatGeek `client_id`, stored in Supabase Edge Function Secrets as `SEATGEEK_CLIENT_ID`. Do not put it in frontend code or GitHub.
- The API returns event, performer and venue data and supports concert-type, artist keyword, city/country and date filters.
- SeatGeek's published legacy API documentation describes the API as free and open, but the current API terms reserve the right to limit access, change availability or charge fees. No universal daily request quota is published in the documentation reviewed; do not assume unlimited use.
- Geographic coverage is strongest in the United States and Canada and is explicitly described as weaker internationally. It is a supplement, not a complete worldwide touring database.
- SeatGeek requires attribution wherever its content is displayed. Review the current [API terms](https://seatgeek.com/api-terms) before public launch or monetisation.
- This integration is optional and only runs after `SEATGEEK_CLIENT_ID` is configured.

Gigmate can combine SeatGeek (once configured), Ticketmaster (once configured), Commusic Center, MALRO, Classical Concert Map for classical searches, Live Music Locator for Victorian searches, and events posted by Gigmate members. Neither SeatGeek nor Ticketmaster is a mandatory dependency.


## Australia-wide optional source: Musick Live Music API

- Documentation: https://musick.com.au/developers/
- Data: upcoming Australian gigs and venues, with artist, city, date, venue and ticket-link fields; no international events.
- API paths: `GET /v1/gigs`, `GET /v1/venues` through its RapidAPI listing.
- Published pricing: Basic 100 requests/month free; Pro A$9.99/month for 10,000 requests/month; higher-volume paid plans are also listed.
- This is **not connected** to Gigmate. It would require a RapidAPI key and the provider's current host/terms to be confirmed. The free 100-request plan is not enough to be a dependable source for a public app with multiple users.
- Source: https://musick.com.au/developers/
