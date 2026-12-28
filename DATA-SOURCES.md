# Gigmate event sources, caching and specials

Gigmate's default gig search uses free public data feeds. It does not require a Ticketmaster developer account, OpenWeb Ninja key or Musick RapidAPI key.

## Commusic Center — free music events API

- Developer page: https://commusicenter.com/developers
- Endpoint: `GET https://commusicenter.com/api/v1/events`
- Authentication: no API key; CORS-enabled.
- Parameters: `city`, `limit` (up to 50), `offset`.
- The provider describes the dataset as upcoming live-music events refreshed nightly, with CDN caching.
- Gigmate requests up to 100 events for a city and up to 200 for an Anywhere search, then applies the selected artist, genre and date filters locally.
- Shared dataset cache: 6 hours in Supabase. Searches with different artist/date/genre filters reuse the cached city/global dataset.
- Attribution is required. Gigmate links the Commusic Center label to https://commusicenter.com/data. Underlying data terms and attribution remain applicable.

## Headliner — free regional event feeds

- Feed guide: https://headliner.guide/brisbane/feeds
- JSON endpoint pattern: `https://headliner.guide/api/feeds/v1/headliner-{city}/events.json`
- Authentication: no API key.
- Supports `from`, `to`, `type`, `genre`, `venue`, `limit` and `page`. Feed pages support up to 200 events.
- The regional JSON feeds are built from participating venues' own calendars. They may have fewer events than Headliner's website/embeds, particularly in some cities. A zero-result JSON feed does not mean the city has no gigs.
- Gigmate uses supported city feeds and caches each regional catalogue for 2 hours.
- Every event retains a visible Headliner attribution link.
- Coverage varies by city; the feed is not a complete worldwide tour database.

## One Ticket — public event API

- Developer guide: https://oneticket.com.au/developers
- Endpoint: `GET https://oneticket.com.au/api/v1/events`
- Authentication: no key or sign-in; public events only.
- Supports keyword, city, date range, limit and cursor pagination.
- The provider documents 120 reads/minute per network and response caching.
- Gigmate fetches generic city/global event pages and applies artist, genre and date filters locally. Feed datasets are shared-cached for 1 hour.
- Private, unlisted and password-protected events are not returned by this API.

## Brisbane City Council — music dataset

- Dataset: https://data.brisbane.qld.gov.au/explore/dataset/music-events/
- API: `https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/music-events/records`
- Authentication: no API key.
- Brisbane-only source, used only for Brisbane searches.
- Gigmate reads up to five 100-record pages and caches the result for 24 hours.
- Licence: Creative Commons Attribution 4.0.

## Live Music Locator — Victoria

- Website and API documentation: https://lml.live/ and https://www.livemusiclocator.com.au/docs
- Endpoint: `GET https://api.lml.live/gigs/query`
- Authentication: no API key.
- Victoria-only coverage. Each request is limited to a seven-day date window.
- Gigmate queries at most four weekly windows (28 days) in parallel and caches each window for 12 hours. This deliberately avoids the old behaviour of making up to 52 sequential requests on a one-year date search.
- Searches outside the source's Victoria coverage do not use this feed.

## Classical Concert Map — selected classical searches

- Documentation: https://classicalconcertmap.com/api-docs/
- No API key. Used only when a classical/orchestral/opera/chamber/choral genre is selected.
- Coverage varies by country and participating concert listings.

## Shared public-feed cache

- Table: `public.gigmate_public_feed_cache`.
- Created by `supabase/migrations/002_gigmate_public_feed_cache.sql`.
- Row Level Security is enabled and direct access is revoked from `anon` and `authenticated`. Only the Edge Function's Supabase secret key accesses it.
- Provider datasets are keyed by source and region/city, not by artist or genre. Different users and different search filters reuse the same stored result until its refresh window expires.
- This makes repeat searches substantially cheaper and reduces provider rate-limit pressure. A first search for a new city still needs to fetch its feed, and free sources do not promise complete coverage or unlimited use.

## Food and drink specials

Gigmate no longer queries public OpenStreetMap Overpass mirrors for specials. Those mirrors were timing out and OpenStreetMap generally does not contain actual restaurant promotions, menu prices or current deal times.

The Community page now provides location-based live search links:
- Google Maps search for nearby food and drink offers.
- Google Search for happy hours and meal specials.
- Search shortcuts for I'm Keen (https://imkeen.com.au/), Eat Drink Cheap (https://www.eatdrinkcheap.com.au/) and The Happiest Hour (https://thehappiesthour.com/).

These links open current third-party search results. They are not imported Gigmate offers, and Gigmate does not claim that a promotion is verified or still active unless its source confirms it. A future in-app offers catalogue should use venue-owned or explicitly reusable promotion feeds, or specials posted by verified venues.

## Gigmate member-created events

Members can create public, invite-only or private events.

- Public events appear in public search and Community.
- Invite-only events are not listed in public search or Community. The host generates a password, sees it when it is created, and shares it separately from the invitation link.
- Guests must sign in and enter the password before event details can be read. The password is never embedded in the link.
- Private events are visible only to their host.
- Exact addresses for private events are stored separately and protected by database Row Level Security.

## Retired or optional sources

- OpenWeb Ninja Events: not enabled; no key is needed for the default event search.
- Musick RapidAPI: not enabled; no key is needed for the default event search.
- Ticketmaster and SeatGeek: not active integrations and not required.
- StungEvents: legacy endpoint returned HTTP 410; do not use.
- MALRO: removed from active event sources after its public SQL endpoint returned HTTP 400.
- Overpass/OpenStreetMap specials lookup: retired due intermittent timeouts and lack of real promotion data.
- Commusic Center is queried through its documented API only; Gigmate does not scrape its website.

## Coverage limitations

A city search with no results does not mean there are no gigs there. It means the public feeds connected to Gigmate did not return a matching listing for the selected location, filters and dates. Headliner's JSON feed depends on participating venue calendars, One Ticket only returns events published on its platform, and Commusic's data depends on its source coverage. Gigmate cannot guarantee every artist, independent venue or tour date worldwide.
