const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type GigmateEvent = {
  id: string;
  source: "malro" | "lml" | "stung" | "commusic" | "classical";
  title: string;
  artist?: string;
  genre?: string;
  venue?: string;
  city?: string;
  region?: string;
  country?: string;
  date?: string;
  time?: string;
  price?: string;
  url?: string;
  description?: string;
  image?: string;
};

const providerCache = new Map<string, { expiresAt: number; payload: any }>();

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=60" }
  });

function parseJsonField(value: unknown): any {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return value; }
}
function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}
function addDays(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function cleanQuery(value: unknown, max = 100): string {
  return String(value || "").trim().slice(0, max).replace(/[\u0000-\u001f]/g, " ");
}
function normalText(value: unknown): string {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function listText(value: unknown): string {
  if (Array.isArray(value)) return value.map((v: any) => typeof v === "string" ? v : (v?.name || v?.title || v?.label || "")).filter(Boolean).join(", ");
  if (value && typeof value === "object") return String((value as any).name || (value as any).title || "");
  return String(value || "");
}
function eventMatchesQuery(event: GigmateEvent, query: string): boolean {
  if (!query) return true;
  const haystack = normalText([event.title, event.artist, event.genre, event.venue, event.city, event.region, event.country, event.description].join(" "));
  return haystack.includes(normalText(query));
}
function genreAliases(genre: string): string[] {
  const key = normalText(genre).replace(/[^a-z0-9]/g, "");
  const aliases: Record<string, string[]> = {
    electronic: ["electronic", "techno", "house", "trance", "dnb", "drumbass", "electro", "edm"],
    edm: ["electronic", "techno", "house", "trance", "dnb", "drumbass", "electro", "edm"],
    drumbass: ["drumbass", "dnb"], dnb: ["drumbass", "dnb"],
    hiphop: ["hiphop", "rap"], rap: ["rap", "hiphop"],
    rb: ["rb", "rnb", "rhythmandblues", "soul"], rnb: ["rb", "rnb", "rhythmandblues", "soul"],
    indie: ["indie", "alternative"], alternative: ["alternative", "indie"],
    classical: ["classical", "orchestral", "opera", "chamber", "choral", "keyboard", "symphony"],
    orchestra: ["orchestra", "orchestral", "symphony", "classical"],
    orchestral: ["orchestral", "orchestra", "symphony", "classical"],
    chamber: ["chamber", "classical"], opera: ["opera", "classical"],
    choral: ["choral", "choir", "classical"]
  };
  return aliases[key] || [key];
}
function eventMatchesGenre(event: GigmateEvent, genre: string): boolean {
  if (!genre) return true;
  const haystack = normalText([event.genre, event.title, event.artist, event.description].join(" ")).replace(/[^a-z0-9]/g, "");
  return genreAliases(genre).some(term => haystack.includes(term.replace(/[^a-z0-9]/g, "")));
}
const COUNTRY_CODES: Record<string, string> = {
  australia: "AU", au: "AU", "new zealand": "NZ", nz: "NZ",
  singapore: "SG", sg: "SG", japan: "JP", jp: "JP",
  "south korea": "KR", korea: "KR", kr: "KR",
  germany: "DE", de: "DE", france: "FR", fr: "FR",
  "united kingdom": "GB", "great britain": "GB", uk: "GB", gb: "GB",
  netherlands: "NL", holland: "NL", nl: "NL", ireland: "IE", ie: "IE",
  usa: "US", us: "US", "united states": "US", "united states of america": "US",
  canada: "CA", ca: "CA", brazil: "BR", br: "BR",
  "south africa": "ZA", za: "ZA", italy: "IT", it: "IT",
  spain: "ES", es: "ES", portugal: "PT", pt: "PT",
  sweden: "SE", se: "SE", norway: "NO", no: "NO",
  denmark: "DK", dk: "DK", finland: "FI", fi: "FI",
  switzerland: "CH", ch: "CH", austria: "AT", at: "AT"
};
function countryCodeFor(value: string): string {
  const key = normalText(value).trim().toLowerCase();
  return COUNTRY_CODES[key] || (/^[a-z]{2}$/.test(key) ? key.toUpperCase() : "");
}
function eventMatchesLocation(event: GigmateEvent, location: string): boolean {
  const value = normalText(location).trim();
  if (!value || value === "anywhere") return true;
  const terms = value.split(/[,\s]+/).filter(Boolean);
  const haystack = normalText([event.venue, event.city, event.region, event.country, event.description].join(" "));
  const countryAliases: Record<string, string[]> = {
    uk: ["uk", "gb", "united kingdom", "great britain"], gb: ["gb", "uk", "united kingdom", "great britain"],
    "united kingdom": ["united kingdom", "great britain", "uk", "gb"],
    usa: ["usa", "us", "united states", "united states of america"], us: ["usa", "us", "united states", "united states of america"],
    "united states": ["united states", "united states of america", "usa", "us"],
    australia: ["australia", "au"], au: ["au", "australia"],
    "new zealand": ["new zealand", "nz"], nz: ["nz", "new zealand"],
    germany: ["germany", "de"], de: ["de", "germany"],
    france: ["france", "fr"], fr: ["fr", "france"],
    canada: ["canada", "ca"], ca: ["ca", "canada"],
    japan: ["japan", "jp"], jp: ["jp", "japan"],
    singapore: ["singapore", "sg"], sg: ["sg", "singapore"],
    "south africa": ["south africa", "za"], za: ["za", "south africa"],
    brazil: ["brazil", "br"], br: ["br", "brazil"],
    netherlands: ["netherlands", "nl"], nl: ["nl", "netherlands"],
    uae: ["uae", "united arab emirates"], ae: ["ae", "united arab emirates"]
  };
  return terms.every(term => (countryAliases[term] || [term]).some(alias => haystack.includes(alias)));
}
function eventInRange(event: GigmateEvent, startDate: string, endDate: string): boolean {
  return !!event.date && event.date >= startDate && event.date <= endDate;
}
function safeIsoDate(value: unknown): string {
  if (!value) return "";
  const match = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}
function extractEvents(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.events)) return payload.events;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.concerts)) return payload.concerts;
  if (Array.isArray(payload?.data?.events)) return payload.data.events;
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  if (Array.isArray(payload?.results?.events)) return payload.results.events;
  return [];
}
async function fetchJson(url: URL, timeoutMs = 15000, cacheTtlMs = 300000): Promise<any> {
  const key = url.toString();
  const cached = providerCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.payload;
  const response = await fetch(key, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (live music discovery)" }
  });
  if (!response.ok) throw new Error("HTTP " + response.status + " from " + url.hostname);
  const payload = await response.json();
  if (providerCache.size >= 120) {
    const oldestKey = providerCache.keys().next().value;
    if (oldestKey) providerCache.delete(oldestKey);
  }
  providerCache.set(key, { expiresAt: Date.now() + cacheTtlMs, payload });
  return payload;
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
    : listText(featured);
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
    genre: listText(type) || undefined,
    venue: row.street || undefined, city: row.city || undefined, country: row.country || undefined,
    date: String(occurrence.start).slice(0, 10),
    time: String(occurrence.start).slice(11, 16) || undefined,
    price: occurrence.adult_fee === 0 ? "Free" : (occurrence.adult_fee != null ? row.currency + " " + occurrence.adult_fee : ""),
    url: desc?.url || url || "https://malro.org/",
    description: desc?.content || desc?.detail || "",
    image: row.image_url || undefined
  };
}
async function searchMalro(query: string, location: string, startDate: string, endDate: string): Promise<GigmateEvent[]> {
  const endExclusive = addDays(endDate, 1);
  const escaped = query.replace(/'/g, "''").replace(/[%_]/g, " ");
  const searchClause = escaped
    ? " AND (LOWER(city) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(street) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(featuring) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(description) LIKE '%" + escaped.toLowerCase() + "%' OR LOWER(type) LIKE '%" + escaped.toLowerCase() + "%')"
    : "";
  const locationTerms = normalText(location).trim() === "anywhere" ? [] : normalText(location).split(/[,\s]+/).filter(Boolean);
  const locationClause = locationTerms.map(term => {
    const safeTerm = term.replace(/'/g, "''").replace(/[%_]/g, " ");
    return "(LOWER(COALESCE(city,'')) LIKE '%" + safeTerm + "%' OR LOWER(COALESCE(street,'')) LIKE '%" + safeTerm + "%' OR LOWER(COALESCE(country,'')) LIKE '%" + safeTerm + "%' OR LOWER(COALESCE(description,'')) LIKE '%" + safeTerm + "%')";
  }).map(clause => " AND " + clause).join("");
  const sql = "SELECT id,status,updated_at,city,country,street,type,featuring,description,currency,calendar,booking_medium,image_url FROM events WHERE status='published' AND EXISTS (SELECT 1 FROM json_each(events.calendar) AS item WHERE json_extract(item.value,'$.start') >= '" + startDate + "T00:00' AND json_extract(item.value,'$.start') < '" + endExclusive + "T00:00')" + searchClause + locationClause + " ORDER BY updated_at DESC LIMIT 150";
  const url = new URL("https://malro.org/sql/query");
  url.searchParams.set("format", "json");
  url.searchParams.set("query", sql);
  const body = await fetchJson(url);
  const rows = extractEvents(body);
  return rows.map((row: any) => normaliseMalro(row, startDate, endDate))
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event &&
      eventMatchesQuery(event, query) && eventMatchesLocation(event, location));
}

function normaliseStung(item: any): GigmateEvent | null {
  const rawDate = item.start_utc || item.start_at || item.start_date || item.starts_at || item.date || item.event_date;
  const date = safeIsoDate(rawDate);
  if (!date) return null;
  const venueObject = item.venue && typeof item.venue === "object" ? item.venue : {};
  const artists = item.artists || item.lineup || item.performers || item.artist;
  const artist = listText(artists);
  const genres = item.genres || item.genre || item.tags;
  const slug = item.slug || item.id;
  const url = item.ticket_url || item.event_url || item.url || (slug ? "https://stungevents.com/event/" + encodeURIComponent(String(slug)) : "");
  const category = normalText(item.category || item.event_type || "");
  if (category && !["concert", "concerts", "music", "music event", "festival", "festivals"].some(v => category.includes(v))) return null;
  return {
    id: "stung-" + String(slug || [item.title, date, item.city].join("-")),
    source: "stung",
    title: item.title || item.name || item.event_name || "Live music event",
    artist: artist || undefined,
    genre: listText(genres) || undefined,
    venue: item.venue_name || venueObject.name || item.venue || undefined,
    city: item.city || venueObject.city || undefined,
    region: item.region || item.state || undefined,
    country: item.country || venueObject.country || undefined,
    date,
    time: String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : (item.local_time || item.time || undefined),
    price: item.price_text || item.price || undefined,
    url,
    description: item.description || item.summary || ""
  };
}
async function searchStung(query: string, location: string, genre: string, startDate: string, endDate: string, diagnostic: Record<string, unknown> = {}): Promise<GigmateEvent[]> {
  const eventsUrl = new URL("https://api.stungevents.com/events");
  eventsUrl.searchParams.set("category", "concerts");
  eventsUrl.searchParams.set("from", startDate);
  eventsUrl.searchParams.set("to", endDate);
  eventsUrl.searchParams.set("limit", "100");
  eventsUrl.searchParams.set("offset", "0");
  if (location && normalText(location) !== "anywhere") {
    const parts = location.split(",").map((v: string) => v.trim());
    const city = parts[0];
    const code = parts.length === 1 ? countryCodeFor(city) : countryCodeFor(parts[parts.length - 1]);
    if (code && parts.length === 1) eventsUrl.searchParams.set("country", code);
    else {
      eventsUrl.searchParams.set("city", city);
      if (code) eventsUrl.searchParams.set("country", code);
    }
  }
  const urls = [eventsUrl];
  if (query) {
    const searchUrl = new URL("https://api.stungevents.com/search");
    searchUrl.searchParams.set("q", query);
    urls.push(searchUrl);
  }
  const payloads = await Promise.all(urls.map(url => fetchJson(url)));
  const rows = payloads.flatMap(extractEvents);
  const uniqueRows = new Map<string, any>();
  rows.forEach((item: any, index: number) => uniqueRows.set(String(item.slug || item.id || [item.title, item.start_utc, item.city, index].join("|")), item));
  const raw = [...uniqueRows.values()];
  const normalised = raw.map(normaliseStung).filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event => eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) && eventMatchesGenre(event, genre) && eventMatchesLocation(event, location));
  diagnostic.rawCount = raw.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.sampleFields = raw[0] ? Object.keys(raw[0]).slice(0, 18) : [];
  diagnostic.requestedCity = location;
  return matched;
}
function normaliseCommusic(item: any): GigmateEvent | null {
  const venue = item.venue && typeof item.venue === "object" ? item.venue : {};
  const rawDate = item.start_at || item.startAt || item.starts_at || item.start_date || item.date_start || item.start_datetime || item.startDateTime || item.start_utc || item.event_start || item.event_start_at || item.event_date || item.date || item.datetime || item.start;
  const date = safeIsoDate(rawDate);
  if (!date) return null;
  const artists = item.artists || item.lineup || item.performers || item.artist;
  return {
    id: "commusic-" + String(item.id || item.slug || [item.title, date, item.city].join("-")),
    source: "commusic",
    title: item.title || item.name || item.event_name || "Live music event",
    artist: listText(artists) || undefined,
    genre: listText(item.genres || item.genre || item.tags) || undefined,
    venue: venue.name || item.venue_name || (typeof item.venue === "string" ? item.venue : undefined),
    city: item.city || item.city_name || venue.city || item.place?.city || undefined,
    region: item.region || item.state || undefined,
    country: item.country || item.country_name || venue.country || item.place?.country || undefined,
    date,
    time: String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : (item.time || undefined),
    price: item.price_text || item.price || undefined,
    url: item.ticket_url || item.url || item.event_url || undefined,
    description: item.description || item.summary || ""
  };
}
async function searchCommusic(query: string, location: string, genre: string, startDate: string, endDate: string, diagnostic: Record<string, unknown> = {}): Promise<GigmateEvent[]> {
  const pages = location && normalText(location) !== "anywhere" ? 3 : 2;
  const urls: URL[] = [];
  for (let page = 0; page < pages; page++) {
    const url = new URL("https://commusicenter.com/api/v1/events");
    url.searchParams.set("limit", "50");
    url.searchParams.set("offset", String(page * 50));
    if (location && normalText(location) !== "anywhere") {
      const parts = location.split(",").map((v: string) => v.trim());
      const first = parts[0];
      if (!countryCodeFor(first)) url.searchParams.set("city", first);
    }
    urls.push(url);
  }
  const payloads = await Promise.all(urls.map(url => fetchJson(url)));
  const rows = payloads.flatMap(extractEvents);
  const seen = new Map<string, any>();
  rows.forEach((item: any, index: number) => seen.set(String(item.id || item.slug || [item.title, item.start_at || item.date, item.city, index].join("|")), item));
  const raw = [...seen.values()];
  const normalised = raw.map(normaliseCommusic).filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event => eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) && eventMatchesGenre(event, genre) && eventMatchesLocation(event, location));
  diagnostic.rawCount = raw.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.sampleFields = raw[0] ? Object.keys(raw[0]).slice(0, 18) : [];
  diagnostic.requestedCity = location;
  return matched;
}
function isClassicalGenre(genre: string): boolean {
  return /classical|opera|orchestral|orchestra|chamber|choral|symphony|keyboard/i.test(genre);
}
function classicalGenreFilters(genre: string): string[] {
  const value = normalText(genre);
  if (value.includes("opera")) return ["opera"];
  if (value.includes("chamber")) return ["chamber"];
  if (value.includes("choral") || value.includes("choir")) return ["choral"];
  if (value.includes("keyboard")) return ["keyboard"];
  if (value.includes("orchestra") || value.includes("symphony")) return ["orchestral"];
  return ["orchestral", "opera", "chamber", "choral"];
}
function normaliseClassical(item: any): GigmateEvent | null {
  const rawDate = item.date_start || item.start || item.date || "";
  const date = safeIsoDate(rawDate);
  if (!date || item.status === "cancelled" || item.status === "postponed") return null;
  const performers = Array.isArray(item.performers) ? item.performers.map((p: any) => p?.name).filter(Boolean).join(", ") : "";
  const presenters = Array.isArray(item.presenters) ? item.presenters.map((p: any) => p?.name).filter(Boolean).join(", ") : "";
  const program = Array.isArray(item.program) ? item.program.map((p: any) => p?.work_display).filter(Boolean).join(", ") : "";
  return {
    id: "classical-" + String(item.id || [item.concert_title, date, item.city_name].join("-")),
    source: "classical",
    title: item.concert_title || item.title || presenters || performers || "Classical concert",
    artist: performers || undefined,
    genre: listText(item.genres) || "Classical",
    venue: item.venue_name || undefined,
    city: item.city_name || undefined,
    country: item.country_name || item.country_code || undefined,
    date,
    time: String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : undefined,
    url: item.url || item.source_url || undefined,
    description: program
  };
}
async function searchClassicalMap(genre: string, location: string, startDate: string, endDate: string): Promise<GigmateEvent[]> {
  if (!isClassicalGenre(genre)) return [];
  let cityId = "";
  let countryCode = "";
  if (location && normalText(location) !== "anywhere") {
    const parts = location.split(",").map((v: string) => v.trim());
    const cityName = parts[0];
    countryCode = countryCodeFor(cityName);
    if (!countryCode) {
      const cityUrl = new URL("https://classicalconcertmap.com/data/cities.json");
      const cityPayload = await fetchJson(cityUrl, 15000, 86400000);
      const cities = Array.isArray(cityPayload) ? cityPayload : (cityPayload?.cities || cityPayload?.data || []);
      const matched = cities.find((c: any) => normalText(c.name) === normalText(cityName)) ||
        cities.find((c: any) => normalText(c.name).startsWith(normalText(cityName)));
      if (matched) {
        cityId = String(matched.id);
        if (matched.country_code) countryCode = String(matched.country_code);
      } else if (parts.length > 1 && countryCodeFor(parts[1])) {
        countryCode = countryCodeFor(parts[1]);
      } else {
        return [];
      }
    }
    if (!countryCode && parts.length > 1) countryCode = countryCodeFor(parts[1]);
  }
  const genres = classicalGenreFilters(genre);
  const results: GigmateEvent[] = [];
  for (const classicalGenre of genres) {
    const url = new URL("https://classicalconcertmap.com/api/concerts");
    url.searchParams.set("genre", classicalGenre);
    url.searchParams.set("from", startDate);
    url.searchParams.set("to", endDate);
    url.searchParams.set("status", "performed");
    url.searchParams.set("limit", "100");
    if (cityId) url.searchParams.set("city", cityId);
    else if (countryCode) url.searchParams.set("country", countryCode);
    const payload = await fetchJson(url);
    const records = Array.isArray(payload?.concerts) ? payload.concerts : extractEvents(payload);
    results.push(...records.map(normaliseClassical).filter((event: GigmateEvent | null): event is GigmateEvent => !!event &&
      eventInRange(event, startDate, endDate) && eventMatchesLocation(event, location)));
  }
  return results;
}

function shouldSearchLml(location: string): boolean {
  const value = normalText(location);
  if (!value || value === "anywhere") return false;
  return /victoria|melbourne|fitzroy|collingwood|st kilda|richmond|goldfields|yarra/i.test(value);
}
async function searchLml(query: string, location: string, genre: string, startDate: string, endDate: string): Promise<GigmateEvent[]> {
  const loc = location.split(",")[0].trim().toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/\s+/g, "-") || "anywhere";
  const results: GigmateEvent[] = [];
  for (let cursor = startDate; cursor <= endDate; cursor = addDays(cursor, 7)) {
    const chunkEnd = [addDays(cursor, 6), endDate].sort()[0];
    const url = new URL("https://api.lml.live/gigs/query");
    url.searchParams.set("location", loc);
    url.searchParams.set("date_from", cursor);
    url.searchParams.set("date_to", chunkEnd);
    const response = await fetchJson(url, 12000);
    const gigs = extractEvents(response);
    for (const gig of gigs) {
      const acts = Array.isArray(gig.sets) ? gig.sets.map((set: any) => set?.act?.name).filter(Boolean) : [];
      const venue = gig.venue || {};
      const event: GigmateEvent = {
        id: "lml-" + gig.id, source: "lml", title: gig.name || acts[0] || "Live music event",
        artist: acts.join(", ") || undefined,
        genre: Array.isArray(gig.genre_tags) ? gig.genre_tags.join(", ") : undefined,
        venue: [venue.name, venue.address].filter(Boolean).join(" · ") || undefined,
        city: loc === "anywhere" ? undefined : location.split(",")[0].trim(),
        region: /victoria|melbourne|fitzroy|collingwood|st kilda|richmond|goldfields|yarra/i.test(location) ? "Victoria" : undefined,
        country: /victoria|melbourne|fitzroy|collingwood|st kilda|richmond|goldfields|yarra/i.test(location) ? "Australia" : undefined,
        date: gig.date, time: gig.start_time || undefined,
        price: Array.isArray(gig.information_tags) && gig.information_tags.some((tag: string) => String(tag).toLowerCase() === "free") ? "Free" : "",
        url: gig.ticketing_url || (gig.id ? "https://lml.live/gigs/" + encodeURIComponent(gig.id) : "https://lml.live/"),
        description: [gig.description, Array.isArray(gig.genre_tags) ? gig.genre_tags.join(", ") : ""].filter(Boolean).join(" · ")
      };
      if (eventInRange(event, startDate, endDate) && eventMatchesQuery(event, query) &&
        eventMatchesGenre(event, genre) && eventMatchesLocation(event, location)) results.push(event);
    }
  }
  return results;
}
function dedupeEvents(events: GigmateEvent[]): GigmateEvent[] {
  const unique = new Map<string, GigmateEvent>();
  for (const event of events) {
    const key = [
      normalText(event.title).replace(/[^a-z0-9]/g, ""),
      event.date || "",
      normalText(event.city).replace(/[^a-z0-9]/g, ""),
      normalText(event.venue).replace(/[^a-z0-9]/g, "")
    ].join("|");
    if (!unique.has(key)) unique.set(key, event);
  }
  return [...unique.values()].sort((a, b) =>
    String(a.date).localeCompare(String(b.date)) || String(a.time || "").localeCompare(String(b.time || "")));
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const input = await request.json();
    const query = cleanQuery(input.query);
    const location = cleanQuery(input.location || "anywhere", 100);
    const genre = cleanQuery(input.genre, 60);
    const startDate = input.startDate;
    const endDate = input.endDate;
    if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) {
      return json({ error: "Choose valid start and end dates." }, 400);
    }
    const days = Math.round((Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 86400000) + 1;
    if (days > 31) return json({ error: "Choose a date range of 31 days or less." }, 400);

    const providerDiagnostics: Record<string, unknown>[] = [];
    const providers = [
      { name: "MALRO", run: (detail: Record<string, unknown>) => searchMalro(query, location, startDate, endDate) },
      { name: "StungEvents", run: (detail: Record<string, unknown>) => searchStung(query, location, genre, startDate, endDate, detail) },
      { name: "Commusic Center", run: (detail: Record<string, unknown>) => searchCommusic(query, location, genre, startDate, endDate, detail) },
      { name: "Classical Concert Map", run: (detail: Record<string, unknown>) => searchClassicalMap(genre, location, startDate, endDate) },
      ...(shouldSearchLml(location) ? [{ name: "Live Music Locator", run: (detail: Record<string, unknown>) => searchLml(query, location, genre, startDate, endDate) }] : [])
    ];
    const settled = await Promise.allSettled(providers.map(async provider => {
      const detail: Record<string, unknown> = { name: provider.name };
      providerDiagnostics.push(detail);
      const results = await provider.run(detail);
      if (detail.matchedCount === undefined) detail.matchedCount = results.length;
      return results;
    }));
    const events: GigmateEvent[] = [];
    const errors: string[] = [];
    settled.forEach((result, index) => {
      if (result.status === "fulfilled") events.push(...result.value);
      else {
        const reason = String((result.reason as any)?.message || result.reason);
        errors.push(providers[index].name + ": " + reason);
        const detail = providerDiagnostics.find(item => item.name === providers[index].name);
        if (detail) detail.error = reason;
      }
    });
    const sorted = dedupeEvents(events);
    return json({
      events: sorted,
      errors,
      providerDiagnostics,
      sources: [
        { id: "stung", name: "StungEvents", attribution: "Event data courtesy of StungEvents", url: "https://stungevents.com/" },
        { id: "commusic", name: "Commusic Center", attribution: "Music event data courtesy of Commusic Center", url: "https://commusicenter.com/data" },
        { id: "classical", name: "Classical Concert Map", attribution: "Concert listings courtesy of Classical Concert Map", url: "https://classicalconcertmap.com/" },
        { id: "malro", name: "MALRO", attribution: "Open cultural event data", url: "https://malro.org/" },
        { id: "lml", name: "Live Music Locator", attribution: "Data courtesy of Live Music Locator: https://lml.live", url: "https://lml.live/" }
      ],
      coverageNote: "Gigmate combines global and regional free event sources. Coverage differs by provider and country; no source contains every gig worldwide."
    });
  } catch (error) {
    return json({ error: String((error as Error)?.message || error) }, 500);
  }
});
