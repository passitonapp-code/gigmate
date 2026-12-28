# Gigmate event sources and coverage

## Commusic Center — international live-music listings

- Website and API documentation: https://commusicenter.com/developers
- Endpoint: `GET https://commusicenter.com/api/v1/events`
- Authentication: no API key required.
- Parameters: `city`, `limit` (maximum 50), and `offset`.
- Responses are CDN-cached for five minutes; the API asks clients to keep request volume reasonable.
- Attribution: Gigmate links to Commusic Center data in the site footer.
- Gigmate requests one page of up to 50 listings per search to avoid unnecessary concurrent requests.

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
- Endpoint: `GET https://www.classicalconcertmap.com/api/concerts`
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
- The source's published gig guide is focused on Melbourne/Victoria, so Gigmate only queries it for Victorian locations.
- Attribution: "Data courtesy of Live Music Locator: https://lml.live".

## Gigmate community event listings

Members can create public, invite-only or private events. Only published events with Public visibility appear in public search. Invite-only events require sign-in and redemption of an invitation code; private events are visible only to their host.

The exact address for a private event is held in a separate database table protected by Row Level Security. Public search does not query that table. An invited guest must be approved through the invitation function before the database permits them to read an invite-only event or its private address.

## Coverage limitations

Gigmate currently combines Commusic Center's international live-music feed, MALRO's open cultural-event database, Classical Concert Map for classical searches, Live Music Locator for Victorian searches, and events posted by Gigmate members.

No included source guarantees every gig or tour date worldwide. In particular, the international feeds may not contain small venue shows, independently promoted gigs or every event in Tokyo and other cities. A city search with no results does not prove that no gigs are taking place; it means the connected feeds did not return a matching listing for that date range.

Gigmate does not scrape ticketing platforms and does not use JamBase or Ticketmaster. Search coverage depends on public data supplied by the providers and on events submitted by Gigmate users.

Check each provider's current terms and attribution requirements before commercialising or redistributing provider data.
