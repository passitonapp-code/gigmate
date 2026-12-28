# Gigmate event data and caching

## One global event provider: Tickets.dev

Gigmate's only external gig-search provider is the Tickets.dev unified event catalogue.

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

### One-time setup

1. Create an account/key at https://tickets.dev.
2. In Supabase Project → Edge Functions → Secrets, add TICKETS_DEV_API_KEY.
3. Keep the key server-side. Never put it in app.js, index.html or supabase-config.js.

### Shared result cache

- Table: public.gigmate_public_feed_cache.
- The event function stores the raw result under a normalized global search phrase.
- Each query cache expires after 12 hours.
- Cache rows are shared by every Gigmate visitor, not stored separately in each browser.
- Date, city/country and genre filters are applied locally after retrieving the cached global results.
- The search requests one page of up to 100 events per query and does not capture inventory/prices or call any paid endpoint.

The public sandbox key (tk_test_sandbox) checks the API response envelope. In Gigmate's CI it returned HTTP 200 with a valid events[] array but no fixture events, so it does not test live event matching. Real results require a live Tickets.dev key.

## Retired providers

The following sources have been removed from active Gigmate event search. There are no city-specific or Melbourne-only API fallbacks:

- Live Music Locator (Victoria/Melbourne).
- Commusic Center (server requests returned HTTP 429 in Gigmate's deployment environment).
- Headliner regional feeds (not consistent across the required cities).
- One Ticket (limited catalogue).
- Brisbane City Council calendar/music feeds (Brisbane-only).
- OpenWeb Ninja and Musick RapidAPI (paid-key services not required by the current design).
- StungEvents (now renamed Svents; old API endpoints returned HTTP 410).
- Gigora public JSON endpoint (HTTP 402 payment required in the live probe).
- Classical Concert Map (not part of the general global gig search).
- OpenStreetMap Overpass (retired for food/drink specials after intermittent HTTP 504/406 and timeouts).

## Food and drink specials

Gigmate's specials page does not call Overpass. It allows a visitor to enter a suburb/city or use geolocation and opens current map searches and directory searches for food and drink offers.

Searches are links to third-party results, not imported or verified Gigmate promotions. A future in-app offers catalogue should be sourced from venue-owned offers or a feed that explicitly permits reuse.

## Member-created events

Members can create public, invite-only or private events. Invite-only events require the host's password; the password is not embedded in the invite link. Exact addresses are held separately and protected by Row Level Security.

## Coverage limitations

Tickets.dev indexes major ticketing marketplaces, not every event published on the open web. Independent pub gigs, local community shows and events without supported ticket listings may be absent. The global search is not city-specific, but its event coverage still depends on the catalogue provider.