const today = new Date().toISOString().slice(0, 10);
const addDays = (date: string, days: number) => {
  const value = new Date(date + "T00:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
const oneYear = addDays(today, 365);
const lmlEnd = addDays(today, 6);
const supabaseUrl = "https://zwkwvvgjuqqtsvztsthm.supabase.co";
const publishableKey = "sb_publishable_ig9puyn6qRlZHpLdP5nn9Q_MNxp0wed";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error("SMOKE TEST FAILED: " + message);
}
async function readJson(response: Response, label: string): Promise<any> {
  const body = await response.text();
  try { return JSON.parse(body); }
  catch { throw new Error(label + " returned non-JSON HTTP " + response.status + ": " + body.slice(0, 500)); }
}

console.log("Public event-source API probes");
console.log("\nTicketSea public worldwide music API probes");
async function probeTicketSea(label: string, query: string, city: string, country: string): Promise<any> {
  const url = new URL("https://ticketsea.com/api/v1/events");
  if (query) url.searchParams.set("query", query);
  if (city) url.searchParams.set("city", city);
  if (country) url.searchParams.set("country", country);
  url.searchParams.set("kind", "music");
  url.searchParams.set("from", today);
  url.searchParams.set("to", oneYear);
  url.searchParams.set("limit", "10");
  url.searchParams.set("offset", "0");
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)" },
    signal: AbortSignal.timeout(30000)
  });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); }
  catch { throw new Error("TicketSea " + label + " HTTP " + response.status + " non-JSON: " + body.slice(0, 1000)); }
  assert(response.ok, "TicketSea " + label + " returned HTTP " + response.status);
  const rows = Array.isArray(payload?.events) ? payload.events :
    Array.isArray(payload?.items) ? payload.items :
    Array.isArray(payload?.data?.events) ? payload.data.events : [];
  console.log("TicketSea " + label + ": HTTP " + response.status +
    " · keys=" + JSON.stringify(Object.keys(payload || {})) +
    " · count=" + rows.length +
    " · pagination=" + JSON.stringify({
      total:payload?.total ?? payload?.meta?.total ?? payload?.pagination?.total,
      nextOffset:payload?.nextOffset ?? payload?.pagination?.nextOffset,
      hasMore:payload?.hasMore ?? payload?.pagination?.hasMore,
      scanLimited:payload?.scanLimited,
      listingUpdatedAt:payload?.listingUpdatedAt
    }) +
    " · sample=" + JSON.stringify(rows.slice(0, 2)).slice(0, 3000));
  return payload;
}
try {
await probeTicketSea("Darwin AU", "", "Darwin", "AU");
const ticketSeaMelbourne = await probeTicketSea("Melbourne AU", "", "Melbourne", "AU");
await probeTicketSea("London GB", "", "London", "GB");
await probeTicketSea("Paris FR", "", "Paris", "FR");
await probeTicketSea("New York US", "", "New York", "US");
await probeTicketSea("Metallica Anywhere", "Metallica", "", "");
await probeTicketSea("Anywhere all music", "", "", "");
const ticketSeaSample = ticketSeaMelbourne?.events?.[0];
if (ticketSeaSample?.slug) {
  const detailResponse = await fetch("https://ticketsea.com/api/v1/events/" + encodeURIComponent(ticketSeaSample.slug), {
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)" },
    signal: AbortSignal.timeout(30000)
  });
  const detail = await readJson(detailResponse, "TicketSea event detail");
  console.log("TicketSea event detail: HTTP " + detailResponse.status +
    " · keys=" + JSON.stringify(Object.keys(detail || {})) +
    " · dataKeys=" + JSON.stringify(Object.keys(detail?.event || detail?.data || {})) +
    " · sample=" + JSON.stringify(detail?.event || detail?.data || detail).slice(0, 2500));
  assert(detailResponse.ok, "TicketSea event detail returned HTTP " + detailResponse.status);
}

} catch (error) {
  console.log("TicketSea API probe unavailable to this test runner: " + String(error).slice(0, 1000));
}

console.log("\nNextkt public no-key marketplace event probes");
async function probeNextkt(label: string, city: string, country: string, q: string): Promise<any> {
  const url = new URL("https://api-partners.nextkt.com/storefront/events");
  if (country) url.searchParams.set("country", country);
  if (city) url.searchParams.set("city", city);
  if (q) url.searchParams.set("q", q);
  url.searchParams.set("category", "concert");
  url.searchParams.set("from", today);
  url.searchParams.set("to", oneYear);
  url.searchParams.set("limit", "50");
  url.searchParams.set("page", "1");
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)" },
    signal: AbortSignal.timeout(30000)
  });
  const payload = await readJson(response, "Nextkt " + label);
  assert(response.ok, "Nextkt " + label + " returned HTTP " + response.status);
  const rows = Array.isArray(payload?.events) ? payload.events :
    Array.isArray(payload?.data?.events) ? payload.data.events : [];
  console.log("Nextkt " + label + ": HTTP " + response.status +
    " · keys=" + JSON.stringify(Object.keys(payload || {})) +
    " · count=" + rows.length +
    " · sample=" + JSON.stringify(rows.slice(0, 3)).slice(0, 3200));
  return payload;
}
const nextktCategoriesResponse = await fetch("https://api-partners.nextkt.com/public/event-categories", {
  headers: { "Accept": "application/json" },
  signal: AbortSignal.timeout(30000)
});
const nextktCategories = await readJson(nextktCategoriesResponse, "Nextkt categories");
console.log("Nextkt concert categories: HTTP " + nextktCategoriesResponse.status +
  " · " + JSON.stringify(nextktCategories?.categories || nextktCategories).slice(0, 1200));
await probeNextkt("Darwin AU concerts", "Darwin", "AU", "");
await probeNextkt("Melbourne AU concerts", "Melbourne", "AU", "");
await probeNextkt("London GB concerts", "London", "GB", "");
await probeNextkt("New York US concerts", "New York", "US", "");
await probeNextkt("Global concerts", "", "", "");
await probeNextkt("Metallica global", "", "", "Metallica");
try {
  await probeSuumer("Nashville, TN / music umbrella", "Nashville, TN", "music");
  await probeSuumer("Nashville, TN / DJ sets", "Nashville, TN", "dj_set");
} catch (error) {
  console.log("Suumer music-category checks unavailable: " + String(error).slice(0, 500));
}


console.log("\nSuumer public licensed US local-music feed probes");
async function probeSuumer(label: string, town: string, category: string): Promise<any> {
  const url = new URL("https://suumer.com/api/v1/events");
  url.searchParams.set("town", town);
  url.searchParams.set("from", today);
  url.searchParams.set("to", addDays(today, 61));
  url.searchParams.set("category", category);
  url.searchParams.set("limit", "20");
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)" },
    signal: AbortSignal.timeout(12000)
  });
  const payload = await readJson(response, "Suumer " + label);
  assert(response.ok, "Suumer " + label + " returned HTTP " + response.status);
  const rows = Array.isArray(payload?.events) ? payload.events :
    Array.isArray(payload?.data?.events) ? payload.data.events : [];
  console.log("Suumer " + label + ": HTTP " + response.status +
    " · keys=" + JSON.stringify(Object.keys(payload || {})) +
    " · count=" + rows.length +
    " · nextCursor=" + String(payload?.nextCursor || "") +
    " · sample=" + JSON.stringify(rows.slice(0, 2)).slice(0, 2400));
  return payload;
}
for (const [town, category] of [
  ["Nashville, TN", "live_music"],
  ["New York, NY", "live_music"],
  ["Los Angeles, CA", "open_mic"]
] as Array<[string, string]>) {
  try {
    await probeSuumer(town + " / " + category, town, category);
  } catch (error) {
    console.log("Suumer unavailable " + town + " / " + category + ": " + String(error).slice(0, 500));
  }
}

console.log("\nMALRO public CC BY 4.0 open event API probe");
async function queryMalro(sql: string): Promise<any> {
  const url = "https://malro.org/sql/" + encodeURIComponent(sql) + "?format=json";
  const response = await fetch(url, {
    headers: { "Accept": "application/json" },
    signal: AbortSignal.timeout(30000)
  });
  const body = await response.text();
  let payload: any;
  try { payload = JSON.parse(body); }
  catch { throw new Error("MALRO returned non-JSON HTTP " + response.status + ": " + body.slice(0, 800)); }
  assert(response.ok, "MALRO returned HTTP " + response.status);
  return payload;
}
try {
  const malroUpcoming = await queryMalro(
    "SELECT events.*, MIN(json_extract(calendar_occurrence.value, '$.start')) AS next_start " +
    "FROM events, json_each(events.calendar) AS calendar_occurrence " +
    "WHERE events.status='published' " +
    "AND json_extract(calendar_occurrence.value, '$.start') >= strftime('%Y-%m-%dT%H:%M','now') " +
    "AND (lower(coalesce(events.type,'')) LIKE '%concert%' OR lower(coalesce(events.type,'')) LIKE '%music%' " +
    "OR lower(coalesce(events.type,'')) LIKE '%opera%' OR lower(coalesce(events.type,'')) LIKE '%orchestra%' " +
    "OR lower(coalesce(events.type,'')) LIKE '%festival%') " +
    "GROUP BY events.id ORDER BY next_start LIMIT 50"
  );
  console.log("MALRO upcoming published events: " + JSON.stringify(malroUpcoming).slice(0, 5000));
} catch (error) {
  console.log("MALRO not usable in this probe: " + String(error).slice(0, 1200));
}

console.log("\nCommusic Center open music API probes");
for (const city of ["melbourne", "london", ""]) {
  const url = new URL("https://commusicenter.com/api/v1/events");
  if (city) url.searchParams.set("city", city);
  url.searchParams.set("limit", "50");
  url.searchParams.set("offset", "0");
  try {
    const response = await fetch(url, {
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(30000)
    });
    const body = await response.text();
    let payload: any;
    try { payload = JSON.parse(body); }
    catch { throw new Error("Non-JSON HTTP " + response.status + ": " + body.slice(0, 300)); }
    const events = Array.isArray(payload) ? payload :
      Array.isArray(payload?.events) ? payload.events :
      Array.isArray(payload?.data?.events) ? payload.data.events : [];
    console.log("Commusic " + (city || "global") + ": HTTP " + response.status +
      " · events=" + events.length + " · rootKeys=" + JSON.stringify(Object.keys(payload || {})) +
      " · sample=" + JSON.stringify(events[0] || null).slice(0, 1200));
    assert(response.ok, "Commusic " + (city || "global") + " returned HTTP " + response.status);
  } catch (error) {
    console.log("Commusic " + (city || "global") + " probe unavailable: " + String(error).slice(0, 500));
  }
}


// Ticket Fairy public listing: the from/to filter only works with section_type=none.
async function probeTicketFairy(label: string, search: string, city: string, country: string): Promise<any> {
  const url = new URL("https://www.ticketfairy.com/api/v1/events/listing");
  if (search) url.searchParams.set("search", search);
  if (country) url.searchParams.set("country", country);
  url.searchParams.set("section_type", "none");
  url.searchParams.set("sort", "start_date");
  url.searchParams.set("order", "asc");
  url.searchParams.set("from", today);
  url.searchParams.set("to", oneYear);
  url.searchParams.set("page", "1");
  url.searchParams.set("size", "100");
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (public event discovery)" },
    signal: AbortSignal.timeout(30000)
  });
  const payload = await readJson(response, "Ticket Fairy " + label);
  assert(response.ok && payload?.success === true, "Ticket Fairy " + label + " returned HTTP " + response.status);
  const rows = Array.isArray(payload?.data?.events) ? payload.data.events : [];
  const current = rows.filter((event: any) => {
    const date = String(event?.startDate || "").slice(0, 10);
    const venueCity = String(event?.venue?.city || "").toLowerCase();
    return date >= today && date <= oneYear && (!city || venueCity.includes(city.toLowerCase()));
  });
  console.log("Ticket Fairy " + label + ": HTTP " + response.status +
    " · raw=" + rows.length +
    " · matching current events=" + current.length +
    " · total=" + String(payload?.data?.pagination?.totalCount ?? "unknown") +
    " · first=" + JSON.stringify(current.slice(0, 3).map((event: any) => ({
      title: event.displayName, startDate: event.startDate,
      city: event.venue?.city, country: event.venue?.country, url: event.url
    }))).slice(0, 1400));
  return { payload, rows, current };
}
const tfDarwin = await probeTicketFairy("Darwin city search", "Darwin", "Darwin", "");
const tfLondon = await probeTicketFairy("London city search", "London", "London", "");
const tfMelbourne = await probeTicketFairy("Melbourne city search", "Melbourne", "Melbourne", "");
const tfMetallica = await probeTicketFairy("Metallica Anywhere search", "Metallica", "", "");
const tfAny = await probeTicketFairy("Anywhere all-events search", "", "", "");

// Live Music Locator public feed: no key, and a maximum seven-day window.
const lmlUrl = new URL("https://api.lml.live/gigs/query");
lmlUrl.searchParams.set("location", "melbourne");
lmlUrl.searchParams.set("date_from", today);
lmlUrl.searchParams.set("date_to", lmlEnd);
const lmlResponse = await fetch(lmlUrl, {
  headers: { "Accept": "application/json" },
  signal: AbortSignal.timeout(30000)
});
const lmlPayload = await readJson(lmlResponse, "Live Music Locator");
assert(lmlResponse.ok, "Live Music Locator returned HTTP " + lmlResponse.status);
assert(Array.isArray(lmlPayload), "Live Music Locator response is not an array");
console.log("Live Music Locator API: HTTP " + lmlResponse.status +
  " · Melbourne gigs in " + today + " to " + lmlEnd + " = " + lmlPayload.length);
const lmlSampleVenue = lmlPayload.find((gig: any) => gig?.venue?.id)?.venue;
const lmlSampleAct = lmlPayload.flatMap((gig: any) => Array.isArray(gig?.sets) ? gig.sets : [])
  .map((set: any) => set?.act).find((act: any) => act?.id);
for (const sample of [
  lmlSampleVenue ? { kind: "venue", id: lmlSampleVenue.id, url: "https://api.lml.live/venues/" + lmlSampleVenue.id } : null,
  lmlSampleAct ? { kind: "act", id: lmlSampleAct.id, url: "https://api.lml.live/acts/" + lmlSampleAct.id } : null
].filter(Boolean) as Array<{kind:string;id:string;url:string}>) {
  try {
    const response = await fetch(sample.url, {
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(30000)
    });
    const payload = await readJson(response, "Live Music Locator " + sample.kind);
    const upcoming = Array.isArray(payload?.upcoming_gigs) ? payload.upcoming_gigs : [];
    const dates = upcoming.map((gig: any) => String(gig?.date || gig?.start_timestamp || "")).filter(Boolean).sort();
    console.log("Live Music Locator " + sample.kind + " endpoint: HTTP " + response.status +
      " · gigs=" + upcoming.length + " · date span=" + String(dates[0] || "none") +
      " to " + String(dates[dates.length - 1] || "none"));
  } catch (error) {
    console.log("Live Music Locator " + sample.kind + " endpoint unavailable: " + String(error).slice(0, 500));
  }
}

// Keep Tickets.dev's fixture check separate from the user's live quota.
const ticketDevUrl = new URL("https://api.tickets.dev/v1/events");
ticketDevUrl.searchParams.set("from", today);
ticketDevUrl.searchParams.set("to", addDays(today, 30));
ticketDevUrl.searchParams.set("page", "1");
ticketDevUrl.searchParams.set("pageSize", "20");
const ticketDevResponse = await fetch(ticketDevUrl, {
  headers: { "x-api-key": "tk_test_sandbox", "Accept": "application/json" },
  signal: AbortSignal.timeout(30000)
});
const ticketDevPayload = await readJson(ticketDevResponse, "Tickets.dev sandbox");
assert(ticketDevResponse.ok, "Tickets.dev sandbox returned HTTP " + ticketDevResponse.status);
assert(Array.isArray(ticketDevPayload?.events), "Tickets.dev sandbox response is missing events[]");
console.log("Tickets.dev public sandbox: HTTP " + ticketDevResponse.status +
  " · fixture events=" + ticketDevPayload.events.length);

console.log("\nLive Gigmate multi-source search smoke test");
const searchResponse = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "apikey": publishableKey,
    "Authorization": "Bearer " + publishableKey
  },
  body: JSON.stringify({
    query: "",
    location: "Melbourne",
    genre: "Rock",
    startDate: today,
    endDate: oneYear,
    page: 1
  }),
  signal: AbortSignal.timeout(60000)
});
const searchPayload = await readJson(searchResponse, "Gigmate live event search");
assert(searchResponse.ok, "Gigmate search returned HTTP " + searchResponse.status);
assert(Array.isArray(searchPayload?.events), "Gigmate search is missing events[]");
assert(Array.isArray(searchPayload?.providerDiagnostics), "Gigmate search is missing providerDiagnostics[]");
const diagnostics = searchPayload.providerDiagnostics;
const ticketFairyDiag = diagnostics.find((item: any) => item.name === "Ticket Fairy public event API");
const lmlDiag = diagnostics.find((item: any) => item.name === "Live Music Locator Australian gig API");
assert(ticketFairyDiag, "Gigmate did not check Ticket Fairy on a Melbourne Rock search");
assert(lmlDiag, "Gigmate did not check Live Music Locator on a one-year search");
console.log("Gigmate Melbourne Rock: events=" + searchPayload.events.length +
  " · pagination=" + JSON.stringify(searchPayload.pagination || {}));
async function searchGigmateLive(query: string, location: string, genre: string, days = 365): Promise<any> {
  const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publishableKey,
      "Authorization": "Bearer " + publishableKey
    },
    body: JSON.stringify({ query, location, genre, startDate: today, endDate: addDays(today, days), page: 1 }),
    signal: AbortSignal.timeout(60000)
  });
  const payload = await readJson(response, "Gigmate " + (query || genre || "all gigs") + " in " + location);
  assert(response.ok && Array.isArray(payload?.events), "Gigmate search failed for " + location);
  const sourceSummary = JSON.stringify(payload.providerDiagnostics || []);
  console.log("Gigmate live " + (query || genre || "all gigs") + " / " + location +
    ": events=" + payload.events.length + " · " + JSON.stringify(payload.events.slice(0, 2).map((event: any) => ({
      title:event.title, artist:event.artist, date:event.date, city:event.city, country:event.country, source:event.source
    }))) + " · " + sourceSummary);
  return payload;
}
const gigmateAnywhere = await searchGigmateLive("Metallica", "Anywhere", "");
const metallicaDiagnostics = gigmateAnywhere.providerDiagnostics || [];
const hasPrimaryCatalogueCoverage = metallicaDiagnostics.some((item: any) =>
  String(item.name || "").includes("Tickets.dev global event catalogue") ||
  (String(item.name || "").includes("Gigmate central event catalogue") &&
   (item.providers || []).includes("ticketsdev"))
);
assert(hasPrimaryCatalogueCoverage || gigmateAnywhere.events.some((event: any) => event.source === "ticketsdev"),
  "A partial saved Metallica tribute match must not prevent a fresh/cached Tickets.dev artist search.");
const metallicaListings = gigmateAnywhere.events.filter((event: any) =>
  /metallica/i.test([event.title, event.artist, event.description].join(" ")) &&
  !/tribute|masters of metallica|parking|suite reservation|2.day pass|cannot split/i.test(String(event.title || "")));
const officialMetallicaShows = metallicaListings.filter((event: any) =>
  event.source === "ticketsea" && event.city === "Las Vegas" &&
  /sphere/i.test(String(event.venue || "")) && /life burns faster/i.test(String(event.title || "")));
console.log("Metallica live-search verification: " +
  JSON.stringify({ officialSphereShows: officialMetallicaShows.length,
    examples: metallicaListings.slice(0, 8).map((event: any) => ({
      title: event.title, artist: event.artist, date: event.date, city: event.city,
      country: event.country, venue: event.venue, source: event.source
    })) }));
assert(officialMetallicaShows.some((event: any) => event.date === "2027-01-28"),
  "Metallica's real 2027 Las Vegas Sphere performance was not returned; tribute and parking listings do not count.");

const gigmateDarwin = await searchGigmateLive("", "Darwin", "");
const gigmateLondon = await searchGigmateLive("", "London", "");
const gigmateNashville = await searchGigmateLive("", "Nashville, TN", "", 61);
assert(gigmateNashville.events.some((event: any) => event.source === "suumer"),
  "Suumer did not add US live-music events to Gigmate's Nashville search");

const gigmateBrisbane = await searchGigmateLive("", "Brisbane", "", 61);
assert(gigmateBrisbane.events.some((event: any) => event.source === "brisbanemusic"),
  "Brisbane City Council music dataset did not return a live gig for Brisbane");
const gigmateHelsinki = await searchGigmateLive("", "Helsinki", "", 61);
console.log("Helsinki music-source result count=" +
  gigmateHelsinki.events.filter((event: any) => event.source === "helsinkievents").length);
const gigmateHongKong = await searchGigmateLive("", "Hong Kong", "", 365);
assert(gigmateHongKong.events.some((event: any) => event.source === "hongkonglcsd"),
  "Hong Kong LCSD music/pop concert feed did not return any upcoming performances");
const hongKongDiagnostics = (gigmateHongKong.providerDiagnostics || []).find((item: any) =>
  item.name === "Hong Kong LCSD official cultural music programmes"
);
assert(Number(hongKongDiagnostics?.urbtixPerformanceCount || 0) > 0,
  "Hong Kong URBTIX daily on-sale music feed did not add upcoming performance records");
console.log("Provider diagnostics: " + diagnostics.map((item: any) =>
  item.name + "=" + (item.matchedCount ?? "n/a") + (item.error ? " [error: " + item.error + "]" : "")
).join(" | "));
assert(!lmlDiag.skipped, "Live Music Locator was skipped for a supported Melbourne search");
assert(String(lmlDiag.dateWindow || "").includes(today), "Live Music Locator did not use the selected start date");
assert(String(lmlDiag.dateWindow || "").includes(lmlEnd), "Live Music Locator did not use the first seven days of the selected range");

console.log("\nSource-verified food and drink specials tests");
async function invokeSpecials(location: string): Promise<any> {
  const response = await fetch(supabaseUrl + "/functions/v1/search-nearby-specials", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publishableKey,
      "Authorization": "Bearer " + publishableKey
    },
    body: JSON.stringify({ location, page: 1 }),
    signal: AbortSignal.timeout(60000)
  });
  const payload = await readJson(response, "Gigmate specials " + location);
  assert(response.ok, "Gigmate specials returned HTTP " + response.status);
  assert(Array.isArray(payload.offers), "Gigmate specials response is missing offers[]");
  assert(!payload.error, "Gigmate specials returned an error: " + String(payload.error || ""));
  assert(payload.offers.every((offer: any) =>
    offer.venueName && offer.title && offer.sourceUrl && offer.verification === "official"),
    "Specials must have a venue, actual offer, official source URL and official verification");
  console.log(location + " current official offers: " + payload.offers.length);
  return payload;
}
const brisbaneSpecials = await invokeSpecials("Brisbane");
const melbourneSpecials = await invokeSpecials("Melbourne");
assert(brisbaneSpecials.offers.length > 0, "Brisbane returned no official venue offers");
assert(melbourneSpecials.offers.length > 0, "Melbourne returned no official venue offers");

console.log("\nFrontend, storage and navigation regression checks");
const app = await Deno.readTextFile("app.js");
const html = await Deno.readTextFile("index.html");
const css = await Deno.readTextFile("styles.css");
const edgeCode = await Deno.readTextFile("supabase/functions/search-open-events/index.ts");
const specialsCode = await Deno.readTextFile("supabase/functions/search-nearby-specials/index.ts");
const worker = await Deno.readTextFile("service-worker.js");

assert(edgeCode.includes("https://suumer.com/api/v1/events") &&
  edgeCode.includes("async function searchSuumer") &&
  edgeCode.includes('suumer: "suumer-"') &&
  edgeCode.includes('url.searchParams.set("category", category)') && edgeCode.includes('"live_music", "local_band", "dj_set"') &&
  edgeCode.includes("addDays(cursorDate, 62)") &&
  edgeCode.includes('item?.links?.source') &&
  edgeCode.includes('item?.links?.suumer'),
  "Suumer licensed US local music feed is missing, or its date splits/source links are not implemented");
assert(edgeCode.includes("https://ticketsea.com/api/v1/events") &&
  edgeCode.includes("TicketSea worldwide music event API") &&
  edgeCode.includes('"ticketsea-v1"') &&
  edgeCode.includes('url.searchParams.set("kind", "music")'),
  "TicketSea worldwide keyless music API is missing from the search path");
assert(edgeCode.includes("https://www.ticketfairy.com/api/v1/events/listing"), "Ticket Fairy public API is missing");
assert(edgeCode.includes('url.searchParams.set("section_type", "none")') &&
  edgeCode.includes('"ticketfairy-v2"') && edgeCode.includes('const searchTerm = query || cityTerm || genre || ""'),
  "Ticket Fairy must use the valid date-filter mode and search all events when no query is given");
assert(edgeCode.includes("https://api.lml.live/gigs/query"), "Live Music Locator public API is missing");
assert(edgeCode.includes("https://malro.org/sql/query") &&
  edgeCode.includes("async function searchMalro") &&
  edgeCode.includes("LIMIT 75") &&
  edgeCode.includes("CC BY 4.0") &&
  edgeCode.includes("MALRO open cultural event database"),
  "MALRO open, no-auth event database integration is missing");
assert(edgeCode.includes("data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/") &&
  edgeCode.includes("async function searchBrisbaneCouncilMusic") &&
  edgeCode.includes('primaryeventtype = "Music"') &&
  edgeCode.includes('brisbanemusic: "brisbanemusic-"') &&
  edgeCode.includes("brisbane-powerhouse-events"),
  "Brisbane City Council CC BY 4.0 music feed is missing or not persisted");
assert(edgeCode.includes("api.hel.fi/linkedevents/v1/event/") &&
  edgeCode.includes("async function searchHelsinkiLinkedEvents") &&
  edgeCode.includes('url.searchParams.set("keyword", "yso:p1808")') &&
  edgeCode.includes('helsinkievents: "helsinkievents-"'),
  "Helsinki Linked Events music source is missing or not persisted");
assert(edgeCode.includes("https://www.lcsd.gov.hk/datagovhk/event/events.xml") &&
  edgeCode.includes("eventDates.xml") &&
  edgeCode.includes("async function searchHongKongLcsd") &&
  edgeCode.includes('"inc4sc1", "inc4sc9"') &&
  edgeCode.includes('hongkonglcsd: "hongkonglcsd-"'),
  "Hong Kong LCSD music and pop concert dataset is missing or not persisted");
assert(html.includes("Hong Kong LCSD music programmes"),
  "Hong Kong LCSD dataset attribution is missing from Discover");
assert(html.includes("Brisbane City Council (CC BY 4.0)") &&
  html.includes("Helsinki Linked Events (CC BY 4.0)"),
  "Regional open-data source attributions are missing from Discover");
assert(edgeCode.includes("https://suumer.com/api/v1/events") &&
  edgeCode.includes("async function searchSuumer") &&
  edgeCode.includes('url.searchParams.set("category", category)') && edgeCode.includes('"live_music", "local_band", "dj_set"') &&
  edgeCode.includes("addDays(cursorDate, 62)") &&
  edgeCode.includes("sourceUrl: originalSourceUrl"),
  "Suumer US local music feed is not fully integrated");
assert(edgeCode.includes("searchSupplementalEventSources"), "Supplemental sources are not part of the search flow");
assert(edgeCode.includes("if (!usedAllEvents && apiKey)") && edgeCode.includes("catch (primaryError)"),
  "Supplemental feeds must still be searched if Tickets.dev is unconfigured or rate-limited");
assert(edgeCode.includes("persistGigmateCatalogueEvents") &&
  edgeCode.includes('livemusiclocator: "lml-"') &&
  edgeCode.includes('suumer: "suumer-"') &&
  !edgeCode.includes('ticketfairy: "ticketfairy-"') &&
  edgeCode.includes('event.source === "livemusiclocator"') &&
  edgeCode.includes('event.source === "suumer"'),
  "Only approved durable feeds (Tickets.dev, Live Music Locator and Suumer) should enter the permanent event catalogue; Ticket Fairy and TicketSea remain in short-lived query cache");
assert(edgeCode.includes("addDays(startDate, 6)"), "Live Music Locator seven-day window is not implemented");
assert(edgeCode.includes('url.searchParams.set("section_type", "none")') &&
  edgeCode.includes('"ticketfairy-v2"'),
  "Ticket Fairy must use the correct date-filter mode and not reuse the old invalid cache key");
assert(edgeCode.includes("gigmate_public_feed_cache") &&
  edgeCode.includes('"ticketsea-v1"') &&
  !edgeCode.includes('ticketsea: "ticketsea-"'),
  "TicketSea must use the shared query cache and must not be bulk-copied into the permanent catalogue");
assert(app.includes("originalSourceLink") && app.includes("ORIGINAL SOURCE ↗") &&
  html.includes('href="https://suumer.com"'),
  "Suumer attribution and original publisher links are missing from event cards");
assert(edgeCode.includes("api.tickets.dev/v1/events") && edgeCode.includes("TICKETS_DEV_API_KEY"),
  "Primary Tickets.dev catalogue integration is missing");
assert(!app.includes("Tickets.dev event catalogue") && !app.includes("escapeHtml(sourceName)") && !app.includes("sourceTag"),
  "A provider catalogue label is still rendered in the public gig UI");
assert(app.includes('$("results-toolbar").hidden = true') &&
  app.includes('$("results-toolbar").hidden = false') &&
  app.includes('$("result-summary").hidden = true') &&
  app.includes('$("source-note").hidden = true') &&
  app.includes('$("source-note").hidden = false') &&
  app.includes('$("results").hidden = true') &&
  app.includes('$("results").hidden = false') &&
  app.includes('if (!events.length) return;') &&
  !app.includes("Daily event-search allowance reached.") &&
  html.includes('id="results-toolbar" class="results-toolbar" hidden') &&
  html.includes('id="result-summary" class="result-summary" hidden') &&
  html.includes('id="source-note" class="source-note" hidden') &&
  html.includes('id="results" class="results-grid" hidden') &&
  css.includes('#results-toolbar[hidden]') &&
  css.includes('#results[hidden]'),
  "Zero-results UI must keep the entire results area, toolbar, summary and source note hidden with no empty-state or quota text");
const communityStart = html.indexOf('<section id="community"');
const specialsStart = html.indexOf('<section id="specials"');
const messagesStart = html.indexOf('<section id="messages"');
assert(communityStart >= 0 && specialsStart > communityStart && messagesStart > specialsStart,
  "Community, Specials and Messages pages are not separate ordered sections");
assert(!html.slice(communityStart, specialsStart).includes("Food & drink specials"),
  "Food and drink specials are still inside Community");
assert(html.slice(specialsStart, messagesStart).includes("Food & drink specials"),
  "Food and drink specials page is missing");
assert(html.includes('href="#specials"'), "Specials navigation links are missing");
assert(html.includes("lml.live"), "Required Live Music Locator credit is missing from Discover");
assert(css.includes("grid-template-columns:repeat(6,minmax(0,1fr))"), "Mobile navigation is not sized for six tabs");
assert(worker.includes("gigmate-shell-v22"), "Service worker cache was not bumped for this release");
assert(app.includes('functions.invoke("search-nearby-specials"'), "Food and drink specials search is not wired");
assert(specialsCode.includes("https://happyhouralmanac.com/api"), "Specials data source integration is missing");
assert(!specialsCode.includes("google.com/search?q="), "Specials still generate non-source search links");
console.log("All frontend/source regression checks passed.");
console.log("Live API probes and Gigmate search completed.");
