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
console.log("\nMALRO public CC BY 4.0 open event API probe");
async function queryMalro(sql: string): Promise<any> {
  const url = "https://malro.org/sql/" + encodeURI(sql) + "?format=json";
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
    "SELECT events.*, MIN(calendar.start) AS next_start FROM calendar " +
    "INNER JOIN events USING (id) " +
    "WHERE events.status='published' AND calendar.start >= strftime('%Y-%m-%d','now') " +
    "GROUP BY events.id ORDER BY next_start LIMIT 25"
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


// Ticket Fairy public listing: no API key, filtered search, and documented JSON shape.
const ticketFairyUrl = new URL("https://www.ticketfairy.com/api/v1/events/listing");
ticketFairyUrl.searchParams.set("search", "music");
ticketFairyUrl.searchParams.set("section_type", "upcoming");
ticketFairyUrl.searchParams.set("sort", "start_date");
ticketFairyUrl.searchParams.set("order", "asc");
ticketFairyUrl.searchParams.set("from", today);
ticketFairyUrl.searchParams.set("to", oneYear);
ticketFairyUrl.searchParams.set("size", "20");
const ticketFairyResponse = await fetch(ticketFairyUrl, {
  headers: { "Accept": "application/json" },
  signal: AbortSignal.timeout(30000)
});
const ticketFairyPayload = await readJson(ticketFairyResponse, "Ticket Fairy public listing");
assert(ticketFairyResponse.ok, "Ticket Fairy listing returned HTTP " + ticketFairyResponse.status);
assert(Array.isArray(ticketFairyPayload?.data?.events), "Ticket Fairy response is missing data.events[]");
assert(ticketFairyPayload?.success === true, "Ticket Fairy did not report success");
console.log("Ticket Fairy public API: HTTP " + ticketFairyResponse.status +
  " · events=" + ticketFairyPayload.data.events.length +
  " · total=" + String(ticketFairyPayload.data.pagination?.totalCount ?? "unknown"));
const ticketFairySample = ticketFairyPayload.data.events[0];
console.log("Ticket Fairy sample fields: " + JSON.stringify({
  keys: ticketFairySample ? Object.keys(ticketFairySample) : [],
  sample: ticketFairySample ? {
    id: ticketFairySample.id, eventId: ticketFairySample.eventId,
    displayName: ticketFairySample.displayName, name: ticketFairySample.name,
    startDate: ticketFairySample.startDate, start_date: ticketFairySample.start_date,
    venue: ticketFairySample.venue, country: ticketFairySample.country,
    genre: ticketFairySample.genre, category: ticketFairySample.category,
    url: ticketFairySample.url
  } : null
}));
const ticketFairyRockUrl = new URL("https://www.ticketfairy.com/api/v1/events/listing");
ticketFairyRockUrl.searchParams.set("search", "rock");
ticketFairyRockUrl.searchParams.set("country", "AU");
ticketFairyRockUrl.searchParams.set("state", "Victoria");
ticketFairyRockUrl.searchParams.set("section_type", "upcoming");
ticketFairyRockUrl.searchParams.set("sort", "start_date");
ticketFairyRockUrl.searchParams.set("order", "asc");
ticketFairyRockUrl.searchParams.set("from", today);
ticketFairyRockUrl.searchParams.set("to", oneYear);
ticketFairyRockUrl.searchParams.set("timezone", "Australia/Melbourne");
ticketFairyRockUrl.searchParams.set("size", "100");
const ticketFairyRockResponse = await fetch(ticketFairyRockUrl, {
  headers: { "Accept": "application/json" },
  signal: AbortSignal.timeout(30000)
});
const ticketFairyRockPayload = await readJson(ticketFairyRockResponse, "Ticket Fairy Australian rock listing");
const ticketFairyRockEvents = Array.isArray(ticketFairyRockPayload?.data?.events)
  ? ticketFairyRockPayload.data.events : [];
const ticketFairyRockCurrent = ticketFairyRockEvents.filter((event: any) =>
  String(event?.startDate || "") >= today && String(event?.startDate || "") < addDays(oneYear, 1)
);
console.log("Ticket Fairy AU/Victoria rock: HTTP " + ticketFairyRockResponse.status +
  " · raw=" + ticketFairyRockEvents.length + " · within selected year=" + ticketFairyRockCurrent.length +
  " · sample=" + JSON.stringify(ticketFairyRockCurrent.slice(0, 5)).slice(0, 2500));
assert(ticketFairyRockResponse.ok, "Ticket Fairy AU/Victoria rock query returned HTTP " + ticketFairyRockResponse.status);


console.log("\nTicket Fairy NLWeb natural-language event search");
for (const city of ["Melbourne", "London"]) {
  const askUrl = new URL("https://www.ticketfairy.com/ask");
  askUrl.searchParams.set("query", "rock gigs in " + city);
  const response = await fetch(askUrl, {
    headers: { "Accept": "application/json" },
    signal: AbortSignal.timeout(30000)
  });
  const payload = await readJson(response, "Ticket Fairy NLWeb " + city);
  const results = Array.isArray(payload?.results) ? payload.results : [];
  console.log("Ticket Fairy Ask " + city + ": HTTP " + response.status +
    " · results=" + results.length + " · sample=" + JSON.stringify(results[0] || null).slice(0, 1400));
  assert(response.ok, "Ticket Fairy Ask " + city + " returned HTTP " + response.status);
}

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

assert(edgeCode.includes("https://www.ticketfairy.com/api/v1/events/listing"), "Ticket Fairy public API is missing");
assert(edgeCode.includes("https://api.lml.live/gigs/query"), "Live Music Locator public API is missing");
assert(edgeCode.includes("searchSupplementalEventSources"), "Supplemental sources are not part of the search flow");
assert(edgeCode.includes("if (!usedAllEvents && apiKey)") && edgeCode.includes("catch (primaryError)"),
  "Supplemental feeds must still be searched if Tickets.dev is unconfigured or rate-limited");
assert(edgeCode.includes("persistGigmateCatalogueEvents") &&
  edgeCode.includes('livemusiclocator: "lml-"') && edgeCode.includes('ticketfairy: "ticketfairy-"'),
  "Supplemental provider results are not saved to Gigmate's central catalogue");
assert(edgeCode.includes("addDays(startDate, 6)"), "Live Music Locator seven-day window is not implemented");
assert(edgeCode.includes("gigmate_public_feed_cache"), "Shared provider result cache is missing");
assert(edgeCode.includes("api.tickets.dev/v1/events") && edgeCode.includes("TICKETS_DEV_API_KEY"),
  "Primary Tickets.dev catalogue integration is missing");
assert(!app.includes("Tickets.dev event catalogue") && !app.includes("escapeHtml(sourceName)") && !app.includes("sourceTag"),
  "A provider catalogue label is still rendered in the public gig UI");
assert(app.includes("Searching gig listings and community events"), "Neutral search status text is missing");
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
assert(worker.includes("gigmate-shell-v17"), "Service worker cache was not bumped for this release");
assert(app.includes('functions.invoke("search-nearby-specials"'), "Food and drink specials search is not wired");
assert(specialsCode.includes("https://happyhouralmanac.com/api"), "Specials data source integration is missing");
assert(!specialsCode.includes("google.com/search?q="), "Specials still generate non-source search links");
console.log("All frontend/source regression checks passed.");
console.log("Live API probes and Gigmate search completed.");
