const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type GigmateEvent = {
  id: string;
  source: "ticketsdev" | "allevents" | "ticketfairy" | "livemusiclocator" | "ticketsea" | "suumer" | "malro" | "brisbanemusic" | "helsinkievents" | "hongkonglcsd" | "commusicenter" | "nextkt" | "headliner" | "openagenda" | "goabase" | "kdj" | "jazzlive" | "musick";
  title: string;
  artist?: string;
  genre?: string;
  venue?: string;
  city?: string;
  region?: string;
  country?: string;
  date: string;
  time?: string;
  price?: string;
  url?: string;
  sourceUrl?: string;
  sourceName?: string;
  sourceInfoUrl?: string;
  attributionName?: string;
  attributionUrl?: string;
  licenceName?: string;
  licenceUrl?: string;
  updatedAt?: string;
  organizer?: string;
  organizerUrl?: string;
  description?: string;
  image?: string;
};

const memoryCache = new Map<string, { expiresAt: number; payload: any }>();
const cacheFlights = new Map<string, Promise<any>>();
let usageCache: { expiresAt: number; payload: any } | null = null;

async function ticketsUsage(apiKey: string): Promise<any | null> {
  if (usageCache && usageCache.expiresAt > Date.now()) return usageCache.payload;
  try {
    const response = await fetch("https://api.tickets.dev/v1/usage", {
      headers: { "x-api-key": apiKey, "Accept": "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return null;
    const payload = await response.json();
    usageCache = { expiresAt: Date.now() + 30000, payload };
    return payload;
  } catch (_) {
    return null;
  }
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    ...corsHeaders,
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=60"
  }
});

function clean(value: unknown, max = 100): string {
  return String(value || "").trim().slice(0, max).replace(/[\u0000-\u001f]/g, " ");
}

function normalText(value: unknown): string {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function dateOnly(value: unknown): string {
  const match = String(value || "").match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

function addDays(date: string, days: number): string {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function countryAliases(value: string): string[] {
  const key = normalText(value).trim();
  const aliases: Record<string, string[]> = {
    australia: ["australia", "au"], au: ["australia", "au"],
    "united states": ["united states", "united states of america", "usa", "us"],
    usa: ["united states", "united states of america", "usa", "us"],
    us: ["united states", "united states of america", "usa", "us"],
    "united kingdom": ["united kingdom", "great britain", "uk", "gb"],
    uk: ["united kingdom", "great britain", "uk", "gb"],
    gb: ["united kingdom", "great britain", "uk", "gb"],
    "new zealand": ["new zealand", "nz"], nz: ["new zealand", "nz"],
    germany: ["germany", "de"], france: ["france", "fr"],
    canada: ["canada", "ca"], japan: ["japan", "jp"],
    singapore: ["singapore", "sg"], brazil: ["brazil", "br"],
    ireland: ["ireland", "ie"], finland: ["finland", "fi"],
    "hong kong": ["hong kong", "hk"], spain: ["spain", "es"],
    italy: ["italy", "it"], netherlands: ["netherlands", "nl"],
    sweden: ["sweden", "se"], norway: ["norway", "no"],
    denmark: ["denmark", "dk"], switzerland: ["switzerland", "ch"],
    austria: ["austria", "at"], belgium: ["belgium", "be"],
    portugal: ["portugal", "pt"], mexico: ["mexico", "mx"],
    "south africa": ["south africa", "za"],
    victoria: ["victoria", "vic"], vic: ["victoria", "vic"],
    "new south wales": ["new south wales", "nsw"], nsw: ["new south wales", "nsw"],
    queensland: ["queensland", "qld"], qld: ["queensland", "qld"],
    "western australia": ["western australia", "wa"], wa: ["western australia", "wa"],
    "south australia": ["south australia", "sa"], sa: ["south australia", "sa"],
    tasmania: ["tasmania", "tas"], tas: ["tasmania", "tas"],
    "northern territory": ["northern territory", "nt"], nt: ["northern territory", "nt"]
  };
  return aliases[key] || [key];
}

function matchesLocation(event: GigmateEvent, requested: string): boolean {
  const value = normalText(requested).trim();
  if (!value || value === "anywhere") return true;
  const haystack = normalText([event.venue, event.city, event.region, event.country].join(" "));
  // Keep multi-word countries and cities intact. Splitting only on commas
  // lets "United Kingdom" match a provider's GB country code via aliases.
  return value.split(",").map(term => term.trim()).filter(Boolean).every(term =>
    countryAliases(term).some(alias => haystack.includes(alias))
  );
}

const classicRockActs = [
  "ac dc", "aerosmith", "alice cooper", "bad company", "billy joel", "blue oyster cult",
  "bob seger", "boston", "bruce springsteen", "cheap trick", "chicago", "creedence clearwater revival",
  "david bowie", "deep purple", "def leppard", "dire straits", "doobie brothers", "eagles",
  "electric light orchestra", "elo", "fleetwood mac", "foreigner", "genesis", "george thorogood",
  "golden earring", "guns n roses", "heart", "inxs", "journey", "kansas", "kiss",
  "led zeppelin", "lynyrd skynyrd", "meat loaf", "motley crue", "neil young", "pink floyd",
  "queen", "reo speedwagon", "rolling stones", "rush", "santana", "scorpions",
  "steely dan", "steve miller band", "status quo", "styx", "supertramp", "the cars",
  "the kinks", "the police", "the who", "tom petty", "toto", "van halen", "zz top"
];
const rockActs = [
  ...classicRockActs, "arctic monkeys", "alice in chains", "blink 182", "blur",
  " foo fighters", "green day", "kings of leon", "linkin park", "muse", "nirvana",
  "oasis", "pearl jam", "radiohead", "red hot chili peppers", "soundgarden",
  "smashing pumpkins", "the killers", "the strokes", "the white stripes", "weezer"
];

function matchesGenre(event: GigmateEvent, requested: string): boolean {
  const genre = normalText(requested).trim();
  if (!genre) return true;
  const key = genre.replace(/[^a-z0-9]/g, "");
  const haystack = " " + normalText([event.genre, event.title, event.artist, event.description].join(" ")) + " ";
  const aliases: Record<string, string[]> = {
    rock: ["rock", "rock and roll", "rock n roll", "classic rock", "hard rock", "soft rock", "alternative rock", "alt rock", "indie rock", "punk rock", "progressive rock", "post rock", "garage rock", "blues rock", "southern rock", "rockabilly", "grunge", "post grunge"],
    classicrock: ["classic rock", "rock and roll", "rock n roll"],
    metal: ["metal", "heavy metal", "metalcore", "death metal", "black metal", "thrash metal", "power metal", "doom metal", "progressive metal", "nu metal", "deathcore"],
    punk: ["punk", "punk rock", "post punk", "pop punk", "hardcore punk", "ska punk", "street punk"],
    hardcore: ["hardcore", "hardcore punk", "metalcore", "post hardcore"],
    indiealternative: ["indie", "indie rock", "indie pop", "alternative", "alternative rock", "alt rock"],
    indie: ["indie", "indie rock", "indie pop", "alternative"],
    alternative: ["alternative", "alternative rock", "alt rock", "indie"],
    pop: ["pop music", "synth pop", "synthpop", "k pop", "j pop", "dance pop", "pop punk"],
    electronicdance: ["electronic", "techno", "house", "trance", "psytrance", "goa trance", "psychedelic trance", "drum and bass", "dnb", "edm", "electro", "breakbeat", "garage", "ambient", "electronica", "dance music"],
    electronic: ["electronic", "techno", "house", "trance", "drum and bass", "dnb", "edm", "electro", "breakbeat", "ambient"],
    edm: ["electronic", "techno", "house", "trance", "psytrance", "goa trance", "drum and bass", "dnb", "edm", "electro"],
    psytrance: ["psytrance", "psychedelic trance", "goa trance", "goa"],
    hiphoprap: ["hip hop", "hip hop", "rap", "trap", "grime"],
    hiphop: ["hip hop", "rap", "trap", "grime"],
    rap: ["hip hop", "rap", "trap", "grime"],
    rbsoul: ["r and b", "r b", "rnb", "rhythm and blues", "soul", "neo soul", "motown"],
    rb: ["r and b", "r b", "rnb", "rhythm and blues", "soul"],
    rnb: ["r and b", "r b", "rnb", "rhythm and blues", "soul"],
    jazzblues: ["jazz", "bebop", "smooth jazz", "jazz fusion", "blues", "delta blues", "chicago blues"],
    jazz: ["jazz", "bebop", "smooth jazz", "jazz fusion", "big band", "swing"],
    blues: ["blues", "delta blues", "chicago blues"],
    countryfolk: ["country", "americana", "bluegrass", "alt country", "folk", "indie folk", "folk rock", "singer songwriter"],
    country: ["country", "americana", "bluegrass", "alt country"],
    folk: ["folk", "indie folk", "folk rock", "americana", "bluegrass", "singer songwriter"],
    reggaeska: ["reggae", "dancehall", "dub", "roots reggae", "ska", "ska punk", "2 tone"],
    reggae: ["reggae", "dancehall", "dub", "roots reggae"],
    ska: ["ska", "ska punk", "2 tone"]
  };
  if (key === "rock" && / rock climbing | rock fishing | rock pool /.test(haystack)) return false;
  if (key === "classicrock" && classicRockActs.some(act => haystack.includes(" " + act + " "))) return true;
  if (key === "rock" && rockActs.some(act => haystack.includes(" " + act.trim() + " "))) return true;
  if (key === "metal" && / metal work | metal working | metal sculpture | metal fabrication /.test(haystack)) return false;
  const terms = aliases[key] || [genre];
  return terms.some(term => haystack.includes(" " + normalText(term) + " "));
}

function sharedCacheCredentials(): { url: string; key: string } | null {
  const url = Deno.env.get("SUPABASE_URL")?.replace(/\/$/, "") || "";
  if (!url) return null;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() || "";
  try {
    const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    if (secrets && typeof secrets === "object") {
      key = String(secrets.default || Object.values(secrets).find((v: any) => typeof v === "string") || key);
    }
  } catch (_) {}
  return key ? { url, key } : null;
}

async function fetchSharedPayload(cacheKey: string, load: () => Promise<any>, sourceName = "Tickets.dev", ttlMs = 12 * 60 * 60 * 1000): Promise<any> {
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.payload;
  const pending = cacheFlights.get(cacheKey);
  if (pending) return await pending;

  const promise = (async () => {
    const credentials = sharedCacheCredentials();
    if (credentials) {
      try {
        const readUrl = new URL(credentials.url + "/rest/v1/gigmate_public_feed_cache");
        readUrl.searchParams.set("cache_key", "eq." + cacheKey);
        readUrl.searchParams.set("select", "payload,fetched_at");
        readUrl.searchParams.set("limit", "1");
        const response = await fetch(readUrl, {
          headers: {
            "apikey": credentials.key,
            "Authorization": "Bearer " + credentials.key,
            "Accept": "application/json"
          },
          signal: AbortSignal.timeout(5000)
        });
        if (response.ok) {
          const rows = await response.json();
          const row = Array.isArray(rows) ? rows[0] : null;
          const fetchedAt = row?.fetched_at ? Date.parse(row.fetched_at) : 0;
          if (row?.payload && fetchedAt && Date.now() - fetchedAt < ttlMs) {
            memoryCache.set(cacheKey, { expiresAt: fetchedAt + ttlMs, payload: row.payload });
            return row.payload;
          }
        }
      } catch (error) {
        console.warn("Gigmate shared event cache read failed: " + String(error));
      }
    }

    const payload = await load();
    if (credentials) {
      try {
        const response = await fetch(credentials.url + "/rest/v1/gigmate_public_feed_cache?on_conflict=cache_key", {
          method: "POST",
          headers: {
            "apikey": credentials.key,
            "Authorization": "Bearer " + credentials.key,
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates,return=minimal"
          },
          body: JSON.stringify({
            cache_key: cacheKey,
            source: sourceName,
            payload,
            fetched_at: new Date().toISOString()
          }),
          signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) console.warn("Gigmate shared event cache write returned HTTP " + response.status);
      } catch (error) {
        console.warn("Gigmate shared event cache write failed: " + String(error));
      }
    }
    memoryCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, payload });
    if (memoryCache.size > 200) {
      const oldest = memoryCache.keys().next().value;
      if (oldest) memoryCache.delete(oldest);
    }
    return payload;
  })();

  cacheFlights.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    cacheFlights.delete(cacheKey);
  }
}

function normaliseEvent(item: any): GigmateEvent | null {
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const rawDate = item?.eventDateLocal || item?.eventDateUtc || item?.date || "";
  const date = dateOnly(rawDate);
  if (!date) return null;
  const performers = Array.isArray(item?.performers)
    ? item.performers.map((person: any) => person?.name || person).filter(Boolean).join(", ")
    : String(item?.performers || item?.artist || "");
  const sources = Array.isArray(item?.sources) ? item.sources : [];
  const preferred = sources.find((source: any) => /ticketmaster|ticketweb|axs|paciolan/i.test(String(source?.marketplace || ""))) || sources[0];
  const localTime = String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : "";
  const genre = [item?.genre, item?.category, item?.classification]
    .filter(Boolean).join(", ");
  const title = item?.name || item?.title || performers || "Live music event";
  return {
    id: "ticketsdev-" + String(item?.id || item?.eventId || [title, date, venue?.city].join("-")),
    source: "ticketsdev",
    title,
    artist: performers || undefined,
    genre: genre || undefined,
    venue: venue?.name || undefined,
    city: venue?.city || undefined,
    region: venue?.state || undefined,
    country: venue?.country || undefined,
    date,
    time: localTime || undefined,
    price: "",
    url: typeof preferred?.url === "string" ? preferred.url :
      (typeof item?.url === "string" ? item.url : undefined),
    description: item?.description || "",
    image: item?.image || item?.imageUrl || undefined
  };
}


async function persistGigmateCatalogueEvents(events: GigmateEvent[]): Promise<number> {
  const credentials = sharedCacheCredentials();
  if (!credentials || !events.length) return 0;
  const prefixes: Record<string, string> = {
    ticketsdev: "ticketsdev-",
    ticketfairy: "ticketfairy-",
    malro: "malro-",
    livemusiclocator: "lml-",
    suumer: "suumer-",
    brisbanemusic: "brisbanemusic-",
    helsinkievents: "helsinkievents-",
    hongkonglcsd: "hongkonglcsd-",
    commusicenter: "commusicenter-",
    headliner: "headliner-",
    openagenda: "openagenda-",
    goabase: "goabase-",
    kdj: "kdj-",
    musick: "musick-"
  };
  const now = new Date().toISOString();
  const uniqueEvents = new Map<string, GigmateEvent>();
  for (const event of events) {
    const prefix = prefixes[event.source];
    if (!prefix || !event.date || !event.title) continue;
    const providerEventId = String(event.id || "").startsWith(prefix)
      ? String(event.id).slice(prefix.length).slice(0, 240)
      : "";
    if (providerEventId) uniqueEvents.set(event.source + "|" + providerEventId, event);
  }
  const records = Array.from(uniqueEvents.entries()).map(([key, event]) => {
    const [provider, providerEventId] = key.split("|");
    const dedupeParts = [event.artist || event.title, event.venue || "", event.city || "", event.date]
      .map(value => normalText(value).replace(/\s+/g, " ").trim());
    return {
      provider, provider_event_id: providerEventId, dedupe_key: dedupeParts.join("|").slice(0, 700),
      title: clean(event.title, 250), artist: event.artist ? clean(event.artist, 500) : null,
      genre: event.genre ? clean(event.genre, 250) : null,
      categories: event.genre ? event.genre.split(/[,|]/).map(value => clean(value, 80)).filter(Boolean) : [],
      venue: event.venue ? clean(event.venue, 250) : null,
      city: event.city ? clean(event.city, 120) : null,
      region: event.region ? clean(event.region, 120) : null,
      country: event.country ? clean(event.country, 120) : null,
      event_date: event.date, local_time: event.time || null, price_text: event.price || null,
      event_url: event.source === "suumer" ? (event.sourceUrl || event.url || null) : (event.url || null),
      ticket_url: event.url || null,
      provider_page_url: event.sourceUrl || null,
      description: event.description ? clean(event.description, 280) : null,
      image_url: event.image && /^https?:\/\//i.test(event.image) ? clean(event.image, 2048) : null,
      organizer_name: event.organizer ? clean(event.organizer, 250) : (event.source === "headliner" ? "Headliner.guide" : null),
      organizer_url: event.organizerUrl || (event.source === "headliner" ? "https://headliner.guide/feeds" : null),
      attribution_name: event.attributionName || null,
      attribution_url: event.attributionUrl || null,
      licence_name: event.licenceName || null,
      licence_url: event.licenceUrl || null,
      provider_updated_at: event.updatedAt || null,
      is_music: true, status: "active", last_seen_at: now
    };
  });
  if (!records.length) return 0;
  let saved = 0;
  for (let offset = 0; offset < records.length; offset += 100) {
    const batch = records.slice(offset, offset + 100);
    try {
      const response = await fetch(
        credentials.url + "/rest/v1/gigmate_event_catalogue?on_conflict=provider,provider_event_id",
        {
          method: "POST",
          headers: {
            "apikey": credentials.key, "Authorization": "Bearer " + credentials.key,
            "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"
          },
          body: JSON.stringify(batch), signal: AbortSignal.timeout(8000)
        }
      );
      if (!response.ok) {
        const detail = await response.text();
        console.warn("Gigmate event catalogue write returned HTTP " + response.status + ": " + detail.slice(0, 300));
        break;
      }
      saved += batch.length;
    } catch (error) {
      console.warn("Gigmate event catalogue write failed: " + String(error));
      break;
    }
  }
  return saved;
}

async function searchGlobalCatalogue(
  query: string,
  startDate: string,
  endDate: string,
  page: number,
  apiKey: string,
  diagnostic: Record<string, unknown>
): Promise<{ events: GigmateEvent[]; pagination: Record<string, unknown> }> {
  // Fetch a rolling year once per artist/city/page, then apply each visitor's
  // selected date range locally. This means two visitors with different date
  // filters reuse the same shared page instead of spending quota twice.
  // Tickets.dev's "to" parameter is exclusive.
  const apiStart = new Date().toISOString().slice(0, 10);
  const apiEnd = addDays(apiStart, 366);
  const normalQuery = normalText(query).replace(/\s+/g, " ").trim() || "__global_browse__";
  // Preserve page-one cache keys created by earlier Gigmate versions.
  const cacheKey = page === 1
    ? "ticketsdev:global-query:" + normalQuery
    : "ticketsdev:global-query:" + normalQuery + ":page:" + page;
  const payload = await fetchSharedPayload(cacheKey, async () => {
    const usage = await ticketsUsage(apiKey);
    const remaining = Number(usage?.eventsRemainingToday);
    if (Number.isFinite(remaining) && remaining < 100) {
      throw new Error(
        "TICKETS_DAILY_LIMIT: Only " + remaining.toLocaleString() +
        " free catalogue event reads remain today, fewer than one full 100-event page. " +
        "Gigmate will keep serving saved and cached searches; new uncached searches can resume after the UTC daily reset."
      );
    }
    const pageSize = 100;
    const url = new URL("https://api.tickets.dev/v1/events");
    if (query) url.searchParams.set("query", query);
    url.searchParams.set("from", apiStart);
    url.searchParams.set("to", apiEnd);
    url.searchParams.set("page", String(page));
    url.searchParams.set("pageSize", String(pageSize));
    const response = await fetch(url, {
      headers: {
        "x-api-key": apiKey,
        "Accept": "application/json",
        "User-Agent": "Gigmate/1.0 (global live music discovery)"
      },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error("Tickets.dev returned HTTP " + response.status + ": " + body.slice(0, 350));
    }
    return await response.json();
  });
  const rows = Array.isArray(payload?.events) ? payload.events : [];
  const normalised: GigmateEvent[] = rows.map(normaliseEvent).filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const results = normalised.filter((event: GigmateEvent) => event.date >= startDate && event.date <= endDate);
  const pagination = {
    page: Number(payload?.page || page),
    pageSize: Number(payload?.pageSize || 100),
    total: Number(payload?.total || rows.length),
    numberOfPages: Number(payload?.numberOfPages || Math.ceil(Number(payload?.total || rows.length) / Number(payload?.pageSize || 100))),
    hasMore: Boolean(payload?.hasMore)
  };
  diagnostic.name = "Tickets.dev global event catalogue";
  diagnostic.query = query;
  diagnostic.rawCount = rows.length;
  diagnostic.matchedCount = results.length;
  diagnostic.totalAvailable = pagination.total;
  diagnostic.page = pagination.page;
  diagnostic.numberOfPages = pagination.numberOfPages;
  diagnostic.hasMore = pagination.hasMore;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "12 hours shared across all visitors";
  diagnostic.pageSize = pagination.pageSize;
  return { events: results, pagination };
}


function normaliseAllEventsEvent(item: any): GigmateEvent | null {
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const rawDate = String(item?.start_at || (item?.start_ts ? new Date(Number(item.start_ts) * 1000).toISOString() : ""));
  const date = dateOnly(rawDate);
  if (!date) return null;
  const categories = Array.isArray(item?.categories) ? item.categories.filter(Boolean).join(", ") : "";
  const performers = Array.isArray(item?.performers)
    ? item.performers.map((person: any) => person?.name || person).filter(Boolean).join(", ")
    : String(item?.performers || item?.artist || "");
  return {
    id: "allevents-" + String(item?.event_id || item?.id || [item?.eventname, date, venue?.city].join("-")),
    source: "allevents",
    title: String(item?.eventname || item?.title || performers || "Live music event"),
    artist: performers || undefined,
    genre: categories || undefined,
    venue: venue?.name || undefined,
    city: venue?.city || undefined,
    region: venue?.state || item?.state || undefined,
    country: venue?.country || item?.country || undefined,
    date,
    time: rawDate.includes("T") ? rawDate.slice(11, 16) : undefined,
    price: item?.price?.label || "",
    url: item?.tickets?.ticket_url || item?.event_url || undefined,
    description: item?.description?.short || item?.description?.text || "",
    image: item?.thumb_url || item?.banner_url || undefined
  };
}

async function allEventsCitySuggestion(location: string, apiKey: string): Promise<any> {
  const requestedCity = clean(location.split(",")[0], 80);
  const cacheKey = "allevents:city-suggestion:" + normalText(requestedCity).replace(/\s+/g, " ").trim();
  const payload = await fetchSharedPayload(cacheKey, async () => {
    const url = new URL("https://developer.allevents.in/v1/geo/city_suggestion");
    url.searchParams.set("city", requestedCity);
    const response = await fetch(url, {
      headers: { "X-API-Key": apiKey, "Accept": "application/json" },
      signal: AbortSignal.timeout(20000)
    });
    const text = await response.text();
    let data: any;
    try { data = JSON.parse(text); } catch (_) {
      throw new Error("AllEvents city lookup returned non-JSON HTTP " + response.status + ": " + text.slice(0, 250));
    }
    if (!response.ok) throw new Error("AllEvents city lookup returned HTTP " + response.status + ": " + String(data?.message || data?.code || text).slice(0, 250));
    return data;
  }, "AllEvents", 30 * 24 * 60 * 60 * 1000);
  const suggestions = Array.isArray(payload?.data) ? payload.data : [];
  const exact = suggestions.find((item: any) => normalText(item?.city) === normalText(requestedCity));
  const chosen = exact || suggestions[0];
  if (!chosen?.city || !chosen?.country) {
    throw new Error("ALLEVENTS_CITY_NOT_FOUND: AllEvents could not match " + requestedCity + " to a covered city.");
  }
  return chosen;
}

async function searchAllEventsCity(
  query: string,
  location: string,
  genre: string,
  startDate: string,
  endDate: string,
  requestedPage: number,
  apiKey: string,
  diagnostic: Record<string, unknown>
): Promise<{ events: GigmateEvent[]; pagination: Record<string, unknown> }> {
  const city = await allEventsCitySuggestion(location, apiKey);
  // The free AllEvents trial has 100 credits. Limit a filtered city search
  // to at most two uncached 10-event pages; all users share the 8-hour cache.
  const pageWindowSize = 2;
  const maxScanPages = (query || genre) ? pageWindowSize : 1;
  const collected: GigmateEvent[] = [];
  const seen = new Set<string>();
  let catalogueScanned = 0;
  let pagesRead = 0;
  let scanTruncated = false;
  let lastPageCount = 0;

  const startPage = (query || genre) ? (requestedPage - 1) * pageWindowSize : Math.max(0, requestedPage - 1);

  for (let offset = 0; offset < maxScanPages; offset++) {
    const pageNumber = startPage + offset;
    const cacheKey = [
      "allevents:city", normalText(city.city), normalText(city.state || ""),
      normalText(city.country), startDate, endDate,
      normalText(query), "page", pageNumber
    ].join(":");
    const payload = await fetchSharedPayload(cacheKey, async () => {
      const url = new URL("https://developer.allevents.in/v1/events/list_es");
      url.searchParams.set("city", String(city.city));
      if (city.state) url.searchParams.set("state", String(city.state));
      url.searchParams.set("country", String(city.country));
      url.searchParams.set("sdate", startDate);
      url.searchParams.set("edate", endDate);
      url.searchParams.set("category", "music");
      // AllEvents keyword searches event, venue and organiser names, not a structured sub-genre field.
      // For genre-only requests search the city music category, then classify locally.
      if (query) url.searchParams.set("keyword", query);
      url.searchParams.set("sort", "date");
      url.searchParams.set("page", String(pageNumber));
      url.searchParams.set("reqRows", "10");
      url.searchParams.set("cached", "true");
      const response = await fetch(url, {
        headers: { "X-API-Key": apiKey, "Accept": "application/json" },
        signal: AbortSignal.timeout(30000)
      });
      const text = await response.text();
      let data: any;
      try { data = JSON.parse(text); } catch (_) {
        throw new Error("AllEvents returned non-JSON HTTP " + response.status + ": " + text.slice(0, 300));
      }
      if (!response.ok) throw new Error("AllEvents returned HTTP " + response.status + ": " + String(data?.code || data?.message || text).slice(0, 250));
      if (Number(data?.error || 0) > 0) {
        if (data?.code === "not_in_coverage") throw new Error("ALLEVENTS_NOT_IN_COVERAGE: " + String(data?.message || city.city));
        if (data?.code === "no_events_found") return { ...data, data: [] };
        throw new Error("AllEvents " + String(data?.code || "error") + ": " + String(data?.message || "request failed"));
      }
      return data;
    }, "AllEvents", 8 * 60 * 60 * 1000);

    const rows = Array.isArray(payload?.data) ? payload.data : [];
    pagesRead++;
    lastPageCount = rows.length;
    for (const item of rows) {
      const event = normaliseAllEventsEvent(item);
      if (!event) continue;
      const key = event.id;
      if (seen.has(key)) continue;
      seen.add(key);
      catalogueScanned++;
      if (matchesLocation(event, city.city) && (!genre || matchesGenre(event, genre))) collected.push(event);
    }

    if (!(query || genre)) break;
    if (rows.length === 0) break;
    if (offset === maxScanPages - 1) scanTruncated = rows.length >= 10;
  }

  collected.sort((a, b) => a.date.localeCompare(b.date) || String(a.time || "").localeCompare(String(b.time || "")));
  const matchedTotal = collected.length;
  const pageSize = 100;
  const startIndex = (requestedPage - 1) * pageSize;
  const pageEvents = (query || genre)
    ? collected.slice(0, pageSize)
    : collected;
  const hasMore = (query || genre)
    ? matchedTotal > pageSize || scanTruncated
    : lastPageCount >= 10;
  diagnostic.name = "AllEvents city event catalogue";
  diagnostic.query = query;
  diagnostic.location = location;
  diagnostic.resolvedCity = city.city;
  diagnostic.country = city.country;
  diagnostic.genre = genre || undefined;
  diagnostic.pagesRead = pagesRead;
  diagnostic.catalogueScanned = catalogueScanned;
  diagnostic.matchedCount = matchedTotal;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "8 hours shared across all Gigmate users";
  diagnostic.planLimit = "Free-trial-safe query mode: maximum two uncached 10-event pages per filtered city search.";
  diagnostic.permanentImport = false;
  return {
    events: pageEvents,
    pagination: {
      mode: (query || genre) ? "allevents-filtered" : "allevents-city",
      page: requestedPage,
      pageSize,
      total: matchedTotal,
      numberOfPages: Math.max(1, Math.ceil(matchedTotal / pageSize)),
      hasMore,
      catalogueScanned,
      scanTruncated,
      providerPageSize: 10,
      providerPagesRead: pagesRead
    }
  };
}


function normaliseTicketFairy(item: any): GigmateEvent | null {
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const rawDate = item?.startDate || item?.start_date || item?.date || "";
  const date = dateOnly(rawDate);
  if (!date) return null;

  const performers = Array.isArray(item?.performers) ? item.performers :
    Array.isArray(item?.artists) ? item.artists :
    Array.isArray(item?.lineup) ? item.lineup : [];
  const artist = performers.map((person: any) => person?.name || person).filter(Boolean).join(", ");
  const genreValues = [
    item?.genre, item?.category, item?.eventType,
    ...(Array.isArray(item?.eventTypes) ? item.eventTypes : []),
    ...(Array.isArray(item?.categories) ? item.categories : []),
    ...(Array.isArray(item?.genres) ? item.genres : []),
    ...(Array.isArray(item?.tags) ? item.tags : [])
  ].filter(Boolean);
  const genre = genreValues.map((value: any) =>
    typeof value === "string" ? value : value?.name || ""
  ).filter(Boolean).join(", ");
  const description = String(item?.shortDescription || item?.description || "");
  const title = String(item?.displayName || item?.name || artist || "Live music event");
  const musicText = [title, artist, genre, description, item?.eventType, item?.category]
    .filter(Boolean).join(" ").toLowerCase();
  const likelyMusic = Boolean(artist || genre) ||
    /\b(music|concert|live|gig|dj|band|festival|club night|open mic|tour|orchestra|opera|karaoke|metal|rock|jazz|blues|punk|indie)\b/i.test(musicText);
  if (!likelyMusic) return null;

  const countryRaw = String(venue?.country || item?.country || "").toLowerCase();
  const country = countryRaw === "au" ? "Australia" : countryRaw === "nz" ? "New Zealand" :
    countryRaw === "us" ? "United States" : countryRaw === "gb" ? "United Kingdom" :
    countryRaw === "ca" ? "Canada" : countryRaw === "de" ? "Germany" :
    countryRaw === "fr" ? "France" : countryRaw || undefined;
  const idValue = item?.id || item?.eventId || item?.url || [title, date, venue?.name, venue?.city].join("-");
  const price = item?.startingPrice?.amount
    ? String(item.startingPrice.amount) + " " + String(item.startingPrice.currency || "")
    : "";
  return {
    id: "ticketfairy-" + String(idValue),
    source: "ticketfairy",
    title,
    artist: artist || undefined,
    genre: genre || undefined,
    venue: venue?.name || undefined,
    city: venue?.city || undefined,
    region: venue?.state || venue?.region || undefined,
    country,
    date,
    time: String(rawDate).includes("T") ? String(rawDate).slice(11, 16) : undefined,
    price,
    url: typeof item?.url === "string" ? item.url : undefined,
    description,
    image: item?.imageURL || item?.thumbnailURL || item?.backgroundURL || item?.image || item?.imageUrl || undefined
  };
}

const TICKET_FAIRY_COUNTRIES: Record<string, string> = {
  australia: "AU", au: "AU", "new zealand": "NZ", nz: "NZ", singapore: "SG", sg: "SG",
  japan: "JP", jp: "JP", canada: "CA", ca: "CA", germany: "DE", de: "DE",
  france: "FR", fr: "FR", "united kingdom": "GB", uk: "GB", gb: "GB",
  "united states": "US", usa: "US", us: "US"
};

async function searchTicketFairy(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, page: number, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  const locationParts = normalText(location).split(",").map(value => value.trim()).filter(Boolean);
  const countryCode = locationParts.map(part => TICKET_FAIRY_COUNTRIES[part]).find(Boolean) || "";
  const cityTerm = location.toLowerCase() !== "anywhere"
    ? locationParts.find(part => !TICKET_FAIRY_COUNTRIES[part]) || ""
    : "";
  // Ticket Fairy's search matches event/brand/venue/city text. Search by the
  // artist first, otherwise by the selected city, then genre. Do not invent
  // the word "music": it removes valid listings that simply omit that word.
  const searchTerm = query || cityTerm || genre || "";
  const requestCountryCode = query ? "" : countryCode;
  const cacheKey = [
    "ticketfairy-v2", searchTerm || "*", requestCountryCode, startDate, endDate, page
  ].join(":").toLowerCase();

  const payload = await fetchSharedPayload(cacheKey, async () => {
    const url = new URL("https://www.ticketfairy.com/api/v1/events/listing");
    if (searchTerm) url.searchParams.set("search", searchTerm);
    if (requestCountryCode) url.searchParams.set("country", requestCountryCode);
    if (locationParts.some(part => part.toLowerCase() === "victoria" || part.toLowerCase() === "vic")) {
      url.searchParams.set("state", "Victoria");
    }
    // IMPORTANT: the public API applies from/to only when section_type is
    // "none" or omitted. "upcoming" ignores the explicit date window.
    url.searchParams.set("section_type", "none");
    url.searchParams.set("sort", "start_date");
    url.searchParams.set("order", "asc");
    url.searchParams.set("from", startDate);
    url.searchParams.set("to", endDate);
    url.searchParams.set("page", String(page));
    url.searchParams.set("size", "100");
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (public event discovery)" },
      signal: AbortSignal.timeout(18000)
    });
    if (!response.ok) throw new Error("Ticket Fairy HTTP " + response.status);
    const result = await response.json();
    if (result?.success === false) throw new Error("Ticket Fairy: " + String(result.message || result.code || "listing unavailable"));
    return result;
  }, "Ticket Fairy", 6 * 60 * 60 * 1000);

  const rows = Array.isArray(payload?.data?.events) ? payload.data.events :
    Array.isArray(payload?.events) ? payload.events : [];
  const normalised = rows.map(normaliseTicketFairy)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const results = normalised.filter((event: GigmateEvent) =>
    event.date >= startDate &&
    event.date <= endDate &&
    matchesLocation(event, location) &&
    (!genre || matchesGenre(event, genre))
  );

  const pageInfo = payload?.data?.pagination || payload?.pagination || {};
  const totalAvailable = Number(pageInfo.totalCount || pageInfo.total || rows.length);
  const diagnosticPage = Number(pageInfo.page || page);
  const diagnosticPages = Number(pageInfo.totalPages || pageInfo.numberOfPages || 1);
  diagnostic.name = "Ticket Fairy public event API";
  diagnostic.rawCount = rows.length;
  diagnostic.matchedCount = results.length;
  diagnostic.totalAvailable = (query || genre) ? undefined : totalAvailable;
  diagnostic.page = diagnosticPage;
  diagnostic.numberOfPages = diagnosticPages;
  diagnostic.hasMore = Boolean(pageInfo.nextCursor || diagnosticPage < diagnosticPages);
  diagnostic.searchTerm = searchTerm || "(all public events)";
  diagnostic.dateWindow = startDate + " to " + endDate;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "6 hours shared across Gigmate visitors";
  diagnostic.limits = "120 public listing requests per minute per caller address; no account or API key";
  return results;
}

const LML_LOCATIONS: Record<string, string> = {
  melbourne: "melbourne", geelong: "geelong_bellarine", bellarine: "geelong_bellarine",
  "geelong & the bellarine": "geelong_bellarine", goldfields: "goldfields",
  "great ocean road": "great_ocean_road", "high country": "high_country", murray: "murray",
  grampians: "grampians", gippsland: "gippsland", "phillip island": "phillip_island",
  "daylesford and the macedon ranges": "daylesford_macedon_ranges",
  daylesford: "daylesford_macedon_ranges", "mornington peninsula": "mornington_peninsula",
  "yarra valley": "yarra_valley_dandenong_ranges",
  "yarra valley & dandenong ranges": "yarra_valley_dandenong_ranges"
};

async function searchLiveMusicLocator(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  const locationKey = normalText(location).replace(/\s+/g, " ").trim();
  const firstLocation = locationKey.split(",")[0];
  const isBroadLocation = ["anywhere", "australia", "au", "victoria", "vic"].includes(firstLocation);
  const loc = isBroadLocation ? "anywhere" : (LML_LOCATIONS[firstLocation] || "");
  const isLmlArea = Boolean(LML_LOCATIONS[firstLocation]);
  diagnostic.name = "Live Music Locator Australian gig API";
  if (!loc) {
    diagnostic.matchedCount = 0;
    diagnostic.skipped = "Location is outside the public API supported Victorian gig-guide areas.";
    return [];
  }
  if (Date.parse(endDate + "T00:00:00Z") < Date.parse(startDate + "T00:00:00Z")) return [];
  // The public unauthenticated API serves at most seven days from date_from.
  // Use the first seven days of the selected range so the default one-year UI
  // window still receives its near-term local listings.
  const lmlEndDate = endDate < addDays(startDate, 6) ? endDate : addDays(startDate, 6);
  const cacheKey = ["lml", loc, startDate, lmlEndDate].join(":");
  const payload = await fetchSharedPayload(cacheKey, async () => {
    const url = new URL("https://api.lml.live/gigs/query");
    url.searchParams.set("location", loc);
    url.searchParams.set("date_from", startDate);
    url.searchParams.set("date_to", lmlEndDate);
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (Australian local gig discovery)" },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error("Live Music Locator HTTP " + response.status);
    return await response.json();
  }, "Live Music Locator", 6 * 60 * 60 * 1000);
  const rows = Array.isArray(payload) ? payload : [];
  const results = rows.map((item: any): GigmateEvent | null => {
    const venue = item?.venue || {};
    const acts = Array.isArray(item?.sets)
      ? item.sets.map((set: any) => set?.act?.name).filter(Boolean)
      : [];
    const artist = acts.join(", ");
    const genres = Array.isArray(item?.genre_tags) ? item.genre_tags.join(", ") : "";
    const area = loc === "anywhere" ? "" : clean(location.split(",")[0], 80);
    const eventDate = dateOnly(item?.date);
    if (!eventDate) return null;
    return {
      id: "lml-" + String(item?.id || [item?.name, eventDate, venue?.name].join("-")),
      source: "livemusiclocator",
      title: String(item?.name || artist || "Live music event"),
      artist: artist || undefined, genre: genres || undefined,
      venue: venue?.name || undefined, city: venue?.city || (area || undefined),
      region: "Victoria", country: "Australia", date: eventDate,
      time: item?.start_time || undefined,
      price: Array.isArray(item?.information_tags) ? item.information_tags.join(", ") : "",
      url: item?.ticketing_url || venue?.website || undefined,
      description: item?.description || "", image: undefined
    };
  }).filter((event: GigmateEvent | null): event is GigmateEvent => !!event)
    .filter((event: GigmateEvent) => {
      const text = [event.title, event.artist || "", event.genre || "", event.description || ""]
        .join(" ").toLowerCase();
      return event.date >= startDate && event.date <= lmlEndDate &&
        (!query || text.includes(query.toLowerCase())) &&
        (!genre || matchesGenre(event, genre)) &&
        (isBroadLocation || isLmlArea || matchesLocation(event, location));
    });
  diagnostic.rawCount = rows.length;
  diagnostic.matchedCount = results.length;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "6 hours shared across Gigmate visitors";
  diagnostic.dateWindow = startDate + " to " + lmlEndDate;
  diagnostic.limits = "Public feed; maximum seven days from date_from; supported Victorian areas";
  return results;
}

const TICKET_SEA_COUNTRIES: Record<string, string> = {
  australia: "AU", au: "AU", "new zealand": "NZ", nz: "NZ",
  "united states": "US", usa: "US", us: "US",
  "united kingdom": "GB", "great britain": "GB", uk: "GB", gb: "GB",
  canada: "CA", ca: "CA", germany: "DE", de: "DE", france: "FR", fr: "FR",
  netherlands: "NL", nl: "NL", spain: "ES", es: "ES", italy: "IT", it: "IT",
  ireland: "IE", ie: "IE", singapore: "SG", sg: "SG", japan: "JP", jp: "JP",
  brazil: "BR", br: "BR", mexico: "MX", mx: "MX", sweden: "SE", se: "SE",
  norway: "NO", no: "NO", denmark: "DK", dk: "DK", switzerland: "CH", ch: "CH",
  austria: "AT", at: "AT", belgium: "BE", be: "BE", portugal: "PT", pt: "PT",
  "south africa": "ZA", za: "ZA", india: "IN", in: "IN", "south korea": "KR", kr: "KR"
};

function normaliseTicketSeaEvent(item: any): GigmateEvent | null {
  const date = dateOnly(item?.date || item?.dateTime);
  const title = String(item?.name || item?.title || "").trim();
  if (!date || !title) return null;
  if (item?.stale === true || /cancelled|canceled|postponed/i.test(String(item?.status || ""))) return null;
  // TicketSea's broad music feed can also contain tourist activities; remove obvious non-gig experiences.
  if (/\b(pub crawl|bar crawl|walking tour|sightseeing tour|city tour|food tour|museum exhibition|observation deck|aquarium|zoo visit|escape room|hop[- ]on hop[- ]off)\b/i.test(title)) return null;
  const countryCode = String(item?.country || "").toUpperCase();
  const eventSlug = String(item?.slug || item?.id || [title, date, item?.city, item?.venue].join("-"));
  const ticketUrl = typeof item?.tickets?.url === "string" ? item.tickets.url : "";
  const eventUrl = typeof item?.url === "string" ? item.url : "";
  const price = String(item?.pricing?.label || "");
  const artists = Array.isArray(item?.artists) ? item.artists :
    Array.isArray(item?.performers) ? item.performers : [];
  const artist = artists.map((value: any) => typeof value === "string" ? value : value?.name || "")
    .filter(Boolean).join(", ");
  const genre = String(item?.genre || item?.category || (Array.isArray(item?.genres) ? item.genres.join(", ") : ""));
  const description = String(item?.description || item?.summary || "");
  return {
    id: "ticketsea-" + eventSlug,
    source: "ticketsea",
    title,
    artist: artist || undefined,
    genre: genre || undefined,
    venue: String(item?.venue || item?.venueName || "") || undefined,
    city: String(item?.city || "") || undefined,
    region: String(item?.region || "") || undefined,
    country: countryCode || undefined,
    date,
    time: String(item?.localTime || "") || undefined,
    price: price || undefined,
    url: eventUrl || ticketUrl || undefined,
    description: description || undefined,
    image: String(item?.imageURL || item?.image || "") || undefined
  };
}

function normaliseCommusicEvent(item: any): GigmateEvent | null {
  let rawDateValue = item?.startsAt || item?.startAt || item?.startDate ||
    item?.start_at || item?.start_datetime || item?.eventDate ||
    item?.event_date || item?.date || item?.datetime || "";
  if (typeof rawDateValue === "number") {
    rawDateValue = new Date(rawDateValue < 1000000000000 ? rawDateValue * 1000 : rawDateValue).toISOString();
  }
  const rawDate = String(rawDateValue || "");
  const date = dateOnly(rawDate);
  const title = String(item?.name || item?.title || item?.eventName || item?.event_name || "").trim();
  if (!date || !title) return null;
  const venueValue = item?.venue || item?.place || item?.location || {};
  const venue = typeof venueValue === "string" ? venueValue : String(venueValue?.name || item?.venueName || item?.venue_name || "");
  const lineup = Array.isArray(item?.lineup) ? item.lineup : Array.isArray(item?.artists) ? item.artists : Array.isArray(item?.performers) ? item.performers : [];
  const artist = lineup.map((value: any) => typeof value === "string" ? value : value?.name || value?.artistName || value?.artist_name || "").filter(Boolean).join(", ");
  const city = String(item?.city || item?.venueCity || item?.venue_city || venueValue?.city || item?.town || "");
  const country = String(item?.country || item?.countryName || item?.country_name || venueValue?.country || item?.countryCode || "");
  const id = String(item?.id || item?.eventId || item?.event_id || item?.slug || [title, date, city, venue].join("-"));
  const eventUrl = String(item?.url || item?.eventUrl || item?.event_url || item?.sourceUrl || "");
  return {
    id: "commusicenter-" + id, source: "commusicenter", title, artist: artist || undefined,
    genre: String(item?.genre || item?.category || item?.type || "") || undefined,
    venue: venue || undefined, city: city || undefined,
    region: String(item?.region || item?.state || venueValue?.region || "") || undefined,
    country: country || undefined, date,
    time: String(item?.localTime || item?.time || (rawDate.includes("T") ? rawDate.slice(11,16) : "")) || undefined,
    url: eventUrl || undefined, description: String(item?.description || item?.summary || "") || undefined,
    image: String(item?.imageUrl || item?.image || "") || undefined
  };
}

async function searchCommusicEvents(query: string, genre: string, startDate: string, endDate: string, location: string, diagnostic: Record<string, unknown>): Promise<GigmateEvent[]> {
  const pageSize = 50, pageLimit = 20;
  const all: GigmateEvent[] = [];
  let pagesFetched = 0, rawCount = 0, truncated = false;
  for (let offset = 0; offset < pageLimit * pageSize; offset += pageSize) {
    const cacheKey = "commusicenter:events:global:offset:" + offset;
    const payload = await fetchSharedPayload(cacheKey, async () => {
      const url = new URL("https://commusicenter.com/api/v1/events");
      url.searchParams.set("limit", String(pageSize));
      url.searchParams.set("offset", String(offset));
      const response = await fetch(url, { headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)" }, signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error("Commusic Center HTTP " + response.status + ": " + (await response.text()).slice(0, 250));
      return await response.json();
    }, "Commusic Center public live music dataset", 24 * 60 * 60 * 1000);
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.events) ? payload.events : Array.isArray(payload?.data?.events) ? payload.data.events : [];
    pagesFetched++; rawCount += rows.length;
    for (const item of rows) { const event = normaliseCommusicEvent(item); if (event) all.push(event); }
    if (rows.length < pageSize) break;
    if (offset + pageSize >= pageLimit * pageSize) truncated = true;
  }
  const unique = dedupeGigmateEvents(all), term = normalText(query).trim();
  const matching = unique.filter(event => event.date >= startDate && event.date <= endDate &&
    matchesLocation(event, location) &&
    (!term || normalText([event.title, event.artist, event.venue, event.description].join(" ")).includes(term)) &&
    (!genre || matchesGenre(event, genre)));
  diagnostic.name = "Commusic Center global live music dataset";
  diagnostic.rawCount = rawCount; diagnostic.pagesFetched = pagesFetched;
  diagnostic.pageSize = 200;
  diagnostic.pageLimit = 10;
  diagnostic.catalogueEvents = unique.length; diagnostic.matchedCount = matching.length;
  diagnostic.cacheWindow = "24 hours shared across all Gigmate visitors";
  diagnostic.hasMore = truncated;
  diagnostic.attribution = "Visible link to https://commusicenter.com/data";
  return matching;
}

async function searchTicketSea(
  query: string,
  genre: string,
  startDate: string,
  endDate: string,
  location: string,
  page: number,
  diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  const parts = location.split(",").map(value => normalText(value).trim()).filter(Boolean);
  const countryCode = parts.map(part => TICKET_SEA_COUNTRIES[part]).find(Boolean) || "";
  const city = location.toLowerCase() === "anywhere"
    ? ""
    : parts.find(part => !TICKET_SEA_COUNTRIES[part]) || "";
  const searchTerm = query || genre || "";
  const pageSize = 50;
  const offset = Math.min(1000, Math.max(0, (page - 1) * pageSize));
  const requestCity = query ? "" : city;
  const requestCountryCode = query ? "" : countryCode;
  const cacheKey = [
    "ticketsea-v1", searchTerm || "*", requestCity, requestCountryCode,
    startDate, endDate, offset
  ].join(":").toLowerCase();

  const payload = await fetchSharedPayload(cacheKey, async () => {
    const url = new URL("https://ticketsea.com/api/v1/events");
    if (searchTerm) url.searchParams.set("query", searchTerm);
    if (requestCity) url.searchParams.set("city", requestCity);
    if (requestCountryCode) url.searchParams.set("country", requestCountryCode);
    url.searchParams.set("kind", "music");
    url.searchParams.set("from", startDate);
    url.searchParams.set("to", endDate);
    url.searchParams.set("limit", String(pageSize));
    url.searchParams.set("offset", String(offset));
    const response = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)"
      },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error("TicketSea HTTP " + response.status + ": " + detail.slice(0, 250));
    }
    return await response.json();
  }, "TicketSea public music listings", 6 * 60 * 60 * 1000);

  const rows = Array.isArray(payload?.events) ? payload.events : [];
  const normalized = rows.map(normaliseTicketSeaEvent)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const results = normalized.filter((event: GigmateEvent) =>
    event.date >= startDate &&
    event.date <= endDate &&
    (!city || normalText(event.city || "").includes(city)) &&
    (!countryCode || String(event.country || "").toUpperCase() === countryCode) &&
    (!genre || matchesGenre(event, genre))
  );
  const totalAvailable = Number(payload?.total ?? payload?.meta?.total ?? 0);
  const nextOffset = Number(payload?.nextOffset ?? offset + rows.length);
  diagnostic.name = "TicketSea worldwide music event API";
  diagnostic.rawCount = rows.length;
  diagnostic.matchedCount = results.length;
  diagnostic.totalAvailable = totalAvailable;
  diagnostic.offset = offset;
  diagnostic.nextOffset = nextOffset;
  diagnostic.hasMore = Boolean(payload?.hasMore || (nextOffset > offset && rows.length >= pageSize));
  diagnostic.scanLimited = Boolean(payload?.scanLimited);
  diagnostic.coverage = payload?.coverage || null;
  diagnostic.sources = payload?.sources || [];
  diagnostic.cached = true;
  diagnostic.cacheWindow = "6 hours shared across Gigmate visitors";
  diagnostic.limits = "Public cached event snapshots up to 48 hours old; offset 0-1000; not live ticket inventory.";
  return results;
}

const SUUMER_STATE_CODES: Record<string, string> = {
  alabama:"AL",al:"AL",alaska:"AK",ak:"AK",arizona:"AZ",az:"AZ",arkansas:"AR",ar:"AR",
  california:"CA",ca:"CA",colorado:"CO",co:"CO",connecticut:"CT",ct:"CT",delaware:"DE",de:"DE",
  florida:"FL",fl:"FL",georgia:"GA",ga:"GA",hawaii:"HI",hi:"HI",idaho:"ID",id:"ID",
  illinois:"IL",il:"IL",indiana:"IN",in:"IN",iowa:"IA",ia:"IA",kansas:"KS",ks:"KS",
  kentucky:"KY",ky:"KY",louisiana:"LA",la:"LA",maine:"ME",me:"ME",maryland:"MD",md:"MD",
  massachusetts:"MA",ma:"MA",michigan:"MI",mi:"MI",minnesota:"MN",mn:"MN",
  mississippi:"MS",ms:"MS",missouri:"MO",mo:"MO",montana:"MT",mt:"MT",
  nebraska:"NE",ne:"NE",nevada:"NV",nv:"NV","new hampshire":"NH",nh:"NH",
  "new jersey":"NJ",nj:"NJ","new mexico":"NM",nm:"NM","new york":"NY",ny:"NY",
  "north carolina":"NC",nc:"NC","north dakota":"ND",nd:"ND",ohio:"OH",oh:"OH",
  oklahoma:"OK",ok:"OK",oregon:"OR",or:"OR",pennsylvania:"PA",pa:"PA",
  "rhode island":"RI",ri:"RI","south carolina":"SC",sc:"SC","south dakota":"SD",sd:"SD",
  tennessee:"TN",tn:"TN",texas:"TX",tx:"TX",utah:"UT",ut:"UT",vermont:"VT",vt:"VT",
  virginia:"VA",va:"VA",washington:"WA",wa:"WA","west virginia":"WV",wv:"WV",
  wisconsin:"WI",wi:"WI",wyoming:"WY",wy:"WY","district of columbia":"DC",dc:"DC"
};

const SUUMER_CITY_STATES: Record<string, string> = {
  atlanta: "GA", austin: "TX", baltimore: "MD", boston: "MA", charlotte: "NC",
  chicago: "IL", cincinnati: "OH", cleveland: "OH", columbus: "OH", dallas: "TX",
  denver: "CO", detroit: "MI", honolulu: "HI", houston: "TX", indianapolis: "IN",
  jacksonville: "FL", "kansas city": "MO", "las vegas": "NV", "los angeles": "CA",
  louisville: "KY", memphis: "TN", miami: "FL", milwaukee: "WI", minneapolis: "MN",
  nashville: "TN", "new orleans": "LA", "new york": "NY", "new york city": "NY",
  nyc: "NY", "oklahoma city": "OK", orlando: "FL", philadelphia: "PA", phoenix: "AZ",
  pittsburgh: "PA", portland: "OR", raleigh: "NC", richmond: "VA", sacramento: "CA",
  "salt lake city": "UT", "san antonio": "TX", "san diego": "CA", "san francisco": "CA",
  "san jose": "CA", seattle: "WA", tampa: "FL", tucson: "AZ", tulsa: "OK",
  "washington dc": "DC", "washington, dc": "DC", "fort worth": "TX",
  "san bernardino": "CA", "long beach": "CA", oakland: "CA", "st louis": "MO",
  "saint louis": "MO", newark: "NJ", "jersey city": "NJ", "fort lauderdale": "FL",
  "boca raton": "FL", "palm springs": "CA", savannah: "GA", "asbury park": "NJ",
  "cleveland heights": "OH", "ann arbor": "MI", madison: "WI", boulder: "CO",
  providence: "RI", buffalo: "NY", rochester: "NY", albany: "NY", knoxville: "TN",
  chattanooga: "TN", "palm beach": "FL", "west palm beach": "FL", "santa monica": "CA",
  brooklyn: "NY", queens: "NY", bronx: "NY", manhattan: "NY", "st petersburg": "FL",
  "saint petersburg": "FL", birmingham: "AL", "little rock": "AR", boise: "ID",
  "des moines": "IA", omaha: "NE", wichita: "KS", lexington: "KY", "baton rouge": "LA",
  jackson: "MS", billings: "MT", lincoln: "NE", reno: "NV", manchester: "NH",
  camden: "NJ", "santa fe": "NM", fargo: "ND", akron: "OH", eugene: "OR",
  allentown: "PA", charleston: "SC", "sioux falls": "SD", provo: "UT", norfolk: "VA",
  bellingham: "WA", "green bay": "WI", cheyenne: "WY"
};

function resolveSuumerTown(location: string): { town: string; city: string; state: string } | null {
  let input = String(location || "").trim();
  if (!input || normalText(input) === "anywhere") return null;
  input = input.replace(/,\s*(usa|us|united states|united states of america)$/i, "").trim();
  let city = "";
  let state = "";
  const parts = input.split(",").map(part => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    city = parts[0];
    for (const part of parts.slice(1).reverse()) {
      const code = SUUMER_STATE_CODES[normalText(part)];
      if (code) { state = code; break; }
    }
  }
  if (!state) {
    const match = input.match(/^(.*?)[,\s]+([A-Za-z]{2})$/);
    if (match) {
      const maybeState = SUUMER_STATE_CODES[normalText(match[2])];
      if (maybeState) { city = match[1].trim(); state = maybeState; }
    }
  }
  if (!city) city = parts[0] || input;
  if (!state) state = SUUMER_CITY_STATES[normalText(city)] || "";
  if (!state) return null;
  return { town: city + ", " + state, city, state };
}

const SUUMER_MUSIC_CATEGORY_KEYS = new Set([
  "live_music","dj_set","local_band","singer_songwriter","music_jam","drum_circle",
  "percussion_playground","family_concert","choral_music","classical_music",
  "chamber_orchestra","symphony_orchestra","chamber_music","film_concert"
]);

function normaliseSuumerEvent(item: any): GigmateEvent | null {
  const eventDate = dateOnly(item?.start?.date);
  const title = String(item?.title || "").trim();
  const categoryKey = String(item?.category?.key || "");
  if (!eventDate || !title || item?.status === "cancelled" || item?.status === "postponed") return null;
  if (!SUUMER_MUSIC_CATEGORY_KEYS.has(categoryKey)) return null;
  if (/\b(observation deck|museum|exhibition|city pass|guided tour|sightseeing|aquarium|zoo|food tour|walking tour)\b/i.test(title)) return null;
  const venue = item?.venue || {};
  const address = venue?.address || {};
  const suumerUrl = String(item?.links?.suumer || ("https://suumer.com/e/" + String(item?.id || "")));
  const originalSourceUrl = typeof item?.links?.source === "string" ? item.links.source : undefined;
  return {
    id: "suumer-" + String(item?.id || [title, eventDate, address?.city, venue?.name].join("-")),
    source: "suumer",
    title,
    genre: String(item?.category?.label || categoryKey.replace(/_/g, " ")) || undefined,
    venue: String(venue?.name || "") || undefined,
    city: String(address?.city || "") || undefined,
    region: String(address?.region || "") || undefined,
    country: String(address?.country || "US").toUpperCase() === "US" ? "United States" : String(address?.country || ""),
    date: eventDate,
    time: String(item?.start?.time || "") || undefined,
    price: String(item?.admission?.label || "") || undefined,
    url: suumerUrl,
    sourceUrl: originalSourceUrl,
    image: undefined
  };
}

async function searchSuumer(
  query: string,
  genre: string,
  startDate: string,
  endDate: string,
  location: string,
  diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "Suumer US local music events";
  const resolved = resolveSuumerTown(location);
  diagnostic.inputLocation = location;
  if (!resolved) {
    diagnostic.matchedCount = 0;
    diagnostic.skipped = "Suumer covers US towns; location did not resolve to a US town and state.";
    return [];
  }
  diagnostic.resolvedTown = resolved.town;

  // Fetch all first pages, then use Suumer's nextCursor pagination. The API
  // allows 120 requests/minute. This invocation hard-caps itself at 90 requests
  // and batches no more than 14 concurrently to leave room for other traffic.
  const categories = [
    "live_music", "local_band", "dj_set", "singer_songwriter",
    "music_jam", "drum_circle", "open_mic"
  ];
  const windows: Array<{ from: string; to: string }> = [];
  for (let cursorDate = startDate; cursorDate <= endDate; cursorDate = addDays(cursorDate, 62)) {
    const windowEnd = endDate < addDays(cursorDate, 61) ? endDate : addDays(cursorDate, 61);
    windows.push({ from: cursorDate, to: windowEnd });
  }

  const tasks: Array<{ category: string; window: { from: string; to: string } }> = [];
  for (const window of windows) {
    for (const category of categories) tasks.push({ category, window });
  }

  type SuumerPageTask = {
    category: string;
    window: { from: string; to: string };
    cursor: string;
    pagesFetched: number;
    total: number;
    rows: any[];
  };
  const taskStates: SuumerPageTask[] = [];
  const categoryCounts: Record<string, number> = {};
  const errors: string[] = [];
  let rawCount = 0;
  let pagesFetched = 0;
  let requestsUsed = 0;
  let hasMore = false;

  const readSuumerPage = async (
    category: string,
    window: { from: string; to: string },
    cursor: string
  ): Promise<any> => {
    const cursorKey = cursor ? "cursor:" + cursor : "first";
    const cacheKey = [
      "suumer-v3", normalText(resolved.town), window.from, window.to, category, cursorKey
    ].join(":");
    return await fetchSharedPayload(cacheKey, async () => {
      const url = new URL("https://suumer.com/api/v1/events");
      url.searchParams.set("town", resolved.town);
      url.searchParams.set("from", window.from);
      url.searchParams.set("to", window.to);
      url.searchParams.set("category", category);
      url.searchParams.set("limit", "50");
      if (cursor) url.searchParams.set("cursor", cursor);
      const response = await fetch(url, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)"
        },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error("Suumer " + category + " HTTP " + response.status + ": " + detail.slice(0, 250));
      }
      return await response.json();
    }, "Suumer US " + category, 6 * 60 * 60 * 1000);
  };

  // First page of every category/date window, in batches of 14.
  for (let offset = 0; offset < tasks.length; offset += 14) {
    const batch = tasks.slice(offset, offset + 14);
    const results = await Promise.allSettled(batch.map(async task => ({
      task,
      payload: await readSuumerPage(task.category, task.window, "")
    })));
    for (const result of results) {
      requestsUsed++;
      if (result.status === "rejected") {
        errors.push(String(result.reason || "Suumer page unavailable").slice(0, 300));
        continue;
      }
      const { task, payload } = result.value;
      const rows = Array.isArray(payload?.events) ? payload.events : [];
      rawCount += rows.length;
      pagesFetched++;
      categoryCounts[task.category] = (categoryCounts[task.category] || 0) + rows.length;
      taskStates.push({
        category: task.category,
        window: task.window,
        cursor: String(payload?.nextCursor || ""),
        pagesFetched: 1,
        total: Math.max(rows.length, Number(payload?.counts?.total || rows.length)),
        rows
      });
    }
  }

  // Continue through the highest-volume feeds first. Re-read cursor pages from
  // the shared cache on repeat runs; never request the same cursor for each user.
  // A hard cap of 90 calls keeps this below the provider's 120/minute ceiling.
  let candidates = taskStates
    .filter(task => !!task.cursor)
    .sort((a, b) => b.total - a.total);
  while (candidates.length && requestsUsed < 90) {
    const batch = candidates.slice(0, Math.min(14, 90 - requestsUsed));
    candidates = candidates.slice(batch.length);
    const results = await Promise.allSettled(batch.map(async task => ({
      task,
      payload: await readSuumerPage(task.category, task.window, task.cursor)
    })));
    for (const result of results) {
      requestsUsed++;
      if (result.status === "rejected") {
        errors.push(String(result.reason || "Suumer cursor page unavailable").slice(0, 300));
        continue;
      }
      const { task, payload } = result.value;
      const rows = Array.isArray(payload?.events) ? payload.events : [];
      rawCount += rows.length;
      pagesFetched++;
      task.pagesFetched++;
      categoryCounts[task.category] = (categoryCounts[task.category] || 0) + rows.length;
      task.rows.push(...rows);
      task.cursor = String(payload?.nextCursor || "");
      if (task.cursor && task.pagesFetched < 5 && task.total > task.rows.length) {
        candidates.push(task);
      }
    }
    candidates.sort((a, b) => b.total - b.rows.length - (a.total - a.rows.length));
  }

  if (taskStates.some(task => !!task.cursor)) hasMore = true;
  const matchingEvents: GigmateEvent[] = [];
  for (const task of taskStates) {
    for (const item of task.rows) {
      const event = normaliseSuumerEvent(item);
      if (!event || event.date < task.window.from || event.date > task.window.to) continue;
      if (query && !normalText([event.title, event.venue || ""].join(" ")).includes(normalText(query).trim())) continue;
      if (genre && !matchesGenre(event, genre)) continue;
      matchingEvents.push(event);
    }
  }

  const unique = dedupeGigmateEvents(matchingEvents);
  diagnostic.rawCount = rawCount;
  diagnostic.normalisedCount = unique.length;
  diagnostic.categoryCounts = categoryCounts;
  diagnostic.matchedCount = unique.length;
  diagnostic.dateWindows = windows.length;
  diagnostic.categoriesQueried = categories;
  diagnostic.pagesFetched = pagesFetched;
  diagnostic.requestsUsed = requestsUsed;
  diagnostic.requestBudget = 90;
  diagnostic.maxPagesPerCategoryWindow = 5;
  diagnostic.hasMore = hasMore;
  diagnostic.town = resolved.town;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "6 hours shared across Gigmate visitors";
  diagnostic.terms = "Free feed permits display in paid or free apps; cite Suumer and preserve each event's Suumer and original-source links.";
  diagnostic.limits = "US towns only; 62-day maximum per request; default 60-mile radius; 50 events per page; cursor pagination up to five pages per category/date window; 90 API calls maximum per city ingestion.";
  if (errors.length) diagnostic.partialErrors = errors;
  return unique;
}

function dedupeGigmateEvents(events: GigmateEvent[]): GigmateEvent[] {
  const unique = new Map<string, GigmateEvent>();
  for (const event of events) {
    const key = [event.artist || event.title, event.venue || "", event.city || "", event.date]
      .map(value => normalText(value).replace(/\s+/g, " ").trim()).join("|");
    const existing = unique.get(key);
    if (!existing || [event.artist, event.venue, event.url, event.genre].filter(Boolean).length >
      [existing.artist, existing.venue, existing.url, existing.genre].filter(Boolean).length) {
      unique.set(key, event);
    }
  }
  return [...unique.values()].sort((a, b) =>
    a.date.localeCompare(b.date) ||
    String(a.time || "").localeCompare(String(b.time || "")) ||
    a.title.localeCompare(b.title)
  );
}



// MALRO is an open, no-auth cultural-event database. Its public SQLite API
// explicitly permits free reuse; event records are CC BY 4.0 unless otherwise
// noted. Query only upcoming music-related records, use a shared 30-minute
// cache, attribute MALRO, and retain the organiser/booking link where supplied.
function parseMalroJson(value: unknown): any {
  if (Array.isArray(value) || (value && typeof value === "object")) return value;
  if (typeof value !== "string" || !value) return [];
  try { return JSON.parse(value); } catch (_) { return []; }
}

function normaliseMalroEvent(item: any): GigmateEvent | null {
  const descriptionRows = parseMalroJson(item?.description);
  const desc = Array.isArray(descriptionRows) ? (descriptionRows.find((x: any) => x?.lang === "en") || descriptionRows[0] || {}) : {};
  const title = String(desc?.title || item?.title || item?.name || "").trim();
  const calendarRows = parseMalroJson(item?.calendar);
  const today = new Date().toISOString().slice(0, 10);
  const nextOccurrence = Array.isArray(calendarRows)
    ? calendarRows.filter((occurrence: any) => dateOnly(occurrence?.start) >= today)
      .sort((a: any, b: any) => String(a?.start || "").localeCompare(String(b?.start || "")))[0]
    : null;
  const start = String(item?.next_start || item?.start || nextOccurrence?.start || "");
  const date = dateOnly(start);
  if (!title || !date) return null;
  const typeRows = parseMalroJson(item?.type);
  // MALRO genre values use separators such as hard_rock and hip_hop.
  const typeText = (Array.isArray(typeRows) ? typeRows.join(", ") : String(typeRows || ""))
    .replace(/[_+]+/g, " ").replace(/\s+/g, " ").trim();
  const featuring = parseMalroJson(item?.featuring);
  const artist = Array.isArray(featuring)
    ? featuring.map((person: any) => [person?.firstname, person?.lastname].filter(Boolean).join(" ") || person?.name || "").filter(Boolean).join(", ")
    : "";
  const booking = parseMalroJson(item?.booking_medium);
  const bookingUrl = Array.isArray(booking)
    ? booking.find((entry: any) => entry?.type === "url" && (String(entry?.data || "").startsWith("https://") || String(entry?.data || "").startsWith("http://")))?.data
    : "";
  const organiserUrl = String(desc?.url || "");
  const url = String(bookingUrl || organiserUrl || "");
  return {
    id: "malro-" + String(item?.id || [title, date, item?.city].join("-")),
    source: "malro",
    title,
    artist: artist || undefined,
    genre: typeText || undefined,
    venue: String(item?.street || "") || undefined,
    city: String(item?.city || "") || undefined,
    country: String(item?.country || "") || undefined,
    date,
    time: start.includes("T") ? start.slice(11, 16) : undefined,
    price: item?.currency ? String(item.currency) : undefined,
    url: url || undefined,
    sourceName: "MALRO",
    sourceInfoUrl: "https://malro.org",
    attributionName: "MALRO",
    attributionUrl: "https://malro.org",
    licenceName: "CC BY 4.0 unless an individual event specifies otherwise",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    description: String(desc?.content || desc?.detail || "")
  };
}


function brisbaneMusicMatch(item: any): boolean {
  const title = normalText(item?.subject || "");
  const description = normalText(item?.description || "");
  const tags = normalText(Array.isArray(item?.event_type) ? item.event_type.join(" ") : item?.event_type || "");
  const haystack = [title, description, tags, item?.primaryeventtype].map(normalText).join(" ");
  if (/\b(zumba|aqua aerobics|fitness class|workout|yoga|toddler time|babies, books|rhyme time|first 5 forever|music beat kids|storytime|vocal workshop|music workshop|singing lessons|dance class|exercise class)\b/.test(haystack)) return false;
  return /\b(live music|live band|band|bands|concert|gig|jazz|rock|punk|metal|blues|classical|symphony|orchestra|dj|deejay|karaoke|opera|songwriter|music festival|tribute|tour|pink floyd|city pop|music in)\b/.test(haystack);
}

function normaliseBrisbaneMusicEvent(item: any, dataset: string): GigmateEvent | null {
  const date = dateOnly(item?.start_datetime);
  const title = String(item?.subject || "").trim();
  if (!date || !title || !brisbaneMusicMatch(item)) return null;
  const description = String(item?.description || "").trim();
  const tags = Array.isArray(item?.event_type) ? item.event_type.join(", ") : String(item?.event_type || "");
  return {
    id: "brisbanemusic-" + dataset + ":" + String(item?.record_id || item?.id || [title, date].join("-")),
    source: "brisbanemusic",
    title,
    genre: String(item?.primaryeventtype || tags || "Live music"),
    venue: String(item?.venue || item?.location || "") || undefined,
    city: "Brisbane",
    region: "Queensland",
    country: "Australia",
    date,
    time: String(item?.start_datetime || "").includes("T") ? String(item.start_datetime).slice(11, 16) : undefined,
    price: String(item?.cost || "") || undefined,
    url: String(item?.web_link || "") || undefined,
    sourceUrl: String(item?.web_link || "") || undefined,
    description: description || undefined
  };
}

async function searchBrisbaneCouncilMusic(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, page: number, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "Brisbane City Council open music events";
  const locationKey = normalText(location);
  if (locationKey !== "anywhere" && !/\b(brisbane|queensland|qld|australia|au)\b/.test(locationKey)) {
    diagnostic.matchedCount = 0;
    diagnostic.skipped = "Brisbane City Council only covers Brisbane, Queensland, Australia.";
    return [];
  }

  const datasets = ["music-events", "creative-events", "brisbane-powerhouse-events"];
  const offset = Math.max(0, (page - 1) * 100);
  const results = await Promise.allSettled(datasets.map(async dataset => {
    const cacheKey = ["brisbane-council-v1", dataset, startDate, endDate, offset].join(":");
    const payload = await fetchSharedPayload(cacheKey, async () => {
      const url = new URL("https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/" + dataset + "/records");
      url.searchParams.set("limit", "100");
      url.searchParams.set("offset", String(offset));
      url.searchParams.set("order_by", "start_datetime");
      url.searchParams.set("where",
        'primaryeventtype = "Music" AND start_datetime >= "' + startDate + 'T00:00:00" AND start_datetime <= "' + endDate + 'T23:59:59"');
      const response = await fetch(url, {
        headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (CC BY 4.0 Brisbane event discovery)" },
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error("Brisbane " + dataset + " HTTP " + response.status + ": " + detail.slice(0, 250));
      }
      return await response.json();
    }, "Brisbane City Council " + dataset, 12 * 60 * 60 * 1000);
    const rows = Array.isArray(payload?.results) ? payload.results : [];
    const events = rows.map((item: any) => normaliseBrisbaneMusicEvent(item, dataset))
      .filter((event: GigmateEvent | null): event is GigmateEvent => !!event)
      .filter((event: GigmateEvent) =>
        event.date >= startDate && event.date <= endDate &&
        (!query || normalText([event.title, event.description || "", event.venue || ""].join(" ")).includes(normalText(query))) &&
        (!genre || matchesGenre(event, genre)) &&
        (locationKey === "anywhere" || matchesLocation(event, location))
      );
    return {
      dataset, events,
      rawCount: rows.length,
      totalAvailable: Number(payload?.total_count || rows.length),
      hasMore: offset + rows.length < Number(payload?.total_count || rows.length)
    };
  }));
  const events: GigmateEvent[] = [];
  const datasetDiagnostics: any[] = [];
  let totalAvailable = 0;
  let hasMore = false;
  for (let index = 0; index < results.length; index++) {
    const result = results[index];
    if (result.status === "fulfilled") {
      events.push(...result.value.events);
      totalAvailable += result.value.totalAvailable;
      hasMore ||= result.value.hasMore;
      datasetDiagnostics.push({
        dataset: result.value.dataset,
        rawCount: result.value.rawCount,
        matchedCount: result.value.events.length,
        totalAvailable: result.value.totalAvailable,
        hasMore: result.value.hasMore
      });
    } else {
      datasetDiagnostics.push({ dataset: datasets[index], error: String(result.reason || "Feed unavailable") });
    }
  }
  diagnostic.rawCount = datasetDiagnostics.reduce((n, row) => n + Number(row.rawCount || 0), 0);
  diagnostic.matchedCount = events.length;
  diagnostic.totalAvailable = totalAvailable;
  diagnostic.page = page;
  diagnostic.hasMore = hasMore;
  diagnostic.datasets = datasetDiagnostics;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "12 hours shared across Gigmate visitors; Council dataset refreshed daily";
  diagnostic.licence = "Creative Commons Attribution 4.0 (CC BY 4.0)";
  diagnostic.attribution = "Brisbane City Council";
  return dedupeGigmateEvents(events);
}

function normaliseHelsinkiEvent(item: any): GigmateEvent | null {
  const name = item?.name && typeof item.name === "object"
    ? (item.name.en || item.name.fi || item.name.sv || "")
    : String(item?.name || "");
  const descriptionValue = item?.description && typeof item.description === "object"
    ? (item.description.en || item.description.fi || item.description.sv || "")
    : String(item?.description || "");
  const description = String(descriptionValue || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const title = String(name || "").trim();
  const date = dateOnly(item?.start_time || item?.start);
  if (!title || !date) return null;
  const musicTerms = /\b(music|concert|gig|band|live|jazz|rock|pop|symphony|orchestra|opera|metal|punk|blues|rap|hip hop|dj|festival|keikka|konsertti|musiikki|orkesteri|bändi|festivaali|laulaja|kuoro|klassinen)\b/;
  if (!musicTerms.test(normalText([title, description].join(" ")))) return null;
  const place = item?.location || {};
  const city = place?.address_locality?.en || place?.address_locality?.fi ||
    place?.divisions?.find((division: any) => division?.type === "muni")?.name?.en ||
    place?.divisions?.find((division: any) => division?.type === "muni")?.name?.fi || "Helsinki";
  const venue = place?.name?.en || place?.name?.fi || "";
  const infoUrl = item?.info_url?.en || item?.info_url?.fi ||
    item?.offers?.[0]?.info_url?.en || item?.offers?.[0]?.info_url?.fi ||
    item?.external_links?.[0]?.link || item?.["@id"] || "";
  const offer = Array.isArray(item?.offers) ? item.offers.find((row: any) => row?.is_free || row?.price?.en || row?.price?.fi) : null;
  const price = offer?.is_free ? "Free" : (offer?.price?.en || offer?.price?.fi || "");
  return {
    id: "helsinkievents-" + String(item?.id || [title, date, city].join("-")),
    source: "helsinkievents",
    title,
    genre: "Live music",
    venue: String(venue || "") || undefined,
    city: String(city || "Helsinki"),
    region: "Uusimaa",
    country: "Finland",
    date,
    time: String(item?.start_time || "").includes("T") ? String(item.start_time).slice(11, 16) : undefined,
    price: String(price || "") || undefined,
    url: String(infoUrl || "") || undefined,
    sourceUrl: String(item?.["@id"] || infoUrl || "") || undefined,
    description: description || undefined,
    image: undefined
  };
}

async function searchHelsinkiLinkedEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, page: number, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "Helsinki Linked Events open music API";
  const locationKey = normalText(location);
  if (locationKey !== "anywhere" && !/\b(helsinki|espoo|vantaa|finland|uusimaa)\b/.test(locationKey)) {
    diagnostic.matchedCount = 0;
    diagnostic.skipped = "Helsinki Linked Events currently covers Helsinki metropolitan-area listings.";
    return [];
  }
  const pageSize = 100;
  const cacheKey = ["helsinki-linked-events-v1", startDate, endDate, page].join(":");
  const payload = await fetchSharedPayload(cacheKey, async () => {
    const url = new URL("https://api.hel.fi/linkedevents/v1/event/");
    url.searchParams.set("start", startDate);
    url.searchParams.set("end", endDate);
    url.searchParams.set("keyword", "yso:p1808");
    url.searchParams.set("page_size", String(pageSize));
    url.searchParams.set("page", String(page));
    url.searchParams.set("format", "json");
    url.searchParams.set("include", "location");
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (Helsinki Linked Events open data)" },
      signal: AbortSignal.timeout(18000)
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error("Helsinki Linked Events HTTP " + response.status + ": " + detail.slice(0, 250));
    }
    return await response.json();
  }, "Helsinki Linked Events music events", 6 * 60 * 60 * 1000);
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const results = rows.map(normaliseHelsinkiEvent)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event)
    .filter((event: GigmateEvent) =>
      event.date >= startDate && event.date <= endDate &&
      (!query || normalText([event.title, event.artist || "", event.description || ""].join(" ")).includes(normalText(query))) &&
      (!genre || matchesGenre(event, genre)) &&
      (locationKey === "anywhere" || matchesLocation(event, location))
    );
  diagnostic.rawCount = rows.length;
  diagnostic.matchedCount = results.length;
  diagnostic.totalAvailable = (query || genre) ? undefined : Number(payload?.meta?.count || rows.length);
  diagnostic.page = page;
  diagnostic.pageSize = pageSize;
  diagnostic.hasMore = Boolean(payload?.meta?.next);
  diagnostic.cached = true;
  diagnostic.cacheWindow = "6 hours shared across Gigmate visitors";
  diagnostic.licence = "Creative Commons Attribution 4.0 (CC BY 4.0), excluding images with narrower image-only licences";
  diagnostic.attribution = "Helsinki Linked Events / City of Helsinki";
  diagnostic.limits = "Helsinki metropolitan-area public event data; music keyword yso:p1808; image files are not copied.";
  return results;
}


function xmlTextValue(block: string, name: string): string {
  const match = block.match(new RegExp("<" + name + "\\b[^>]*>([\\s\\S]*?)</" + name + ">", "i"));
  return String(match?.[1] || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/\s+/g, " ").trim();
}

function xmlAttributeValue(attributes: string, name: string): string {
  return attributes.match(new RegExp("\\b" + name + "=[\\\"']([^\\\"']+)[\\\"']", "i"))?.[1] || "";
}

function parseCompactHongKongDate(value: string): string {
  return /^\d{8}$/.test(value)
    ? value.slice(0,4) + "-" + value.slice(4,6) + "-" + value.slice(6,8)
    : "";
}

async function searchHongKongLcsd(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "Hong Kong LCSD official cultural music programmes";
  const locationKey = normalText(location);
  if (locationKey !== "anywhere" && !/\b(hong kong|hongkong|hk|kowloon|new territories)\b/.test(locationKey)) {
    diagnostic.skipped = "Hong Kong LCSD feed only covers Hong Kong.";
    diagnostic.matchedCount = 0;
    return [];
  }

  const ttl = 12 * 60 * 60 * 1000;
  const [eventsXml, datesXml, venuesXml] = await Promise.all([
    fetchSharedPayload("hongkong-lcsd-events-v1", async () => {
      const response = await fetch("https://www.lcsd.gov.hk/datagovhk/event/events.xml", {
        headers: { "Accept": "application/xml,text/xml,*/*", "User-Agent": "Gigmate/1.0 (DATA.GOV.HK open-data event discovery)" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Hong Kong LCSD events.xml HTTP " + response.status);
      return await response.text();
    }, "Hong Kong LCSD cultural programmes", ttl),
    fetchSharedPayload("hongkong-lcsd-dates-v1", async () => {
      const response = await fetch("https://www.lcsd.gov.hk/datagovhk/event/eventDates.xml", {
        headers: { "Accept": "application/xml,text/xml,*/*", "User-Agent": "Gigmate/1.0 (DATA.GOV.HK open-data event discovery)" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Hong Kong LCSD eventDates.xml HTTP " + response.status);
      return await response.text();
    }, "Hong Kong LCSD programme dates", ttl),
    fetchSharedPayload("hongkong-lcsd-venues-v1", async () => {
      const response = await fetch("https://www.lcsd.gov.hk/datagovhk/event/venues.xml", {
        headers: { "Accept": "application/xml,text/xml,*/*", "User-Agent": "Gigmate/1.0 (DATA.GOV.HK open-data event discovery)" },
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error("Hong Kong LCSD venues.xml HTTP " + response.status);
      return await response.text();
    }, "Hong Kong LCSD programme venues", ttl)
  ]);

  const dateRows = [...String(datesXml).matchAll(/<event\b([^>]*)>([\s\S]*?)<\/event>/gi)];
  const dateMap = new Map<string, string[]>();
  for (const row of dateRows) {
    const id = xmlAttributeValue(row[1], "id");
    if (!id) continue;
    const dates = [...row[2].matchAll(/<indate>\s*<!\[CDATA\[(\d{8})\]\]>\s*<\/indate>/gi)]
      .map(match => parseCompactHongKongDate(match[1]))
      .filter(Boolean);
    dateMap.set(id, dates);
  }

  const venueMap = new Map<string, string>();
  for (const row of String(venuesXml).matchAll(/<venue\b([^>]*)>([\s\S]*?)<\/venue>/gi)) {
    const id = xmlAttributeValue(row[1], "id");
    if (id) venueMap.set(id, xmlTextValue(row[2], "venuee") || xmlTextValue(row[2], "venuec"));
  }

  const rows = [...String(eventsXml).matchAll(/<event\b([^>]*)>([\s\S]*?)<\/event>/gi)];
  const events: GigmateEvent[] = [];
  let musicProgrammes = 0;
  for (const row of rows) {
    const rawId = xmlAttributeValue(row[1], "id");
    const block = row[2];
    const categoryCode = xmlTextValue(block, "cat2").toLowerCase();
    if (!rawId || !["inc4sc1", "inc4sc9"].includes(categoryCode)) continue;
    musicProgrammes++;
    const title = xmlTextValue(block, "titlee") || xmlTextValue(block, "titlec");
    if (!title) continue;
    const venueId = xmlTextValue(block, "venueid");
    const venue = venueMap.get(venueId) || "";
    const timeText = xmlTextValue(block, "progtimee") || xmlTextValue(block, "progtimec");
    const programmeDates = (dateMap.get(rawId) || [])
      .filter(date => date >= startDate && date <= endDate)
      .slice(0, 30);
    for (const date of programmeDates) {
      const event: GigmateEvent = {
        id: "hongkonglcsd-" + rawId + "-" + date,
        source: "hongkonglcsd",
        title,
        genre: categoryCode === "inc4sc9" ? "Pop concerts" : "Music",
        venue: venue || undefined,
        city: "Hong Kong",
        region: "Hong Kong",
        country: "Hong Kong",
        date,
        time: timeText || undefined,
        url: "https://www.lcsd.gov.hk/en/cultural/programmes/index.html",
        sourceUrl: "https://www.lcsd.gov.hk/datagovhk/event/events.xml",
        image: undefined
      };
      const haystack = normalText([event.title,event.venue || ""].join(" "));
      if (query && !haystack.includes(normalText(query))) continue;
      if (genre && !matchesGenre(event, genre)) continue;
      events.push(event);
    }
  }


  // URBTIX publishes a separate daily XML batch of events on sale. It
  // includes individual performance dates, venue details and official links.
  let urbtixRawCount = 0;
  let urbtixMusicCount = 0;
  let urbtixPerformanceCount = 0;
  const publishDates = [0, 1, 2].map(back =>
    addDays(new Date().toISOString().slice(0, 10), -back).replace(/-/g, "")
  );
  for (const publishDate of publishDates) {
    try {
      const batchXml = await fetchSharedPayload(
        "hongkong-urbtix-v1:" + publishDate,
        async () => {
          const url = "https://fs-open-1304240968.cos.ap-hongkong.myqcloud.com/prod/gprd/URBTIX_eventBatch_" + publishDate + ".xml";
          const response = await fetch(url, {
            headers: { "Accept": "application/xml,text/xml,*/*", "User-Agent": "Gigmate/1.0 (DATA.GOV.HK URBTIX open event feed)" },
            signal: AbortSignal.timeout(18000)
          });
          if (!response.ok) throw new Error("URBTIX HTTP " + response.status + " for " + publishDate);
          return await response.text();
        },
        "Hong Kong URBTIX daily on-sale music events",
        ttl
      );
      const eventRows = [...String(batchXml).matchAll(/<EVENT\b[^>]*>([\s\S]*?)<\/EVENT>/gi)];
      if (!eventRows.length) continue;
      urbtixRawCount = eventRows.length;
      for (const row of eventRows) {
        const block = row[1];
        const mainCategory = xmlTextValue(block, "MAIN_CAT").toLowerCase();
        if (!mainCategory.includes("music")) continue;
        urbtixMusicCount++;
        const eventCode = xmlTextValue(block, "EVENT_CODE") || xmlTextValue(block, "EVENT_EG");
        const eventTitle = xmlTextValue(block, "EVENT_EG") || xmlTextValue(block, "EVENT_TC");
        const venue = xmlTextValue(block, "VENUE_EG") || xmlTextValue(block, "VENUE_TC");
        const region = xmlTextValue(block, "REGION_EG") || xmlTextValue(block, "REGION_TC");
        const eventUrl = xmlTextValue(block, "REFERENCE_LINK");
        const subCategory = xmlTextValue(block, "SUB_CAT");
        const performances = [...block.matchAll(/<PERFORMANCE\b[^>]*>([\s\S]*?)<\/PERFORMANCE>/gi)];
        for (const performanceRow of performances) {
          const performance = performanceRow[1];
          const startsAt = xmlTextValue(performance, "PERFORMANCE_DATETIME");
          const eventDate = dateOnly(startsAt);
          if (!eventDate || eventDate < startDate || eventDate > endDate) continue;
          const title = xmlTextValue(performance, "TITLE_EG") ||
            xmlTextValue(performance, "TITLE_TC") || eventTitle;
          const performanceUrl = xmlTextValue(performance, "REFERENCE_LINK") || eventUrl;
          const performanceRef = xmlTextValue(performance, "REF_NO");
          if (!title) continue;
          const urbtixEvent: GigmateEvent = {
            id: "hongkonglcsd-urbtix-" + String(eventCode || eventTitle).replace(/\s+/g, "-") +
              "-" + String(performanceRef || eventDate) + "-" + eventDate,
            source: "hongkonglcsd",
            title,
            genre: subCategory || "Music",
            venue: venue || undefined,
            city: "Hong Kong",
            region: region || "Hong Kong",
            country: "Hong Kong",
            date: eventDate,
            time: startsAt.includes(" ") ? startsAt.slice(11, 16) : undefined,
            url: performanceUrl || eventUrl || "https://www.urbtix.hk/",
            sourceUrl: "https://data.gov.hk/en-data/dataset/hk-lcsd-event-urbtix-event",
            image: undefined
          };
          const urbtixHaystack = normalText([urbtixEvent.title, urbtixEvent.genre || "", urbtixEvent.venue || ""].join(" "));
          if (query && !urbtixHaystack.includes(normalText(query))) continue;
          if (genre && !matchesGenre(urbtixEvent, genre)) continue;
          urbtixPerformanceCount++;
          events.push(urbtixEvent);
        }
      }
      break;
    } catch (error) {
      diagnostic.urbtixError = String(error || "URBTIX feed unavailable").slice(0, 500);
    }
  }
  const result = dedupeGigmateEvents(events);
  diagnostic.rawCount = rows.length + urbtixRawCount;
  diagnostic.musicProgrammes = musicProgrammes;
  diagnostic.urbtixRawCount = urbtixRawCount;
  diagnostic.urbtixMusicCount = urbtixMusicCount;
  diagnostic.urbtixPerformanceCount = urbtixPerformanceCount;
  diagnostic.urbtixLicence = "DATA.GOV.HK open-data reuse; no resale of source data";
  diagnostic.dateRecords = dateRows.length;
  diagnostic.matchedCount = result.length;
  diagnostic.totalAvailable = result.length;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "12 hours shared across Gigmate visitors; DATA.GOV.HK source is updated daily";
  diagnostic.licence = "DATA.GOV.HK open-data reuse, excluding resale of the source data";
  diagnostic.attribution = "Leisure and Cultural Services Department, Hong Kong SAR Government / DATA.GOV.HK";
  diagnostic.categories = ["Music (INC4SC1)", "Pop Concerts (INC4SC9)"];
  return result;
}

async function searchMalro(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "MALRO open cultural event database";
  const pieces = String(location || "").split(",").map(value => value.trim()).filter(Boolean);
  const first = pieces[0] || "";
  const country = pieces.length > 1 ? pieces[pieces.length - 1] : "";
  const escapeSql = (value: string) => value.replace(/'/g, "''").replace(/[%_]/g, "");
  const cityFilter = first && normalText(location) !== "anywhere"
    ? " AND lower(coalesce(events.city,'')) LIKE '%" + escapeSql(normalText(first)) + "%'"
    : "";
  // MALRO stores ISO-3166 alpha-2 country codes, not country names.
  const countryCodes: Record<string, string> = {
    australia: "au", au: "au", "united states": "us", usa: "us", us: "us",
    "united kingdom": "gb", uk: "gb", gb: "gb", "great britain": "gb",
    "new zealand": "nz", nz: "nz", canada: "ca", ca: "ca",
    france: "fr", fr: "fr", germany: "de", de: "de", ireland: "ie", ie: "ie",
    spain: "es", es: "es", italy: "it", it: "it", netherlands: "nl", nl: "nl",
    belgium: "be", be: "be", switzerland: "ch", ch: "ch", finland: "fi", fi: "fi",
    sweden: "se", se: "se", norway: "no", no: "no", denmark: "dk", dk: "dk",
    japan: "jp", jp: "jp", singapore: "sg", sg: "sg", "hong kong": "hk", hk: "hk",
    brazil: "br", br: "br", mexico: "mx", mx: "mx", "south africa": "za", za: "za",
    poland: "pl", pl: "pl", czechia: "cz", cz: "cz", hungary: "hu", hu: "hu",
    greece: "gr", gr: "gr", turkey: "tr", tr: "tr", "south korea": "kr", kr: "kr",
    thailand: "th", th: "th", malaysia: "my", my: "my", india: "in", in: "in",
    indonesia: "id", id: "id", philippines: "ph", ph: "ph", taiwan: "tw", tw: "tw",
    argentina: "ar", ar: "ar", chile: "cl", cl: "cl", colombia: "co", co: "co",
    kenya: "ke", ke: "ke", egypt: "eg", eg: "eg"
  };
  const countryKey = normalText(country);
  // Only filter by country when the final location token is a recognised
  // country name/code. Values such as "MA" and "CA" in "Boston, MA" or
  // "San Francisco, CA" are US state abbreviations, not countries.
  const countryCode = countryCodes[countryKey] || "";
  const countryFilter = countryCode
    ? " AND lower(coalesce(events.country,'')) LIKE '%" + escapeSql(countryCode) + "%'"
    : "";
  const artistFilter = query
    ? " AND (lower(coalesce(events.description,'')) LIKE '%" + escapeSql(normalText(query)) +
      "%' OR lower(coalesce(events.featuring,'')) LIKE '%" + escapeSql(normalText(query)) + "%')"
    : "";
  const cacheKey = ["malro-v1", normalText(first), normalText(country), normalText(query), normalText(genre), startDate, endDate].join(":");
  const payload = await fetchSharedPayload(cacheKey, async () => {
    // MALRO stores calendar occurrences as JSON text on events.calendar.
    // Filter by current/next year and the verified event columns; the JSON
    // calendar is parsed into its next occurrence after the response arrives.
    const currentYear = new Date().getUTCFullYear();
    const nextYear = currentYear + 1;
    const sql = "SELECT * FROM events WHERE status='published' " +
      "AND (calendar LIKE '%" + currentYear + "-%' " +
      "OR calendar LIKE '%" + nextYear + "-%') " +
      "AND (" +
      "lower(coalesce(type,'')) LIKE '%concert%' OR " +
      "lower(coalesce(type,'')) LIKE '%opera%' OR " +
      "lower(coalesce(type,'')) LIKE '%orchestra%' OR " +
      "lower(coalesce(type,'')) LIKE '%festival%' OR " +
      "lower(coalesce(type,'')) LIKE '%hard_rock%' OR " +
      "lower(coalesce(type,'')) LIKE '%rock%' OR " +
      "lower(coalesce(type,'')) LIKE '%metal%' OR " +
      "lower(coalesce(type,'')) LIKE '%punk%' OR " +
      "lower(coalesce(type,'')) LIKE '%blues%' OR " +
      "lower(coalesce(type,'')) LIKE '%jazz%' OR " +
      "lower(coalesce(type,'')) LIKE '%folk%' OR " +
      "lower(coalesce(type,'')) LIKE '%rap%' OR " +
      "lower(coalesce(type,'')) LIKE '%hip_hop%' OR " +
      "lower(coalesce(type,'')) LIKE '%rnb%' OR " +
      "lower(coalesce(type,'')) LIKE '%reggae%' OR " +
      "lower(coalesce(type,'')) LIKE '%country%' OR " +
      "lower(coalesce(type,'')) LIKE '%soul%' OR " +
      "lower(coalesce(type,'')) LIKE '%funk%' OR " +
      "lower(coalesce(type,'')) LIKE '%pop%' OR " +
      "lower(coalesce(type,'')) LIKE '%electro%' OR " +
      "lower(coalesce(type,'')) LIKE '%world_music%' OR " +
      "lower(coalesce(type,'')) LIKE '%songs+varieties%' OR " +
      "lower(coalesce(type,'')) LIKE '%lyrical_singing%')" +
      cityFilter + countryFilter + artistFilter +
      " LIMIT 75";
    // MALRO routes SQL as a path parameter: /sql/<encoded SELECT>?format=json.
    // This matches controllers/GET.sql.ts, where the controller reads c.req.param("sql").
    // MALRO uses decodeURI() on its route URL. encodeURI() is required here:
    // encodeURIComponent() leaves reserved SQL punctuation escaped (%2C, %27,
    // %28, %29), so MALRO receives those escape sequences as literal SQL.
    const url = "https://malro.org/sql/" + encodeURI(sql) + "?format=json";
    const response = await fetch(url, {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (open cultural event discovery)" },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error("MALRO HTTP " + response.status + ": " + detail.slice(0, 250));
    }
    return await response.json();
  }, "MALRO open cultural events", 30 * 60 * 1000);
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
  const normalized: GigmateEvent[] = rows.map(normaliseMalroEvent)
    .filter((event: GigmateEvent | null): event is GigmateEvent => !!event);
  const results = normalized.filter((event: GigmateEvent) =>
    event.date >= startDate && event.date <= endDate &&
    (!query || normalText([event.title,event.artist,event.description].join(" ")).includes(normalText(query))) &&
    (!genre || matchesGenre(event, genre)) &&
    matchesLocation(event, location)
  );
  diagnostic.rawCount = rows.length;
  diagnostic.matchedCount = results.length;
  diagnostic.cached = true;
  diagnostic.cacheWindow = "30 minutes shared query cache";
  diagnostic.licence = "CC BY 4.0 except where an individual event says otherwise";
  diagnostic.attribution = "MALRO";
  return results;
}


function expandMalroEventOccurrences(
  item: any,
  startDate: string,
  endDate: string
): GigmateEvent[] {
  const base = normaliseMalroEvent(item);
  if (!base) return [];
  const calendarRows = parseMalroJson(item?.calendar);
  if (!Array.isArray(calendarRows) || calendarRows.length === 0) {
    return base.date >= startDate && base.date <= endDate ? [base] : [];
  }
  const eventId = String(item?.id || base.id.replace(/^malro-/, ""));
  const occurrences = calendarRows
    .map((occurrence: any) => {
      const start = String(occurrence?.start || "");
      const date = dateOnly(start);
      return { start, date };
    })
    .filter((occurrence: { start: string; date: string }) =>
      !!occurrence.date && occurrence.date >= startDate && occurrence.date <= endDate
    )
    .sort((a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start))
    .slice(0, 52);
  return occurrences.map((occurrence: { start: string; date: string }, index: number) => ({
    ...base,
    // Preserve the original city-import ID for the first occurrence so the
    // global mirror enriches the existing record instead of duplicating it.
    id: index === 0
      ? "malro-" + eventId
      : "malro-" + eventId + "-" + occurrence.start.replace(/[^0-9]/g, ""),
    date: occurrence.date,
    time: occurrence.start.includes("T") ? occurrence.start.slice(11, 16) : base.time,
    updatedAt: String(item?.updated_at || "") || undefined
  }));
}

async function syncMalroGlobalCataloguePage(
  startDate: string,
  endDate: string
): Promise<Record<string, unknown>> {
  const credentials = sharedCacheCredentials();
  if (!credentials) throw new Error("Supabase service credentials are unavailable for MALRO bulk sync.");
  const stateUrl = credentials.url +
    "/rest/v1/gigmate_event_sync_state?provider=eq.malro-bulk&select=provider,next_cursor,initial_sync_complete,last_success_at,initial_checkpoint_at,records_upserted";
  const stateResponse = await fetch(stateUrl, {
    headers: { "apikey": credentials.key, "Authorization": "Bearer " + credentials.key, "Accept": "application/json" },
    signal: AbortSignal.timeout(10000)
  });
  if (!stateResponse.ok) throw new Error("Could not read MALRO bulk-sync cursor: HTTP " + stateResponse.status);
  const stateRows = await stateResponse.json();
  const state = Array.isArray(stateRows) ? stateRows[0] : null;
  if (!state) throw new Error("MALRO bulk-sync state row has not been installed.");

  const now = new Date();
  const lastSuccess = state.last_success_at ? Date.parse(state.last_success_at) : 0;
  if (state.initial_sync_complete && Number.isFinite(lastSuccess) &&
      now.getTime() - lastSuccess < 23 * 60 * 60 * 1000) {
    return {
      ok: true, skipped: true,
      reason: "The latest complete MALRO snapshot is less than 23 hours old.",
      recordsUpserted: Number(state.records_upserted || 0),
      lastSuccessAt: state.last_success_at
    };
  }

  const startingNewSnapshot = state.initial_sync_complete === true || !state.initial_checkpoint_at;
  const checkpoint = startingNewSnapshot ? now.toISOString() : String(state.initial_checkpoint_at);
  const lastId = startingNewSnapshot ? "" : String(state.next_cursor || "");
  const pageSize = 250;
  const currentYear = now.getUTCFullYear();
  const nextYear = currentYear + 1;
  const typeTerms = [
    "concert", "opera", "orchestra", "festival", "hard_rock", "rock",
    "metal", "punk", "blues", "jazz", "folk", "rap", "hip_hop", "rnb",
    "reggae", "country", "soul", "funk", "pop", "electro", "world_music",
    "songs+varieties", "lyrical_singing"
  ];
  const escapeSql = (value: string) => value.replace(/'/g, "''");
  const musicPredicate = typeTerms
    .map(term => "lower(coalesce(type,'')) LIKE '%" + escapeSql(term) + "%'")
    .join(" OR ");
  const cursorPredicate = lastId ? " AND id > '" + escapeSql(lastId) + "'" : "";
  const sql = "SELECT * FROM events WHERE status='published' " +
    "AND (calendar LIKE '%" + currentYear + "-%' OR calendar LIKE '%" + nextYear + "-%') " +
    "AND (" + musicPredicate + ")" + cursorPredicate +
    " ORDER BY id LIMIT " + pageSize;
  const url = "https://malro.org/sql/" + encodeURI(sql) + "?format=json";
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (MALRO paginated open-data mirror)" },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error("MALRO global page HTTP " + response.status + ": " + detail.slice(0, 500));
  }
  const payload = await response.json();
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : null;
  if (!rows) throw new Error("MALRO global page did not return an event array.");

  const expanded = dedupeGigmateEvents(rows.flatMap((item: any) =>
    expandMalroEventOccurrences(item, startDate, endDate)
  ));
  const saved = await persistGigmateCatalogueEvents(expanded);
  if (expanded.length && saved !== expanded.length) {
    throw new Error("MALRO page was only partly saved (" + saved + "/" + expanded.length + "). The cursor was not advanced.");
  }

  const isComplete = rows.length < pageSize;
  const nextCursor = isComplete ? "" : String(rows[rows.length - 1]?.id || "");
  if (!isComplete && !nextCursor) {
    throw new Error("MALRO returned a full page without a stable event ID; cursor was not advanced.");
  }
  const accumulated = (startingNewSnapshot ? 0 : Number(state.records_upserted || 0)) + saved;
  let staleEventsDeactivated = 0;
  const statePatch: Record<string, unknown> = {
    provider: "malro-bulk",
    sync_mode: "initial",
    next_cursor: nextCursor,
    initial_sync_complete: isComplete,
    initial_checkpoint_at: isComplete ? null : checkpoint,
    last_page_at: now.toISOString(),
    records_upserted: accumulated,
    sync_lock_until: null,
    last_error: null,
    updated_at: now.toISOString()
  };
  if (isComplete) {
    const staleUrl = new URL(credentials.url + "/rest/v1/gigmate_event_catalogue");
    staleUrl.searchParams.set("provider", "eq.malro");
    staleUrl.searchParams.set("status", "eq.active");
    staleUrl.searchParams.set("last_seen_at", "lt." + checkpoint);
    const staleResponse = await fetch(staleUrl, {
      method: "PATCH",
      headers: {
        "apikey": credentials.key, "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json", "Prefer": "return=representation"
      },
      body: JSON.stringify({ status: "inactive", updated_at: now.toISOString() }),
      signal: AbortSignal.timeout(15000)
    });
    if (!staleResponse.ok) {
      const detail = await staleResponse.text();
      throw new Error("MALRO stale-event cleanup failed: HTTP " + staleResponse.status + " " + detail.slice(0, 250));
    }
    const staleRows = await staleResponse.json().catch(() => []);
    statePatch.last_success_at = now.toISOString();
    statePatch.last_pruned_on = now.toISOString().slice(0, 10);
    statePatch.initial_checkpoint_at = null;
    staleEventsDeactivated = Array.isArray(staleRows) ? staleRows.length : 0;
  }

  const patchResponse = await fetch(
    credentials.url + "/rest/v1/gigmate_event_sync_state?provider=eq.malro-bulk",
    {
      method: "PATCH",
      headers: {
        "apikey": credentials.key, "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json", "Prefer": "return=minimal"
      },
      body: JSON.stringify(statePatch),
      signal: AbortSignal.timeout(10000)
    }
  );
  if (!patchResponse.ok) {
    const detail = await patchResponse.text();
    throw new Error("Could not save MALRO bulk-sync cursor: HTTP " + patchResponse.status + " " + detail.slice(0, 300));
  }

  return {
    ok: true,
    provider: "MALRO",
    lastId: lastId || null,
    sourceRows: rows.length,
    upcomingGigOccurrences: expanded.length,
    recordsSaved: saved,
    recordsUpsertedInSnapshot: accumulated,
    nextCursor: nextCursor || null,
    snapshotComplete: isComplete,
    staleEventsDeactivated,
    pageSize,
    requestRate: "one paginated MALRO request per scheduled minute"
  };
}

function normaliseNextktEvent(item: any, artistName = ""): GigmateEvent | null {
  const rawDate = String(item?.startsAt || item?.startAt || item?.startDate || item?.date || "");
  const date = dateOnly(rawDate);
  const title = String(item?.name || item?.title || "").trim();
  if (!date || !title || /cancelled|canceled/i.test(String(item?.status || ""))) return null;
  const artists = Array.isArray(item?.artists) ? item.artists : [];
  const listedArtists = artists.map((value: any) => value?.artistName || value?.name || "").filter(Boolean).join(", ");
  const venue = String(item?.venueName || item?.venue?.name || "");
  const city = String(item?.venueCity || item?.venue?.city || "");
  const country = String(item?.countryName || item?.country || item?.organization?.country || "");
  const slug = String(item?.slug || item?.id || [title, date, city].join("-"));
  return {
    id: "nextkt-" + slug,
    source: "nextkt",
    title,
    artist: artistName || listedArtists || undefined,
    genre: String(item?.genre || item?.categoryName || item?.category?.name || "") || undefined,
    venue: venue || undefined,
    city: city || undefined,
    region: String(item?.region || item?.state || "") || undefined,
    country: country || undefined,
    date,
    time: rawDate.includes("T") ? rawDate.slice(11, 16) : undefined,
    url: String(item?.externalLink || item?.eventUrl || item?.event_url || "") || undefined,
    description: String(item?.description || item?.tagline || "") || undefined,
    image: String(item?.posterImageUrl || item?.boxImageUrl || item?.featureImageUrl || "") || undefined
  };
}

async function searchNextktEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, page: number, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  const term = normalText(query).replace(/\s+/g, " ").trim();
  const pageSize = 200;
  const matchingArtists = new Map<string, string>();
  const matchingEvents: GigmateEvent[] = [];
  let artistPagesRead = 0;
  let eventPagesRead = 0;
  const errors: string[] = [];

  if (term) {
    // Resolve artist IDs first because the marketplace event list only matches q against event names.
    for (let artistPage = 1; artistPage <= 30; artistPage++) {
      try {
        const cacheKey = "nextkt:artists:directory:page:" + artistPage;
        const payload = await fetchSharedPayload(cacheKey, async () => {
          const url = new URL("https://api-partners.nextkt.com/storefront/artists");
          url.searchParams.set("limit", String(pageSize));
          url.searchParams.set("page", String(artistPage));
          const response = await fetch(url, {
            headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (public artist directory)" },
            signal: AbortSignal.timeout(20000)
          });
          if (!response.ok) throw new Error("Nextkt artist directory HTTP " + response.status);
          return await response.json();
        }, "Nextkt public artist directory", 24 * 60 * 60 * 1000);
        const artists = Array.isArray(payload?.artists) ? payload.artists : [];
        artistPagesRead++;
        for (const artist of artists) {
          const name = String(artist?.name || "").trim();
          const id = String(artist?.id || "").trim();
          const normalName = normalText(name);
          if (id && name && (normalName === term || normalName.includes(term) || term.includes(normalName))) {
            matchingArtists.set(id, name);
          }
        }
        if (artists.length < pageSize) break;
      } catch (error) {
        errors.push("Artist directory: " + String(error).slice(0, 200));
        break;
      }
    }
    for (const [artistId, artistName] of [...matchingArtists.entries()].slice(0, 10)) {
      for (let eventPage = 1; eventPage <= 10; eventPage++) {
        try {
          const cacheKey = "nextkt:artist-events:" + artistId + ":page:" + eventPage;
          const payload = await fetchSharedPayload(cacheKey, async () => {
            const url = new URL("https://api-partners.nextkt.com/storefront/artists/" + encodeURIComponent(artistId) + "/events");
            url.searchParams.set("limit", String(pageSize));
            url.searchParams.set("page", String(eventPage));
            const response = await fetch(url, {
              headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (public artist events)" },
              signal: AbortSignal.timeout(20000)
            });
            if (!response.ok) throw new Error("Nextkt artist events HTTP " + response.status);
            return await response.json();
          }, "Nextkt artist event pages", 12 * 60 * 60 * 1000);
          const rows = Array.isArray(payload?.events) ? payload.events : [];
          eventPagesRead++;
          for (const item of rows) {
            const event = normaliseNextktEvent(item, artistName);
            if (event) matchingEvents.push(event);
          }
          if (rows.length < pageSize) break;
        } catch (error) {
          errors.push(artistName + ": " + String(error).slice(0, 200));
          break;
        }
      }
    }
    // Event-name search catches public marketplace listings that are not linked to a directory artist.
    try {
      const cacheKey = "nextkt:marketplace:concert-query:" + term + ":page:" + page;
      const payload = await fetchSharedPayload(cacheKey, async () => {
        const url = new URL("https://api-partners.nextkt.com/storefront/events");
        url.searchParams.set("q", query);
        url.searchParams.set("category", "concerts");
        url.searchParams.set("from", startDate);
        url.searchParams.set("to", endDate);
        url.searchParams.set("limit", String(pageSize));
        url.searchParams.set("page", String(page));
        const response = await fetch(url, {
          headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (public concert discovery)" },
          signal: AbortSignal.timeout(20000)
        });
        if (!response.ok) throw new Error("Nextkt marketplace HTTP " + response.status);
        return await response.json();
      }, "Nextkt public concert marketplace", 12 * 60 * 60 * 1000);
      const rows = Array.isArray(payload?.events) ? payload.events : [];
      eventPagesRead++;
      for (const item of rows) {
        const event = normaliseNextktEvent(item);
        if (event) matchingEvents.push(event);
      }
    } catch (error) {
      errors.push("Marketplace event-name search: " + String(error).slice(0, 200));
    }
  } else {
    const cacheKey = "nextkt:marketplace:concerts:global:page:" + page;
    const payload = await fetchSharedPayload(cacheKey, async () => {
      const url = new URL("https://api-partners.nextkt.com/storefront/events");
      url.searchParams.set("category", "concerts");
      url.searchParams.set("from", startDate);
      url.searchParams.set("to", endDate);
      url.searchParams.set("limit", String(pageSize));
      url.searchParams.set("page", String(page));
      const response = await fetch(url, {
        headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (public concert discovery)" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Nextkt marketplace HTTP " + response.status);
      return await response.json();
    }, "Nextkt public concert marketplace", 12 * 60 * 60 * 1000);
    const rows = Array.isArray(payload?.events) ? payload.events : [];
    eventPagesRead++;
    for (const item of rows) {
      const event = normaliseNextktEvent(item);
      if (event) matchingEvents.push(event);
    }
  }

  const results = dedupeGigmateEvents(matchingEvents).filter(event =>
    event.date >= startDate && event.date <= endDate &&
    matchesLocation(event, location) &&
    (!genre || matchesGenre(event, genre))
  );
  diagnostic.name = "Nextkt public concert marketplace + artist directory";
  diagnostic.artistPagesRead = artistPagesRead;
  diagnostic.matchedArtists = [...matchingArtists.values()];
  diagnostic.eventPagesRead = eventPagesRead;
  diagnostic.matchedCount = results.length;
  diagnostic.cacheWindow = "Artist directory 24 hours; artist events 12 hours shared across cities";
  diagnostic.credentials = "Public GET; no API key";
  if (errors.length) diagnostic.errors = errors;
  return results;
}

const HEADLINER_FEED_SLUGS = new Set((
  "aberdeen adelaide albany albuquerque ames ann-arbor asheville athens-ga atlanta atlantic-city auckland augusta austin baltimore baton-rouge belfast bend birmingham birmingham-uk bloomington-il bloomington-in boise boston boulder branson brighton brisbane bristol buffalo calgary cardiff charleston charlotte charlottesville chattanooga chicago christchurch cincinnati cleveland coachella-valley colorado-springs columbia-mo columbia-sc columbus columbus-ga cork dallas-fort-worth dayton daytona-beach dc denver des-moines detroit dublin duluth edinburgh edmonton el-paso eugene evansville fairfield-county fort-collins fort-myers fort-wayne fresno gainesville galway glasgow grand-rapids grand-valley great-lakes-bay green-bay greensboro greenville-sc gulf-coast-ms halifax hamilton-on hampton-roads harrisburg hartford hattiesburg hobart honolulu houston hudson-valley hull huntington-wv huntsville indianapolis inland-empire jackson-ms jacksonville jonesboro kansas-city knoxville lancaster las-vegas leeds lehigh-valley leicester lexington limerick lincoln little-rock liverpool london-on london-uk los-angeles louisville madison manchester-nh manchester-uk melbourne memphis miami milwaukee minneapolis-st-paul missoula mobile moncton montreal myrtle-beach napa nashville new-haven new-orleans new-york newcastle niagara northwest-arkansas norwich nottingham oklahoma-city omaha orlando ottawa oxford pensacola perth philadelphia phoenix pioneer-valley pittsburgh portland portland-me providence quad-cities quebec-city raleigh-durham reading reno richmond rio-grande-valley rochester rockford sacramento salt-lake-city san-antonio san-diego san-francisco san-jose san-luis-obispo santa-cruz santa-fe savannah scranton seattle sheffield sioux-city south-bend southampton southeastern-ct spokane springfield-mo st-george st-louis sydney syracuse tampa-bay topeka toronto trenton tri-cities-tn tucson tulsa vancouver ventura-county wellington wichita wilmington-nc winnipeg worcester york youngstown"
).split(/\s+/));

const HEADLINER_ALIASES: Record<string, string> = {
  "dallas": "dallas-fort-worth",
  "dallas fort worth": "dallas-fort-worth",
  "minneapolis": "minneapolis-st-paul",
  "st paul": "minneapolis-st-paul",
  "raleigh": "raleigh-durham",
  "durham": "raleigh-durham",
  "tampa": "tampa-bay",
  "washington": "dc",
  "washington dc": "dc",
  "district of columbia": "dc",
  "london uk": "london-uk",
  "london united kingdom": "london-uk",
  "london on": "london-on",
  "london ontario": "london-on",
  "birmingham uk": "birmingham-uk",
  "birmingham united kingdom": "birmingham-uk",
  "manchester uk": "manchester-uk",
  "manchester united kingdom": "manchester-uk",
  "manchester nh": "manchester-nh",
  "portland me": "portland-me",
  "portland maine": "portland-me",
  "portland or": "portland",
  "columbia sc": "columbia-sc",
  "columbia mo": "columbia-mo",
  "columbus ga": "columbus-ga",
  "columbus oh": "columbus",
  "bloomington il": "bloomington-il",
  "bloomington in": "bloomington-in",
  "jackson": "jackson-ms",
  "springfield": "springfield-mo"
};

const HEADLINER_COUNTRY_SLUGS: Record<string, string[]> = {
  Australia: ["adelaide", "brisbane", "hobart", "melbourne", "perth", "sydney"],
  "New Zealand": ["auckland", "christchurch", "wellington"],
  Ireland: ["cork", "dublin", "galway", "limerick"],
  "United Kingdom": [
    "aberdeen", "belfast", "birmingham-uk", "brighton", "bristol", "cardiff",
    "edinburgh", "glasgow", "hull", "leeds", "leicester", "liverpool",
    "london-uk", "manchester-uk", "newcastle", "norwich", "nottingham",
    "oxford", "sheffield", "southampton", "york"
  ],
  Canada: [
    "calgary", "edmonton", "halifax", "hamilton-on", "london-on", "moncton",
    "montreal", "niagara", "ottawa", "quebec-city", "toronto", "vancouver", "winnipeg"
  ]
};

function resolveHeadlinerFeedSlug(location: string): string | null {
  const normalized = normalText(location).replace(/[,]+/g, " ").replace(/\s+/g, " ").trim();
  const aliases = HEADLINER_ALIASES[normalized];
  if (aliases && HEADLINER_FEED_SLUGS.has(aliases)) return aliases;
  const parts = normalized.split(" ");
  const stateQualified = HEADLINER_ALIASES[parts.slice(0, 3).join(" ")] ||
    HEADLINER_ALIASES[parts.slice(0, 2).join(" ")];
  if (stateQualified && HEADLINER_FEED_SLUGS.has(stateQualified)) return stateQualified;
  const cityCandidates = [
    parts[0],
    parts.slice(0, 2).join(" "),
    parts.slice(0, 3).join(" ")
  ];
  for (const candidate of cityCandidates) {
    const alias = HEADLINER_ALIASES[candidate];
    if (alias && HEADLINER_FEED_SLUGS.has(alias)) return alias;
    const slug = candidate.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (HEADLINER_FEED_SLUGS.has(slug)) return slug;
  }
  return null;
}

function headlinerCountry(slug: string): string {
  for (const [country, slugs] of Object.entries(HEADLINER_COUNTRY_SLUGS)) {
    if (slugs.includes(slug)) return country;
  }
  return "United States";
}

function normaliseHeadlinerEvent(item: any, slug: string, metroCity: string): GigmateEvent | null {
  const rawStart = String(item?.starts_on || item?.start || "");
  const date = dateOnly(rawStart);
  const title = clean(item?.title || item?.headline || "", 250);
  if (!date || !title || /cancelled|canceled|postponed/i.test(String(item?.status || ""))) return null;
  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const performers = Array.isArray(item?.performers)
    ? item.performers.map((person: any) => typeof person === "string" ? person : person?.name || "").filter(Boolean)
    : [];
  const artist = performers.filter((name: string) => normalText(name) !== normalText(title)).join(", ");
  const eventUrl = typeof item?.url === "string" ? item.url : "";
  if (!eventUrl.startsWith("https://headliner.guide/")) return null;
  const suburb = String(venue?.city || "").trim();
  const state = String(venue?.state || "").trim();
  const description = String(item?.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return {
    id: "headliner-" + String(item?.id || item?.slug || [title, date, venue?.id].join("-")),
    source: "headliner",
    sourceName: "Headliner.guide",
    sourceInfoUrl: "https://headliner.guide/feeds",
    title,
    artist: artist || undefined,
    genre: String(item?.genre || (Array.isArray(item?.types) ? item.types.join(", ") : "") || "") || undefined,
    venue: String(venue?.name || "") || undefined,
    city: metroCity,
    region: [suburb && normalText(suburb) !== normalText(metroCity) ? suburb : "", state].filter(Boolean).join(", ") || undefined,
    country: headlinerCountry(slug),
    date,
    time: String(item?.start_time || (rawStart.includes("T") ? rawStart.slice(11, 16) : "")) || undefined,
    price: String(item?.price_text || "") || undefined,
    url: eventUrl,
    description: description || undefined,
    // Feed terms require image-owner credit; omit images until that credit is displayed per item.
    image: undefined
  };
}

async function searchHeadlinerEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  const slug = resolveHeadlinerFeedSlug(location);
  diagnostic.name = "Headliner.guide venue music feeds";
  diagnostic.attribution = "Events provided by Headliner.guide";
  diagnostic.attributionUrl = "https://headliner.guide/feeds";
  diagnostic.credentials = "Public city JSON feeds; no API key";
  if (!slug) {
    diagnostic.matchedCount = 0;
    diagnostic.skipped = "This location does not resolve to a Headliner metro feed; anywhere searches use the shared catalogue.";
    return [];
  }
  const metroCity = clean(location.split(",")[0] || slug.replace(/-/g, " "), 100);
  // One rolling-year snapshot per city is shared across every user's date filter.
  const apiStart = new Date().toISOString().slice(0, 10);
  const apiEnd = addDays(apiStart, 366);
  const events: GigmateEvent[] = [];
  let totalAvailable = 0;
  let pagesFetched = 0;
  for (let page = 1; page <= 10; page++) {
    const cacheKey = ["headliner-v2", slug, apiStart, apiEnd, page].join(":");
    const payload = await fetchSharedPayload(cacheKey, async () => {
      const url = new URL("https://headliner.guide/api/feeds/v1/headliner-" + slug + "/events.json");
      url.searchParams.set("type", "Music");
      url.searchParams.set("from", apiStart);
      url.searchParams.set("to", apiEnd);
      url.searchParams.set("limit", "200");
      url.searchParams.set("page", String(page));
      const response = await fetch(url, {
        headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (global live music discovery)" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Headliner.guide " + slug + " HTTP " + response.status);
      return await response.json();
    }, "Headliner.guide " + slug + " music feed", 24 * 60 * 60 * 1000);
    const rows = Array.isArray(payload?.events) ? payload.events : [];
    totalAvailable = Math.max(totalAvailable, Number(payload?.total || 0));
    pagesFetched++;
    for (const item of rows) {
      const event = normaliseHeadlinerEvent(item, slug, metroCity);
      if (!event || event.date < startDate || event.date > endDate) continue;
      const haystack = normalText([event.title, event.artist, event.venue, event.description, event.genre].join(" "));
      if (query && !haystack.includes(normalText(query).trim())) continue;
      if (genre && !matchesGenre(event, genre)) continue;
      events.push(event);
    }
    if (!payload?.next || rows.length < 200) break;
  }
  diagnostic.rawCount = totalAvailable;
  diagnostic.matchedCount = dedupeGigmateEvents(events).length;
  diagnostic.totalAvailable = totalAvailable;
  diagnostic.pagesFetched = pagesFetched;
  diagnostic.cacheWindow = "24 hours shared across Gigmate visitors";
  diagnostic.attribution = "Events provided by Headliner.guide";
  diagnostic.attributionUrl = "https://headliner.guide/feeds";
  diagnostic.feedSlug = slug;
  diagnostic.hasMore = totalAvailable > pagesFetched * 200;
  return dedupeGigmateEvents(events);
}

function kdjDateParts(value: unknown): { date: string; time?: string } | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const monthNames: Record<string,string> = {
    jan:"01",feb:"02",mar:"03",apr:"04",may:"05",jun:"06",
    jul:"07",aug:"08",sep:"09",oct:"10",nov:"11",dec:"12"
  };
  const rfc = raw.match(/\b(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{2}):(\d{2})/);
  if (rfc && monthNames[rfc[2].toLowerCase()]) {
    return {
      date: rfc[3] + "-" + monthNames[rfc[2].toLowerCase()] + "-" + rfc[1].padStart(2,"0"),
      time: rfc[4] + ":" + rfc[5]
    };
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return { date: parsed.toISOString().slice(0,10), time: parsed.toISOString().slice(11,16) };
}

function kdjCityAndCountry(place: string, venue: string): { city?: string; country?: string } {
  const city = String(place || "").trim().replace(/\s+/g," ");
  const key = normalText(city || venue).trim();
  const tokyoDistricts = [
    "shibuya","shinjuku","roppongi","setagaya","ebisu","meguro",
    "minami aoyama","shin okubo","yoyogi","koenji","shimokitazawa",
    "kita","kanda","akihabara","asakusa","ikebukuro","harajuku"
  ];
  const mappings: Array<[RegExp,string,string]> = [
    [/\b(tokyo|shibuya|shinjuku|roppongi|setagaya|ebisu|meguro|minami.?aoyama|shin.?okubo|yoyogi|koenji|shimokitazawa|kanda|akihabara|asakusa|ikebukuro|harajuku)\b/i,"Tokyo","Japan"],
    [/\byokohama\b/i,"Yokohama","Japan"],[/\bosaka\b/i,"Osaka","Japan"],
    [/\bkyoto\b/i,"Kyoto","Japan"],[/\bnagoya\b/i,"Nagoya","Japan"],
    [/\bfukuoka\b/i,"Fukuoka","Japan"],[/\bsapporo\b/i,"Sapporo","Japan"],
    [/\bmelbourne\b/i,"Melbourne","Australia"],[/\bsydney\b|\bcanterbury statistical area\b|\brolling meadows\b/i,"Sydney","Australia"],
    [/\bbrisbane\b/i,"Brisbane","Australia"],[/\bperth\b/i,"Perth","Australia"],
    [/\badelaide\b/i,"Adelaide","Australia"],[/\bbyron bay\b/i,"Byron Bay","Australia"],
    [/\blondon\b/i,"London","United Kingdom"],[/\bglasgow\b/i,"Glasgow","United Kingdom"],
    [/\bmanchester\b/i,"Manchester","United Kingdom"],[/\bberlin\b/i,"Berlin","Germany"],
    [/\bmunich\b/i,"Munich","Germany"],[/\bparis\b/i,"Paris","France"],
    [/\bbarcelona\b/i,"Barcelona","Spain"],[/\bmadrid\b/i,"Madrid","Spain"],
    [/\bamsterdam\b/i,"Amsterdam","Netherlands"],[/\bathens\b/i,"Athens","Greece"],
    [/\bnew york\b/i,"New York","United States"],[/\blos angeles\b/i,"Los Angeles","United States"],
    [/\bchicago\b/i,"Chicago","United States"],[/\bsan francisco\b/i,"San Francisco","United States"],
    [/\btoronto\b/i,"Toronto","Canada"],[/\bmontreal\b/i,"Montreal","Canada"],
    [/\bportuguese|lisbon\b/i,"Lisbon","Portugal"],[/\bcopenhagen\b/i,"Copenhagen","Denmark"],
    [/\bprague\b/i,"Prague","Czechia"],[/\bsaint.?barth[eé]lemy\b/i,"Saint-Barthélemy","Saint Barthélemy"],
    [/\bzanzibar\b/i,"Zanzibar","Tanzania"],[/\bbangkok\b/i,"Bangkok","Thailand"],
    [/\bsingapore\b/i,"Singapore","Singapore"],[/\bhong kong\b/i,"Hong Kong","Hong Kong"]
  ];
  for (const [pattern, mappedCity, country] of mappings) {
    if (pattern.test(city) || pattern.test(venue)) return { city: mappedCity, country };
  }
  return city ? { city } : {};
}

function normaliseKdjEvent(item: any): GigmateEvent | null {
  if (!item || typeof item !== "object") return null;
  const title = clean(item.title || "",250);
  const timing = kdjDateParts(item.pubDate || item.date || "");
  const pageUrl = String(item.link || item.url || "");
  if (!title || !timing || !/^https:\/\/(www\.)?k-dj\.jp\//i.test(pageUrl)) return null;

  const description = clean(item.description || "",1800);
  const text = normalText(title + " " + description);
  const titleText = normalText(title);
  const musicSignal = /\b(concert|gig|live music|music|band|orchestra|opera|dj|deejay|techno|house music|trance|rave|club night|club music|festival|rock|metal|punk|jazz|blues|hip.?hop|k.?pop|j.?pop|edm|drum and bass|dnb|singer|songwriter|karaoke|record release|音楽|ライブ|コンサート|フェス)\b/.test(text);
  const nonMusicTitle = /\b(tarot|illumination|light up|walking tour|snowshoe|craft fair|art exhibition|museum tour|comedy show|stand.?up comedy|yoga class|food market|farmers market|conference|business seminar|workshop)\b/.test(titleText);
  if (!musicSignal || nonMusicTitle) return null;

  let artist = "";
  let venue = "";
  let city = "";
  let country = "";
  const eventByMatch = description.match(/event by\s*([\s\S]*?)\s+at\s+([\s\S]+?)(?:\s*\|\s*tickets?:|$)/i);
  if (eventByMatch) {
    const artistRaw = String(eventByMatch[1] || "").trim();
    if (artistRaw.startsWith("[")) {
      try {
        const parsed = JSON.parse(artistRaw);
        if (Array.isArray(parsed)) artist = parsed.map((v: any) => clean(v?.name || "",120)).filter(Boolean).join(", ");
      } catch (_) {}
    } else {
      artist = artistRaw.replace(/^\{|\}$/g,"").trim();
    }
    const parts = String(eventByMatch[2] || "").split(",").map(v=>v.trim()).filter(Boolean);
    venue = clean(parts[0] || "",180);
    const geo = kdjCityAndCountry(parts[1] || "",venue);
    city = geo.city || "";
    country = parts[2] || geo.country || "";
  } else {
    // Only parse explicit venue fields or a standalone "at:" / "at." location
    // line. A generic word such as "at" inside event prose is not a location.
    const venueMatch = description.match(/(?:^|\\n)\\s*(?:venue\\s*[:：]\\s*|at[.:]\\s*)([^|\\n]+)/im);
    if (venueMatch) {
      const parts = String(venueMatch[1] || "").split(",").map(v=>v.trim()).filter(Boolean);
      venue = clean(parts[0] || "",180);
      const geo = kdjCityAndCountry(parts[1] || "",venue + " " + description.slice(0,250));
      city = geo.city || "";
      country = parts[2] || geo.country || "";
    }
  }

  const ticketMatch = description.match(/tickets?:\s*(https?:\/\/[^\s<]+)/i);
  const ticketUrl = ticketMatch ? ticketMatch[1].replace(/[),.;]+$/g,"") : "";
  const genreTerms = [
    "metalcore","heavy metal","metal","punk","hardcore","rock","indie","alternative",
    "jazz","blues","hip hop","rap","r&b","soul","country","folk","reggae",
    "psytrance","trance","techno","house","electronic","edm","drum and bass",
    "k-pop","j-pop","pop","classical","orchestra","opera"
  ];
  const detectedGenres = genreTerms.filter(term => text.includes(normalText(term)));
  const idMatch = pageUrl.match(/\/events\/([^/?#]+)/i);
  const sourceId = idMatch ? idMatch[1] : pageUrl;
  return {
    id: "kdj-" + sourceId,
    source: "kdj",
    title,
    artist: artist || undefined,
    genre: detectedGenres.join(", ") || "Live music",
    venue: venue || undefined,
    city: city || undefined,
    country: country || undefined,
    date: timing.date,
    time: timing.time,
    url: ticketUrl || pageUrl,
    sourceUrl: pageUrl,
    sourceName: "K-DJ.jp",
    sourceInfoUrl: "https://k-dj.jp/API.md",
    attributionName: "K-DJ.jp",
    attributionUrl: "https://www.k-dj.jp/",
    description: description || undefined
  };
}

async function searchKdjEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "K-DJ worldwide live music and DJ event feed";
  diagnostic.cacheWindow = "12 hours shared across all Gigmate users";
  diagnostic.credentials = "Public JSON API; no key or account required";
  diagnostic.rateLimit = "60 requests per minute per IP; Gigmate makes one shared cached feed request per 12 hours";
  diagnostic.attribution = "K-DJ.jp — visible provider credit and original K-DJ event page retained";
  const payload = await fetchSharedPayload(
    "kdj:v1:global-events",
    async () => {
      const response = await fetch("https://www.k-dj.jp/api/events.php", {
        headers: { "Accept":"application/json", "User-Agent":"Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)" },
        signal: AbortSignal.timeout(25000)
      });
      if (!response.ok) throw new Error("K-DJ API HTTP " + response.status);
      const data = await response.json().catch(()=>({}));
      if (data?.success === false || !Array.isArray(data?.events)) throw new Error("K-DJ API returned an invalid event feed");
      return data;
    },
    "K-DJ global event API",
    12 * 60 * 60 * 1000
  );

  const rows = Array.isArray(payload?.events) ? payload.events : [];
  const candidates: GigmateEvent[] = [];
  for (const item of rows) {
    const event = normaliseKdjEvent(item);
    if (!event || event.date < startDate || event.date > endDate) continue;
    if (!matchesLocation(event,location)) continue;
    if (genre && !matchesGenre(event,genre)) continue;
    if (query && !normalText([event.title,event.artist,event.venue,event.city,event.country,event.description].join(" ")).includes(normalText(query))) continue;
    candidates.push(event);
  }
  const events = dedupeGigmateEvents(candidates);
  diagnostic.rawCount = rows.length;
  diagnostic.musicCandidates = rows.filter((item:any)=>!!normaliseKdjEvent(item)).length;
  diagnostic.matchedCount = events.length;
  diagnostic.feedDateRange = rows.length
    ? [rows.map((item:any)=>kdjDateParts(item.pubDate || item.date)?.date || "").filter(Boolean).sort()[0],
       rows.map((item:any)=>kdjDateParts(item.pubDate || item.date)?.date || "").filter(Boolean).sort().slice(-1)[0]]
    : [];
  diagnostic.hasMore = false;
  diagnostic.sharedCache = true;
  return events;
}

const JAZZ_LIVE_REGIONS: Record<string, {
  name: string;
  country: string;
  calendarUrl: string;
  docsUrl: string;
}> = {
  us: { name: "US", country: "United States", calendarUrl: "https://clubgre2jazz.com/us/calendar/", docsUrl: "https://clubgre2jazz.com/us/developers/" },
  ca: { name: "Canada", country: "Canada", calendarUrl: "https://clubgre2jazz.com/ca/calendar/", docsUrl: "https://clubgre2jazz.com/ca/developers/" },
  uk: { name: "UK", country: "United Kingdom", calendarUrl: "https://clubgre2jazz.com/uk/whats-on/", docsUrl: "https://clubgre2jazz.com/uk/developers/" },
  fr: { name: "France", country: "France", calendarUrl: "https://clubgre2jazz.com/fr/agenda/", docsUrl: "https://clubgre2jazz.com/fr/developers/" }
};

function normaliseJazzLiveEvent(item: any, regionCode: string, payload: any): GigmateEvent | null {
  const region = JAZZ_LIVE_REGIONS[regionCode];
  if (!region || !item || typeof item !== "object") return null;
  const title = clean(item.title || "", 250);
  const date = dateOnly(item.start);
  const eventUrl = String(item.event_url || "");
  if (!title || !date || !/^https:\/\/clubgre2jazz\.com\//i.test(eventUrl)) return null;

  // Use only CC BY fields. Photos, ticket URLs, prices and third-party descriptions are excluded.
  const style = clean(item.style || "", 120);
  const genre = style ? "Jazz, " + style : "Jazz";
  const rawStart = String(item.start || "");
  const timeMatch = rawStart.match(/T(\d{2}:\d{2})/);
  const attribution = payload?.attribution || {};
  const licence = payload?.license || {};

  return {
    id: "jazzlive-" + regionCode + "-" + clean(item.id || eventUrl, 200),
    source: "jazzlive",
    title,
    artist: clean(item.artist || "", 250) || undefined,
    genre,
    venue: clean(item.venue || "", 180) || undefined,
    city: clean(item.city || "", 120) || undefined,
    country: region.country,
    date,
    time: timeMatch ? timeMatch[1] : undefined,
    url: eventUrl,
    sourceUrl: eventUrl,
    sourceName: "Jazz Live " + region.name,
    sourceInfoUrl: region.docsUrl,
    attributionName: String(attribution.text || ("Data: Jazz Live " + region.name + " (clubgre2jazz.com)")),
    attributionUrl: String(attribution.url || region.calendarUrl),
    licenceName: "CC BY 4.0",
    licenceUrl: String(licence.url || "https://creativecommons.org/licenses/by/4.0/")
  };
}

async function searchJazzLiveEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, page: number, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "Jazz Live CC BY 4.0 regional music feeds";
  diagnostic.regions = ["US", "Canada", "UK", "France"];
  diagnostic.credentials = "Public JSON API; no API key";
  diagnostic.cacheWindow = "12 hours shared across all Gigmate users, one cache key per region";
  diagnostic.attribution = "Jazz Live regional calendar credit is retained on every event";
  diagnostic.licence = "CC BY 4.0; attribution required";
  diagnostic.dataPolicy = "Query-time read-through only. Gigmate uses event title, artist, venue, city, date, style and Jazz Live event page only. Photos, ticket URLs, prices and third-party descriptions are not copied.";

  const regionResults = await Promise.allSettled(
    Object.keys(JAZZ_LIVE_REGIONS).map(async regionCode => {
      const region = JAZZ_LIVE_REGIONS[regionCode];
      return await fetchSharedPayload(
        "jazzlive:v1:events:" + regionCode,
        async () => {
          const response = await fetch("https://clubgre2jazz.com/" + regionCode + "/api/v1/events.json", {
            headers: {
              "Accept": "application/json",
              "User-Agent": "Gigmate/1.0 (https://passitonapp-code.github.io/gigmate/)"
            },
            signal: AbortSignal.timeout(20000)
          });
          if (!response.ok) throw new Error("Jazz Live " + region.name + " HTTP " + response.status);
          const payload = await response.json();
          if (payload?.license?.id !== "CC-BY-4.0") {
            throw new Error("Jazz Live " + region.name + " did not return the documented CC-BY-4.0 event licence.");
          }
          if (!Array.isArray(payload?.events)) throw new Error("Jazz Live " + region.name + " returned no events array.");
          return payload;
        },
        "Jazz Live " + region.name + " CC BY 4.0 feed",
        12 * 60 * 60 * 1000
      );
    })
  );

  const events: GigmateEvent[] = [];
  const regionDiagnostics: Array<{region:string;raw:number;matched:number;error?:string}> = [];
  let errors = 0;
  regionResults.forEach((result, index) => {
    const regionCode = Object.keys(JAZZ_LIVE_REGIONS)[index];
    const region = JAZZ_LIVE_REGIONS[regionCode];
    if (result.status !== "fulfilled") {
      errors++;
      regionDiagnostics.push({ region: region.name, raw: 0, matched: 0, error: String(result.reason || "Source unavailable") });
      return;
    }
    const payload = result.value;
    const rows = Array.isArray(payload?.events) ? payload.events : [];
    let matched = 0;
    for (const item of rows) {
      const event = normaliseJazzLiveEvent(item, regionCode, payload);
      if (!event || event.date < startDate || event.date > endDate) continue;
      if (!matchesLocation(event, location)) continue;
      if (genre && !matchesGenre(event, genre)) continue;
      if (query && !normalText([event.title, event.artist, event.venue, event.city].join(" ")).includes(normalText(query))) continue;
      events.push(event);
      matched++;
    }
    regionDiagnostics.push({ region: region.name, raw: rows.length, matched });
  });

  const deduped = dedupeGigmateEvents(events).sort((a,b) =>
    a.date.localeCompare(b.date) || String(a.time || "").localeCompare(String(b.time || ""))
  );
  const start = Math.max(0, (Math.max(1,page) - 1) * 100);
  const paged = deduped.slice(start, start + 100);
  diagnostic.rawCount = regionDiagnostics.reduce((n,x)=>n+x.raw,0);
  diagnostic.matchedCount = deduped.length;
  diagnostic.totalAvailable = deduped.length;
  diagnostic.page = page;
  diagnostic.numberOfPages = Math.max(1, Math.ceil(deduped.length / 100));
  diagnostic.hasMore = start + 100 < deduped.length;
  diagnostic.feedErrors = errors;
  diagnostic.regionalFeeds = regionDiagnostics;
  diagnostic.sharedCache = true;
  if (errors) diagnostic.error = errors + " of 4 Jazz Live regional feeds could not be read; coverage may be incomplete.";
  return paged;
}

function normaliseGoabaseParty(item: any): GigmateEvent | null {
  if (!item || !item.id) return null;
  if (/cancelled|canceled|postponed/i.test(String(item.nameStatus || ""))) return null;
  if (item.nameStatus && !/scheduled|new|updated/i.test(String(item.nameStatus))) return null;
  const title = clean(item.nameParty || "", 250);
  const rawStart = String(item.dateStart || "");
  const date = dateOnly(rawStart);
  if (!title || !date) return null;
  const timeMatch = rawStart.match(/T(\d{2}:\d{2})/);
  return {
    id: "goabase-" + String(item.id),
    source: "goabase",
    title,
    genre: "Psytrance / Goa / Psychedelic electronic",
    city: String(item.nameTown || "") || undefined,
    country: String(item.nameCountry || item.isoCountry || "") || undefined,
    date,
    time: timeMatch ? timeMatch[1] : undefined,
    url: String(item.urlPartyHtml || ""),
    sourceUrl: String(item.urlPartyHtml || ""),
    sourceName: "Goabase",
    sourceInfoUrl: "https://www.goabase.net/en/api/party/",
    attributionName: "Goabase",
    attributionUrl: "https://www.goabase.net/en/api/party/",
    updatedAt: String(item.dateModified || "") || undefined,
    organizer: String(item.nameOrganizer || "") || undefined,
    description: [item.nameType, item.info].filter(Boolean).join(" · ") || undefined,
    image: undefined
  };
}

async function searchGoabaseEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>
): Promise<GigmateEvent[]> {
  diagnostic.name = "Goabase worldwide psytrance and Goa parties";
  diagnostic.cacheWindow = "12 hours shared across all Gigmate users";
  diagnostic.credentials = "Public JSON API; no key or account required";
  diagnostic.attribution = "Goabase — event page backlink retained on every result";
  const genreKey = normalText(genre).replace(/[^a-z0-9]/g, "");
  if (genre && !["electronicdance","electronic","edm","psytrance","trance","dance"].includes(genreKey)) {
    diagnostic.skipped = "Goabase is a specialist psytrance/Goa party source and does not supply the selected genre.";
    diagnostic.matchedCount = 0;
    return [];
  }
  const city = location && location.toLowerCase() !== "anywhere"
    ? clean(location.split(",")[0], 80) : "";
  const specs: Array<{ name: string; params: Record<string,string> }> = [
    { name: "global", params: { limit: "500" } }
  ];
  if (city) specs.push({ name: "nearby:" + normalText(city), params: { geoloc: city, radius: "250", limit: "500" } });
  if (query) specs.push({ name: "query:" + normalText(query), params: { search: query, limit: "500" } });
  const uniqueSpecs = [...new Map(specs.map(spec => [spec.name, spec])).values()];
  const responses = await Promise.allSettled(uniqueSpecs.map(async spec => {
    return await fetchSharedPayload(
      "goabase:v1:parties:" + spec.name,
      async () => {
        const url = new URL("https://www.goabase.net/api/party/json/");
        for (const [key,value] of Object.entries(spec.params)) url.searchParams.set(key,value);
        const response = await fetch(url, {
          headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (global live music discovery)" },
          signal: AbortSignal.timeout(20000)
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("Goabase API HTTP " + response.status);
        if (!Array.isArray(payload?.partylist)) throw new Error("Goabase API returned no partylist array");
        return payload;
      },
      "Goabase public party API",
      12 * 60 * 60 * 1000
    );
  }));
  const parties = new Map<string, any>();
  let errors = 0;
  responses.forEach(response => {
    if (response.status !== "fulfilled") { errors++; return; }
    for (const item of response.value.partylist || []) parties.set(String(item.id), item);
  });
  const events: GigmateEvent[] = [];
  for (const item of parties.values()) {
    const event = normaliseGoabaseParty(item);
    if (!event) continue;
    const eventEnd = dateOnly(item.dateEnd) || event.date;
    if (eventEnd < startDate || event.date > endDate) continue;
    if (!matchesLocation(event, location)) continue;
    if (query && !normalText([event.title, event.organizer, event.city, event.country].join(" ")).includes(normalText(query))) continue;
    if (genre && !matchesGenre(event, genre)) continue;
    events.push(event);
  }
  const deduped = dedupeGigmateEvents(events);
  diagnostic.feedsChecked = uniqueSpecs.length;
  diagnostic.rawEvents = parties.size;
  diagnostic.matchedCount = deduped.length;
  diagnostic.feedErrors = errors;
  diagnostic.hasMore = parties.size >= 500;
  if (errors) diagnostic.error = "One or more Goabase feed requests failed (" + errors + ").";
  return deduped;
}

function openAgendaText(value: any): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(openAgendaText).filter(Boolean).join(", ");
  if (value && typeof value === "object") {
    const preferred = value.en || value.english || value.fr || value.de || value.es;
    if (preferred) return openAgendaText(preferred);
    return Object.values(value).map(openAgendaText).filter(Boolean).join(" ");
  }
  return "";
}

function openAgendaTerms(item: any): string {
  const values: string[] = [];
  const add = (value: any) => {
    const text = openAgendaText(value);
    if (text) values.push(text);
  };
  add(item?.keywords);
  add(item?.categories);
  add(item?.category);
  add(item?.eventType);
  add(item?.type);
  if (Array.isArray(item?.tagGroups)) {
    for (const group of item.tagGroups) {
      add(Array.isArray(group?.tags) ? group.tags.map((tag: any) => tag?.label || tag?.name || tag?.slug || "") : "");
    }
  }
  return values.join(", ");
}

function openAgendaReusableRights(item: any): boolean {
  const license = item?.rights?.license || {};
  const id = normalText(license.id || "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const name = normalText(license.name || "");
  return [
    "etalab-2-0", "cc-by-4-0", "cc-by-3-0", "cc0-1-0",
    "cc-by-sa-4-0", "odc-by-1-0", "ogl-3-0"
  ].includes(id) || /licence ouverte|open licence|creative commons attribution 4\.0|cc0 1\.0/.test(name);
}

function normaliseOpenAgendaEvent(item: any, agenda: any): GigmateEvent[] {
  if (!item || Number(item.state ?? 2) !== 2) return [];
  if (Number(item.status || 1) === 6 || /cancelled|canceled|postponed/i.test(String(item.statusLabel || ""))) return [];
  if (!openAgendaReusableRights(item)) return [];

  const title = clean(openAgendaText(item.title), 250);
  if (!title) return [];
  const description = clean(openAgendaText(item.description || item.longDescription || ""), 1800);
  const keywords = openAgendaTerms(item);
  const artists = openAgendaText(item.performers || item.artists || item.featuring || "");
  const origin = item.origin && typeof item.origin === "object" ? item.origin : agenda;
  // Some agenda feeds describe a local band gig only in agenda metadata;
  // include that context so indie/alternative line-ups are not discarded.
  const musicText = normalText([
    title, description, keywords, artists,
    origin?.title || "", origin?.description || ""
  ].join(" "));
  if (!/\b(music|musical|concert|gig|live|band|orchestra|opera|dj|festival|rock|indie|alternative|metal|punk|hardcore|grunge|post.?rock|jazz|blues|folk|rap|hip.?hop|r&b|reggae|ska|electronic|dance|country|soul|singer.?songwriter|open mic|tribute|bluegrass|funk)\b/.test(musicText)) return [];

  const rights = item.rights || {};
  const license = rights.license || {};
  const licensor = rights.licensor || rights.publisher || {};
  const timings = Array.isArray(item.timings) && item.timings.length
    ? item.timings : [item.nextTiming || item.firstTiming || {}];
  const events: GigmateEvent[] = [];
  for (const timing of timings) {
    const rawBegin = String(timing?.begin || timing?.start || timing?.date || "");
    const date = dateOnly(rawBegin);
    if (!date) continue;
    const location = timing?.location && typeof timing.location === "object"
      ? timing.location
      : (item.location && typeof item.location === "object" ? item.location : {});
    const countryRaw = String(location?.countryCode || location?.country?.code || "").toUpperCase();
    const countryNames: Record<string, string> = {
      FR: "France", GB: "United Kingdom", UK: "United Kingdom", DE: "Germany",
      ES: "Spain", IT: "Italy", NL: "Netherlands", BE: "Belgium", CH: "Switzerland",
      AT: "Austria", PT: "Portugal", IE: "Ireland", FI: "Finland", SE: "Sweden",
      NO: "Norway", DK: "Denmark", US: "United States", CA: "Canada",
      AU: "Australia", NZ: "New Zealand", JP: "Japan", HK: "Hong Kong",
      SG: "Singapore", BR: "Brazil", MX: "Mexico", ZA: "South Africa"
    };
    const agendaUrl = String(origin.url || (origin.slug ? "https://openagenda.com/" + origin.slug : "https://openagenda.com"));
    const eventPageUrl = origin.slug && item.uid
      ? "https://openagenda.com/" + origin.slug + "/events/" + item.uid + (item.slug ? "_" + item.slug : "")
      : agendaUrl;
    const canonicalUrl = String(item.canonicalUrl || item.url || eventPageUrl);
    const timeMatch = rawBegin.match(/T(\d{2}:\d{2})/);
    const time = timeMatch ? timeMatch[1] : "";
    const city = String(location?.city || location?.name || "").trim();
    const region = String(location?.region || location?.department || location?.county || "").trim();
    const venue = String(location?.name || location?.venue || "").trim();
    const updatedAt = String(item.updatedAt || item.updated_at || "");
    const uniqueId = String(item.uid || item.id || [title, date, city].join("-"));
    events.push({
      id: "openagenda-" + uniqueId + "-" + date + (time ? "-" + time.replace(":", "") : ""),
      source: "openagenda",
      title,
      artist: artists || undefined,
      genre: keywords || undefined,
      venue: venue || undefined,
      city: city || undefined,
      region: region || undefined,
      country: countryNames[countryRaw] || countryRaw || openAgendaText(item.country) || undefined,
      date,
      time: time || undefined,
      price: openAgendaText(item.conditions || item.registration?.conditions) || undefined,
      url: canonicalUrl.startsWith("http") ? canonicalUrl : eventPageUrl,
      sourceUrl: agendaUrl,
      sourceName: "OpenAgenda",
      sourceInfoUrl: String(license.url || "https://developers.openagenda.com/licence/"),
      attributionName: String(licensor.name || origin.title || "OpenAgenda publisher"),
      attributionUrl: String(licensor.url || agendaUrl),
      licenceName: String(license.name || ""),
      licenceUrl: String(license.url || ""),
      updatedAt: updatedAt || undefined,
      organizer: openAgendaText(origin.title || item.organizer || ""),
      organizerUrl: agendaUrl,
      description: description || undefined
    });
  }
  return events;
}

async function searchOpenAgendaEvents(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, diagnostic: Record<string, unknown>, ingestMode = false
): Promise<GigmateEvent[]> {
  const apiKey = Deno.env.get("OPENAGENDA_PUBLIC_API_KEY")?.trim() || "";
  diagnostic.name = "OpenAgenda worldwide public cultural agendas";
  diagnostic.apiKeyRequired = true;
  diagnostic.apiKeyConfigured = Boolean(apiKey);
  diagnostic.cacheWindow = "Agenda discovery: 24 hours; event pages: 12 hours, shared across all Gigmate users";
  diagnostic.dataPolicy = "Only recognised reusable open licences are accepted; every saved event retains licensor, licence and update details.";
  if (!apiKey) {
    diagnostic.skipped = "Awaiting a free OpenAgenda public read-only key (oa_pk_) in Supabase secret OPENAGENDA_PUBLIC_API_KEY.";
    diagnostic.setupRequired = "OPENAGENDA_PUBLIC_API_KEY";
    diagnostic.matchedCount = 0;
    return [];
  }
  if (apiKey.startsWith("oa_sk_") || !apiKey.startsWith("oa_pk_")) {
    diagnostic.error = "OPENAGENDA_PUBLIC_API_KEY must be a public read-only oa_pk_ key; secret keys are not accepted.";
    diagnostic.matchedCount = 0;
    return [];
  }

  const locationTerm = location && location.toLowerCase() !== "anywhere" ? location : "";
  const locationSuffix = locationTerm ? " " + locationTerm : "";
  const broadTerms = [
    "live music" + locationSuffix,
    "rock" + locationSuffix,
    "indie" + locationSuffix,
    "metal" + locationSuffix
  ];
  const terms = [
    [query, genre, locationTerm].filter(Boolean).join(" "),
    ...broadTerms
  ].map(value => clean(value, 100).trim()).filter(Boolean);
  const uniqueTerms = [...new Set(terms.map(value => normalText(value)))];
  // Four shared-cached discovery queries per city. In ingestion mode we then
  // read only two agenda event pages to keep account-wide data volume bounded.
  const agendaSearchTerms = uniqueTerms.slice(0, 4);
  const agendaResults = await Promise.allSettled(agendaSearchTerms.map(async term => {
    return await fetchSharedPayload(
      "openagenda:v2:agendas:" + encodeURIComponent(term),
      async () => {
        const url = new URL("https://api.openagenda.com/v2/agendas");
        url.searchParams.set("search", term);
        url.searchParams.set("size", "100");
        url.searchParams.set("sort", "recentlyAddedEvents.desc");
        const response = await fetch(url, {
          headers: { "key": apiKey, "Accept": "application/json" },
          signal: AbortSignal.timeout(20000)
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("OpenAgenda agenda search HTTP " + response.status + ": " + String(payload?.message || "").slice(0, 200));
        return payload;
      },
      "OpenAgenda agenda discovery",
      24 * 60 * 60 * 1000
    );
  }));

  const agendas = new Map<string, any>();
  let agendaSearchErrors = 0;
  agendaResults.forEach(result => {
    if (result.status !== "fulfilled") {
      agendaSearchErrors++;
      return;
    }
    const rows = Array.isArray(result.value?.agendas) ? result.value.agendas : [];
    for (const agenda of rows) {
      if (agenda?.uid != null) agendas.set(String(agenda.uid), agenda);
    }
  });
  const cityKey = normalText(locationTerm.split(",")[0] || "");
  const agendaCandidates = [...agendas.values()].sort((a, b) => {
    const aText = normalText([a.title, a.slug, a.description].join(" "));
    const bText = normalText([b.title, b.slug, b.description].join(" "));
    const aLocal = cityKey && aText.includes(cityKey) ? 1 : 0;
    const bLocal = cityKey && bText.includes(cityKey) ? 1 : 0;
    return bLocal - aLocal || Number(Boolean(b.official)) - Number(Boolean(a.official));
  });
  const agendaLimit = ingestMode ? 2 : (locationTerm ? 4 : 6);
  const selectedAgendas = agendaCandidates.slice(0, agendaLimit);
  const pageResults = await Promise.allSettled(selectedAgendas.map(async agenda => {
    return await fetchSharedPayload(
      "openagenda:v3:events:" + String(agenda.uid) + ":" + startDate + ":" + endDate,
      async () => {
        const url = new URL("https://api.openagenda.com/v2/agendas/" + encodeURIComponent(String(agenda.uid)) + "/events");
        url.searchParams.set("timings[gte]", startDate + "T00:00:00.000Z");
        url.searchParams.set("timings[lte]", endDate + "T23:59:59.999Z");
        url.searchParams.append("relative[]", "ongoing");
        url.searchParams.append("relative[]", "upcoming");
        url.searchParams.set("size", "100");
        url.searchParams.set("from", "0");
        // Production field selection avoids the weight of detailed=1 while
        // retaining event text, performers, dates, location and licence data.
        [
          "uid", "title", "description", "longDescription", "performers",
          "artists", "featuring", "location", "timings", "rights", "origin",
          "updatedAt", "conditions", "registration", "state", "status",
          "statusLabel", "slug", "url", "canonicalUrl", "country"
        ].forEach(field => url.searchParams.append("if[]", field));
        const response = await fetch(url, {
          headers: { "key": apiKey, "Accept": "application/json" },
          signal: AbortSignal.timeout(20000)
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error("OpenAgenda events " + agenda.uid + " HTTP " + response.status + ": " + String(payload?.message || "").slice(0, 200));
        return { ...payload, _agenda: agenda };
      },
      "OpenAgenda event feed " + String(agenda.title || agenda.uid),
      12 * 60 * 60 * 1000
    );
  }));

  const events: GigmateEvent[] = [];
  let rawEvents = 0;
  let openLicenceEvents = 0;
  let eventErrors = 0;
  let sourceHasMore = false;
  pageResults.forEach(result => {
    if (result.status !== "fulfilled") {
      eventErrors++;
      return;
    }
    const payload = result.value;
    const rows = Array.isArray(payload?.events) ? payload.events : [];
    rawEvents += rows.length;
    if (Number(payload?.total || 0) > rows.length) sourceHasMore = true;
    for (const item of rows) {
      if (!openAgendaReusableRights(item)) continue;
      openLicenceEvents++;
      for (const event of normaliseOpenAgendaEvent(item, payload?._agenda || {})) {
        if (event.date < startDate || event.date > endDate) continue;
        if (!matchesLocation(event, location)) continue;
        if (genre && !matchesGenre(event, genre)) continue;
        if (query && !normalText([event.title, event.artist, event.description, event.genre].join(" ")).includes(normalText(query))) continue;
        events.push(event);
      }
    }
  });

  const deduped = dedupeGigmateEvents(events);
  diagnostic.agendasFound = agendas.size;
  diagnostic.agendaSearchTerms = agendaSearchTerms;
  diagnostic.agendasChecked = selectedAgendas.length;
  diagnostic.agendaLimit = agendaLimit;
  diagnostic.eventsPerAgendaLimit = 100;
  diagnostic.ingestMode = ingestMode;
  diagnostic.rawEvents = rawEvents;
  diagnostic.openLicenceEvents = openLicenceEvents;
  diagnostic.matchedCount = deduped.length;
  diagnostic.agendaSearchErrors = agendaSearchErrors;
  diagnostic.eventFeedErrors = eventErrors;
  diagnostic.hasMore = sourceHasMore || agendas.size > selectedAgendas.length;
  diagnostic.licenceFilter = "Licence Ouverte, CC BY, CC BY-SA, CC0 and recognised open-data licences only";
  if (agendaSearchErrors || eventErrors) {
    diagnostic.error = "Some OpenAgenda agenda or event feeds could not be read (" + agendaSearchErrors + " agenda searches, " + eventErrors + " agenda feeds).";
  }
  return deduped;
}

async function searchSupplementalEventSources(
  query: string, genre: string, startDate: string, endDate: string,
  location: string, page: number
): Promise<{ events: GigmateEvent[]; diagnostics: Record<string, unknown>[] }> {
  const nextkt: Record<string, unknown> = {};
  const ticketFairy: Record<string, unknown> = {};
  const lml: Record<string, unknown> = {};
  const ticketSea: Record<string, unknown> = {};
  const suumer: Record<string, unknown> = {};
  const malro: Record<string, unknown> = {};
  const brisbane: Record<string, unknown> = {};
  const helsinki: Record<string, unknown> = {};
  const hongkong: Record<string, unknown> = {};
  const headliner: Record<string, unknown> = {};
  const openagenda: Record<string, unknown> = {};
  const goabase: Record<string, unknown> = {};
  const kdj: Record<string, unknown> = {};
  const jazzlive: Record<string, unknown> = {};
  const results = await Promise.allSettled([
    searchNextktEvents(query, genre, startDate, endDate, location, page, nextkt),
    searchTicketFairy(query, genre, startDate, endDate, location, page, ticketFairy),
    searchLiveMusicLocator(query, genre, startDate, endDate, location, lml),
    searchTicketSea(query, genre, startDate, endDate, location, page, ticketSea),
    searchSuumer(query, genre, startDate, endDate, location, suumer),
    // MALRO's live probe found no published 2026–2027 events (25 published
    // rows in total). Avoid 289 repeated empty city reads; the separate daily
    // global bulk check will automatically pick up future source additions.
    Promise.resolve([]),
    searchBrisbaneCouncilMusic(query, genre, startDate, endDate, location, page, brisbane),
    searchHelsinkiLinkedEvents(query, genre, startDate, endDate, location, page, helsinki),
    searchHongKongLcsd(query, genre, startDate, endDate, location, hongkong),
    searchHeadlinerEvents(query, genre, startDate, endDate, location, headliner),
    searchOpenAgendaEvents(query, genre, startDate, endDate, location, openagenda),
    searchGoabaseEvents(query, genre, startDate, endDate, location, goabase),
    searchKdjEvents(query, genre, startDate, endDate, location, kdj),
    searchJazzLiveEvents(query, genre, startDate, endDate, location, page, jazzlive)
  ]);
  const records = [nextkt, ticketFairy, lml, ticketSea, suumer, malro, brisbane, helsinki, hongkong, headliner, openagenda, goabase, kdj, jazzlive];
  const labels = [
    "Nextkt marketplace and artist directory",
    "Ticket Fairy public event API",
    "Live Music Locator regional Australian gig API",
    "TicketSea worldwide music event API",
    "Suumer US local music events",
    "MALRO open cultural event database",
    "Brisbane City Council open music events",
    "Helsinki Linked Events open music API",
    "Hong Kong LCSD official music programmes",
    "Headliner.guide city venue music feeds",
    "OpenAgenda worldwide public cultural agendas",
    "Goabase worldwide psytrance and Goa parties",
    "K-DJ worldwide live music and DJ events",
    "Jazz Live US, Canada, UK and France CC BY 4.0 feeds"
  ];
  const events: GigmateEvent[] = [];
  const diagnostics: Record<string, unknown>[] = [];
  results.forEach((result, index) => {
    const diagnostic = records[index];
    if (result.status === "fulfilled") {
      events.push(...result.value);
      if (!diagnostic.name) diagnostic.name = labels[index];
      if (diagnostic.matchedCount == null) diagnostic.matchedCount = result.value.length;
      diagnostics.push(diagnostic);
    } else {
      diagnostics.push({ name: labels[index], error: String(result.reason || "Source unavailable") });
    }
  });
  return { events: dedupeGigmateEvents(events), diagnostics };
}

function makeSearchResultCacheKey(query: string, location: string, genre: string, startDate: string, endDate: string, page: number): string {
  const parts = [query, location || "anywhere", genre, startDate, endDate, String(page)]
    .map(value => normalText(value).replace(/\\s+/g, " ").trim());
  return "gigmate-search-v13:" + parts.map(value => encodeURIComponent(value)).join("|");
}

async function readSearchResultCache(searchKey: string): Promise<any | null> {
  const credentials = sharedCacheCredentials();
  if (!credentials) return null;
  try {
    const url = new URL(credentials.url + "/rest/v1/gigmate_search_result_cache");
    url.searchParams.set("search_key", "eq." + searchKey);
    url.searchParams.set("expires_at", "gt." + new Date().toISOString());
    url.searchParams.set("select", "payload");
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: { "apikey": credentials.key, "Authorization": "Bearer " + credentials.key, "Accept": "application/json" },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return null;
    const rows = await response.json();
    return Array.isArray(rows) && rows[0]?.payload ? rows[0].payload : null;
  } catch (error) {
    console.warn("Gigmate full-search cache read failed: " + String(error));
    return null;
  }
}

async function writeSearchResultCache(searchKey: string, query: string, location: string, genre: string, startDate: string, endDate: string, payload: any): Promise<void> {
  const credentials = sharedCacheCredentials();
  if (!credentials) return;
  try {
    const now = new Date();
    const eventCount = Array.isArray(payload?.events) ? payload.events.length : 0;
    const diagnostics = Array.isArray(payload?.providerDiagnostics) ? payload.providerDiagnostics : [];
    const incomplete = Boolean(payload?.rateLimited || payload?.pagination?.quotaLimited ||
      payload?.pagination?.scanTruncated || diagnostics.some((item: any) => item?.error || item?.setupRequired));
    // Positive results are shared for 30 minutes. Empty or partial responses
    // expire quickly so new ingestion and recovered providers are visible.
    const ttlMs = eventCount === 0 ? (incomplete ? 60 * 1000 : 5 * 60 * 1000)
      : (incomplete ? 5 * 60 * 1000 : 30 * 60 * 1000);
    const expiresAt = new Date(now.getTime() + ttlMs);
    const response = await fetch(credentials.url + "/rest/v1/gigmate_search_result_cache?on_conflict=search_key", {
      method: "POST",
      headers: {
        "apikey": credentials.key, "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify({
        search_key: searchKey, query_text: query, location_text: location || "anywhere",
        genre_text: genre, start_date: startDate, end_date: endDate,
        payload, fetched_at: now.toISOString(), expires_at: expiresAt.toISOString()
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) console.warn("Gigmate full-search cache write returned HTTP " + response.status);
  } catch (error) {
    console.warn("Gigmate full-search cache write failed: " + String(error));
  }
}

async function hasFreshSharedPayload(cacheKey: string, ttlMs: number): Promise<boolean> {
  const memory = memoryCache.get(cacheKey);
  if (memory && memory.expiresAt > Date.now()) return true;

  const credentials = sharedCacheCredentials();
  if (!credentials) return false;
  try {
    const url = new URL(credentials.url + "/rest/v1/gigmate_public_feed_cache");
    url.searchParams.set("cache_key", "eq." + cacheKey);
    url.searchParams.set("select", "payload,fetched_at");
    url.searchParams.set("limit", "1");
    const response = await fetch(url, {
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return false;
    const rows = await response.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    const fetchedAt = row?.fetched_at ? Date.parse(row.fetched_at) : 0;
    if (!row || !fetchedAt || Date.now() - fetchedAt >= ttlMs) return false;
    memoryCache.set(cacheKey, { expiresAt: fetchedAt + ttlMs, payload: row.payload });
    return true;
  } catch (error) {
    console.warn("Gigmate shared cache freshness check failed: " + String(error));
    return false;
  }
}

async function countUnfilteredCatalogueMatches(
  query: string, location: string, startDate: string, endDate: string
): Promise<number> {
  const credentials = sharedCacheCredentials();
  if (!credentials) return 0;
  try {
    const response = await fetch(credentials.url + "/rest/v1/rpc/gigmate_search_event_catalogue", {
      method: "POST",
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        p_query: query,
        p_location: location,
        p_genre: "",
        p_start_date: startDate,
        p_end_date: endDate,
        p_limit: 1,
        p_offset: 0
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return 0;
    const result = await response.json();
    return Math.max(0, Number(result?.total || 0));
  } catch (error) {
    console.warn("Gigmate broader-match count failed: " + String(error));
    return 0;
  }
}

async function searchCentralEventCatalogue(
  query: string,
  location: string,
  genre: string,
  startDate: string,
  endDate: string,
  page: number
): Promise<Response | null> {
  const credentials = sharedCacheCredentials();
  if (!credentials) return null;
  try {
    const response = await fetch(credentials.url + "/rest/v1/rpc/gigmate_search_event_catalogue", {
      method: "POST",
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        p_query: query,
        p_location: location,
        p_genre: genre,
        p_start_date: startDate,
        p_end_date: endDate,
        p_limit: 100,
        p_offset: (page - 1) * 100
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.warn("Gigmate central catalogue search returned HTTP " + response.status + ": " + errorText.slice(0, 350));
      return null;
    }
    const result = await response.json();
    const events = Array.isArray(result.events) ? result.events : [];
    const total = Math.max(0, Number(result.total || 0));
    // An empty catalogue result is still a successful search. Never fan out
    // to providers from a user's search request; scheduled ingestion owns reads.
    return json({
      ready: result.ready !== false,
      events,
      errors: [],
      providerDiagnostics: [{
        name: "Gigmate central event catalogue",
        indexed: true,
        total,
        page,
        pageSize: 100,
        mode: "shared database only; provider ingestion is scheduled centrally",
        providers: [...new Set(events.map((event: any) => String(event?.source || "")))].filter(Boolean)
      }],
      pagination: {
        mode: "catalogue",
        page,
        pageSize: 100,
        total,
        numberOfPages: Math.max(1, Math.ceil(total / 100)),
        hasMore: page * 100 < total
      },
      rateLimited: false,
      allEventsSetupRequired: false,
      setupRequired: [],
      coverageNote: "Searches Gigmate's centrally ingested shared catalogue. Provider APIs are called by scheduled ingestion, not by individual user searches. Coverage grows as licensed event feeds are imported.",
      source: { id: "gigmate-central-catalogue", name: "Gigmate event catalogue" }
    }, 200);
  } catch (error) {
    console.warn("Gigmate central event catalogue search failed: " + String(error));
    return null;
  }
}


async function retireMissingHeadlinerEvents(
  location: string,
  diagnostic: Record<string, unknown>
): Promise<number> {
  const credentials = sharedCacheCredentials();
  const feedSlug = String(diagnostic.feedSlug || "");
  if (!credentials || !feedSlug || diagnostic.error || diagnostic.hasMore ||
      Number(diagnostic.pagesFetched || 0) < 1) return 0;
  const city = clean(location.split(",")[0] || "", 100);
  if (!city) return 0;
  try {
    const url = new URL(credentials.url + "/rest/v1/gigmate_event_catalogue");
    url.searchParams.set("provider", "eq.headliner");
    url.searchParams.set("city", "eq." + city);
    url.searchParams.set("event_date", "gte." + new Date().toISOString().slice(0, 10));
    url.searchParams.set("last_seen_at", "lt." + new Date(Date.now() - 60 * 1000).toISOString());
    const response = await fetch(url, {
      method: "PATCH",
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json",
        "Prefer": "return=representation"
      },
      body: JSON.stringify({ status: "inactive", updated_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      console.warn("Headliner stale-event cleanup returned HTTP " + response.status);
      return 0;
    }
    const rows = await response.json().catch(() => []);
    return Array.isArray(rows) ? rows.length : 0;
  } catch (error) {
    console.warn("Headliner stale-event cleanup failed: " + String(error));
    return 0;
  }
}

async function validateGigmateIngestToken(token: string): Promise<boolean> {
  if (!token) return false;
  const credentials = sharedCacheCredentials();
  if (!credentials) return false;
  try {
    const response = await fetch(credentials.url + "/rest/v1/rpc/gigmate_validate_ingest_token", {
      method: "POST",
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({ p_token: token }),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      console.warn("Gigmate ingest-token validation returned HTTP " + response.status);
      return false;
    }
    return (await response.json()) === true;
  } catch (error) {
    console.warn("Gigmate ingest-token validation failed: " + String(error));
    return false;
  }
}

async function updateGigmateIngestLocation(
  location: string, saved: number, errors: string[]
): Promise<void> {
  const credentials = sharedCacheCredentials();
  if (!credentials) return;
  try {
    const url = new URL(credentials.url + "/rest/v1/gigmate_catalogue_ingest_locations");
    url.searchParams.set("location", "eq." + location);
    const response = await fetch(url, {
      method: "PATCH",
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify({
        last_success_at: new Date().toISOString(),
        last_saved_count: saved,
        last_error: errors.length ? errors.join(" | ").slice(0, 1500) : null,
        updated_at: new Date().toISOString()
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) console.warn("Gigmate ingest state update returned HTTP " + response.status);
  } catch (error) {
    console.warn("Gigmate ingest state update failed: " + String(error));
  }
}


async function updateMusickSyncState(values: Record<string, unknown>): Promise<void> {
  const credentials = sharedCacheCredentials();
  if (!credentials) return;
  try {
    const response = await fetch(
      credentials.url + "/rest/v1/gigmate_event_sync_state?provider=eq.musick-au",
      {
        method: "PATCH",
        headers: {
          "apikey": credentials.key,
          "Authorization": "Bearer " + credentials.key,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify({ ...values, updated_at: new Date().toISOString() }),
        signal: AbortSignal.timeout(10000)
      }
    );
    if (!response.ok) {
      console.warn("Musick sync-state update returned HTTP " + response.status);
    }
  } catch (error) {
    console.warn("Musick sync-state update failed: " + String(error));
  }
}

function normaliseMusickGig(item: any): GigmateEvent | null {
  const date = dateOnly(item?.date || item?.starts_on || item?.start_date || item?.start);
  const title = clean(item?.title || item?.name || "", 250);
  if (!date || !title || /cancelled|canceled|postponed/i.test(String(item?.status || ""))) return null;

  const venue = item?.venue && typeof item.venue === "object" ? item.venue : {};
  const artists = Array.isArray(item?.artists)
    ? item.artists.map((artist: any) => typeof artist === "string" ? artist : artist?.name || "").filter(Boolean)
    : [];
  const artist = artists.join(", ");
  const genres = Array.isArray(item?.genres) ? item.genres.join(", ") :
    (Array.isArray(item?.categories) ? item.categories.join(", ") : String(item?.genre || item?.category || ""));
  const minPrice = Number(item?.price?.min);
  const maxPrice = Number(item?.price?.max);
  const price = Number.isFinite(minPrice) && Number.isFinite(maxPrice)
    ? (minPrice === maxPrice ? "A$" + minPrice : "A$" + minPrice + "–A$" + maxPrice)
    : (Number.isFinite(minPrice) ? "From A$" + minPrice : "");
  const venueName = String(venue?.name || item?.venue_name || "");
  const city = String(item?.city || venue?.city || venue?.suburb || "");
  const region = String(item?.state || item?.region || venue?.state || venue?.region || "");
  const ticketUrl = String(item?.ticket_url || item?.tickets_url || "");
  const eventUrl = String(item?.url || item?.event_url || item?.source_url || "");

  return {
    id: "musick-" + String(item?.id || item?.slug || [title, date, venueName, city].join("-")).slice(0, 240),
    source: "musick",
    sourceName: "Musick.com.au",
    sourceInfoUrl: "https://musick.com.au/developers/",
    attributionName: "Musick.com.au",
    attributionUrl: "https://musick.com.au/developers/",
    title,
    artist: artist || undefined,
    genre: genres || undefined,
    venue: venueName || undefined,
    city: city || undefined,
    region: region || undefined,
    country: "Australia",
    date,
    time: String(item?.time || item?.start_time || (String(item?.start || "").includes("T") ? String(item.start).slice(11, 16) : "")) || undefined,
    price: price || undefined,
    url: ticketUrl || eventUrl || undefined,
    sourceUrl: eventUrl || ticketUrl || undefined,
    description: String(item?.description || item?.summary || "") || undefined,
    updatedAt: String(item?.updated_at || item?.updatedAt || "") || undefined
  };
}

async function syncMusickAustraliaCatalogue(startDate: string, endDate: string, page = 1, artistFilter = ""): Promise<Record<string, unknown>> {
  const credentials = sharedCacheCredentials();
  if (!credentials) {
    return { ok: false, provider: "Musick", error: "Gigmate shared database credentials are unavailable." };
  }

  const apiKey = Deno.env.get("MUSICK_RAPIDAPI_KEY")?.trim() || "";
  // RapidAPI derives the host from the TSN API slug shown in Musick's own
  // RapidAPI listing. Keep an override for accounts that expose a custom host.
  const apiHost = (Deno.env.get("MUSICK_RAPIDAPI_HOST")?.trim() || "tsn.p.rapidapi.com")
    .replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (!apiKey) {
    await updateMusickSyncState({
      last_error: "Missing Edge Function secret MUSICK_RAPIDAPI_KEY.",
      sync_lock_until: null,
      retry_after_at: new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString()
    });
    return {
      ok: true,
      skipped: true,
      provider: "Musick",
      setupRequired: "MUSICK_RAPIDAPI_KEY",
      message: "Add the Musick RapidAPI key as a Supabase Edge Function secret; no provider request was made."
    };
  }

  const checkpoint = new Date().toISOString();
  const requestedLimit = 100;
  const requestedPage = Math.max(1, Math.min(9999, Math.floor(Number(page) || 1)));
  const url = new URL("https://" + apiHost + "/v1/gigs");
  url.searchParams.set("from", startDate);
  url.searchParams.set("to", endDate);
  url.searchParams.set("limit", String(requestedLimit));
  url.searchParams.set("page", String(requestedPage));
  url.searchParams.set("offset", String((requestedPage - 1) * requestedLimit));
  if (artistFilter.trim()) url.searchParams.set("artist", artistFilter.trim());

  const response = await fetch(url, {
    headers: {
      "Accept": "application/json",
      "X-RapidAPI-Key": apiKey,
      "X-RapidAPI-Host": apiHost,
      "User-Agent": "Gigmate/1.0 (Australian independent live music discovery)"
    },
    signal: AbortSignal.timeout(60000)
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    const message = "Musick RapidAPI HTTP " + response.status + ": " + detail;
    await updateMusickSyncState({
      last_error: message,
      sync_lock_until: null,
      retry_after_at: new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString()
    });
    throw new Error(message);
  }

  const payload = await response.json();
  const rows = Array.isArray(payload?.gigs) ? payload.gigs :
    (Array.isArray(payload?.data?.gigs) ? payload.data.gigs : []);
  if (!Array.isArray(payload?.gigs) && !Array.isArray(payload?.data?.gigs)) {
    throw new Error("Musick API response did not contain the documented gigs array.");
  }

  const events = dedupeGigmateEvents(
    rows.map((item: any) => normaliseMusickGig(item))
      .filter((event: GigmateEvent | null): event is GigmateEvent => !!event)
      .filter((event: GigmateEvent) => event.date >= startDate && event.date <= endDate)
  );
  const totalAvailable = Math.max(events.length, Number(payload?.meta?.total || rows.length));
  const returnedLimit = Number(payload?.meta?.limit || rows.length);
  const totalPages = Math.max(1, Math.ceil(totalAvailable / Math.max(1, returnedLimit)));

  // Artist-targeted discovery runs use the provider's documented artist filter.
  // They write matching events into the shared catalogue but do not alter the
  // national import cursor or completion checkpoint.
  if (artistFilter.trim()) {
    const saved = await persistGigmateCatalogueEvents(events);
    return {
      ok: true,
      provider: "Musick",
      scope: "Australia-wide artist filter",
      artist: artistFilter.trim(),
      recordsReturned: rows.length,
      recordsNormalised: events.length,
      recordsSaved: saved,
      totalAvailable,
      requestedLimit,
      effectiveLimit: returnedLimit,
      rateLimitHeaders: Object.fromEntries([...response.headers.entries()].filter(([name]) => /rate|quota/i.test(name)))
    };
  }

  // Persist the first-page checkpoint and cumulative progress so scheduled
  // runs can resume from the next offset instead of repeatedly fetching page 1.
  let priorSaved = 0;
  let snapshotCheckpoint = checkpoint;
  const stateUrl = new URL(credentials.url + "/rest/v1/gigmate_event_sync_state");
  stateUrl.searchParams.set("provider", "eq.musick-au");
  stateUrl.searchParams.set("select", "records_upserted,initial_checkpoint_at");
  stateUrl.searchParams.set("limit", "1");
  const stateResponse = await fetch(stateUrl, {
    headers: {
      "apikey": credentials.key,
      "Authorization": "Bearer " + credentials.key,
      "Accept": "application/json"
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!stateResponse.ok) {
    throw new Error("Musick sync-state read returned HTTP " + stateResponse.status);
  }
  const stateRows = await stateResponse.json().catch(() => []);
  const currentState = Array.isArray(stateRows) ? stateRows[0] : null;
  priorSaved = Number(currentState?.records_upserted || 0);
  if (currentState?.initial_checkpoint_at) {
    snapshotCheckpoint = String(currentState.initial_checkpoint_at);
  }

  const snapshotComplete = requestedPage >= totalPages && rows.length > 0;
  const saved = await persistGigmateCatalogueEvents(events);
  const cumulativeSaved = (requestedPage === 1 ? 0 : priorSaved) + saved;

  let staleRecordsDeactivated = 0;
  if (snapshotComplete && saved >= events.length && events.length > 0) {
    const staleUrl = new URL(credentials.url + "/rest/v1/gigmate_event_catalogue");
    staleUrl.searchParams.set("provider", "eq.musick");
    staleUrl.searchParams.set("status", "eq.active");
    staleUrl.searchParams.set("last_seen_at", "lt." + snapshotCheckpoint);
    const staleResponse = await fetch(staleUrl, {
      method: "PATCH",
      headers: {
        "apikey": credentials.key,
        "Authorization": "Bearer " + credentials.key,
        "Content-Type": "application/json",
        "Prefer": "return=representation"
      },
      body: JSON.stringify({ status: "inactive", updated_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(20000)
    });
    if (!staleResponse.ok) {
      throw new Error("Musick stale-event cleanup returned HTTP " + staleResponse.status);
    }
    const staleRows = await staleResponse.json().catch(() => []);
    staleRecordsDeactivated = Array.isArray(staleRows) ? staleRows.length : 0;
  }

  await updateMusickSyncState({
    last_page_at: new Date().toISOString(),
    last_success_at: new Date().toISOString(),
    initial_sync_complete: snapshotComplete,
    initial_total_pages: totalPages,
    initial_checkpoint_at: snapshotCheckpoint,
    next_cursor: snapshotComplete ? null : String(requestedPage + 1),
    records_upserted: cumulativeSaved,
    last_error: null,
    sync_lock_until: null,
    retry_after_at: new Date(Date.now() + (snapshotComplete ? 23 * 60 * 60 * 1000 : 10 * 60 * 1000)).toISOString()
  });

  return {
    ok: true,
    provider: "Musick",
    scope: "Australia-wide",
    page: requestedPage,
    recordsReturned: rows.length,
    recordsNormalised: events.length,
    recordsSaved: saved,
    totalAvailable,
    totalPages,
    nextPage: snapshotComplete ? null : requestedPage + 1,
    cumulativeRecordsSaved: cumulativeSaved,
    requestedLimit,
    effectiveLimit: returnedLimit,
    rateLimitHeaders: Object.fromEntries([...response.headers.entries()].filter(([name]) => /rate|quota/i.test(name))),
    snapshotComplete,
    staleRecordsDeactivated,
    nextRefresh: "Daily; one provider request per refresh"
  };
}

async function searchDurableGigSources(
  query: string, genre: string, startDate: string, endDate: string, location: string,
  ingestMode = false
): Promise<{ events: GigmateEvent[]; diagnostics: Record<string, unknown>[] }> {
  const lml: Record<string, unknown> = {};
  const suumer: Record<string, unknown> = {};
  const malro: Record<string, unknown> = {};
   const brisbane: Record<string, unknown> = {};
  const helsinki: Record<string, unknown> = {};
  const hongkong: Record<string, unknown> = {};
  const headliner: Record<string, unknown> = {};
  const openagenda: Record<string, unknown> = {};
  const goabase: Record<string, unknown> = {};
  const kdj: Record<string, unknown> = {};
  const results = await Promise.allSettled([
    searchLiveMusicLocator(query, genre, startDate, endDate, location, lml),
    searchSuumer(query, genre, startDate, endDate, location, suumer),
     searchBrisbaneCouncilMusic(query, genre, startDate, endDate, location, 1, brisbane),
    searchHelsinkiLinkedEvents(query, genre, startDate, endDate, location, 1, helsinki),
    searchHongKongLcsd(query, genre, startDate, endDate, location, hongkong),
    searchHeadlinerEvents(query, genre, startDate, endDate, location, headliner),
    searchOpenAgendaEvents(query, genre, startDate, endDate, location, openagenda, ingestMode),
    searchGoabaseEvents(query, genre, startDate, endDate, location, goabase),
    searchKdjEvents(query, genre, startDate, endDate, location, kdj)
  ]);
  const names = [
    "Live Music Locator", "Suumer",
    "Brisbane City Council", "Helsinki Linked Events", "Hong Kong LCSD",
    "Headliner.guide", "OpenAgenda", "Goabase", "K-DJ.jp"
  ];
  const records = [lml, suumer, brisbane, helsinki, hongkong, headliner, openagenda, goabase, kdj];
  const events: GigmateEvent[] = [];
  const diagnostics: Record<string, unknown>[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      events.push(...result.value);
      if (!records[index].name) records[index].name = names[index];
      if (records[index].matchedCount == null) records[index].matchedCount = result.value.length;
      diagnostics.push(records[index]);
    } else {
      diagnostics.push({ name: names[index], error: String(result.reason || "Source unavailable") });
    }
  });
  malro.name = "MALRO global catalogue";
  malro.skipped = "City-by-city MALRO queries are disabled; the daily global refresh runs separately.";
  diagnostics.push(malro);
  return { events: dedupeGigmateEvents(events), diagnostics };
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const input = await request.json();
    if (input?.musickBulkMode === true) {
      const token = request.headers.get("x-gigmate-ingest-token") || "";
      if (!(await validateGigmateIngestToken(token))) {
        return json({ error: "Unauthorized Musick bulk-ingestion request." }, 401);
      }
      try {
        const startDate = String(input.startDate || new Date().toISOString().slice(0, 10));
        const endDate = String(input.endDate || addDays(startDate, 365));
        const result = await syncMusickAustraliaCatalogue(startDate, endDate, Number(input.page) || 1, String(input.artistFilter || ""));
        return json(result);
      } catch (error) {
        const message = String(error || "Musick Australia-wide sync failed").slice(0, 700);
        await updateMusickSyncState({
          last_error: message,
          sync_lock_until: null,
          retry_after_at: new Date(Date.now() + 23 * 60 * 60 * 1000).toISOString()
        });
        console.error("Musick Australia-wide sync failed: " + message);
        return json({ ok: false, provider: "Musick", error: message }, 502);
      }
    }

    if (input?.malroBulkMode === true) {
      const token = request.headers.get("x-gigmate-ingest-token") || "";
      if (!(await validateGigmateIngestToken(token))) {
        return json({ error: "Unauthorized MALRO bulk-ingestion request." }, 401);
      }
      try {
        const result = await syncMalroGlobalCataloguePage(
          String(input.startDate || new Date().toISOString().slice(0, 10)),
          String(input.endDate || addDays(new Date().toISOString().slice(0, 10), 365))
        );
        return json(result);
      } catch (error) {
        const message = String(error || "MALRO bulk sync failed").slice(0, 600);
        const credentials = sharedCacheCredentials();
        if (credentials) {
          await fetch(credentials.url + "/rest/v1/gigmate_event_sync_state?provider=eq.malro-bulk", {
            method: "PATCH",
            headers: {
              "apikey": credentials.key, "Authorization": "Bearer " + credentials.key,
              "Content-Type": "application/json", "Prefer": "return=minimal"
            },
            body: JSON.stringify({ last_error: message, updated_at: new Date().toISOString() }),
            signal: AbortSignal.timeout(8000)
          }).catch(() => undefined);
        }
        console.error("MALRO bulk sync failed: " + message);
        return json({ ok: false, provider: "MALRO", error: message }, 502);
      }
    }

    const ingestMode = input?.ingestMode === true;
    if (ingestMode) {
      const token = request.headers.get("x-gigmate-ingest-token") || "";
      if (!(await validateGigmateIngestToken(token))) {
        return json({ error: "Unauthorized catalogue ingestion request." }, 401);
      }
    }

    const userQuery = clean(input.query);
    const location = clean(input.location || "anywhere", 100);
    const genre = clean(input.genre, 60);
    const requestedPage = Math.min(200, Math.max(1, Math.floor(Number(input.page) || 1)));
    let startDate = input.startDate;
    let endDate = input.endDate;
    const validDate = (value: unknown): value is string => {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const parsed = new Date(value + "T00:00:00Z");
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!validDate(startDate) || !validDate(endDate)) {
      return json({ error: "Choose valid start and end dates." }, 400);
    }
    if (endDate < startDate) [startDate, endDate] = [endDate, startDate];
    const days = Math.round((Date.parse(endDate + "T00:00:00Z") -
      Date.parse(startDate + "T00:00:00Z")) / 86400000) + 1;
    if (days > 366) {
      return json({ error: "Choose a date range of 366 calendar days or less (one year ahead)." }, 400);
    }

    // Provider requests are centralised here, behind the scheduled ingest token.
    if (ingestMode) {
      const durable = await searchDurableGigSources(userQuery, genre, startDate, endDate, location, true);
      const persistable = durable.events.filter(event =>
        ["malro", "livemusiclocator", "suumer", "brisbanemusic", "helsinkievents", "hongkonglcsd", "headliner", "openagenda", "goabase", "kdj"].includes(event.source)
      );
      const saved = await persistGigmateCatalogueEvents(persistable);
      const headlinerDiagnostic = durable.diagnostics.find(item =>
        item.name === "Headliner.guide venue music feeds"
      );
      const headlinerRetired = headlinerDiagnostic
        ? await retireMissingHeadlinerEvents(location, headlinerDiagnostic)
        : 0;
      const sourceErrors = durable.diagnostics
        .filter(item => item.error)
        .map(item => String(item.name || "Source") + ": " + String(item.error));
      await updateGigmateIngestLocation(location, saved, sourceErrors);
      return json({
        ok: true,
        ingest: true,
        location,
        eventsFound: durable.events.length,
        recordsSaved: saved,
        headlinerRemovedFromFeed: headlinerRetired,
        providerDiagnostics: durable.diagnostics
      });
    }

    // All normal users search a shared result cache and the central database.
    // No provider API is contacted from a visitor's search request.
    const searchCacheKey = makeSearchResultCacheKey(
      userQuery, location, genre, startDate, endDate, requestedPage
    );
    const cachedSearchResult = await readSearchResultCache(searchCacheKey);
    if (cachedSearchResult) {
      return json({ ...cachedSearchResult, searchCache: { hit: true, shared: true } });
    }

    const centralCatalogueResponse = await searchCentralEventCatalogue(
      userQuery, location, genre, startDate, endDate, requestedPage
    );
    if (!centralCatalogueResponse) {
      return json({
        error: "Gigmate's shared event catalogue is temporarily unavailable. Please try again shortly.",
        events: [],
        errors: [],
        providerDiagnostics: [{ name: "Gigmate central event catalogue", status: "unavailable" }],
        pagination: { mode: "catalogue", page: requestedPage, pageSize: 100, total: 0, hasMore: false }
      }, 503);
    }
    const searchPayload = await centralCatalogueResponse.json();
    await writeSearchResultCache(
      searchCacheKey, userQuery, location, genre, startDate, endDate, searchPayload
    );
    return json({ ...searchPayload, searchCache: { hit: false, saved: true, shared: true } });
  } catch (error) {
    const message = String((error as Error)?.message || error);
    console.error("Gigmate event request failed: " + message);
    return json({ error: "Gigmate could not complete this request.", events: [], errors: [] }, 500);
  }
});
