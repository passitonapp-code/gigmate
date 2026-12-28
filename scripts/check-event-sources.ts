const today = new Date().toISOString().slice(0, 10);
const end = new Date(Date.now() + 179 * 86400000).toISOString().slice(0, 10);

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

function cityOf(item: any): string {
  return String(
    item.city || item.city_name || item.venue?.city || item.place?.city ||
    item.suburb || item.location || item.venue || ""
  );
}

const commusicCity = new URL("https://commusicenter.com/api/v1/events");
commusicCity.searchParams.set("city", "brisbane");
commusicCity.searchParams.set("limit", "50");
commusicCity.searchParams.set("offset", "0");
const commusicRows = await probe("Commusic Brisbane", commusicCity);
let commusicBrisbaneCount = commusicRows.filter(row => /brisbane/i.test(cityOf(row))).length;

if (commusicBrisbaneCount === 0) {
  const globalUrl = new URL("https://commusicenter.com/api/v1/events");
  globalUrl.searchParams.set("limit", "50");
  globalUrl.searchParams.set("offset", "0");
  const globalRows = await probe("Commusic global fallback page 1", globalUrl);
  commusicBrisbaneCount = globalRows.filter(row => /brisbane/i.test(cityOf(row))).length;
}
console.log("Commusic Brisbane records on probed page(s): " + commusicBrisbaneCount);

const councilBase = "https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/music-events/records";
const councilRows = await probe("Brisbane Council basic limit 20", new URL(councilBase + "?limit=20"));
await probe("Brisbane Council limit 100", new URL(councilBase + "?limit=100"));
await probe("Brisbane Council limit 100 order start_datetime", new URL(councilBase + "?limit=100&order_by=start_datetime"));
const councilUpcoming = councilRows.filter(row => {
  const date = dateOf(row);
  return date >= today && date <= end;
});
console.log("Brisbane Council records in next 180 days: " + councilUpcoming.length);
console.log("Brisbane Council samples: " + councilUpcoming.slice(0, 8).map(row => String(row.subject || row.title || "Untitled") + " (" + dateOf(row) + ")").join(" | "));

for (const term of ["music", "concert", "live music"]) {
  const oneTicketUrl = new URL("https://oneticket.com.au/api/v1/events");
  oneTicketUrl.searchParams.set("city", "brisbane");
  oneTicketUrl.searchParams.set("from", today);
  oneTicketUrl.searchParams.set("to", end);
  oneTicketUrl.searchParams.set("limit", "20");
  oneTicketUrl.searchParams.set("q", term);
  const rows = await probe("One Ticket Brisbane q=" + term, oneTicketUrl);
  console.log("One Ticket " + term + " samples: " + rows.slice(0, 8).map(row => String(row.title || row.name || "Untitled") + " (" + dateOf(row) + ")").join(" | "));
}

console.log("Gigmate public-feed smoke test completed. Empty catalogues are reported above; a feed error does not stop deployment.");
