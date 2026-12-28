# Gigmate event sources and coverage

## MALRO — worldwide open cultural-event data

- Website: https://malro.org/
- Source/API documentation: https://github.com/charnould/MALRO
- Public SQLite query endpoint: https://malro.org/sql/query?format=json
- Authentication: public, no API key.
- Scope: events that cultural organisers/operators have published into the MALRO database.
- Data used: event name/description, featured acts, schedule, address/city/country, booking link and promotional image when supplied.
- Query method: read-only SQLite SELECT with a result limit. Gigmate makes no write requests to MALRO.

MALRO's own repository explains that its public dataset contains the `events`, `calendar` and `linked_to` tables and that the API accepts a read-only SQLite SELECT query. It also asks clients to include a LIMIT or paginate rather than overloading the service.

MALRO is a global open dataset, not a complete commercial concert or touring-artist feed. Gigmate searches it worldwide by default and can narrow it by city, region or country. A band's tour date will only appear if an organiser or publisher has entered it in MALRO.

## Live Music Locator — free open live-music feed

- Website: https://lml.live/
- API documentation: https://www.livemusiclocator.com.au/docs
- API base: https://api.lml.live
- Authentication: no API key for the public endpoint used here.
- Endpoint: `GET /gigs/query`
- Parameters: `location`, `date_from`, `date_to`.
- Public unauthenticated date window: seven days from `date_from` per request. Gigmate splits longer searches into seven-day chunks.
- Special location `anywhere`: all locations included in the provider's published gig guide, not every place where the service may hold draft/in-progress data.
- Attribution: "Data courtesy of Live Music Locator: https://lml.live".

Live Music Locator's public About page currently describes its focus as Fitzroy, Collingwood, St Kilda and Richmond in Melbourne, with an intention to expand across Victoria. This is one supplementary feed, not Gigmate's geographic boundary. Worldwide searches also check MALRO and Gigmate community listings. Geographic coverage may change; a city not listed by the provider may return no events.

## Gigmate community event listings

Users may create events from any location. Public visitors can filter community listings by location and genre. Only published events with Public visibility are shown in public community search. Invite-only events and private events do not appear in public search. Invite-only events require sign-in and redemption of a random invitation code.

The exact address for a private event is held in a separate database table protected by Row Level Security. Public search never queries that table. A guest must be approved through the invitation function before the database permits them to read an invite-only event or its private address.

## Limitations

The location field defaults to Anywhere. A specific location filters MALRO and community listings as well as being passed to Live Music Locator (which accepts provider location names such as `melbourne` or `goldfields`). Genre filtering uses provider genre tags, MALRO event type/description data where available, and the genre entered by Gigmate event hosts.

No included free source guarantees every gig or tour date worldwide. Search results depend on data supplied by providers and by Gigmate users. Gigmate does not scrape ticketing platforms and does not use JamBase or Ticketmaster.

Check the provider's current terms and attribution requirements before commercialising or redistributing provider data.
