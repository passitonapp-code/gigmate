const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type GigmateEvent = {
  id: string;
  source: "headliner" | "malro" | "lml" | "classical" | "oneticket" | "brisbane-council" | "openwebninja" | "musick";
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
    drumbass: ["drum and bass", "drumbass", "dnb"], dnb: ["drum and bass", "drumbass", "dnb"],
    hiphop: ["hip hop", "hiphop", "rap"], rap: ["hip hop", "hiphop", "rap"],
    rb: ["r and b", "r b", "rnb", "rhythm and blues", "soul"], rnb: ["r and b", "r b", "rnb", "rhythm and blues", "soul"],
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
  const key = normalText(genre).replace(/[^a-z0-9]/g, "");
  const haystack = normalText([event.genre, event.title, event.artist, event.description].join(" "));
  // Avoid matching unrelated event names such as "Rock climbing" as music genres.
  if (key === "rock" && /\brock[ -]?climbing\b|\brock fishing\b|\brock pool\b/.test(haystack)) return false;
  if ((key === "electronic" || key === "edm" || key === "house") &&
      /\bhouse party\b/.test(haystack) && !/\bhouse music\b/.test(haystack)) return false;
  if (key === "pop" && /\bpop[ -]?up\b/.test(haystack)) return false;
  if (key === "metal" && /\bmetal(work|working|sculpture|fabrication)\b/.test(haystack)) return false;
  const matchesTerm = (term: string) => {
    const words = normalText(term).split(/[^a-z0-9]+/).filter(Boolean);
    if (!words.length) return false;
    const pattern = words.join("[^a-z0-9]+");
    return new RegExp("(^|[^a-z0-9])" + pattern + "($|[^a-z0-9])").test(haystack);
  };
  return genreAliases(genre).some(matchesTerm);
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
australia: ["australia", "au"], au: ["au", "australia"], qld: ["qld", "queensland"], queensland: ["queensland", "qld"],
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
  if (Array.isArray(payload?.events_results)) return payload.events_results;
  if (Array.isArray(payload?.results)) return payload.results;
  if (Array.isArray(payload?.records)) return payload.records;
  if (Array.isArray(payload?.result)) return payload.result;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.concerts)) return payload.concerts;
  if (Array.isArray(payload?._embedded?.events)) return payload._embedded.events;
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

function isLikelyMusicPerformance(event: GigmateEvent, query: string): boolean {
  const genreText = normalText(event.genre);
  // Generic data labels such as "Music" are not evidence that an event is a gig.
  const specificGenre = /^(music|live music|event|events)$/i.test(genreText) ? "" : event.genre;
  const text = normalText([
    event.title, event.artist, specificGenre, event.description, event.venue
  ].join(" "));

  // Exclude classes, children's activities, talks and audiovisual screenings.
  if (/\b(workshop|masterclass|lesson|lessons|training|course|class|classes|storytime|story time|baby rhyme|babies|baby|toddler|infants?|first 5 forever|cheeky monkey|kids? groups?|rhymes?|weaving|painting|paint and sip|craft|retreat|yoga|volunteer|walking tour|museum tour|guided tour|talk|panel|lecture|book launch|heritage stories|planetarium|skydome|astronomy|screening|film|movie|cinema|immersive experience|projection|exhibition|sound and light show|fitness|workout|exercise|climb(?:ing)?|zumba|running club|cycling class)\b/i.test(text)) {
    return false;
  }

  // For a specific artist search, a verified artist/title match is sufficient.
  if (query && eventMatchesQuery(event, query)) return true;

  const performanceTerms = /\b(music|concert|gig|live music|live performance|band|festival|dj set|tour|tribute|singer|songwriter|orchestra|symphony|opera|jazz|rock|metal|punk|hip.?hop|rap|blues|classical|electronic|techno|house|drum.?and.?bass|country|folk|reggae|choir|ensemble|musician|vocalist)\b/i;
  return performanceTerms.test(text);
}


const MUSICK_RAPIDAPI_HOST = "tsn.p.rapidapi.com";

function musickCityFor(location: string): string | null {
  const value = normalText(location).trim();
  if (!value || value === "anywhere" || value === "australia") return null;
  const first = location.split(",")[0].trim();
  const key = normalText(first);
  const knownCities = new Set([
    "adelaide", "brisbane", "canberra", "darwin", "gold coast", "hobart",
    "melbourne", "perth", "sydney", "cairns", "geelong", "townsville",
    "toowoomba", "sunshine coast", "newcastle", "wollongong", "ballarat",
    "bendigo", "byron bay", "margaret river", "ballina", "tamworth",
    "mount gambier", "launceston", "alice springs", "port lincoln",
    "hervey bay", "mackay", "rockhampton", "bundaberg", "geraldton",
    "kalgoorlie", "bunbury", "goulburn", "albury", "wodonga"
  ]);
  if (knownCities.has(key)) return first;
  if (value.includes("australia") && first && key !== "australia") return first;
  return null;
}

function shouldSearchMusick(location: string): boolean {
  const value = normalText(location).trim();
  if (!value || value === "anywhere") return false;
  if (value === "australia" || value.includes("australia")) return true;
  return musickCityFor(location) !== null;
}

function normaliseMusick(item: any): GigmateEvent | null {
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const date = safeIsoDate(item?.date || item?.start || item?.start_at || item?.datetime);
  if (!date) return null;
  const artists = Array.isArray(item?.artists)
    ? item.artists.map((artist: any) => typeof artist === "string" ? artist : artist?.name).filter(Boolean)
    : [];
  const price = item?.price && typeof item.price === "object" ? item.price : {};
  let priceText = "";
  if (Number.isFinite(Number(price.min)) && Number.isFinite(Number(price.max))) {
    priceText = Number(price.min) === Number(price.max)
      ? "$" + Number(price.min).toFixed(2)
      : "$" + Number(price.min).toFixed(2) + "–$" + Number(price.max).toFixed(2);
  } else if (Number.isFinite(Number(price.min))) {
    priceText = "From $" + Number(price.min).toFixed(2);
  } else if (typeof item?.price === "string") {
    priceText = item.price;
  }
  const title = item?.title || item?.name || artists[0] || "Live music event";
  const city = item?.city || venue?.city || "";
  const country = item?.country || venue?.country || "Australia";
  const genres = listText(item?.genres || item?.genre || item?.tags);
  return {
    id: "musick-" + String(item?.id || [title, date, city, venue?.name].join("-")),
    source: "musick",
    title,
    artist: artists.join(", ") || (typeof item?.artist === "string" ? item.artist : undefined),
    genre: genres || "Live music",
    venue: venue?.name || item?.venue_name || undefined,
    city: city || undefined,
    region: item?.state || item?.region || venue?.state || venue?.region || undefined,
    country,
    date,
    time: item?.time || item?.start_time || item?.startTime || undefined,
    price: priceText,
    url: typeof item?.ticket_url === "string" && /^https?:\/\//i.test(item.ticket_url)
      ? item.ticket_url : (typeof item?.url === "string" && /^https?:\/\//i.test(item.url) ? item.url : undefined),
    description: typeof item?.description === "string" ? item.description : "",
    image: typeof item?.image === "string" && /^https?:\/\//i.test(item.image) ? item.image : undefined
  };
}

async function searchMusick(
  query: string,
  location: string,
  genre: string,
  startDate: string,
  endDate: string,
  apiKey: string,
  diagnostic: Record<string, unknown> = {}
): Promise<GigmateEvent[]> {
  const url = new URL("https://" + MUSICK_RAPIDAPI_HOST + "/v1/gigs");
  url.searchParams.set("from", startDate);
  url.searchParams.set("to", endDate);
  url.searchParams.set("limit", "100");
  url.searchParams.set("offset", "0");
  const city = musickCityFor(location);
  if (city) url.searchParams.set("city", city);

  const cacheKey = "musick:" + url.toString();
  const cached = providerCache.get(cacheKey);
  let payload: any;
  if (cached && cached.expiresAt > Date.now()) {
    payload = cached.payload;
    diagnostic.cache = "warm function cache";
  } else {
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(18000),
      headers: {
        "Accept": "application/json",
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": MUSICK_RAPIDAPI_HOST
      }
    });
    if (!response.ok) {
      const details = (await response.text()).slice(0, 240);
      throw new Error("Musick API HTTP " + response.status + (details ? ": " + details : ""));
    }
    payload = await response.json();
    if (providerCache.size >= 120) {
      const oldestKey = providerCache.keys().next().value;
      if (oldestKey) providerCache.delete(oldestKey);
    }
    providerCache.set(cacheKey, { expiresAt: Date.now() + 900000, payload });
  }

  const rows = Array.isArray(payload?.gigs) ? payload.gigs : extractEvents(payload);
  const normalised = rows.map(normaliseMusick)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const locationFilter = city || (normalText(location).trim() === "australia" ? "Australia" : location);
  const matched = normalised.filter((event: GigmateEvent) =>
    eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) &&
    eventMatchesGenre(event, genre) &&
    eventMatchesLocation(event, locationFilter) &&
    isLikelyMusicPerformance(event, query)
  );

  diagnostic.requestedCity = city;
  diagnostic.rawCount = rows.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.totalAvailable = payload?.meta?.total ?? rows.length;
  diagnostic.pageLimit = 100;
  diagnostic.note = "Australian live-music feed; refreshed nightly. Search results are capped to one 100-gig page per request.";
  return matched;
}

function normaliseOneTicket(item: any, requestedLocation: string): GigmateEvent | null {
  const rawDate = item.start_at || item.startAt || item.start || item.starts_at || item.startsAt ||
    item.start_datetime || item.startDate || item.starts_on || item.event_date || item.date || item.datetime || "";
  const date = safeIsoDate(rawDate);
  if (!date) return null;
  const venue = item.venue && typeof item.venue === "object" ? item.venue : {};
  const locationText = typeof item.location === "string" ? item.location : "";
  const city = venue.city || item.city || locationText.split(",").slice(-2)[0]?.trim() ||
    (requestedLocation && normalText(requestedLocation) !== "anywhere" ? requestedLocation.split(",")[0].trim() : undefined);
  const country = item.country || venue.country || (/AUD/i.test(item.currency || "") ? "Australia" : undefined);
  const artists = item.artist || item.artists || item.performers || item.headliner;
  return {
    id: "oneticket-" + String(item.slug || item.id || [item.title, date, city].join("-")),
    source: "oneticket",
    title: item.title || item.name || "Live music event",
    artist: listText(artists) || undefined,
    genre: listText(item.genre || item.category || item.tags) || undefined,
    venue: venue.name || item.venue_name || (typeof item.venue === "string" ? item.venue : undefined),
    city: city || undefined,
    region: item.region || venue.region || undefined,
    country: country || undefined,
    date,
    time: String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : undefined,
    price: item.priceFrom != null ? String(item.currency || "AUD") + " " + item.priceFrom : (item.free ? "Free" : ""),
    url: item.bookUrl || item.url || item.eventUrl || (item.slug ? "https://oneticket.com.au/e/" + encodeURIComponent(item.slug) : undefined),
    description: item.summary || item.description || locationText,
    image: item.image || item.imageUrl || undefined
  };
}

async function searchOneTicket(query: string, location: string, startDate: string, endDate: string, diagnostic: Record<string, unknown> = {}): Promise<GigmateEvent[]> {
  const base = new URL("https://oneticket.com.au/api/v1/events");
  if (query) base.searchParams.set("q", query);
  if (location && normalText(location) !== "anywhere") {
    const city = location.split(",")[0].trim();
    if (city && !countryCodeFor(city)) base.searchParams.set("city", normalText(city));
  }
  base.searchParams.set("from", startDate);
  base.searchParams.set("to", endDate);
  base.searchParams.set("limit", "20");

  const rows: any[] = [];
  let cursor = "";
  let pagesRequested = 0;
  for (let page = 0; page < 3; page++) {
    const url = new URL(base.toString());
    if (cursor) url.searchParams.set("cursor", cursor);
    const payload = await fetchJson(url, 12000, 3600000);
    pagesRequested++;
    const events = Array.isArray(payload?.events) ? payload.events : extractEvents(payload);
    rows.push(...events);
    cursor = payload?.nextCursor || "";
    if (!cursor || !events.length) break;
  }
  const normalised = rows.map((item: any) => normaliseOneTicket(item, location))
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event => eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) && eventMatchesLocation(event, location) &&
    isLikelyMusicPerformance(event, query));
  diagnostic.rawCount = rows.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.pagesRequested = pagesRequested;
  diagnostic.totalAvailable = "One Ticket public listings only";
  return matched;
}

function normaliseBrisbaneCouncil(item: any): GigmateEvent | null {
  const rawDate = item.start_datetime || item.start || item.date || "";
  const date = safeIsoDate(rawDate);
  if (!date) return null;
  const bookingsHtml = String(item.bookings || "");
  const bookingLink = bookingsHtml.match(/href=["'](https:[^"']+)["']/i)?.[1] || "";
  const description = String(item.description || item.summary || "")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ").trim();
  const eventUrl = bookingLink || item.web_link || item.url || "";
  const type = listText(item.event_type || item.primaryeventtype || item.eventtype);
  return {
    id: "brisbane-council-" + String(item.uid || item.recordid || item.id || [item.subject, date, item.location].join("-")),
    source: "brisbane-council",
    title: item.subject || item.title || "Brisbane music event",
    artist: item.artist || undefined,
    genre: type || undefined,
    venue: item.venue || item.location || undefined,
    city: "Brisbane",
    region: "Queensland",
    country: "Australia",
    date,
    time: String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : undefined,
    price: item.cost || "",
    url: eventUrl || undefined,
    description,
    image: item.eventimage || undefined
  };
}

function headlinerRegionFor(location: string): { slug: string; country: string } | null {
  const first = normalText(location).split(",")[0].trim().replace(/[^a-z0-9]+/g, " ");
  const regions: Record<string, { slug: string; country: string }> = {
    brisbane: { slug: "brisbane", country: "Australia" },
    melbourne: { slug: "melbourne", country: "Australia" },
    sydney: { slug: "sydney", country: "Australia" },
    perth: { slug: "perth", country: "Australia" },
    auckland: { slug: "auckland", country: "New Zealand" },
    london: { slug: "london", country: "United Kingdom" },
    dublin: { slug: "dublin", country: "Ireland" },
    oslo: { slug: "oslo", country: "Norway" },
    berlin: { slug: "berlin", country: "Germany" },
    amsterdam: { slug: "amsterdam", country: "Netherlands" },
    prague: { slug: "prague", country: "Czechia" },
    hamburg: { slug: "hamburg", country: "Germany" },
    toronto: { slug: "toronto", country: "Canada" },
    montreal: { slug: "montreal", country: "Canada" },
    vancouver: { slug: "vancouver", country: "Canada" },
    brussels: { slug: "brussels", country: "Belgium" },
    stockholm: { slug: "stockholm", country: "Sweden" },
    munich: { slug: "munich", country: "Germany" },
    vienna: { slug: "vienna", country: "Austria" },
    atlanta: { slug: "atlanta", country: "United States" },
    paris: { slug: "paris", country: "France" },
    miami: { slug: "miami", country: "United States" },
    chicago: { slug: "chicago", country: "United States" },
    denver: { slug: "denver", country: "United States" },
    phoenix: { slug: "phoenix", country: "United States" },
    seattle: { slug: "seattle", country: "United States" },
    "santa fe": { slug: "santa-fe", country: "United States" },
    portland: { slug: "portland", country: "United States" },
    orlando: { slug: "orlando", country: "United States" },
    asheville: { slug: "asheville", country: "United States" },
    reading: { slug: "reading", country: "United Kingdom" },
    york: { slug: "york", country: "United Kingdom" },
    bali: { slug: "bali", country: "Indonesia" },
    rishikesh: { slug: "rishikesh", country: "India" }
  };
  return regions[first] || null;
}

function normaliseHeadliner(item: any, location: string): GigmateEvent | null {
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const rawStart = item.starts_on || item.start || item.start_datetime || item.date || "";
  const date = safeIsoDate(rawStart);
  if (!date) return null;
  const region = headlinerRegionFor(location);
  const performers = listText(item.performers || item.lineup || item.artist);
  const venueName = [venue.name || item.venue_name || "", venue.address || ""].filter(Boolean).join(" · ");
  return {
    id: "headliner-" + String(item.id || [item.title || item.headline, date, venueName].join("-")),
    source: "headliner",
    title: item.title || item.headline || performers || "Live music event",
    artist: performers || undefined,
    genre: listText(item.genre || item.genres) || undefined,
    venue: venueName || undefined,
    city: venue.city || venue.suburb || location.split(",")[0].trim(),
    region: venue.region || venue.state || undefined,
    country: venue.country || region?.country || undefined,
    date,
    time: item.start_time || undefined,
    price: item.price_text || "",
    url: typeof item.url === "string" && item.url.startsWith("https://") ? item.url : undefined,
    description: item.description || item.headline || "",
    image: typeof item.image === "string" && item.image.startsWith("https://") ? item.image : undefined
  };
}


function normaliseOpenWebNinja(item: any): GigmateEvent | null {
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const rawStart = item?.start_time_utc || item?.start_time || "";
  let date = safeIsoDate(rawStart);
  if (!date && /\b20\d{2}\b/.test(String(item?.date_human_readable || ""))) {
    const parsed = new Date(String(item.date_human_readable));
    if (!Number.isNaN(parsed.getTime())) date = parsed.toISOString().slice(0, 10);
  }
  if (!date) return null;

  const timeSource = String(item?.start_time || item?.start_time_utc || "");
  const clock = timeSource.match(/(?:T|\s)(\d{1,2}:\d{2}(?:\s?[AP]M)?)/i);
  const time = clock?.[1] || (/\b\d{1,2}:\d{2}\s?[AP]M\b/i.test(timeSource) ? timeSource : undefined);
  const tickets = Array.isArray(item?.ticket_links) ? item.ticket_links : [];
  const information = Array.isArray(item?.info_links) ? item.info_links : [];
  const eventUrl = item?.link || tickets.find((entry: any) => typeof entry?.link === "string")?.link ||
    information.find((entry: any) => typeof entry?.link === "string")?.link;
  const tags = listText(item?.tags);
  const category = typeof item?.category === "string" ? item.category : "";
  const price = typeof item?.price === "string" || typeof item?.price === "number"
    ? String(item.price) : (item?.is_free === true ? "Free" : "");

  return {
    id: "openwebninja-" + String(item?.entity_id || item?.event_id || [item?.name || item?.title, date, venue?.name].join("-")),
    source: "openwebninja",
    title: item?.name || item?.title || "Live music event",
    artist: listText(item?.performers || item?.artist) || undefined,
    genre: [category, tags].filter(Boolean).join(", ") || undefined,
    venue: venue?.name || venue?.full_address || undefined,
    city: venue?.city || undefined,
    region: venue?.state || undefined,
    country: venue?.country || undefined,
    date,
    time,
    price,
    url: typeof eventUrl === "string" && /^https?:\/\//i.test(eventUrl) ? eventUrl : undefined,
    description: typeof item?.description === "string" ? item.description : "",
    image: typeof item?.thumbnail === "string" && /^https:\/\//i.test(item.thumbnail) ? item.thumbnail : undefined
  };
}

async function searchOpenWebNinja(
  query: string,
  location: string,
  genre: string,
  startDate: string,
  endDate: string,
  apiKey: string,
  diagnostic: Record<string, unknown> = {}
): Promise<GigmateEvent[]> {
  const dateLabel = (value: string) => new Date(value + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC"
  });
  const terms = [genre, query, "live music concerts"].filter(Boolean).join(" ");
  const locationPhrase = normalText(location).trim() === "anywhere" ? "worldwide" : "in " + location;
  const searchText = terms + " " + locationPhrase + " between " +
    dateLabel(startDate) + " and " + dateLabel(endDate);

  const url = new URL("https://api.openwebninja.com/realtime-events-data/search-events");
  url.searchParams.set("query", searchText);
  // The API now returns Google's Events carousel: up to 10 cards and no paging.
  // Keep the exact dates in the search query and enforce the date range locally.
  const cacheKey = "openwebninja:" + url.toString();
  const cached = providerCache.get(cacheKey);
  let payload: any;
  if (cached && cached.expiresAt > Date.now()) {
    payload = cached.payload;
    diagnostic.cache = "warm function cache";
  } else {
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(18000),
      headers: { "Accept": "application/json", "x-api-key": apiKey }
    });
    if (!response.ok) {
      const details = (await response.text()).slice(0, 240);
      throw new Error("OpenWeb Ninja HTTP " + response.status + (details ? ": " + details : ""));
    }
    payload = await response.json();
    if (providerCache.size >= 120) {
      const oldestKey = providerCache.keys().next().value;
      if (oldestKey) providerCache.delete(oldestKey);
    }
    providerCache.set(cacheKey, { expiresAt: Date.now() + 900000, payload });
  }

  const rows = extractEvents(payload);
  const normalised = rows.map((item: any) => normaliseOpenWebNinja(item))
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event =>
    eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) &&
    eventMatchesGenre(event, genre) &&
    eventMatchesLocation(event, location) &&
    isLikelyMusicPerformance(event, query)
  );

  diagnostic.requestedQuery = searchText;
  diagnostic.rawCount = rows.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.resultLimit = 10;
  diagnostic.note = "Google Events carousel returns up to 10 cards per query, with no pagination; coverage varies by country.";
  return matched;
}

async function searchHeadliner(
  query: string,
  location: string,
  genre: string,
  startDate: string,
  endDate: string,
  diagnostic: Record<string, unknown> = {}
): Promise<GigmateEvent[]> {
  const region = headlinerRegionFor(location);
  if (!region) {
    diagnostic.skipped = "No Headliner regional feed for this location";
    diagnostic.rawCount = 0;
    diagnostic.matchedCount = 0;
    return [];
  }
  const url = new URL("https://headliner.guide/api/feeds/v1/headliner-" + region.slug + "/events.json");
  url.searchParams.set("from", startDate);
  url.searchParams.set("to", endDate);
  url.searchParams.set("type", "Music");
  url.searchParams.set("limit", "200");
  const payload = await fetchJson(url, 15000, 900000);
  const rows = extractEvents(payload);
  const normalised = rows.map((item: any) => normaliseHeadliner(item, location))
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event =>
    !!event.url &&
    eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) &&
    eventMatchesGenre(event, genre) &&
    eventMatchesLocation(event, location)
  );
  diagnostic.rawCount = rows.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.region = region.slug;
  diagnostic.totalAvailable = payload?.total ?? rows.length;
  return matched;
}

async function searchBrisbaneCouncil(query: string, location: string, startDate: string, endDate: string, diagnostic: Record<string, unknown> = {}): Promise<GigmateEvent[]> {
  const loc = normalText(location).trim();
  if (!/brisbane/.test(loc)) {
    diagnostic.skipped = "Brisbane-only music dataset is not used for Anywhere, Australia or other locations";
    diagnostic.rawCount = 0;
    diagnostic.matchedCount = 0;
    return [];
  }

  // Open Data Soft caps records per page at 100. Page through its upcoming
  // music catalogue; the source itself contains some music education events,
  // so keep only gigs, concerts, festivals and live performances.
  const rows: any[] = [];
  let pagesRequested = 0;
  for (let page = 0; page < 10; page++) {
    const url = new URL("https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/music-events/records");
    url.searchParams.set("limit", "100");
    url.searchParams.set("offset", String(page * 100));
    url.searchParams.set("order_by", "start_datetime");
    const payload = await fetchJson(url, 18000, 86400000);
    const pageRows = extractEvents(payload);
    rows.push(...pageRows);
    pagesRequested++;
    if (pageRows.length < 100) break;
  }

  const normalised = rows.map(normaliseBrisbaneCouncil)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event =>
    eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) &&
    eventMatchesLocation(event, location) &&
    isLikelyMusicPerformance(event, query)
  );

  diagnostic.rawCount = rows.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.pagesRequested = pagesRequested;
  diagnostic.dataset = "Brisbane City Council Music Events (CC BY 4.0)";
  diagnostic.note = "Paginated in 100-record pages; music workshops/classes excluded";
  return matched;
}

async function searchBrisbaneCouncilCalendar(
  query: string,
  location: string,
  startDate: string,
  endDate: string,
  diagnostic: Record<string, unknown> = {}
): Promise<GigmateEvent[]> {
  const loc = normalText(location).trim();
  if (!/brisbane/.test(loc)) {
    diagnostic.skipped = "Brisbane City Council calendar is only used for Brisbane searches";
    diagnostic.rawCount = 0;
    diagnostic.matchedCount = 0;
    return [];
  }

  // The dedicated music-only catalogue can have an empty future date window.
  // The full Council calendar is updated daily and includes concerts, bands,
  // festivals and live performances alongside other activities. Keep only
  // genuine performance listings after normalising the event records.
  const rows: any[] = [];
  let pagesRequested = 0;
  for (let page = 0; page < 20; page++) {
    const url = new URL("https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/brisbane-city-council-events/records");
    url.searchParams.set("limit", "100");
    url.searchParams.set("offset", String(page * 100));
    url.searchParams.set("order_by", "start_datetime");
    const payload = await fetchJson(url, 18000, 86400000);
    const pageRows = extractEvents(payload);
    rows.push(...pageRows);
    pagesRequested++;
    if (pageRows.length < 100) break;
  }

  const normalised = rows.map(normaliseBrisbaneCouncil)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const matched = normalised.filter(event =>
    eventInRange(event, startDate, endDate) &&
    eventMatchesQuery(event, query) &&
    eventMatchesLocation(event, location) &&
    isLikelyMusicPerformance(event, query)
  );
  diagnostic.rawCount = rows.length;
  diagnostic.normalisedCount = normalised.length;
  diagnostic.matchedCount = matched.length;
  diagnostic.pagesRequested = pagesRequested;
  diagnostic.dataset = "Brisbane City Council Events (CC BY 4.0)";
  diagnostic.note = "Full regional calendar; non-music activities excluded";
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
  // Classical Concert Map must not dominate an unfiltered music search.
  // Only include it when the user explicitly selects a classical/orchestral genre.
  if (!genre || !isClassicalGenre(genre)) return [];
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

function lmlLocationFor(location: string): string | null {
  const value = normalText(location).trim();
  // Live Music Locator covers Victoria only. Never use it as a fallback for
  // "Anywhere" or Australia-wide searches, which would mislabel local events
  // as a global search result.
  if (!value || value === "anywhere" || value === "australia") return null;
  if (value === "victoria") return "anywhere";
  const first = value.split(",")[0].trim();
  const key = first.replace(/[^a-z0-9]+/g, " ").trim();
  const regions: Record<string, string> = {
    melbourne: "melbourne",
    geelong: "geelong_bellarine", "geelong bellarine": "geelong_bellarine", bellarine: "geelong_bellarine",
    goldfields: "goldfields", ballarat: "goldfields", bendigo: "goldfields",
    "great ocean road": "great_ocean_road", warrnambool: "great_ocean_road",
    "high country": "high_country", murray: "murray", grampians: "grampians",
    gippsland: "gippsland", "phillip island": "phillip_island",
    daylesford: "daylesford_macedon_ranges", "macedon ranges": "daylesford_macedon_ranges",
    "mornington peninsula": "mornington_peninsula",
    "yarra valley": "yarra_valley_dandenong_ranges", "dandenong ranges": "yarra_valley_dandenong_ranges"
  };
  if (regions[key]) return regions[key];
  if (/victoria|fitzroy|collingwood|st kilda|richmond|footscray|brunswick|thornbury|northcote|coburg|yarra|mornington/i.test(value)) return "melbourne";
  return null;
}
function shouldSearchLml(location: string): boolean {
  return lmlLocationFor(location) !== null;
}
async function searchLml(query: string, location: string, genre: string, startDate: string, endDate: string): Promise<GigmateEvent[]> {
  const loc = lmlLocationFor(location) || "anywhere";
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
        city: venue.city || venue.suburb || (loc !== "anywhere" ? location.split(",")[0].trim() : undefined),
        region: (loc === "anywhere" || /victoria|melbourne|fitzroy|collingwood|st kilda|richmond|goldfields|yarra|geelong|ballarat|bendigo|gippsland|mornington/i.test(location)) ? "Victoria" : undefined,
        country: (loc === "anywhere" || /victoria|melbourne|fitzroy|collingwood|st kilda|richmond|goldfields|yarra|geelong|ballarat|bendigo|gippsland|mornington/i.test(location)) ? "Australia" : undefined,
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
    let startDate = input.startDate;
    let endDate = input.endDate;
    if (!validDate(startDate) || !validDate(endDate)) {
      return json({ error: "Choose valid start and end dates." }, 400);
    }
    // Accept reversed From/To values defensively, then use one chronological
    // range for every provider so date filters cannot run backwards.
    if (endDate < startDate) [startDate, endDate] = [endDate, startDate];
    const days = Math.round((Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 86400000) + 1;
    if (days > 365) return json({ error: "Choose a date range of 365 days or less." }, 400);

    const openWebNinjaKey = Deno.env.get("OPENWEBNINJA_API_KEY")?.trim() || "";
    const musickKey = Deno.env.get("MUSICK_RAPIDAPI_KEY")?.trim() || "";
    const providerDiagnostics: Record<string, unknown>[] = [];
    const providers = [
      ...(openWebNinjaKey ? [{
        name: "OpenWeb Ninja Events",
        run: (detail: Record<string, unknown>) => searchOpenWebNinja(query, location, genre, startDate, endDate, openWebNinjaKey, detail)
      }] : []),
      ...(musickKey && shouldSearchMusick(location) ? [{
        name: "Musick Australia",
        run: (detail: Record<string, unknown>) => searchMusick(query, location, genre, startDate, endDate, musickKey, detail)
      }] : []),
      { name: "One Ticket", run: (detail: Record<string, unknown>) => searchOneTicket(query, location, startDate, endDate, detail) },
      ...(headlinerRegionFor(location) ? [{
        name: "Headliner",
        run: (detail: Record<string, unknown>) => searchHeadliner(query, location, genre, startDate, endDate, detail)
      }] : []),
      { name: "Brisbane City Council music", run: (detail: Record<string, unknown>) => searchBrisbaneCouncil(query, location, startDate, endDate, detail) },
      { name: "Brisbane City Council full calendar", run: (detail: Record<string, unknown>) => searchBrisbaneCouncilCalendar(query, location, startDate, endDate, detail) },
      ...(isClassicalGenre(genre) ? [{ name: "Classical Concert Map", run: (detail: Record<string, unknown>) => searchClassicalMap(genre, location, startDate, endDate) }] : []),
      ...(shouldSearchLml(location) ? [{ name: "Live Music Locator", run: (detail: Record<string, unknown>) => searchLml(query, location, genre, startDate, endDate < addDays(startDate, 179) ? endDate : addDays(startDate, 179)) }] : [])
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
    const sorted = dedupeEvents(events.filter(event => eventMatchesGenre(event, genre)));
    return json({
      events: sorted,
      errors,
      providerDiagnostics,
      setupRequired: [
        ...(!openWebNinjaKey ? ["OpenWeb Ninja Events"] : []),
        ...(shouldSearchMusick(location) && !musickKey ? ["Musick Australia"] : [])
      ],
      sources: [
        { id: "openwebninja", name: "OpenWeb Ninja Events", attribution: "Event listings sourced through OpenWeb Ninja's Real-Time Events Data API", url: "https://www.openwebninja.com/api/real-time-events-search" },
        { id: "musick", name: "Musick Australia", attribution: "Australian live-music listings via Musick", url: "https://musick.com.au/" },
        { id: "classical", name: "Classical Concert Map", attribution: "Concert listings courtesy of Classical Concert Map", url: "https://classicalconcertmap.com/" },
        { id: "lml", name: "Live Music Locator", attribution: "Data courtesy of Live Music Locator: https://lml.live", url: "https://lml.live/" },
        { id: "oneticket", name: "One Ticket", attribution: "Public event data from One Ticket", url: "https://oneticket.com.au/" },
        { id: "headliner", name: "Headliner", attribution: "Events provided by Headliner.guide", url: "https://headliner.guide/" },
        { id: "brisbane-council", name: "Brisbane City Council", attribution: "Brisbane City Council open data (CC BY 4.0)", url: "https://data.brisbane.qld.gov.au/explore/dataset/music-events/" }
      ],
      coverageNote: "Gigmate combines regional feeds and an optional OpenWeb Ninja Google Events search. Google Events returns up to 10 cards per query and is not available in every country; this is not a complete worldwide gig database."
    });
  } catch (error) {
    return json({ error: String((error as Error)?.message || error) }, 500);
  }
});
