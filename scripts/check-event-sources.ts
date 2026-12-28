const today = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 364 * 86400000).toISOString().slice(0, 10);

function getRows(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  for (const key of ["events", "results", "records", "items", "data", "concerts"]) {
    if (Array.isArray(payload?.[key])) return payload[key];
  }
  return [];
}

async function probe(label: string, url: URL): Promise<any[]> {
  try {
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate-Feed-Smoke-Test/1.0" },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      const body = await response.text();
      console.log(label + ": HTTP " + response.status + " " + response.statusText +
        "; retry-after=" + (response.headers.get("retry-after") || "none") +
        "; body=" + body.slice(0, 1200));
      return [];
    }
    const payload = await response.json();
    const rows = getRows(payload);
    console.log(label + ": HTTP 200; rows=" + rows.length);
    return rows;
  } catch (error) {
    console.log(label + ": ERROR " + String(error));
    return [];
  }
}

function dateOf(item: any): string {
  const value = item.start_at || item.startAt || item.start_datetime || item.start || item.date || item.event_date || "";
  return String(value).slice(0, 10);
}

function eventText(item: any): string {
  return [
    item.subject, item.title, item.name, item.artist,
    item.description, item.summary, item.tags, item.category
  ].flat().filter(Boolean).join(" ");
}

function isLikelyPerformance(item: any): boolean {
  const value = eventText(item).toLowerCase();
  if (/\b(workshop|masterclass|lesson|lessons|training|course|class|classes|storytime|story time|baby rhyme|babies|baby|toddler|infants?|first 5 forever|cheeky monkey|kids? groups?|rhymes?|weaving|painting|paint and sip|craft|retreat|yoga|volunteer|walking tour|museum tour|guided tour|talk|panel|lecture|book launch|heritage stories|planetarium|skydome|astronomy|screening|film|movie|cinema|immersive experience|projection|exhibition|sound and light show)\b/i.test(value)) return false;
  return /\b(concert|gig|live music|live performance|band|festival|dj set|tour|tribute|singer|songwriter|orchestra|symphony|opera|jazz|rock|metal|punk|hip.?hop|rap|blues|classical|electronic|techno|house|drum.?and.?bass|country|folk|reggae|choir|ensemble|musician|vocalist)\b/i.test(value);
}

const malroUrl = new URL("https://malro.org/sql/query");
const malroSql = "SELECT events.id,events.status,events.city,events.country FROM events WHERE events.status='published' LIMIT 5";
malroUrl.search = "format=json&query=" + encodeURI(malroSql);
const malroRows = await probe("MALRO documented SQL API", malroUrl);
console.log("MALRO sample rows: " + malroRows.length);

const councilBase = "https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/music-events/records";
const councilRows: any[] = [];
let pages = 0;
for (let page = 0; page < 10; page++) {
  const url = new URL(councilBase);
  url.searchParams.set("limit", "100");
  url.searchParams.set("offset", String(page * 100));
  url.searchParams.set("order_by", "start_datetime");
  const rows = await probe("Brisbane Council music-events page " + (page + 1), url);
  pages++;
  councilRows.push(...rows);
  if (rows.length < 100) break;
}
const councilUpcoming = councilRows.filter(row => {
  const date = dateOf(row);
  return date >= today && date <= end && isLikelyPerformance(row);
});
console.log("Brisbane Council upcoming gig/performance candidates in next 180 days: " + councilUpcoming.length);
console.log("Brisbane Council music samples: " + councilUpcoming.slice(0, 15).map(row =>
  String(row.subject || row.title || "Untitled") + " (" + dateOf(row) + ") [" +
  String(row.event_type || row.primaryeventtype || "") + "] " +
  String(row.description || "").replace(/<[^>]*>/g, " ").slice(0, 140)
).join(" | "));

const oneTicketUrl = new URL("https://oneticket.com.au/api/v1/events");
oneTicketUrl.searchParams.set("city", "brisbane");
oneTicketUrl.searchParams.set("from", today);
oneTicketUrl.searchParams.set("to", end);
oneTicketUrl.searchParams.set("limit", "20");
const oneTicketRows = await probe("One Ticket Brisbane", oneTicketUrl);
const oneTicketMusic = oneTicketRows.filter(isLikelyPerformance);
console.log("One Ticket music/performance candidates: " + oneTicketMusic.length);
console.log("One Ticket samples: " + oneTicketMusic.slice(0, 8).map(row =>
  String(row.title || row.name || "Untitled") + " (" + dateOf(row) + ")"
).join(" | "));

console.log("Commusic server-side requests can return an anti-bot challenge; Gigmate now queries its documented CORS-enabled API directly from the visitor browser.");
const supabaseUrl = "https://zwkwvvgjuqqtsvztsthm.supabase.co";
const publicKey = "sb_publishable_ig9puyn6qRlZHpLdP5nn9Q_MNxp0wed";
try {
  const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publicKey,
      "Authorization": "Bearer " + publicKey
    },
    body: JSON.stringify({
      query: "",
      location: "Brisbane",
      genre: "",
      startDate: today,
      endDate: end
    }),
    signal: AbortSignal.timeout(60000)
  });
  const payload = await response.json();
  console.log("Gigmate live Edge Function Brisbane: HTTP " + response.status);
  console.log("Gigmate live Brisbane event count: " + (payload.events?.length || 0));
  console.log("Gigmate live Brisbane feed diagnostics: " + JSON.stringify(payload.providerDiagnostics || payload.errors || {}));
  console.log("Gigmate live Brisbane event samples: " + (payload.events || []).slice(0, 15).map((event: any) =>
    String(event.title || "Untitled") + " (" + String(event.date || "") + ") [" +
    String(event.genre || "") + "] " + String(event.description || "").slice(0, 140)
  ).join(" | "));
} catch (error) {
  console.log("Gigmate live Edge Function smoke test ERROR: " + String(error));
}

for (const genre of ["Rock", "Jazz", "Electronic"]) {
  try {
    const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": publicKey,
        "Authorization": "Bearer " + publicKey
      },
      body: JSON.stringify({
        query: "",
        location: "Brisbane",
        genre,
        startDate: today,
        endDate: end
      }),
      signal: AbortSignal.timeout(60000)
    });
    const payload = await response.json();
    const events = Array.isArray(payload.events) ? payload.events : [];
    console.log("Gigmate Brisbane " + genre + " search: HTTP " + response.status +
      "; events=" + events.length + "; samples=" + events.slice(0, 5).map((event: any) =>
        String(event.title || "Untitled") + " [" + String(event.genre || "") + "] " +
        String(event.description || "").slice(0, 100)
      ).join(" | "));
    if ((payload.providerDiagnostics || []).some((item: any) => item.name === "Classical Concert Map")) {
      console.log("ERROR: Classical Concert Map ran for non-classical genre " + genre);
    }
  } catch (error) {
    console.log("Gigmate Brisbane " + genre + " smoke test ERROR: " + String(error));
  }
}

try {
  const response = await fetch(supabaseUrl + "/functions/v1/search-nearby-specials", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publicKey,
      "Authorization": "Bearer " + publicKey
    },
    body: JSON.stringify({
      latitude: -27.4698,
      longitude: 153.0251,
      radiusMeters: 5000
    }),
    signal: AbortSignal.timeout(45000)
  });
  const payload = await response.json();
  const venues = Array.isArray(payload.venues) ? payload.venues : [];
  const invalid = venues.filter((venue: any) => !Array.isArray(venue.deals) || !venue.deals.length);
  console.log("Gigmate Brisbane nearby specials: HTTP " + response.status +
    "; actual offers=" + venues.length + "; invalid venue-only records=" + invalid.length +
    (payload.error ? "; error=" + String(payload.error).slice(0, 500) : ""));
  console.log("Gigmate Brisbane nearby offer samples: " + venues.slice(0, 8).map((venue: any) =>
    String(venue.name || "Unnamed venue") + " · " +
    String(venue.address || "") + " · " +
    (Array.isArray(venue.deals) ? venue.deals.map((deal: any) =>
      [deal.label, deal.schedule || "schedule not recorded", deal.details || ""].filter(Boolean).join(": ")
    ).join("; ") : "no deal details")
  ).join(" | "));
} catch (error) {
  console.log("Gigmate nearby-specials smoke test ERROR: " + String(error));
}

console.log("Gigmate public-feed smoke test completed. Empty catalogues and source restrictions are reported above; they do not stop deployment.");

console.log("\n=== Three-day live search regression test ===");
const threeDayEnd = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
const headlinerCities = ["brisbane", "melbourne", "sydney", "perth", "auckland"];
for (const city of headlinerCities) {
  const url = new URL("https://headliner.guide/api/feeds/v1/headliner-" + city + "/events.json");
  url.searchParams.set("from", today);
  url.searchParams.set("to", threeDayEnd);
  url.searchParams.set("type", "Music");
  url.searchParams.set("limit", "200");
  try {
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0" },
      signal: AbortSignal.timeout(15000)
    });
    const bodyText = await response.text();
    let payload: any = null;
    try { payload = JSON.parse(bodyText); } catch (_) {}
    const rows = getRows(payload);
    console.log("Headliner " + city + " exact next-three-days feed: HTTP " + response.status +
      "; rows=" + rows.length + "; shape=" + (payload && typeof payload === "object" ? Object.keys(payload).join(",") : typeof payload) +
      "; samples=" + rows.slice(0, 5).map((row: any) =>
        String(row.title || row.headline || "Untitled") + " (" + String(row.starts_on || row.start || "") + ")"
      ).join(" | ") + (payload?.error ? "; error=" + String(payload.error) : ""));
  } catch (error) {
    console.log("Headliner " + city + " feed ERROR: " + String(error));
  }
}

for (const location of ["Brisbane", "Melbourne", "Anywhere"]) {
  try {
    const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": publicKey,
        "Authorization": "Bearer " + publicKey
      },
      body: JSON.stringify({
        query: "",
        location,
        genre: "",
        startDate: today,
        endDate: threeDayEnd
      }),
      signal: AbortSignal.timeout(60000)
    });
    const payload = await response.json();
    const events = Array.isArray(payload.events) ? payload.events : [];
    console.log("Gigmate exact next-three-days " + location + ": HTTP " + response.status +
      "; events=" + events.length + "; providerDiagnostics=" + JSON.stringify(payload.providerDiagnostics || []) +
      "; setupRequired=" + JSON.stringify(payload.setupRequired || []) +
      "; errors=" + JSON.stringify(payload.errors || payload.error || ""));
    if ((location === "Anywhere" || location === "Australia") &&
      events.some((event: any) => event.source === "lml" || event.source === "brisbane-council")) {
      console.log("ERROR: Broad search incorrectly included a Victoria-only or Brisbane-only event feed.");
    }
    if ((payload.setupRequired || []).includes("Ticketmaster")) {
      console.log("ERROR: Ticketmaster should not be a Gigmate setup requirement.");
    }
    console.log("Gigmate exact next-three-days " + location + " samples: " + events.slice(0, 8).map((event: any) =>
      String(event.title || "Untitled") + " (" + String(event.date || "") + ") [" +
      String(event.source || "") + "] " + String(event.city || "") + ", " + String(event.country || "")
    ).join(" | "));
  } catch (error) {
    console.log("Gigmate exact next-three-days " + location + " ERROR: " + String(error));
  }
}

console.log("\n=== Commusic raw API payload diagnostics ===");
for (const [label, endpoint] of [
  ["Commusic stats", "https://commusicenter.com/api/v1/stats"],
  ["Commusic events limit 5", "https://commusicenter.com/api/v1/events?limit=5&offset=0"]
]) {
  try {
    const response = await fetch(endpoint, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0" },
      signal: AbortSignal.timeout(15000)
    });
    const raw = await response.text();
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch (_) {}
    console.log(label + ": HTTP " + response.status + "; body=" + raw.slice(0, 5000));
  } catch (error) {
    console.log(label + ": ERROR " + String(error));
  }
}

console.log("\n=== Musick RapidAPI gateway probe (no credentials) ===");
try {
  const response = await fetch("https://tsn.p.rapidapi.com/v1/gigs?city=Melbourne&limit=1", {
    headers: {
      "Accept": "application/json",
      "X-RapidAPI-Host": "tsn.p.rapidapi.com",
      "User-Agent": "Gigmate/1.0"
    },
    signal: AbortSignal.timeout(15000)
  });
  const body = await response.text();
  console.log("Musick RapidAPI gateway: HTTP " + response.status +
    "; content-type=" + String(response.headers.get("content-type") || "") +
    "; body=" + body.slice(0, 600));
} catch (error) {
  console.log("Musick RapidAPI gateway ERROR: " + String(error));
}

console.log("\n=== StungEvents hosted MCP no-auth probe ===");
const mcpUrl = "https://mcp.stungevents.com/";
function parseMcpBody(raw: string): any {
  try { return JSON.parse(raw); } catch (_) {}
  for (const line of raw.split("\\n")) {
    if (line.startsWith("data: ")) {
      try { return JSON.parse(line.slice(6)); } catch (_) {}
    }
  }
  return null;
}
try {
  const initResponse = await fetch(mcpUrl, {
    method: "POST",
    headers: {
      "Accept": "application/json, text/event-stream",
      "Content-Type": "application/json",
      "User-Agent": "Gigmate/1.0"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "gigmate-probe", version: "1.0.0" }
      }
    }),
    signal: AbortSignal.timeout(15000)
  });
  const initText = await initResponse.text();
  const init = parseMcpBody(initText);
  const sessionId = initResponse.headers.get("mcp-session-id") || "";
  console.log("StungEvents MCP initialize: HTTP " + initResponse.status +
    "; final-url=" + initResponse.url +
    "; content-type=" + String(initResponse.headers.get("content-type") || "") +
    "; session=" + Boolean(sessionId) +
    "; response=" + JSON.stringify(init).slice(0, 800) +
    "; raw=" + (init ? "" : initText.slice(0, 400)));
  if (initResponse.ok && init) {
    const listResponse = await fetch(mcpUrl, {
      method: "POST",
      headers: {
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
        ...(sessionId ? { "mcp-session-id": sessionId } : {}),
        "User-Agent": "Gigmate/1.0"
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
      signal: AbortSignal.timeout(15000)
    });
    const listText = await listResponse.text();
    const listPayload = parseMcpBody(listText);
    const tools = listPayload?.result?.tools || [];
    console.log("StungEvents MCP tools/list: HTTP " + listResponse.status +
      "; tools=" + tools.map((tool: any) => tool.name).join(", ") +
      "; response=" + JSON.stringify(listPayload).slice(0, 1200) +
      "; raw=" + (listPayload ? "" : listText.slice(0, 400)));
    const searchTool = tools.find((tool: any) => /search_events/i.test(String(tool.name)));
    if (listResponse.ok && searchTool) {
      const searchResponse = await fetch(mcpUrl, {
        method: "POST",
        headers: {
          "Accept": "application/json, text/event-stream",
          "Content-Type": "application/json",
          ...(sessionId ? { "mcp-session-id": sessionId } : {}),
          "User-Agent": "Gigmate/1.0"
        },
        body: JSON.stringify({
          jsonrpc: "2.0", id: 3, method: "tools/call",
          params: { name: searchTool.name, arguments: { city: "Melbourne", country: "AU", category: "concerts", limit: 5 } }
        }),
        signal: AbortSignal.timeout(15000)
      });
      const searchText = await searchResponse.text();
      console.log("StungEvents MCP Melbourne search: HTTP " + searchResponse.status +
        "; response=" + JSON.stringify(parseMcpBody(searchText)).slice(0, 1800) +
        "; raw=" + (parseMcpBody(searchText) ? "" : searchText.slice(0, 500)));
    }
  }
} catch (error) {
  console.log("StungEvents MCP probe ERROR: " + String(error));
}

console.log("\n=== Headliner 60-day music catalogue test ===");
const headlinerEnd = new Date(Date.now() + 59 * 86400000).toISOString().slice(0, 10);
for (const city of ["brisbane", "melbourne", "sydney", "perth", "auckland"]) {
  const url = new URL("https://headliner.guide/api/feeds/v1/headliner-" + city + "/events.json");
  url.searchParams.set("from", today);
  url.searchParams.set("to", headlinerEnd);
  url.searchParams.set("type", "Music");
  url.searchParams.set("limit", "200");
  try {
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0" },
      signal: AbortSignal.timeout(15000)
    });
    const payload = await response.json();
    const events = Array.isArray(payload?.events) ? payload.events : getRows(payload);
    console.log("Headliner " + city + " 60-day feed: HTTP " + response.status +
      "; total=" + String(payload?.total ?? "unknown") + "; events=" + events.length +
      "; filters=" + JSON.stringify(payload?.filters || {}) +
      "; samples=" + events.slice(0, 6).map((row: any) =>
        String(row.title || row.headline || "Untitled") + " (" + String(row.starts_on || row.start || "") + ")"
      ).join(" | "));
  } catch (error) {
    console.log("Headliner " + city + " 60-day feed ERROR: " + String(error));
  }
}

console.log("\n=== Gigmate Headliner end-to-end test ===");
try {
  const response = await fetch(supabaseUrl + "/functions/v1/search-open-events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": publicKey,
      "Authorization": "Bearer " + publicKey
    },
    body: JSON.stringify({
      query: "",
      location: "Sydney",
      genre: "",
      startDate: today,
      endDate: headlinerEnd
    }),
    signal: AbortSignal.timeout(60000)
  });
  const payload = await response.json();
  const events = Array.isArray(payload.events) ? payload.events : [];
  const headlinerEvents = events.filter((event: any) => event.source === "headliner");
  console.log("Gigmate Sydney 60-day search: HTTP " + response.status +
    "; all events=" + events.length + "; Headliner events=" + headlinerEvents.length +
    "; diagnostics=" + JSON.stringify(payload.providerDiagnostics || []) +
    "; samples=" + headlinerEvents.slice(0, 8).map((event: any) =>
      String(event.title || "Untitled") + " (" + String(event.date || "") + ") " +
      String(event.venue || "") + ", " + String(event.city || "")
    ).join(" | "));
} catch (error) {
  console.log("Gigmate Sydney Headliner end-to-end ERROR: " + String(error));
}
