const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    ...corsHeaders,
    "Content-Type": "application/json",
    "Cache-Control": "public, max-age=300"
  }
});

const HHA_API = "https://happyhouralmanac.com/api";
const CACHE_TTL = 6 * 60 * 60 * 1000;
const memoryCache = new Map<string, { expiresAt: number; payload: any }>();
const cacheFlights = new Map<string, Promise<any>>();

function clean(value: unknown, max = 100): string {
  return String(value || "").trim().slice(0, max).replace(/[\u0000-\u001f]/g, " ");
}
function normal(value: unknown): string {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}
function safeUrl(value: unknown): string {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch (_) { return ""; }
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

async function cachedPayload(cacheKey: string, load: () => Promise<any>, ttl = CACHE_TTL): Promise<any> {
  const local = memoryCache.get(cacheKey);
  if (local && local.expiresAt > Date.now()) return local.payload;
  const pending = cacheFlights.get(cacheKey);
  if (pending) return await pending;

  const promise = (async () => {
    const credentials = sharedCacheCredentials();
    if (credentials) {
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
        if (response.ok) {
          const rows = await response.json();
          const row = Array.isArray(rows) ? rows[0] : null;
          const fetchedAt = row?.fetched_at ? Date.parse(row.fetched_at) : 0;
          if (row?.payload && fetchedAt && Date.now() - fetchedAt < ttl) {
            memoryCache.set(cacheKey, { expiresAt: fetchedAt + ttl, payload: row.payload });
            return row.payload;
          }
        }
      } catch (error) {
        console.warn("Gigmate specials shared-cache read failed: " + String(error));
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
            source: "Happy Hour Almanac",
            payload,
            fetched_at: new Date().toISOString()
          }),
          signal: AbortSignal.timeout(8000)
        });
        if (!response.ok) console.warn("Gigmate specials shared-cache write returned HTTP " + response.status);
      } catch (error) {
        console.warn("Gigmate specials shared-cache write failed: " + String(error));
      }
    }
    memoryCache.set(cacheKey, { expiresAt: Date.now() + ttl, payload });
    if (memoryCache.size > 300) {
      const oldest = memoryCache.keys().next().value;
      if (oldest) memoryCache.delete(oldest);
    }
    return payload;
  })();

  cacheFlights.set(cacheKey, promise);
  try { return await promise; }
  finally { cacheFlights.delete(cacheKey); }
}

async function cityRegistry(): Promise<any[]> {
  const payload = await cachedPayload("happyhouralmanac:cities:v1", async () => {
    const response = await fetch(HHA_API + "/cities", {
      headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (verified local food and drink offers)" },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error("Offer directory city list returned HTTP " + response.status);
    return await response.json();
  }, 24 * 60 * 60 * 1000);
  return Array.isArray(payload?.cities) ? payload.cities : [];
}

// Common Australian suburbs are resolved to the source directory's metro city
// and then passed as its area filter. Users can also enter any city in the
// directory's 110-city registry.
const suburbAliases: Record<string, { city: string; area: string }> = {
  "southport": { city: "gold coast", area: "Southport" },
  "surfers paradise": { city: "gold coast", area: "Surfers Paradise" },
  "broadbeach": { city: "gold coast", area: "Broadbeach" },
  "burleigh heads": { city: "gold coast", area: "Burleigh Heads" },
  "burleigh": { city: "gold coast", area: "Burleigh Heads" },
  "mermaid beach": { city: "gold coast", area: "Mermaid Beach" },
  "coolangatta": { city: "gold coast", area: "Coolangatta" },
  "robina": { city: "gold coast", area: "Robina" },
  "fortitude valley": { city: "brisbane", area: "Fortitude Valley" },
  "south bank": { city: "brisbane", area: "South Bank" },
  "south brisbane": { city: "brisbane", area: "South Brisbane" },
  "west end": { city: "brisbane", area: "West End" },
  "new farm": { city: "brisbane", area: "New Farm" },
  "woolloongabba": { city: "brisbane", area: "Woolloongabba" },
  "kangaroo point": { city: "brisbane", area: "Kangaroo Point" },
  "northbridge": { city: "perth", area: "Northbridge" },
  "fremantle": { city: "perth", area: "Fremantle" },
  "subiaco": { city: "perth", area: "Subiaco" },
  "fitzroy": { city: "melbourne", area: "Fitzroy" },
  "collingwood": { city: "melbourne", area: "Collingwood" },
  "richmond": { city: "melbourne", area: "Richmond" },
  "south yarra": { city: "melbourne", area: "South Yarra" },
  "st kilda": { city: "melbourne", area: "St Kilda" },
  "carlton": { city: "melbourne", area: "Carlton" },
  "brunswick": { city: "melbourne", area: "Brunswick" },
  "moorabbin": { city: "melbourne", area: "Moorabbin" },
  "newtown": { city: "sydney", area: "Newtown" },
  "surry hills": { city: "sydney", area: "Surry Hills" },
  "darlinghurst": { city: "sydney", area: "Darlinghurst" },
  "bondi": { city: "sydney", area: "Bondi" },
  "manly": { city: "sydney", area: "Manly" },
  "parramatta": { city: "sydney", area: "Parramatta" },
  "glenelg": { city: "adelaide", area: "Glenelg" },
  "norwood": { city: "adelaide", area: "Norwood" }
};

async function resolveCity(location: string): Promise<{ city: any; area: string }> {
  const registry = await cityRegistry();
  const place = normal(location);
  const parts = location.split(",").map((part: string) => normal(part)).filter(Boolean);
  const exact = registry.find(city =>
    normal(city.name) === place || normal(city.slug) === place ||
    parts.includes(normal(city.name)) || parts.includes(normal(city.slug))
  );
  if (exact) return { city: exact, area: "" };

  const alias = suburbAliases[place] ||
    Object.entries(suburbAliases).find(([name]) => place.startsWith(name + " ") || place === name)?.[1];
  if (alias) {
    const city = registry.find(item => normal(item.name) === normal(alias.city) || normal(item.slug) === normal(alias.city));
    if (city) return { city, area: alias.area };
  }

  // Accept city names followed by a state/country suffix, e.g. "Brisbane QLD".
  const partial = registry.find(city => {
    const name = normal(city.name);
    return name.length >= 4 && (place.startsWith(name + " ") || place.endsWith(" " + name));
  });
  if (partial) return { city: partial, area: "" };
  return { city: null, area: "" };
}

function formatOffer(venue: any, offer: any, city: any): any | null {
  if (!offer || offer.verification !== "official" || offer.recheck_due === true) return null;
  const today = new Date().toISOString().slice(0, 10);
  const validFrom = String(offer.valid_from || "");
  const validUntil = String(offer.valid_until || "");
  if (validFrom && validFrom > today) return null;
  if (validUntil && validUntil < today) return null;
  const sourceUrl = safeUrl(offer.source_url) ||
    (Array.isArray(venue.sources) ? safeUrl(venue.sources.find((item: any) => item?.kind === "official")?.url) : "");
  if (!sourceUrl) return null;

  const days = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const schedule = String(offer.schedule_note || "").trim() ||
    [
      Array.isArray(offer.days) && offer.days.length ? offer.days.map((day: number) => days[Number(day)] || "").filter(Boolean).join(", ") : "",
      offer.start_time && offer.end_time ? String(offer.start_time).slice(0, 5) + "–" + String(offer.end_time).slice(0, 5) : ""
    ].filter(Boolean).join(" · ");
  return {
    id: String(offer.id || venue.id + ":" + offer.title),
    venueName: clean(venue.name || venue.outlet, 120),
    outlet: clean(venue.outlet, 120),
    area: clean(venue.area || city.name, 100),
    address: clean(venue.address, 180),
    city: clean(city.name, 100),
    countryCode: clean(city.country_code, 2).toUpperCase(),
    title: clean(offer.title, 140),
    description: clean(offer.description, 500),
    category: clean(offer.category, 40),
    price: offer.price == null ? null : Number(offer.price),
    regularPrice: offer.regular_price == null ? null : Number(offer.regular_price),
    discountPercent: offer.discount_percent == null ? null : Number(offer.discount_percent),
    currency: clean(offer.currency_code || city.currency_code, 3).toUpperCase(),
    priceBasis: clean(offer.price_basis, 40),
    serving: clean(offer.serving, 80),
    schedule,
    validUntil: validUntil || null,
    conditions: Array.isArray(offer.conditions) ? offer.conditions.map((value: unknown) => clean(value, 160)).filter(Boolean) : [],
    sourceUrl,
    venueWebsite: safeUrl(venue.website),
    verification: "official",
    lastChecked: String(offer.last_checked || offer.source_last_observed || ""),
    recheckDue: false
  };
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const input = await request.json();
    const location = clean(input.location, 120);
    const page = Math.min(100, Math.max(1, Math.floor(Number(input.page) || 1)));
    if (!location) return json({ venues: [], offers: [], error: "Enter a city or suburb to find current specials." }, 400);
    if (/^-?\d+(\.\d+)?\s*,\s*-?\d+/.test(location)) {
      return json({ venues: [], offers: [], error: "Please enter your city or suburb. The verified offers directory searches by supported city, not raw GPS coordinates." }, 400);
    }

    const resolved = await resolveCity(location);
    if (!resolved.city) {
      const registry = await cityRegistry();
      const australia = registry.filter(city => city.country_code === "au" && city.status === "active").map(city => city.name);
      return json({
        city: null, venues: [], offers: [], page: 1, hasMore: false,
        supportedCities: australia,
        error: "No source-verified specials feed is currently indexed for " + location + ". Try a supported city or a nearby suburb."
      });
    }

    const city = resolved.city;
    const cacheKey = "happyhouralmanac:venues:" + city.country_code + ":" + city.slug +
      ":area:" + normal(resolved.area) + ":page:" + page;
    const payload = await cachedPayload(cacheKey, async () => {
      const url = new URL(HHA_API + "/cities/" + encodeURIComponent(city.country_code) + "/" + encodeURIComponent(city.slug) + "/venues");
      url.searchParams.set("page", String(page));
      url.searchParams.set("limit", "100");
      if (resolved.area) url.searchParams.set("area", resolved.area);
      const response = await fetch(url, {
        headers: { "Accept": "application/json", "User-Agent": "Gigmate/1.0 (source-linked local food and drink offers)" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) throw new Error("Happy Hour Almanac returned HTTP " + response.status);
      return await response.json();
    });

    const venueRows = Array.isArray(payload?.venues) ? payload.venues : [];
    const offers = venueRows.flatMap((venue: any) =>
      (Array.isArray(venue?.offers) ? venue.offers : [])
        .map((offer: any) => formatOffer(venue, offer, city))
        .filter(Boolean)
    );
    const unique = new Map<string, any>();
    for (const offer of offers) unique.set(offer.id, offer);
    const results = [...unique.values()].sort((a, b) =>
      a.area.localeCompare(b.area) || a.venueName.localeCompare(b.venueName) || a.title.localeCompare(b.title)
    );

    return json({
      city: { name: city.name, countryCode: city.country_code, slug: city.slug, timezone: payload?.timezone, currency: payload?.currency },
      area: resolved.area || null,
      venues: venueRows.map((venue: any) => ({
        id: venue.id, name: venue.name, area: venue.area, address: venue.address,
        website: safeUrl(venue.website), offerCount: Array.isArray(venue.offers) ? venue.offers.length : 0
      })),
      offers: results,
      page: Number(payload?.page || page),
      limit: Number(payload?.limit || 100),
      totalVenues: Number(payload?.total || venueRows.length),
      hasMore: Boolean(payload?.next),
      next: payload?.next || null,
      generatedAt: payload?.generated_at || null,
      source: { name: "Happy Hour Almanac", url: "https://happyhouralmanac.com/data" },
      message: results.length
        ? results.length + " current official-source offers in " + city.name + (resolved.area ? " · " + resolved.area : "") + "."
        : "No current official-source offers were returned for this area."
    });
  } catch (error) {
    const message = String((error as Error)?.message || error);
    console.error("Gigmate source-verified specials search failed: " + message);
    return json({ venues: [], offers: [], error: message }, 200);
  }
});
