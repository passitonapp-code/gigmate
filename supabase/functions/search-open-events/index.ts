const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type GigmateEvent = {
  id: string;
  source: "ticketsdev";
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
    singapore: ["singapore", "sg"], brazil: ["brazil", "br"]
  };
  return aliases[key] || [key];
}

function matchesLocation(event: GigmateEvent, requested: string): boolean {
  const value = normalText(requested).trim();
  if (!value || value === "anywhere") return true;
  const haystack = normalText([event.venue, event.city, event.region, event.country].join(" "));
  return value.split(/[,\s]+/).filter(Boolean).every(term =>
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
    electronicdance: ["electronic", "techno", "house", "trance", "drum and bass", "dnb", "edm", "electro", "breakbeat", "garage", "ambient", "electronica", "dance music"],
    electronic: ["electronic", "techno", "house", "trance", "drum and bass", "dnb", "edm", "electro", "breakbeat", "ambient"],
    edm: ["electronic", "techno", "house", "trance", "drum and bass", "dnb", "edm", "electro"],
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

async function fetchSharedPayload(cacheKey: string, load: () => Promise<any>): Promise<any> {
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
          if (row?.payload && fetchedAt && Date.now() - fetchedAt < 12 * 60 * 60 * 1000) {
            memoryCache.set(cacheKey, { expiresAt: fetchedAt + 12 * 60 * 60 * 1000, payload: row.payload });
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
            source: "Tickets.dev",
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
    memoryCache.set(cacheKey, { expiresAt: Date.now() + 12 * 60 * 60 * 1000, payload });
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
  const apiEnd = addDays(apiStart, 365);
  const normalQuery = normalText(query).replace(/\s+/g, " ").trim() || "__global_browse__";
  // Preserve page-one cache keys created by earlier Gigmate versions.
  const cacheKey = page === 1
    ? "ticketsdev:global-query:" + normalQuery
    : "ticketsdev:global-query:" + normalQuery + ":page:" + page;
  const payload = await fetchSharedPayload(cacheKey, async () => {
    const usage = await ticketsUsage(apiKey);
    const remaining = Number(usage?.eventsRemainingToday);
    if (Number.isFinite(remaining) && remaining < 100) {
      const dailyLimit = Number(usage?.eventsPerDay) || 2500;
      throw new Error("TICKETS_DAILY_LIMIT: Only " + remaining.toLocaleString() +
        " catalogue event reads remain today, fewer than one complete page. The free daily allowance is " +
        dailyLimit.toLocaleString() + " and resets at 00:00 UTC. Cached searches can still be served.");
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

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const input = await request.json();
    const userQuery = clean(input.query);
    const location = clean(input.location || "anywhere", 100);
    const genre = clean(input.genre, 60);
    const requestedPage = Math.min(200, Math.max(1, Math.floor(Number(input.page) || 1)));
    let startDate = input.startDate;
    let endDate = input.endDate;
    const validDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
    if (!validDate(startDate) || !validDate(endDate)) return json({ error: "Choose valid start and end dates." }, 400);
    if (endDate < startDate) [startDate, endDate] = [endDate, startDate];
    const days = Math.round((Date.parse(endDate + "T00:00:00Z") - Date.parse(startDate + "T00:00:00Z")) / 86400000) + 1;
    if (days > 365) return json({ error: "Choose a date range of 365 days or less." }, 400);

    const apiKey = Deno.env.get("TICKETS_DEV_API_KEY")?.trim() || "";
    if (!apiKey) {
      return json({
        events: [],
        errors: [],
        providerDiagnostics: [],
        setupRequired: ["TICKETS_DEV_API_KEY"],
        error: "Gigmate's global event catalogue needs one free Tickets.dev API key. Add it as the Supabase Edge Function secret TICKETS_DEV_API_KEY."
      });
    }

    // Search a city (or artist) across all catalogue pages before applying
    // a genre filter. Tickets.dev has no formal genre field, so matching only
    // page 1 silently discarded rock and other artists on later pages.
    const scopedLocation = location.toLowerCase() !== "anywhere" ? location : "";
    const apiQuery = userQuery || scopedLocation || genre || "concert";
    const diagnostics: Record<string, unknown>[] = [];
    try {
      let pagination: Record<string, unknown>;
      let events: GigmateEvent[] = [];
      let catalogueTotal = 0;
      let catalogueScanned = 0;
      let scanTruncated = false;

      if (genre) {
        const maxScanPages = 20;
        const firstDiagnostic: Record<string, unknown> = {};
        const firstPage = await searchGlobalCatalogue(apiQuery, startDate, endDate, 1, apiKey, firstDiagnostic);
        catalogueTotal = Number(firstPage.pagination.total || 0);
        const providerPages = Math.max(1, Number(firstPage.pagination.numberOfPages || 1));
        const pagesToScan = Math.min(providerPages, maxScanPages);
        const seen = new Set<string>();
        let quotaLimited = false;
        for (let page = 1; page <= pagesToScan; page++) {
          let result: { events: GigmateEvent[]; pagination: Record<string, unknown> };
          try {
            result = page === 1
              ? firstPage
              : await searchGlobalCatalogue(apiQuery, startDate, endDate, page, apiKey, {});
          } catch (error) {
            const message = String((error as Error)?.message || error);
            if (/TICKETS_DAILY_LIMIT|Daily catalog limit reached|rate_limited|HTTP 429/i.test(message)) {
              quotaLimited = true;
              scanTruncated = true;
              console.warn("Gigmate genre scan stopped at page " + page + " because the daily catalogue allowance is exhausted.");
              break;
            }
            throw error;
          }
          for (const event of result.events) {
            const key = event.id || [event.title, event.date, event.city].join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            catalogueScanned++;
            if (matchesLocation(event, location) && matchesGenre(event, genre)) events.push(event);
          }
        }
        scanTruncated = scanTruncated || providerPages > pagesToScan;
        events.sort((a,b) => a.date.localeCompare(b.date) || String(a.time || "").localeCompare(String(b.time || "")));
        const matchedTotal = events.length;
        const startIndex = (requestedPage - 1) * 100;
        events = events.slice(startIndex, startIndex + 100);
        pagination = {
          mode: "genre-filtered",
          page: requestedPage,
          pageSize: 100,
          total: matchedTotal,
          numberOfPages: Math.max(1, Math.ceil(matchedTotal / 100)),
          hasMore: !quotaLimited && (startIndex + 100 < matchedTotal),
          catalogueTotal,
          catalogueScanned,
          scanTruncated,
          quotaLimited
        };
        firstDiagnostic.matchedCount = matchedTotal;
        firstDiagnostic.genre = genre;
        firstDiagnostic.catalogueScanned = catalogueScanned;
        firstDiagnostic.scanTruncated = scanTruncated;
        diagnostics.push(firstDiagnostic);
      } else {
        const primaryDiagnostic: Record<string, unknown> = {};
        const primaryPage = await searchGlobalCatalogue(apiQuery, startDate, endDate, requestedPage, apiKey, primaryDiagnostic);
        events = primaryPage.events.filter(event => matchesLocation(event, location));
        primaryDiagnostic.matchedCount = events.length;
        diagnostics.push(primaryDiagnostic);
        pagination = primaryPage.pagination;

        if (!events.length && userQuery && scopedLocation) {
          const fallbackQuery = [userQuery, scopedLocation].join(" ");
          const fallbackDiagnostic: Record<string, unknown> = {};
          const fallbackPage = await searchGlobalCatalogue(fallbackQuery, startDate, endDate, requestedPage, apiKey, fallbackDiagnostic);
          const recovered = fallbackPage.events.filter(event => matchesLocation(event, location));
          fallbackDiagnostic.matchedCount = recovered.length;
          fallbackDiagnostic.fallback = true;
          diagnostics.push(fallbackDiagnostic);
          if (recovered.length) {
            events = recovered;
            pagination = fallbackPage.pagination;
          }
        }
      }

      return json({
        events,
        errors: [],
        providerDiagnostics: diagnostics,
        pagination,
        rateLimited: Boolean(pagination?.quotaLimited),
        setupRequired: [],
        coverageNote: "Shared event pages cover a rolling 365-day window and are reused across visitors with different date filters. Genre searches scan up to 20 cached 100-event pages for the selected location before matching event and performer names. Tickets.dev does not provide structured music genre tags; Gigmate uses text matching and known classic-rock artist aliases.",
        source: { id: "ticketsdev", name: "Tickets.dev", url: "https://tickets.dev/events-api" }
      });
    } catch (error) {
      const message = String((error as Error)?.message || error);
      const dailyLimitReached = message.includes("TICKETS_DAILY_LIMIT") ||
        /Daily catalog limit reached|daily catalogue allowance|eventsRemainingToday/i.test(message);
      const userMessage = dailyLimitReached
        ? "Today's free Tickets.dev event-search allowance has been used. Gigmate will keep showing cached results; new catalogue results return after 00:00 UTC."
        : message;
      return json({
        events: [],
        errors: [userMessage],
        providerDiagnostics: [{ name: "Tickets.dev global event catalogue", error: message }],
        setupRequired: [],
        rateLimited: dailyLimitReached,
        error: userMessage
      }, 200);
    }
  } catch (error) {
    return json({ error: String((error as Error)?.message || error), events: [], errors: [] }, 500);
  }
});
