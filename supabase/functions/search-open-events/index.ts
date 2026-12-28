const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type GigmateEvent = {
  id: string; source: "malro" | "lml"; title: string; artist?: string; genre?: string;
  venue?: string; city?: string; region?: string; country?: string; date?: string;
  time?: string; price?: string; url?: string; description?: string; image?: string;
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function parseJsonField(value: unknown): any {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return value; }
}
function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}
function addDays(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
function cleanQuery(value: unknown): string {
  return String(value || "").trim().slice(0, 100).replace(/[\u0000-\u001f]/g, " ");
}
function matchesQuery(event: GigmateEvent, query: string): boolean {
  if (!query) return true;
  const haystack = [event.title, event.artist, event.genre, event.venue, event.city, event.region, event.country, event.description].join(" ").toLowerCase();
  return haystack.includes(query.toLowerCase());
}
function normaliseMalro(row: any, startDate: string, endDate: string): GigmateEvent | null {
  const calendar = parseJsonField(row.calendar);
  const occurrence = Array.isArray(calendar) ? calendar.find((item: any) => {
    const date = String(item?.start || "").slice(0, 10);
    return date >= startDate && date <= endDate;
  }) : null;
  if (!occurrence) return null;
  const featured = parseJsonField(row.featuring);
  const artist = Array.isArray(featured)
    ? featured.map((person: any) => [person.firstname, person.lastname].filter(Boolean).join(" ")).filter(Boolean).join(", ")
    : "";
  const descriptions = parseJsonField(row.description);
  const english = Array.isArray(descriptions) ? descriptions.find((d: any) => String(d.lang || "").startsWith("en")) : null;
  const desc = english || (Array.isArray(descriptions) ? descriptions[0] : null);
  const booking = parseJsonField(row.booking_medium);
  const url = Array.isArray(booking) ? booking.find((item: any) => item.type === "url")?.data : "";
  const type = parseJsonField(row.type);
  return {
    id: "malro-" + row.id, source: "malro",
    title: desc?.title || artist || "Cultural event",
    artist: artist || undefined,
    genre: Array.isArray(type) ? type.join(", ") : undefined,
    venue: row.street || undefined, city: row.city || undefined, country: row.country || undefined,
    date: String(occurrence.start).slice(0, 10), time: String(occurrence.start).slice(11, 16) || undefined,
    price: occurrence.adult_fee === 0 ? "Free" : (occurrence.adult_fee != null ? row.currency + " " + occurrence.adult_fee : ""),
    url: desc?.url || url || "https://malro.org/",
    description: desc?.content || desc?.detail || "",
    image: row.image_url || undefined
  };
}
async function searchMalro(query: string, startDate: string, endDate: string): Promise<GigmateEvent[]> {
  const endExclusive = addDays(endDate, 1);
  const escaped = query.replace(/'/g, "''").replace(/[%_]/g, " ");
  const searchClause = escaped
    ? " AND (LOWER(city) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(street) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(featuring) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(description) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(type) LIKE '%" + escaped.toLowerCase() + "%')"
    : "";
  const sql = "SELECT id,status,updated_at,city,country,street,type,featuring,description,currency,calendar,booking_medium,image_url FROM events WHERE status='published' AND EXISTS (SELECT 1 FROM json_each(events.calendar) AS item WHERE json_extract(item.value,'$.start') >= '" + startDate + "T00:00' AND json_extract(item.value,'$.start') < '" + endExclusive + "T00:00')" + searchClause + " ORDER BY updated_at DESC LIMIT 60";
  const url = new URL("https://malro.org/sql/query");
  url.searchParams.set("format", "json"); url.searchParams.set("query", sql);
  const response = await fetch(url.toString(), { signal: AbortSignal.timeout(15000), headers: { "Accept": "application/json" } });
  if (!response.ok) throw new Error("MALRO returned HTTP " + response.status);
  const body = await response.json();
  const rows = Array.isArray(body) ? body : (Array.isArray(body?.results) ? body.results : (Array.isArray(body?.data) ? body.data : []));
  return rows.map((row: any) => normaliseMalro(row, startDate, endDate)).filter((event: GigmateEvent | null): event is GigmateEvent => !!event && matchesQuery(event, query));
}
async function searchLml(query: string, location: string, startDate: string, endDate: string): Promise<GigmateEvent[]> {
  const loc = location.trim().toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/\s+/g, "-") || "anywhere";
  const results: GigmateEvent[] = [];
  // The public unauthenticated endpoint limits each request to seven days.
  for (let cursor = startDate; cursor <= endDate; cursor = addDays(cursor, 7)) {
    const chunkEnd = [addDays(cursor, 6), endDate].sort()[0];
    const url = new URL("https://api.lml.live/gigs/query");
    url.searchParams.set("location", loc); url.searchParams.set("date_from", cursor); url.searchParams.set("date_to", chunkEnd);
    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(12000), headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("Live Music Locator returned HTTP " + response.status);
    const gigs = await response.json();
    if (!Array.isArray(gigs)) continue;
    for (const gig of gigs) {
      const acts = Array.isArray(gig.sets) ? gig.sets.map((set: any) => set?.act?.name).filter(Boolean) : [];
      const venue = gig.venue || {};
      const event: GigmateEvent = {
        id: "lml-" + gig.id, source: "lml", title: gig.name || acts[0] || "Live music event",
        artist: acts.join(", ") || undefined, genre: Array.isArray(gig.genre_tags) ? gig.genre_tags.join(", ") : undefined,
        venue: venue.name || undefined, city: loc === "anywhere" ? "Victoria" : loc.replace(/-/g, " "),
        region: "Victoria", country: "Australia", date: gig.date, time: gig.start_time || undefined,
        price: Array.isArray(gig.information_tags) && gig.information_tags.some((tag: string) => tag.toLowerCase() === "free") ? "Free" : "",
        url: gig.ticketing_url || (gig.id ? "https://lml.live/gigs/" + encodeURIComponent(gig.id) : "https://lml.live/"),
        description: [gig.description, Array.isArray(gig.genre_tags) ? gig.genre_tags.join(", ") : ""].filter(Boolean).join(" · ")
      };
      if (matchesQuery(event, query)) results.push(event);
    }
  }
  return results;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const input = await request.json();
    const query = cleanQuery(input.query);
    const location = cleanQuery(input.location || "anywhere").slice(0, 80);
    const startDate = input.startDate;
    const endDate = input.endDate;
    if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) {
      return json({ error: "Choose valid start and end dates." }, 400);
    }
    const days = Math.round((Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 86400000) + 1;
    if (days > 31) return json({ error: "Choose a date range of 31 days or less." }, 400);

    const events: GigmateEvent[] = [];
    const errors: string[] = [];
    const [malro, lml] = await Promise.allSettled([
      searchMalro(query, startDate, endDate),
      searchLml(query, location, startDate, endDate)
    ]);
    if (malro.status === "fulfilled") events.push(...malro.value); else errors.push("MALRO: " + String(malro.reason?.message || malro.reason));
    if (lml.status === "fulfilled") events.push(...lml.value); else errors.push("Live Music Locator: " + String(lml.reason?.message || lml.reason));

    const unique = new Map<string, GigmateEvent>();
    for (const event of events) unique.set(event.id, event);
    const sorted = [...unique.values()].sort((a,b) => String(a.date).localeCompare(String(b.date)) || String(a.time || "").localeCompare(String(b.time || "")));
    return json({
      events: sorted,
      errors,
      sources: [
        { id: "malro", name: "MALRO", attribution: "Open cultural event data", url: "https://malro.org/" },
        { id: "lml", name: "Live Music Locator", attribution: "Data courtesy of Live Music Locator: https://lml.live", url: "https://lml.live/" }
      ],
      coverageNote: "These free feeds do not include every concert worldwide. Results depend on provider coverage and published records."
    });
  } catch (error) {
    return json({ error: String((error as Error)?.message || error) }, 500);
  }
});